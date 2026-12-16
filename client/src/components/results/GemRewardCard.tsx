import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { GemIcon } from '../icons/GameIcons';
import { useCountUp } from './useCountUp';

interface GemRewardCardProps {
  gemsEarned: number;
  previousGems: number;
  newGems: number;
  dailyBonusGems?: number;
  achievementBonusGems?: number;
  startDelayMs?: number;
}

export const GemRewardCard: React.FC<GemRewardCardProps> = ({
  gemsEarned,
  previousGems,
  newGems,
  dailyBonusGems = 0,
  achievementBonusGems = 0,
  startDelayMs = 600,
}) => {
  const reducedMotion = useReducedMotion();
  const countedReward = useCountUp(gemsEarned, {
    start: 0,
    durationMs: 750,
    delayMs: startDelayMs,
  });
  const countedBalance = useCountUp(newGems, {
    start: previousGems,
    durationMs: 850,
    delayMs: startDelayMs,
  });

  return (
    <motion.section
      initial={reducedMotion ? false : { y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.35, duration: 0.35 }}
      className="relative w-full bg-[#ddf4ff] border-2 border-[#9ee0ff] rounded-[22px] p-4 overflow-hidden text-left"
    >
      {/* Soft glow */}
      <div
        className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-[#1cb0f6]/20 blur-xl"
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <motion.div
            animate={
              reducedMotion
                ? undefined
                : { y: [0, -5, 0], scale: [1, 1.06, 1] }
            }
            transition={{
              delay: startDelayMs / 1000,
              duration: 1.4,
              repeat: 2,
              ease: 'easeInOut',
            }}
            className="w-11 h-11 rounded-2xl bg-white border-2 border-[#9ee0ff] flex items-center justify-center shrink-0 shadow-[0_3px_0_#9ee0ff]"
          >
            <GemIcon size={26} />
          </motion.div>

          <div>
            <div className="text-[11px] font-black text-[#1899d6] uppercase tracking-wider">
              Gem Reward
            </div>
            <div className="text-2xl font-black text-[#4b4b4b] leading-tight">
              +{countedReward} GEMS
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[10px] font-black text-[#1899d6] uppercase">
            Balance
          </div>
          <div className="text-sm font-black text-[#4b4b4b]">
            {previousGems.toLocaleString()} → {countedBalance.toLocaleString()} gems
          </div>
        </div>
      </div>

      {(dailyBonusGems > 0 || achievementBonusGems > 0) && (
        <div className="relative z-10 flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-[#bfeaff]">
          {dailyBonusGems > 0 && (
            <span className="inline-flex items-center gap-1 bg-white/90 text-[#1899d6] text-[11px] font-black px-2.5 py-0.5 rounded-full">
              +{dailyBonusGems} Daily Challenge
            </span>
          )}
          {achievementBonusGems > 0 && (
            <span className="inline-flex items-center gap-1 bg-white/90 text-[#b37400] text-[11px] font-black px-2.5 py-0.5 rounded-full">
              +{achievementBonusGems} Achievement Bonus
            </span>
          )}
        </div>
      )}
    </motion.section>
  );
};
