const express = require('express');
const router = express.Router();
const {
  getDriverDashboard,
  respondToTripAssignment,
  updateTripAssignmentProgress,
  reportTripIncident,
  scanAndVerifyTicket,
} = require('../controllers/driverController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/dashboard', protect, authorize('Driver'), getDriverDashboard);
router.put('/trip-assignments/:id/respond', protect, authorize('Driver'), respondToTripAssignment);
router.put('/trip-assignments/:id/status', protect, authorize('Driver'), updateTripAssignmentProgress);
router.post('/incidents', protect, authorize('Driver'), reportTripIncident);
router.post('/scan-ticket', protect, authorize('Driver'), scanAndVerifyTicket);

module.exports = router;
