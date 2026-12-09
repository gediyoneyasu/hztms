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
  getLostFoundOfficerOverview,
  matchLostAndFound,
  communicateLostFound,
} = require('../controllers/lostFoundController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.route('/lost')
  .post(protect, createLostItem)
  .get(protect, authorize('Admin', 'LostFoundOfficer'), getLostItems);

router.route('/lost/my/:email').get(protect, getMyLostItems);
router.route('/found').post(protect, createFoundItem).get(getFoundItems);
router.route('/found/:id/claim').post(protect, claimFoundItem);

router.get('/officer/overview', protect, authorize('Admin', 'LostFoundOfficer'), getLostFoundOfficerOverview);
router.post('/officer/match', protect, authorize('Admin', 'LostFoundOfficer'), matchLostAndFound);
router.post('/officer/communicate', protect, authorize('Admin', 'LostFoundOfficer'), communicateLostFound);

router.route('/admin/found')
  .get(protect, authorize('Admin', 'LostFoundOfficer'), getAdminFoundItems)
  .post(protect, authorize('Admin', 'LostFoundOfficer'), createFoundItem);

router.route('/admin/found/:id')
  .put(protect, authorize('Admin', 'LostFoundOfficer'), updateFoundItemStatus)
  .delete(protect, authorize('Admin', 'LostFoundOfficer'), deleteFoundItem);

router.route('/admin/lost/:id')
  .put(protect, authorize('Admin', 'LostFoundOfficer'), updateLostItemStatus)
  .delete(protect, authorize('Admin', 'LostFoundOfficer'), deleteLostItem);

module.exports = router;
