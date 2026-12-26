import mongoose from 'mongoose';
import { env } from './env.js';
import { ShopItemModel } from './models/ShopItem.js';
import { redactMongoUri } from './security/validators.js';

export const DEFAULT_SHOP_ITEMS = [
  {
    upgradeType: 'cloak_plus',
    name: 'Cloak Plus',
    description: 'Stay invisible for longer (12s instead of 8s).',
    cost: 50,
    upgradeValue: 12,
  },
  {
    upgradeType: 'long_range_scanner',
    name: 'Long Range Scanner',
    description: 'Expand scan radius from 260m to 400m.',
    cost: 60,
    upgradeValue: 400,
  },
  {
    upgradeType: 'quick_recharge',
    name: 'Quick Recharge',
    description: 'Reduces scan cooldown from 12s to 7s.',
    cost: 40,
    upgradeValue: 7,
  },
  {
    upgradeType: 'zone_shield',
    name: 'Zone Shield',
    description: 'Adds temporary protection from zone pressure.',
    cost: 45,
    upgradeValue: 7,
  },
];

// In-memory store strictly for local development when ALLOW_MEMORY_DB_FALLBACK=true
export const memoryStore = {
  users: new Map(), // id -> user object
  usersByEmail: new Map(), // email -> id
  usersByUsername: new Map(), // normalizedUsername -> id
  statsByUser: new Map(), // userId -> stats object
  rooms: new Map(), // roomId -> room object
  roomCodeIndex: new Map(), // roomCode -> roomId
  matches: new Map(), // matchId -> match object
  shopItems: [...DEFAULT_SHOP_ITEMS],
};

export let isMongoConnected = false;

export async function connectDatabase(options = {}) {
  const {
    nodeEnv = env.NODE_ENV,
    allowMemoryFallback = env.ALLOW_MEMORY_DB_FALLBACK,
    uri = env.MONGODB_URI,
  } = options;

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 2000,
      autoIndex: nodeEnv !== 'production',
    });
    isMongoConnected = true;
    console.log('[DB] Connected to MongoDB:', redactMongoUri(uri));

    // Seed shop items idempotently
    for (const item of DEFAULT_SHOP_ITEMS) {
      await ShopItemModel.updateOne(
        { upgradeType: item.upgradeType },
        { $setOnInsert: item },
        { upsert: true }
      );
    }
  } catch (err) {
    isMongoConnected = false;
    if (nodeEnv === 'production' && !allowMemoryFallback) {
      throw new Error(
        `[DB] Fatal: MongoDB connection failed in production. Refusing insecure in-memory fallback. (${err.message})`
      );
    }
    if (!allowMemoryFallback) {
      throw new Error(`[DB] Fatal: MongoDB unavailable and fallback disabled. (${err.message})`);
    }
    console.warn(
      '[DB] MongoDB unavailable in development — running with in-memory fallback store:',
      err.message
    );
  }
}
