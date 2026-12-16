import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { GemIcon, StarIcon, TrophyIcon } from '../components/icons/GameIcons';
import { useGame } from '../context/GameContext';
import { formatDistance, formatTimer } from '../utils/geo';

export const ResultsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { activeMatchResult, state } = useGame();

  const result = activeMatchResult || state.lastMatch;

  if (!result) {
    return (
      <div className="phone-shell items-center justify-center p-6 text-center gap-4">
        <Peeko expression="shrugging" size={120} />
        <h1 className="text-xl font-black text-[#4b4b4b]">No match results yet</h1>
        <ChunkyButton variant="green" size="lg" onClick={() => navigate('/')}>
          Back Home
        </ChunkyButton>
      </div>
    );
  }

  const won = result.won;

  return (
    <div className="phone-shell bg-white px-5 py-6 justify-between safe-top safe-bottom">
      <div className="flex-1 flex flex-col items-center justify-center text-center space-y-5">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        >
          <Peeko
            expression={won ? 'cheering' : 'sheepish'}
            size={140}
          />
        </motion.div>

        <div className="space-y-1">
          <span
            className={[
              'inline-block text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full',
              won
                ? 'bg-[#e9fad8] text-[#58a700]'
                : 'bg-[#fff3d6] text-[#d97a00]',
            ].join(' ')}
          >
            {result.locationName}, Pune
          </span>

          <h1 className="text-[30px] font-black text-[#4b4b4b] tracking-tight">
            {won ? 'Match won!' : 'Tough match'}
          </h1>

          {!won && (
            <p className="text-base font-extrabold text-[#afafaf]">
              Next time!
            </p>
          )}
        </div>

        {/* Rewards Banner */}
        <motion.div
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.12 }}
          className="w-full grid grid-cols-2 gap-3"
        >
          <div className="bg-[#ddf4ff] border-2 border-[#9ee0ff] rounded-[20px] p-3.5 flex items-center justify-center gap-2.5">
            <GemIcon size={26} />
            <div className="text-left">
              <div className="text-[11px] font-black text-[#1899d6] uppercase">
                Gems Earned
              </div>
              <div className="text-xl font-black text-[#4b4b4b]">
                +{result.gemsEarned}
              </div>
            </div>
          </div>

          <div className="bg-[#fff9db] border-2 border-[#ffe57f] rounded-[20px] p-3.5 flex items-center justify-center gap-2.5">
            <StarIcon size={26} />
            <div className="text-left">
              <div className="text-[11px] font-black text-[#b37400] uppercase">
                XP Earned
              </div>
              <div className="text-xl font-black text-[#4b4b4b]">
                +{result.xpEarned}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Match Stats Breakdown */}
        <div className="w-full bg-[#f8fafc] border-2 border-[#e5e5e5] rounded-[22px] p-4 grid grid-cols-2 gap-3 text-left">
          <div>
            <div className="text-[11px] font-black text-[#afafaf] uppercase">
              Hiders Tagged
            </div>
            <div className="text-base font-black text-[#4b4b4b] mt-0.5">
              {result.hidersTagged}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-black text-[#afafaf] uppercase">
              Distance Walked
            </div>
            <div className="text-base font-black text-[#4b4b4b] mt-0.5">
              {formatDistance(result.distanceWalked)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-black text-[#afafaf] uppercase">
              Match Duration
            </div>
            <div className="text-base font-black text-[#4b4b4b] mt-0.5">
              {formatTimer(result.durationSeconds)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-black text-[#afafaf] uppercase">
              Final Placement
            </div>
            <div className="text-base font-black text-[#58a700] mt-0.5 flex items-center gap-1">
              <TrophyIcon size={16} />
              #{result.placement} / {result.totalPlayers}
            </div>
          </div>
        </div>
      </div>

      {/* CTAs */}
      <div className="space-y-2.5 pt-4">
        <ChunkyButton
          variant="green"
          size="lg"
          fullWidth
          onClick={() => navigate('/match', { replace: true })}
        >
          Play Again
        </ChunkyButton>
        <ChunkyButton
          variant="white"
          size="md"
          fullWidth
          onClick={() => navigate('/', { replace: true })}
        >
          Back Home
        </ChunkyButton>
      </div>
    </div>
  );
};
