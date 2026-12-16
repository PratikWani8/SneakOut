import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ACHIEVEMENTS,
  LEAGUE_THRESHOLDS,
  LOSS_GEMS,
  SEEDED_LEADERBOARD,
  SHOP_ITEMS,
  STARTING_GEMS,
  WIN_GEMS,
} from '../data/gameConfig';
import { PUNE_PRESETS } from '../data/puneLocations';
import {
  AuthUser,
  LeaderboardEntry,
  LeagueTier,
  MatchConfig,
  MatchResultSummary,
  PlayerStats,
  ToastMessage,
  UpgradeId,
  UserSettings,
} from '../types/game';
import { api } from '../services/api';
import { soundManager } from '../utils/sound';

const STORAGE_KEY = 'sneakout_state_v1';
const LEGACY_STORAGE_KEY = 'sneakout_state_v1';

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateString(d);
}

export function computeLevelFromXp(xp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  let level = 1;
  let remaining = Math.max(0, xp);
  let needed = 120;
  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = 120 + (level - 1) * 40;
  }
  return { level, xpIntoLevel: remaining, xpForNextLevel: needed };
}

export function computeLeagueFromWeeklyXp(weeklyXp: number): LeagueTier {
  if (weeklyXp >= LEAGUE_THRESHOLDS.Diamond.minXp) return 'Diamond';
  if (weeklyXp >= LEAGUE_THRESHOLDS.Gold.minXp) return 'Gold';
  if (weeklyXp >= LEAGUE_THRESHOLDS.Silver.minXp) return 'Silver';
  return 'Bronze';
}

interface PersistedState {
  guestId: string;
  username: string;
  onboardingCompleted: boolean;
  gems: number;
  xp: number;
  weeklyXp: number;
  streak: number;
  lastStreakDate: string | null;
  ownedUpgrades: UpgradeId[];
  unlockedAchievements: string[];
  stats: PlayerStats;
  lastMatch: MatchResultSummary | null;
  processedMatchIds: string[];
  dailyChallengeDate: string | null;
  dailyChallengeCompleted: boolean;
  settings: UserSettings;
  auth: AuthUser | null;
}

const DEFAULT_STATE: PersistedState = {
  guestId: `explorer_${Math.random().toString(36).slice(2, 8)}`,
  username: 'PuneExplorer',
  onboardingCompleted: false,
  gems: STARTING_GEMS,
  xp: 0,
  weeklyXp: 85,
  streak: 1,
  lastStreakDate: null,
  ownedUpgrades: [],
  unlockedAchievements: [],
  stats: {
    matchesPlayed: 0,
    matchesWon: 0,
    distanceWalked: 0,
    hidersTagged: 0,
    totalScans: 0,
    perfectHides: 0,
    zoneSurvivals: 0,
  },
  lastMatch: null,
  processedMatchIds: [],
  dailyChallengeDate: null,
  dailyChallengeCompleted: false,
  settings: {
    soundEnabled: true,
    hapticsEnabled: true,
    shareApproximateLocation: true,
    botSpeedMultiplier: 1,
    profilePublic: true,
  },
  auth: null,
};

function loadState(): PersistedState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      stats: { ...DEFAULT_STATE.stats, ...(parsed.stats || {}) },
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

interface GameContextValue {
  state: PersistedState;
  levelInfo: ReturnType<typeof computeLevelFromXp>;
  league: LeagueTier;
  winRate: number;
  toasts: ToastMessage[];
  activeMatchConfig: MatchConfig;
  setActiveMatchConfig: React.Dispatch<React.SetStateAction<MatchConfig>>;
  activeMatchResult: MatchResultSummary | null;
  setActiveMatchResult: React.Dispatch<React.SetStateAction<MatchResultSummary | null>>;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  completeOnboarding: () => void;
  reopenOnboarding: () => void;
  buyUpgrade: (upgradeId: UpgradeId) => { ok: boolean; message: string };
  recordMatchOutcome: (result: MatchResultSummary) => MatchResultSummary;
  updateSettings: (partial: Partial<UserSettings>) => void;
  updateUsername: (name: string) => void;
  loginUser: (email: string, password: string) => Promise<void>;
  registerUser: (username: string, email: string, password: string) => Promise<void>;
  logoutUser: () => void;
  leaderboard: LeaderboardEntry[];
  livePlayersCount: number;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [liveLeaderboard, setLiveLeaderboard] = useState<LeaderboardEntry[]>([]);

  const [activeMatchConfig, setActiveMatchConfig] = useState<MatchConfig>({
    role: 'hider',
    mode: 'simulation',
    pace: 'demo',
    arenaSize: 300,
    hiderCount: 3,
    preset: PUNE_PRESETS[0],
    botSpeedMultiplier: 1,
  });

  const [activeMatchResult, setActiveMatchResult] =
    useState<MatchResultSummary | null>(null);

  // Sync sound manager toggles
  useEffect(() => {
    soundManager.soundEnabled = state.settings.soundEnabled;
    soundManager.hapticsEnabled = state.settings.hapticsEnabled;
  }, [state.settings.soundEnabled, state.settings.hapticsEnabled]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  // Verify calendar streak on mount (never increments on refresh, only checks missed days)
  useEffect(() => {
    const today = getLocalDateString();
    const yesterday = getYesterdayDateString();
    setState((prev) => {
      if (!prev.lastStreakDate) {
        return { ...prev, lastStreakDate: today, streak: 1 };
      }
      if (
        prev.lastStreakDate !== today &&
        prev.lastStreakDate !== yesterday
      ) {
        return { ...prev, streak: 1, lastStreakDate: today };
      }
      return prev;
    });
  }, []);

  // Fetch live leaderboard from backend if available
  useEffect(() => {
    api
      .getLeaderboard(state.auth?.token)
      .then((res) => {
        if (Array.isArray(res.leaderboard)) {
          const mapped: LeaderboardEntry[] = res.leaderboard.map((u, idx) => ({
            id: String(u._id || u.id || `live-${idx}`),
            username: String(u.username || 'Player'),
            weeklyXp: Number(u.xp || 0),
            league: computeLeagueFromWeeklyXp(Number(u.xp || 0)),
            avatarColor: '#58cc02',
            isDemoSeed: false,
            isCurrentUser:
              state.auth?.username === u.username ||
              state.username === u.username,
          }));
          setLiveLeaderboard(mapped);
        }
      })
      .catch(() => {
        // Offline or backend not running — demo seeded list handles this cleanly
      });
  }, [state.auth, state.xp, state.username]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'blue') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const completeOnboarding = useCallback(() => {
    setState((prev) => ({ ...prev, onboardingCompleted: true }));
  }, []);

  const reopenOnboarding = useCallback(() => {
    setState((prev) => ({ ...prev, onboardingCompleted: false }));
  }, []);

  const buyUpgrade = useCallback(
    (upgradeId: UpgradeId): { ok: boolean; message: string } => {
      const item = SHOP_ITEMS.find((i) => i.id === upgradeId);
      if (!item) return { ok: false, message: 'Upgrade not found.' };

      if (state.ownedUpgrades.includes(upgradeId)) {
        return { ok: false, message: `${item.name} is already owned!` };
      }

      if (state.gems < item.cost) {
        return {
          ok: false,
          message: `Need ${item.cost - state.gems} more gems for ${item.name}.`,
        };
      }

      const nextGems = state.gems - item.cost;
      const nextOwned = [...state.ownedUpgrades, upgradeId];

      setState((prev) => ({
        ...prev,
        gems: prev.gems - item.cost,
        ownedUpgrades: prev.ownedUpgrades.includes(upgradeId)
          ? prev.ownedUpgrades
          : [...prev.ownedUpgrades, upgradeId],
      }));

      soundManager.play('gem');

      if (state.auth?.token) {
        api.purchaseShopItem(state.auth.token, upgradeId).catch(() => {
          // Fallback sync
          api
            .updateProfile(state.auth!.token, {
              gems: nextGems,
              ownedUpgrades: nextOwned,
            })
            .catch(() => {});
        });
      }

      return { ok: true, message: `Unlocked ${item.name}!` };
    },
    [state.gems, state.ownedUpgrades, state.auth]
  );

  const recordMatchOutcome = useCallback(
    (rawResult: MatchResultSummary): MatchResultSummary => {
      // Single-claim idempotent guard
      if (state.processedMatchIds.includes(rawResult.matchId)) {
        if (state.lastMatch && state.lastMatch.matchId === rawResult.matchId) {
          return state.lastMatch;
        }
        return { ...rawResult, claimed: true };
      }

      const today = getLocalDateString();
      const yesterday = getYesterdayDateString();
      const gemsAwarded = rawResult.won ? WIN_GEMS : LOSS_GEMS;

      // Compute progression snapshot deterministically from current state
      const previousXp = state.xp;
      const previousLevel = computeLevelFromXp(previousXp).level;
      const previousGems = state.gems;

      let nextStreak = state.streak;
      if (state.lastStreakDate === yesterday) {
        nextStreak = state.streak + 1;
      } else if (state.lastStreakDate !== today) {
        nextStreak = 1;
      }

      const nextStats: PlayerStats = {
        matchesPlayed: state.stats.matchesPlayed + 1,
        matchesWon: state.stats.matchesWon + (rawResult.won ? 1 : 0),
        distanceWalked:
          state.stats.distanceWalked + Math.round(rawResult.distanceWalked),
        hidersTagged: state.stats.hidersTagged + rawResult.hidersTagged,
        totalScans: state.stats.totalScans + rawResult.scansUsed,
        perfectHides:
          state.stats.perfectHides + (rawResult.perfectHide ? 1 : 0),
        zoneSurvivals:
          state.stats.zoneSurvivals + (rawResult.survivedZone ? 1 : 0),
      };

      const dailyBonusGems =
        state.dailyChallengeDate !== today || !state.dailyChallengeCompleted
          ? 5
          : 0;

      let achievementBonusGems = 0;
      const newlyUnlockedIds: string[] = [];
      const allUnlocked = [...state.unlockedAchievements];
      for (const ach of ACHIEVEMENTS) {
        if (allUnlocked.includes(ach.id)) continue;
        const val =
          ach.metric === 'streak' ? nextStreak : nextStats[ach.metric];
        if (val >= ach.target) {
          allUnlocked.push(ach.id);
          newlyUnlockedIds.push(ach.id);
          achievementBonusGems += ach.rewardGems;
        }
      }

      const totalGemsAdded =
        gemsAwarded + dailyBonusGems + achievementBonusGems;
      const newGems = previousGems + totalGemsAdded;
      const newXp = previousXp + rawResult.xpEarned;
      const newLevel = computeLevelFromXp(newXp).level;

      const finalResult: MatchResultSummary = {
        ...rawResult,
        gemsEarned: gemsAwarded,
        claimed: true,
        cloaksUsed: rawResult.cloaksUsed ?? 0,
        previousXp,
        newXp,
        previousLevel,
        newLevel,
        previousGems,
        newGems,
        dailyBonusGems,
        achievementBonusGems,
        newlyUnlockedAchievementIds: newlyUnlockedIds,
      };

      setState((prev) => {
        if (prev.processedMatchIds.includes(rawResult.matchId)) return prev;

        const nextWeeklyXp = prev.weeklyXp + rawResult.xpEarned;

        if (prev.auth?.token) {
          api
            .recordMatchEnd(
              {
                matchId: rawResult.matchId,
                won: rawResult.won,
                gemsAdded: totalGemsAdded,
                xpEarned: rawResult.xpEarned,
                nextLevel: newLevel,
                nextStreak,
                statsDelta: {
                  matchesPlayed: 1,
                  matchesWon: rawResult.won ? 1 : 0,
                  distanceWalked: Math.round(rawResult.distanceWalked),
                  hidersTagged: rawResult.hidersTagged,
                  totalScans: rawResult.scansUsed,
                },
                unlockedAchievements: allUnlocked,
              },
              prev.auth.token
            )
            .catch(() => {});
        }

        return {
          ...prev,
          gems: newGems,
          xp: newXp,
          weeklyXp: nextWeeklyXp,
          streak: nextStreak,
          lastStreakDate: today,
          stats: nextStats,
          unlockedAchievements: allUnlocked,
          lastMatch: finalResult,
          processedMatchIds: [
            ...prev.processedMatchIds.slice(-30),
            rawResult.matchId,
          ],
          dailyChallengeDate: today,
          dailyChallengeCompleted: true,
        };
      });

      return finalResult;
    },
    [
      state.processedMatchIds,
      state.lastMatch,
      state.xp,
      state.gems,
      state.streak,
      state.lastStreakDate,
      state.stats,
      state.dailyChallengeDate,
      state.dailyChallengeCompleted,
      state.unlockedAchievements,
    ]
  );

  const updateSettings = useCallback((partial: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  }, []);

  const updateUsername = useCallback(
    (name: string) => {
      const cleaned = name.trim().slice(0, 20);
      if (!cleaned) return;
      setState((prev) => ({ ...prev, username: cleaned }));
      if (state.auth?.token) {
        api.updateProfile(state.auth.token, { username: cleaned }).catch(() => {});
      }
    },
    [state.auth]
  );

  const loginUser = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password });
    const u = res.user;
    setState((prev) => ({
      ...prev,
      username: String(u.username || prev.username),
      gems: typeof u.gems === 'number' ? u.gems : prev.gems,
      xp: typeof u.xp === 'number' ? u.xp : prev.xp,
      weeklyXp: typeof u.xp === 'number' ? Math.max(prev.weeklyXp, u.xp) : prev.weeklyXp,
      streak: typeof u.streak === 'number' ? u.streak : prev.streak,
      ownedUpgrades: Array.isArray(u.ownedUpgrades)
        ? (u.ownedUpgrades as UpgradeId[])
        : prev.ownedUpgrades,
      auth: {
        id: String(u._id || u.id || ''),
        username: String(u.username || ''),
        email: String(u.email || email),
        token: res.token,
      },
    }));
  }, []);

  const registerUser = useCallback(
    async (username: string, email: string, password: string) => {
      const res = await api.register({ username, email, password });
      const u = res.user;
      setState((prev) => ({
        ...prev,
        username: String(u.username || username),
        auth: {
          id: String(u._id || u.id || ''),
          username: String(u.username || username),
          email: String(u.email || email),
          token: res.token,
        },
      }));
    },
    []
  );

  const logoutUser = useCallback(() => {
    setState((prev) => ({ ...prev, auth: null }));
    showToast('Signed out. Local Pune progress saved!', 'blue');
  }, [showToast]);

  const levelInfo = useMemo(() => computeLevelFromXp(state.xp), [state.xp]);
  const league = useMemo(
    () => computeLeagueFromWeeklyXp(state.weeklyXp),
    [state.weeklyXp]
  );
  const winRate = useMemo(() => {
    if (state.stats.matchesPlayed === 0) return 0;
    return Math.round(
      (state.stats.matchesWon / state.stats.matchesPlayed) * 100
    );
  }, [state.stats.matchesPlayed, state.stats.matchesWon]);

  const leaderboard = useMemo(() => {
    const currentUserEntry: LeaderboardEntry = {
      id: 'current-user',
      username: state.username,
      weeklyXp: state.weeklyXp,
      league,
      avatarColor: '#58cc02',
      isDemoSeed: false,
      isCurrentUser: true,
    };

    const combined = [...SEEDED_LEADERBOARD];
    // Merge live entries without duplicating current user
    for (const live of liveLeaderboard) {
      if (
        live.username !== currentUserEntry.username &&
        !combined.some((e) => e.username === live.username)
      ) {
        combined.push(live);
      }
    }
    combined.push(currentUserEntry);
    return combined.sort((a, b) => b.weeklyXp - a.weeklyXp);
  }, [state.username, state.weeklyXp, league, liveLeaderboard]);

  return (
    <GameContext.Provider
      value={{
        state,
        levelInfo,
        league,
        winRate,
        toasts,
        activeMatchConfig,
        setActiveMatchConfig,
        activeMatchResult,
        setActiveMatchResult,
        showToast,
        dismissToast,
        completeOnboarding,
        reopenOnboarding,
        buyUpgrade,
        recordMatchOutcome,
        updateSettings,
        updateUsername,
        loginUser,
        registerUser,
        logoutUser,
        leaderboard,
        livePlayersCount: liveLeaderboard.length,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return ctx;
}
