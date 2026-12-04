const express = require('express');
const router = express.Router();
const {
  getSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  updateScheduleStatus,
  getScheduleDocuments,
  createScheduleDocument,
  deleteScheduleDocument,
} = require('../controllers/scheduleController');
const { admin, protect } = require('../middleware/authMiddleware');

router.route('/documents').get(getScheduleDocuments).post(protect, admin, createScheduleDocument);
router.route('/documents/:id').delete(protect, admin, deleteScheduleDocument);

router.route('/').get(getSchedules).post(protect, admin, createSchedule);
router.route('/:id').delete(protect, admin, deleteSchedule).put(protect, admin, updateScheduleStatus);
router.route('/:id/edit').put(protect, admin, updateSchedule);

module.exports = router;
