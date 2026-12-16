import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { FlameIcon, StarIcon, TrophyIcon } from '../icons/GameIcons';
import { ACHIEVEMENTS, LEAGUE_THRESHOLDS } from '../../data/gameConfig';
import { LeagueTier } from '../../types/game';

interface PostMatchProgressionCardProps {
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  league: LeagueTier;
  weeklyXp: number;
  streak: number;
  unlockedAchievementCount: number;
}

export const PostMatchProgressionCard: React.FC<
  PostMatchProgressionCardProps
> = ({
  level,
  totalXp,
  xpIntoLevel,
  xpForNextLevel,
  league,
  weeklyXp,
  streak,
  unlockedAchievementCount,
}) => {
  const reducedMotion = useReducedMotion();
  const xpRemaining = Math.max(0, xpForNextLevel - xpIntoLevel);
  const totalAchievements = ACHIEVEMENTS.length;
  const achPercent = Math.round(
    (unlockedAchievementCount / totalAchievements) * 100
  );
  const leagueColor = LEAGUE_THRESHOLDS[league].color;

  return (
    <motion.section
      initial={reducedMotion ? false : { y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.55, duration: 0.35 }}
      className="w-full bg-white border-2 border-[#e5e5e5] rounded-[22px] p-4 text-left space-y-3"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
          YOUR PROGRESSION
        </h2>
        <span
          className="text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full text-white"
          style={{ backgroundColor: leagueColor }}
        >
          {league} League
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-2xl p-2.5">
          <div className="text-[10px] font-black text-[#afafaf] uppercase">
            Level &amp; Total XP
          </div>
          <div className="text-sm font-black text-[#4b4b4b] mt-0.5 flex items-center gap-1.5">
            <StarIcon size={15} color="#ffc800" />
            Lvl {level} · {totalXp.toLocaleString()} XP
          </div>
          <div className="text-[11px] font-bold text-[#777777] mt-0.5">
            {xpRemaining.toLocaleString()} XP to Level {level + 1}
          </div>
        </div>

        <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-2xl p-2.5">
          <div className="text-[10px] font-black text-[#afafaf] uppercase">
            Weekly &amp; Streak
          </div>
          <div className="text-sm font-black text-[#4b4b4b] mt-0.5 flex items-center gap-1.5">
            <FlameIcon size={15} color="#ff9600" />
            {streak} Day Streak
          </div>
          <div className="text-[11px] font-bold text-[#777777] mt-0.5">
            {weeklyXp.toLocaleString()} Weekly XP
          </div>
        </div>
      </div>

      {/* Achievement Progress Bar */}
      <div className="bg-[#f8fafc] border border-[#e5e5e5] rounded-2xl p-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-black text-[#4b4b4b]">
          <span className="flex items-center gap-1.5">
            <TrophyIcon size={15} color="#ffc800" />
            Achievements
          </span>
          <span className="text-[#58a700]">
            {unlockedAchievementCount} / {totalAchievements}
          </span>
        </div>
        <div className="w-full h-2.5 bg-[#e5e5e5] rounded-full overflow-hidden">
          <motion.div
            initial={reducedMotion ? false : { width: 0 }}
            animate={{ width: `${achPercent}%` }}
            transition={{ delay: 0.65, duration: 0.6, ease: 'easeOut' }}
            className="h-full bg-[#58cc02] rounded-full"
          />
        </div>
      </div>
    </motion.section>
  );
};
