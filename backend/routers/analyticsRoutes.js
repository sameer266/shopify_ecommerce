const express = require('express');
const router = express.Router();
const { getDashboardAnalytics } = require('../controllers/analyticsController');
const { protect, adminOnly } = require('../middleware/auth');

// GET /api/analytics/dashboard  — admin only
router.get('/dashboard', protect, adminOnly, getDashboardAnalytics);

module.exports = router;
