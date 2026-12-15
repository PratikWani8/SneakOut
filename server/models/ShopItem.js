import mongoose from 'mongoose';

const shopItemSchema = new mongoose.Schema({
  upgradeType: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, required: true },
  cost: { type: Number, required: true, min: 1 },
  upgradeValue: { type: Number, required: true },
});

export const ShopItemModel = mongoose.model('ShopItem', shopItemSchema);
