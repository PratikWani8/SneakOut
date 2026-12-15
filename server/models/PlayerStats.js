import mongoose from 'mongoose';

const playerStatsSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  },
  matchesPlayed: { type: Number, default: 0, min: 0 },
  matchesWon: { type: Number, default: 0, min: 0 },
  distanceWalked: { type: Number, default: 0, min: 0 },
  hidersTagged: { type: Number, default: 0, min: 0 },
  totalScans: { type: Number, default: 0, min: 0 },
  winRate: { type: Number, default: 0, min: 0, max: 100 },
});

export const PlayerStatsModel = mongoose.model('PlayerStats', playerStatsSchema);
