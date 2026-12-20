import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldAlert, ChevronRight, Users, MapPin, LocateFixed } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import {
  GpsMatchmakingOverlay,
  GpsMatchStartPayload,
} from '../components/match/GpsMatchmakingOverlay';
import { RoleRevealOverlay } from '../components/match/RoleRevealOverlay';
import {
  DoorIcon,
  FlameIcon,
  GemIcon,
  GhostIcon,
  MapPinIcon,
  RadarIcon,
  ShieldIcon,
  StarIcon,
  TrophyIcon,
} from '../components/icons/GameIcons';
import { useGame, getLocalDateString } from '../context/GameContext';
import {
  ACHIEVEMENTS,
  LEAGUE_THRESHOLDS,
} from '../data/gameConfig';
import { PUNE_PRESETS } from '../data/puneLocations';
import {
  ActiveRole,
  ArenaSize,
  GameMode,
  MatchPace,
  PlayerRole,
} from '../types/game';
import { formatDistance } from '../utils/geo';

export const HomeScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    state,
    levelInfo,
    league,
    activeMatchConfig,
    setActiveMatchConfig,
    updateSettings,
    showToast,
  } = useGame();

  const [configOpen, setConfigOpen] = useState(false);
  const [gpsSafetyChecked, setGpsSafetyChecked] = useState(false);
  const [locating, setLocating] = useState(false);
  const [liveLocationLabel, setLiveLocationLabel] = useState<string | null>(null);
  const [locationPromptOpen, setLocationPromptOpen] = useState(false);
  const [gpsMatchmakingOpen, setGpsMatchmakingOpen] = useState(false);
  const [roleRevealOpen, setRoleRevealOpen] = useState(false);
  const [revealedRole, setRevealedRole] = useState<ActiveRole>('hider');

  // Open match configuration sheet when arriving via "Play Again"
  useEffect(() => {
    const navState = location.state as { openMatchConfig?: boolean } | null;
    if (navState?.openMatchConfig) {
      setConfigOpen(true);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const fetchRealLocation = useCallback(
    (silent = false) => {
      if (!('geolocation' in navigator)) {
        if (!silent) {
          showToast('Geolocation is not supported on this device.', 'orange');
        }
        return;
      }

      if (
        !window.isSecureContext &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        if (!silent) {
          showToast(
            'Mobile browsers require HTTPS for GPS location permission.',
            'orange'
          );
        }
        return;
      }

      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          let label = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
          let shortName = 'Current Area';

          try {
            const resp = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
            );
            if (resp.ok) {
              const data = await resp.json();
              const addr = data?.address || {};
              const locality =
                addr.suburb ||
                addr.neighbourhood ||
                addr.city_district ||
                addr.town ||
                addr.village ||
                addr.road;
              const city = addr.city || addr.state_district || addr.state;
              if (locality && city && locality !== city) {
                label = `${locality}, ${city}`;
                shortName = locality;
              } else if (locality || city) {
                label = String(locality || city);
                shortName = label;
              }
            }
          } catch {
            // Keep coordinate fallback if reverse-geocode is unavailable offline
          }

          setLiveLocationLabel(label);
          setActiveMatchConfig((prev) => ({
            ...prev,
            preset: {
              id: 'live-gps',
              name: shortName,
              areaHint: label,
              lat: latitude,
              lng: longitude,
              safetyNote:
                'Stay inside safe public outdoor areas and pedestrian paths nearby.',
            },
          }));
          setLocating(false);
          if (!silent) {
            showToast(`Location updated: ${label}`, 'green');
          }
        },
        (err) => {
          setLocating(false);
          if (!silent) {
            const msg =
              err.code === err.PERMISSION_DENIED
                ? 'Location permission denied. Allow GPS in browser settings.'
                : 'Could not fetch GPS location. Try again outdoors.';
            showToast(msg, 'orange');
          }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
      );
    },
    [setActiveMatchConfig, showToast]
  );

  // Check location permission on opening Home page
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    const dismissed =
      sessionStorage.getItem('sneakout_location_prompt_dismissed') === '1';

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted') {
            fetchRealLocation(true);
          } else if (res.state === 'prompt' && !dismissed) {
            setLocationPromptOpen(true);
          } else if (res.state === 'denied' && !dismissed) {
            setLocationPromptOpen(true);
          }
        })
        .catch(() => {
          if (!dismissed) setLocationPromptOpen(true);
        });
    } else if (!dismissed) {
      setLocationPromptOpen(true);
    }
  }, [fetchRealLocation]);

  const handleAllowLocation = () => {
    sessionStorage.setItem('sneakout_location_prompt_dismissed', '1');
    setLocationPromptOpen(false);
    fetchRealLocation(false);
  };

  const handleDismissLocationPrompt = () => {
    sessionStorage.setItem('sneakout_location_prompt_dismissed', '1');
    setLocationPromptOpen(false);
  };

  const today = getLocalDateString();
  const dailyDone =
    state.dailyChallengeDate === today && state.dailyChallengeCompleted;

  const recentUnlocked = ACHIEVEMENTS.filter((a) =>
    state.unlockedAchievements.includes(a.id)
  ).slice(-2);

  const handleStartMatch = () => {
    if (activeMatchConfig.mode === 'gps' && !gpsSafetyChecked) {
      showToast('Please confirm the outdoor safety check first.', 'orange');
      return;
    }
    if (activeMatchConfig.mode === 'gps') {
      // Trigger the phone/browser native location prompt directly inside the tap gesture
      if ('geolocation' in navigator && !liveLocationLabel) {
        fetchRealLocation(false);
      }
      setActiveMatchConfig((prev) => ({
        ...prev,
        gpsSafetyConfirmed: gpsSafetyChecked,
        roomId: undefined,
        roomCode: undefined,
        roomMatchId: undefined,
        roomMembers: undefined,
      }));
      setConfigOpen(false);
      setGpsMatchmakingOpen(true);
      return;
    }
    const wasRandom = activeMatchConfig.role === 'random';
    const resolvedSimRole: ActiveRole =
      activeMatchConfig.role === 'seeker'
        ? 'seeker'
        : activeMatchConfig.role === 'hider'
          ? 'hider'
          : Math.random() < 0.5
            ? 'hider'
            : 'seeker';

    setActiveMatchConfig((prev) => ({
      ...prev,
      role: resolvedSimRole,
      gpsSafetyConfirmed: undefined,
      roomId: undefined,
      roomCode: undefined,
      roomMatchId: undefined,
      roomMembers: undefined,
    }));
    setConfigOpen(false);
    if (wasRandom) {
      setRevealedRole(resolvedSimRole);
      setRoleRevealOpen(true);
    } else {
      navigate('/match');
    }
  };

  const handleGpsMatchReady = useCallback(
    (payload: GpsMatchStartPayload | null) => {
      setGpsMatchmakingOpen(false);
      const playerId = state.auth?.id || state.guestId;
      const wasRandom = activeMatchConfig.role === 'random';

      if (payload) {
        const assignedRaw = payload.roles[playerId] || activeMatchConfig.role;
        const resolvedRole: ActiveRole =
          assignedRaw === 'seeker'
            ? 'seeker'
            : assignedRaw === 'hider'
              ? 'hider'
              : Math.random() < 0.5
                ? 'hider'
                : 'seeker';
        setActiveMatchConfig((prev) => ({
          ...prev,
          role: resolvedRole,
          gpsSafetyConfirmed: true,
          roomId: payload.roomId,
          roomCode: payload.roomCode,
          roomMatchId: payload.matchId,
          roomMembers: payload.members,
        }));
        showToast(
          payload.members.length > 1
            ? `Match found with ${payload.members.length} players!`
            : 'Starting Real GPS match!',
          'green'
        );
        if (wasRandom) {
          setRevealedRole(resolvedRole);
          setRoleRevealOpen(true);
          return;
        }
      } else if (wasRandom) {
        const resolvedRole: ActiveRole =
          Math.random() < 0.5 ? 'hider' : 'seeker';
        setActiveMatchConfig((prev) => ({ ...prev, role: resolvedRole }));
        setRevealedRole(resolvedRole);
        setRoleRevealOpen(true);
        return;
      }
      navigate('/match');
    },
    [
      state.auth?.id,
      state.guestId,
      activeMatchConfig.role,
      setActiveMatchConfig,
      showToast,
      navigate,
    ]
  );

  const handleRoleRevealComplete = useCallback(() => {
    setRoleRevealOpen(false);
    navigate('/match');
  }, [navigate]);

  const leagueTarget = LEAGUE_THRESHOLDS[league].promoteAt;

  return (
    <div className="flex-1 flex flex-col pb-24">
      {/* Top Status Bar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b-2 border-[#f0f0f0] px-4 py-3 safe-top">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#e9fad8] border-2 border-[#b8ef82] flex items-center justify-center shrink-0">
              <Peeko expression="happy" size={34} animate={false} />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-black text-[#4b4b4b] leading-tight truncate">
                {state.username}
              </div>
              <div className="text-[11px] font-extrabold text-[#58a700] uppercase tracking-wider">
                Pune · Lv {levelInfo.level}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className="flex items-center gap-1 bg-[#fff4e5] border-2 border-[#ffd8a8] rounded-xl px-2.5 py-1"
              title="Daily streak"
            >
              <FlameIcon size={16} />
              <span className="text-xs font-black text-[#ff9600]">
                {state.streak}
              </span>
            </div>
            <div
              className="flex items-center gap-1 bg-[#ddf4ff] border-2 border-[#9ee0ff] rounded-xl px-2.5 py-1"
              title="Gems"
            >
              <GemIcon size={16} />
              <span className="text-xs font-black text-[#1899d6]">
                {state.gems}
              </span>
            </div>
            <div
              className="flex items-center gap-1 bg-[#fff9db] border-2 border-[#ffe57f] rounded-xl px-2.5 py-1"
              title="Total XP"
            >
              <StarIcon size={15} />
              <span className="text-xs font-black text-[#d49b00]">
                {state.xp}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="px-4 pt-4 space-y-4">
        {/* Welcome Hero Card */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-[#f2fde6] via-white to-[#ddf4ff] border-2 border-[#c7ee9e] rounded-[24px] p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <button
                type="button"
                onClick={() => fetchRealLocation(false)}
                disabled={locating}
                title="Tap to fetch your real GPS location"
                className="inline-flex items-center gap-1.5 bg-white border border-[#d6f0b8] hover:border-[#58cc02] rounded-full px-2.5 py-0.5 mb-2 cursor-pointer transition-colors max-w-full"
              >
                <MapPinIcon size={13} color="#58cc02" />
                <span className="text-[11px] font-black text-[#58a700] truncate">
                  {locating
                    ? 'Locating…'
                    : liveLocationLabel || `${activeMatchConfig.preset.name}, Pune`}
                </span>
                <LocateFixed
                  size={12}
                  className={[
                    'text-[#58a700] shrink-0',
                    locating ? 'animate-spin' : '',
                  ].join(' ')}
                />
              </button>
              <h1 className="text-[22px] font-black text-[#4b4b4b] leading-tight truncate">
                Welcome back, {state.username || 'Explorer'}!
              </h1>
              <p className="text-sm font-bold text-[#777777] mt-0.5">
                Ready to play a round?
              </p>
            </div>
            <Peeko expression="happy" size={92} className="shrink-0" />
          </div>

          <div className="mt-3">
            <ChunkyButton
              variant="green"
              size="lg"
              fullWidth
              onClick={() => setConfigOpen(true)}
            >
              Play
            </ChunkyButton>
          </div>
        </motion.section>

        {/* Daily Challenge */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[20px] p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#fff3d6] flex items-center justify-center">
                <FlameIcon size={18} />
              </div>
              <h2 className="text-sm font-black text-[#4b4b4b] uppercase tracking-wide">
                Daily Challenge
              </h2>
            </div>
            <span
              className={[
                'text-xs font-black px-2.5 py-1 rounded-full',
                dailyDone
                  ? 'bg-[#e9fad8] text-[#58a700]'
                  : 'bg-[#ddf4ff] text-[#1899d6]',
              ].join(' ')}
            >
              {dailyDone ? 'Completed +5 Gems' : '+5 Bonus Gems'}
            </span>
          </div>
          <p className="text-sm font-bold text-[#666666]">
            Complete 1 hide-and-seek match in Pune today.
          </p>
          <div className="mt-2.5 h-3 bg-[#f0f0f0] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#ff9600] rounded-full transition-all duration-300"
              style={{ width: dailyDone ? '100%' : '0%' }}
            />
          </div>
        </section>

        {/* League + Quick Rooms Row */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => navigate('/ranks')}
            className="text-left bg-white border-2 border-[#e5e5e5] border-b-[4px] rounded-[20px] p-3.5 hover:bg-[#fafafa] active:translate-y-[2px] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between mb-2">
              <TrophyIcon size={24} />
              <ChevronRight size={16} className="text-[#afafaf]" />
            </div>
            <div className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
              Current League
            </div>
            <div className="text-[16px] font-black text-[#4b4b4b] mt-0.5">
              {league}
            </div>
            <div className="text-xs font-extrabold text-[#1899d6] mt-1">
              {state.weeklyXp} / {leagueTarget} XP
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/rooms')}
            className="text-left bg-white border-2 border-[#e5e5e5] border-b-[4px] rounded-[20px] p-3.5 hover:bg-[#fafafa] active:translate-y-[2px] transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between mb-2">
              <DoorIcon size={24} />
              <ChevronRight size={16} className="text-[#afafaf]" />
            </div>
            <div className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
              Private Rooms
            </div>
            <div className="text-[16px] font-black text-[#4b4b4b] mt-0.5">
              Play Squad
            </div>
            <div className="text-xs font-extrabold text-[#58a700] mt-1">
              Host or Join
            </div>
          </button>
        </div>

        {/* Last Match Summary */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[20px] p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-black text-[#4b4b4b] uppercase tracking-wide">
              Last Match Summary
            </h2>
            {state.lastMatch && (
              <span
                className={[
                  'text-xs font-black px-2.5 py-0.5 rounded-full uppercase',
                  state.lastMatch.won
                    ? 'bg-[#e9fad8] text-[#58a700]'
                    : 'bg-[#ffe8e8] text-[#d92b2b]',
                ].join(' ')}
              >
                {state.lastMatch.won ? 'Victory' : 'Tough Match'}
              </span>
            )}
          </div>

          {state.lastMatch ? (
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="bg-[#f8fafc] rounded-xl p-2.5 text-center">
                <div className="text-[11px] font-extrabold text-[#afafaf] uppercase">
                  Area
                </div>
                <div className="text-xs font-black text-[#4b4b4b] truncate mt-0.5">
                  {state.lastMatch.locationName}
                </div>
              </div>
              <div className="bg-[#f8fafc] rounded-xl p-2.5 text-center">
                <div className="text-[11px] font-extrabold text-[#afafaf] uppercase">
                  Distance
                </div>
                <div className="text-xs font-black text-[#1899d6] mt-0.5">
                  {formatDistance(state.lastMatch.distanceWalked)}
                </div>
              </div>
              <div className="bg-[#f8fafc] rounded-xl p-2.5 text-center">
                <div className="text-[11px] font-extrabold text-[#afafaf] uppercase">
                  Rewards
                </div>
                <div className="text-xs font-black text-[#58a700] mt-0.5">
                  +{state.lastMatch.gemsEarned} Gems
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 py-1">
              <GhostIcon size={28} color="#ce82ff" />
              <p className="text-sm font-bold text-[#777777]">
                No matches played yet. Tap <strong>PLAY</strong> to try Pune
                Simulation mode!
              </p>
            </div>
          )}
        </section>

        {/* Recent Achievements */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[20px] p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-sm font-black text-[#4b4b4b] uppercase tracking-wide">
              Recent Achievements
            </h2>
            <button
              type="button"
              onClick={() => navigate('/me')}
              className="text-xs font-black text-[#1cb0f6] uppercase tracking-wide cursor-pointer"
            >
              View All
            </button>
          </div>

          {recentUnlocked.length > 0 ? (
            <div className="space-y-2">
              {recentUnlocked.map((ach) => (
                <div
                  key={ach.id}
                  className="flex items-center gap-3 bg-[#f7fde8] border border-[#cdeea4] rounded-xl p-2.5"
                >
                  <StarIcon size={20} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-black text-[#4b4b4b]">
                      {ach.title}
                    </div>
                    <div className="text-xs font-bold text-[#666666] truncate">
                      {ach.description}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-3 bg-[#f9fafb] rounded-xl p-3">
              <ShieldIcon size={24} color="#afafaf" />
              <p className="text-xs font-bold text-[#777777]">
                Unlock <strong>First Escape</strong> or <strong>First Tag</strong>{' '}
                in your first round for bonus gems!
              </p>
            </div>
          )}
        </section>
      </main>

      {/* Play Configuration Bottom Sheet */}
      <BottomSheet
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Configure Match"
      >
        <div className="space-y-5">
          {/* Role */}
          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
              Role
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['hider', 'seeker', 'random'] as PlayerRole[]).map((role) => {
                const active = activeMatchConfig.role === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() =>
                      setActiveMatchConfig((p) => ({ ...p, role }))
                    }
                    className={[
                      'py-2.5 px-2 rounded-2xl border-2 font-extrabold text-xs uppercase tracking-wide cursor-pointer transition-all',
                      active
                        ? 'bg-[#e9fad8] border-[#58cc02] text-[#58a700]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Game Mode */}
          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
              Game Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'simulation', label: 'Simulation (Bots)', sub: 'Play anywhere' },
                  { id: 'gps', label: 'Real GPS', sub: 'Walk outdoors' },
                ] as Array<{ id: GameMode; label: string; sub: string }>
              ).map((m) => {
                const active = activeMatchConfig.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setActiveMatchConfig((p) => ({ ...p, mode: m.id }))
                    }
                    className={[
                      'py-2.5 px-3 rounded-2xl border-2 text-left cursor-pointer transition-all',
                      active
                        ? 'bg-[#ddf4ff] border-[#1cb0f6] text-[#1899d6]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    <div className="text-xs font-black uppercase tracking-wide">
                      {m.label}
                    </div>
                    <div className="text-[11px] font-bold opacity-80 mt-0.5">
                      {m.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pace */}
          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
              Pace
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'demo', label: 'Quick (Fast ~90s)' },
                  { id: 'standard', label: 'Standard (~3m)' },
                ] as Array<{ id: MatchPace; label: string }>
              ).map((pace) => {
                const active = activeMatchConfig.pace === pace.id;
                return (
                  <button
                    key={pace.id}
                    type="button"
                    onClick={() =>
                      setActiveMatchConfig((p) => ({ ...p, pace: pace.id }))
                    }
                    className={[
                      'py-2.5 px-3 rounded-2xl border-2 text-xs font-black uppercase tracking-wide cursor-pointer',
                      active
                        ? 'bg-[#fff3d6] border-[#ff9600] text-[#d97a00]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {pace.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Play-area size */}
          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
              Play-Area Size
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { size: 300, label: 'Small · 300m' },
                { size: 500, label: 'Medium · 500m' },
                { size: 800, label: 'Large · 800m' },
              ] as Array<{ size: ArenaSize; label: string }>).map((opt) => {
                const active = activeMatchConfig.arenaSize === opt.size;
                return (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() =>
                      setActiveMatchConfig((p) => ({
                        ...p,
                        arenaSize: opt.size,
                      }))
                    }
                    className={[
                      'py-2.5 px-2 rounded-2xl border-2 text-xs font-black cursor-pointer',
                      active
                        ? 'bg-[#f4e8ff] border-[#ce82ff] text-[#9b42db]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Number of Hiders */}
          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
              Number of Hiders
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[2, 3, 4, 5].map((count) => {
                const active = activeMatchConfig.hiderCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() =>
                      setActiveMatchConfig((p) => ({
                        ...p,
                        hiderCount: count,
                      }))
                    }
                    className={[
                      'py-2.5 rounded-2xl border-2 text-sm font-black cursor-pointer',
                      active
                        ? 'bg-[#e9fad8] border-[#58cc02] text-[#58a700]'
                        : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                    ].join(' ')}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add Bots Toggle */}
          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2">
              Add Bots
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: true, label: 'Yes (Add Bots)' },
                { value: false, label: 'No (No Bots)' },
              ].map((opt) => {
                const active = (activeMatchConfig.includeBots ?? true) === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() =>
                      setActiveMatchConfig((p) => ({
                        ...p,
                        includeBots: opt.value,
                      }))
                    }
                    className={[
                      'py-2.5 rounded-2xl border-2 text-xs font-black cursor-pointer',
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

          {/* Simulation Bot Speed */}
          {(activeMatchConfig.includeBots ?? true) && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
                  Simulation Bot Speed
                </label>
                <span className="text-xs font-black text-[#1899d6]">
                  {activeMatchConfig.botSpeedMultiplier}x
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[0.75, 1, 1.4].map((spd) => {
                  const active = activeMatchConfig.botSpeedMultiplier === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => {
                        setActiveMatchConfig((p) => ({
                          ...p,
                          botSpeedMultiplier: spd,
                        }));
                        updateSettings({ botSpeedMultiplier: spd });
                      }}
                      className={[
                        'py-2.5 rounded-2xl border-2 text-xs font-black cursor-pointer',
                        active
                          ? 'bg-[#ddf4ff] border-[#1cb0f6] text-[#1899d6]'
                          : 'bg-white border-[#e5e5e5] text-[#4b4b4b]',
                      ].join(' ')}
                    >
                      {spd === 0.75 ? 'Chill' : spd === 1 ? 'Normal' : 'Fast'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pune Starting Area Preset (Simulation) or Current GPS Notice */}
          {activeMatchConfig.mode === 'simulation' ? (
            <div>
              <label
                htmlFor="pune-preset-select"
                className="block text-xs font-black text-[#afafaf] uppercase tracking-wider mb-2"
              >
                Pune Play Area Preset
              </label>
              <div className="relative">
                <select
                  id="pune-preset-select"
                  value={activeMatchConfig.preset.id}
                  onChange={(e) => {
                    const found = PUNE_PRESETS.find(
                      (p) => p.id === e.target.value
                    );
                    if (found) {
                      setActiveMatchConfig((p) => ({ ...p, preset: found }));
                    }
                  }}
                  className="w-full appearance-none bg-white border-2 border-[#e5e5e5] rounded-2xl px-3.5 py-2.5 text-sm font-extrabold text-[#4b4b4b] focus:outline-none focus:border-[#1cb0f6]"
                >
                  {activeMatchConfig.preset.id === 'live-gps' && (
                    <option value="live-gps">
                      {activeMatchConfig.preset.areaHint} (My GPS)
                    </option>
                  )}
                  {PUNE_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name} — {preset.areaHint}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[11px] font-bold text-[#777777] mt-1.5 flex items-start gap-1.5">
                <MapPin size={14} className="text-[#58cc02] shrink-0 mt-0.5" />
                <span>{activeMatchConfig.preset.safetyNote}</span>
              </p>
            </div>
          ) : (
            <div className="bg-[#ddf4ff]/60 border-2 border-[#9ee0ff] rounded-2xl p-3 space-y-2">
              <div className="flex items-start gap-2">
                <MapPin size={16} className="text-[#1899d6] shrink-0 mt-0.5" />
                <div className="text-xs font-extrabold text-[#1899d6]">
                  {liveLocationLabel
                    ? `GPS Ready: ${liveLocationLabel}`
                    : 'Outdoor GPS mode centers the safe zone on your current location.'}
                </div>
              </div>
              {!liveLocationLabel && (
                <ChunkyButton
                  type="button"
                  variant="blue"
                  size="sm"
                  fullWidth
                  onClick={() => fetchRealLocation(false)}
                >
                  <LocateFixed size={14} />
                  {locating ? 'Requesting Location…' : 'Allow Location Access'}
                </ChunkyButton>
              )}
            </div>
          )}

          {/* Real GPS safety confirmation */}
          {activeMatchConfig.mode === 'gps' && (
            <div className="bg-[#fff4e5] border-2 border-[#ffd8a8] rounded-2xl p-3 space-y-2">
              <div className="flex items-center gap-2 text-[#d97a00] font-black text-xs uppercase tracking-wide">
                <ShieldAlert size={16} />
                Outdoor Safety Confirmation Required
              </div>
              <p className="text-xs font-bold text-[#665033] leading-relaxed">
                Only play in safe public outdoor areas or parks. Never play
                while driving, crossing busy roads, or entering private
                property or railway tracks.
              </p>
              <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={gpsSafetyChecked}
                  onChange={(e) => setGpsSafetyChecked(e.target.checked)}
                  className="w-4 h-4 accent-[#58cc02]"
                />
                <span className="text-xs font-extrabold text-[#4b4b4b]">
                  I am in a safe outdoor area and will stay alert.
                </span>
              </label>
            </div>
          )}

          {/* Match Summary Box */}
          <div className="bg-[#f5f9fc] border-2 border-[#dce9f5] rounded-2xl p-3.5 space-y-1.5">
            <div className="text-xs font-black text-[#1899d6] uppercase tracking-wider">
              Match Summary
            </div>
            <div className="flex items-center justify-between text-xs font-extrabold text-[#4b4b4b]">
              <span className="flex items-center gap-1.5">
                <RadarIcon size={15} />
                {activeMatchConfig.mode === 'simulation'
                  ? 'Simulation (AI Bots)'
                  : 'Real GPS'}
              </span>
              <span className="flex items-center gap-1.5">
                <Users size={14} className="text-[#58cc02]" />
                {activeMatchConfig.hiderCount} Hiders vs 1 Seeker
              </span>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-[#777777]">
              <span>
                {activeMatchConfig.mode === 'gps'
                  ? `Current GPS Location (${activeMatchConfig.arenaSize}m)`
                  : `${activeMatchConfig.preset.name} (${activeMatchConfig.arenaSize}m)`}
              </span>
              <span className="uppercase font-extrabold text-[#58a700]">
                Role: {activeMatchConfig.role}
              </span>
            </div>
          </div>

          <ChunkyButton
            variant="green"
            size="lg"
            fullWidth
            onClick={handleStartMatch}
          >
            Start Match
          </ChunkyButton>
        </div>
      </BottomSheet>

      {/* Themed Location Permission Prompt */}
      <AnimatePresence>
        {locationPromptOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-5">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleDismissLocationPrompt}
              className="fixed inset-0 bg-[#1a2b3c]/50 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Enable location permission"
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', damping: 24, stiffness: 320 }}
              className="relative z-10 w-full max-w-[376px] bg-white rounded-[28px] border-2 border-[#e5e5e5] p-6 text-center shadow-2xl space-y-4"
            >
              <div className="inline-flex items-center gap-1.5 bg-[#e9fad8] border border-[#c7ee9e] rounded-full px-3 py-1">
                <MapPinIcon size={14} color="#58cc02" />
                <span className="text-[11px] font-black text-[#58a700] uppercase tracking-wider">
                  Location Access
                </span>
              </div>

              <div className="flex justify-center">
                <Peeko expression="peeking" size={108} />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-[22px] font-black text-[#4b4b4b] leading-tight">
                  Find your play zone!
                </h2>
                <p className="text-xs font-bold text-[#777777] leading-relaxed">
                  Allow location access so SneakOut can display your real area on
                  the Home screen and center outdoor matches right where you
                  are.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <ChunkyButton
                  variant="green"
                  size="lg"
                  fullWidth
                  onClick={handleAllowLocation}
                >
                  <LocateFixed size={17} />
                  Allow Location
                </ChunkyButton>
                <ChunkyButton
                  variant="white"
                  size="md"
                  fullWidth
                  onClick={handleDismissLocationPrompt}
                >
                  Not Now
                </ChunkyButton>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Real GPS 30s Matchmaking Overlay */}
      <GpsMatchmakingOverlay
        open={gpsMatchmakingOpen}
        playerId={state.auth?.id || state.guestId}
        username={state.username}
        config={activeMatchConfig}
        onCancel={() => {
          setGpsMatchmakingOpen(false);
          showToast('Matchmaking cancelled.', 'blue');
        }}
        onMatchReady={handleGpsMatchReady}
      />

      {/* Suspenseful Among Us-style Role Reveal Overlay for Random mode */}
      <RoleRevealOverlay
        open={roleRevealOpen}
        role={revealedRole}
        onComplete={handleRoleRevealComplete}
      />
    </div>
  );
};
