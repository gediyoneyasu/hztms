const mongoose = require('mongoose');

const lostItemSchema = new mongoose.Schema({
  bookingId: { type: String, default: 'DIRECT-REPORT' },
  transactionId: { type: String, default: '' },
  reporterName: { type: String, default: '' },
  reporterRole: { type: String, default: 'Passenger' },
  reportCategory: { type: String, enum: ['Passenger', 'Guest', 'Employee'], default: 'Passenger' },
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
  userEmail: { type: String, required: true, lowercase: true, trim: true },
  assignedOfficerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedOfficerName: { type: String, default: '' },
  matchedFoundItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoundItem' },
  adminNote: { type: String, default: '' },
  status: {
    type: String,
    enum: ['Reported', 'Under Review', 'Under Verification', 'Found', 'Matched', 'Returned', 'Closed', 'Rejected'],
    default: 'Reported'
  }
}, { timestamps: true });

module.exports = mongoose.model('LostItem', lostItemSchema);
