const mongoose = require('mongoose');

const foundItemSchema = new mongoose.Schema({
  itemName: { type: String, required: true },
  itemName_am: { type: String, default: '' },
  category: { type: String, required: true },
  description: { type: String, required: true },
  description_am: { type: String, default: '' },
  foundDate: { type: String, required: true },
  foundLocation: { type: String, required: true },
  foundLocation_am: { type: String, default: '' },
  busPlate: { type: String, default: '' },
  foundBy: { type: String, required: true },
  contactPhone: { type: String, required: true },
  imageUrl: { type: String, default: '' },
  postedByRole: { type: String, enum: ['User', 'Admin'], default: 'User' },
  claimedBy: { type: String, default: '' },
  claimPhone: { type: String, default: '' },
  claimNote: { type: String, default: '' },
  isPublished: { type: Boolean, default: false },
  status: { type: String, enum: ['Reported', 'Published', 'Claim Pending', 'Returned', 'Rejected', 'Unclaimed'], default: 'Reported' }
}, { timestamps: true });

module.exports = mongoose.model('FoundItem', foundItemSchema);
