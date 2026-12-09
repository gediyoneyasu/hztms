const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  ticketCode: { type: String, required: true, unique: true },
  scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  passengerName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  userEmail: { type: String, default: 'guest@example.com', lowercase: true, trim: true },
  seats: { type: Number, required: true, default: 1 },
  seatLabels: [{ type: String }],
  travelDate: { type: String, default: '' },
  paymentMethod: { type: String, default: 'Telebirr' },
  paymentStatus: { type: String, enum: ['Pending', 'Paid', 'Refunded'], default: 'Pending' },
  paymentReference: { type: String, default: '' },
  totalPrice: { type: Number, default: 0 },
  bookingType: { type: String, enum: ['Online', 'Walk-in'], default: 'Online' },
  servedBy: { type: String, default: '' },
  status: { type: String, enum: ['Pending', 'Confirmed', 'Cancelled'], default: 'Pending' },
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

module.exports = mongoose.model('Booking', bookingSchema);
