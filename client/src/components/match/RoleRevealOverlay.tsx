import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Peeko } from '../Peeko';
import { MaskIcon, RadarIcon, StarIcon } from '../icons/GameIcons';
import { ActiveRole } from '../../types/game';
import { soundManager } from '../../utils/sound';

interface RoleRevealOverlayProps {
  open: boolean;
  role: ActiveRole;
  onComplete: () => void;
}

export const RoleRevealOverlay: React.FC<RoleRevealOverlayProps> = ({
  open,
  role,
  onComplete,
}) => {
  const reducedMotion = useReducedMotion();
  const [stage, setStage] = useState<'shuffle' | 'pause' | 'reveal'>('shuffle');
  const [shuffleRole, setShuffleRole] = useState<ActiveRole>('hider');

  useEffect(() => {
    if (!open) return;

    if (reducedMotion) {
      setStage('reveal');
      soundManager.play(role === 'seeker' ? 'warning' : 'start');
      const done = window.setTimeout(onComplete, 1800);
      return () => window.clearTimeout(done);
    }

    setStage('shuffle');
    const shuffleInterval = window.setInterval(() => {
      setShuffleRole((prev) => (prev === 'hider' ? 'seeker' : 'hider'));
      soundManager.play('click');
    }, 150);

    const pauseTimer = window.setTimeout(() => {
      window.clearInterval(shuffleInterval);
      setStage('pause');
    }, 1450);

    const revealTimer = window.setTimeout(() => {
      setStage('reveal');
      soundManager.play(role === 'seeker' ? 'tag' : 'cloak');
    }, 1900);

    const finishTimer = window.setTimeout(() => {
      onComplete();
    }, 4100);

    return () => {
      window.clearInterval(shuffleInterval);
      window.clearTimeout(pauseTimer);
      window.clearTimeout(revealTimer);
      window.clearTimeout(finishTimer);
    };
  }, [open, role, reducedMotion, onComplete]);

  const isSeeker = role === 'seeker';
  const accentColor = isSeeker ? '#ff4b4b' : '#58cc02';
  const accentGlow = isSeeker
    ? 'rgba(255, 75, 75, 0.35)'
    : 'rgba(88, 204, 2, 0.35)';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[900] flex items-center justify-center overflow-hidden select-none"
          style={{
            background:
              stage === 'reveal'
                ? isSeeker
                  ? 'radial-gradient(circle at 50% 40%, #ffe8e8 0%, #fff8f8 48%, #ffffff 100%)'
                  : 'radial-gradient(circle at 50% 40%, #e9fad8 0%, #f6fef0 48%, #ffffff 100%)'
                : 'radial-gradient(circle at 50% 45%, #ddf4ff 0%, #f7fbff 52%, #ffffff 100%)',
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Role Reveal"
        >
          {/* Sweeping spotlight beam */}
          {!reducedMotion && (
            <motion.div
              animate={
                stage === 'reveal'
                  ? { opacity: [0.6, 0.2, 0.35], scale: [0.85, 1.3, 1.1] }
                  : { rotate: [-18, 18, -18], opacity: [0.16, 0.28, 0.16] }
              }
              transition={{
                duration: stage === 'reveal' ? 0.6 : 1.6,
                repeat: stage === 'reveal' ? 0 : Infinity,
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute -top-24 w-[420px] h-[620px] rounded-full blur-3xl"
              style={{
                background:
                  stage === 'reveal'
                    ? accentGlow
                    : 'rgba(255, 200, 0, 0.22)',
              }}
              aria-hidden="true"
            />
          )}

          {/* Skip button */}
          <button
            type="button"
            onClick={onComplete}
            className="absolute top-5 right-5 z-20 text-xs font-black uppercase tracking-wider text-[#777777] hover:text-[#4b4b4b] bg-[#f3f5f7] border-2 border-[#e5e5e5] px-3 py-1.5 rounded-full cursor-pointer safe-top"
          >
            Skip
          </button>

          <div className="relative z-10 w-full max-w-[390px] px-6 text-center flex flex-col items-center space-y-5">
            {stage === 'shuffle' && (
              <motion.div
                key="shuffle"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex flex-col items-center space-y-5"
              >
                <span className="inline-flex items-center gap-1.5 bg-[#fff9db] border-2 border-[#ffe57f] text-[#b37400] text-xs font-black uppercase tracking-[0.2em] px-4 py-1.5 rounded-full">
                  <StarIcon size={14} color="#ffc800" />
                  Random Role
                </span>

                <h2 className="text-[28px] font-black text-[#4b4b4b] tracking-tight">
                  SHUFFLING…
                </h2>

                <motion.div
                  animate={reducedMotion ? undefined : { x: [-4, 4, -3, 3, 0] }}
                  transition={{ duration: 0.3, repeat: Infinity }}
                  className={[
                    'w-56 h-56 rounded-[36px] border-4 flex flex-col items-center justify-center gap-3 shadow-xl transition-colors duration-100',
                    shuffleRole === 'seeker'
                      ? 'bg-[#ffe8e8] border-[#ff4b4b]'
                      : 'bg-[#e9fad8] border-[#58cc02]',
                  ].join(' ')}
                >
                  {shuffleRole === 'seeker' ? (
                    <RadarIcon size={64} color="#ff4b4b" />
                  ) : (
                    <MaskIcon size={64} color="#58cc02" />
                  )}
                  <span
                    className="text-3xl font-black tracking-widest"
                    style={{
                      color: shuffleRole === 'seeker' ? '#d92b2b' : '#58a700',
                    }}
                  >
                    {shuffleRole === 'seeker' ? 'SEEKER' : 'HIDER'}
                  </span>
                </motion.div>

                <p className="text-xs font-bold text-[#afafaf] uppercase tracking-widest">
                  Who will you be?
                </p>
              </motion.div>
            )}

            {stage === 'pause' && (
              <motion.div
                key="pause"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1.08 }}
                transition={{ duration: 0.25 }}
                className="py-12 space-y-3"
              >
                <div className="text-[#1899d6] text-sm font-black uppercase tracking-[0.35em]">
                  Role Locked
                </div>
                <h2 className="text-[38px] font-black text-[#4b4b4b] tracking-wide">
                  YOU ARE…
                </h2>
              </motion.div>
            )}

            {stage === 'reveal' && (
              <motion.div
                key="reveal"
                initial={reducedMotion ? false : { scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                className="flex flex-col items-center space-y-4 w-full"
              >
                {/* Flash ring */}
                {!reducedMotion && (
                  <motion.div
                    initial={{ scale: 0.4, opacity: 0.9 }}
                    animate={{ scale: 2.2, opacity: 0 }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                    className="pointer-events-none absolute w-40 h-40 rounded-full border-4"
                    style={{ borderColor: accentColor }}
                    aria-hidden="true"
                  />
                )}

                <span
                  className="inline-flex items-center gap-1.5 text-white text-xs font-black uppercase tracking-[0.22em] px-4 py-1.5 rounded-full"
                  style={{ backgroundColor: accentColor }}
                >
                  {isSeeker ? (
                    <RadarIcon size={15} color="#ffffff" />
                  ) : (
                    <MaskIcon size={15} color="#ffffff" />
                  )}
                  YOUR ROLE
                </span>

                <motion.div
                  initial={reducedMotion ? false : { y: 18, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.08, type: 'spring', stiffness: 240 }}
                >
                  <Peeko
                    expression={isSeeker ? 'peeking' : 'cloaked'}
                    size={140}
                  />
                </motion.div>

                <div className="space-y-2">
                  <motion.h1
                    initial={reducedMotion ? false : { letterSpacing: '0.35em', opacity: 0 }}
                    animate={{ letterSpacing: '0.08em', opacity: 1 }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                    className="text-[48px] font-black leading-none drop-shadow-lg"
                    style={{ color: accentColor }}
                  >
                    {isSeeker ? 'SEEKER' : 'HIDER'}
                  </motion.h1>

                  <p className="text-sm font-extrabold text-[#4b4b4b] max-w-[270px] mx-auto leading-relaxed">
                    {isSeeker
                      ? 'Scan the zone and tag every hider before time runs out!'
                      : 'Stay hidden, use your cloak wisely, and survive the shrinking zone!'}
                  </p>
                </div>

                {/* Launch bar */}
                <div className="w-48 space-y-1.5 pt-3">
                  <div className="text-[10px] font-black text-[#afafaf] uppercase tracking-widest">
                    Entering Match…
                  </div>
                  <div className="w-full h-2.5 bg-[#e5e5e5] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: '0%' }}
                      animate={{ width: '100%' }}
                      transition={{ duration: reducedMotion ? 1.4 : 2, ease: 'linear' }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: accentColor }}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
