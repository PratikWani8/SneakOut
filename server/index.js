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
import { optionalAuth, requireAuth, signToken } from './middleware/auth.js';
import { UserModel } from './models/User.js';
import { PlayerStatsModel } from './models/PlayerStats.js';
import { RoomModel } from './models/Room.js';
import { MatchModel } from './models/Match.js';
import { ShopItemModel } from './models/ShopItem.js';
import { attachMatchSockets } from './socket/matchSocket.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PATCH'],
    credentials: true,
  })
);
app.use(express.json({ limit: '16kb' }));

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

app.use('/api/', apiLimiter);

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PATCH'],
    credentials: true,
  },
});

attachMatchSockets(io);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLAYER_NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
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
    ownedUpgrades: u.ownedUpgrades || [],
    achievements: u.achievements || [],
    createdAt: u.createdAt,
    updatedAt: u.updatedAt || u.createdAt,
  };
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'PN';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    dbMode: isMongoConnected ? 'mongodb' : 'in-memory-fallback',
  });
});

// ================= AUTHENTICATION =================
app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const cleanEmail = email.trim().toLowerCase();

    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({
        error: 'Password must be between 6 and 128 characters.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    if (isMongoConnected) {
      const existing = await UserModel.findOne({ email: cleanEmail });
      if (existing) {
        return res
          .status(409)
          .json({ error: 'An account with this email already exists.' });
      }
      const user = await UserModel.create({
        username: '',
        profileCompleted: false,
        email: cleanEmail,
        password: hashedPassword,
        gems: 100,
      });
      await PlayerStatsModel.create({ userId: user._id });
      const token = signToken({ userId: String(user._id), email: cleanEmail });
      return res.status(201).json({ token, user: sanitizeUser(user) });
    }

    if (memoryStore.usersByEmail.has(cleanEmail)) {
      return res
        .status(409)
        .json({ error: 'An account with this email already exists.' });
    }
    const id = `u_${Date.now()}`;
    const now = new Date();
    const user = {
      id,
      username: '',
      usernameNormalized: null,
      profileCompleted: false,
      email: cleanEmail,
      password: hashedPassword,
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
    const token = signToken({ userId: id, email: cleanEmail });
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password must be strings.' });
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (isMongoConnected) {
      const user = await UserModel.findOne({ email: cleanEmail });
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const stats = await PlayerStatsModel.findOne({ userId: user._id });
      const token = signToken({ userId: String(user._id), email: cleanEmail });
      return res.json({ token, user: sanitizeUser(user), stats });
    }

    const uid = memoryStore.usersByEmail.get(cleanEmail);
    const user = uid ? memoryStore.users.get(uid) : null;
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const token = signToken({ userId: user.id, email: cleanEmail });
    return res.json({
      token,
      user: sanitizeUser(user),
      stats: memoryStore.statsByUser.get(user.id) || null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  return res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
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
    const rand = Math.floor(100 + Math.random() * 900);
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
app.post('/api/player/check-username', optionalAuth, async (req, res) => {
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
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/player/profile', requireAuth, async (req, res) => {
  const { userId } = req.auth;
  if (isMongoConnected) {
    const user = await UserModel.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user: sanitizeUser(user) });
  }
  const user = memoryStore.users.get(userId);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  return res.json({ user: sanitizeUser(user) });
});

app.patch('/api/player/profile', requireAuth, async (req, res) => {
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
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/player/account', requireAuth, async (req, res) => {
  try {
    const { userId } = req.auth;

    if (isMongoConnected) {
      const user = await UserModel.findById(userId);
      if (!user) return res.status(404).json({ error: 'User not found.' });
      await PlayerStatsModel.deleteMany({ userId: user._id });
      await UserModel.deleteOne({ _id: user._id });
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
    return res.json({ ok: true, message: 'Account permanently deleted.' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/player/stats', requireAuth, async (req, res) => {
  const { userId } = req.auth;
  if (isMongoConnected) {
    const stats = await PlayerStatsModel.findOne({ userId });
    return res.json({ stats });
  }
  return res.json({ stats: memoryStore.statsByUser.get(userId) || null });
});

// ================= ROOMS =================
app.post('/api/rooms', optionalAuth, async (req, res) => {
  try {
    const { username, playerId, settings } = req.body || {};
    const hostId = req.auth?.userId || (typeof playerId === 'string' ? playerId.trim() : `host_${Date.now()}`);
    const cleanUsername =
      typeof username === 'string' && username.trim()
        ? username.trim().slice(0, 24)
        : 'PuneExplorer';

    const roomCode = generateRoomCode();
    const initialMember = {
      id: hostId,
      username: cleanUsername,
      role: 'random',
      ready: true,
      isHost: true,
      avatarColor: '#58cc02',
    };
    const safeSettings = {
      arenaSize: [300, 500, 800].includes(settings?.arenaSize) ? settings.arenaSize : 300,
      pace: ['demo', 'standard'].includes(settings?.pace) ? settings.pace : 'demo',
      mode: ['simulation', 'gps'].includes(settings?.mode) ? settings.mode : 'simulation',
      presetId: typeof settings?.presetId === 'string' ? settings.presetId : 'shivajinagar',
      teamSize: [2, 4, 6].includes(settings?.teamSize) ? settings.teamSize : 6,
      includeBots: typeof settings?.includeBots === 'boolean' ? settings.includeBots : true,
    };

    if (isMongoConnected) {
      const room = await RoomModel.create({
        roomCode,
        hostId,
        players: [initialMember],
        settings: safeSettings,
      });
      return res.status(201).json({
        room: {
          roomId: String(room._id),
          roomCode: room.roomCode,
          hostId: room.hostId,
          members: room.players,
          settings: room.settings,
          status: room.status,
        },
      });
    }

    const roomId = `room_${Date.now()}`;
    const room = {
      roomId,
      roomCode,
      hostId,
      players: [initialMember],
      settings: safeSettings,
      status: 'waiting',
      createdAt: new Date(),
    };
    memoryStore.rooms.set(roomId, room);
    memoryStore.roomCodeIndex.set(roomCode, roomId);
    return res.status(201).json({
      room: {
        roomId,
        roomCode,
        hostId,
        members: room.players,
        settings: room.settings,
        status: room.status,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/rooms/join', optionalAuth, async (req, res) => {
  try {
    const { roomCode, username, playerId } = req.body || {};
    if (typeof roomCode !== 'string') {
      return res.status(400).json({ error: 'Room code must be a string.' });
    }
    const code = roomCode.trim().toUpperCase();
    if (!ROOM_CODE_RE.test(code)) {
      return res.status(400).json({ error: 'Invalid room code format.' });
    }
    const pid = req.auth?.userId || (typeof playerId === 'string' ? playerId.trim() : `p_${Date.now()}`);
    const cleanUsername =
      typeof username === 'string' && username.trim()
        ? username.trim().slice(0, 24)
        : 'Explorer';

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
    const maxPlayers = room.settings?.teamSize || 6;
    if ((room.players || []).length >= maxPlayers) {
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

    const roomId = String(room._id || room.roomId);
    const formatted = {
      roomId,
      roomCode: room.roomCode,
      hostId: room.hostId,
      members: room.players,
      settings: room.settings,
      status: room.status,
    };
    io.to(`room:${roomId}`).emit('room:update', formatted);
    return res.json({ room: formatted });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/rooms/:roomId', async (req, res) => {
  const { roomId } = req.params;
  const room = isMongoConnected
    ? await RoomModel.findById(roomId).catch(() => null)
    : memoryStore.rooms.get(roomId);
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  return res.json({
    room: {
      roomId: String(room._id || room.roomId),
      roomCode: room.roomCode,
      hostId: room.hostId,
      members: room.players,
      settings: room.settings,
      status: room.status,
    },
  });
});

app.post('/api/rooms/:roomId/leave', async (req, res) => {
  const { roomId } = req.params;
  const { playerId } = req.body || {};
  if (typeof playerId !== 'string') {
    return res.status(400).json({ error: 'playerId required.' });
  }
  const room = isMongoConnected
    ? await RoomModel.findById(roomId).catch(() => null)
    : memoryStore.rooms.get(roomId);
  if (!room) return res.json({ ok: true });

  room.players = (room.players || []).filter((p) => p.id !== playerId);
  if (room.players.length > 0 && room.hostId === playerId) {
    room.hostId = room.players[0].id;
    room.players[0].isHost = true;
  }
  if (isMongoConnected) await room.save();
  io.to(`room:${roomId}`).emit('room:update', {
    roomId: String(room._id || room.roomId),
    roomCode: room.roomCode,
    hostId: room.hostId,
    members: room.players,
    settings: room.settings,
    status: room.status,
  });
  return res.json({ ok: true });
});

// ================= MATCHES =================
app.post('/api/matches', optionalAuth, async (req, res) => {
  const { roomId, players, roles, gameMode, zoneRadius } = req.body || {};
  const safeMode = ['simulation', 'gps'].includes(gameMode) ? gameMode : 'simulation';
  const safeRadius = [300, 500, 800].includes(zoneRadius) ? zoneRadius : 300;
  if (isMongoConnected) {
    const match = await MatchModel.create({
      roomId: typeof roomId === 'string' ? roomId : null,
      players: Array.isArray(players) ? players.slice(0, 6) : [],
      roles: roles && typeof roles === 'object' ? roles : {},
      gameMode: safeMode,
      zoneRadius: safeRadius,
    });
    return res.status(201).json({ match });
  }
  const id = `match_${Date.now()}`;
  const match = {
    _id: id,
    roomId: typeof roomId === 'string' ? roomId : null,
    players: Array.isArray(players) ? players.slice(0, 6) : [],
    roles: roles && typeof roles === 'object' ? roles : {},
    gameMode: safeMode,
    gamePhase: 'HIDER_SCATTER',
    zoneRadius: safeRadius,
    matchStatus: 'pending',
    startTime: new Date(),
  };
  memoryStore.matches.set(id, match);
  return res.status(201).json({ match });
});

app.get('/api/matches/:matchId', async (req, res) => {
  const { matchId } = req.params;
  const match = isMongoConnected
    ? await MatchModel.findById(matchId).catch(() => null)
    : memoryStore.matches.get(matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  return res.json({ match });
});

app.post('/api/matches/:matchId/start', async (req, res) => {
  const { matchId } = req.params;
  const match = isMongoConnected
    ? await MatchModel.findById(matchId).catch(() => null)
    : memoryStore.matches.get(matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  match.matchStatus = 'active';
  match.startTime = new Date();
  if (isMongoConnected) await match.save();
  return res.json({ match });
});

app.post('/api/matches/:matchId/end', async (req, res) => {
  const { matchId } = req.params;
  const match = isMongoConnected
    ? await MatchModel.findById(matchId).catch(() => null)
    : memoryStore.matches.get(matchId);
  if (!match) return res.status(404).json({ error: 'Match not found.' });
  if (match.matchStatus === 'completed') {
    return res.status(409).json({ error: 'Match already finalized.' });
  }
  match.matchStatus = 'completed';
  match.endTime = new Date();
  match.results = req.body?.results || null;
  if (isMongoConnected) await match.save();
  return res.json({ match });
});

app.post('/api/matches/client-complete', requireAuth, async (req, res) => {
  const { userId } = req.auth;
  const { matchId, won, xpEarned, nextLevel, nextStreak, statsDelta, unlockedAchievements } =
    req.body || {};

  if (typeof matchId !== 'string' || !matchId.trim()) {
    return res.status(400).json({ error: 'matchId required.' });
  }

  // Authoritative reward calculation (10 win / 2 loss, never blindly trusting client gems)
  const safeGems = won ? 10 : 2;
  const safeXp = Math.min(200, Math.max(10, Number(xpEarned || 35)));

  if (isMongoConnected) {
    const user = await UserModel.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.claimedMatchIds.includes(matchId)) {
      return res.status(409).json({ error: 'Rewards already claimed for this match.' });
    }
    user.claimedMatchIds.push(matchId);
    user.gems += safeGems;
    user.xp += safeXp;
    if (typeof nextLevel === 'number' && nextLevel >= user.level) user.level = nextLevel;
    if (typeof nextStreak === 'number' && nextStreak >= 1) user.streak = nextStreak;
    if (Array.isArray(unlockedAchievements)) {
      const validAchs = unlockedAchievements.filter((a) => typeof a === 'string');
      user.achievements = Array.from(new Set([...user.achievements, ...validAchs]));
    }
    await user.save();

    const stats = await PlayerStatsModel.findOne({ userId });
    if (stats && statsDelta) {
      stats.matchesPlayed += 1;
      stats.matchesWon += won ? 1 : 0;
      stats.distanceWalked += Math.min(10000, Math.max(0, Number(statsDelta.distanceWalked || 0)));
      stats.hidersTagged += Math.min(10, Math.max(0, Number(statsDelta.hidersTagged || 0)));
      stats.totalScans += Math.min(50, Math.max(0, Number(statsDelta.totalScans || 0)));
      stats.winRate = Math.round((stats.matchesWon / stats.matchesPlayed) * 100);
      await stats.save();
    }
    return res.json({ ok: true, user: sanitizeUser(user) });
  }

  const user = memoryStore.users.get(userId);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.claimedMatchIds.includes(matchId)) {
    return res.status(409).json({ error: 'Rewards already claimed for this match.' });
  }
  user.claimedMatchIds.push(matchId);
  user.gems += safeGems;
  user.xp += safeXp;
  return res.json({ ok: true, user: sanitizeUser(user) });
});

// ================= SHOP =================
app.get('/api/shop/items', async (_req, res) => {
  if (isMongoConnected) {
    const items = await ShopItemModel.find();
    return res.json({ items });
  }
  return res.json({ items: memoryStore.shopItems });
});

app.post('/api/shop/purchase', requireAuth, async (req, res) => {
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
    const user = await UserModel.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.ownedUpgrades.includes(upgradeId)) {
      return res.status(409).json({ error: 'Upgrade already owned.' });
    }
    if (user.gems < shopItem.cost) {
      return res.status(400).json({ error: 'Insufficient gems.' });
    }
    user.gems -= shopItem.cost;
    user.ownedUpgrades.push(upgradeId);
    await user.save();
    return res.json({ gems: user.gems, ownedUpgrades: user.ownedUpgrades });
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
        .select('username xp level');
      return res.json({ leaderboard: users });
    }
    const users = Array.from(memoryStore.users.values())
      .filter((u) => typeof u.username === 'string' && u.username.trim().length > 0)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 50)
      .map((u) => ({ id: u.id, username: u.username, xp: u.xp, level: u.level }));
    return res.json({ leaderboard: users });
  } catch (err) {
    console.warn('[Leaderboard] Falling back to empty list:', err.message);
    return res.json({ leaderboard: [] });
  }
});

app.get('/api/achievements', requireAuth, async (req, res) => {
  const { userId } = req.auth;
  const user = isMongoConnected
    ? await UserModel.findById(userId)
    : memoryStore.users.get(userId);
  return res.json({ achievements: user?.achievements || [] });
});

app.post('/api/achievements/claim', requireAuth, async (req, res) => {
  const { userId } = req.auth;
  const { achievementId } = req.body || {};
  if (typeof achievementId !== 'string' || !achievementId.trim()) {
    return res.status(400).json({ error: 'achievementId required.' });
  }
  if (isMongoConnected) {
    const user = await UserModel.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.achievements.includes(achievementId)) {
      return res.status(409).json({ error: 'Achievement already claimed.' });
    }
    user.achievements.push(achievementId);
    user.gems += 5;
    await user.save();
    return res.json({ achievements: user.achievements, gems: user.gems });
  }
  const user = memoryStore.users.get(userId);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.achievements.includes(achievementId)) {
    return res.status(409).json({ error: 'Achievement already claimed.' });
  }
  user.achievements.push(achievementId);
  user.gems += 5;
  return res.json({ achievements: user.achievements, gems: user.gems });
});

async function start() {
  await connectDatabase();
  server.listen(env.PORT, () => {
    console.log(
      `[Server] SneakOut backend (${env.NODE_ENV}) listening on http://localhost:${env.PORT}`
    );
  });
}

start();
