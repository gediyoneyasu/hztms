const mongoose = require('mongoose');

const tripIncidentSchema = new mongoose.Schema({
  incidentCode: { type: String, required: true, unique: true },
  tripAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'TripAssignment' },
  scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule' },
  tripNumber: { type: String, default: '' },
  busId: { type: String, default: '' },
  routeLabel: { type: String, default: '' },
  incidentDate: { type: String, default: '' },
  evidenceUrl: { type: String, default: '' },
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  driverName: { type: String, required: true },
  driverEmail: { type: String, required: true, lowercase: true, trim: true },
  category: {
    type: String,
    enum: [
      'Bus / Vehicle Problem',
      'Accident / Emergency',
      'Trip Delay',
      'Passenger-Related Problem',
      'Other Operational Incident',
    ],
    required: true,
  },
  severity: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Critical'],
    default: 'Medium',
  },
  location: { type: String, default: '' },
  description: { type: String, required: true },
  status: {
    type: String,
    enum: ['Reported', 'Under Review', 'Resolved'],
    default: 'Reported',
  },
  adminNote: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('TripIncident', tripIncidentSchema);
