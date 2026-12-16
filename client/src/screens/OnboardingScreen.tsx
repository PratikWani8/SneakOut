import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { EyeIcon, MapPinIcon, RadarIcon } from '../components/icons/GameIcons';
import { useGame } from '../context/GameContext';

export const OnboardingScreen: React.FC = () => {
  const { completeOnboarding } = useGame();
  const [step, setStep] = useState<1 | 2>(1);

  return (
    <div className="phone-shell bg-white px-5 pt-4 pb-8 justify-between safe-top safe-bottom">
      {/* Top progress bar & close button */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={completeOnboarding}
          aria-label="Skip onboarding"
          className="w-9 h-9 rounded-full bg-[#f3f5f7] flex items-center justify-center text-[#afafaf] hover:text-[#4b4b4b] cursor-pointer shrink-0"
        >
          <X size={20} strokeWidth={3} />
        </button>

        <div className="flex-1 h-4 bg-[#e5e5e5] rounded-full overflow-hidden p-0.5">
          <motion.div
            className="h-full bg-[#58cc02] rounded-full"
            initial={false}
            animate={{ width: step === 1 ? '50%' : '100%' }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          />
        </div>

        <span className="text-xs font-black text-[#afafaf] w-8 text-right">
          {step}/2
        </span>
      </div>

      {/* Main Content */}
      <AnimatePresence mode="wait">
        {step === 1 ? (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.22 }}
            className="flex-1 flex flex-col items-center justify-center text-center py-4 gap-5"
          >
            {/* Speech bubble */}
            <div className="relative bg-[#ddf4ff] border-2 border-[#84d8ff] rounded-2xl px-4 py-3 max-w-[300px]">
              <p className="text-[15px] font-extrabold text-[#1899d6]">
                &ldquo;Ready for a little adventure? Let&apos;s play!&rdquo;
              </p>
              <div className="w-3.5 h-3.5 bg-[#ddf4ff] border-r-2 border-b-2 border-[#84d8ff] rotate-45 absolute -bottom-2 left-1/2 -translate-x-1/2" />
            </div>

            <Peeko expression="waving" size={146} />

            <div className="space-y-3 max-w-[340px]">
              <span className="inline-block bg-[#e9fad8] text-[#58a700] text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full">
                Pune Edition
              </span>
              <h1 className="text-[28px] leading-[1.15] font-black text-[#4b4b4b] tracking-tight">
                Hide. Seek. Stay inside the circle.
              </h1>
              <p className="text-[15px] font-bold text-[#777777] leading-relaxed">
                Explore your surroundings, hide from seekers, and become the
                ultimate champion.
              </p>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.22 }}
            className="flex-1 flex flex-col items-center justify-center py-4 gap-5"
          >
            <Peeko expression="peeking" size={132} />

            <h1 className="text-[26px] font-black text-[#4b4b4b] text-center tracking-tight">
              How a match works
            </h1>

            <div className="w-full space-y-3">
              <div className="flex items-center gap-3.5 bg-[#f7fafd] border-2 border-[#e5e5e5] rounded-2xl p-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#e9fad8] flex items-center justify-center shrink-0">
                  <MapPinIcon size={24} color="#58cc02" />
                </div>
                <div>
                  <div className="text-xs font-black text-[#58a700] uppercase tracking-wider">
                    Step 1
                  </div>
                  <p className="text-[14px] font-extrabold text-[#4b4b4b] leading-snug">
                    Hiders scatter while the seeker waits.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 bg-[#f7fafd] border-2 border-[#e5e5e5] rounded-2xl p-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#ddf4ff] flex items-center justify-center shrink-0">
                  <RadarIcon size={24} color="#1cb0f6" />
                </div>
                <div>
                  <div className="text-xs font-black text-[#1899d6] uppercase tracking-wider">
                    Step 2
                  </div>
                  <p className="text-[14px] font-extrabold text-[#4b4b4b] leading-snug">
                    The seeker is released and starts scanning.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 bg-[#f7fafd] border-2 border-[#e5e5e5] rounded-2xl p-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#fff3d6] flex items-center justify-center shrink-0">
                  <EyeIcon size={24} color="#ff9600" />
                </div>
                <div>
                  <div className="text-xs font-black text-[#d97a00] uppercase tracking-wider">
                    Step 3
                  </div>
                  <p className="text-[14px] font-extrabold text-[#4b4b4b] leading-snug">
                    Stay inside the shrinking circle and avoid getting tagged.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom CTA */}
      <div className="pt-2 space-y-2.5">
        {step === 1 ? (
          <ChunkyButton
            variant="green"
            size="lg"
            fullWidth
            onClick={() => setStep(2)}
          >
            Continue
          </ChunkyButton>
        ) : (
          <div className="space-y-2.5">
            <ChunkyButton
              variant="green"
              size="lg"
              fullWidth
              onClick={completeOnboarding}
            >
              Let&apos;s Play
            </ChunkyButton>
            <ChunkyButton
              variant="white"
              size="md"
              fullWidth
              onClick={() => setStep(1)}
            >
              Back
            </ChunkyButton>
          </div>
        )}
      </div>
    </div>
  );
};
