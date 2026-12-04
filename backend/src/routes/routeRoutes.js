const express = require('express');
const router = express.Router();
const { getRoutes, createRoute, updateRoute, deleteRoute } = require('../controllers/routeController');
const { admin, protect } = require('../middleware/authMiddleware');

router.route('/').get(getRoutes).post(protect, admin, createRoute);
router.route('/:id').put(protect, admin, updateRoute).delete(protect, admin, deleteRoute);

module.exports = router;
