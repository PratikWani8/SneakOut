import React, { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { StarIcon, TrophyIcon } from '../components/icons/GameIcons';
import { ConfettiBurst } from '../components/results/ConfettiBurst';
import { XpProgressionCard } from '../components/results/XpProgressionCard';
import { LevelUpOverlay } from '../components/results/LevelUpOverlay';
import { GemRewardCard } from '../components/results/GemRewardCard';
import { MatchSummaryCard } from '../components/results/MatchSummaryCard';
import { AchievementUnlockCard } from '../components/results/AchievementUnlockCard';
import { PostMatchProgressionCard } from '../components/results/PostMatchProgressionCard';
import { computeLevelFromXp, useGame } from '../context/GameContext';
import { socketService } from '../services/socket';

export const ResultsScreen: React.FC = () => {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const {
    activeMatchResult,
    setActiveMatchResult,
    activeMatchConfig,
    setActiveMatchConfig,
    recordMatchOutcome,
    state,
    levelInfo,
    league,
  } = useGame();

  const result = activeMatchResult || state.lastMatch;
  const [levelUpOpen, setLevelUpOpen] = useState(false);

  const progression = useMemo(() => {
    if (!result) return null;
    const newXp = result.newXp ?? state.xp;
    const previousXp =
      result.previousXp ?? Math.max(0, newXp - result.xpEarned);
    const previousLevel =
      result.previousLevel ?? computeLevelFromXp(previousXp).level;
    const newLevel = result.newLevel ?? computeLevelFromXp(newXp).level;

    const newGems = result.newGems ?? state.gems;
    const totalGemsThisMatch =
      result.gemsEarned +
      (result.dailyBonusGems ?? 0) +
      (result.achievementBonusGems ?? 0);
    const previousGems =
      result.previousGems ?? Math.max(0, newGems - totalGemsThisMatch);

    return {
      previousXp,
      newXp,
      previousLevel,
      newLevel,
      previousGems,
      newGems,
      dailyBonusGems: result.dailyBonusGems ?? 0,
      achievementBonusGems: result.achievementBonusGems ?? 0,
      newlyUnlockedIds: result.newlyUnlockedAchievementIds ?? [],
    };
  }, [result, state.xp, state.gems]);

  const handleLevelUpReached = useCallback(() => {
    if (progression && progression.newLevel > progression.previousLevel) {
      setLevelUpOpen(true);
    }
  }, [progression]);

  const handleLeaveResults = useCallback(
    (openMatchConfig: boolean) => {
      // Ensure match rewards are finalized idempotently before leaving
      if (result && !result.claimed) {
        recordMatchOutcome(result);
      }

      // Leave any active Socket.IO match room and clear room state
      if (activeMatchConfig.roomId) {
        const playerId = state.auth?.id || state.guestId;
        socketService.getSocket()?.emit('room:leave', {
          roomId: activeMatchConfig.roomId,
          playerId,
        });
        socketService.disconnect();
        setActiveMatchConfig((prev) => ({
          ...prev,
          roomId: undefined,
          roomCode: undefined,
        }));
      }

      // Clear temporary in-memory match result (persisted state.lastMatch remains)
      setActiveMatchResult(null);

      // Replace history entry so browser Back cannot reopen the finished match
      navigate('/', {
        replace: true,
        state: openMatchConfig ? { openMatchConfig: true } : undefined,
      });
    },
    [
      result,
      recordMatchOutcome,
      activeMatchConfig.roomId,
      state.auth?.id,
      state.guestId,
      setActiveMatchConfig,
      setActiveMatchResult,
      navigate,
    ]
  );

  if (!result || !progression) {
    return (
      <div className="phone-shell items-center justify-center p-6 text-center gap-4">
        <Peeko expression="shrugging" size={120} />
        <h1 className="text-xl font-black text-[#4b4b4b]">
          No match results yet
        </h1>
        <ChunkyButton
          variant="white"
          size="lg"
          onClick={() => navigate('/', { replace: true })}
        >
          RETURN TO HOME
        </ChunkyButton>
      </div>
    );
  }

  const won = result.won;
  const roleMessage =
    result.role === 'hider'
      ? 'You stayed hidden and outsmarted the seeker!'
      : 'Fantastic hunting! You found your targets!';

  return (
    <div className="phone-shell bg-white safe-top safe-bottom">
      {/* Scrollable Celebration Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-5 pt-5 pb-4 space-y-4">
        {/* Hero Celebration Section */}
        <motion.header
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className={[
            'relative rounded-[26px] border-2 px-4 pt-5 pb-5 text-center overflow-hidden',
            won
              ? 'bg-gradient-to-b from-[#f4ffe8] via-[#ffffff] to-[#fffdf2] border-[#c8f29e]'
              : 'bg-gradient-to-b from-[#f2f8fc] to-[#ffffff] border-[#e5e5e5]',
          ].join(' ')}
        >
          {/* Subtle background glow */}
          <div
            className={[
              'pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-60 h-60 rounded-full blur-2xl',
              won ? 'bg-[#ffc800]/20' : 'bg-[#1cb0f6]/10',
            ].join(' ')}
            aria-hidden="true"
          />

          {/* Victory Confetti */}
          {won && <ConfettiBurst active={won} count={22} />}

          {/* Floating Sparkles for Victory */}
          {won && !reducedMotion && (
            <>
              <motion.div
                animate={{ y: [0, -6, 0], opacity: [0.65, 1, 0.65] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute top-6 left-6"
                aria-hidden="true"
              >
                <StarIcon size={18} color="#ffc800" />
              </motion.div>
              <motion.div
                animate={{ y: [0, 5, 0], opacity: [0.55, 1, 0.55] }}
                transition={{
                  duration: 2.6,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: 0.4,
                }}
                className="pointer-events-none absolute top-10 right-7"
                aria-hidden="true"
              >
                <StarIcon size={14} color="#58cc02" />
              </motion.div>
            </>
          )}

          <div className="relative z-10 flex flex-col items-center space-y-3">
            {/* Badges */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {won ? (
                <span className="inline-flex items-center gap-1 bg-[#58cc02] text-white text-[11px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-[0_2px_0_#58a700]">
                  <TrophyIcon size={13} color="#ffffff" />
                  MATCH WON
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 bg-[#fff3d6] text-[#d97a00] text-[11px] font-black uppercase tracking-widest px-3 py-1 rounded-full">
                  MATCH COMPLETE
                </span>
              )}
              <span className="inline-block bg-white border border-[#e5e5e5] text-[#777777] text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full">
                {result.locationName}, Pune
              </span>
            </div>

            {/* Peeko Hero */}
            <motion.div
              initial={reducedMotion ? false : { scale: 0.78, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                delay: 0.08,
                type: 'spring',
                stiffness: 260,
                damping: 18,
              }}
              className="relative"
            >
              <Peeko
                expression={won ? 'cheering' : 'sheepish'}
                size={won ? 140 : 132}
              />
            </motion.div>

            {/* Headline & Supporting Copy */}
            <motion.div
              initial={reducedMotion ? false : { y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.16, duration: 0.3 }}
              className="space-y-1 max-w-[320px]"
            >
              <h1 className="text-[30px] font-black text-[#4b4b4b] tracking-tight leading-tight">
                {won ? 'YOU DID IT!' : 'TOUGH MATCH!'}
              </h1>

              <p className="text-sm font-extrabold text-[#58a700]">
                {won
                  ? 'Another legendary escape!'
                  : "Don't worry! Every explorer gets another chance."}
              </p>

              {won && (
                <p className="text-xs font-bold text-[#777777] pt-0.5">
                  {roleMessage}
                </p>
              )}
            </motion.div>
          </div>
        </motion.header>

        {/* Animated XP Reward & Level Bar */}
        <XpProgressionCard
          previousXp={progression.previousXp}
          xpEarned={result.xpEarned}
          newXp={progression.newXp}
          startDelayMs={420}
          onLevelUpReached={handleLevelUpReached}
        />

        {/* Animated Gem Reward Card */}
        <GemRewardCard
          gemsEarned={result.gemsEarned}
          previousGems={progression.previousGems}
          newGems={progression.newGems}
          dailyBonusGems={progression.dailyBonusGems}
          achievementBonusGems={progression.achievementBonusGems}
          startDelayMs={560}
        />

        {/* Achievement Unlock Celebration (if any unlocked this match) */}
        <AchievementUnlockCard unlockedIds={progression.newlyUnlockedIds} />

        {/* Match Summary & Personal Performance Rating */}
        <MatchSummaryCard result={result} />

        {/* Overall Progression Summary */}
        <PostMatchProgressionCard
          level={levelInfo.level}
          totalXp={state.xp}
          xpIntoLevel={levelInfo.xpIntoLevel}
          xpForNextLevel={levelInfo.xpForNextLevel}
          league={league}
          weeklyXp={state.weeklyXp}
          streak={state.streak}
          unlockedAchievementCount={state.unlockedAchievements.length}
        />
      </div>

      {/* Bottom Action Buttons */}
      <motion.footer
        initial={reducedMotion ? false : { y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.65, duration: 0.3 }}
        className="px-5 pt-3 pb-4 bg-white border-t-2 border-[#f0f0f0] space-y-2.5"
      >
        <ChunkyButton
          variant="green"
          size="lg"
          fullWidth
          onClick={() => handleLeaveResults(true)}
        >
          PLAY AGAIN
        </ChunkyButton>
        <ChunkyButton
          variant="white"
          size="md"
          fullWidth
          onClick={() => handleLeaveResults(false)}
        >
          RETURN TO HOME
        </ChunkyButton>
      </motion.footer>

      {/* Special Level-Up Celebration Overlay */}
      <LevelUpOverlay
        open={levelUpOpen}
        previousLevel={progression.previousLevel}
        newLevel={progression.newLevel}
        onClose={() => setLevelUpOpen(false)}
      />
    </div>
  );
};