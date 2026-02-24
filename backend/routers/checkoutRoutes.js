const express = require('express');
const router  = express.Router();
const { placeOrder } = require('../controllers/checkoutController');
const { protect } = require('../middleware/auth');

// POST /api/checkout  — authenticated customers only
router.post('/', protect, placeOrder);

module.exports = router;
