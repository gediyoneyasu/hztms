const mongoose = require('mongoose');

const lostItemSchema = new mongoose.Schema({
  bookingId: { type: String, default: 'DIRECT-REPORT' },
  itemName: { type: String, required: true },
  itemName_am: { type: String, default: '' },
  category: { type: String, required: true },
  description: { type: String, required: true },
  description_am: { type: String, default: '' },
  lostDate: { type: String, required: true },
  lostLocation: { type: String, required: true },
  lostLocation_am: { type: String, default: '' },
  busPlate: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  contactPhone: { type: String, required: true },
  userEmail: { type: String, required: true },
  adminNote: { type: String, default: '' },
  status: { type: String, enum: ['Reported', 'Under Review', 'Found', 'Returned', 'Rejected'], default: 'Reported' }
}, { timestamps: true });

module.exports = mongoose.model('LostItem', lostItemSchema);
