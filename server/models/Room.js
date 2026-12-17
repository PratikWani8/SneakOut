// Private Team Rooms
import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
  },
  hostId: { type: String, required: true },
  players: [
    {
      id: String,
      username: String,
      role: { type: String, default: 'random' },
      ready: { type: Boolean, default: false },
      isHost: { type: Boolean, default: false },
      avatarColor: { type: String, default: '#58cc02' },
    },
  ],
  settings: {
    arenaSize: { type: Number, default: 300 },
    pace: { type: String, default: 'demo' },
    mode: { type: String, default: 'simulation' },
    presetId: { type: String, default: 'shivajinagar' },
    teamSize: { type: Number, default: 6 },
    includeBots: { type: Boolean, default: true },
  },
  status: {
    type: String,
    enum: ['waiting', 'in_match', 'closed'],
    default: 'waiting',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export const RoomModel = mongoose.model('Room', roomSchema);
