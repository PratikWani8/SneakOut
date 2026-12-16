import React, { useEffect, useState } from 'react';
import {
  Check,
  Edit2,
  Lock,
  LogOut,
  MapPin,
  Shield,
  Volume2,
  VolumeX,
  Smartphone,
} from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import {
  FlameIcon,
  GemIcon,
  GhostIcon,
  MapPinIcon,
  MaskIcon,
  ShieldIcon,
  StarIcon,
  TrophyIcon,
} from '../components/icons/GameIcons';
import { useGame } from '../context/GameContext';
import { ACHIEVEMENTS } from '../data/gameConfig';
import { AchievementDef } from '../types/game';
import { formatDistance } from '../utils/geo';

function renderAchievementIcon(icon: AchievementDef['icon'], unlocked: boolean) {
  const color = unlocked ? undefined : '#afafaf';
  switch (icon) {
    case 'ghost':
      return <GhostIcon size={22} color={color || '#58cc02'} />;
    case 'star':
      return <StarIcon size={22} color={color || '#ffc800'} />;
    case 'trophy':
      return <TrophyIcon size={22} color={color || '#ff9600'} />;
    case 'mask':
      return <MaskIcon size={22} color={color || '#ce82ff'} />;
    case 'mapPin':
      return <MapPinIcon size={22} color={color || '#1cb0f6'} />;
    case 'flame':
      return <FlameIcon size={22} color={color || '#ff9600'} />;
    case 'shield':
      return <ShieldIcon size={22} color={color || '#58cc02'} />;
  }
}

export const ProfileScreen: React.FC = () => {
  const {
    state,
    levelInfo,
    league,
    winRate,
    updateSettings,
    updateUsername,
    checkUsernameAvailability,
    loginUser,
    registerUser,
    logoutUser,
    reopenOnboarding,
    showToast,
  } = useGame();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(state.username);
  const [nameSuggestions, setNameSuggestions] = useState<string[]>([]);
  const [nameCheckMessage, setNameCheckMessage] = useState<string | null>(null);
  const [nameAvailable, setNameAvailable] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<string>('Checking...');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regUsername, setRegUsername] = useState(state.username);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Unsupported');
      return;
    }
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          setGpsStatus(
            res.state === 'granted'
              ? 'Granted'
              : res.state === 'denied'
                ? 'Denied'
                : 'Prompt on Play'
          );
        })
        .catch(() => setGpsStatus('Available'));
    } else {
      setGpsStatus('Available');
    }
  }, []);

  useEffect(() => {
    if (!editingName) return;
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed.toLowerCase() === state.username.toLowerCase()) {
      setNameCheckMessage(null);
      setNameSuggestions([]);
      setNameAvailable(true);
      return;
    }

    let cancelled = false;
    const t = window.setTimeout(() => {
      checkUsernameAvailability(trimmed)
        .then((res) => {
          if (cancelled) return;
          if (res.available) {
            setNameAvailable(true);
            setNameCheckMessage(`${trimmed} is available!`);
            setNameSuggestions([]);
          } else {
            setNameAvailable(false);
            setNameCheckMessage(res.reason || 'Username already taken.');
            setNameSuggestions(res.suggestions || []);
          }
        })
        .catch(() => {
          if (cancelled) return;
          setNameCheckMessage(null);
          setNameSuggestions([]);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [editingName, nameInput, state.username, checkUsernameAvailability]);

  const handleSaveName = async () => {
    const res = await updateUsername(nameInput);
    if (!res.ok) {
      showToast(res.error || 'Could not update player name.', 'red');
      return;
    }
    setEditingName(false);
    showToast('Player name updated!', 'green');
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await loginUser(email, password);
        showToast('Signed in! Progress synced.', 'green');
      } else {
        await registerUser(email, password);
        showToast('Account created & synced!', 'green');
      }
      setAuthModalOpen(false);
      setPassword('');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Authentication failed.',
        'red'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const xpPct = Math.min(
    100,
    Math.round((levelInfo.xpIntoLevel / levelInfo.xpForNextLevel) * 100)
  );

  return (
    <div className="flex-1 flex flex-col pb-24">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b-2 border-[#f0f0f0] px-4 py-3.5 safe-top">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-black text-[#4b4b4b]">Explorer Profile</h1>
          <div className="flex items-center gap-1.5 bg-[#ddf4ff] border-2 border-[#9ee0ff] rounded-xl px-2.5 py-1">
            <GemIcon size={16} />
            <span className="text-xs font-black text-[#1899d6]">
              {state.gems}
            </span>
          </div>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* Identity Card */}
        <section className="bg-gradient-to-br from-[#ddf4ff]/70 via-white to-[#e9fad8]/70 border-2 border-[#e5e5e5] rounded-[24px] p-4">
          <div className="flex items-center gap-3.5">
            <div className="w-20 h-20 rounded-3xl bg-white border-2 border-[#c7ee9e] flex items-center justify-center shrink-0">
              <Peeko expression="happy" size={70} />
            </div>

            <div className="flex-1 min-w-0">
              {editingName ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={16}
                      className="min-w-0 flex-1 bg-white border-2 border-[#1cb0f6] rounded-xl px-2.5 py-1 text-sm font-black text-[#4b4b4b]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={!nameAvailable}
                      className="w-8 h-8 rounded-xl bg-[#58cc02] disabled:opacity-50 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Check size={16} strokeWidth={3} />
                    </button>
                  </div>
                  {nameCheckMessage && (
                    <div
                      className={[
                        'text-[11px] font-extrabold',
                        nameAvailable ? 'text-[#58a700]' : 'text-[#ff4b4b]',
                      ].join(' ')}
                    >
                      {nameCheckMessage}
                    </div>
                  )}
                  {!nameAvailable && nameSuggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {nameSuggestions.slice(0, 3).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setNameInput(s)}
                          className="bg-[#e9fad8] border border-[#c7ee9e] text-[#58a700] text-[11px] font-black px-2 py-0.5 rounded-full cursor-pointer"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-[#4b4b4b] truncate">
                    {state.username}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(state.username);
                      setEditingName(true);
                    }}
                    aria-label="Edit username"
                    className="text-[#afafaf] hover:text-[#1cb0f6] cursor-pointer"
                  >
                    <Edit2 size={15} />
                  </button>
                </div>
              )}

              <div className="text-xs font-extrabold text-[#1899d6] mt-0.5">
                {league} League · Joined December 2026
              </div>

              <div className="mt-2">
                <div className="flex items-center justify-between text-[11px] font-black text-[#777777] mb-1">
                  <span>Level {levelInfo.level}</span>
                  <span>
                    {levelInfo.xpIntoLevel} / {levelInfo.xpForNextLevel} XP
                  </span>
                </div>
                <div className="h-2.5 bg-[#e5e5e5] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#58cc02] rounded-full transition-all duration-300"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Statistics Grid */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[22px] p-4">
          <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider mb-3">
            Pune Statistics
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { label: 'Matches', value: state.stats.matchesPlayed },
              { label: 'Wins', value: state.stats.matchesWon },
              { label: 'Win Rate', value: `${winRate}%` },
              {
                label: 'Distance',
                value: formatDistance(state.stats.distanceWalked),
              },
              { label: 'Tagged', value: state.stats.hidersTagged },
              { label: 'Scans', value: state.stats.totalScans },
            ].map((stat) => (
              <div
                key={stat.label}
                className="bg-[#f8fafc] border border-[#eef2f6] rounded-2xl p-2.5 text-center"
              >
                <div className="text-base font-black text-[#4b4b4b]">
                  {stat.value}
                </div>
                <div className="text-[11px] font-extrabold text-[#afafaf] uppercase mt-0.5">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Achievements */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[22px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
              Achievements ({state.unlockedAchievements.length}/
              {ACHIEVEMENTS.length})
            </h2>
          </div>

          <div className="space-y-2.5">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = state.unlockedAchievements.includes(ach.id);
              const rawVal =
                ach.metric === 'streak'
                  ? state.streak
                  : state.stats[ach.metric];
              const progress = Math.min(ach.target, rawVal);
              const pct = Math.min(
                100,
                Math.round((progress / ach.target) * 100)
              );

              return (
                <div
                  key={ach.id}
                  className={[
                    'border-2 rounded-2xl p-3 flex items-center gap-3',
                    unlocked
                      ? 'bg-[#f7fde8] border-[#cdeea4]'
                      : 'bg-[#fafafa] border-[#eeeeee]',
                  ].join(' ')}
                >
                  <div
                    className={[
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                      unlocked ? 'bg-white' : 'bg-[#f0f0f0]',
                    ].join(' ')}
                  >
                    {renderAchievementIcon(ach.icon, unlocked)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-[#4b4b4b] truncate">
                        {ach.title}
                      </span>
                      {unlocked ? (
                        <span className="text-[10px] font-black uppercase bg-[#58cc02] text-white px-2 py-0.5 rounded-full">
                          Unlocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-[#afafaf] uppercase">
                          <Lock size={11} /> +{ach.rewardGems} Gems
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-[#777777] mt-0.5">
                      {ach.description}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-2 bg-[#e5e5e5] rounded-full overflow-hidden">
                        <div
                          className={[
                            'h-full rounded-full transition-all',
                            unlocked ? 'bg-[#58cc02]' : 'bg-[#1cb0f6]',
                          ].join(' ')}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-black text-[#afafaf]">
                        {progress}/{ach.target}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Settings & Account */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[22px] p-4 space-y-3">
          <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
            Settings & Privacy
          </h2>

          {/* Sound Effects */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2.5">
              {state.settings.soundEnabled ? (
                <Volume2 size={18} className="text-[#58cc02]" />
              ) : (
                <VolumeX size={18} className="text-[#afafaf]" />
              )}
              <span className="text-sm font-extrabold text-[#4b4b4b]">
                Sound Effects
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({ soundEnabled: !state.settings.soundEnabled })
              }
              className={[
                'w-12 h-7 rounded-full p-1 transition-colors cursor-pointer',
                state.settings.soundEnabled ? 'bg-[#58cc02]' : 'bg-[#e5e5e5]',
              ].join(' ')}
              aria-label="Toggle sound effects"
            >
              <div
                className={[
                  'w-5 h-5 rounded-full bg-white transition-transform',
                  state.settings.soundEnabled ? 'translate-x-5' : 'translate-x-0',
                ].join(' ')}
              />
            </button>
          </div>

          {/* Haptic Feedback */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2.5">
              <Smartphone size={18} className="text-[#1cb0f6]" />
              <span className="text-sm font-extrabold text-[#4b4b4b]">
                Haptic Feedback
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  hapticsEnabled: !state.settings.hapticsEnabled,
                })
              }
              className={[
                'w-12 h-7 rounded-full p-1 transition-colors cursor-pointer',
                state.settings.hapticsEnabled ? 'bg-[#1cb0f6]' : 'bg-[#e5e5e5]',
              ].join(' ')}
              aria-label="Toggle haptic feedback"
            >
              <div
                className={[
                  'w-5 h-5 rounded-full bg-white transition-transform',
                  state.settings.hapticsEnabled
                    ? 'translate-x-5'
                    : 'translate-x-0',
                ].join(' ')}
              />
            </button>
          </div>

          {/* Privacy Setting */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2.5">
              <Shield size={18} className="text-[#ce82ff]" />
              <div>
                <div className="text-sm font-extrabold text-[#4b4b4b]">
                  Public League Profile
                </div>
                <div className="text-[11px] font-bold text-[#afafaf]">
                  Show username on weekly leaderboards
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  profilePublic: !state.settings.profilePublic,
                })
              }
              className={[
                'w-12 h-7 rounded-full p-1 transition-colors cursor-pointer',
                state.settings.profilePublic ? 'bg-[#ce82ff]' : 'bg-[#e5e5e5]',
              ].join(' ')}
              aria-label="Toggle public league profile"
            >
              <div
                className={[
                  'w-5 h-5 rounded-full bg-white transition-transform',
                  state.settings.profilePublic
                    ? 'translate-x-5'
                    : 'translate-x-0',
                ].join(' ')}
              />
            </button>
          </div>

          {/* Location Permission Status */}
          <div className="flex items-center justify-between bg-[#f8fafc] rounded-2xl px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#4b4b4b]">
              <MapPin size={16} className="text-[#58cc02]" />
              Location Permission
            </div>
            <span className="text-xs font-black text-[#1899d6]">
              {gpsStatus}
            </span>
          </div>

          {/* Account Actions */}
          <div className="pt-2 space-y-2">
            {state.auth ? (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#58a700] bg-[#e9fad8] rounded-xl px-3 py-2">
                  Signed in as <strong>{state.auth.email}</strong> (Cloud
                  Sync Active)
                </div>
                <ChunkyButton
                  variant="red"
                  size="md"
                  fullWidth
                  onClick={logoutUser}
                >
                  <LogOut size={16} />
                  Logout
                </ChunkyButton>
              </div>
            ) : (
              <ChunkyButton
                variant="blue"
                size="md"
                fullWidth
                onClick={() => setAuthModalOpen(true)}
              >
                Sign In / Create Account
              </ChunkyButton>
            )}

            <ChunkyButton
              variant="white"
              size="sm"
              fullWidth
              onClick={reopenOnboarding}
            >
              Replay Tutorial
            </ChunkyButton>
          </div>
        </section>
      </main>

      {/* Account Auth Sheet */}
      <BottomSheet
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title={authMode === 'login' ? 'Sign In' : 'Create Account'}
      >
        <form onSubmit={handleAuthSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={[
                'py-2 rounded-xl border-2 text-xs font-black uppercase cursor-pointer',
                authMode === 'login'
                  ? 'bg-[#ddf4ff] border-[#1cb0f6] text-[#1899d6]'
                  : 'bg-white border-[#e5e5e5] text-[#afafaf]',
              ].join(' ')}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={[
                'py-2 rounded-xl border-2 text-xs font-black uppercase cursor-pointer',
                authMode === 'register'
                  ? 'bg-[#e9fad8] border-[#58cc02] text-[#58a700]'
                  : 'bg-white border-[#e5e5e5] text-[#afafaf]',
              ].join(' ')}
            >
              Register
            </button>
          </div>

          {authMode === 'register' && (
            <div>
              <label className="block text-xs font-black text-[#afafaf] uppercase mb-1">
                Explorer Name
              </label>
              <input
                type="text"
                required
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                className="w-full border-2 border-[#e5e5e5] rounded-2xl px-3.5 py-2.5 text-sm font-extrabold text-[#4b4b4b]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="explorer@pune.in"
              className="w-full border-2 border-[#e5e5e5] rounded-2xl px-3.5 py-2.5 text-sm font-extrabold text-[#4b4b4b]"
            />
          </div>

          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full border-2 border-[#e5e5e5] rounded-2xl px-3.5 py-2.5 text-sm font-extrabold text-[#4b4b4b]"
            />
          </div>

          <ChunkyButton
            type="submit"
            variant="green"
            size="lg"
            fullWidth
            disabled={authBusy}
          >
            {authBusy
              ? 'Connecting...'
              : authMode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </ChunkyButton>
        </form>
      </BottomSheet>
    </div>
  );
};
