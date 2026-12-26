import crypto from 'crypto';

export const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'letmein123',
  'welcome123',
  'admin123',
  'iloveyou',
  'sneakout',
  'sneakout123',
  'abc12345',
  'monkey123',
  'dragon123',
]);

export const VALID_MATCH_PHASES = [
  'HIDER_SCATTER',
  'SEEKER_RELEASE',
  'ACTIVE_SEARCH',
  'ZONE_SHRINKING',
  'FINAL_CIRCLE',
  'MATCH_COMPLETE',
];

const PHASE_ORDER = {
  HIDER_SCATTER: 0,
  SEEKER_RELEASE: 1,
  ACTIVE_SEARCH: 2,
  ZONE_SHRINKING: 3,
  FINAL_CIRCLE: 4,
  MATCH_COMPLETE: 5,
};

// Authoritative server-side achievement allowlist (mirrors client/src/data/gameConfig.ts)
export const ALLOWED_ACHIEVEMENTS = new Map([
  ['first_escape', { id: 'first_escape', rewardGems: 5 }],
  ['first_tag', { id: 'first_tag', rewardGems: 5 }],
  ['tag_10_hiders', { id: 'tag_10_hiders', rewardGems: 15 }],
  ['perfect_hide', { id: 'perfect_hide', rewardGems: 10 }],
  ['explorer', { id: 'explorer', rewardGems: 10 }],
  ['five_day_streak', { id: 'five_day_streak', rewardGems: 15 }],
  ['zone_survivor', { id: 'zone_survivor', rewardGems: 10 }],
]);

export const OBJECT_ID_RE = /^[a-fA-F0-9]{24}$/;
export const SAFE_ID_RE = /^[A-Za-z0-9_-]{3,80}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PLAYER_NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidSafeId(id) {
  return typeof id === 'string' && SAFE_ID_RE.test(id);
}

export function isValidObjectId(id) {
  return typeof id === 'string' && OBJECT_ID_RE.test(id);
}

/**
 * Recursively strips MongoDB operator keys (`$...`, keys containing `.`)
 * and prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
 */
export function sanitizeNoSql(value, depth = 0) {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSql(item, depth + 1));
  }
  const clean = {};
  for (const key of Object.keys(value)) {
    if (
      key.startsWith('$') ||
      key.includes('.') ||
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      continue;
    }
    clean[key] = sanitizeNoSql(value[key], depth + 1);
  }
  return clean;
}

export function sanitizeNoSqlMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeNoSql(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const cleaned = sanitizeNoSql(req.query);
    for (const key of Object.keys(req.query)) {
      if (!(key in cleaned)) {
        delete req.query[key];
      }
    }
    Object.assign(req.query, cleaned);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeNoSql(req.params);
  }
  next();
}

export function validatePasswordStrength(password) {
  if (typeof password !== 'string') {
    return { ok: false, error: 'Password is required.' };
  }
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password must be at most 128 characters.' };
  }
  const lower = password.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    return {
      ok: false,
      error: 'This password is too common. Please choose a stronger password.',
    };
  }
  if (/^(.)\1+$/.test(password)) {
    return {
      ok: false,
      error: 'Password cannot consist of a single repeated character.',
    };
  }
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password);
  if (!hasLetter || !hasDigitOrSymbol) {
    return {
      ok: false,
      error: 'Password must include both letters and at least one number or symbol.',
    };
  }
  return { ok: true };
}

export function isValidCoordinate(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function isValidGpsAccuracy(accuracy, maxAccuracyM = 150) {
  if (accuracy === undefined || accuracy === null) return true;
  return (
    typeof accuracy === 'number' &&
    Number.isFinite(accuracy) &&
    accuracy >= 0 &&
    accuracy <= maxAccuracyM
  );
}

export function isValidPhaseTransition(currentPhase, nextPhase) {
  if (!VALID_MATCH_PHASES.includes(nextPhase)) return false;
  if (currentPhase === nextPhase) return true;
  const curIdx = PHASE_ORDER[currentPhase];
  const nextIdx = PHASE_ORDER[nextPhase];
  if (curIdx === undefined || nextIdx === undefined) return false;
  // Allow forward progression or jumping directly to MATCH_COMPLETE
  return nextIdx === curIdx + 1 || nextPhase === 'MATCH_COMPLETE';
}

export function computeSafeLevelFromXp(xp) {
  let level = 1;
  let remaining = Math.max(0, Number(xp) || 0);
  let needed = 120;
  while (remaining >= needed && level < 500) {
    remaining -= needed;
    level += 1;
    needed = 120 + (level - 1) * 40;
  }
  return level;
}

/**
 * Per-socket, per-event sliding-window rate limiter to prevent flooding.
 */
export function createSocketRateLimiter() {
  const buckets = new Map(); // `${socketId}:${event}` -> { count, resetAt }

  return {
    allow(socketId, event, maxEvents, windowMs) {
      const now = Date.now();
      const key = `${socketId}:${event}`;
      let entry = buckets.get(key);
      if (!entry || now >= entry.resetAt) {
        entry = { count: 0, resetAt: now + windowMs };
        buckets.set(key, entry);
      }
      entry.count += 1;
      return entry.count <= maxEvents;
    },
    clearSocket(socketId) {
      const prefix = `${socketId}:`;
      for (const key of buckets.keys()) {
        if (key.startsWith(prefix)) {
          buckets.delete(key);
        }
      }
    },
    get size() {
      return buckets.size;
    },
  };
}

export function redactMongoUri(uri) {
  if (typeof uri !== 'string') return '[unknown]';
  return uri.replace(/\/\/([^:/?#]+):([^@/?#]+)@/, '//***:***@');
}

export function generateRequestId() {
  return crypto.randomBytes(6).toString('hex');
}
