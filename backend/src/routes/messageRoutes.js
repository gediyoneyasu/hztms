const express = require('express');
const router = express.Router();
const {
  getMessages,
  getMyMessages,
  createMessage,
  replyMessage,
  deleteMessage,
} = require('../controllers/messageController');
const { admin, protect } = require('../middleware/authMiddleware');

router.route('/').get(protect, admin, getMessages).post(createMessage);
router.route('/my/:email').get(getMyMessages);
router.route('/:id/reply').put(protect, admin, replyMessage);
router.route('/:id').delete(protect, admin, deleteMessage);

module.exports = router;
