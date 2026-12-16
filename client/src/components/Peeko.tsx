import React from 'react';
import { motion } from 'framer-motion';

export type PeekoExpression =
  | 'waving'
  | 'peeking'
  | 'happy'
  | 'cloaked'
  | 'cheering'
  | 'sheepish'
  | 'shrugging'
  | 'sleeping';

interface PeekoProps {
  expression?: PeekoExpression;
  size?: number;
  className?: string;
  animate?: boolean;
}

/**
 * Peeko — custom ghost mascot for SneakOut.
 * Consistent flat, chunky inline SVG geometry across all 8 expressions.
 * Leaf tuft stays fixed in position and animates gently through green shades.
 */
export const Peeko: React.FC<PeekoProps> = ({
  expression = 'happy',
  size = 96,
  className = '',
  animate = true,
}) => {
  const isCloaked = expression === 'cloaked';
  const isPeeking = expression === 'peeking';
  const isCheering = expression === 'cheering';
  const isSleeping = expression === 'sleeping';
  const isWaving = expression === 'waving';
  const isShrugging = expression === 'shrugging';
  const isSheepish = expression === 'sheepish';

  const bodyOpacity = isCloaked ? 0.56 : 1;

  return (
    <motion.div
      className={`inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      animate={
        animate && !isCloaked && !isSleeping
          ? { y: [0, -4, 0] }
          : isSleeping
            ? { scale: [1, 1.02, 1] }
            : undefined
      }
      transition={{
        duration: isSleeping ? 2.8 : 2.2,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`Peeko mascot (${expression})`}
      >
        {/* Map pin behind which Peeko peeks */}
        {isPeeking && (
          <g>
            <path
              d="M36 18C21.5 18 10 29.2 10 43.4C10 61.5 30.8 83.2 34.4 86.7C35.3 87.6 36.7 87.6 37.6 86.7C41.2 83.2 62 61.5 62 43.4C62 29.2 50.5 18 36 18Z"
              fill="#ff4b4b"
            />
            <circle cx="36" cy="43" r="11" fill="#ffffff" />
            <circle cx="36" cy="43" r="5" fill="#ffd1d1" />
          </g>
        )}

        {/* Cheering yellow star prop */}
        {isCheering && (
          <motion.g
            animate={animate ? { rotate: [-6, 8, -6], scale: [1, 1.08, 1] } : undefined}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            style={{ originX: '98px', originY: '32px' }}
          >
            <path
              d="M98 15L102.2 23.8L111.8 25.1L104.8 31.8L106.5 41.3L98 36.7L89.5 41.3L91.2 31.8L84.2 25.1L93.8 23.8L98 15Z"
              fill="#ffc800"
            />
            <circle cx="96" cy="26" r="2.2" fill="#fff5b8" />
          </motion.g>
        )}

        <g opacity={bodyOpacity} transform={isPeeking ? 'translate(14, 4) scale(0.92)' : undefined}>
          {/* Soft ground shadow */}
          <ellipse cx="60" cy="109" rx="28" ry="5" fill="#d3e6f5" opacity="0.65" />

          {/* Left stubby arm */}
          {isWaving ? (
            <motion.path
              d="M28 63C17 57 13 46 19 41C24 37 31 44 33 54Z"
              fill="#ffffff"
              animate={animate ? { rotate: [-8, 12, -8] } : undefined}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
              style={{ originX: '30px', originY: '58px' }}
            />
          ) : isShrugging ? (
            <path d="M27 65C16 61 14 50 20 46C26 43 32 51 33 58Z" fill="#ffffff" />
          ) : isCheering ? (
            <path d="M28 60C18 52 16 40 22 36C28 33 34 42 35 53Z" fill="#ffffff" />
          ) : (
            <ellipse cx="26" cy="66" rx="9" ry="7" transform="rotate(-22 26 66)" fill="#ffffff" />
          )}

          {/* Right stubby arm */}
          {isShrugging ? (
            <path d="M93 65C104 61 106 50 100 46C94 43 88 51 87 58Z" fill="#ffffff" />
          ) : isCheering ? (
            <path d="M92 60C102 52 104 40 98 36C92 33 86 42 85 53Z" fill="#ffffff" />
          ) : (
            <ellipse cx="94" cy="66" rx="9" ry="7" transform="rotate(22 94 66)" fill="#ffffff" />
          )}

          {/* Main ghost body with 3 wavy scallops along the bottom */}
          <path
            d="M60 22C38.5 22 25 36.5 25 58V92C25 97.5 31.2 100.5 35.8 97.4C39.6 94.8 44.8 94.8 48.6 97.5C52.6 100.4 58.1 100.4 62.1 97.5C65.9 94.8 71.1 94.8 74.9 97.5C78.7 100.2 84.1 100.2 87.9 97.4C91.9 94.4 95 96.4 95 92V58C95 36.5 81.5 22 60 22Z"
            fill="#ffffff"
          />

          {/* Faint blue-grey belly shade (#ddf4ff) */}
          <path
            d="M34 69C34 57 45 50 60 50C75 50 86 57 86 69V91C82.4 93.8 77.6 93.8 74 91.2C70.4 88.6 65.4 88.6 61.8 91.2C58.2 93.8 53.2 93.8 49.6 91.2C46 88.6 41 88.6 37.4 91.2C35.8 92.4 34 91.8 34 91V69Z"
            fill="#ddf4ff"
          />

          {/* Leaf-shaped tuft on head (fixed position, animates through green colours only) */}
          <motion.path
            d="M60 24C56 16 61 7 71 7C72 15 66 23 60 24Z"
            fill="#58cc02"
            animate={
              animate
                ? { fill: ['#58cc02', '#70e018', '#46b300', '#58cc02'] }
                : undefined
            }
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          />
          <path
            d="M60 24C56 20 51 17 47 19C49 23 55 25 60 24Z"
            fill="#58a700"
          />

          {/* Rosy cheeks */}
          <ellipse cx="39.5" cy="58" rx="5.5" ry="3.4" fill="#ffb8c6" opacity="0.85" />
          <ellipse cx="80.5" cy="58" rx="5.5" ry="3.4" fill="#ffb8c6" opacity="0.85" />

          {/* Eyes — large glossy dark-green eyes with white highlights, or expression variants */}
          {isCloaked || isSleeping ? (
            <g>
              {/* Squeezed-shut or peaceful sleeping eyes */}
              <path
                d={isCloaked ? 'M41 47L49 50L41 53' : 'M40 50C42.5 53 47.5 53 50 50'}
                stroke="#184e18"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={isCloaked ? 'M79 47L71 50L79 53' : 'M70 50C72.5 53 77.5 53 80 50'}
                stroke="#184e18"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          ) : (
            <g>
              {/* Left glossy dark-green eye */}
              <ellipse cx="46" cy="49" rx="6.6" ry="7.6" fill="#174d1b" />
              <circle cx="43.8" cy="46.2" r="2.5" fill="#ffffff" />
              <circle cx="48.2" cy="51.6" r="1.2" fill="#ffffff" opacity="0.85" />

              {/* Right glossy dark-green eye */}
              <ellipse cx="74" cy="49" rx="6.6" ry="7.6" fill="#174d1b" />
              <circle cx="71.8" cy="46.2" r="2.5" fill="#ffffff" />
              <circle cx="76.2" cy="51.6" r="1.2" fill="#ffffff" opacity="0.85" />
            </g>
          )}

          {/* Mouth variants */}
          {isSleeping ? (
            <circle cx="60" cy="61" r="3" fill="#ff7d8d" />
          ) : isSheepish ? (
            <path
              d="M53 60C55.5 58 58 62 60.5 60C63 58 65.5 62 67.5 60"
              stroke="#174d1b"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          ) : isShrugging ? (
            <path
              d="M54 61C58 59.5 62 59.5 66 61"
              stroke="#174d1b"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          ) : (
            /* Small open friendly smile */
            <g>
              <path
                d="M53.5 58.5C53.5 63.5 66.5 63.5 66.5 58.5Z"
                fill="#174d1b"
              />
              <path
                d="M56.5 61.2C58.2 62.6 61.8 62.6 63.5 61.2C62 59.8 58 59.8 56.5 61.2Z"
                fill="#ff7d8d"
              />
            </g>
          )}

          {/* Sheepish sweat drop */}
          {isSheepish && (
            <path
              d="M89 35C89 35 95 43 95 47C95 50.3 92.3 53 89 53C85.7 53 83 50.3 83 47C83 43 89 35 89 35Z"
              fill="#1cb0f6"
            />
          )}

          {/* Sleeping Zzz */}
          {isSleeping && (
            <g fill="#1cb0f6" fontWeight="900" fontFamily="Nunito, sans-serif">
              <text x="84" y="34" fontSize="13">Z</text>
              <text x="95" y="24" fontSize="10" opacity="0.8">z</text>
            </g>
          )}
        </g>
      </svg>
    </motion.div>
  );
};
