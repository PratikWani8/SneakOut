import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/**
 * Smoothly counts from `start` to `target` over `durationMs` after an optional `delayMs`.
 * Respects prefers-reduced-motion by jumping immediately to `target`.
 */
export function useCountUp(
  target: number,
  options: {
    start?: number;
    durationMs?: number;
    delayMs?: number;
  } = {}
): number {
  const { start = 0, durationMs = 900, delayMs = 0 } = options;
  const reducedMotion = useReducedMotion();
  const [value, setValue] = useState<number>(reducedMotion ? target : start);

  useEffect(() => {
    if (reducedMotion || target === start) {
      setValue(target);
      return;
    }

    let rafId = 0;
    let startTime = 0;
    const timeoutId = window.setTimeout(() => {
      const step = (now: number) => {
        if (!startTime) startTime = now;
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        // Ease-out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(start + (target - start) * eased);
        setValue(current);
        if (progress < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          setValue(target);
        }
      };
      rafId = requestAnimationFrame(step);
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, start, durationMs, delayMs, reducedMotion]);

  return value;
}
