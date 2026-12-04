const express = require('express');
const router = express.Router();
const {
  createLostItem,
  getLostItems,
  getMyLostItems,
  updateLostItemStatus,
  deleteLostItem,
  createFoundItem,
  getFoundItems,
  getAdminFoundItems,
  updateFoundItemStatus,
  claimFoundItem,
  deleteFoundItem,
} = require('../controllers/lostFoundController');
const { admin, protect } = require('../middleware/authMiddleware');

router.route('/lost').post(createLostItem).get(protect, admin, getLostItems);
router.route('/lost/my/:email').get(getMyLostItems);
router.route('/found').post(createFoundItem).get(getFoundItems);
router.route('/found/:id/claim').post(claimFoundItem);

router.route('/admin/found').get(protect, admin, getAdminFoundItems).post(protect, admin, createFoundItem);
router.route('/admin/found/:id').put(protect, admin, updateFoundItemStatus).delete(protect, admin, deleteFoundItem);
router.route('/admin/lost/:id').put(protect, admin, updateLostItemStatus).delete(protect, admin, deleteLostItem);

module.exports = router;
