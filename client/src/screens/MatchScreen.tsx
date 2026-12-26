import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Radio, ShieldAlert, AlertCircle } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import {
  CompassArrowIcon,
  MaskIcon,
  RadarIcon,
  ShieldIcon,
} from '../components/icons/GameIcons';
import { PuneMap } from '../components/map/PuneMap';
import { VirtualJoystick } from '../components/map/VirtualJoystick';
import { useGame } from '../context/GameContext';
import {
  buildMatchResult,
  computeHeatState,
  createInitialMatchSnapshot,
  getTagEligibility,
  SimulationSnapshot,
  stepSimulation,
  triggerHumanCloak,
  triggerHumanScan,
  triggerHumanTag,
} from '../engine/simulationEngine';
import { socketService } from '../services/socket';
import { Coordinates } from '../types/game';
import {
  bearingDegrees,
  distanceMeters,
  formatDistance,
  formatTimer,
  randomPointInCircle,
} from '../utils/geo';
import { soundManager } from '../utils/sound';

const PHASE_LABELS: Record<SimulationSnapshot['phase'], string> = {
  HIDER_SCATTER: 'Hiders Scattering',
  SEEKER_RELEASE: 'Seeker Released!',
  ACTIVE_SEARCH: 'Active Search',
  ZONE_SHRINKING: 'Zone Shrinking',
  FINAL_CIRCLE: 'Final Circle',
  MATCH_COMPLETE: 'Match Complete',
};

export const MatchScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    state,
    activeMatchConfig,
    setActiveMatchConfig,
    setActiveMatchResult,
    recordMatchOutcome,
    showToast,
  } = useGame();

  const humanId = state.auth?.id || state.guestId;

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() =>
    createInitialMatchSnapshot(activeMatchConfig, humanId, state.username)
  );
  const [paused, setPaused] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // GPS specific states
  const [gpsConsentNeeded, setGpsConsentNeeded] = useState(
    activeMatchConfig.mode === 'gps' && !activeMatchConfig.gpsSafetyConfirmed
  );
  const [gpsSafetyTick, setGpsSafetyTick] = useState(
    Boolean(activeMatchConfig.gpsSafetyConfirmed)
  );
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsWaitingFirstFix, setGpsWaitingFirstFix] = useState(
    activeMatchConfig.mode === 'gps'
  );
  const watchIdRef = useRef<number | null>(null);
  const lastGpsCoordsRef = useRef<Coordinates | null>(null);
  const gpsZoneInitializedRef = useRef(false);

  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const completedHandledRef = useRef(false);
  const navTimeoutRef = useRef<number | null>(null);
  const lastMoveEmitAtRef = useRef<number>(0);

  // Play start sound once
  useEffect(() => {
    soundManager.play('start');
    showToast('Hiders are scattering…', 'blue');
  }, [showToast]);

  // Multiplayer room Socket.IO sync (positions, cloak, scan, tag, match end)
  useEffect(() => {
    const roomId = activeMatchConfig.roomId;
    if (!roomId) return;

    const socket = socketService.connect();

    // Broadcast initial spawn position to other room members
    const initialHuman = snapshot.participants.find((p) => p.isHuman);
    if (initialHuman) {
      socket.emit('player:move', {
        roomId,
        matchId: snapshot.matchId,
        playerId: humanId,
        lat: initialHuman.lat,
        lng: initialHuman.lng,
      });
    }

    const onPlayerMove = (payload: {
      playerId: string;
      lat: number;
      lng: number;
    }) => {
      if (payload.playerId === humanId) return;
      setSnapshot((prev) => ({
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === payload.playerId
            ? { ...p, lat: payload.lat, lng: payload.lng }
            : p
        ),
      }));
    };

    const onPlayerCloak = (payload: {
      playerId: string;
      durationSec: number;
    }) => {
      if (payload.playerId === humanId) return;
      const until = Date.now() + payload.durationSec * 1000;
      setSnapshot((prev) => ({
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === payload.playerId ? { ...p, cloakedUntil: until } : p
        ),
      }));
    };

    const onPlayerScan = (payload: {
      seekerId: string;
      scanRadius: number;
      detectedIds: string[];
    }) => {
      const now = Date.now();
      setSnapshot((prev) => ({
        ...prev,
        lastScanAt: now,
        lastScanRadius: payload.scanRadius,
        participants: prev.participants.map((p) =>
          payload.detectedIds.includes(p.id)
            ? { ...p, detectedUntil: now + 6000 }
            : p
        ),
      }));
    };

    const onPlayerTag = (payload: { seekerId: string; targetId: string }) => {
      setSnapshot((prev) => {
        const target = prev.participants.find((p) => p.id === payload.targetId);
        if (target) {
          showToast(
            `${target.name} was tagged!`,
            target.isHuman ? 'red' : 'orange'
          );
          soundManager.play('tag');
        }
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            p.id === payload.targetId ? { ...p, alive: false } : p
          ),
        };
      });
    };

    const onMatchEnd = (payload: { winner: 'hiders' | 'seeker' }) => {
      setSnapshot((prev) => ({
        ...prev,
        phase: 'MATCH_COMPLETE',
        winner: payload.winner,
      }));
    };

    socket.on('player:move', onPlayerMove);
    socket.on('player:cloak', onPlayerCloak);
    socket.on('player:scan', onPlayerScan);
    socket.on('player:tag', onPlayerTag);
    socket.on('match:end', onMatchEnd);

    return () => {
      socket.off('player:move', onPlayerMove);
      socket.off('player:cloak', onPlayerCloak);
      socket.off('player:scan', onPlayerScan);
      socket.off('player:tag', onPlayerTag);
      socket.off('match:end', onMatchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMatchConfig.roomId, humanId, showToast]);

  // Real GPS watchPosition handling
  const startGpsWatch = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsError(null);
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setGpsAccuracy(Math.round(accuracy));
        setGpsError(null);

        const nextCoord = { lat: latitude, lng: longitude };
        const prevCoord = lastGpsCoordsRef.current;
        const delta = prevCoord ? distanceMeters(prevCoord, nextCoord) : 0;
        lastGpsCoordsRef.current = nextCoord;

        if (!gpsZoneInitializedRef.current) {
          gpsZoneInitializedRef.current = true;
          setGpsWaitingFirstFix(false);
          setSnapshot((prev) => ({
            ...prev,
            zoneCenter: nextCoord,
            participants: prev.participants.map((p) => {
              if (p.isHuman) {
                return { ...p, lat: latitude, lng: longitude };
              }
              const botSpot = randomPointInCircle(
                nextCoord,
                prev.zoneRadius * 0.25,
                prev.zoneRadius * 0.72
              );
              return { ...p, lat: botSpot.lat, lng: botSpot.lng };
            }),
          }));
          setRecenterSignal((s) => s + 1);
          showToast('Zone centered on your current GPS location!', 'green');
        } else {
          setSnapshot((prev) => ({
            ...prev,
            distanceWalked:
              delta > 1.5 && delta < 120
                ? prev.distanceWalked + delta
                : prev.distanceWalked,
            participants: prev.participants.map((p) =>
              p.isHuman ? { ...p, lat: latitude, lng: longitude } : p
            ),
          }));
        }

        // Only share location with authorized active room participants
        if (activeMatchConfig.roomId) {
          socketService.getSocket()?.emit('player:move', {
            roomId: activeMatchConfig.roomId,
            matchId: snapshot.matchId,
            playerId: humanId,
            lat: latitude,
            lng: longitude,
            accuracy,
          });
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          if (watchIdRef.current !== null && 'geolocation' in navigator) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
          }
          setGpsError(
            'Location permission denied. Tracking stopped. Enable GPS permission or switch to Simulation mode.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError(
            'GPS signal unavailable indoors. Step outside or switch to Simulation mode.'
          );
        } else {
          setGpsError('GPS timed out. Check location settings and retry.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 10000,
      }
    );
  }, [activeMatchConfig.roomId, humanId, showToast, snapshot.matchId]);

  useEffect(() => {
    if (activeMatchConfig.mode === 'gps' && !gpsConsentNeeded) {
      startGpsWatch();
    }
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [activeMatchConfig.mode, gpsConsentNeeded, startGpsWatch]);

  // Main 10Hz Simulation / Match Loop
  useEffect(() => {
    if (paused || gpsConsentNeeded || (activeMatchConfig.mode === 'gps' && gpsWaitingFirstFix)) {
      return;
    }

    const interval = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);

      setSnapshot((prev) => {
        if (prev.phase === 'MATCH_COMPLETE') return prev;
        const next = stepSimulation(
          prev,
          0.1,
          tickNow,
          activeMatchConfig,
          state.ownedUpgrades,
          joystickRef.current
        );

        if (next.events.length > 0) {
          for (const ev of next.events) {
            showToast(ev.text, ev.tone);
            if (ev.sound) soundManager.play(ev.sound);
          }
        }

        // Broadcast human movement in room simulation mode (throttled ~150ms)
        if (
          activeMatchConfig.roomId &&
          activeMatchConfig.mode === 'simulation' &&
          tickNow - lastMoveEmitAtRef.current >= 150
        ) {
          const prevHuman = prev.participants.find((p) => p.isHuman);
          const nextHuman = next.participants.find((p) => p.isHuman);
          if (
            nextHuman &&
            (!prevHuman ||
              prevHuman.lat !== nextHuman.lat ||
              prevHuman.lng !== nextHuman.lng)
          ) {
            lastMoveEmitAtRef.current = tickNow;
            socketService.getSocket()?.emit('player:move', {
              roomId: activeMatchConfig.roomId,
              matchId: next.matchId,
              playerId: humanId,
              lat: nextHuman.lat,
              lng: nextHuman.lng,
            });
          }
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [
    paused,
    gpsConsentNeeded,
    gpsWaitingFirstFix,
    activeMatchConfig,
    state.ownedUpgrades,
    showToast,
  ]);

  // Handle Match Completion -> Results Screen
  useEffect(() => {
    if (snapshot.phase !== 'MATCH_COMPLETE' || completedHandledRef.current) {
      return;
    }
    completedHandledRef.current = true;

    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    const rawResult = buildMatchResult(snapshot, activeMatchConfig);
    const finalized = recordMatchOutcome(rawResult);
    setActiveMatchResult(finalized);
    soundManager.play(finalized.won ? 'victory' : 'defeat');

    navTimeoutRef.current = window.setTimeout(() => {
      navigate('/results', { replace: true });
    }, 900);
  }, [
    snapshot,
    activeMatchConfig,
    recordMatchOutcome,
    setActiveMatchResult,
    navigate,
  ]);

  // Clean up navigation timeout only on unmount
  useEffect(() => {
    return () => {
      if (navTimeoutRef.current !== null) {
        window.clearTimeout(navTimeoutRef.current);
      }
    };
  }, []);

  const handleReturnHomeFromMatch = useCallback(() => {
    if (navTimeoutRef.current !== null) {
      window.clearTimeout(navTimeoutRef.current);
      navTimeoutRef.current = null;
    }
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (activeMatchConfig.roomId) {
      socketService.getSocket()?.emit('room:leave', {
        roomId: activeMatchConfig.roomId,
        playerId: humanId,
      });
      socketService.disconnect();
      setActiveMatchConfig((prev) => ({
        ...prev,
        roomId: undefined,
        roomCode: undefined,
      }));
    }
    setActiveMatchResult(null);
    navigate('/', { replace: true });
  }, [
    activeMatchConfig.roomId,
    humanId,
    setActiveMatchConfig,
    setActiveMatchResult,
    navigate,
  ]);

  const handleCloak = () => {
    const res = triggerHumanCloak(snapshot, nowMs, state.ownedUpgrades);
    setSnapshot(res.snapshot);
    showToast(res.message, res.ok ? 'purple' : 'orange');
    if (res.ok) {
      soundManager.play('cloak');
      if (activeMatchConfig.roomId) {
        socketService.getSocket()?.emit('player:cloak', {
          roomId: activeMatchConfig.roomId,
          matchId: snapshot.matchId,
          playerId: humanId,
          durationSec: state.ownedUpgrades.includes('cloak_plus') ? 12 : 8,
        });
      }
    }
  };

  const handleScan = () => {
    const res = triggerHumanScan(snapshot, nowMs, state.ownedUpgrades);
    setSnapshot(res.snapshot);
    showToast(res.message, res.ok ? 'blue' : 'orange');
    if (res.ok) {
      soundManager.play('scan');
      if (activeMatchConfig.roomId) {
        socketService.getSocket()?.emit('player:scan', {
          roomId: activeMatchConfig.roomId,
          matchId: snapshot.matchId,
          seekerId: humanId,
          scanRadius: state.ownedUpgrades.includes('long_range_scanner')
            ? 400
            : 260,
        });
      }
    }
  };

  const handleTag = () => {
    const res = triggerHumanTag(snapshot, nowMs);
    setSnapshot(res.snapshot);
    showToast(res.message, res.ok ? 'green' : 'orange');
    if (res.ok) {
      soundManager.play('tag');
      if (activeMatchConfig.roomId && tagCheck.nearestTarget) {
        socketService.getSocket()?.emit('player:tag', {
          roomId: activeMatchConfig.roomId,
          matchId: snapshot.matchId,
          seekerId: humanId,
          targetId: tagCheck.nearestTarget.id,
        });
      }
    }
  };

  const handleSwitchToSimulation = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setActiveMatchConfig((p) => ({ ...p, mode: 'simulation' }));
    setGpsConsentNeeded(false);
    setGpsWaitingFirstFix(false);
    setGpsError(null);
    showToast('Switched to Pune Simulation mode!', 'blue');
  };

  const human = snapshot.participants.find((p) => p.isHuman);
  const aliveHidersCount = snapshot.participants.filter(
    (p) => p.role === 'hider' && p.alive
  ).length;
  const totalAliveCount = snapshot.participants.filter((p) => p.alive).length;

  // Compass to nearest opponent
  const opponents = snapshot.participants.filter(
    (p) =>
      p.id !== snapshot.humanId &&
      p.role !== snapshot.humanRole &&
      p.alive &&
      (snapshot.humanRole === 'hider' || p.cloakedUntil < nowMs)
  );
  const nearestOpponent =
    human && opponents.length > 0
      ? [...opponents].sort(
          (a, b) => distanceMeters(human, a) - distanceMeters(human, b)
        )[0]
      : null;
  const nearestDist =
    human && nearestOpponent ? distanceMeters(human, nearestOpponent) : null;
  const compassAngle =
    human && nearestOpponent ? bearingDegrees(human, nearestOpponent) : 0;

  const heat = computeHeatState(snapshot, nowMs);
  const tagCheck = getTagEligibility(snapshot, nowMs);

  const isCloaked = Boolean(human && nowMs < human.cloakedUntil);
  const cloakActiveRem = human
    ? Math.max(0, Math.ceil((human.cloakedUntil - nowMs) / 1000))
    : 0;
  const cloakCdRem = human
    ? Math.max(0, Math.ceil((human.cloakCooldownUntil - nowMs) / 1000))
    : 0;
  const scanCdRem = human
    ? Math.max(0, Math.ceil((human.scanCooldownUntil - nowMs) / 1000))
    : 0;

  const distFromCenter = human
    ? distanceMeters(snapshot.zoneCenter, human)
    : 0;
  const outsideZone = distFromCenter > snapshot.zoneRadius;

  return (
    <div className="phone-shell h-[100dvh] overflow-hidden relative bg-[#e9f3ea]">
      {/* Fullscreen Interactive Pune Map */}
      <div className="absolute inset-0">
        <PuneMap
          center={snapshot.zoneCenter}
          zoneRadius={snapshot.zoneRadius}
          participants={snapshot.participants}
          humanId={snapshot.humanId}
          humanRole={snapshot.humanRole}
          nowMs={nowMs}
          lastScanAt={snapshot.lastScanAt}
          lastScanRadius={snapshot.lastScanRadius}
          recenterSignal={recenterSignal}
          onRecenter={() => setRecenterSignal((s) => s + 1)}
        />
      </div>

      {/* Top Floating Compact HUD */}
      <div className="relative z-[500] px-3 pt-3 safe-top pointer-events-none">
        <div className="pointer-events-auto bg-white/95 backdrop-blur-md border-2 border-[#e5e5e5] rounded-[20px] px-3.5 py-2.5 shadow-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#e9fad8] flex items-center justify-center shrink-0">
                <Peeko
                  expression={isCloaked ? 'cloaked' : 'happy'}
                  size={28}
                  animate={false}
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-[#4b4b4b] truncate">
                  {snapshot.phase === 'HIDER_SCATTER'
                    ? `Seeker released in ${formatTimer(snapshot.phaseRemainingSec)}`
                    : `${PHASE_LABELS[snapshot.phase]} · ${formatTimer(snapshot.phaseRemainingSec)}`}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={[
                      'text-[10px] font-black uppercase px-2 py-0.5 rounded-full',
                      snapshot.humanRole === 'seeker'
                        ? 'bg-[#ffe8e8] text-[#d92b2b]'
                        : 'bg-[#e9fad8] text-[#58a700]',
                    ].join(' ')}
                  >
                    {snapshot.humanRole}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#777777]">
                    {aliveHidersCount} Hiders · {totalAliveCount} Alive
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPaused(true)}
              aria-label="Pause match"
              className="w-9 h-9 rounded-xl bg-[#f3f5f7] border-2 border-[#e5e5e5] flex items-center justify-center text-[#4b4b4b] hover:bg-[#e8edf2] cursor-pointer shrink-0"
            >
              <Pause size={17} strokeWidth={2.8} />
            </button>
          </div>

          {/* Phase Timeline Progress */}
          <div className="grid grid-cols-5 gap-1">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className={[
                  'h-1.5 rounded-full transition-colors',
                  snapshot.phaseIndex > idx
                    ? 'bg-[#58cc02]'
                    : snapshot.phaseIndex === idx
                      ? 'bg-[#1cb0f6]'
                      : 'bg-[#e5e5e5]',
                ].join(' ')}
              />
            ))}
          </div>

          {/* Compass + Zone Status Row */}
          <div className="flex items-center justify-between text-xs pt-0.5">
            <div className="flex items-center gap-1.5 font-extrabold text-[#4b4b4b]">
              <CompassArrowIcon size={16} rotation={compassAngle} />
              <span>
                {nearestDist !== null
                  ? `${formatDistance(nearestDist)} away`
                  : 'Target cloaked'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-extrabold text-[#1899d6]">
                Zone: {Math.round(snapshot.zoneRadius)}m
              </span>
              {activeMatchConfig.mode === 'gps' && (
                <span className="inline-flex items-center gap-1 bg-[#e9fad8] text-[#58a700] text-[10px] font-black px-2 py-0.5 rounded-full">
                  <Radio size={11} />
                  GPS {gpsAccuracy ? `±${gpsAccuracy}m` : 'Live'}
                </span>
              )}
            </div>
          </div>

          {/* Zone Health / HP Bar (always visible; highlighted in danger zone for hiders & seekers in both Sim and GPS modes) */}
          {human && (
            <div className="pt-0.5">
              <div className="flex justify-between text-[10px] font-black uppercase mb-0.5">
                <span className={outsideZone ? 'text-[#ff4b4b] animate-pulse' : 'text-[#58a700]'}>
                  {outsideZone ? 'Danger Zone! HP Decreasing!' : 'Zone HP'}
                </span>
                <span className={outsideZone ? 'text-[#ff4b4b]' : 'text-[#4b4b4b]'}>
                  {Math.round(human.zoneHealth)}%
                </span>
              </div>
              <div className={outsideZone ? 'h-2 bg-[#ffe2e2] rounded-full overflow-hidden' : 'h-2 bg-[#e9fad8] rounded-full overflow-hidden'}>
                <div
                  className={[
                    'h-full transition-all duration-150',
                    outsideZone ? 'bg-[#ff4b4b]' : 'bg-[#58cc02]',
                  ].join(' ')}
                  style={{ width: `${human.zoneHealth}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* GPS Locating Pill */}
      {activeMatchConfig.mode === 'gps' &&
        !gpsConsentNeeded &&
        !gpsError &&
        gpsWaitingFirstFix && (
          <div className="relative z-[520] mx-3 mt-2 bg-white/95 border-2 border-[#1cb0f6] rounded-2xl px-3.5 py-2.5 shadow-md flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#1899d6]">
              Locking onto your current GPS location…
            </span>
            <ChunkyButton
              variant="white"
              size="sm"
              onClick={handleSwitchToSimulation}
            >
              Use Sim
            </ChunkyButton>
          </div>
        )}

      {/* GPS Safety / Error Banner */}
      {gpsError && (
        <div className="relative z-[520] mx-3 mt-2 bg-white border-2 border-[#ff4b4b] rounded-2xl p-3 shadow-lg space-y-2">
          <div className="flex items-start gap-2 text-xs font-extrabold text-[#d92b2b]">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{gpsError}</span>
          </div>
          <div className="flex gap-2">
            <ChunkyButton variant="blue" size="sm" onClick={startGpsWatch}>
              Retry GPS
            </ChunkyButton>
            <ChunkyButton
              variant="green"
              size="sm"
              onClick={handleSwitchToSimulation}
            >
              Use Simulation
            </ChunkyButton>
          </div>
        </div>
      )}

      {/* Lower Controls Overlay */}
      <div className="mt-auto relative z-[500] px-3 pb-3 safe-bottom pointer-events-none space-y-2.5">
        {/* Virtual Joystick (Simulation Mode Only) */}
        <div className="flex items-end justify-between">
          <div className="pointer-events-auto">
            {activeMatchConfig.mode === 'simulation' && (
              <VirtualJoystick
                disabled={paused}
                onVectorChange={(v) => {
                  joystickRef.current = v;
                }}
              />
            )}
          </div>

          {state.ownedUpgrades.includes('zone_shield') && (
            <div className="bg-white/90 border border-[#b8ef82] rounded-xl px-2.5 py-1 flex items-center gap-1 text-[10px] font-black text-[#58a700] shadow-sm">
              <ShieldIcon size={13} />
              Shield Active
            </div>
          )}
        </div>

        {/* Heat Meter + Ability Bar */}
        <div className="pointer-events-auto bg-white/95 backdrop-blur-md border-2 border-[#e5e5e5] rounded-[22px] p-3 shadow-lg space-y-2.5">
          {/* Heat Meter */}
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#afafaf] w-10">
              Heat
            </span>
            <div className="flex-1 h-3 bg-[#f0f0f0] rounded-full overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                animate={{
                  width: `${heat.percent}%`,
                  backgroundColor: heat.color,
                }}
                transition={{ duration: 0.25 }}
              />
            </div>
            <span
              className="text-xs font-black uppercase w-12 text-right"
              style={{ color: heat.color }}
            >
              {heat.label}
            </span>
          </div>

          {/* Role Actions */}
          {snapshot.humanRole === 'hider' ? (
            <ChunkyButton
              variant="purple"
              size="lg"
              fullWidth
              disabled={isCloaked || cloakCdRem > 0}
              onClick={handleCloak}
            >
              <MaskIcon size={20} color="#ffffff" />
              {isCloaked
                ? `Cloaked (${cloakActiveRem}s)`
                : cloakCdRem > 0
                  ? `Cloak Recharging (${cloakCdRem}s)`
                  : 'Activate Cloak'}
            </ChunkyButton>
          ) : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <ChunkyButton
                  variant="blue"
                  size="md"
                  disabled={scanCdRem > 0}
                  onClick={handleScan}
                >
                  <RadarIcon size={18} color="#ffffff" />
                  {scanCdRem > 0 ? `Scan (${scanCdRem}s)` : 'Scan Area'}
                </ChunkyButton>

                <ChunkyButton
                  variant="red"
                  size="md"
                  disabled={!tagCheck.canTag}
                  onClick={handleTag}
                >
                  Tag Target
                </ChunkyButton>
              </div>
              {!tagCheck.canTag && (
                <div className="text-[11px] font-extrabold text-center text-[#777777]">
                  {tagCheck.reason}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* GPS Safety Consent Gate */}
      {gpsConsentNeeded && (
        <div className="absolute inset-0 z-[700] bg-[#1a2b3c]/75 backdrop-blur-sm flex items-center justify-center p-5">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="GPS Safety Check"
            className="bg-white rounded-[26px] border-2 border-[#e5e5e5] p-5 w-full space-y-4"
          >
            <div className="flex items-center gap-2.5 text-[#ff9600]">
              <ShieldAlert size={24} />
              <h2 className="text-lg font-black text-[#4b4b4b]">
                GPS Safety Check
              </h2>
            </div>
            <p className="text-xs font-bold text-[#666666] leading-relaxed">
              Real GPS mode uses your live location only during this active
              match. Play strictly in safe public parks or pedestrian areas in{' '}
              <strong>{activeMatchConfig.preset.name}</strong>. Never play while
              driving or crossing roads.
            </p>
            <label className="flex items-center gap-2.5 bg-[#f7fafd] p-3 rounded-2xl cursor-pointer">
              <input
                type="checkbox"
                checked={gpsSafetyTick}
                onChange={(e) => setGpsSafetyTick(e.target.checked)}
                className="w-4 h-4 accent-[#58cc02]"
              />
              <span className="text-xs font-extrabold text-[#4b4b4b]">
                I confirm I am in a safe outdoor play area.
              </span>
            </label>
            <div className="space-y-2">
              <ChunkyButton
                variant="green"
                size="md"
                fullWidth
                disabled={!gpsSafetyTick}
                onClick={() => {
                  setActiveMatchConfig((p) => ({
                    ...p,
                    gpsSafetyConfirmed: true,
                  }));
                  setGpsConsentNeeded(false);
                }}
              >
                Enable GPS & Start
              </ChunkyButton>
              <ChunkyButton
                variant="white"
                size="sm"
                fullWidth
                onClick={handleSwitchToSimulation}
              >
                Switch to Simulation Instead
              </ChunkyButton>
            </div>
          </div>
        </div>
      )}

      {/* Match Complete / Eliminated Quick Overlay (both Simulation & GPS modes) */}
      {snapshot.phase === 'MATCH_COMPLETE' && (
        <div className="absolute inset-0 z-[660] bg-[#142536]/75 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="bg-white rounded-[28px] border-2 border-[#e5e5e5] p-6 w-full text-center space-y-4 shadow-2xl">
            <Peeko
              expression={
                (snapshot.humanRole === 'hider' && snapshot.winner === 'hiders') ||
                (snapshot.humanRole === 'seeker' && snapshot.winner === 'seeker')
                  ? 'cheering'
                  : 'sheepish'
              }
              size={105}
              className="mx-auto"
            />
            <div>
              <h2 className="text-2xl font-black text-[#4b4b4b]">
                {human && !human.alive
                  ? human.zoneHealth <= 0
                    ? 'Eliminated by Danger Zone!'
                    : 'Tagged by Seeker!'
                  : 'Match Complete!'}
              </h2>
              <p className="text-xs font-bold text-[#777777] mt-1">
                Opening your match results…
              </p>
            </div>
            <div className="space-y-2">
              <ChunkyButton
                variant="green"
                size="md"
                fullWidth
                onClick={() => {
                  if (navTimeoutRef.current !== null) {
                    window.clearTimeout(navTimeoutRef.current);
                    navTimeoutRef.current = null;
                  }
                  navigate('/results', { replace: true });
                }}
              >
                View Results
              </ChunkyButton>
              <ChunkyButton
                variant="white"
                size="md"
                fullWidth
                onClick={handleReturnHomeFromMatch}
              >
                RETURN TO HOME
              </ChunkyButton>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      <AnimatePresence>
        {paused && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[650] bg-[#142536]/80 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Taking a little break?"
              className="bg-white rounded-[28px] border-2 border-[#e5e5e5] p-6 w-full text-center space-y-4 shadow-2xl"
            >
              <Peeko expression="sleeping" size={115} className="mx-auto" />
              <div>
                <h2 className="text-2xl font-black text-[#4b4b4b]">
                  Taking a little break?
                </h2>
                <p className="text-xs font-bold text-[#777777] mt-1">
                  All timers are paused right where you left off.
                </p>
              </div>

              {!confirmLeave ? (
                <div className="space-y-2.5 pt-1">
                  <ChunkyButton
                    variant="green"
                    size="lg"
                    fullWidth
                    onClick={() => setPaused(false)}
                  >
                    Resume
                  </ChunkyButton>
                  <ChunkyButton
                    variant="red"
                    size="md"
                    fullWidth
                    onClick={() => setConfirmLeave(true)}
                  >
                    Leave Match
                  </ChunkyButton>
                </div>
              ) : (
                <div className="bg-[#fff4e5] border-2 border-[#ffd8a8] rounded-2xl p-3.5 space-y-3">
                  <p className="text-xs font-black text-[#9a5700]">
                    Leave this match? Your progress in this round will end.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <ChunkyButton
                      variant="white"
                      size="sm"
                      onClick={() => setConfirmLeave(false)}
                    >
                      Stay
                    </ChunkyButton>
                    <ChunkyButton
                      variant="red"
                      size="sm"
                      onClick={handleReturnHomeFromMatch}
                    >
                      Confirm Leave
                    </ChunkyButton>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};