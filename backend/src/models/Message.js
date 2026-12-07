const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, default: '' },
  subject: { type: String, default: 'General Inquiry' },
  message: { type: String, required: true },
  status: { type: String, enum: ['Unread', 'Replied', 'Resolved'], default: 'Unread' },
  adminResponse: { type: String, default: '' },
  repliedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Message', messageSchema);
