const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  username: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ['Passenger', 'Driver', 'TicketOfficer', 'LostFoundOfficer', 'ComplaintOfficer', 'Admin'],
    default: 'Passenger'
  },
  phone: { type: String, default: '' },
  licenseNumber: { type: String, default: '' },
  address: { type: String, default: '' },
  assignedBusId: { type: String, default: '' },
  assignedRoute: { type: String, default: '' },
  status: {
    type: String,
    enum: ['PendingVerification', 'PendingReview', 'Active', 'Suspended', 'Blocked'],
    default: 'Active'
  },
  isVerified: { type: Boolean, default: true },
  verificationToken: { type: String, default: '' },
  verificationExpires: { type: Date },
  verificationLastSentAt: { type: Date },
  verificationAttempts: { type: Number, default: 0 },
  passwordResetToken: { type: String, default: '' },
  passwordResetExpires: { type: Date },
  googleId: { type: String, default: '' },
  authProvider: { type: String, enum: ['local', 'google'], default: 'local' },
  isBlocked: { type: Boolean, default: false },
  blockedReason: { type: String, default: '' },
  blockedAt: { type: Date },
  blockedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  mustChangePassword: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
