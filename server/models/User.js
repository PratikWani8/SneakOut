import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    default: '',
    trim: true,
    maxlength: 24,
  },
  usernameNormalized: {
    type: String,
    trim: true,
    lowercase: true,
    sparse: true,
    unique: true,
  },
  profileCompleted: {
    type: Boolean,
    default: false,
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
    select: false,
  },
  tokenVersion: {
    type: Number,
    default: 0,
    min: 0,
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
    select: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

userSchema.index({ xp: -1 });

export const UserModel = mongoose.model('User', userSchema);
