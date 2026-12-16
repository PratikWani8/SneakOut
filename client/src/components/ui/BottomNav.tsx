import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  DoorIcon,
  GhostIcon,
  ShoppingBagIcon,
  StarIcon,
  TrophyIcon,
} from '../icons/GameIcons';
import { soundManager } from '../../utils/sound';

interface NavTab {
  path: string;
  label: string;
  renderIcon: (active: boolean) => React.ReactNode;
}

const TABS: NavTab[] = [
  {
    path: '/',
    label: 'Home',
    renderIcon: (active) => (
      <GhostIcon size={24} color={active ? '#58cc02' : '#afafaf'} />
    ),
  },
  {
    path: '/rooms',
    label: 'Rooms',
    renderIcon: (active) => (
      <DoorIcon size={24} color={active ? '#1cb0f6' : '#afafaf'} />
    ),
  },
  {
    path: '/ranks',
    label: 'Ranks',
    renderIcon: (active) => (
      <TrophyIcon size={24} color={active ? '#ffc800' : '#afafaf'} />
    ),
  },
  {
    path: '/shop',
    label: 'Shop',
    renderIcon: (active) => (
      <ShoppingBagIcon size={24} color={active ? '#ff9600' : '#afafaf'} />
    ),
  },
  {
    path: '/me',
    label: 'Me',
    renderIcon: (active) => (
      <StarIcon size={24} color={active ? '#ce82ff' : '#afafaf'} />
    ),
  },
];

export const BottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] bg-white border-t-2 border-[#e5e5e5] z-40 safe-bottom"
    >
      <div className="grid grid-cols-5 items-center px-2 pt-1.5 pb-1">
        {TABS.map((tab) => {
          const isActive =
            tab.path === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(tab.path);

          return (
            <button
              key={tab.path}
              type="button"
              onClick={() => {
                soundManager.play('click');
                navigate(tab.path);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={[
                'flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition-colors cursor-pointer',
                isActive
                  ? 'bg-[#ddf4ff]/70 border-2 border-[#84d8ff]'
                  : 'border-2 border-transparent hover:bg-[#f7f7f7]',
              ].join(' ')}
            >
              {tab.renderIcon(isActive)}
              <span
                className={[
                  'text-[11px] font-extrabold tracking-wide uppercase',
                  isActive ? 'text-[#1899d6]' : 'text-[#afafaf]',
                ].join(' ')}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
