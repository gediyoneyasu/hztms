const express = require('express');
const router = express.Router();
const {
  getUserNotifications,
  getAdminNotifications,
  markNotificationRead,
  markAllRead,
  deleteNotification,
} = require('../controllers/notificationController');
const { protect, admin } = require('../middleware/authMiddleware');

router.get('/user', getUserNotifications);
router.get('/admin', protect, admin, getAdminNotifications);
router.put('/read-all', markAllRead);
router.put('/:id/read', markNotificationRead);
router.delete('/:id', protect, admin, deleteNotification);

module.exports = router;
