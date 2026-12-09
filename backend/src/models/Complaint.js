const mongoose = require('mongoose');

const complaintSchema = new mongoose.Schema({
  complaintId: { type: String, required: true, unique: true },
  bookingId: { type: String, default: 'GENERAL' },
  reporterName: { type: String, default: '' },
  reporterRole: { type: String, enum: ['Passenger', 'Driver', 'Staff', 'Admin'], default: 'Passenger' },
  category: { type: String, required: true },
  subject: { type: String, required: true },
  description: { type: String, required: true },
  travelDate: { type: String, default: '' },
  busPlate: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  contactPhone: { type: String, required: true },
  userEmail: { type: String, required: true, lowercase: true, trim: true },
  status: {
    type: String,
    enum: ['New', 'Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected', 'Escalated'],
    default: 'New'
  },
  priority: { type: String, enum: ['Low', 'Normal', 'High', 'Urgent'], default: 'Normal' },
  assignedDepartment: { type: String, default: '' },
  assignedToId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedToName: { type: String, default: '' },
  investigationNotes: { type: String, default: '' },
  adminResponse: { type: String, default: '' },
  escalatedToAdmin: { type: Boolean, default: false },
  escalationReason: { type: String, default: '' },
  activityLog: [
    {
      action: { type: String },
      byName: { type: String },
      byRole: { type: String },
      note: { type: String },
      at: { type: Date, default: Date.now }
    }
  ]
}, { timestamps: true });

module.exports = mongoose.model('Complaint', complaintSchema);
