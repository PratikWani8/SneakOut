import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
  color?: string;
}

export const FlameIcon: React.FC<IconProps> = ({
  size = 20,
  className = '',
  color = '#ff9600',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12.6 2.3C12.2 1.8 11.4 2 11.3 2.6C10.9 4.9 9.5 6.7 7.9 8.2C6 10 4.5 12 4.5 14.8C4.5 18.9 7.8 22 12 22C16.2 22 19.5 18.8 19.5 14.6C19.5 11.1 17.5 8.1 15.1 5.4C14.2 4.3 13.4 3.3 12.6 2.3Z"
      fill={color}
    />
    <path
      d="M12 11.5C10.1 13.1 9.2 14.6 9.2 16.4C9.2 18.2 10.5 19.5 12.1 19.5C13.8 19.5 15 18.2 15 16.4C15 14.7 13.9 13.2 12 11.5Z"
      fill="#ffc800"
    />
  </svg>
);

export const GemIcon: React.FC<IconProps> = ({
  size = 20,
  className = '',
  color = '#1cb0f6',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M6.2 3.5H17.8L22 9L12 21L2 9L6.2 3.5Z" fill={color} />
    <path d="M6.2 3.5H17.8L15.2 9H8.8L6.2 3.5Z" fill="#7ce0ff" />
    <path d="M8.8 9H15.2L12 21L8.8 9Z" fill="#1899d6" opacity="0.45" />
    <path d="M2 9H8.8L12 21L2 9Z" fill="#4ec6ff" opacity="0.55" />
  </svg>
);

export const StarIcon: React.FC<IconProps> = ({
  size = 20,
  className = '',
  color = '#ffc800',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.4L14.85 8.18L21.22 9.11L16.61 13.6L17.7 19.95L12 16.95L6.3 19.95L7.39 13.6L2.78 9.11L9.15 8.18L12 2.4Z"
      fill={color}
      stroke={color}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M12 4.5L13.7 8.4L17.9 9L12 12V4.5Z"
      fill="#ffe46b"
      opacity="0.7"
    />
  </svg>
);

export const TrophyIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#ffc800',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M6 4H18V10C18 13.3 15.3 16 12 16C8.7 16 6 13.3 6 10V4Z" fill={color} />
    <path
      d="M6 6H3.5C3.5 9.2 4.6 11 6.5 11.4M18 6H20.5C20.5 9.2 19.4 11 17.5 11.4"
      stroke="#ff9600"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <rect x="10.3" y="15.5" width="3.4" height="3.5" rx="1" fill="#ff9600" />
    <rect x="7" y="18.8" width="10" height="3" rx="1.5" fill="#e58600" />
    <path d="M9 6.5H11V11.5C9.8 10.8 9 9.5 9 8V6.5Z" fill="#ffe678" opacity="0.75" />
  </svg>
);

export const ShoppingBagIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#ff9600',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M8.5 8V6.5C8.5 4.6 10.1 3 12 3C13.9 3 15.5 4.6 15.5 6.5V8"
      stroke="#d97a00"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <rect x="4" y="7.5" width="16" height="14" rx="4" fill={color} />
    <circle cx="9" cy="11.5" r="1.2" fill="#ffffff" />
    <circle cx="15" cy="11.5" r="1.2" fill="#ffffff" />
    <path d="M9.5 15.5C10.5 16.8 13.5 16.8 14.5 15.5" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const DoorIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#1cb0f6',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="2.5" width="14" height="19" rx="3" fill={color} />
    <rect x="7.5" y="5" width="9" height="6" rx="1.5" fill="#ddf4ff" />
    <circle cx="15.2" cy="13.5" r="1.3" fill="#ffc800" />
    <rect x="3" y="20" width="18" height="2.2" rx="1.1" fill="#1899d6" />
  </svg>
);

export const GhostIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#58cc02',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3C7.6 3 4.5 6.2 4.5 10.5V19.5C4.5 20.4 5.5 20.9 6.2 20.3L8.5 18.5L10.8 20.4C11.5 21 12.5 21 13.2 20.4L15.5 18.5L17.8 20.3C18.5 20.9 19.5 20.4 19.5 19.5V10.5C19.5 6.2 16.4 3 12 3Z"
      fill={color}
    />
    <circle cx="9.5" cy="10.5" r="1.5" fill="#ffffff" />
    <circle cx="14.5" cy="10.5" r="1.5" fill="#ffffff" />
    <path d="M10 14C10.8 14.9 13.2 14.9 14 14" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const RadarIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#1cb0f6',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill={color} opacity="0.18" stroke={color} strokeWidth="2" />
    <circle cx="12" cy="12" r="5.5" stroke={color} strokeWidth="2" strokeDasharray="3 2" />
    <circle cx="12" cy="12" r="2.2" fill={color} />
    <path d="M12 12L18 6" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="16.5" cy="7.5" r="1.6" fill="#ff4b4b" />
  </svg>
);

export const MaskIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#ce82ff',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M3 9.5C3 7.5 5.5 6.5 8.5 7.5C10.2 8.1 11 9 12 9C13 9 13.8 8.1 15.5 7.5C18.5 6.5 21 7.5 21 9.5C21 13.8 18 17 15 17C13.3 17 12.6 15.5 12 15.5C11.4 15.5 10.7 17 9 17C6 17 3 13.8 3 9.5Z"
      fill={color}
    />
    <ellipse cx="8.2" cy="11.5" rx="2.1" ry="1.4" fill="#ffffff" />
    <ellipse cx="15.8" cy="11.5" rx="2.1" ry="1.4" fill="#ffffff" />
  </svg>
);

export const ShieldIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#58cc02',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5L4.5 5.6V11.2C4.5 16.2 7.7 20.3 12 21.8C16.3 20.3 19.5 16.2 19.5 11.2V5.6L12 2.5Z"
      fill={color}
    />
    <path
      d="M12 4.8L17.2 7V11.2C17.2 14.9 15 18 12 19.3V4.8Z"
      fill="#76e31d"
      opacity="0.55"
    />
    <path
      d="M9 12L11 14L15.2 9.8"
      stroke="#ffffff"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BoltIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#ff9600',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M13.5 2L5 13.2H11.2L10 22L19 10.5H12.6L13.5 2Z"
      fill={color}
      stroke="#ffc800"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const MapPinIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#ff4b4b',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2C7.8 2 4.5 5.2 4.5 9.4C4.5 14.8 10.6 20.8 11.4 21.6C11.7 21.9 12.3 21.9 12.6 21.6C13.4 20.8 19.5 14.8 19.5 9.4C19.5 5.2 16.2 2 12 2Z"
      fill={color}
    />
    <circle cx="12" cy="9.4" r="3.4" fill="#ffffff" />
  </svg>
);

export const EyeIcon: React.FC<IconProps> = ({
  size = 22,
  className = '',
  color = '#1cb0f6',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M2.2 12C4.2 7.5 7.8 5.2 12 5.2C16.2 5.2 19.8 7.5 21.8 12C19.8 16.5 16.2 18.8 12 18.8C7.8 18.8 4.2 16.5 2.2 12Z"
      fill={color}
      opacity="0.22"
      stroke={color}
      strokeWidth="2"
    />
    <circle cx="12" cy="12" r="3.4" fill={color} />
    <circle cx="13.2" cy="10.8" r="1.1" fill="#ffffff" />
  </svg>
);

export const CompassArrowIcon: React.FC<IconProps & { rotation?: number }> = ({
  size = 22,
  className = '',
  color = '#ff4b4b',
  rotation = 0,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    style={{ transform: `rotate(${rotation}deg)`, transition: 'transform 160ms linear' }}
    aria-hidden="true"
  >
    <path d="M12 2.5L18.5 19.5L12 16L5.5 19.5L12 2.5Z" fill={color} />
    <path d="M12 2.5L18.5 19.5L12 16V2.5Z" fill="#d92b2b" opacity="0.6" />
  </svg>
);
