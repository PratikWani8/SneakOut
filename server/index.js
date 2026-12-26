import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { Server } from 'socket.io';
import { env } from './env.js';
import {
  connectDatabase,
  DEFAULT_SHOP_ITEMS,
  isMongoConnected,
  memoryStore,
} from './db.js';
import {
  clearAuthCookie,
  optionalAuth,
  requireAuth,
  revokeToken,
  setAuthCookie,
  signToken,
} from './middleware/auth.js';
import { UserModel } from './models/User.js';
import { PlayerStatsModel } from './models/PlayerStats.js';
import { RoomModel } from './models/Room.js';
import { MatchModel } from './models/Match.js';
import { ShopItemModel } from './models/ShopItem.js';
import { attachMatchSockets } from './socket/matchSocket.js';
import {
  ALLOWED_ACHIEVEMENTS,
  computeSafeLevelFromXp,
  EMAIL_RE,
  isValidSafeId,
  PLAYER_NAME_RE,
  ROOM_CODE_RE,
  sanitizeNoSqlMiddleware,
  validatePasswordStrength,
} from './security/validators.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.IS_PRODUCTION ? 1 : false);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://unpkg.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https://*.tile.openstreetmap.org'],
        connectSrc: ["'self'", 'ws:', 'wss:', 'https://nominatim.openstreetmap.org', ...env.CORS_ORIGINS],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    hsts: env.IS_PRODUCTION
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / non-browser requests with no Origin header
      if (!origin || env.CORS_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
    maxAge: 600,
  })
);

app.use(express.json({ limit: '16kb' }));
app.use(sanitizeNoSqlMiddleware);

const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Try again later.' },
});

const sensitiveActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment.' },
});

app.use('/api/', apiLimiter);

export const server = http.createServer(app);
server.requestTimeout = 15000;
server.headersTimeout = 16000;
server.keepAliveTimeout = 5000;

export const io = new Server(server, {
  cors: {
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
  maxHttpBufferSize: 16 * 1024, // 16KB payload cap on Socket.IO frames
});

attachMatchSockets(io);

// Precomputed dummy hash to equalize login timing when email does not exist
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 12);

const BLOCKED_NAME_TERMS = [
  'admin',
  'moderator',
  'system',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'porn',
  'nazi',
];

function validatePlayerName(rawName) {
  if (typeof rawName !== 'string') {
    return { ok: false, error: 'Player name must be text.' };
  }
  const clean = rawName.trim();
  if (clean.length < 3) {
    return { ok: false, error: 'Player name must be at least 3 characters.' };
  }
  if (clean.length > 16) {
    return { ok: false, error: 'Player name must be at most 16 characters.' };
  }
  if (!PLAYER_NAME_RE.test(clean)) {
    return {
      ok: false,
      error: 'Only letters, numbers, and underscores are allowed.',
    };
  }
  const normalized = clean.toLowerCase();
  if (BLOCKED_NAME_TERMS.some((term) => normalized.includes(term))) {
    return {
      ok: false,
      error: 'That name is not allowed. Please choose another.',
    };
  }
  return { ok: true, clean, normalized };
}

async function isUsernameTaken(normalized, excludeUserId = null) {
  if (isMongoConnected) {
    const query = { usernameNormalized: normalized };
    if (excludeUserId) {
      query._id = { $ne: excludeUserId };
    }
    const existing = await UserModel.findOne(query).select('_id');
    return Boolean(existing);
  }
  const ownerId = memoryStore.usersByUsername.get(normalized);
  return Boolean(ownerId && ownerId !== excludeUserId);
}

function sanitizeUser(u) {
  return {
    id: String(u._id || u.id),
    username: u.username || '',
    email: u.email,
    profileCompleted: Boolean(u.profileCompleted && u.username),
    gems: u.gems,
    xp: u.xp,
    level: u.level,
    streak: u.streak,
    ownedUpgrades: Array.isArray(u.ownedUpgrades) ? u.ownedUpgrades : [],
    achievements: Array.isArray(u.achievements) ? u.achievements : [],
    createdAt: u.createdAt,
    updatedAt: u.updatedAt || u.createdAt,
  };
}

function sanitizeRoom(room) {
  return {
    roomId: String(room._id || room.roomId),
    roomCode: room.roomCode,
    hostId: room.hostId,
    members: (room.players || []).map((p) => ({
      id: p.id,
      username: p.username,
      role: p.role,
      ready: Boolean(p.ready),
      isHost: Boolean(p.isHost),
      avatarColor: p.avatarColor || '#1cb0f6',
    })),
    settings: room.settings,
    status: room.status,
  };
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'PN';
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

function getClientError(err, fallback = 'An unexpected error occurred.') {
  if (!env.IS_PRODUCTION && err?.message) {
    return err.message;
  }
  return fallback;
}

// Health check (minimal non-sensitive metadata)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// ================= AUTHENTICATION =================
app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const cleanEmail = email.trim().toLowerCase();

    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 254) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.ok) {
      return res.status(400).json({ error: pwCheck.error });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    if (isMongoConnected) {
      const existing = await UserModel.findOne({ email: cleanEmail }).select('_id');
      if (existing) {
        return res
          .status(409)
          .json({ error: 'Unable to create account with the provided details.' });
      }
      const user = await UserModel.create({
        username: '',
        profileCompleted: false,
        email: cleanEmail,
        password: hashedPassword,
        tokenVersion: 0,
        gems: 100,
      });
      await PlayerStatsModel.create({ userId: user._id });
      const token = signToken({ userId: String(user._id), tv: 0 });
      setAuthCookie(res, token);
      return res.status(201).json({ token, user: sanitizeUser(user) });
    }

    if (memoryStore.usersByEmail.has(cleanEmail)) {
      return res
        .status(409)
        .json({ error: 'Unable to create account with the provided details.' });
    }
    const id = `u_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date();
    const user = {
      id,
      username: '',
      usernameNormalized: null,
      profileCompleted: false,
      email: cleanEmail,
      password: hashedPassword,
      tokenVersion: 0,
      gems: 100,
      xp: 0,
      level: 1,
      streak: 1,
      ownedUpgrades: [],
      achievements: [],
      claimedMatchIds: [],
      createdAt: now,
      updatedAt: now,
    };
    memoryStore.users.set(id, user);
    memoryStore.usersByEmail.set(cleanEmail, id);
    memoryStore.statsByUser.set(id, {
      userId: id,
      matchesPlayed: 0,
      matchesWon: 0,
      distanceWalked: 0,
      hidersTagged: 0,
      totalScans: 0,
      winRate: 0,
    });
    const token = signToken({ userId: id, tv: 0 });
    setAuthCookie(res, token);
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err, 'Registration failed.') });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password must be strings.' });
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 254 || password.length > 128) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (isMongoConnected) {
      const user = await UserModel.findOne({ email: cleanEmail }).select('+password');
      const passwordOk = user
        ? await bcrypt.compare(password, user.password)
        : await bcrypt.compare(password, DUMMY_PASSWORD_HASH).then(() => false);
      if (!user || !passwordOk) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const stats = await PlayerStatsModel.findOne({ userId: user._id });
      const token = signToken({
        userId: String(user._id),
        tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0,
      });
      setAuthCookie(res, token);
      return res.json({ token, user: sanitizeUser(user), stats });
    }

    const uid = memoryStore.usersByEmail.get(cleanEmail);
    const user = uid ? memoryStore.users.get(uid) : null;
    const passwordOk = user
      ? await bcrypt.compare(password, user.password)
      : await bcrypt.compare(password, DUMMY_PASSWORD_HASH).then(() => false);
    if (!user || !passwordOk) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = signToken({
      userId: user.id,
      tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0,
    });
    setAuthCookie(res, token);
    return res.json({
      token,
      user: sanitizeUser(user),
      stats: memoryStore.statsByUser.get(user.id) || null,
    });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err, 'Login failed.') });
  }
});

app.post('/api/auth/logout', optionalAuth, async (req, res) => {
  try {
    if (req.auth?.jti) {
      revokeToken(req.auth);
    }
    if (req.auth?.userId) {
      if (isMongoConnected) {
        await UserModel.updateOne(
          { _id: req.auth.userId },
          { $inc: { tokenVersion: 1 } }
        ).catch(() => {});
      } else {
        const user = memoryStore.users.get(req.auth.userId);
        if (user) {
          user.tokenVersion = (user.tokenVersion || 0) + 1;
        }
      }
    }
  } finally {
    clearAuthCookie(res);
  }
  return res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const { userId } = req.auth;
    if (isMongoConnected) {
      const user = await UserModel.findById(userId);
      if (!user) return res.status(404).json({ error: 'User not found.' });
      const stats = await PlayerStatsModel.findOne({ userId });
      return res.json({ user: sanitizeUser(user), stats });
    }
    const user = memoryStore.users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({
      user: sanitizeUser(user),
      stats: memoryStore.statsByUser.get(userId) || null,
    });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

async function generateUsernameSuggestions(baseClean, excludeUserId = null) {
  const stem = baseClean.slice(0, 11);
  const suffixes = ['_01', '_07', '_99', '_x', '_pro', '_go', '12', '24', '77', '88'];
  const suggestions = [];

  for (const suffix of suffixes) {
    if (suggestions.length >= 3) break;
    const candidate = `${stem}${suffix}`.slice(0, 16);
    const v = validatePlayerName(candidate);
    if (!v.ok) continue;
    if (!(await isUsernameTaken(v.normalized, excludeUserId))) {
      suggestions.push(v.clean);
    }
  }

  let attempts = 0;
  while (suggestions.length < 3 && attempts < 10) {
    attempts += 1;
    const rand = crypto.randomInt(100, 1000);
    const candidate = `${baseClean.slice(0, 12)}_${rand}`.slice(0, 16);
    const v = validatePlayerName(candidate);
    if (
      v.ok &&
      !suggestions.includes(v.clean) &&
      !(await isUsernameTaken(v.normalized, excludeUserId))
    ) {
      suggestions.push(v.clean);
    }
  }

  return suggestions;
}

// ================= PLAYER =================
app.post('/api/player/check-username', sensitiveActionLimiter, optionalAuth, async (req, res) => {
  try {
    const { username } = req.body || {};
    const validation = validatePlayerName(username);
    if (!validation.ok) {
      return res.json({ available: false, reason: validation.error, suggestions: [] });
    }
    const excludeId = req.auth?.userId || null;
    const taken = await isUsernameTaken(validation.normalized, excludeId);
    if (taken) {
      const suggestions = await generateUsernameSuggestions(
        validation.clean,
        excludeId
      );
      return res.json({
        available: false,
        reason: 'Username already taken.',
        suggestions,
      });
    }
    return res.json({
      available: true,
      cleanUsername: validation.clean,
      suggestions: [],
    });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.get('/api/player/profile', requireAuth, async (req, res) => {
  try {
    const { userId } = req.auth;
    if (isMongoConnected) {
      const user = await UserModel.findById(userId);
      if (!user) return res.status(404).json({ error: 'User not found.' });
      return res.json({ user: sanitizeUser(user) });
    }
    const user = memoryStore.users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.patch('/api/player/profile', requireAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { userId } = req.auth;
    const { username } = req.body || {};
    if (username === undefined) {
      return res.status(400).json({ error: 'No valid profile fields provided.' });
    }

    const validation = validatePlayerName(username);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    const taken = await isUsernameTaken(validation.normalized, userId);
    if (taken) {
      return res.status(409).json({
        error: 'This player name is already taken. Please choose another.',
      });
    }

    if (isMongoConnected) {
      const user = await UserModel.findById(userId);
      if (!user) return res.status(404).json({ error: 'User not found.' });
      user.username = validation.clean;
      user.usernameNormalized = validation.normalized;
      user.profileCompleted = true;
      user.updatedAt = new Date();
      await user.save();
      return res.json({ user: sanitizeUser(user) });
    }

    const user = memoryStore.users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.usernameNormalized && user.usernameNormalized !== validation.normalized) {
      memoryStore.usersByUsername.delete(user.usernameNormalized);
    }
    user.username = validation.clean;
    user.usernameNormalized = validation.normalized;
    user.profileCompleted = true;
    user.updatedAt = new Date();
    memoryStore.usersByUsername.set(validation.normalized, userId);
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.delete('/api/player/account', requireAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { userId } = req.auth;
    if (req.auth?.jti) {
      revokeToken(req.auth);
    }

    if (isMongoConnected) {
      const user = await UserModel.findById(userId);
      if (!user) return res.status(404).json({ error: 'User not found.' });
      await PlayerStatsModel.deleteMany({ userId: user._id });
      await UserModel.deleteOne({ _id: user._id });
      clearAuthCookie(res);
      return res.json({ ok: true, message: 'Account permanently deleted.' });
    }

    const user = memoryStore.users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.email) memoryStore.usersByEmail.delete(user.email);
    if (user.usernameNormalized) {
      memoryStore.usersByUsername.delete(user.usernameNormalized);
    }
    memoryStore.statsByUser.delete(userId);
    memoryStore.users.delete(userId);
    clearAuthCookie(res);
    return res.json({ ok: true, message: 'Account permanently deleted.' });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.get('/api/player/stats', requireAuth, async (req, res) => {
  try {
    const { userId } = req.auth;
    const stats = isMongoConnected
      ? await PlayerStatsModel.findOne({ userId })
      : memoryStore.statsByUser.get(userId);
    return res.json({ stats: stats || null });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

// ================= ROOMS =================
app.post('/api/rooms', optionalAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { username, playerId, settings } = req.body || {};
    if (!req.auth && !env.ALLOW_GUEST_SOCKETS) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const hostId =
      req.auth?.userId ||
      (isValidSafeId(playerId) ? playerId.trim() : null);
    if (!hostId) {
      return res.status(400).json({ error: 'Valid playerId is required.' });
    }

    let cleanUsername = 'Explorer';
    if (req.auth?.userId) {
      const dbUser = isMongoConnected
        ? await UserModel.findById(req.auth.userId).select('username')
        : memoryStore.users.get(req.auth.userId);
      if (dbUser?.username) cleanUsername = dbUser.username;
    } else if (typeof username === 'string' && username.trim()) {
      cleanUsername = username.trim().replace(/[^A-Za-z0-9_ -]/g, '').slice(0, 20) || 'Explorer';
    }

    const roomCode = generateRoomCode();
    const initialMember = {
      id: hostId,
      username: cleanUsername,
      role: 'random',
      ready: true,
      isHost: true,
      avatarColor: '#58cc02',
    };
    const safePresetId =
      typeof settings?.presetId === 'string' && /^[A-Za-z0-9_-]{2,40}$/.test(settings.presetId)
        ? settings.presetId
        : 'shivajinagar';
    const safeSettings = {
      arenaSize: [300, 500, 800].includes(settings?.arenaSize) ? settings.arenaSize : 300,
      pace: ['demo', 'standard'].includes(settings?.pace) ? settings.pace : 'demo',
      mode: ['simulation', 'gps'].includes(settings?.mode) ? settings.mode : 'simulation',
      presetId: safePresetId,
      teamSize: [2, 4, 6].includes(settings?.teamSize) ? settings.teamSize : 6,
      includeBots: typeof settings?.includeBots === 'boolean' ? settings.includeBots : true,
    };

    if (isMongoConnected) {
      const room = await RoomModel.create({
        roomCode,
        hostId,
        players: [initialMember],
        settings: safeSettings,
        status: 'waiting',
      });
      return res.status(201).json({ room: sanitizeRoom(room) });
    }

    const roomId = `room_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const room = {
      roomId,
      roomCode,
      hostId,
      players: [initialMember],
      settings: safeSettings,
      status: 'waiting',
    };
    memoryStore.rooms.set(roomId, room);
    memoryStore.roomCodeIndex.set(roomCode, roomId);
    return res.status(201).json({ room: sanitizeRoom(room) });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.post('/api/rooms/join', optionalAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { roomCode, username, playerId } = req.body || {};
    if (!req.auth && !env.ALLOW_GUEST_SOCKETS) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (typeof roomCode !== 'string') {
      return res.status(400).json({ error: 'Room code must be a string.' });
    }
    const code = roomCode.trim().toUpperCase();
    if (!ROOM_CODE_RE.test(code)) {
      return res.status(400).json({ error: 'Invalid room code format.' });
    }
    const pid =
      req.auth?.userId ||
      (isValidSafeId(playerId) ? playerId.trim() : null);
    if (!pid) {
      return res.status(400).json({ error: 'Valid playerId is required.' });
    }

    let cleanUsername = 'Explorer';
    if (req.auth?.userId) {
      const dbUser = isMongoConnected
        ? await UserModel.findById(req.auth.userId).select('username')
        : memoryStore.users.get(req.auth.userId);
      if (dbUser?.username) cleanUsername = dbUser.username;
    } else if (typeof username === 'string' && username.trim()) {
      cleanUsername = username.trim().replace(/[^A-Za-z0-9_ -]/g, '').slice(0, 20) || 'Explorer';
    }

    let room = null;
    if (isMongoConnected) {
      room = await RoomModel.findOne({ roomCode: code });
    } else {
      const rid = memoryStore.roomCodeIndex.get(code);
      room = rid ? memoryStore.rooms.get(rid) : null;
    }

    if (!room) {
      return res.status(404).json({ error: 'Invalid room code.' });
    }
    if (room.status === 'in_match') {
      return res.status(409).json({ error: 'Match has already started.' });
    }
    const maxPlayers = [2, 4, 6].includes(room.settings?.teamSize)
      ? room.settings.teamSize
      : 6;
    if (
      !room.players.some((p) => p.id === pid) &&
      (room.players || []).length >= maxPlayers
    ) {
      return res.status(409).json({ error: `Room is full (max ${maxPlayers} players).` });
    }

    if (!room.players.some((p) => p.id === pid)) {
      room.players.push({
        id: pid,
        username: cleanUsername,
        role: 'random',
        ready: false,
        isHost: false,
        avatarColor: '#1cb0f6',
      });
      if (isMongoConnected) await room.save();
    }

    const formatted = sanitizeRoom(room);
    io.to(`room:${formatted.roomId}`).emit('room:update', formatted);
    return res.json({ room: formatted });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.get('/api/rooms/:roomId', requireAuth, async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!isValidSafeId(roomId)) {
      return res.status(400).json({ error: 'Invalid roomId.' });
    }
    const room = isMongoConnected
      ? await RoomModel.findById(roomId).catch(() => null)
      : memoryStore.rooms.get(roomId);
    if (!room) return res.status(404).json({ error: 'Room not found.' });

    const isMember = (room.players || []).some((p) => p.id === req.auth.userId);
    if (!isMember) {
      return res.status(403).json({ error: 'Access denied: not a room member.' });
    }
    return res.json({ room: sanitizeRoom(room) });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.post('/api/rooms/:roomId/leave', requireAuth, async (req, res) => {
  try {
    const { roomId } = req.params;
    if (!isValidSafeId(roomId)) {
      return res.status(400).json({ error: 'Invalid roomId.' });
    }
    // Always derive actor strictly from verified JWT (never allow kicking arbitrary playerId)
    const actorId = req.auth.userId;
    const room = isMongoConnected
      ? await RoomModel.findById(roomId).catch(() => null)
      : memoryStore.rooms.get(roomId);
    if (!room) return res.json({ ok: true });

    if (!(room.players || []).some((p) => p.id === actorId)) {
      return res.status(403).json({ error: 'Not a member of this room.' });
    }

    room.players = room.players.filter((p) => p.id !== actorId);
    if (room.players.length > 0 && room.hostId === actorId) {
      room.hostId = room.players[0].id;
      room.players[0].isHost = true;
    }
    if (isMongoConnected) await room.save();
    io.to(`room:${roomId}`).emit('room:update', sanitizeRoom(room));
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

// ================= MATCHES =================
app.post('/api/matches', requireAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { roomId, gameMode, zoneRadius } = req.body || {};
    if (typeof roomId === 'string' && !isValidSafeId(roomId)) {
      return res.status(400).json({ error: 'Invalid roomId.' });
    }
    const safeMode = ['simulation', 'gps'].includes(gameMode) ? gameMode : 'simulation';
    const safeRadius = [300, 500, 800].includes(zoneRadius) ? zoneRadius : 300;
    const hostId = req.auth.userId;

    if (roomId) {
      const room = isMongoConnected
        ? await RoomModel.findById(roomId).catch(() => null)
        : memoryStore.rooms.get(roomId);
      if (!room || room.hostId !== hostId) {
        return res.status(403).json({ error: 'Only the room host can create a match.' });
      }
    }

    if (isMongoConnected) {
      const match = await MatchModel.create({
        roomId: roomId || null,
        players: [{ id: hostId }],
        roles: { [hostId]: 'hider' },
        gameMode: safeMode,
        zoneRadius: safeRadius,
      });
      return res.status(201).json({ match });
    }

    const id = `match_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const match = {
      _id: id,
      roomId: roomId || null,
      hostId,
      players: [{ id: hostId }],
      roles: { [hostId]: 'hider' },
      gameMode: safeMode,
      gamePhase: 'HIDER_SCATTER',
      zoneRadius: safeRadius,
      matchStatus: 'pending',
      startTime: new Date(),
    };
    memoryStore.matches.set(id, match);
    return res.status(201).json({ match });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.get('/api/matches/:matchId', requireAuth, async (req, res) => {
  try {
    const { matchId } = req.params;
    if (!isValidSafeId(matchId)) {
      return res.status(400).json({ error: 'Invalid matchId.' });
    }
    const match = isMongoConnected
      ? await MatchModel.findById(matchId).catch(() => null)
      : memoryStore.matches.get(matchId);
    if (!match) return res.status(404).json({ error: 'Match not found.' });

    const isParticipant = (match.players || []).some((p) => p?.id === req.auth.userId);
    if (!isParticipant) {
      return res.status(403).json({ error: 'Access denied: not a match participant.' });
    }
    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.post('/api/matches/:matchId/start', requireAuth, async (req, res) => {
  try {
    const { matchId } = req.params;
    if (!isValidSafeId(matchId)) {
      return res.status(400).json({ error: 'Invalid matchId.' });
    }
    const match = isMongoConnected
      ? await MatchModel.findById(matchId).catch(() => null)
      : memoryStore.matches.get(matchId);
    if (!match) return res.status(404).json({ error: 'Match not found.' });

    const ownerId = match.hostId || match.players?.[0]?.id;
    if (ownerId !== req.auth.userId) {
      return res.status(403).json({ error: 'Only the match host can start this match.' });
    }
    if (match.matchStatus !== 'pending') {
      return res.status(409).json({ error: 'Match cannot be started from its current state.' });
    }
    match.matchStatus = 'active';
    match.startTime = new Date();
    if (isMongoConnected) await match.save();
    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.post('/api/matches/:matchId/end', requireAuth, async (req, res) => {
  try {
    const { matchId } = req.params;
    if (!isValidSafeId(matchId)) {
      return res.status(400).json({ error: 'Invalid matchId.' });
    }
    const match = isMongoConnected
      ? await MatchModel.findById(matchId).catch(() => null)
      : memoryStore.matches.get(matchId);
    if (!match) return res.status(404).json({ error: 'Match not found.' });

    const ownerId = match.hostId || match.players?.[0]?.id;
    if (ownerId !== req.auth.userId) {
      return res.status(403).json({ error: 'Only the match host can end this match.' });
    }
    if (match.matchStatus === 'completed') {
      return res.status(409).json({ error: 'Match already finalized.' });
    }
    match.matchStatus = 'completed';
    match.endTime = new Date();
    const winner = req.body?.results?.winner;
    match.results = ['hiders', 'seeker'].includes(winner) ? { winner } : null;
    if (isMongoConnected) await match.save();
    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.post('/api/matches/client-complete', requireAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { userId } = req.auth;
    const { matchId, won, xpEarned, statsDelta, unlockedAchievements } = req.body || {};

    if (!isValidSafeId(matchId)) {
      return res.status(400).json({ error: 'Valid matchId required.' });
    }

    // Server-authoritative reward bounds & allowlisted achievements only
    const safeWon = Boolean(won);
    const safeGems = safeWon ? 10 : 2;
    const safeXp = Math.min(200, Math.max(10, Math.round(Number(xpEarned || 35))));
    const safeAchievements = Array.isArray(unlockedAchievements)
      ? Array.from(
          new Set(
            unlockedAchievements.filter(
              (a) => typeof a === 'string' && ALLOWED_ACHIEVEMENTS.has(a)
            )
          )
        )
      : [];

    if (isMongoConnected) {
      // Atomic conditional update prevents concurrent duplicate claims
      const updated = await UserModel.findOneAndUpdate(
        { _id: userId, claimedMatchIds: { $ne: matchId } },
        {
          $addToSet: {
            claimedMatchIds: matchId,
            ...(safeAchievements.length > 0
              ? { achievements: { $each: safeAchievements } }
              : {}),
          },
          $inc: { gems: safeGems, xp: safeXp },
        },
        { new: true }
      );

      if (!updated) {
        const exists = await UserModel.findById(userId).select('_id');
        if (!exists) return res.status(404).json({ error: 'User not found.' });
        return res.status(409).json({ error: 'Rewards already claimed for this match.' });
      }

      // Compute authoritative level strictly from server XP
      const computedLevel = computeSafeLevelFromXp(updated.xp);
      if (computedLevel !== updated.level) {
        updated.level = computedLevel;
        await updated.save();
      }

      const safeDist = Math.min(10000, Math.max(0, Math.round(Number(statsDelta?.distanceWalked || 0))));
      const safeTags = Math.min(10, Math.max(0, Math.round(Number(statsDelta?.hidersTagged || 0))));
      const safeScans = Math.min(50, Math.max(0, Math.round(Number(statsDelta?.totalScans || 0))));

      const stats = await PlayerStatsModel.findOneAndUpdate(
        { userId },
        {
          $inc: {
            matchesPlayed: 1,
            matchesWon: safeWon ? 1 : 0,
            distanceWalked: safeDist,
            hidersTagged: safeTags,
            totalScans: safeScans,
          },
        },
        { new: true }
      );
      if (stats && stats.matchesPlayed > 0) {
        stats.winRate = Math.round((stats.matchesWon / stats.matchesPlayed) * 100);
        await stats.save();
      }
      return res.json({ ok: true, user: sanitizeUser(updated) });
    }

    const user = memoryStore.users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.claimedMatchIds.includes(matchId)) {
      return res.status(409).json({ error: 'Rewards already claimed for this match.' });
    }
    user.claimedMatchIds.push(matchId);
    user.gems += safeGems;
    user.xp += safeXp;
    user.level = computeSafeLevelFromXp(user.xp);
    if (safeAchievements.length > 0) {
      user.achievements = Array.from(new Set([...user.achievements, ...safeAchievements]));
    }
    return res.json({ ok: true, user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

// ================= SHOP =================
app.get('/api/shop/items', async (_req, res) => {
  try {
    if (isMongoConnected) {
      const items = await ShopItemModel.find().select('-__v');
      return res.json({ items });
    }
    return res.json({ items: memoryStore.shopItems });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.post('/api/shop/purchase', requireAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { userId } = req.auth;
    const { upgradeId } = req.body || {};
    if (typeof upgradeId !== 'string') {
      return res.status(400).json({ error: 'upgradeId must be a string.' });
    }
    const shopItem = DEFAULT_SHOP_ITEMS.find((i) => i.upgradeType === upgradeId);
    if (!shopItem) {
      return res.status(404).json({ error: 'Shop item not found.' });
    }

    if (isMongoConnected) {
      // Atomic conditional update prevents concurrent double-spend or duplicate purchase
      const updated = await UserModel.findOneAndUpdate(
        {
          _id: userId,
          ownedUpgrades: { $ne: upgradeId },
          gems: { $gte: shopItem.cost },
        },
        {
          $inc: { gems: -shopItem.cost },
          $addToSet: { ownedUpgrades: upgradeId },
        },
        { new: true }
      );
      if (!updated) {
        const user = await UserModel.findById(userId).select('gems ownedUpgrades');
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.ownedUpgrades.includes(upgradeId)) {
          return res.status(409).json({ error: 'Upgrade already owned.' });
        }
        return res.status(400).json({ error: 'Insufficient gems.' });
      }
      return res.json({ gems: updated.gems, ownedUpgrades: updated.ownedUpgrades });
    }

    const user = memoryStore.users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.ownedUpgrades.includes(upgradeId)) {
      return res.status(409).json({ error: 'Upgrade already owned.' });
    }
    if (user.gems < shopItem.cost) {
      return res.status(400).json({ error: 'Insufficient gems.' });
    }
    user.gems -= shopItem.cost;
    user.ownedUpgrades.push(upgradeId);
    return res.json({ gems: user.gems, ownedUpgrades: user.ownedUpgrades });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

// ================= LEADERBOARD & ACHIEVEMENTS =================
app.get('/api/leaderboard', async (_req, res) => {
  try {
    if (isMongoConnected) {
      const users = await UserModel.find({
        username: { $exists: true, $ne: '' },
      })
        .sort({ xp: -1 })
        .limit(50)
        .select('username xp level -_id');
      return res.json({ leaderboard: users });
    }
    const users = Array.from(memoryStore.users.values())
      .filter((u) => typeof u.username === 'string' && u.username.trim().length > 0)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 50)
      .map((u) => ({ username: u.username, xp: u.xp, level: u.level }));
    return res.json({ leaderboard: users });
  } catch {
    return res.json({ leaderboard: [] });
  }
});

app.get('/api/achievements', requireAuth, async (req, res) => {
  try {
    const { userId } = req.auth;
    const user = isMongoConnected
      ? await UserModel.findById(userId).select('achievements')
      : memoryStore.users.get(userId);
    return res.json({ achievements: user?.achievements || [] });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

app.post('/api/achievements/claim', requireAuth, sensitiveActionLimiter, async (req, res) => {
  try {
    const { userId } = req.auth;
    const { achievementId } = req.body || {};
    if (typeof achievementId !== 'string' || !ALLOWED_ACHIEVEMENTS.has(achievementId)) {
      return res.status(400).json({ error: 'Invalid achievementId.' });
    }
    const achDef = ALLOWED_ACHIEVEMENTS.get(achievementId);

    if (isMongoConnected) {
      const updated = await UserModel.findOneAndUpdate(
        { _id: userId, achievements: { $ne: achievementId } },
        {
          $addToSet: { achievements: achievementId },
          $inc: { gems: achDef.rewardGems },
        },
        { new: true }
      );
      if (!updated) {
        const exists = await UserModel.findById(userId).select('_id');
        if (!exists) return res.status(404).json({ error: 'User not found.' });
        return res.status(409).json({ error: 'Achievement already claimed.' });
      }
      return res.json({ achievements: updated.achievements, gems: updated.gems });
    }

    const user = memoryStore.users.get(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.achievements.includes(achievementId)) {
      return res.status(409).json({ error: 'Achievement already claimed.' });
    }
    user.achievements.push(achievementId);
    user.gems += achDef.rewardGems;
    return res.json({ achievements: user.achievements, gems: user.gems });
  } catch (err) {
    return res.status(500).json({ error: getClientError(err) });
  }
});

// Unknown API routes -> clean 404 JSON
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// Global error handler (handles malformed JSON without leaking stack traces)
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON payload.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large.' });
  }
  return res.status(500).json({ error: 'Internal server error.' });
});

export async function start() {
  await connectDatabase();
  server.listen(env.PORT, () => {
    console.log(
      `[Server] SneakOut backend (${env.NODE_ENV}) listening on http://localhost:${env.PORT}`
    );
  });
}

// Auto-start only when executed directly (not when imported by automated tests)
const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  start().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
