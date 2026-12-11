const express = require('express');
const router = express.Router();
const {
  createBooking,
  initializeChapaPayment,
  verifyChapaPayment,
  cancelChapaPayment,
  chapaCallback,
  getChapaMethodsDiagnostic,
  getBookingHistory,
  getRetentionEligibleBookings,
  exportBookingHistoryBackup,
  quarantineArchivedBookings,
  permanentlyDeleteQuarantinedBookings,
  deleteArchivedBookings,
  listBookingBackups,
  verifyBookingBackupIntegrity,
  downloadBookingBackup,
  deleteBookingBackup,
  getCleanupHistory,
  getBookings,
  getTicketOfficerOverview,
  getBookingReports,
  getMyBookings,
  getTakenSeats,
  updateBookingStatus,
  verifyBooking,
} = require('../controllers/bookingController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/')
  .post(protect, createBooking)
  .get(protect, authorize('Admin', 'TicketOfficer'), getBookings);

router.post('/chapa/initialize', protect, initializeChapaPayment);
router.get('/chapa/verify/:paymentReference', protect, verifyChapaPayment);
router.post('/chapa/cancel/:paymentReference', protect, cancelChapaPayment);
router.post('/chapa/callback', chapaCallback);
router.get('/chapa/methods', protect, getChapaMethodsDiagnostic);

router.get('/history', protect, authorize('Admin'), getBookingHistory);
router.get('/retention/eligible', protect, authorize('Admin'), getRetentionEligibleBookings);
router.post('/history/export', protect, authorize('Admin'), exportBookingHistoryBackup);
router.post('/history/quarantine', protect, authorize('Admin'), quarantineArchivedBookings);
router.post('/history/permanent-delete', protect, authorize('Admin'), permanentlyDeleteQuarantinedBookings);
router.post('/history/delete', protect, authorize('Admin'), deleteArchivedBookings);
router.get('/backups', protect, authorize('Admin'), listBookingBackups);
router.get('/backups/:id/verify', protect, authorize('Admin'), verifyBookingBackupIntegrity);
router.get('/backups/:id/download', protect, authorize('Admin'), downloadBookingBackup);
router.delete('/backups/:id', protect, authorize('Admin'), deleteBookingBackup);
router.get('/cleanup-history', protect, authorize('Admin'), getCleanupHistory);

router.get('/ticket-officer/overview', protect, authorize('Admin', 'TicketOfficer'), getTicketOfficerOverview);
router.get('/reports', protect, authorize('Admin', 'TicketOfficer'), getBookingReports);
router.route('/my/:email').get(protect, getMyBookings);
router.route('/taken-seats/:scheduleId').get(getTakenSeats);
router.route('/verify/:code').get(verifyBooking);
router.route('/:id').put(protect, authorize('Admin', 'TicketOfficer'), updateBookingStatus);

module.exports = router;
