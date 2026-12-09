const mongoose = require('mongoose');

const driverInvitationSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, default: '' },
  licenseNumber: { type: String, required: true, trim: true },
  address: { type: String, default: '' },
  assignedBusId: { type: String, default: '' },
  assignedRoute: { type: String, default: '' },
  token: { type: String, required: true, unique: true },
  status: {
    type: String,
    enum: ['Invited', 'Approved', 'RejectedReview', 'Rejected'],
    default: 'Invited'
  },
  submittedData: {
    fullName: { type: String, default: '' },
    username: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    licenseNumber: { type: String, default: '' },
    address: { type: String, default: '' },
    passwordHash: { type: String, default: '' }
  },
  mismatchReason: { type: String, default: '' },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  expiresAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('DriverInvitation', driverInvitationSchema);
