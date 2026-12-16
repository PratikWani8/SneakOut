import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  children,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1a2b3c]/45 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="relative z-10 w-full max-w-[440px] max-h-[88dvh] bg-white rounded-t-[26px] border-t-2 border-x-2 border-[#e5e5e5] flex flex-col overflow-hidden safe-bottom"
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b-2 border-[#f0f0f0]">
              <div className="w-8" />
              <div className="flex flex-col items-center gap-1.5">
                <div className="w-10 h-1.5 rounded-full bg-[#e5e5e5]" />
                <h2 className="text-lg font-black text-[#4b4b4b] tracking-tight">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-[#f3f5f7] flex items-center justify-center text-[#afafaf] hover:text-[#4b4b4b] cursor-pointer"
              >
                <X size={18} strokeWidth={3} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4 no-scrollbar">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
