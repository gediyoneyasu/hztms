const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipientRole: { type: String, enum: ['User', 'Admin', 'All'], default: 'All' },
  recipientEmail: { type: String, default: '' },
  type: {
    type: String,
    enum: ['booking', 'complaint', 'lost_found', 'announcement', 'contact', 'schedule', 'user', 'system'],
    default: 'system'
  },
  title_en: { type: String, required: true },
  title_am: { type: String, default: '' },
  message_en: { type: String, required: true },
  message_am: { type: String, default: '' },
  status: { type: String, enum: ['info', 'success', 'warning', 'rejected'], default: 'info' },
  relatedId: { type: String, default: '' },
  link: { type: String, default: '' },
  adminTab: { type: String, default: '' },
  isRead: { type: Boolean, default: false },
  readBy: [{ type: String }]
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);
