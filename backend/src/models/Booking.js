const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  ticketCode: { type: String },
  transactionId: { type: String, default: '' },
  scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  passengerName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  userEmail: { type: String, default: 'guest@example.com', lowercase: true, trim: true },
  seats: { type: Number, required: true, default: 1 },
  seatLabels: [{ type: String }],
  travelDate: { type: String, default: '' },
  paymentMethod: { type: String, default: 'Chapa' },
  paymentStatus: { type: String, enum: ['Pending', 'Paid', 'Failed', 'Cancelled', 'Refunded'], default: 'Pending' },
  paymentReference: { type: String, default: '', index: true },
  chapaReference: { type: String, default: '' },
  chapaStatus: { type: String, enum: ['', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED'], default: '' },
  processorReference: { type: String, default: '' },
  idempotencyKey: { type: String, default: '' },
  currency: { type: String, default: 'ETB' },
  expectedAmountMinor: { type: Number, default: 0 },
  checkoutUrl: { type: String, default: '' },
  paidAt: { type: Date },
  qrCodeData: { type: String, default: '' },
  totalPrice: { type: Number, default: 0 },
  bookingType: { type: String, enum: ['Online', 'Walk-in'], default: 'Online' },
  servedBy: { type: String, default: '' },
  status: { type: String, enum: ['Pending', 'Confirmed', 'Cancelled'], default: 'Pending' },
  archiveStatus: { type: String, enum: ['Active', 'Quarantined'], default: 'Active', index: true },
  quarantinedAt: { type: Date },
  quarantinedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  quarantineBackupId: { type: mongoose.Schema.Types.ObjectId, ref: 'BookingBackup' },
  graceExpiresAt: { type: Date },
  isUsed: { type: Boolean, default: false },
  usedAt: { type: Date },
  verifiedByDriverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  verifiedByDriverName: { type: String, default: '' },
  scanHistory: [
    {
      scannedAt: { type: Date, default: Date.now },
      driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      driverName: { type: String, default: '' },
      result: { type: String, default: '' },
      reason: { type: String, default: '' }
    }
  ],
  auditLog: [
    {
      action: { type: String },
      byName: { type: String },
      byEmail: { type: String },
      byRole: { type: String },
      note: { type: String },
      at: { type: Date, default: Date.now }
    }
  ]
}, { timestamps: true });

bookingSchema.index(
  { ticketCode: 1 },
  { unique: true, partialFilterExpression: { ticketCode: { $type: 'string' } } }
);

module.exports = mongoose.model('Booking', bookingSchema);
