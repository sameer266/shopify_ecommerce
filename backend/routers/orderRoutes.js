const express = require('express');
const router = express.Router();
const { getOrders, getOrderById, getMyOrders } = require('../controllers/orderController');
const { protect, adminOnly } = require('../middleware/auth');

router.get('/', protect, adminOnly, getOrders);
router.get('/my', protect, getMyOrders);
router.get('/:id', protect, getOrderById);

module.exports = router;
