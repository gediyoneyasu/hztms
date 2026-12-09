const express = require('express');
const router = express.Router();
const { getDriverDashboard } = require('../controllers/driverController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/dashboard', protect, authorize('Driver', 'Admin'), getDriverDashboard);

module.exports = router;
