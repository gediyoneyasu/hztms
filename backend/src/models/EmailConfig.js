const mongoose = require('mongoose');

const emailConfigSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'main' },
  provider: { type: String, default: 'gmail' },
  smtpHost: { type: String, default: 'smtp.gmail.com' },
  smtpPort: { type: Number, default: 465 },
  smtpUser: { type: String, default: '' },
  smtpPass: { type: String, default: '' },
  fromName: { type: String, default: 'HZTMS Bus Terminal' },
}, { timestamps: true });

module.exports = mongoose.model('EmailConfig', emailConfigSchema);
