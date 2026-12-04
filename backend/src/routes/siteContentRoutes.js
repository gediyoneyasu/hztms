const express = require('express');
const router = express.Router();
const { getSiteContent, updateSiteContent } = require('../controllers/siteContentController');
const { protect, admin } = require('../middleware/authMiddleware');

router.route('/').get(getSiteContent).put(protect, admin, updateSiteContent);

module.exports = router;
