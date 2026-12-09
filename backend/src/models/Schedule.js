const mongoose = require('mongoose');

const scheduleSchema = new mongoose.Schema({
  busId: { type: String, required: true, unique: true },
  from: { type: String, required: true, default: 'Hossana' },
  from_am: { type: String, default: 'ሆሳና' },
  to: { type: String, required: true },
  to_am: { type: String, default: '' },
  departure: { type: String, required: true },
  arrival: { type: String, required: true },
  travelDate: { type: String, default: '' },
  busType: { type: String, default: 'Standard' },
  totalSeats: { type: Number, default: 40 },
  price: { type: Number, required: true },
  assignedDriverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedDriverName: { type: String, default: '' },
  assignedDriverPhone: { type: String, default: '' },
  status: { type: String, enum: ['Boarding', 'Available', 'Full', 'Cancelled'], default: 'Available' }
}, { timestamps: true });

module.exports = mongoose.model('Schedule', scheduleSchema);
