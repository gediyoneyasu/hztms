const mongoose = require('mongoose');

const scheduleDocumentSchema = new mongoose.Schema({
  title_en: { type: String, required: true },
  title_am: { type: String, default: '' },
  description_en: { type: String, default: '' },
  description_am: { type: String, default: '' },
  category: { type: String, default: 'Daily Schedule' },
  effectiveDate: { type: String, default: '' },
  fileUrl: { type: String, required: true },
  fileName: { type: String, default: 'schedule-file' },
  fileType: { type: String, enum: ['image', 'pdf', 'document'], default: 'document' },
  mimeType: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('ScheduleDocument', scheduleDocumentSchema);
