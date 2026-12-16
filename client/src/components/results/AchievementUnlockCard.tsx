import React, { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  FlameIcon,
  GemIcon,
  GhostIcon,
  MapPinIcon,
  MaskIcon,
  ShieldIcon,
  StarIcon,
  TrophyIcon,
} from '../icons/GameIcons';
import { ACHIEVEMENTS } from '../../data/gameConfig';
import { AchievementDef } from '../../types/game';
import { soundManager } from '../../utils/sound';

interface AchievementUnlockCardProps {
  unlockedIds: string[];
}

function renderAchievementIcon(icon: AchievementDef['icon']) {
  switch (icon) {
    case 'ghost':
      return <GhostIcon size={22} color="#58cc02" />;
    case 'star':
      return <StarIcon size={22} color="#ffc800" />;
    case 'trophy':
      return <TrophyIcon size={22} color="#ff9600" />;
    case 'mask':
      return <MaskIcon size={22} color="#ce82ff" />;
    case 'mapPin':
      return <MapPinIcon size={22} color="#ff4b4b" />;
    case 'flame':
      return <FlameIcon size={22} color="#ff9600" />;
    case 'shield':
      return <ShieldIcon size={22} color="#1cb0f6" />;
  }
}

export const AchievementUnlockCard: React.FC<AchievementUnlockCardProps> = ({
  unlockedIds,
}) => {
  const reducedMotion = useReducedMotion();
  const unlockedDefs = ACHIEVEMENTS.filter((a) => unlockedIds.includes(a.id));

  useEffect(() => {
    if (unlockedDefs.length > 0) {
      const t = window.setTimeout(() => {
        soundManager.play('achievement');
      }, 650);
      return () => window.clearTimeout(t);
    }
  }, [unlockedDefs.length]);

  if (unlockedDefs.length === 0) return null;

  return (
    <motion.section
      initial={reducedMotion ? false : { y: 16, opacity: 0, scale: 0.97 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ delay: 0.5, duration: 0.35 }}
      className="relative w-full bg-[#fff9db] border-2 border-[#ffc800] rounded-[22px] p-4 text-left space-y-2.5 shadow-[0_4px_18px_rgba(255,200,0,0.22)]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-black text-[#b37400] uppercase tracking-widest">
          ACHIEVEMENT UNLOCKED
        </span>
        <span className="text-[11px] font-black text-[#b37400] bg-white px-2.5 py-0.5 rounded-full border border-[#ffe57f]">
          {unlockedDefs.length} New
        </span>
      </div>

      <div
        className={
          unlockedDefs.length > 1
            ? 'max-h-48 overflow-y-auto space-y-2 pr-1 no-scrollbar'
            : 'space-y-2'
        }
      >
        {unlockedDefs.map((ach) => (
          <div
            key={ach.id}
            className="bg-white border border-[#ffe57f] rounded-2xl p-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#fff9db] border border-[#ffe57f] flex items-center justify-center shrink-0">
                {renderAchievementIcon(ach.icon)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#4b4b4b] truncate">
                  {ach.title}
                </div>
                <p className="text-xs font-bold text-[#777777] leading-snug">
                  {ach.description}
                </p>
                <div className="text-[10px] font-black text-[#58a700] mt-0.5">
                  Completed ({ach.target.toLocaleString()} /{' '}
                  {ach.target.toLocaleString()})
                </div>
              </div>
            </div>

            {ach.rewardGems > 0 && (
              <div className="inline-flex items-center gap-1 bg-[#ddf4ff] border border-[#9ee0ff] px-2.5 py-1 rounded-full shrink-0">
                <GemIcon size={14} />
                <span className="text-xs font-black text-[#1899d6]">
                  +{ach.rewardGems}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
    </motion.section>
  );
};
