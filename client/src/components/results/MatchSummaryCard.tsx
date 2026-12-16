import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BoltIcon,
  GhostIcon,
  MapPinIcon,
  MaskIcon,
  RadarIcon,
  ShieldIcon,
  StarIcon,
  TrophyIcon,
} from '../icons/GameIcons';
import { MatchResultSummary } from '../../types/game';
import { formatDistance, formatTimer } from '../../utils/geo';
import { useCountUp } from './useCountUp';

interface MatchSummaryCardProps {
  result: MatchResultSummary;
}

interface PerformanceRating {
  title: string;
  description: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  icon: React.ReactNode;
}

function evaluatePerformanceRating(result: MatchResultSummary): PerformanceRating {
  if (result.role === 'hider') {
    if (result.perfectHide) {
      return {
        title: 'Legendary Escape',
        description:
          'You won without losing zone health—flawless stealth and positioning!',
        accentBg: 'bg-[#e9fad8]',
        accentBorder: 'border-[#b9f089]',
        accentText: 'text-[#58a700]',
        icon: <GhostIcon size={22} color="#58cc02" />,
      };
    }
    if (result.won && (result.cloaksUsed ?? 0) >= 1) {
      return {
        title: 'Stealth Master',
        description:
          'Your well-timed cloak activations kept you hidden from the seeker!',
        accentBg: 'bg-[#f4e8ff]',
        accentBorder: 'border-[#e0beff]',
        accentText: 'text-[#8e3bc9]',
        icon: <MaskIcon size={22} color="#ce82ff" />,
      };
    }
    if (result.survivedZone) {
      return {
        title: 'Zone Survivor',
        description:
          'Your smart positioning helped you survive into the final circle!',
        accentBg: 'bg-[#ddf4ff]',
        accentBorder: 'border-[#9ee0ff]',
        accentText: 'text-[#1899d6]',
        icon: <ShieldIcon size={22} color="#1cb0f6" />,
      };
    }
    if (result.distanceWalked >= 250) {
      return {
        title: 'Quick Thinker',
        description:
          'You stayed on the move across the arena to keep the seeker guessing!',
        accentBg: 'bg-[#fff3d6]',
        accentBorder: 'border-[#ffd88a]',
        accentText: 'text-[#d97a00]',
        icon: <BoltIcon size={22} color="#ff9600" />,
      };
    }
    return {
      title: 'Street Explorer',
      description:
        'Every round sharpens your timing and map awareness for the next escape!',
      accentBg: 'bg-[#f8fafc]',
      accentBorder: 'border-[#e5e5e5]',
      accentText: 'text-[#4b4b4b]',
      icon: <MapPinIcon size={22} color="#ff4b4b" />,
    };
  }

  // Seeker ratings
  if (result.won && result.hidersTagged >= 2) {
    return {
      title: 'Perfect Hunter',
      description: `You tracked down ${result.hidersTagged} hiders and cleared the arena!`,
      accentBg: 'bg-[#e9fad8]',
      accentBorder: 'border-[#b9f089]',
      accentText: 'text-[#58a700]',
      icon: <TrophyIcon size={22} color="#58cc02" />,
    };
  }
  if (result.scansUsed >= 2 && result.hidersTagged >= 1) {
    return {
      title: 'Sharp Seeker',
      description:
        'Your accurate scans helped you pinpoint and track multiple hiders!',
      accentBg: 'bg-[#ddf4ff]',
      accentBorder: 'border-[#9ee0ff]',
      accentText: 'text-[#1899d6]',
      icon: <RadarIcon size={22} color="#1cb0f6" />,
    };
  }
  if (result.distanceWalked >= 300) {
    return {
      title: 'Relentless Tracker',
      description:
        'You covered serious ground sweeping the arena from edge to edge!',
      accentBg: 'bg-[#fff3d6]',
      accentBorder: 'border-[#ffd88a]',
      accentText: 'text-[#d97a00]',
      icon: <BoltIcon size={22} color="#ff9600" />,
    };
  }
  return {
    title: 'Keen Scout',
    description:
      'Use radar pings early to narrow down hiding spots faster next round!',
    accentBg: 'bg-[#f8fafc]',
    accentBorder: 'border-[#e5e5e5]',
    accentText: 'text-[#4b4b4b]',
    icon: <StarIcon size={22} color="#ffc800" />,
  };
}

export const MatchSummaryCard: React.FC<MatchSummaryCardProps> = ({
  result,
}) => {
  const reducedMotion = useReducedMotion();
  const rating = evaluatePerformanceRating(result);

  const countedDuration = useCountUp(result.durationSeconds, {
    durationMs: 700,
    delayMs: 350,
  });
  const countedDistance = useCountUp(result.distanceWalked, {
    durationMs: 750,
    delayMs: 400,
  });
  const countedTagged = useCountUp(result.hidersTagged, {
    durationMs: 650,
    delayMs: 450,
  });
  const countedScans = useCountUp(result.scansUsed, {
    durationMs: 650,
    delayMs: 450,
  });
  const countedCloaks = useCountUp(result.cloaksUsed ?? 0, {
    durationMs: 650,
    delayMs: 450,
  });

  return (
    <motion.section
      initial={reducedMotion ? false : { y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.42, duration: 0.35 }}
      className="w-full space-y-3 text-left"
    >
      {/* Personal Performance Rating */}
      <div
        className={`${rating.accentBg} border-2 ${rating.accentBorder} rounded-[22px] p-4 flex items-start gap-3`}
      >
        <div className="w-10 h-10 rounded-2xl bg-white border border-[#e5e5e5] flex items-center justify-center shrink-0 mt-0.5">
          {rating.icon}
        </div>
        <div className="min-w-0">
          <div className={`text-[11px] font-black uppercase tracking-wider ${rating.accentText}`}>
            Performance Rating
          </div>
          <div className="text-base font-black text-[#4b4b4b]">
            {rating.title}
          </div>
          <p className="text-xs font-bold text-[#666666] leading-snug mt-0.5">
            {rating.description}
          </p>
        </div>
      </div>

      {/* Match Summary Stats */}
      <div className="w-full bg-[#f8fafc] border-2 border-[#e5e5e5] rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
            MATCH SUMMARY
          </h2>
          <span className="text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full bg-white border border-[#e5e5e5] text-[#4b4b4b]">
            Role: {result.role === 'hider' ? 'Hider' : 'Seeker'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Match Duration */}
          <div className="bg-white border border-[#e5e5e5] rounded-2xl p-3 flex items-center gap-2.5">
            <BoltIcon size={20} color="#ff9600" />
            <div>
              <div className="text-[10px] font-black text-[#afafaf] uppercase">
                Duration
              </div>
              <div className="text-sm font-black text-[#4b4b4b]">
                {formatTimer(countedDuration)}
              </div>
            </div>
          </div>

          {/* Distance Walked */}
          <div className="bg-white border border-[#e5e5e5] rounded-2xl p-3 flex items-center gap-2.5">
            <MapPinIcon size={20} color="#ff4b4b" />
            <div>
              <div className="text-[10px] font-black text-[#afafaf] uppercase">
                Distance
              </div>
              <div className="text-sm font-black text-[#4b4b4b]">
                {formatDistance(countedDistance)}
              </div>
            </div>
          </div>

          {/* Role-specific stat 1 */}
          {result.role === 'seeker' ? (
            <div className="bg-white border border-[#e5e5e5] rounded-2xl p-3 flex items-center gap-2.5">
              <GhostIcon size={20} color="#58cc02" />
              <div>
                <div className="text-[10px] font-black text-[#afafaf] uppercase">
                  Hiders Tagged
                </div>
                <div className="text-sm font-black text-[#4b4b4b]">
                  {countedTagged}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#e5e5e5] rounded-2xl p-3 flex items-center gap-2.5">
              <MaskIcon size={20} color="#ce82ff" />
              <div>
                <div className="text-[10px] font-black text-[#afafaf] uppercase">
                  Cloak Uses
                </div>
                <div className="text-sm font-black text-[#4b4b4b]">
                  {countedCloaks}
                </div>
              </div>
            </div>
          )}

          {/* Role-specific stat 2 */}
          {result.role === 'seeker' ? (
            <div className="bg-white border border-[#e5e5e5] rounded-2xl p-3 flex items-center gap-2.5">
              <RadarIcon size={20} color="#1cb0f6" />
              <div>
                <div className="text-[10px] font-black text-[#afafaf] uppercase">
                  Total Scans
                </div>
                <div className="text-sm font-black text-[#4b4b4b]">
                  {countedScans}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#e5e5e5] rounded-2xl p-3 flex items-center gap-2.5">
              <ShieldIcon
                size={20}
                color={result.survivedZone ? '#58cc02' : '#afafaf'}
              />
              <div>
                <div className="text-[10px] font-black text-[#afafaf] uppercase">
                  Zone Status
                </div>
                <div className="text-sm font-black text-[#4b4b4b]">
                  {result.survivedZone ? 'Survived' : result.won ? 'Safe' : 'Caught'}
                </div>
              </div>
            </div>
          )}

          {/* Final Placement */}
          <div className="col-span-2 bg-white border border-[#e5e5e5] rounded-2xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrophyIcon size={18} color={result.won ? '#ffc800' : '#afafaf'} />
              <span className="text-xs font-black text-[#afafaf] uppercase">
                Final Placement
              </span>
            </div>
            <span
              className={[
                'text-sm font-black',
                result.won ? 'text-[#58a700]' : 'text-[#4b4b4b]',
              ].join(' ')}
            >
              #{result.placement} / {result.totalPlayers}
            </span>
          </div>
        </div>
      </div>
    </motion.section>
  );
};
