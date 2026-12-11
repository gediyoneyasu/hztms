const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  verifyEmailToken,
  resendVerification,
  forgotPassword,
  resetPassword,
  getGoogleConfig,
  googleAuth,
  completeOfficerSetup,
  getDriverInvitation,
  completeDriverInvitation,
  getProfile,
  updateProfile,
  changePassword,
  getProfileHistory,
  getUsers,
  updateUserRole,
  blockUser,
  unblockUser,
  deleteUser,
} = require('../controllers/authController');
const { protect, admin } = require('../middleware/authMiddleware');

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/google-config', getGoogleConfig);
router.post('/google', googleAuth);
router.post('/resend-verification', resendVerification);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/:token', resetPassword);
router.route('/verify-email/:token')
  .get(verifyEmailToken)
  .post(completeOfficerSetup);
router.get('/driver-invite/:token', getDriverInvitation);
router.post('/driver-invite/:token', completeDriverInvitation);

router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfile);
router.put('/change-password', protect, changePassword);
router.get('/profile-history', protect, getProfileHistory);

router.get('/users', protect, admin, getUsers);
router.put('/users/:id/role', protect, admin, updateUserRole);
router.put('/users/:id/block', protect, admin, blockUser);
router.put('/users/:id/unblock', protect, admin, unblockUser);
router.delete('/users/:id', protect, admin, deleteUser);

module.exports = router;
