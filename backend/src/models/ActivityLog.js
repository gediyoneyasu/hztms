const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userEmail: { type: String, lowercase: true, trim: true, index: true },
  userRole: { type: String, default: 'Passenger' },
  category: {
    type: String,
    enum: ['Ticket', 'Trip', 'Scan', 'Complaint', 'Incident', 'LostFound', 'Message', 'Profile', 'System', 'UserManagement', 'Archive'],
    default: 'System',
  },
  actionTitle_en: { type: String, required: true },
  actionTitle_am: { type: String, default: '' },
  details_en: { type: String, default: '' },
  details_am: { type: String, default: '' },
  status: { type: String, default: 'Completed' },
  relatedId: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
