import crypto from 'crypto';
import { isMongoConnected, memoryStore } from '../db.js';
import { env } from '../env.js';
import { extractTokenFromHeaders, verifyToken } from '../middleware/auth.js';
import { RoomModel } from '../models/Room.js';
import { MatchModel } from '../models/Match.js';
import { UserModel } from '../models/User.js';
import {
  createSocketRateLimiter,
  isValidCoordinate,
  isValidGpsAccuracy,
  isValidPhaseTransition,
  isValidSafeId,
  ROOM_CODE_RE,
} from '../security/validators.js';

const EARTH_RADIUS_M = 6371000;
function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function serverDistanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Active authoritative match states in memory (short-lived, purged on end/TTL)
export const activeLiveMatches = new Map();

// Active 20-second matchmaking lobbies (Real GPS & Simulation)
const GPS_MATCHMAKING_SEC = 20;
const GPS_AVATAR_COLORS = [
  '#58cc02',
  '#1cb0f6',
  '#ff9600',
  '#ce82ff',
  '#ffc800',
  '#ff4b4b',
];
const openGpsLobbyByKey = new Map();
const gpsLobbyById = new Map();

// Per-socket, per-event rate limiter
const socketLimiter = createSocketRateLimiter();

// Periodic cleanup for completed/stale matches (GPS privacy retention policy)
const retentionSweep = setInterval(() => {
  const cutoff = Date.now() - env.MATCH_RETENTION_MS;
  for (const [matchId, match] of activeLiveMatches.entries()) {
    const isCompleted = match.status === 'completed';
    const isStale = (match.updatedAt || match.createdAt || 0) < cutoff;
    if (isCompleted || isStale) {
      match.positions?.clear();
      activeLiveMatches.delete(matchId);
    }
  }
}, 60 * 1000);
retentionSweep.unref?.();

function emitMatchmakingUpdate(io, lobby) {
  const remainingSec = Math.max(
    0,
    Math.ceil((lobby.countdownEndAt - Date.now()) / 1000)
  );
  io.to(`room:${lobby.roomId}`).emit('matchmaking:update', {
    lobbyId: lobby.id,
    roomId: lobby.roomId,
    roomCode: lobby.roomCode,
    remainingSec,
    totalSec: GPS_MATCHMAKING_SEC,
    players: lobby.players.map((p) => ({
      id: p.id,
      username: p.username,
      avatarColor: p.avatarColor,
      role: p.role,
    })),
    settings: lobby.settings,
  });
}

function finalizeGpsLobby(io, lobby) {
  if (lobby.status !== 'waiting') return;
  lobby.status = 'starting';
  if (lobby.tickTimer) {
    clearInterval(lobby.tickTimer);
    lobby.tickTimer = null;
  }
  if (lobby.startTimer) {
    clearTimeout(lobby.startTimer);
    lobby.startTimer = null;
  }
  if (openGpsLobbyByKey.get(lobby.key)?.id === lobby.id) {
    openGpsLobbyByKey.delete(lobby.key);
  }
  gpsLobbyById.delete(lobby.id);

  if (lobby.players.length === 0) return;

  // Authoritative role assignment (1 seeker, rest hiders)
  const roles = {};
  let seekerAssigned = false;
  for (const p of lobby.players) {
    if (p.role === 'seeker' && !seekerAssigned) {
      roles[p.id] = 'seeker';
      seekerAssigned = true;
    } else if (p.role === 'hider') {
      roles[p.id] = 'hider';
    }
  }
  for (const p of lobby.players) {
    if (!roles[p.id]) {
      if (!seekerAssigned) {
        roles[p.id] = 'seeker';
        seekerAssigned = true;
      } else {
        roles[p.id] = 'hider';
      }
    }
  }
  if (!seekerAssigned && lobby.players.length > 0) {
    roles[lobby.players[0].id] = 'seeker';
  }

  const now = Date.now();
  const matchId = `gps_match_${now}_${crypto.randomBytes(4).toString('hex')}`;
  const liveState = {
    matchId,
    roomId: lobby.roomId,
    hostId: lobby.players[0].id,
    phase: 'HIDER_SCATTER',
    zoneRadius: lobby.settings.arenaSize || 300,
    status: 'active',
    roles,
    positions: new Map(),
    createdAt: now,
    updatedAt: now,
  };
  for (const p of lobby.players) {
    liveState.positions.set(p.id, {
      lat: 0,
      lng: 0,
      alive: true,
      cloakedUntil: 0,
      cloakCooldownUntil: 0,
      scanCooldownUntil: 0,
      lastMovedAt: 0,
      hasInitialFix: false,
      upgrades: p.upgrades || [],
    });
  }
  activeLiveMatches.set(matchId, liveState);

  io.to(`room:${lobby.roomId}`).emit('match:start', {
    matchId,
    roomId: lobby.roomId,
    roomCode: lobby.roomCode,
    settings: lobby.settings,
    roles,
    members: lobby.players.map((p) => ({
      id: p.id,
      username: p.username,
      avatarColor: p.avatarColor,
      role: roles[p.id] || 'hider',
    })),
  });
}

function removePlayerFromGpsLobby(io, lobbyId, playerId) {
  const lobby = gpsLobbyById.get(lobbyId);
  if (!lobby || lobby.status !== 'waiting') return;
  lobby.players = lobby.players.filter((p) => p.id !== playerId);
  if (lobby.players.length === 0) {
    if (lobby.tickTimer) clearInterval(lobby.tickTimer);
    if (lobby.startTimer) clearTimeout(lobby.startTimer);
    if (openGpsLobbyByKey.get(lobby.key)?.id === lobby.id) {
      openGpsLobbyByKey.delete(lobby.key);
    }
    gpsLobbyById.delete(lobby.id);
    return;
  }
  emitMatchmakingUpdate(io, lobby);
}

function formatRoomForClient(doc) {
  return {
    roomId: String(doc._id || doc.roomId),
    roomCode: doc.roomCode,
    hostId: doc.hostId,
    members: (doc.players || doc.members || []).map((p) => ({
      id: p.id,
      username: p.username,
      role: p.role,
      ready: Boolean(p.ready),
      isHost: Boolean(p.isHost),
      avatarColor: p.avatarColor || '#1cb0f6',
    })),
    settings: doc.settings,
    status: doc.status,
  };
}

async function getRoomById(roomId) {
  if (!isValidSafeId(roomId)) return null;
  if (isMongoConnected) {
    return RoomModel.findById(roomId).catch(() => null);
  }
  return memoryStore.rooms.get(roomId) || null;
}

async function saveRoom(room) {
  if (isMongoConnected) {
    await room.save();
  } else {
    memoryStore.rooms.set(room.roomId, room);
  }
}

async function getUserRecord(userId) {
  if (!isValidSafeId(userId)) return null;
  if (isMongoConnected) {
    return UserModel.findById(userId)
      .select('username ownedUpgrades tokenVersion')
      .catch(() => null);
  }
  return memoryStore.users.get(userId) || null;
}

function sanitizeDisplayName(raw) {
  if (typeof raw !== 'string') return 'Explorer';
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_ -]/g, '').slice(0, 20);
  return cleaned || 'Explorer';
}

function resolveActorId(socket, claimedPlayerId) {
  // Authenticated sockets may ONLY act as their verified JWT userId
  if (socket.data.authUserId) {
    if (claimedPlayerId && claimedPlayerId !== socket.data.authUserId) {
      return null; // Reject impersonation attempt
    }
    return socket.data.authUserId;
  }
  // Development guest fallback (forbidden in production by io.use)
  if (env.ALLOW_GUEST_SOCKETS && socket.data.playerId) {
    if (claimedPlayerId && claimedPlayerId !== socket.data.playerId) {
      return null;
    }
    return socket.data.playerId;
  }
  return null;
}

export function attachMatchSockets(io) {
  // Socket.IO connection authentication middleware
  io.use(async (socket, next) => {
    try {
      const handshakeToken =
        (typeof socket.handshake.auth?.token === 'string' &&
          socket.handshake.auth.token.trim()) ||
        extractTokenFromHeaders(socket.handshake.headers || {});

      if (handshakeToken) {
        const decoded = verifyToken(handshakeToken);
        const user = await getUserRecord(decoded.userId);
        if (!user) {
          return next(new Error('Authentication failed.'));
        }
        const dbVersion = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
        const tokVersion = typeof decoded.tv === 'number' ? decoded.tv : 0;
        if (dbVersion !== tokVersion) {
          return next(new Error('Session expired.'));
        }
        socket.data.authUserId = String(decoded.userId);
        socket.data.playerId = String(decoded.userId);
        socket.data.username = sanitizeDisplayName(user.username || 'Explorer');
        socket.data.ownedUpgrades = Array.isArray(user.ownedUpgrades)
          ? user.ownedUpgrades
          : [];
        socket.data.isAuthenticated = true;
        return next();
      }

      if (!env.ALLOW_GUEST_SOCKETS) {
        return next(new Error('Authentication required.'));
      }

      // Local development only: guest sockets cannot impersonate registered user IDs
      socket.data.isAuthenticated = false;
      socket.data.ownedUpgrades = [];
      return next();
    } catch {
      return next(new Error('Invalid or expired socket token.'));
    }
  });

  io.on('connection', (socket) => {
    const allowEvent = (event, maxEvents, windowMs) => {
      const ok = socketLimiter.allow(socket.id, event, maxEvents, windowMs);
      if (!ok) {
        socket.emit('room:error', {
          message: 'Rate limit exceeded. Please slow down.',
        });
      }
      return ok;
    };

    socket.on('room:join', async (payload = {}) => {
      if (!allowEvent('room:join', 10, 10000)) return;
      try {
        const { roomCode, playerId, username } = payload || {};
        const code = String(roomCode || '').trim().toUpperCase();
        if (!ROOM_CODE_RE.test(code)) {
          socket.emit('room:error', { message: 'Invalid room code format.' });
          return;
        }

        // Determine verified actor ID
        let actorId = socket.data.authUserId;
        if (!actorId) {
          if (!env.ALLOW_GUEST_SOCKETS || !isValidSafeId(playerId)) {
            socket.emit('room:error', { message: 'Authentication required.' });
            return;
          }
          // Prevent guest from claiming a registered account ID
          const existingAccount = await getUserRecord(playerId);
          if (existingAccount) {
            socket.emit('room:error', { message: 'Unauthorized player identity.' });
            return;
          }
          actorId = playerId.trim();
        } else if (playerId && playerId !== actorId) {
          socket.emit('room:error', { message: 'Identity mismatch rejected.' });
          return;
        }

        let room = null;
        if (isMongoConnected) {
          room = await RoomModel.findOne({ roomCode: code });
        } else {
          const rid = memoryStore.roomCodeIndex.get(code);
          room = rid ? memoryStore.rooms.get(rid) : null;
        }

        if (!room) {
          socket.emit('room:error', { message: 'Room not found.' });
          return;
        }

        const roomId = String(room._id || room.roomId);
        const players = room.players || [];
        const maxPlayers = [2, 4, 6].includes(room.settings?.teamSize)
          ? room.settings.teamSize
          : 6;

        const alreadyMember = players.some((p) => p.id === actorId);
        if (!alreadyMember) {
          if (room.status === 'in_match') {
            socket.emit('room:error', { message: 'Match has already started.' });
            return;
          }
          if (players.length >= maxPlayers) {
            socket.emit('room:error', {
              message: `Room is full (max ${maxPlayers}).`,
            });
            return;
          }
          const cleanName = socket.data.isAuthenticated
            ? socket.data.username
            : sanitizeDisplayName(username);

          players.push({
            id: actorId,
            username: cleanName,
            role: 'random',
            ready: false,
            isHost: false,
            avatarColor: '#1cb0f6',
          });
          room.players = players;
          await saveRoom(room);
        }

        socket.join(`room:${roomId}`);
        socket.data.roomId = roomId;
        socket.data.playerId = actorId;

        io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
      } catch {
        socket.emit('room:error', { message: 'Unable to join room.' });
      }
    });

    socket.on('room:leave', async (payload = {}) => {
      if (!allowEvent('room:leave', 10, 10000)) return;
      try {
        const { roomId, playerId } = payload || {};
        const actorId = resolveActorId(socket, playerId);
        if (!actorId || !isValidSafeId(roomId)) return;
        const room = await getRoomById(roomId);
        if (!room) return;
        room.players = (room.players || []).filter((p) => p.id !== actorId);
        if (room.players.length > 0 && room.hostId === actorId) {
          room.hostId = room.players[0].id;
          room.players[0].isHost = true;
        }
        await saveRoom(room);
        socket.leave(`room:${roomId}`);
        if (socket.data.roomId === roomId) {
          socket.data.roomId = null;
        }
        io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
      } catch {
        // Ignore cleanup errors
      }
    });

    socket.on('room:player-ready', async (payload = {}) => {
      if (!allowEvent('room:player-ready', 15, 10000)) return;
      const { roomId, playerId, ready } = payload || {};
      const actorId = resolveActorId(socket, playerId);
      if (!actorId || !isValidSafeId(roomId) || socket.data.roomId !== roomId) return;
      const room = await getRoomById(roomId);
      if (!room || !(room.players || []).some((p) => p.id === actorId)) return;
      room.players = room.players.map((p) =>
        p.id === actorId ? { ...p, ready: Boolean(ready) } : p
      );
      await saveRoom(room);
      io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
    });

    socket.on('room:role', async (payload = {}) => {
      if (!allowEvent('room:role', 15, 10000)) return;
      const { roomId, playerId, role } = payload || {};
      const actorId = resolveActorId(socket, playerId);
      if (!actorId || !isValidSafeId(roomId) || socket.data.roomId !== roomId) return;
      if (!['hider', 'seeker', 'random'].includes(role)) return;
      const room = await getRoomById(roomId);
      if (!room || room.status === 'in_match') return;
      if (!(room.players || []).some((p) => p.id === actorId)) return;
      room.players = room.players.map((p) =>
        p.id === actorId ? { ...p, role } : p
      );
      await saveRoom(room);
      io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
    });

    socket.on('room:settings', async (payload = {}) => {
      if (!allowEvent('room:settings', 15, 10000)) return;
      const { roomId, playerId, settings } = payload || {};
      const actorId = resolveActorId(socket, playerId);
      if (!actorId || !isValidSafeId(roomId) || socket.data.roomId !== roomId) return;
      const room = await getRoomById(roomId);
      if (!room || room.hostId !== actorId || room.status === 'in_match') return;

      const safeArena = [300, 500, 800].includes(settings?.arenaSize)
        ? settings.arenaSize
        : room.settings.arenaSize;
      const safePace = ['demo', 'standard'].includes(settings?.pace)
        ? settings.pace
        : room.settings.pace;
      const safeMode = ['simulation', 'gps'].includes(settings?.mode)
        ? settings.mode
        : room.settings.mode;
      const safePresetId =
        typeof settings?.presetId === 'string' &&
        /^[A-Za-z0-9_-]{2,40}$/.test(settings.presetId.trim())
          ? settings.presetId.trim()
          : room.settings.presetId;
      const safeTeamSize = [2, 4, 6].includes(settings?.teamSize)
        ? settings.teamSize
        : room.settings.teamSize || 6;
      const safeIncludeBots =
        typeof settings?.includeBots === 'boolean'
          ? settings.includeBots
          : room.settings.includeBots ?? true;

      room.settings = {
        ...room.settings,
        arenaSize: safeArena,
        pace: safePace,
        mode: safeMode,
        presetId: safePresetId,
        teamSize: safeTeamSize,
        includeBots: safeIncludeBots,
      };
      await saveRoom(room);
      io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
    });

    socket.on('match:start', async (payload = {}) => {
      if (!allowEvent('match:start', 5, 10000)) return;
      const { roomId, hostId } = payload || {};
      const actorId = resolveActorId(socket, hostId);
      if (!actorId || !isValidSafeId(roomId) || socket.data.roomId !== roomId) {
        socket.emit('room:error', { message: 'Unauthorized match start.' });
        return;
      }
      const room = await getRoomById(roomId);
      if (!room) {
        socket.emit('room:error', { message: 'Room no longer exists.' });
        return;
      }
      if (room.hostId !== actorId) {
        socket.emit('room:error', { message: 'Only the host can start the match.' });
        return;
      }
      if (room.status === 'in_match') {
        socket.emit('room:error', { message: 'Match already in progress.' });
        return;
      }

      // Server-authoritative role assignment (exactly 1 seeker, rest hiders)
      const members = [...(room.players || [])];
      const roles = {};
      let seekerAssigned = false;
      for (const m of members) {
        if (m.role === 'seeker' && !seekerAssigned) {
          roles[m.id] = 'seeker';
          seekerAssigned = true;
        } else {
          roles[m.id] = 'hider';
        }
      }
      if (!seekerAssigned && members.length > 0) {
        const chosen = members[crypto.randomInt(0, members.length)];
        roles[chosen.id] = 'seeker';
      }

      room.status = 'in_match';
      await saveRoom(room);

      const matchId = `live_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const now = Date.now();
      const liveState = {
        matchId,
        roomId,
        hostId: room.hostId,
        phase: 'HIDER_SCATTER',
        zoneRadius: room.settings.arenaSize || 300,
        status: 'active',
        roles,
        positions: new Map(),
        createdAt: now,
        updatedAt: now,
      };
      for (const m of members) {
        const u = await getUserRecord(m.id);
        liveState.positions.set(m.id, {
          lat: 0,
          lng: 0,
          alive: true,
          cloakedUntil: 0,
          cloakCooldownUntil: 0,
          scanCooldownUntil: 0,
          lastMovedAt: 0,
          hasInitialFix: false,
          upgrades: Array.isArray(u?.ownedUpgrades) ? u.ownedUpgrades : [],
        });
      }
      activeLiveMatches.set(matchId, liveState);

      if (isMongoConnected) {
        await MatchModel.create({
          roomId,
          players: members.map((m) => ({
            id: m.id,
            username: m.username,
            role: roles[m.id] || 'hider',
          })),
          roles,
          gameMode: room.settings.mode,
          gamePhase: 'HIDER_SCATTER',
          zoneRadius: room.settings.arenaSize || 300,
          matchStatus: 'active',
        });
      }

      io.to(`room:${roomId}`).emit('match:start', {
        matchId,
        roomId,
        roomCode: room.roomCode,
        settings: room.settings,
        roles,
        members: members.map((m) => ({
          id: m.id,
          username: m.username,
          avatarColor: m.avatarColor || '#1cb0f6',
          role: roles[m.id] || 'hider',
        })),
      });
    });

    // Authoritative multiplayer gameplay events
    socket.on('match:phase', (payload = {}) => {
      if (!allowEvent('match:phase', 10, 10000)) return;
      const { roomId, matchId, phase } = payload || {};
      const actorId = resolveActorId(socket);
      const m = activeLiveMatches.get(matchId);
      if (!actorId || !m || m.roomId !== roomId || m.hostId !== actorId) return;
      if (m.status !== 'active' || !isValidPhaseTransition(m.phase, phase)) return;
      m.phase = phase;
      m.updatedAt = Date.now();
      io.to(`room:${roomId}`).emit('match:phase', { matchId, phase });
    });

    socket.on('zone:update', (payload = {}) => {
      if (!allowEvent('zone:update', 20, 5000)) return;
      const { roomId, matchId, zoneRadius } = payload || {};
      const actorId = resolveActorId(socket);
      const m = activeLiveMatches.get(matchId);
      if (!actorId || !m || m.roomId !== roomId || m.hostId !== actorId) return;
      if (
        m.status !== 'active' ||
        typeof zoneRadius !== 'number' ||
        !Number.isFinite(zoneRadius) ||
        zoneRadius < 5 ||
        zoneRadius > 2000
      ) {
        return;
      }
      m.zoneRadius = zoneRadius;
      m.updatedAt = Date.now();
      io.to(`room:${roomId}`).emit('zone:update', { matchId, zoneRadius });
    });

    // GPS/location updates: strictly authorized participants, validated speed, accuracy, & rate
    socket.on('player:move', (payload = {}) => {
      if (!allowEvent('player:move', 25, 2000)) return;
      const { roomId, matchId, playerId, lat, lng, accuracy } = payload || {};
      const actorId = resolveActorId(socket, playerId);
      if (!actorId || socket.data.roomId !== roomId) return;
      if (!isValidCoordinate(lat, lng) || !isValidGpsAccuracy(accuracy, env.GPS_MAX_ACCURACY_M)) {
        return;
      }

      const m = activeLiveMatches.get(matchId);
      if (!m || m.status !== 'active' || m.roomId !== roomId || !m.positions.has(actorId)) {
        return;
      }

      const prev = m.positions.get(actorId);
      if (!prev.alive) return;

      const now = Date.now();
      // Reject excessively frequent updates
      if (prev.lastMovedAt > 0 && now - prev.lastMovedAt < env.GPS_MIN_UPDATE_INTERVAL_MS) {
        return;
      }

      // Anti-teleport / impossible speed guard after initial position lock
      if (prev.hasInitialFix) {
        const dtSec = Math.max(0.1, (now - prev.lastMovedAt) / 1000);
        const dist = serverDistanceMeters(prev, { lat, lng });
        if (dist / dtSec > env.MAX_GPS_SPEED_MPS) {
          return; // Silently drop suspicious teleport without logging precise coordinates
        }
      }

      m.positions.set(actorId, {
        ...prev,
        lat,
        lng,
        lastMovedAt: now,
        hasInitialFix: true,
      });
      m.updatedAt = now;

      // Broadcast only to authorized participants inside the same active room
      socket.to(`room:${roomId}`).emit('player:move', {
        playerId: actorId,
        lat,
        lng,
      });
    });

    socket.on('player:cloak', (payload = {}) => {
      if (!allowEvent('player:cloak', 6, 10000)) return;
      const { roomId, matchId, playerId } = payload || {};
      const actorId = resolveActorId(socket, playerId);
      if (!actorId || socket.data.roomId !== roomId) return;
      const m = activeLiveMatches.get(matchId);
      if (!m || m.status !== 'active' || m.roomId !== roomId || !m.positions.has(actorId)) {
        return;
      }
      if (m.roles[actorId] !== 'hider') return;

      const cur = m.positions.get(actorId);
      const now = Date.now();
      if (!cur.alive || now < cur.cloakCooldownUntil) return;

      // Server-authoritative upgrade check (never trust client durationSec)
      const hasCloakPlus =
        Array.isArray(cur.upgrades) && cur.upgrades.includes('cloak_plus');
      const safeDuration = hasCloakPlus ? 12 : 8;
      cur.cloakedUntil = now + safeDuration * 1000;
      cur.cloakCooldownUntil = now + (safeDuration + 18) * 1000;
      m.updatedAt = now;

      io.to(`room:${roomId}`).emit('player:cloak', {
        playerId: actorId,
        durationSec: safeDuration,
      });
    });

    socket.on('player:scan', (payload = {}) => {
      if (!allowEvent('player:scan', 6, 10000)) return;
      const { roomId, matchId, seekerId } = payload || {};
      const actorId = resolveActorId(socket, seekerId);
      if (!actorId || socket.data.roomId !== roomId) return;
      const m = activeLiveMatches.get(matchId);
      if (!m || m.status !== 'active' || m.roomId !== roomId || m.roles[actorId] !== 'seeker') {
        return;
      }

      const seekerPos = m.positions.get(actorId);
      const now = Date.now();
      if (!seekerPos || !seekerPos.alive || now < seekerPos.scanCooldownUntil) {
        return;
      }

      // Server-authoritative upgrade checks (never trust client scanRadius/cooldown)
      const upgrades = Array.isArray(seekerPos.upgrades) ? seekerPos.upgrades : [];
      const allowedRadius = upgrades.includes('long_range_scanner') ? 400 : 260;
      const cooldownSec = upgrades.includes('quick_recharge') ? 7 : 12;

      seekerPos.scanCooldownUntil = now + cooldownSec * 1000;
      const detectedIds = [];

      for (const [pid, pos] of m.positions.entries()) {
        if (
          pid !== actorId &&
          m.roles[pid] === 'hider' &&
          pos.alive &&
          pos.hasInitialFix &&
          pos.cloakedUntil < now &&
          serverDistanceMeters(seekerPos, pos) <= allowedRadius
        ) {
          detectedIds.push(pid);
        }
      }
      m.updatedAt = now;

      io.to(`room:${roomId}`).emit('player:scan', {
        seekerId: actorId,
        scanRadius: allowedRadius,
        detectedIds,
      });
    });

    socket.on('player:tag', (payload = {}) => {
      if (!allowEvent('player:tag', 8, 10000)) return;
      const { roomId, matchId, seekerId, targetId } = payload || {};
      const actorId = resolveActorId(socket, seekerId);
      if (!actorId || socket.data.roomId !== roomId || !isValidSafeId(targetId)) {
        return;
      }
      const m = activeLiveMatches.get(matchId);
      if (!m || m.status !== 'active' || m.roomId !== roomId || m.roles[actorId] !== 'seeker') {
        return;
      }
      if (m.phase === 'HIDER_SCATTER' || m.phase === 'SEEKER_RELEASE') {
        socket.emit('room:error', {
          message: 'Tagging is disabled until search begins.',
        });
        return;
      }
      const seekerPos = m.positions.get(actorId);
      const targetPos = m.positions.get(targetId);
      if (!seekerPos || !targetPos || !targetPos.alive || m.roles[targetId] !== 'hider') {
        socket.emit('room:error', { message: 'Target is no longer active.' });
        return;
      }
      if (!seekerPos.hasInitialFix || !targetPos.hasInitialFix) {
        socket.emit('room:error', { message: 'Waiting for player position sync.' });
        return;
      }
      if (targetPos.cloakedUntil > Date.now()) {
        socket.emit('room:error', { message: 'Target is cloaked!' });
        return;
      }
      const dist = serverDistanceMeters(seekerPos, targetPos);
      if (dist > 15) {
        socket.emit('room:error', {
          message: `Tag rejected: ${Math.round(dist)}m exceeds 15m limit.`,
        });
        return;
      }
      targetPos.alive = false;
      m.updatedAt = Date.now();
      io.to(`room:${roomId}`).emit('player:tag', {
        seekerId: actorId,
        targetId,
        distance: Math.round(dist),
      });
    });

    socket.on('match:pause', (payload = {}) => {
      if (!allowEvent('match:pause', 6, 10000)) return;
      const { roomId, matchId } = payload || {};
      const actorId = resolveActorId(socket);
      const m = activeLiveMatches.get(matchId);
      if (!actorId || !m || m.roomId !== roomId || m.hostId !== actorId) return;
      if (m.status !== 'active') return;
      m.status = 'paused';
      m.updatedAt = Date.now();
      io.to(`room:${roomId}`).emit('match:pause', { matchId });
    });

    socket.on('match:resume', (payload = {}) => {
      if (!allowEvent('match:resume', 6, 10000)) return;
      const { roomId, matchId } = payload || {};
      const actorId = resolveActorId(socket);
      const m = activeLiveMatches.get(matchId);
      if (!actorId || !m || m.roomId !== roomId || m.hostId !== actorId) return;
      if (m.status !== 'paused') return;
      m.status = 'active';
      m.updatedAt = Date.now();
      io.to(`room:${roomId}`).emit('match:resume', { matchId });
    });

    socket.on('match:end', (payload = {}) => {
      if (!allowEvent('match:end', 4, 10000)) return;
      const { roomId, matchId, winner } = payload || {};
      const actorId = resolveActorId(socket);
      const m = activeLiveMatches.get(matchId);
      if (!actorId || !m || m.roomId !== roomId || m.hostId !== actorId) return;
      if (!['hiders', 'seeker'].includes(winner)) return;
      m.status = 'completed';
      m.phase = 'MATCH_COMPLETE';
      m.updatedAt = Date.now();
      // Immediately clear precise GPS coordinates on match completion
      m.positions.clear();
      io.to(`room:${roomId}`).emit('match:end', { matchId, winner });
    });

    // ================= 20s MATCHMAKING (REAL GPS & SIMULATION) =================
    socket.on('matchmaking:join', async (payload = {}) => {
      if (!allowEvent('matchmaking:join', 6, 15000)) return;
      const {
        playerId,
        username,
        role,
        mode,
        arenaSize,
        pace,
        presetId,
        includeBots,
        hiderCount,
      } = payload || {};

      let pid = socket.data.authUserId;
      if (!pid) {
        if (!env.ALLOW_GUEST_SOCKETS || !isValidSafeId(playerId)) {
          socket.emit('room:error', { message: 'Authentication required.' });
          return;
        }
        const existingAccount = await getUserRecord(playerId);
        if (existingAccount) {
          socket.emit('room:error', { message: 'Unauthorized player identity.' });
          return;
        }
        pid = playerId.trim();
      } else if (playerId && playerId !== pid) {
        socket.emit('room:error', { message: 'Identity mismatch rejected.' });
        return;
      }

      const cleanName = socket.data.isAuthenticated
        ? socket.data.username
        : sanitizeDisplayName(username);
      const safeRole = ['hider', 'seeker', 'random'].includes(role)
        ? role
        : 'random';
      const safeMode = ['gps', 'simulation'].includes(mode) ? mode : 'gps';
      const safeArena = [300, 500, 800].includes(arenaSize) ? arenaSize : 300;
      const safePace = ['demo', 'standard'].includes(pace) ? pace : 'demo';
      const safePresetId =
        typeof presetId === 'string' && /^[A-Za-z0-9_-]{2,40}$/.test(presetId.trim())
          ? presetId.trim()
          : 'shivajinagar';
      const safeIncludeBots = typeof includeBots === 'boolean' ? includeBots : true;
      const safeTeamSize = Math.min(6, Math.max(2, (Number(hiderCount) || 3) + 1));

      if (socket.data.gpsLobbyId) {
        removePlayerFromGpsLobby(io, socket.data.gpsLobbyId, pid);
        socket.data.gpsLobbyId = null;
      }

      const key = `${safeMode}:${safeArena}`;
      let lobby = openGpsLobbyByKey.get(key);
      const now = Date.now();

      if (
        !lobby ||
        lobby.status !== 'waiting' ||
        lobby.players.length >= 6 ||
        lobby.countdownEndAt <= now
      ) {
        const prefix = safeMode === 'simulation' ? 'sim' : 'gps';
        const codePrefix = safeMode === 'simulation' ? 'SM' : 'GP';
        const lobbyId = `${prefix}_mm_${now}_${crypto.randomBytes(4).toString('hex')}`;
        const roomCode = `${codePrefix}${crypto.randomInt(1000, 9999)}`;
        lobby = {
          id: lobbyId,
          key,
          roomId: lobbyId,
          roomCode,
          status: 'waiting',
          countdownEndAt: now + GPS_MATCHMAKING_SEC * 1000,
          players: [],
          settings: {
            arenaSize: safeArena,
            pace: safePace,
            mode: safeMode,
            presetId: safePresetId,
            teamSize: safeTeamSize,
            includeBots: safeIncludeBots,
          },
          tickTimer: null,
          startTimer: null,
        };

        lobby.tickTimer = setInterval(() => {
          if (lobby.status !== 'waiting') return;
          emitMatchmakingUpdate(io, lobby);
        }, 1000);

        lobby.startTimer = setTimeout(() => {
          finalizeGpsLobby(io, lobby);
        }, GPS_MATCHMAKING_SEC * 1000);

        openGpsLobbyByKey.set(key, lobby);
        gpsLobbyById.set(lobbyId, lobby);
      }

      if (!lobby.players.some((p) => p.id === pid)) {
        lobby.players.push({
          id: pid,
          username: cleanName,
          role: safeRole,
          avatarColor:
            GPS_AVATAR_COLORS[lobby.players.length % GPS_AVATAR_COLORS.length],
          upgrades: Array.isArray(socket.data.ownedUpgrades)
            ? socket.data.ownedUpgrades
            : [],
        });
      }

      socket.join(`room:${lobby.roomId}`);
      socket.data.roomId = lobby.roomId;
      socket.data.playerId = pid;
      socket.data.gpsLobbyId = lobby.id;

      emitMatchmakingUpdate(io, lobby);
    });

    socket.on('matchmaking:leave', (payload = {}) => {
      if (!allowEvent('matchmaking:leave', 10, 10000)) return;
      const { lobbyId, playerId } = payload || {};
      const targetLobbyId = lobbyId || socket.data.gpsLobbyId;
      const pid = resolveActorId(socket, playerId);
      if (!targetLobbyId || !pid) return;
      removePlayerFromGpsLobby(io, targetLobbyId, pid);
      socket.leave(`room:${targetLobbyId}`);
      if (socket.data.gpsLobbyId === targetLobbyId) {
        socket.data.gpsLobbyId = null;
      }
    });

    socket.on('disconnect', () => {
      socketLimiter.clearSocket(socket.id);
      if (socket.data.gpsLobbyId && socket.data.playerId) {
        removePlayerFromGpsLobby(io, socket.data.gpsLobbyId, socket.data.playerId);
      }
    });
  });
}
