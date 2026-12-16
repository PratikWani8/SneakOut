import React from 'react';
import { soundManager } from '../../utils/sound';

export type ChunkyVariant = 'green' | 'blue' | 'red' | 'white' | 'purple' | 'orange';

interface ChunkyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ChunkyVariant;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  silent?: boolean;
}

const VARIANT_CLASSES: Record<ChunkyVariant, string> = {
  green:
    'bg-[#58cc02] text-white border-[#58a700] hover:bg-[#61d805] active:bg-[#58cc02]',
  blue:
    'bg-[#1cb0f6] text-white border-[#1899d6] hover:bg-[#2ab9fc] active:bg-[#1cb0f6]',
  red:
    'bg-[#ff4b4b] text-white border-[#d92b2b] hover:bg-[#ff5e5e] active:bg-[#ff4b4b]',
  purple:
    'bg-[#ce82ff] text-white border-[#a855e0] hover:bg-[#d696ff] active:bg-[#ce82ff]',
  orange:
    'bg-[#ff9600] text-white border-[#d97a00] hover:bg-[#ffa41f] active:bg-[#ff9600]',
  white:
    'bg-white text-[#4b4b4b] border-2 border-[#e5e5e5] border-b-[5px] hover:bg-[#f7f9fb]',
};

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'px-3.5 py-2 text-xs',
  md: 'px-5 py-3 text-sm',
  lg: 'px-6 py-3.5 text-[15px]',
};

export const ChunkyButton: React.FC<ChunkyButtonProps> = ({
  variant = 'green',
  size = 'md',
  fullWidth = false,
  silent = false,
  disabled,
  className = '',
  onClick,
  children,
  ...rest
}) => {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!silent) {
      soundManager.play('click');
    }
    onClick?.(e);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      className={[
        'relative inline-flex items-center justify-center gap-2',
        'rounded-[16px] uppercase font-extrabold tracking-[0.06em]',
        'transition-all duration-100 select-none cursor-pointer',
        variant === 'white'
          ? 'border-2 border-[#e5e5e5] border-b-[4px] active:border-b-2 active:translate-y-[2px]'
          : 'border-b-[4px] active:border-b-0 active:translate-y-[4px]',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-[#e5e5e5] disabled:text-[#afafaf] disabled:border-[#cfcfcf] disabled:translate-y-0 disabled:border-b-[4px]',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
};
