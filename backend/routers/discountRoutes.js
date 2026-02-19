const express = require('express');
const router = express.Router();
const {
  getActiveDiscounts,
  getProductDiscounts,
  getUserDiscounts,
  validateDiscount
} = require('../controllers/discountController');
const { protect } = require('../middleware/auth');

router.get('/active', getActiveDiscounts);
router.get('/product/:productId', getProductDiscounts);
router.get('/user', protect, getUserDiscounts);
router.post('/validate', validateDiscount);

module.exports = router;
