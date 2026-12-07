const multer = require('multer');

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (!file.mimetype.startsWith('image/')) {
      callback(new Error('Only image files are allowed'));
      return;
    }
    callback(null, true);
  },
});

const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (file.mimetype.startsWith('image/') || ALLOWED_DOC_MIMES.has(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(new Error('Only images, PDF, Word, Excel, CSV, or TXT files are allowed'));
  },
});

module.exports = upload;
module.exports.uploadDocument = uploadDocument;
