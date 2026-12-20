import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Share2, Crown, Check, LogOut, SlidersHorizontal } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import { RoleRevealOverlay } from '../components/match/RoleRevealOverlay';
import { DoorIcon, GhostIcon, RadarIcon } from '../components/icons/GameIcons';
import { useGame } from '../context/GameContext';
import { api } from '../services/api';
import { socketService } from '../services/socket';
import { PUNE_PRESETS } from '../data/puneLocations';
import {
  ActiveRole,
  ArenaSize,
  GameMode,
  MatchPace,
  PlayerRole,
  RoomState,
} from '../types/game';

export const RoomsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { state, showToast, setActiveMatchConfig } = useGame();
  const [room, setRoom] = useState<RoomState | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [roleRevealOpen, setRoleRevealOpen] = useState(false);
  const [revealedRole, setRevealedRole] = useState<ActiveRole>('hider');

  const handleRoleRevealComplete = useCallback(() => {
    setRoleRevealOpen(false);
    navigate('/match');
  }, [navigate]);

  const playerId = state.auth?.id || state.guestId;

  useEffect(() => {
    const socket = socketService.connect();

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onRoomUpdate = (updated: RoomState) => {
      setRoom(updated);
    };
    const onMatchStarted = (payload: {
      matchId?: string;
      roomId: string;
      roomCode: string;
      settings: RoomState['settings'];
      roles: Record<string, PlayerRole>;
      members?: Array<{
        id: string;
        username: string;
        avatarColor: string;
        role: PlayerRole;
      }>;
    }) => {
      const preset =
        PUNE_PRESETS.find((p) => p.id === payload.settings.presetId) ||
        PUNE_PRESETS[0];
      const assignedRole = payload.roles[playerId] || 'hider';
      const teamSize = payload.settings.teamSize ?? 6;
      const includeBots = payload.settings.includeBots ?? true;
      const rawMembers = payload.members || [];
      const roomMembers = rawMembers.map((m) => ({
        id: m.id,
        username: m.username,
        avatarColor: m.avatarColor || '#1cb0f6',
        role: ((payload.roles[m.id] || m.role) === 'seeker'
          ? 'seeker'
          : 'hider') as 'hider' | 'seeker',
      }));
      setActiveMatchConfig((prev) => ({
        ...prev,
        role: assignedRole,
        mode: payload.settings.mode,
        pace: payload.settings.pace,
        arenaSize: payload.settings.arenaSize,
        hiderCount: Math.max(1, teamSize - 1),
        includeBots,
        preset,
        roomId: payload.roomId,
        roomCode: payload.roomCode,
        roomMatchId: payload.matchId,
        roomMembers,
      }));
      const wasRandom =
        (room?.members.find((m) => m.id === playerId)?.role ?? 'random') ===
        'random';
      const resolvedRole: ActiveRole =
        assignedRole === 'seeker' ? 'seeker' : 'hider';
      if (wasRandom) {
        setRevealedRole(resolvedRole);
        setRoleRevealOpen(true);
      } else {
        showToast('Room match starting!', 'green');
        navigate('/match');
      }
    };
    const onRoomError = (err: { message: string }) => {
      showToast(err.message || 'Room action failed', 'red');
    };

    setSocketConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:update', onRoomUpdate);
    socket.on('match:start', onMatchStarted);
    socket.on('room:error', onRoomError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:update', onRoomUpdate);
      socket.off('match:start', onMatchStarted);
      socket.off('room:error', onRoomError);
    };
  }, [navigate, playerId, setActiveMatchConfig, showToast]);

  const handleCreateRoom = async () => {
    setLoading(true);
    try {
      const res = await api.createRoom(
        {
          username: state.username,
          playerId,
          settings: {
            arenaSize: 300,
            pace: 'demo',
            mode: 'simulation',
            presetId: PUNE_PRESETS[0].id,
            teamSize: 6,
            includeBots: true,
          },
        },
        state.auth?.token
      );
      const created = res.room as unknown as RoomState;
      setRoom(created);
      const socket = socketService.connect();
      socket.emit('room:join', {
        roomCode: created.roomCode,
        playerId,
        username: state.username,
      });
      showToast(`Room ${created.roomCode} created!`, 'green');
    } catch {
      // Clear local fallback notice if backend is offline
      const fallbackCode = `PNQ${Math.floor(100 + Math.random() * 900)}`;
      setRoom({
        roomId: `local_${Date.now()}`,
        roomCode: fallbackCode,
        hostId: playerId,
        members: [
          {
            id: playerId,
            username: state.username,
            role: 'random',
            ready: true,
            isHost: true,
            avatarColor: '#58cc02',
          },
        ],
        settings: {
          arenaSize: 300,
          pace: 'demo',
          mode: 'simulation',
          presetId: PUNE_PRESETS[0].id,
          teamSize: 6,
          includeBots: true,
        },
        status: 'waiting',
      });
      showToast('Backend offline — created local room preview.', 'orange');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      showToast('Enter a valid room code (e.g. PNQ420).', 'orange');
      return;
    }

    setLoading(true);
    try {
      const res = await api.joinRoom(
        {
          roomCode: cleaned,
          username: state.username,
          playerId,
        },
        state.auth?.token
      );
      const joined = res.room as unknown as RoomState;
      setRoom(joined);
      const socket = socketService.connect();
      socket.emit('room:join', {
        roomCode: joined.roomCode,
        playerId,
        username: state.username,
      });
      setJoinCode('');
      showToast(`Joined room ${joined.roomCode}!`, 'green');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Room not found or full.',
        'red'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      showToast(`Copied code ${room.roomCode}!`, 'blue');
    } catch {
      showToast(`Room code: ${room.roomCode}`, 'blue');
    }
  };

  const handleShareInvite = async () => {
    if (!room) return;
    const shareText = `Join my SneakOut Private team room! Code: ${room.roomCode} — Hide. Seek. Stay inside the circle.`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SneakOut — Private Team Room Invite',
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // User cancelled or fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Invitation copied to clipboard!', 'blue');
    } catch {
      showToast(shareText, 'blue');
    }
  };

  const handleToggleReady = () => {
    if (!room) return;
    const me = room.members.find((m) => m.id === playerId);
    const nextReady = !(me?.ready ?? false);
    const socket = socketService.connect();
    socket.emit('room:player-ready', {
      roomId: room.roomId,
      playerId,
      ready: nextReady,
    });
    setRoom((prev) =>
      prev
        ? {
            ...prev,
            members: prev.members.map((m) =>
              m.id === playerId ? { ...m, ready: nextReady } : m
            ),
          }
        : null
    );
  };

  const handleRoleChange = (role: PlayerRole) => {
    if (!room) return;
    const socket = socketService.connect();
    socket.emit('room:role', {
      roomId: room.roomId,
      playerId,
      role,
    });
    setRoom((prev) =>
      prev
        ? {
            ...prev,
            members: prev.members.map((m) =>
              m.id === playerId ? { ...m, role } : m
            ),
          }
        : null
    );
  };

  const handleSettingsChange = (partial: Partial<RoomState['settings']>) => {
    if (!room || room.hostId !== playerId) return;
    const nextSettings: RoomState['settings'] = {
      ...room.settings,
      ...partial,
    };
    const socket = socketService.connect();
    socket.emit('room:settings', {
      roomId: room.roomId,
      playerId,
      settings: nextSettings,
    });
    setRoom((prev) => (prev ? { ...prev, settings: nextSettings } : null));
  };

  const handleLeaveRoom = async () => {
    if (!room) return;
    const socket = socketService.connect();
    socket.emit('room:leave', { roomId: room.roomId, playerId });
    await api.leaveRoom(room.roomId, playerId).catch(() => {});
    setRoom(null);
    showToast('Left the room.', 'blue');
  };

  const handleStartRoomMatch = () => {
    if (!room) return;
    const socket = socketService.connect();
    if (socket.connected) {
      socket.emit('match:start', {
        roomId: room.roomId,
        hostId: playerId,
      });
    } else {
      const preset =
        PUNE_PRESETS.find((p) => p.id === room.settings.presetId) ||
        PUNE_PRESETS[0];
      const me = room.members.find((m) => m.id === playerId);
      const teamSize = room.settings.teamSize ?? 6;
      const includeBots = room.settings.includeBots ?? true;
      setActiveMatchConfig((prev) => ({
        ...prev,
        role: me?.role || 'hider',
        arenaSize: room.settings.arenaSize,
        pace: room.settings.pace,
        mode: room.settings.mode,
        hiderCount: Math.max(1, teamSize - 1),
        includeBots,
        preset,
        roomId: room.roomId,
        roomCode: room.roomCode,
      }));
      navigate('/match');
    }
  };

  const isHost = room?.hostId === playerId;
  const me = room?.members.find((m) => m.id === playerId);
  const currentPreset =
    PUNE_PRESETS.find((p) => p.id === room?.settings.presetId) || PUNE_PRESETS[0];

  return (
    <div className="flex-1 flex flex-col pb-24">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b-2 border-[#f0f0f0] px-4 py-3.5 safe-top">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <DoorIcon size={26} />
            <div>
              <h1 className="text-xl font-black text-[#4b4b4b] leading-none">
                Play with friends
              </h1>
              <p className="text-xs font-bold text-[#afafaf] mt-1">
                Private Team Rooms
              </p>
            </div>
          </div>
          <span
            className={[
              'text-[11px] font-black px-2.5 py-1 rounded-full uppercase',
              socketConnected
                ? 'bg-[#e9fad8] text-[#58a700]'
                : 'bg-[#fff3d6] text-[#d97a00]',
            ].join(' ')}
          >
            {socketConnected ? 'Live' : 'Local Mode'}
          </span>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4 flex-1 flex flex-col">
        {!room ? (
          <>
            {/* Join by code */}
            <form
              onSubmit={handleJoinRoom}
              className="bg-white border-2 border-[#e5e5e5] rounded-[20px] p-4 space-y-3"
            >
              <label
                htmlFor="room-code-input"
                className="block text-xs font-black text-[#afafaf] uppercase tracking-wider"
              >
                Join with Room Code
              </label>
              <div className="flex gap-2">
                <input
                  id="room-code-input"
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter code e.g. PNQ420"
                  maxLength={8}
                  className="flex-1 min-w-0 bg-[#f7fafd] border-2 border-[#e5e5e5] rounded-2xl px-3.5 py-2.5 text-sm font-black uppercase tracking-widest text-[#4b4b4b] placeholder:text-[#afafaf] placeholder:tracking-normal placeholder:font-bold focus:outline-none focus:border-[#1cb0f6]"
                />
                <ChunkyButton
                  type="submit"
                  variant="blue"
                  size="md"
                  disabled={loading}
                >
                  Join Room
                </ChunkyButton>
              </div>
            </form>

            {/* Create room */}
            <ChunkyButton
              variant="green"
              size="lg"
              fullWidth
              disabled={loading}
              onClick={handleCreateRoom}
            >
              Create Room
            </ChunkyButton>

            {/* Empty State with Peeko Shrugging */}
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 bg-[#f8fbfd] border-2 border-dashed border-[#dce9f5] rounded-[24px]">
              <Peeko expression="shrugging" size={120} />
              <p className="text-base font-black text-[#4b4b4b] mt-3">
                No friends hiding yet? Invite your team!
              </p>
              <p className="text-xs font-bold text-[#777777] mt-1 max-w-[260px]">
                Create a room to get a shareable code, pick roles, and launch a
                synchronized match across your zone.
              </p>
            </div>
          </>
        ) : (
          /* Active Room Lobby */
          <div className="space-y-4">
            {/* Room Code Banner */}
            <div className="bg-gradient-to-r from-[#ddf4ff] to-[#e9fad8] border-2 border-[#9ee0ff] rounded-[22px] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-black text-[#1899d6] uppercase tracking-wider">
                    Room Code
                  </div>
                  <div className="text-2xl font-black text-[#4b4b4b] tracking-widest mt-0.5">
                    {room.roomCode}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    aria-label="Copy room code"
                    className="w-10 h-10 rounded-2xl bg-white border-2 border-[#e5e5e5] flex items-center justify-center text-[#4b4b4b] hover:bg-[#f7f7f7] cursor-pointer"
                  >
                    <Copy size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={handleShareInvite}
                    aria-label="Share invitation"
                    className="w-10 h-10 rounded-2xl bg-[#1cb0f6] border-b-[3px] border-[#1899d6] flex items-center justify-center text-white cursor-pointer"
                  >
                    <Share2 size={18} />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <ChunkyButton
                  variant="blue"
                  size="sm"
                  onClick={handleShareInvite}
                >
                  Share Invitation
                </ChunkyButton>
                <ChunkyButton
                  variant="white"
                  size="sm"
                  onClick={handleLeaveRoom}
                >
                  <LogOut size={14} />
                  Leave
                </ChunkyButton>
              </div>
            </div>

            {/* My Role Selector */}
            <div className="bg-white border-2 border-[#e5e5e5] rounded-[20px] p-3.5">
              <div className="text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
                Your Preferred Role
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['hider', 'seeker', 'random'] as PlayerRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleChange(r)}
                    className={[
                      'py-2 rounded-xl border-2 text-xs font-black uppercase cursor-pointer',
                      me?.role === r
                        ? 'bg-[#e9fad8] border-[#58cc02] text-[#58a700]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Match Settings Card (visible to all; configurable by Host) */}
            <div className="bg-white border-2 border-[#e5e5e5] rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#ff9600] uppercase tracking-wider">
                  <Crown size={15} />
                  Match Settings
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => setConfigOpen(true)}
                    className="inline-flex items-center gap-1.5 bg-[#ddf4ff] hover:bg-[#c8ecff] border border-[#9ee0ff] text-[#1899d6] text-xs font-black px-3 py-1 rounded-full cursor-pointer transition-colors"
                  >
                    <SlidersHorizontal size={13} />
                    Configure Match
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-xl px-3 py-2">
                  <div className="text-[10px] font-black text-[#afafaf] uppercase">
                    Mode
                  </div>
                  <div className="font-black text-[#4b4b4b]">
                    {room.settings.mode === 'gps' ? 'Real GPS' : 'Simulation'}
                  </div>
                </div>
                <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-xl px-3 py-2">
                  <div className="text-[10px] font-black text-[#afafaf] uppercase">
                    Pace
                  </div>
                  <div className="font-black text-[#4b4b4b]">
                    {room.settings.pace === 'standard' ? 'Standard (~3m)' : 'Demo (~90s)'}
                  </div>
                </div>
                <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-xl px-3 py-2">
                  <div className="text-[10px] font-black text-[#afafaf] uppercase">
                    Arena Size
                  </div>
                  <div className="font-black text-[#4b4b4b]">
                    {room.settings.arenaSize}m
                  </div>
                </div>
                <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-xl px-3 py-2 truncate">
                  <div className="text-[10px] font-black text-[#afafaf] uppercase">
                    Location
                  </div>
                  <div className="font-black text-[#4b4b4b] truncate">
                    {room.settings.mode === 'gps' ? 'Live GPS' : currentPreset.name}
                  </div>
                </div>
                <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-xl px-3 py-2">
                  <div className="text-[10px] font-black text-[#afafaf] uppercase">
                    Team Size
                  </div>
                  <div className="font-black text-[#4b4b4b]">
                    {room.settings.teamSize ?? 6} Players
                  </div>
                </div>
                <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-xl px-3 py-2">
                  <div className="text-[10px] font-black text-[#afafaf] uppercase">
                    Bots
                  </div>
                  <div className="font-black text-[#4b4b4b]">
                    {room.settings.includeBots === false ? 'No Bots' : 'Yes (AI Bots)'}
                  </div>
                </div>
              </div>
            </div>

            {/* Members List */}
            <div className="bg-white border-2 border-[#e5e5e5] rounded-[20px] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
                  Team Members ({room.members.length}/{room.settings.teamSize ?? 6})
                </h2>
                <span className="text-xs font-extrabold text-[#1899d6]">
                  Zone · {room.settings.arenaSize}m
                </span>
              </div>

              <div className="space-y-2">
                {room.members.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between bg-[#f8fafc] border border-[#e5e5e5] rounded-2xl px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${member.avatarColor}22` }}
                      >
                        <GhostIcon size={20} color={member.avatarColor} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-black text-[#4b4b4b] truncate">
                            {member.username}
                          </span>
                          {member.isHost && (
                            <Crown size={14} className="text-[#ffc800] shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] font-extrabold text-[#afafaf] uppercase">
                          Role: {member.role}
                        </span>
                      </div>
                    </div>

                    <span
                      className={[
                        'inline-flex items-center gap-1 text-[11px] font-black uppercase px-2.5 py-1 rounded-full',
                        member.ready
                          ? 'bg-[#e9fad8] text-[#58a700]'
                          : 'bg-[#f0f0f0] text-[#afafaf]',
                      ].join(' ')}
                    >
                      {member.ready && <Check size={12} strokeWidth={3} />}
                      {member.ready ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Ready + Start Match Actions */}
            <div className="space-y-2.5">
              <ChunkyButton
                variant={me?.ready ? 'white' : 'blue'}
                size="md"
                fullWidth
                onClick={handleToggleReady}
              >
                {me?.ready ? 'Mark Not Ready' : 'Mark Ready'}
              </ChunkyButton>

              {isHost && (
                <ChunkyButton
                  variant="green"
                  size="lg"
                  fullWidth
                  onClick={handleStartRoomMatch}
                >
                  Start Match
                </ChunkyButton>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Host Configure Match Settings Sheet */}
      {room && isHost && (
        <BottomSheet
          open={configOpen}
          onClose={() => setConfigOpen(false)}
          title="Configure Match Settings"
        >
          <div className="space-y-4">
            {/* Mode */}
            <div>
              <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
                Game Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'simulation', label: 'Simulation' },
                    { id: 'gps', label: 'Real GPS' },
                  ] as Array<{ id: GameMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSettingsChange({ mode: m.id })}
                    className={[
                      'py-2.5 px-3 rounded-2xl border-2 text-xs font-black cursor-pointer',
                      room.settings.mode === m.id
                        ? 'bg-[#ddf4ff] border-[#1cb0f6] text-[#1899d6]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pace */}
            <div>
              <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
                Match Pace
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'demo', label: 'Demo (~90s)' },
                    { id: 'standard', label: 'Standard (~3m)' },
                  ] as Array<{ id: MatchPace; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSettingsChange({ pace: p.id })}
                    className={[
                      'py-2.5 px-3 rounded-2xl border-2 text-xs font-black cursor-pointer',
                      room.settings.pace === p.id
                        ? 'bg-[#e9fad8] border-[#58cc02] text-[#58a700]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Arena Size */}
            <div>
              <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
                Arena Size
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([300, 500, 800] as ArenaSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => handleSettingsChange({ arenaSize: sz })}
                    className={[
                      'py-2.5 rounded-2xl border-2 text-xs font-black cursor-pointer',
                      room.settings.arenaSize === sz
                        ? 'bg-[#fff3d6] border-[#ff9600] text-[#d97a00]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {sz}m
                  </button>
                ))}
              </div>
            </div>

            {/* Pune Arena Location (for Simulation) */}
            {room.settings.mode === 'simulation' && (
              <div>
                <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
                  Pune Arena Location
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PUNE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSettingsChange({ presetId: preset.id })}
                      className={[
                        'text-left p-2.5 rounded-2xl border-2 cursor-pointer',
                        room.settings.presetId === preset.id
                          ? 'bg-[#e9fad8] border-[#58cc02]'
                          : 'bg-white border-[#e5e5e5]',
                      ].join(' ')}
                    >
                      <div className="text-xs font-black text-[#4b4b4b] truncate">
                        {preset.name}
                      </div>
                      <div className="text-[10px] font-bold text-[#777777] truncate">
                        {preset.areaHint}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Team Size */}
            <div>
              <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
                Team Size
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([2, 4, 6] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => handleSettingsChange({ teamSize: size })}
                    className={[
                      'py-2.5 rounded-2xl border-2 text-xs font-black cursor-pointer',
                      (room.settings.teamSize ?? 6) === size
                        ? 'bg-[#f4e8ff] border-[#ce82ff] text-[#8e3bc9]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {size} Players
                  </button>
                ))}
              </div>
            </div>

            {/* Add Bots */}
            <div>
              <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
                Add Bots
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: true, label: 'Yes (Add Bots)' },
                  { value: false, label: 'No (Players Only)' },
                ].map((opt) => {
                  const active = (room.settings.includeBots ?? true) === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => handleSettingsChange({ includeBots: opt.value })}
                      className={[
                        'py-2.5 px-3 rounded-2xl border-2 text-xs font-black cursor-pointer',
                        active
                          ? opt.value
                            ? 'bg-[#e9fad8] border-[#58cc02] text-[#58a700]'
                            : 'bg-[#fff3d6] border-[#ff9600] text-[#d97a00]'
                          : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                      ].join(' ')}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Summary */}
            <div className="bg-[#f5f9fc] border-2 border-[#dce9f5] rounded-2xl p-3 flex items-center gap-2 text-xs font-extrabold text-[#1899d6]">
              <RadarIcon size={16} />
              <span>
                {room.settings.mode === 'gps' ? 'Real GPS' : 'Simulation'} ·{' '}
                {room.settings.pace === 'standard' ? 'Standard' : 'Demo'} ·{' '}
                {room.settings.arenaSize}m · {room.settings.teamSize ?? 6} Players ·{' '}
                {room.settings.includeBots === false ? 'No Bots' : 'Bots On'}
              </span>
            </div>

            <ChunkyButton
              variant="green"
              size="lg"
              fullWidth
              onClick={() => {
                setConfigOpen(false);
                showToast('Room match settings updated!', 'green');
              }}
            >
              Done
            </ChunkyButton>
          </div>
        </BottomSheet>
      )}

      {/* Suspenseful Among Us-style Role Reveal Overlay for Random role */}
      <RoleRevealOverlay
        open={roleRevealOpen}
        role={revealedRole}
        onComplete={handleRoleRevealComplete}
      />
    </div>
  );
};
