const express = require('express');
const router = express.Router();
const {
  createComplaint,
  createComplaintAdmin,
  getComplaints,
  getComplaintOverviewAndReports,
  getMyComplaints,
  updateComplaint,
  deleteComplaint,
} = require('../controllers/complaintController');
const { admin, protect, authorize } = require('../middleware/authMiddleware');

router.route('/')
  .post(protect, createComplaint)
  .get(protect, authorize('Admin', 'ComplaintOfficer'), getComplaints);

router.get('/officer/overview', protect, authorize('Admin', 'ComplaintOfficer'), getComplaintOverviewAndReports);
router.post('/admin', protect, admin, createComplaintAdmin);
router.route('/my/:email').get(protect, getMyComplaints);
router.route('/:id')
  .put(protect, authorize('Admin', 'ComplaintOfficer'), updateComplaint)
  .delete(protect, admin, deleteComplaint);

module.exports = router;
