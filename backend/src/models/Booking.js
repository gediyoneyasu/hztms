const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  ticketCode: { type: String, required: true, unique: true },
  scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', required: true },
  passengerName: { type: String, required: true },
  phone: { type: String, required: true },
  userEmail: { type: String, default: 'guest@example.com' },
  seats: { type: Number, required: true, default: 1 },
  seatLabels: [{ type: String }],
  travelDate: { type: String, default: '' },
  paymentMethod: { type: String, default: 'Telebirr' },
  totalPrice: { type: Number, default: 0 },
  bookingType: { type: String, enum: ['Online', 'Walk-in'], default: 'Online' },
  servedBy: { type: String, default: '' },
  status: { type: String, enum: ['Pending', 'Confirmed', 'Cancelled'], default: 'Pending' }
}, { timestamps: true });

module.exports = mongoose.model('Booking', bookingSchema);
