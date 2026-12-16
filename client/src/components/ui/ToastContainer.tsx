import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ToastMessage } from '../../types/game';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const TONE_STYLES: Record<ToastMessage['tone'], string> = {
  green: 'bg-[#58cc02] border-[#58a700] text-white',
  blue: 'bg-[#1cb0f6] border-[#1899d6] text-white',
  orange: 'bg-[#ff9600] border-[#d97a00] text-white',
  red: 'bg-[#ff4b4b] border-[#d92b2b] text-white',
  purple: 'bg-[#ce82ff] border-[#a855e0] text-white',
};

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
}) => {
  return (
    <div
      className="fixed top-3 left-1/2 -translate-x-1/2 w-full max-w-[416px] px-3 z-[70] pointer-events-none flex flex-col gap-2"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            transition={{ duration: 0.18 }}
            onClick={() => onDismiss(t.id)}
            className={[
              'pointer-events-auto rounded-2xl px-4 py-2.5 border-b-[4px] shadow-lg',
              'text-sm font-extrabold tracking-wide text-center cursor-pointer',
              TONE_STYLES[t.tone],
            ].join(' ')}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
