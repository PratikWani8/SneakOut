import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema({
  roomId: { type: String, default: null },
  players: { type: [mongoose.Schema.Types.Mixed], default: [] },
  roles: { type: mongoose.Schema.Types.Mixed, default: {} },
  gameMode: { type: String, enum: ['simulation', 'gps'], default: 'simulation' },
  gamePhase: { type: String, default: 'HIDER_SCATTER' },
  zoneRadius: { type: Number, default: 300 },
  matchStatus: {
    type: String,
    enum: ['pending', 'active', 'paused', 'completed'],
    default: 'pending',
  },
  startTime: { type: Date, default: Date.now },
  endTime: { type: Date, default: null },
  results: { type: mongoose.Schema.Types.Mixed, default: null },
});

matchSchema.index({ roomId: 1 });

export const MatchModel = mongoose.model('Match', matchSchema);
