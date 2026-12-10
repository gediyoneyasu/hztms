const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  verifyEmailToken,
  completeOfficerSetup,
  getDriverInvitation,
  completeDriverInvitation,
  getProfile,
  updateProfile,
  changePassword,
  getProfileHistory,
  getUsers,
  updateUserRole,
} = require('../controllers/authController');
const { protect, admin } = require('../middleware/authMiddleware');

router.post('/register', registerUser);
router.post('/login', loginUser);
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

module.exports = router;
