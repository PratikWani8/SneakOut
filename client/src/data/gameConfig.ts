import {
  AchievementDef,
  ArenaSize,
  LeagueTier,
  ShopItem,
} from '../types/game';

export const COLORS = {
  green: '#58cc02',
  greenDark: '#58a700',
  blue: '#1cb0f6',
  blueDark: '#1899d6',
  red: '#ff4b4b',
  orange: '#ff9600',
  yellow: '#ffc800',
  purple: '#ce82ff',
  text: '#4b4b4b',
  muted: '#afafaf',
  border: '#e5e5e5',
  bg: '#ffffff',
  backdrop: '#e6f0f7',
} as const;

export const STARTING_GEMS = 100;
export const WIN_GEMS = 10;
export const LOSS_GEMS = 2;

export const BASE_CLOAK_DURATION_SEC = 8;
export const UPGRADED_CLOAK_DURATION_SEC = 12;
export const CLOAK_COOLDOWN_SEC = 18;

export const BASE_SCAN_RADIUS_M = 260;
export const UPGRADED_SCAN_RADIUS_M = 400;
export const BASE_SCAN_COOLDOWN_SEC = 12;
export const UPGRADED_SCAN_COOLDOWN_SEC = 7;

export const TAG_MAX_DISTANCE_M = 15;

// Exact 5-step radii specified for 300m arena, scaled proportionally for 500m and 800m
export const ZONE_RADII_300 = [300, 190, 110, 60, 22] as const;

export function getZoneRadiiForArena(arenaSize: ArenaSize): number[] {
  const scale = arenaSize / 300;
  return ZONE_RADII_300.map((r) => Math.round(r * scale));
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'cloak_plus',
    name: 'Cloak Plus',
    description: 'Stay invisible for longer.',
    detail: 'Boosts Cloak duration from 8s to 12s.',
    cost: 50,
    icon: 'mask',
    accentColor: '#ce82ff',
  },
  {
    id: 'long_range_scanner',
    name: 'Long Range Scanner',
    description: 'Detect hiders from much farther away.',
    detail: 'Expands Scan radius from 260m to 400m.',
    cost: 60,
    icon: 'radar',
    accentColor: '#1cb0f6',
  },
  {
    id: 'quick_recharge',
    name: 'Quick Recharge',
    description: 'Reduces scan cooldown between pings.',
    detail: 'Cuts Scan cooldown from 12s down to 7s.',
    cost: 40,
    icon: 'bolt',
    accentColor: '#ff9600',
  },
  {
    id: 'zone_shield',
    name: 'Zone Shield',
    description: 'Adds temporary protection from zone pressure.',
    detail: 'Doubles grace period & halves zone damage drain.',
    cost: 45,
    icon: 'shield',
    accentColor: '#58cc02',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_escape',
    title: 'First Escape',
    description: 'Win your first match as a Hider or Explorer.',
    target: 1,
    metric: 'matchesWon',
    rewardGems: 5,
    icon: 'ghost',
  },
  {
    id: 'first_tag',
    title: 'First Tag',
    description: 'Tag your very first Hider as a Seeker.',
    target: 1,
    metric: 'hidersTagged',
    rewardGems: 5,
    icon: 'star',
  },
  {
    id: 'tag_10_hiders',
    title: 'Tag 10 Hiders',
    description: 'Tag 10 Hiders across your matches.',
    target: 10,
    metric: 'hidersTagged',
    rewardGems: 15,
    icon: 'trophy',
  },
  {
    id: 'perfect_hide',
    title: 'Perfect Hide',
    description: 'Win a round as a Hider without ever losing zone health.',
    target: 1,
    metric: 'perfectHides',
    rewardGems: 10,
    icon: 'mask',
  },
  {
    id: 'explorer',
    title: 'Explorer',
    description: 'Cover 1,500m on the Pune map across matches.',
    target: 1500,
    metric: 'distanceWalked',
    rewardGems: 10,
    icon: 'mapPin',
  },
  {
    id: 'five_day_streak',
    title: '5-Day Streak',
    description: 'Play SneakOut on 5 consecutive calendar days.',
    target: 5,
    metric: 'streak',
    rewardGems: 15,
    icon: 'flame',
  },
  {
    id: 'zone_survivor',
    title: 'Zone Survivor',
    description: 'Reach the Final Circle 3 times without getting eliminated.',
    target: 3,
    metric: 'zoneSurvivals',
    rewardGems: 10,
    icon: 'shield',
  },
];

export const LEAGUE_TIERS: LeagueTier[] = ['Bronze', 'Silver', 'Gold', 'Diamond'];

export const LEAGUE_THRESHOLDS: Record<LeagueTier, { minXp: number; promoteAt: number; demoteBelow: number; color: string }> = {
  Bronze: { minXp: 0, promoteAt: 300, demoteBelow: 0, color: '#cd7f32' },
  Silver: { minXp: 300, promoteAt: 750, demoteBelow: 250, color: '#8fa3b0' },
  Gold: { minXp: 750, promoteAt: 1400, demoteBelow: 650, color: '#ffc800' },
  Diamond: { minXp: 1400, promoteAt: 99999, demoteBelow: 1200, color: '#1cb0f6' },
};

export const BOT_NAMES = [
  'SneakyPeaky',
  'NinjaPotato',
  'SilentRaven',
  'BlazeX',
  'GhostByte',
  'ShadowX',
];

export const BOT_COLORS = ['#1cb0f6', '#ff9600', '#ce82ff', '#ffc800', '#ff4b4b'];
