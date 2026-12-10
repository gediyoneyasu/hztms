const express = require('express');
const router = express.Router();
const {
  createBooking,
  initializeChapaPayment,
  verifyChapaPayment,
  cancelChapaPayment,
  chapaCallback,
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

router.get('/ticket-officer/overview', protect, authorize('Admin', 'TicketOfficer'), getTicketOfficerOverview);
router.get('/reports', protect, authorize('Admin', 'TicketOfficer'), getBookingReports);
router.route('/my/:email').get(protect, getMyBookings);
router.route('/taken-seats/:scheduleId').get(getTakenSeats);
router.route('/verify/:code').get(verifyBooking);
router.route('/:id').put(protect, authorize('Admin', 'TicketOfficer'), updateBookingStatus);

module.exports = router;
