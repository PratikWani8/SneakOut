import React, { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Peeko } from '../Peeko';

interface PeekoIntroSplashProps {
  onFinish: () => void;
}

/**
 * Peeko-themed opening animation played once per terminated-state launch.
 * Matches the Android native SplashScreen background (#10202e) to prevent white flashes.
 */
export const PeekoIntroSplash: React.FC<PeekoIntroSplashProps> = ({
  onFinish,
}) => {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const durationMs = reducedMotion ? 900 : 2500;
    const timer = window.setTimeout(onFinish, durationMs);
    return () => window.clearTimeout(timer);
  }, [reducedMotion, onFinish]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="fixed inset-0 z-[1000] flex flex-col items-center justify-center px-6 text-center select-none overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #1d394d 0%, #10202e 58%, #0a141d 100%)',
      }}
      role="presentation"
      aria-label="SneakOut opening animation"
    >
      {/* Subtle Peeko green glow aura */}
      {!reducedMotion && (
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: [0.85, 1.15, 0.95], opacity: [0.22, 0.42, 0.25] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute w-64 h-64 rounded-full bg-[#58cc02]/25 blur-3xl"
          aria-hidden="true"
        />
      )}

      <div className="relative z-10 flex flex-col items-center space-y-5">
        {/* Peeko entrance + gentle bounce */}
        <motion.div
          initial={reducedMotion ? false : { scale: 0.55, opacity: 0, y: 20 }}
          animate={
            reducedMotion
              ? { opacity: 1 }
              : { scale: 1, opacity: 1, y: [0, -8, 0] }
          }
          transition={
            reducedMotion
              ? { duration: 0.2 }
              : {
                  scale: { type: 'spring', stiffness: 220, damping: 18 },
                  opacity: { duration: 0.45 },
                  y: {
                    delay: 0.45,
                    duration: 1.4,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  },
                }
          }
        >
          <Peeko expression="waving" size={142} animate={!reducedMotion} />
        </motion.div>

        {/* SneakOut Wordmark */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reducedMotion ? 0 : 0.45, duration: 0.45 }}
          className="space-y-2"
        >
          <h1 className="text-[38px] font-black tracking-tight leading-none text-white">
            Sneak<span className="text-[#58cc02]">Out</span>
          </h1>
          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reducedMotion ? 0 : 0.85, duration: 0.45 }}
            className="text-sm font-extrabold tracking-[0.2em] uppercase text-[#8ad8ff]"
          >
            Hide. Seek. Outsmart.
          </motion.p>
        </motion.div>
      </div>
    </motion.div>
  );
};
