import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../env.js';
import { isMongoConnected, memoryStore } from '../db.js';
import { UserModel } from '../models/User.js';

export const AUTH_COOKIE_NAME = 'sneakout_token';

// Bounded in-memory JTI revocation list with expiry pruning
const revokedJtis = new Map(); // jti -> expiresAtMs

function pruneRevokedJtis() {
  const now = Date.now();
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) revokedJtis.delete(jti);
  }
}

export function revokeToken(decoded) {
  if (!decoded || typeof decoded.jti !== 'string') return;
  const expMs =
    typeof decoded.exp === 'number'
      ? decoded.exp * 1000
      : Date.now() + 7 * 24 * 60 * 60 * 1000;
  revokedJtis.set(decoded.jti, expMs);
  if (revokedJtis.size > 5000) pruneRevokedJtis();
}

export function isTokenRevoked(jti) {
  if (typeof jti !== 'string') return false;
  const exp = revokedJtis.get(jti);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedJtis.delete(jti);
    return false;
  }
  return true;
}

export function parseCookieHeader(cookieHeader) {
  const out = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function extractTokenFromHeaders(headers = {}) {
  const authHeader = headers.authorization || headers.Authorization || '';
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookieHeader(headers.cookie || headers.Cookie || '');
  return cookies[AUTH_COOKIE_NAME] || null;
}

export function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.IS_PRODUCTION,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.IS_PRODUCTION,
    path: '/',
  });
}

export function signToken(payload) {
  const jti = crypto.randomUUID();
  return jwt.sign(
    { ...payload, tv: typeof payload.tv === 'number' ? payload.tv : 0 },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: env.JWT_EXPIRES_IN,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      jwtid: jti,
    }
  );
}

export function verifyToken(token) {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
  if (isTokenRevoked(decoded.jti)) {
    throw new Error('Token has been revoked.');
  }
  return decoded;
}

async function isTokenVersionCurrent(decoded) {
  if (!decoded?.userId) return false;
  const user = isMongoConnected
    ? await UserModel.findById(decoded.userId).select('tokenVersion').catch(() => null)
    : memoryStore.users.get(decoded.userId);
  if (!user) return false;
  const dbVersion = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
  const tokVersion = typeof decoded.tv === 'number' ? decoded.tv : 0;
  return dbVersion === tokVersion;
}

export async function requireAuth(req, res, next) {
  const token = extractTokenFromHeaders(req.headers);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const decoded = verifyToken(token);
    const validVersion = await isTokenVersionCurrent(decoded);
    if (!validVersion) {
      return res.status(401).json({ error: 'Session expired or invalid token.' });
    }
    req.auth = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token.' });
  }
}

export async function optionalAuth(req, _res, next) {
  const token = extractTokenFromHeaders(req.headers);
  if (token) {
    try {
      const decoded = verifyToken(token);
      const validVersion = await isTokenVersionCurrent(decoded);
      req.auth = validVersion ? decoded : null;
    } catch {
      req.auth = null;
    }
  } else {
    req.auth = null;
  }
  next();
}
