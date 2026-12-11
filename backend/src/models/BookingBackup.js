const mongoose = require('mongoose');

const bookingBackupSchema = new mongoose.Schema({
  filename: { type: String, required: true, unique: true },
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  adminEmail: { type: String, default: '' },
  filters: {
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    bookingStatus: { type: String, default: '' },
    paymentStatus: { type: String, default: '' },
    passenger: { type: String, default: '' },
    trip: { type: String, default: '' },
  },
  recordIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Booking' }],
  recordCount: { type: Number, required: true, default: 0 },
  fileSizeBytes: { type: Number, required: true, default: 0 },
  filePath: { type: String, default: '' },
  fileData: { type: Buffer },
  sha256: { type: String, default: '' },
  dateRangeStart: { type: String, default: '' },
  dateRangeEnd: { type: String, default: '' },
  verifiedAt: { type: Date },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedByEmail: { type: String, default: '' },
  approvedAt: { type: Date },
  quarantinedAt: { type: Date },
  gracePeriodDays: { type: Number, default: 7 },
  cleanupStage: { type: String, enum: ['Exported', 'Quarantined', 'PermanentlyDeleted'], default: 'Exported' },
  status: { type: String, enum: ['Valid', 'Expired', 'Deleted'], default: 'Valid' },
  deletedRecordsAt: { type: Date },
  deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('BookingBackup', bookingBackupSchema);
