import React, { useState } from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { GhostIcon, TrophyIcon } from '../components/icons/GameIcons';
import { Peeko } from '../components/Peeko';
import { useGame } from '../context/GameContext';
import { LEAGUE_THRESHOLDS, LEAGUE_TIERS } from '../data/gameConfig';
import { LeagueTier } from '../types/game';

export const RanksScreen: React.FC = () => {
  const { state, league, leaderboard } = useGame();
  const [selectedLeague, setSelectedLeague] = useState<LeagueTier>(league);

  const leagueEntries = leaderboard.filter(
    (entry) => entry.league === selectedLeague
  );

  const userRankInLeague =
    leagueEntries.findIndex((e) => e.isCurrentUser) + 1 || null;

  const threshold = LEAGUE_THRESHOLDS[selectedLeague];
  const progressPct =
    selectedLeague === 'Diamond'
      ? 100
      : Math.min(
          100,
          Math.max(
            4,
            Math.round(
              ((state.weeklyXp - threshold.minXp) /
                Math.max(1, threshold.promoteAt - threshold.minXp)) *
                100
            )
          )
        );

  const topThree = leagueEntries.slice(0, 3);

  return (
    <div className="flex-1 flex flex-col pb-24">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b-2 border-[#f0f0f0] px-4 py-3.5 safe-top">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <TrophyIcon size={26} />
            <div>
              <h1 className="text-xl font-black text-[#4b4b4b] leading-none">
                {selectedLeague} League
              </h1>
              <p className="text-xs font-bold text-[#afafaf] mt-1">
                Weekly Pune Rankings
              </p>
            </div>
          </div>

          <span className="bg-[#fff9db] border-2 border-[#ffe57f] text-[#d49b00] text-xs font-black px-3 py-1 rounded-full">
            {state.weeklyXp} XP
          </span>
        </div>

        {/* League Tabs */}
        <div className="grid grid-cols-4 gap-1.5 mt-3">
          {LEAGUE_TIERS.map((tier) => {
            const active = selectedLeague === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => setSelectedLeague(tier)}
                className={[
                  'py-1.5 rounded-xl text-xs font-black uppercase tracking-wide border-2 cursor-pointer transition-colors',
                  active
                    ? 'bg-[#fff3d6] border-[#ffc800] text-[#b37400]'
                    : 'bg-white border-[#e5e5e5] text-[#afafaf]',
                ].join(' ')}
              >
                {tier}
              </button>
            );
          })}
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* Weekly Progress & Promotion Zone Card */}
        <section className="bg-gradient-to-br from-[#fff9db] to-white border-2 border-[#ffe57f] rounded-[22px] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black text-[#b37400] uppercase tracking-wider">
                Your League: {league}
              </div>
              <div className="text-lg font-black text-[#4b4b4b] mt-0.5">
                {userRankInLeague
                  ? `Rank #${userRankInLeague} in ${selectedLeague}`
                  : `Viewing ${selectedLeague} Tier`}
              </div>
              <p className="text-xs font-bold text-[#777777] mt-0.5">
                {selectedLeague === 'Diamond'
                  ? 'Top tier reached! Defend your spot.'
                  : `Reach ${threshold.promoteAt} weekly XP to promote!`}
              </p>
            </div>
            <TrophyIcon size={44} color={threshold.color} />
          </div>

          <div className="mt-3">
            <div className="flex justify-between text-[11px] font-black text-[#afafaf] uppercase mb-1">
              <span>Weekly Progress</span>
              <span>{state.weeklyXp} XP</span>
            </div>
            <div className="h-3.5 bg-[#f0f0f0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#ffc800] rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* Top 3 Podium */}
        {topThree.length > 0 && (
          <section className="grid grid-cols-3 gap-2 pt-1">
            {topThree.map((player, idx) => (
              <div
                key={player.id}
                className={[
                  'rounded-[20px] p-3 text-center border-2 flex flex-col items-center',
                  idx === 0
                    ? 'bg-[#fff9db] border-[#ffc800]'
                    : 'bg-white border-[#e5e5e5]',
                  player.isCurrentUser ? 'ring-2 ring-[#58cc02]' : '',
                ].join(' ')}
              >
                <span
                  className={[
                    'text-[11px] font-black px-2 py-0.5 rounded-full mb-1.5',
                    idx === 0
                      ? 'bg-[#ffc800] text-white'
                      : idx === 1
                        ? 'bg-[#cbd5e1] text-[#475569]'
                        : 'bg-[#e6b89c] text-[#6b3d1e]',
                  ].join(' ')}
                >
                  #{idx + 1}
                </span>
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center mb-1.5"
                  style={{ backgroundColor: `${player.avatarColor}22` }}
                >
                  <GhostIcon size={22} color={player.avatarColor} />
                </div>
                <div className="text-xs font-black text-[#4b4b4b] truncate w-full">
                  {player.username}
                </div>
                <div className="text-[11px] font-extrabold text-[#1899d6] mt-0.5">
                  {player.weeklyXp} XP
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Full Leaderboard List */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[22px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#e9fad8] border-b border-[#d4f2b3] flex items-center gap-1.5 text-xs font-black text-[#58a700] uppercase tracking-wider">
            <ArrowUp size={14} strokeWidth={3} />
            Promotion Zone (Top 3)
          </div>

          <div className="divide-y divide-[#f0f0f0]">
            {leagueEntries.length === 0 ? (
              <div className="px-4 py-8 text-center flex flex-col items-center gap-2">
                <Peeko expression="shrugging" size={88} />
                <div className="text-sm font-black text-[#4b4b4b]">
                  No players in {selectedLeague} League yet
                </div>
                <p className="text-xs font-bold text-[#afafaf] max-w-[230px]">
                  Play matches to earn XP and be the first to claim this tier!
                </p>
              </div>
            ) : (
              leagueEntries.map((entry, idx) => {
                const rank = idx + 1;
                const isPromote = rank <= 3 && selectedLeague !== 'Diamond';
                const isDemote =
                  selectedLeague !== 'Bronze' &&
                  rank > Math.max(3, leagueEntries.length - 2);

                return (
                  <div
                    key={entry.id}
                    className={[
                      'flex items-center justify-between px-4 py-3',
                      entry.isCurrentUser ? 'bg-[#ddf4ff]/65' : 'bg-white',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={[
                          'w-6 text-center text-sm font-black',
                          isPromote
                            ? 'text-[#58a700]'
                            : isDemote
                              ? 'text-[#ff4b4b]'
                              : 'text-[#afafaf]',
                        ].join(' ')}
                      >
                        {rank}
                      </span>
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${entry.avatarColor}22` }}
                      >
                        <GhostIcon size={20} color={entry.avatarColor} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-black text-[#4b4b4b] truncate">
                            {entry.username}
                          </span>
                          {entry.isCurrentUser && (
                            <span className="text-[10px] font-black bg-[#58cc02] text-white px-1.5 py-0.5 rounded-full uppercase">
                              You
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-black text-[#4b4b4b]">
                        {entry.weeklyXp} XP
                      </span>
                      {isPromote && (
                        <ArrowUp size={15} className="text-[#58cc02]" />
                      )}
                      {isDemote && (
                        <ArrowDown size={15} className="text-[#ff4b4b]" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {selectedLeague !== league && (
          <ChunkyButton
            variant="white"
            size="sm"
            fullWidth
            onClick={() => setSelectedLeague(league)}
          >
            Jump to My League ({league})
          </ChunkyButton>
        )}
      </main>
    </div>
  );
};
