import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { io as ioClient } from 'socket.io-client';
import { server } from '../index.js';
import { connectDatabase } from '../db.js';
import { env } from '../env.js';
import {
  computeSafeLevelFromXp,
  createSocketRateLimiter,
  isValidCoordinate,
  isValidGpsAccuracy,
  isValidPhaseTransition,
  redactMongoUri,
  sanitizeNoSql,
  validatePasswordStrength,
} from '../security/validators.js';

let baseUrl = '';

async function apiReq(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, body };
}

test.before(async () => {
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('validators: sanitizeNoSql strips MongoDB operators and prototype keys', () => {
  const dirty = JSON.parse(
    '{"email":"a@b.com","password":{"$ne":""},"__proto__":{"polluted":true},"nested":{"a.b":1,"$gt":0,"ok":"yes"}}'
  );
  const clean = sanitizeNoSql(dirty);
  assert.equal(clean.email, 'a@b.com');
  assert.deepEqual(clean.password, {});
  assert.equal(Object.prototype.polluted, undefined);
  assert.deepEqual(clean.nested, { ok: 'yes' });
});

test('validators: password strength rejects weak/common passwords and accepts strong ones', () => {
  assert.equal(validatePasswordStrength('123456').ok, false);
  assert.equal(validatePasswordStrength('password123').ok, false);
  assert.equal(validatePasswordStrength('aaaaaaaa').ok, false);
  assert.equal(validatePasswordStrength('onlyletters').ok, false);
  assert.equal(validatePasswordStrength('SneakOut99!').ok, true);
});

test('validators: GPS coordinates, accuracy, and phase transitions', () => {
  assert.equal(isValidCoordinate(18.5204, 73.8567), true);
  assert.equal(isValidCoordinate(95, 73.8567), false);
  assert.equal(isValidCoordinate(18.52, -190), false);
  assert.equal(isValidCoordinate(NaN, 73), false);
  assert.equal(isValidGpsAccuracy(20, 150), true);
  assert.equal(isValidGpsAccuracy(500, 150), false);
  assert.equal(isValidGpsAccuracy(-5, 150), false);

  assert.equal(isValidPhaseTransition('HIDER_SCATTER', 'SEEKER_RELEASE'), true);
  assert.equal(isValidPhaseTransition('HIDER_SCATTER', 'FINAL_CIRCLE'), false);
  assert.equal(isValidPhaseTransition('ACTIVE_SEARCH', 'MATCH_COMPLETE'), true);
  assert.equal(isValidPhaseTransition('MATCH_COMPLETE', 'ACTIVE_SEARCH'), false);
});

test('validators: redactMongoUri masks database credentials', () => {
  const raw = 'mongodb+srv://admin:supersecret@cluster0.example.mongodb.net/sneakout';
  const redacted = redactMongoUri(raw);
  assert.equal(redacted.includes('supersecret'), false);
  assert.equal(redacted.includes('***:***'), true);
});

test('validators: socket rate limiter enforces sliding window limit', () => {
  const limiter = createSocketRateLimiter();
  assert.equal(limiter.allow('s1', 'player:move', 3, 5000), true);
  assert.equal(limiter.allow('s1', 'player:move', 3, 5000), true);
  assert.equal(limiter.allow('s1', 'player:move', 3, 5000), true);
  assert.equal(limiter.allow('s1', 'player:move', 3, 5000), false);
  limiter.clearSocket('s1');
  assert.equal(limiter.size, 0);
});

test('validators: computeSafeLevelFromXp matches progression curve', () => {
  assert.equal(computeSafeLevelFromXp(0), 1);
  assert.equal(computeSafeLevelFromXp(119), 1);
  assert.equal(computeSafeLevelFromXp(120), 2);
  assert.equal(computeSafeLevelFromXp(280), 3);
});

test('db: refuses insecure in-memory fallback when NODE_ENV=production', async () => {
  await assert.rejects(
    () =>
      connectDatabase({
        nodeEnv: 'production',
        allowMemoryFallback: false,
        uri: 'mongodb://127.0.0.1:1/unreachable',
      }),
    /Refusing insecure in-memory fallback/i
  );
});

test('HTTP security headers are present and X-Powered-By is disabled', async () => {
  const res = await apiReq('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.ok(res.headers.get('content-security-policy'));
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('REST API: rejects unauthorized access to protected endpoints', async () => {
  const endpoints = [
    { path: '/api/auth/me', method: 'GET' },
    { path: '/api/player/profile', method: 'GET' },
    { path: '/api/player/stats', method: 'GET' },
    { path: '/api/player/account', method: 'DELETE' },
    { path: '/api/shop/purchase', method: 'POST', body: JSON.stringify({ upgradeId: 'cloak_plus' }) },
    { path: '/api/matches/client-complete', method: 'POST', body: JSON.stringify({ matchId: 'm_1', won: true }) },
    { path: '/api/achievements/claim', method: 'POST', body: JSON.stringify({ achievementId: 'first_escape' }) },
    { path: '/api/rooms/room_abc', method: 'GET' },
    { path: '/api/matches/match_abc', method: 'GET' },
  ];

  for (const ep of endpoints) {
    const res = await apiReq(ep.path, { method: ep.method, body: ep.body });
    assert.equal(res.status, 401, `${ep.method} ${ep.path} should return 401`);
  }
});

test('REST API: rejects invalid, expired, and wrong-issuer JWTs', async () => {
  const expired = jwt.sign({ userId: 'u_fake', tv: 0 }, env.JWT_SECRET, {
    algorithm: 'HS256',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    expiresIn: -10,
  });
  const wrongIssuer = jwt.sign({ userId: 'u_fake', tv: 0 }, env.JWT_SECRET, {
    algorithm: 'HS256',
    issuer: 'evil-issuer',
    audience: env.JWT_AUDIENCE,
    expiresIn: '1h',
  });

  for (const badToken of ['not.a.jwt', expired, wrongIssuer]) {
    const res = await apiReq('/api/auth/me', {
      headers: { Authorization: `Bearer ${badToken}` },
    });
    assert.equal(res.status, 401);
  }
});

test('REST API: auth flow, weak password rejection, enumeration parity, and logout revocation', async () => {
  // Reject weak password
  const weakRes = await apiReq('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'weak@example.com', password: 'password123' }),
  });
  assert.equal(weakRes.status, 400);

  // Register valid user A
  const regA = await apiReq('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'sec_a@example.com', password: 'StrongPassword9!' }),
  });
  assert.equal(regA.status, 201);
  assert.ok(regA.body.token);
  assert.equal(regA.body.user.password, undefined);
  assert.equal(regA.body.user.claimedMatchIds, undefined);
  const setCookie = regA.headers.get('set-cookie') || '';
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);

  const tokenA = regA.body.token;

  // Duplicate email returns generic conflict message
  const dup = await apiReq('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'sec_a@example.com', password: 'StrongPassword9!' }),
  });
  assert.equal(dup.status, 409);

  // Login error parity (non-existent email vs wrong password)
  const badEmail = await apiReq('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword9!' }),
  });
  const badPass = await apiReq('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'sec_a@example.com', password: 'WrongPassword9!' }),
  });
  assert.equal(badEmail.status, 401);
  assert.equal(badPass.status, 401);
  assert.equal(badEmail.body.error, badPass.body.error);

  // NoSQL injection login payload rejected
  const inj = await apiReq('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: { $ne: '' }, password: { $ne: '' } }),
  });
  assert.equal(inj.status, 400);

  // Logout revokes token immediately
  const out = await apiReq('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(out.status, 200);

  const afterLogout = await apiReq('/api/auth/me', {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(afterLogout.status, 401);
});

test('REST API: IDOR protection on rooms & matches, reward idempotency, achievement allowlist, and shop guards', async () => {
  const reg1 = await apiReq('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'owner@example.com', password: 'StrongPassword1!' }),
  });
  const reg2 = await apiReq('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'other@example.com', password: 'StrongPassword2!' }),
  });
  assert.equal(reg1.status, 201);
  assert.equal(reg2.status, 201);

  const auth1 = { Authorization: `Bearer ${reg1.body.token}` };
  const auth2 = { Authorization: `Bearer ${reg2.body.token}` };

  // Complete profiles
  const p1 = await apiReq('/api/player/profile', {
    method: 'PATCH',
    headers: auth1,
    body: JSON.stringify({ username: 'OwnerSec1' }),
  });
  assert.equal(p1.status, 200);

  // Create room as User 1
  const roomRes = await apiReq('/api/rooms', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ settings: { arenaSize: 300, teamSize: 2 } }),
  });
  assert.equal(roomRes.status, 201);
  const roomId = roomRes.body.room.roomId;

  // IDOR: User 2 cannot inspect or leave User 1's room
  const spyRoom = await apiReq(`/api/rooms/${roomId}`, { headers: auth2 });
  assert.equal(spyRoom.status, 403);
  const kickAttempt = await apiReq(`/api/rooms/${roomId}/leave`, {
    method: 'POST',
    headers: auth2,
    body: JSON.stringify({ playerId: reg1.body.user.id }),
  });
  assert.equal(kickAttempt.status, 403);

  // Match creation & IDOR protection
  const matchRes = await apiReq('/api/matches', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ gameMode: 'gps', zoneRadius: 300 }),
  });
  assert.equal(matchRes.status, 201);
  const matchId = matchRes.body.match._id;

  const spyMatch = await apiReq(`/api/matches/${matchId}`, { headers: auth2 });
  assert.equal(spyMatch.status, 403);
  const hijackStart = await apiReq(`/api/matches/${matchId}/start`, {
    method: 'POST',
    headers: auth2,
  });
  assert.equal(hijackStart.status, 403);

  // Duplicate match reward claim prevented
  const claim1 = await apiReq('/api/matches/client-complete', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({
      matchId: 'match_sec_001',
      won: true,
      xpEarned: 999999, // must be clamped server-side
      unlockedAchievements: ['fake_admin_ach', 'first_escape'],
    }),
  });
  assert.equal(claim1.status, 200);
  assert.equal(claim1.body.user.gems, 110); // 100 + 10 win
  assert.equal(claim1.body.user.xp, 200); // clamped to max 200
  assert.deepEqual(claim1.body.user.achievements, ['first_escape']); // fake stripped

  const claim2 = await apiReq('/api/matches/client-complete', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ matchId: 'match_sec_001', won: true, xpEarned: 100 }),
  });
  assert.equal(claim2.status, 409);

  // Forged achievement ID rejected
  const badAch = await apiReq('/api/achievements/claim', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ achievementId: 'infinite_gems_exploit' }),
  });
  assert.equal(badAch.status, 400);

  // Shop purchase double-buy rejected
  const buy1 = await apiReq('/api/shop/purchase', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ upgradeId: 'cloak_plus' }),
  });
  assert.equal(buy1.status, 200);
  assert.equal(buy1.body.gems, 60); // 110 - 50

  const buy2 = await apiReq('/api/shop/purchase', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ upgradeId: 'cloak_plus' }),
  });
  assert.equal(buy2.status, 409);

  // Insufficient gems rejected
  const buyExpensive = await apiReq('/api/shop/purchase', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ upgradeId: 'long_range_scanner' }), // costs 60, user has 60 -> test zone_shield after
  });
  assert.equal(buyExpensive.status, 200);
  assert.equal(buyExpensive.body.gems, 0);
  const buyTooMuch = await apiReq('/api/shop/purchase', {
    method: 'POST',
    headers: auth1,
    body: JSON.stringify({ upgradeId: 'zone_shield' }), // costs 45, user has 0
  });
  assert.equal(buyTooMuch.status, 400);
});

test('Socket.IO: rejects forged JWT and blocks impersonation', async () => {
  await assert.rejects(
    () =>
      new Promise((resolve, reject) => {
        const s = ioClient(baseUrl, {
          auth: { token: 'invalid.token.value' },
          reconnection: false,
          timeout: 2000,
        });
        s.once('connect', () => {
          s.disconnect();
          resolve('connected');
        });
        s.once('connect_error', (err) => {
          s.disconnect();
          reject(err);
        });
      }),
    /Invalid or expired socket token/i
  );

  // Verify authenticated socket cannot impersonate another userId
  const reg = await apiReq('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'sock_user@example.com', password: 'StrongPassword8!' }),
  });
  assert.equal(reg.status, 201);

  const errorMsg = await new Promise((resolve, reject) => {
    const s = ioClient(baseUrl, {
      auth: { token: reg.body.token },
      reconnection: false,
      timeout: 2000,
    });
    const timer = setTimeout(() => {
      s.disconnect();
      reject(new Error('Timed out waiting for impersonation rejection'));
    }, 2500);
    s.once('connect', () => {
      s.emit('room:join', {
        roomCode: 'PN1234',
        playerId: 'u_someone_else',
      });
    });
    s.once('room:error', (payload) => {
      clearTimeout(timer);
      s.disconnect();
      resolve(payload.message);
    });
    s.once('connect_error', (err) => {
      clearTimeout(timer);
      s.disconnect();
      reject(err);
    });
  });

  assert.match(errorMsg, /identity mismatch/i);
});
