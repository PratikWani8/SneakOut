export type PlayerRole = 'hider' | 'seeker' | 'random';
export type ActiveRole = 'hider' | 'seeker';
export type GameMode = 'simulation' | 'gps';
export type MatchPace = 'demo' | 'standard';
export type ArenaSize = 300 | 500 | 800;

export type MatchPhase =
  | 'HIDER_SCATTER'
  | 'SEEKER_RELEASE'
  | 'ACTIVE_SEARCH'
  | 'ZONE_SHRINKING'
  | 'FINAL_CIRCLE'
  | 'MATCH_COMPLETE';

export type LeagueTier = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export type UpgradeId =
  | 'cloak_plus'
  | 'long_range_scanner'
  | 'quick_recharge'
  | 'zone_shield';

export interface ShopItem {
  id: UpgradeId;
  name: string;
  description: string;
  detail: string;
  cost: number;
  icon: 'mask' | 'radar' | 'bolt' | 'shield';
  accentColor: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  target: number;
  metric:
    | 'matchesWon'
    | 'hidersTagged'
    | 'perfectHides'
    | 'distanceWalked'
    | 'streak'
    | 'zoneSurvivals'
    | 'totalScans';
  rewardGems: number;
  icon: 'ghost' | 'star' | 'trophy' | 'mask' | 'mapPin' | 'flame' | 'shield';
}

export interface PunePreset {
  id: string;
  name: string;
  areaHint: string;
  lat: number;
  lng: number;
  safetyNote: string;
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface MatchParticipant {
  id: string;
  name: string;
  role: ActiveRole;
  isBot: boolean;
  isHuman: boolean;
  lat: number;
  lng: number;
  alive: boolean;
  cloakedUntil: number;
  cloakCooldownUntil: number;
  scanCooldownUntil: number;
  zoneHealth: number;
  outsideZoneSince: number | null;
  taggedCount: number;
  avatarColor: string;
  detectedUntil: number;
  wanderAngle: number;
  targetSpot?: Coordinates;
}

export interface MatchConfig {
  role: PlayerRole;
  mode: GameMode;
  pace: MatchPace;
  arenaSize: ArenaSize;
  hiderCount: number;
  includeBots?: boolean;
  preset: PunePreset;
  botSpeedMultiplier: number;
  roomId?: string;
  roomCode?: string;
  roomMatchId?: string;
  roomMembers?: Array<{
    id: string;
    username: string;
    role: ActiveRole;
    avatarColor: string;
  }>;
  gpsSafetyConfirmed?: boolean;
}

export interface MatchResultSummary {
  matchId: string;
  won: boolean;
  role: ActiveRole;
  mode: GameMode;
  gemsEarned: number;
  xpEarned: number;
  hidersTagged: number;
  distanceWalked: number; // meters
  durationSeconds: number;
  placement: number;
  totalPlayers: number;
  perfectHide: boolean;
  survivedZone: boolean;
  scansUsed: number;
  cloaksUsed?: number;
  timestamp: string;
  locationName: string;
  claimed: boolean;
  previousXp?: number;
  newXp?: number;
  previousLevel?: number;
  newLevel?: number;
  previousGems?: number;
  newGems?: number;
  dailyBonusGems?: number;
  achievementBonusGems?: number;
  newlyUnlockedAchievementIds?: string[];
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'green' | 'blue' | 'orange' | 'red' | 'purple';
}

export interface PlayerStats {
  matchesPlayed: number;
  matchesWon: number;
  distanceWalked: number; // meters
  hidersTagged: number;
  totalScans: number;
  perfectHides: number;
  zoneSurvivals: number;
}

export interface UserSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  shareApproximateLocation: boolean;
  botSpeedMultiplier: number;
  profilePublic: boolean;
}

export interface RoomMember {
  id: string;
  username: string;
  role: PlayerRole;
  ready: boolean;
  isHost: boolean;
  avatarColor: string;
}

export interface RoomState {
  roomId: string;
  roomCode: string;
  hostId: string;
  members: RoomMember[];
  settings: {
    arenaSize: ArenaSize;
    pace: MatchPace;
    mode: GameMode;
    presetId: string;
    teamSize?: 2 | 4 | 6;
    includeBots?: boolean;
  };
  status: 'waiting' | 'in_match';
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  weeklyXp: number;
  league: LeagueTier;
  avatarColor: string;
  isDemoSeed: boolean;
  isCurrentUser?: boolean;
}

export type AuthStatus =
  | 'initializing'
  | 'unauthenticated'
  | 'profile-incomplete'
  | 'profile-complete';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  token: string;
  profileCompleted?: boolean;
}
