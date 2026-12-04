const express = require('express');
const router = express.Router();
const {
  createBooking,
  getBookings,
  getMyBookings,
  getTakenSeats,
  updateBookingStatus,
  verifyBooking,
} = require('../controllers/bookingController');
const { admin, protect } = require('../middleware/authMiddleware');

router.route('/').post(createBooking).get(protect, admin, getBookings);
router.route('/my/:email').get(getMyBookings);
router.route('/taken-seats/:scheduleId').get(getTakenSeats);
router.route('/verify/:code').get(verifyBooking);
router.route('/:id').put(protect, admin, updateBookingStatus);

module.exports = router;
