const mongoose = require('mongoose');

const tripAssignmentSchema = new mongoose.Schema({
  tripId: { type: String, required: true, unique: true },
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  driverName: { type: String, default: '' },
  driverEmail: { type: String, default: '' },
  departureLocation: { type: String, required: true, trim: true },
  destination: { type: String, required: true, trim: true },
  travelDate: { type: String, required: true, trim: true },
  departureTime: { type: String, required: true, trim: true },
  busNumber: { type: String, required: true, trim: true },
  busType: { type: String, default: 'Standard', trim: true },
  passengerCount: { type: Number, required: true, min: 1, default: 1 },
  instructions: { type: String, default: '', trim: true },
  driverResponse: {
    type: String,
    enum: ['Pending', 'Accepted', 'Declined'],
    default: 'Pending',
  },
  declineReason: { type: String, default: '', trim: true },
  respondedAt: { type: Date },
  status: {
    type: String,
    enum: ['Pending Acceptance', 'Accepted', 'Declined', 'Active', 'Completed', 'Cancelled'],
    default: 'Pending Acceptance',
  },
  departureConfirmedAt: { type: Date },
  arrivalConfirmedAt: { type: Date },
  completedAt: { type: Date },
  assignedBy: { type: String, default: 'Admin' },
}, { timestamps: true });

module.exports = mongoose.model('TripAssignment', tripAssignmentSchema);
