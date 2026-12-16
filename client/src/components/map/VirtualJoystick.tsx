import React, { useEffect, useRef, useState } from 'react';

interface VirtualJoystickProps {
  onVectorChange: (vec: { x: number; y: number }) => void;
  disabled?: boolean;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onVectorChange,
  disabled = false,
}) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const keysRef = useRef<Set<string>>(new Set());

  const maxDist = 32;

  // Keyboard WASD + Arrow keys support
  useEffect(() => {
    if (disabled) return;

    const recomputeKeys = () => {
      if (dragging) return;
      const keys = keysRef.current;
      let x = 0;
      let y = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;

      const mag = Math.hypot(x, y);
      if (mag > 0) {
        const nx = x / mag;
        const ny = y / mag;
        setKnob({ x: nx * maxDist, y: ny * maxDist });
        onVectorChange({ x: nx, y: ny });
      } else {
        setKnob({ x: 0, y: 0 });
        onVectorChange({ x: 0, y: 0 });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(
          e.code
        )
      ) {
        keysRef.current.add(e.code);
        recomputeKeys();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      recomputeKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [disabled, dragging, onVectorChange]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxDist, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnob({ x: kx, y: ky });
    onVectorChange({ x: kx / maxDist, y: ky / maxDist });
  };

  const resetStick = () => {
    setDragging(false);
    setKnob({ x: 0, y: 0 });
    onVectorChange({ x: 0, y: 0 });
  };

  if (disabled) return null;

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        aria-label="Virtual movement joystick (also supports WASD and Arrow keys)"
        className="w-24 h-24 rounded-full bg-white/85 backdrop-blur-sm border-4 border-[#1cb0f6]/50 shadow-lg relative flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
      >
        <div
          className="w-10 h-10 rounded-full bg-[#58cc02] border-b-[4px] border-[#58a700] shadow-md pointer-events-none"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
            transition: dragging ? 'none' : 'transform 120ms ease-out',
          }}
        />
      </div>
      <span className="text-[10px] font-black uppercase tracking-wider bg-white/90 px-2 py-0.5 rounded-full text-[#4b4b4b] shadow-sm">
        Move · WASD
      </span>
    </div>
  );
};
