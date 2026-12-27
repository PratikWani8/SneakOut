import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Radio, Users, X } from 'lucide-react';
import { Peeko } from '../Peeko';
import { ChunkyButton } from '../ui/ChunkyButton';
import { GhostIcon } from '../icons/GameIcons';
import { socketService } from '../../services/socket';
import { ActiveRole, MatchConfig, PlayerRole } from '../../types/game';

const MATCHMAKING_SECONDS = 20;

export interface MatchmakingPlayer {
  id: string;
  username: string;
  avatarColor: string;
  role: PlayerRole;
}

export interface GpsMatchStartPayload {
  matchId: string;
  roomId: string;
  roomCode: string;
  roles: Record<string, PlayerRole>;
  members: Array<{
    id: string;
    username: string;
    avatarColor: string;
    role: ActiveRole;
  }>;
}

interface GpsMatchmakingOverlayProps {
  open: boolean;
  playerId: string;
  username: string;
  config: MatchConfig;
  onCancel: () => void;
  onMatchReady: (payload: GpsMatchStartPayload | null) => void;
}

export const GpsMatchmakingOverlay: React.FC<GpsMatchmakingOverlayProps> = ({
  open,
  playerId,
  username,
  config,
  onCancel,
  onMatchReady,
}) => {
  const reducedMotion = useReducedMotion();
  const [remainingSec, setRemainingSec] = useState(MATCHMAKING_SECONDS);
  const [players, setPlayers] = useState<MatchmakingPlayer[]>([]);
  const [connected, setConnected] = useState(false);

  const lobbyIdRef = useRef<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!open) return;

    startedRef.current = false;
    lobbyIdRef.current = null;
    setRemainingSec(MATCHMAKING_SECONDS);
    setPlayers([
      {
        id: playerId,
        username,
        avatarColor: '#58cc02',
        role: config.role,
      },
    ]);

    const socket = socketService.connect();
    setConnected(socket.connected);

    const joinQueue = () => {
      setConnected(true);
      socket.emit('matchmaking:join', {
        playerId,
        username,
        role: config.role,
        mode: config.mode,
        arenaSize: config.arenaSize,
        pace: config.pace,
        presetId: config.preset.id,
        includeBots: config.includeBots ?? true,
        hiderCount: config.hiderCount,
      });
    };

    const onConnect = () => joinQueue();
    const onDisconnect = () => setConnected(false);

    const onUpdate = (payload: {
      lobbyId: string;
      remainingSec: number;
      players: MatchmakingPlayer[];
    }) => {
      lobbyIdRef.current = payload.lobbyId;
      setRemainingSec(payload.remainingSec);
      if (Array.isArray(payload.players)) {
        setPlayers(payload.players);
      }
    };

    const onMatchStart = (payload: {
      matchId: string;
      roomId: string;
      roomCode: string;
      roles: Record<string, PlayerRole>;
      members?: Array<{
        id: string;
        username: string;
        avatarColor: string;
        role: PlayerRole;
      }>;
    }) => {
      if (startedRef.current) return;
      startedRef.current = true;
      const members = (payload.members || []).map((m) => ({
        id: m.id,
        username: m.username,
        avatarColor: m.avatarColor || '#1cb0f6',
        role: ((payload.roles[m.id] || m.role) === 'seeker'
          ? 'seeker'
          : 'hider') as ActiveRole,
      }));
      onMatchReady({
        matchId: payload.matchId,
        roomId: payload.roomId,
        roomCode: payload.roomCode,
        roles: payload.roles,
        members,
      });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('matchmaking:update', onUpdate);
    socket.on('match:start', onMatchStart);

    if (socket.connected) {
      joinQueue();
    }

    // Local fallback ticker so the 15s countdown always progresses smoothly
    const localTimer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(localTimer);
          if (!startedRef.current && !socket.connected) {
            startedRef.current = true;
            onMatchReady(null);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(localTimer);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('matchmaking:update', onUpdate);
      socket.off('match:start', onMatchStart);

      if (!startedRef.current && lobbyIdRef.current) {
        socket.emit('matchmaking:leave', {
          lobbyId: lobbyIdRef.current,
          playerId,
        });
      }
    };
  }, [
    open,
    playerId,
    username,
    config.role,
    config.mode,
    config.arenaSize,
    config.pace,
    config.preset.id,
    config.includeBots,
    config.hiderCount,
    onMatchReady,
  ]);

  const progressPct = Math.min(
    100,
    Math.round(((MATCHMAKING_SECONDS - remainingSec) / MATCHMAKING_SECONDS) * 100)
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[800] bg-[#142536]/80 backdrop-blur-sm flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label={config.mode === 'gps' ? 'Real GPS Matchmaking' : 'Simulation Matchmaking'}
        >
          <motion.div
            initial={reducedMotion ? false : { scale: 0.9, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={reducedMotion ? undefined : { scale: 0.92, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
            className="relative w-full max-w-[390px] bg-white border-2 border-[#e5e5e5] rounded-[28px] p-5 text-center space-y-4 shadow-2xl"
          >
            {/* Top Status Row */}
            <div className="flex items-center justify-between">
              <span
                className={[
                  'inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full',
                  connected
                    ? 'bg-[#e9fad8] text-[#58a700]'
                    : 'bg-[#fff3d6] text-[#d97a00]',
                ].join(' ')}
              >
                <Radio size={12} className={connected ? 'animate-pulse' : ''} />
                {connected ? 'Live Matchmaking' : 'Local Queue'}
              </span>

              <button
                type="button"
                onClick={onCancel}
                aria-label="Cancel matchmaking"
                className="w-8 h-8 rounded-full bg-[#f3f5f7] flex items-center justify-center text-[#afafaf] hover:text-[#4b4b4b] cursor-pointer"
              >
                <X size={16} strokeWidth={3} />
              </button>
            </div>

            {/* Radar Pulse + Peeko */}
            <div className="relative flex items-center justify-center py-2">
              {!reducedMotion && (
                <>
                  <motion.div
                    animate={{ scale: [1, 1.55], opacity: [0.45, 0] }}
                    transition={{
                      duration: 1.8,
                      repeat: Infinity,
                      ease: 'easeOut',
                    }}
                    className="absolute w-28 h-28 rounded-full border-2 border-[#1cb0f6]"
                  />
                  <motion.div
                    animate={{ scale: [1, 1.35], opacity: [0.35, 0] }}
                    transition={{
                      duration: 1.8,
                      delay: 0.6,
                      repeat: Infinity,
                      ease: 'easeOut',
                    }}
                    className="absolute w-28 h-28 rounded-full border-2 border-[#58cc02]"
                  />
                </>
              )}
              <Peeko expression="peeking" size={108} />
            </div>

            {/* Countdown */}
            <div className="space-y-1">
              <h2 className="text-[22px] font-black text-[#4b4b4b] tracking-tight">
                FINDING PLAYERS…
              </h2>
              <p className="text-xs font-bold text-[#777777]">
                Match starts automatically in{' '}
                <span className="text-[#1899d6] font-black">
                  {remainingSec}s
                </span>
              </p>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1">
              <div className="w-full h-3.5 bg-[#f0f0f0] rounded-full overflow-hidden p-0.5">
                <div
                  className="h-full bg-gradient-to-r from-[#1cb0f6] to-[#58cc02] rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-black text-[#afafaf] uppercase">
                <span>Arena: {config.arenaSize}m</span>
                <span>{remainingSec}s left</span>
              </div>
            </div>

            {/* Matched Players List */}
            <div className="bg-[#f8fafc] border-2 border-[#e5e5e5] rounded-2xl p-3 text-left space-y-2">
              <div className="flex items-center justify-between text-[11px] font-black text-[#afafaf] uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <Users size={13} className="text-[#58cc02]" />
                  Players Joined ({players.length}/6)
                </span>
                <span className="text-[#58a700]">
                  {config.mode === 'gps' ? 'Real GPS' : 'Simulation'}
                </span>
              </div>

              <div className="max-h-36 overflow-y-auto space-y-1.5 no-scrollbar">
                {players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between bg-white border border-[#e5e5e5] rounded-xl px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${p.avatarColor}22` }}
                      >
                        <GhostIcon size={16} color={p.avatarColor} />
                      </div>
                      <span className="text-xs font-black text-[#4b4b4b] truncate">
                        {p.username}
                      </span>
                    </div>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#e9fad8] text-[#58a700]">
                      {p.id === playerId ? 'You' : 'Joined'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Cancel Button */}
            <ChunkyButton
              variant="white"
              size="md"
              fullWidth
              onClick={onCancel}
            >
              Cancel Matchmaking
            </ChunkyButton>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
