const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || data.message || 'Request failed', res.status);
  }
  return data as T;
}

export const api = {
  health: () => request<{ ok: boolean; dbMode: string }>('/health'),

  register: (payload: { email: string; password: string }) =>
    request<{ token: string; user: Record<string, unknown> }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{
      token: string;
      user: Record<string, unknown>;
      stats?: Record<string, unknown> | null;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: (token?: string | null) =>
    request<{ ok: boolean }>(
      '/auth/logout',
      { method: 'POST' },
      token
    ),

  me: (token: string) =>
    request<{ user: Record<string, unknown>; stats: Record<string, unknown> }>(
      '/auth/me',
      {},
      token
    ),

  checkUsername: (username: string, token?: string | null) =>
    request<{
      available: boolean;
      reason?: string;
      cleanUsername?: string;
      suggestions?: string[];
    }>(
      '/player/check-username',
      {
        method: 'POST',
        body: JSON.stringify({ username }),
      },
      token
    ),

  updateProfile: (
    token: string,
    payload: Partial<{
      username: string;
      gems: number;
      xp: number;
      level: number;
      streak: number;
      ownedUpgrades: string[];
      achievements: string[];
    }>
  ) =>
    request<{ user: Record<string, unknown> }>(
      '/player/profile',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token
    ),

  deleteAccount: (token: string) =>
    request<{ ok: boolean; message?: string }>(
      '/player/account',
      { method: 'DELETE' },
      token
    ),

  purchaseShopItem: (token: string, upgradeId: string) =>
    request<{ gems: number; ownedUpgrades: string[] }>(
      '/shop/purchase',
      {
        method: 'POST',
        body: JSON.stringify({ upgradeId }),
      },
      token
    ),

  getLeaderboard: (token?: string | null) =>
    request<{ leaderboard: Array<Record<string, unknown>> }>(
      '/leaderboard',
      {},
      token
    ),

  createRoom: (
    payload: {
      username: string;
      playerId: string;
      settings: Record<string, unknown>;
    },
    token?: string | null
  ) =>
    request<{ room: Record<string, unknown> }>(
      '/rooms',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  joinRoom: (
    payload: { roomCode: string; username: string; playerId: string },
    token?: string | null
  ) =>
    request<{ room: Record<string, unknown> }>(
      '/rooms/join',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  getRoom: (roomId: string) =>
    request<{ room: Record<string, unknown> }>(`/rooms/${roomId}`),

  leaveRoom: (roomId: string, playerId: string) =>
    request<{ ok: boolean }>(`/rooms/${roomId}/leave`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),

  recordMatchEnd: (
    payload: Record<string, unknown>,
    token?: string | null
  ) =>
    request<{ ok: boolean; user?: Record<string, unknown> }>(
      '/matches/client-complete',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),
};
