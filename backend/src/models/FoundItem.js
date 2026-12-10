const mongoose = require('mongoose');

const foundItemSchema = new mongoose.Schema({
  bookingId: { type: String, default: '' },
  transactionId: { type: String, default: '' },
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
  userEmail: { type: String, default: '' },
  contactPhone: { type: String, required: true },
  imageUrl: { type: String, default: '' },
  postedByRole: {
    type: String,
    enum: ['Passenger', 'Guest', 'User', 'Driver', 'TicketOfficer', 'LostFoundOfficer', 'ComplaintOfficer', 'Admin'],
    default: 'Passenger'
  },
  reportCategory: { type: String, enum: ['Passenger', 'Guest', 'Employee'], default: 'Guest' },
  assignedOfficerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedOfficerName: { type: String, default: '' },
  matchedLostItemId: { type: mongoose.Schema.Types.ObjectId, ref: 'LostItem' },
  claimedBy: { type: String, default: '' },
  claimPhone: { type: String, default: '' },
  claimTransactionId: { type: String, default: '' },
  claimNote: { type: String, default: '' },
  verificationNote: { type: String, default: '' },
  isPublished: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['Reported', 'Published', 'Under Verification', 'Matched', 'Claim Pending', 'Returned', 'Closed', 'Rejected', 'Unclaimed'],
    default: 'Reported'
  }
}, { timestamps: true });

module.exports = mongoose.model('FoundItem', foundItemSchema);
