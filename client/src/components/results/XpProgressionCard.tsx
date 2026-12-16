import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { StarIcon } from '../icons/GameIcons';
import { computeLevelFromXp } from '../../context/GameContext';
import { useCountUp } from './useCountUp';

interface XpProgressionCardProps {
  previousXp: number;
  xpEarned: number;
  newXp: number;
  startDelayMs?: number;
  onLevelUpReached?: (finalLevel: number) => void;
}

/**
 * Returns the cumulative XP threshold required to reach `targetLevel`.
 */
function getTotalXpForLevel(targetLevel: number): number {
  let total = 0;
  for (let lvl = 1; lvl < targetLevel; lvl++) {
    total += 120 + (lvl - 1) * 40;
  }
  return total;
}

export const XpProgressionCard: React.FC<XpProgressionCardProps> = ({
  previousXp,
  xpEarned,
  newXp,
  startDelayMs = 450,
  onLevelUpReached,
}) => {
  const reducedMotion = useReducedMotion();
  const prevInfo = computeLevelFromXp(previousXp);
  const finalInfo = computeLevelFromXp(newXp);
  const leveledUp = finalInfo.level > prevInfo.level;

  const countedMatchXp = useCountUp(xpEarned, {
    start: 0,
    durationMs: 900,
    delayMs: startDelayMs,
  });

  const [displayXp, setDisplayXp] = useState<number>(
    reducedMotion ? newXp : previousXp
  );
  const [barPercent, setBarPercent] = useState<number>(() => {
    const info = reducedMotion ? finalInfo : prevInfo;
    return Math.min(100, Math.round((info.xpIntoLevel / info.xpForNextLevel) * 100));
  });
  const [displayLevel, setDisplayLevel] = useState<number>(
    reducedMotion ? finalInfo.level : prevInfo.level
  );
  const [isPausedAtThreshold, setIsPausedAtThreshold] = useState(false);

  const triggeredOverlayRef = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayXp(newXp);
      setDisplayLevel(finalInfo.level);
      setBarPercent(
        Math.min(100, Math.round((finalInfo.xpIntoLevel / finalInfo.xpForNextLevel) * 100))
      );
      if (leveledUp && !triggeredOverlayRef.current) {
        triggeredOverlayRef.current = true;
        onLevelUpReached?.(finalInfo.level);
      }
      return;
    }

    let cancelled = false;
    const timeouts: number[] = [];

    const runSequence = async () => {
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, startDelayMs);
        timeouts.push(id);
      });
      if (cancelled) return;

      let currentXp = previousXp;
      let currentLvl = prevInfo.level;

      // Step through each level threshold crossed
      while (currentLvl < finalInfo.level && !cancelled) {
        const nextThresholdXp = getTotalXpForLevel(currentLvl + 1);
        await animateXpRange(currentXp, nextThresholdXp, currentLvl, 550);
        if (cancelled) return;

        // Pause briefly at 100% on level threshold
        setIsPausedAtThreshold(true);
        setBarPercent(100);
        await new Promise<void>((resolve) => {
          const id = window.setTimeout(resolve, 420);
          timeouts.push(id);
        });
        if (cancelled) return;

        currentLvl += 1;
        currentXp = nextThresholdXp;
        setIsPausedAtThreshold(false);
        setDisplayLevel(currentLvl);
        setBarPercent(0);

        // Brief pause after bar resets before filling remaining XP
        await new Promise<void>((resolve) => {
          const id = window.setTimeout(resolve, 140);
          timeouts.push(id);
        });
      }

      if (cancelled) return;

      // Fill remaining XP in final level
      await animateXpRange(currentXp, newXp, finalInfo.level, 650);
      if (cancelled) return;

      if (leveledUp && !triggeredOverlayRef.current) {
        triggeredOverlayRef.current = true;
        onLevelUpReached?.(finalInfo.level);
      }
    };

    const animateXpRange = (
      fromXp: number,
      toXp: number,
      levelForBar: number,
      durationMs: number
    ) =>
      new Promise<void>((resolve) => {
        if (toXp <= fromXp) {
          resolve();
          return;
        }
        const lvlStart = getTotalXpForLevel(levelForBar);
        const lvlNeeded = 120 + (levelForBar - 1) * 40;
        let startTs = 0;

        const frame = (now: number) => {
          if (cancelled) {
            resolve();
            return;
          }
          if (!startTs) startTs = now;
          const progress = Math.min(1, (now - startTs) / durationMs);
          const eased = 1 - Math.pow(1 - progress, 2);
          const current = Math.round(fromXp + (toXp - fromXp) * eased);
          const into = Math.max(0, current - lvlStart);
          const pct = Math.min(100, Math.round((into / lvlNeeded) * 100));

          setDisplayXp(current);
          setBarPercent(pct);

          if (progress < 1) {
            requestAnimationFrame(frame);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(frame);
      });

    runSequence();

    return () => {
      cancelled = true;
      timeouts.forEach((id) => window.clearTimeout(id));
    };
  }, [
    previousXp,
    newXp,
    prevInfo.level,
    finalInfo.level,
    finalInfo.xpIntoLevel,
    finalInfo.xpForNextLevel,
    leveledUp,
    startDelayMs,
    reducedMotion,
    onLevelUpReached,
  ]);

  const activeLevelInfo = computeLevelFromXp(displayXp);
  const nextLevelTotalXp = getTotalXpForLevel(displayLevel + 1);

  return (
    <motion.section
      initial={reducedMotion ? false : { y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.25, duration: 0.35 }}
      className="w-full bg-[#fff9db] border-2 border-[#ffe57f] rounded-[22px] p-4 space-y-3 text-left"
    >
      {/* Top Row: Large Animated +XP & Level Pill */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-11 h-11 rounded-2xl bg-[#ffc800] flex items-center justify-center shrink-0 shadow-[0_3px_0_#e5a800]">
            <StarIcon size={24} color="#ffffff" />
          </div>
          <div>
            <div className="text-[11px] font-black text-[#b37400] uppercase tracking-wider">
              Match XP Reward
            </div>
            <div className="text-[26px] leading-tight font-black text-[#4b4b4b]">
              +{countedMatchXp} XP
            </div>
          </div>
        </div>

        <div className="bg-white border-2 border-[#ffe57f] rounded-2xl px-3 py-1.5 text-center shrink-0">
          <div className="text-[10px] font-black text-[#b37400] uppercase">
            Level
          </div>
          <div className="text-lg font-black text-[#4b4b4b] leading-none">
            {displayLevel}
          </div>
        </div>
      </div>

      {/* Animated Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-extrabold text-[#7a5a00]">
          <span>
            {activeLevelInfo.xpIntoLevel.toLocaleString()} /{' '}
            {activeLevelInfo.xpForNextLevel.toLocaleString()} XP
          </span>
          <span>Next level at: {nextLevelTotalXp.toLocaleString()} XP</span>
        </div>

        <div className="w-full h-4 bg-white border-2 border-[#ffe074] rounded-full overflow-hidden p-0.5">
          <div
            className={[
              'h-full rounded-full transition-colors duration-200',
              isPausedAtThreshold
                ? 'bg-[#58cc02]'
                : 'bg-gradient-to-r from-[#ffc800] to-[#ff9600]',
            ].join(' ')}
            style={{ width: `${barPercent}%` }}
          />
        </div>
      </div>

      {/* XP Breakdown Grid */}
      <div className="grid grid-cols-3 gap-2 pt-0.5">
        <div className="bg-white/80 rounded-xl px-2.5 py-2 border border-[#ffe57f]">
          <div className="text-[10px] font-black text-[#afafaf] uppercase">
            Previous XP
          </div>
          <div className="text-sm font-black text-[#4b4b4b]">
            {previousXp.toLocaleString()}
          </div>
        </div>
        <div className="bg-white/80 rounded-xl px-2.5 py-2 border border-[#ffe57f]">
          <div className="text-[10px] font-black text-[#afafaf] uppercase">
            Match XP
          </div>
          <div className="text-sm font-black text-[#58a700]">
            +{xpEarned.toLocaleString()}
          </div>
        </div>
        <div className="bg-white/80 rounded-xl px-2.5 py-2 border border-[#ffe57f]">
          <div className="text-[10px] font-black text-[#afafaf] uppercase">
            New XP
          </div>
          <div className="text-sm font-black text-[#4b4b4b]">
            {displayXp.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Motivational status line */}
      <div className="text-xs font-extrabold text-center pt-0.5 text-[#8a6500]">
        {leveledUp
          ? `Awesome! You climbed to Level ${finalInfo.level}!`
          : "You're getting closer to the next level!"}
      </div>
    </motion.section>
  );
};
