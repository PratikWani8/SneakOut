import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Edit2, Lock, Settings } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import {
  FlameIcon,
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
  const navigate = useNavigate();
  const {
    state,
    levelInfo,
    league,
    winRate,
    updateUsername,
    checkUsernameAvailability,
    showToast,
  } = useGame();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(state.username);
  const [nameSuggestions, setNameSuggestions] = useState<string[]>([]);
  const [nameCheckMessage, setNameCheckMessage] = useState<string | null>(null);
  const [nameAvailable, setNameAvailable] = useState(true);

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

  const xpPct = Math.min(
    100,
    Math.round((levelInfo.xpIntoLevel / levelInfo.xpForNextLevel) * 100)
  );

  return (
    <div className="flex-1 flex flex-col pb-24">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b-2 border-[#f0f0f0] px-4 py-3.5 safe-top">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-black text-[#4b4b4b]">Explorer Profile</h1>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Open settings"
            className="w-10 h-10 rounded-2xl bg-[#f3f5f7] border-2 border-[#e5e5e5] flex items-center justify-center text-[#4b4b4b] hover:bg-[#e8edf2] active:translate-y-[1px] cursor-pointer shrink-0"
          >
            <Settings size={20} strokeWidth={2.5} />
          </button>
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
      </main>
    </div>
  );
};
