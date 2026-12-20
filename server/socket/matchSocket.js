import { isMongoConnected, memoryStore } from '../db.js';
import { RoomModel } from '../models/Room.js';
import { MatchModel } from '../models/Match.js';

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

function isValidCoordinate(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

// Active authoritative match states in memory for fast validation
const activeLiveMatches = new Map();

// Active 30-second Real GPS matchmaking lobbies
const GPS_MATCHMAKING_SEC = 30;
const GPS_AVATAR_COLORS = ['#58cc02', '#1cb0f6', '#ff9600', '#ce82ff', '#ffc800', '#ff4b4b'];
const openGpsLobbyByKey = new Map(); // arenaSize -> lobby
const gpsLobbyById = new Map(); // lobbyId -> lobby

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
  const matchId = `gps_match_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const liveState = {
    matchId,
    roomId: lobby.roomId,
    hostId: lobby.players[0].id,
    phase: 'HIDER_SCATTER',
    zoneRadius: lobby.settings.arenaSize || 300,
    status: 'active',
    roles,
    positions: new Map(),
  };
  for (const p of lobby.players) {
    liveState.positions.set(p.id, {
      lat: 18.5204,
      lng: 73.8567,
      alive: true,
      cloakedUntil: 0,
      cloakCooldownUntil: 0,
      scanCooldownUntil: 0,
      lastMovedAt: now,
      hasInitialFix: false,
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
    members: doc.players || doc.members || [],
    settings: doc.settings,
    status: doc.status,
  };
}

async function getRoomById(roomId) {
  if (typeof roomId !== 'string' || !roomId) return null;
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

export function attachMatchSockets(io) {
  io.on('connection', (socket) => {
    socket.on('room:join', async ({ roomCode, playerId, username }) => {
      try {
        if (typeof playerId !== 'string' || !playerId.trim()) {
          socket.emit('room:error', { message: 'Valid playerId is required.' });
          return;
        }
        const code = String(roomCode || '').trim().toUpperCase();
        if (!/^[A-Z0-9]{4,8}$/.test(code)) {
          socket.emit('room:error', { message: 'Invalid room code format.' });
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
        socket.join(`room:${roomId}`);
        socket.data.roomId = roomId;
        socket.data.playerId = playerId.trim();

        const cleanName =
          typeof username === 'string' && username.trim()
            ? username.trim().slice(0, 24)
            : 'Explorer';

        const players = room.players || [];
        if (!players.some((p) => p.id === socket.data.playerId)) {
          if (players.length >= 6) {
            socket.emit('room:error', { message: 'Room is full (max 6).' });
            return;
          }
          players.push({
            id: socket.data.playerId,
            username: cleanName,
            role: 'random',
            ready: false,
            isHost: false,
            avatarColor: '#1cb0f6',
          });
          room.players = players;
          await saveRoom(room);
        }

        io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
      } catch (err) {
        socket.emit('room:error', { message: err.message });
      }
    });

    socket.on('room:leave', async ({ roomId, playerId }) => {
      try {
        const actorId = socket.data.playerId;
        if (!actorId || actorId !== playerId) return;
        const room = await getRoomById(roomId);
        if (!room) return;
        room.players = (room.players || []).filter((p) => p.id !== actorId);
        if (room.players.length > 0 && room.hostId === actorId) {
          room.hostId = room.players[0].id;
          room.players[0].isHost = true;
        }
        await saveRoom(room);
        socket.leave(`room:${roomId}`);
        io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
      } catch {
        // Ignore cleanup errors
      }
    });

    socket.on('room:player-ready', async ({ roomId, playerId, ready }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== playerId) return;
      const room = await getRoomById(roomId);
      if (!room) return;
      room.players = (room.players || []).map((p) =>
        p.id === actorId ? { ...p, ready: Boolean(ready) } : p
      );
      await saveRoom(room);
      io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
    });

    socket.on('room:role', async ({ roomId, playerId, role }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== playerId) return;
      if (!['hider', 'seeker', 'random'].includes(role)) return;
      const room = await getRoomById(roomId);
      if (!room) return;
      room.players = (room.players || []).map((p) =>
        p.id === actorId ? { ...p, role } : p
      );
      await saveRoom(room);
      io.to(`room:${roomId}`).emit('room:update', formatRoomForClient(room));
    });

    socket.on('room:settings', async ({ roomId, playerId, settings }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== playerId) return;
      const room = await getRoomById(roomId);
      if (!room || room.hostId !== actorId) return;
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
        typeof settings?.presetId === 'string' && settings.presetId.trim()
          ? settings.presetId.trim().slice(0, 40)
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

    socket.on('match:start', async ({ roomId, hostId }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== hostId) {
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
        const chosen = members[Math.floor(Math.random() * members.length)];
        roles[chosen.id] = 'seeker';
      }

      room.status = 'in_match';
      await saveRoom(room);

      const matchId = `live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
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
      };
      for (const m of members) {
        liveState.positions.set(m.id, {
          lat: 18.5204,
          lng: 73.8567,
          alive: true,
          cloakedUntil: 0,
          cloakCooldownUntil: 0,
          scanCooldownUntil: 0,
          lastMovedAt: now,
          hasInitialFix: false,
        });
      }
      activeLiveMatches.set(matchId, liveState);

      if (isMongoConnected) {
        await MatchModel.create({
          roomId,
          players: members,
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
    socket.on('match:phase', ({ roomId, matchId, phase }) => {
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || m.hostId !== socket.data.playerId) return;
      m.phase = phase;
      io.to(`room:${roomId}`).emit('match:phase', { matchId, phase });
    });

    socket.on('zone:update', ({ roomId, matchId, zoneRadius }) => {
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || m.hostId !== socket.data.playerId) return;
      if (typeof zoneRadius !== 'number' || zoneRadius < 5 || zoneRadius > 2000) return;
      m.zoneRadius = zoneRadius;
      io.to(`room:${roomId}`).emit('zone:update', { matchId, zoneRadius });
    });

    // Restrict GPS/location updates strictly to authorized participants inside the room
    socket.on('player:move', ({ roomId, matchId, playerId, lat, lng }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== playerId) return;
      if (!isValidCoordinate(lat, lng)) return;
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || !m.positions.has(actorId)) return;

      const prev = m.positions.get(actorId);
      if (!prev.alive) return;

      const now = Date.now();
      // Anti-teleport guard after initial position lock
      if (prev.hasInitialFix) {
        const dtSec = Math.max(0.1, (now - prev.lastMovedAt) / 1000);
        const dist = serverDistanceMeters(prev, { lat, lng });
        if (dist / dtSec > 60) {
          return; // Drop physically impossible jump
        }
      }

      m.positions.set(actorId, {
        ...prev,
        lat,
        lng,
        lastMovedAt: now,
        hasInitialFix: true,
      });

      socket.to(`room:${roomId}`).emit('player:move', {
        playerId: actorId,
        lat,
        lng,
      });
    });

    socket.on('player:cloak', ({ roomId, matchId, playerId, durationSec }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== playerId) return;
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || !m.positions.has(actorId)) return;
      if (m.roles[actorId] !== 'hider') return;

      const cur = m.positions.get(actorId);
      const now = Date.now();
      if (!cur.alive || now < cur.cloakCooldownUntil) return;

      const safeDuration = durationSec === 12 ? 12 : 8;
      cur.cloakedUntil = now + safeDuration * 1000;
      cur.cloakCooldownUntil = now + (safeDuration + 18) * 1000;

      io.to(`room:${roomId}`).emit('player:cloak', {
        playerId: actorId,
        durationSec: safeDuration,
      });
    });

    socket.on('player:scan', ({ roomId, matchId, seekerId, scanRadius }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== seekerId) return;
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || m.roles[actorId] !== 'seeker') return;

      const seekerPos = m.positions.get(actorId);
      const now = Date.now();
      if (!seekerPos || !seekerPos.alive || now < seekerPos.scanCooldownUntil) {
        return;
      }

      seekerPos.scanCooldownUntil = now + 7000;
      const allowedRadius = scanRadius === 400 ? 400 : 260;
      const detectedIds = [];

      for (const [pid, pos] of m.positions.entries()) {
        if (
          pid !== actorId &&
          m.roles[pid] === 'hider' &&
          pos.alive &&
          pos.cloakedUntil < now &&
          serverDistanceMeters(seekerPos, pos) <= allowedRadius
        ) {
          detectedIds.push(pid);
        }
      }

      io.to(`room:${roomId}`).emit('player:scan', {
        seekerId: actorId,
        scanRadius: allowedRadius,
        detectedIds,
      });
    });

    socket.on('player:tag', ({ roomId, matchId, seekerId, targetId }) => {
      const actorId = socket.data.playerId;
      if (!actorId || actorId !== seekerId) return;
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || m.roles[actorId] !== 'seeker') return;
      if (m.phase === 'HIDER_SCATTER' || m.phase === 'SEEKER_RELEASE') {
        socket.emit('room:error', {
          message: 'Tagging is disabled until search begins.',
        });
        return;
      }
      const seekerPos = m.positions.get(actorId);
      const targetPos = m.positions.get(targetId);
      if (!seekerPos || !targetPos || !targetPos.alive) {
        socket.emit('room:error', { message: 'Target is no longer active.' });
        return;
      }
      if (targetPos.cloakedUntil > Date.now()) {
        socket.emit('room:error', { message: 'Target is cloaked!' });
        return;
      }
      const dist = serverDistanceMeters(seekerPos, targetPos);
      if (dist > 15) {
        socket.emit('room:error', {
          message: `Server rejected tag: ${Math.round(dist)}m exceeds 15m limit.`,
        });
        return;
      }
      targetPos.alive = false;
      io.to(`room:${roomId}`).emit('player:tag', {
        seekerId: actorId,
        targetId,
        distance: Math.round(dist),
      });
    });

    socket.on('match:pause', ({ roomId, matchId }) => {
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || !m.positions.has(socket.data.playerId)) return;
      m.status = 'paused';
      io.to(`room:${roomId}`).emit('match:pause', { matchId });
    });

    socket.on('match:resume', ({ roomId, matchId }) => {
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || !m.positions.has(socket.data.playerId)) return;
      m.status = 'active';
      io.to(`room:${roomId}`).emit('match:resume', { matchId });
    });

    socket.on('match:end', ({ roomId, matchId, winner }) => {
      const m = activeLiveMatches.get(matchId);
      if (!m || m.roomId !== roomId || m.hostId !== socket.data.playerId) return;
      m.status = 'completed';
      io.to(`room:${roomId}`).emit('match:end', { matchId, winner });
    });

    // ================= REAL GPS 15s MATCHMAKING =================
    socket.on(
      'matchmaking:join',
      ({ playerId, username, role, arenaSize, pace, presetId, includeBots, hiderCount }) => {
        if (typeof playerId !== 'string' || !playerId.trim()) return;
        const pid = playerId.trim();
        const cleanName =
          typeof username === 'string' && username.trim()
            ? username.trim().slice(0, 24)
            : 'Explorer';
        const safeRole = ['hider', 'seeker', 'random'].includes(role)
          ? role
          : 'random';
        const safeArena = [300, 500, 800].includes(arenaSize) ? arenaSize : 300;
        const safePace = ['demo', 'standard'].includes(pace) ? pace : 'demo';
        const safePresetId =
          typeof presetId === 'string' && presetId.trim()
            ? presetId.trim().slice(0, 40)
            : 'shivajinagar';
        const safeIncludeBots =
          typeof includeBots === 'boolean' ? includeBots : true;
        const safeTeamSize = Math.min(6, Math.max(2, (Number(hiderCount) || 3) + 1));

        // Leave any previous waiting matchmaking lobby
        if (socket.data.gpsLobbyId) {
          removePlayerFromGpsLobby(io, socket.data.gpsLobbyId, pid);
          socket.data.gpsLobbyId = null;
        }

        const key = String(safeArena);
        let lobby = openGpsLobbyByKey.get(key);
        const now = Date.now();

        if (!lobby || lobby.status !== 'waiting' || lobby.players.length >= 6 || lobby.countdownEndAt <= now) {
          const lobbyId = `gps_mm_${now}_${Math.random().toString(36).slice(2, 6)}`;
          const roomCode = `GP${Math.floor(1000 + Math.random() * 9000)}`;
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
              mode: 'gps',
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
            avatarColor: GPS_AVATAR_COLORS[lobby.players.length % GPS_AVATAR_COLORS.length],
          });
        }

        socket.join(`room:${lobby.roomId}`);
        socket.data.roomId = lobby.roomId;
        socket.data.playerId = pid;
        socket.data.gpsLobbyId = lobby.id;

        emitMatchmakingUpdate(io, lobby);
      }
    );

    socket.on('matchmaking:leave', ({ lobbyId, playerId }) => {
      const targetLobbyId = lobbyId || socket.data.gpsLobbyId;
      const pid = playerId || socket.data.playerId;
      if (!targetLobbyId || !pid) return;
      removePlayerFromGpsLobby(io, targetLobbyId, pid);
      socket.leave(`room:${targetLobbyId}`);
      if (socket.data.gpsLobbyId === targetLobbyId) {
        socket.data.gpsLobbyId = null;
      }
    });

    socket.on('disconnect', () => {
      if (socket.data.gpsLobbyId && socket.data.playerId) {
        removePlayerFromGpsLobby(io, socket.data.gpsLobbyId, socket.data.playerId);
      }
    });
  });
}
