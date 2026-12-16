import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Peeko } from '../Peeko';
import { ChunkyButton } from '../ui/ChunkyButton';
import { StarIcon } from '../icons/GameIcons';
import { ConfettiBurst } from './ConfettiBurst';
import { soundManager } from '../../utils/sound';

interface LevelUpOverlayProps {
  open: boolean;
  previousLevel: number;
  newLevel: number;
  onClose: () => void;
}

export const LevelUpOverlay: React.FC<LevelUpOverlayProps> = ({
  open,
  previousLevel,
  newLevel,
  onClose,
}) => {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (open) {
      soundManager.play('levelup');
    }
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b2b38]/60 backdrop-blur-[2px] px-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="levelup-heading"
        >
          <motion.div
            initial={reducedMotion ? false : { scale: 0.85, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={reducedMotion ? undefined : { scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
            className="relative w-full max-w-[390px] bg-white border-2 border-[#ffc800] rounded-[28px] p-6 text-center shadow-2xl overflow-hidden"
          >
            {/* Subtle golden radial glow */}
            <div
              className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#ffc800]/25 blur-2xl"
              aria-hidden="true"
            />

            <ConfettiBurst active={open} count={24} />

            <div className="relative z-10 flex flex-col items-center space-y-4">
              <span className="inline-flex items-center gap-1.5 bg-[#fff9db] border-2 border-[#ffe57f] text-[#b37400] text-xs font-black uppercase tracking-widest px-3.5 py-1 rounded-full">
                <StarIcon size={14} color="#ffc800" />
                LEVEL {previousLevel} → LEVEL {newLevel}
              </span>

              <h2
                id="levelup-heading"
                className="text-[32px] font-black text-[#4b4b4b] tracking-tight leading-none"
              >
                LEVEL UP!
              </h2>

              <div className="relative flex items-center justify-center py-1">
                <Peeko expression="cheering" size={126} />
                <motion.div
                  initial={reducedMotion ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.18, type: 'spring', stiffness: 320, damping: 18 }}
                  className="absolute -bottom-1 -right-2 w-16 h-16 rounded-full bg-[#ffc800] border-4 border-white shadow-[0_4px_0_#e5a800] flex flex-col items-center justify-center"
                >
                  <span className="text-[9px] font-black text-[#7a5a00] uppercase leading-none">
                    LVL
                  </span>
                  <span className="text-2xl font-black text-white leading-none">
                    {newLevel}
                  </span>
                </motion.div>
              </div>

              <p className="text-sm font-extrabold text-[#777777]">
                You&apos;re getting better every round!
              </p>

              <ChunkyButton
                variant="green"
                size="lg"
                fullWidth
                onClick={onClose}
              >
                Awesome!
              </ChunkyButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
