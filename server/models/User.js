import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 24,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
  },
  gems: {
    type: Number,
    default: 100,
    min: 0,
  },
  xp: {
    type: Number,
    default: 0,
    min: 0,
  },
  level: {
    type: Number,
    default: 1,
    min: 1,
  },
  streak: {
    type: Number,
    default: 1,
    min: 0,
  },
  ownedUpgrades: {
    type: [String],
    default: [],
  },
  achievements: {
    type: [String],
    default: [],
  },
  claimedMatchIds: {
    type: [String],
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

userSchema.index({ xp: -1 });

export const UserModel = mongoose.model('User', userSchema);
