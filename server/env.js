import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';

let jwtSecret = process.env.JWT_SECRET;
const WEAK_PLACEHOLDERS = new Set([
  'replace_with_a_strong_random_secret',
  'secret',
  'changeme',
  'jwt_secret',
  'dev-secret',
]);

if (
  !jwtSecret ||
  WEAK_PLACEHOLDERS.has(jwtSecret.trim().toLowerCase()) ||
  (IS_PRODUCTION && jwtSecret.trim().length < 32)
) {
  if (IS_PRODUCTION) {
    throw new Error(
      '[Security] Fatal: JWT_SECRET must be set to a strong secret (>= 32 chars) in production.'
    );
  }
  jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn(
    '[Security] JWT_SECRET not set (or placeholder) in server/.env — generated ephemeral runtime secret for development.'
  );
}

const corsOriginsRaw = process.env.CORS_ORIGIN || 'http://localhost:5173';
const corsOrigins = corsOriginsRaw
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

if (corsOrigins.includes('*')) {
  throw new Error(
    '[Security] Fatal: Wildcard CORS_ORIGIN (*) is forbidden with credentialed requests.'
  );
}

export const env = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV,
  IS_PRODUCTION,
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sneakout',
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  JWT_ISSUER: process.env.JWT_ISSUER || 'sneakout-api',
  JWT_AUDIENCE: process.env.JWT_AUDIENCE || 'sneakout-client',
  CORS_ORIGINS: corsOrigins,
  RATE_LIMIT_WINDOW_MS: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  RATE_LIMIT_MAX: Number(process.env.RATE_LIMIT_MAX || 120),
  AUTH_RATE_LIMIT_MAX: Number(process.env.AUTH_RATE_LIMIT_MAX || 15),
  MAX_GPS_SPEED_MPS: Number(process.env.MAX_GPS_SPEED_MPS || 55),
  GPS_MAX_ACCURACY_M: Number(process.env.GPS_MAX_ACCURACY_M || 150),
  GPS_MIN_UPDATE_INTERVAL_MS: Number(process.env.GPS_MIN_UPDATE_INTERVAL_MS || 80),
  MATCH_RETENTION_MS: Number(process.env.MATCH_RETENTION_MS || 10 * 60 * 1000),
  ALLOW_GUEST_SOCKETS:
    process.env.ALLOW_GUEST_SOCKETS !== undefined
      ? process.env.ALLOW_GUEST_SOCKETS === 'true'
      : !IS_PRODUCTION,
  ALLOW_MEMORY_DB_FALLBACK:
    process.env.ALLOW_MEMORY_DB_FALLBACK !== undefined
      ? process.env.ALLOW_MEMORY_DB_FALLBACK === 'true'
      : !IS_PRODUCTION,
};
