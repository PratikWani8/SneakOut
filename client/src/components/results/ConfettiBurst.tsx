import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface ConfettiBurstProps {
  active?: boolean;
  count?: number;
  className?: string;
}

const CONFETTI_COLORS = [
  '#58cc02',
  '#1cb0f6',
  '#ffc800',
  '#ff9600',
  '#ce82ff',
  '#ff4b4b',
];

interface ParticleConfig {
  id: number;
  xOffset: number;
  yTarget: number;
  rotate: number;
  color: string;
  size: number;
  delay: number;
  duration: number;
  isCircle: boolean;
}

function buildParticles(count: number): ParticleConfig[] {
  return Array.from({ length: count }, (_, idx) => {
    // Deterministic spread so particles look balanced without random jitter on re-renders
    const angle = ((idx * 137.5) % 360) * (Math.PI / 180);
    const radius = 55 + ((idx * 29) % 105);
    return {
      id: idx,
      xOffset: Math.cos(angle) * radius,
      yTarget: Math.sin(angle) * radius * 0.65 - 24,
      rotate: ((idx % 2 === 0 ? 1 : -1) * (140 + (idx * 37) % 220)),
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      size: 6 + (idx % 5),
      delay: (idx % 6) * 0.05,
      duration: 1.5 + (idx % 4) * 0.25,
      isCircle: idx % 3 === 0,
    };
  });
}

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({
  active = true,
  count = 20,
  className = '',
}) => {
  const reducedMotion = useReducedMotion();
  if (!active || reducedMotion) return null;

  const particles = buildParticles(count);

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {particles.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 0, x: 0, y: 10, scale: 0.4, rotate: 0 }}
          animate={{
            opacity: [0, 1, 1, 0],
            x: p.xOffset,
            y: [10, p.yTarget, p.yTarget + 48],
            scale: [0.4, 1.1, 0.85],
            rotate: p.rotate,
          }}
          transition={{
            duration: p.duration,
            delay: 0.15 + p.delay,
            ease: 'easeOut',
          }}
          style={{
            position: 'absolute',
            width: p.size,
            height: p.isCircle ? p.size : p.size * 0.6,
            backgroundColor: p.color,
            borderRadius: p.isCircle ? '9999px' : '2px',
          }}
        />
      ))}
    </div>
  );
};
