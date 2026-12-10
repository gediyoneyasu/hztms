const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
  getEmailSettings,
  saveEmailSettings,
  sendTestEmail,
  getDriversAndInvitations,
  registerDriverDirect,
  uploadDriversExcel,
  updateDriver,
  deleteDriver,
  reviewDriverInvitation,
  deleteDriverInvitation,
  getOfficers,
  createOfficer,
  updateOfficer,
  resendOfficerVerification,
  deleteOfficer,
} = require('../controllers/adminStaffController');
const {
  getTripAssignments,
  createTripAssignment,
  updateTripAssignment,
  getAdminDriverIncidents,
  updateAdminDriverIncident,
} = require('../controllers/tripAssignmentController');
const { protect, admin } = require('../middleware/authMiddleware');

const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.use(protect, admin);

// Gmail / Email Settings
router.get('/email-config', getEmailSettings);
router.put('/email-config', saveEmailSettings);
router.post('/email-config/test', sendTestEmail);

// Drivers
router.get('/drivers', getDriversAndInvitations);
router.post('/drivers/direct', registerDriverDirect);
router.post('/drivers/upload-excel', excelUpload.single('file'), uploadDriversExcel);
router.put('/drivers/:id', updateDriver);
router.delete('/drivers/:id', deleteDriver);
router.put('/drivers/invitations/:id/review', reviewDriverInvitation);
router.delete('/drivers/invitations/:id', deleteDriverInvitation);

// Admin Driver Trip Assignments & Driver Incident Reports
router.get('/trip-assignments', getTripAssignments);
router.post('/trip-assignments', createTripAssignment);
router.put('/trip-assignments/:id', updateTripAssignment);
router.get('/driver-incidents', getAdminDriverIncidents);
router.put('/driver-incidents/:id', updateAdminDriverIncident);

// Officers (LostFoundOfficer, TicketOfficer, ComplaintOfficer)
router.get('/officers', getOfficers);
router.post('/officers', createOfficer);
router.put('/officers/:id', updateOfficer);
router.post('/officers/:id/resend-verification', resendOfficerVerification);
router.delete('/officers/:id', deleteOfficer);

module.exports = router;
