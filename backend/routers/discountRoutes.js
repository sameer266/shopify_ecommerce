const express = require('express');
const router  = express.Router();
const {
  getActiveDiscounts,
  getProductDiscounts,
  getUserDiscounts,
  validateDiscount,
  removeDiscount,
} = require('../controllers/discountController');
const { protect } = require('../middleware/auth');

router.get('/active',              getActiveDiscounts);
router.get('/product/:productId',  getProductDiscounts);
router.get('/user',       protect, getUserDiscounts);
router.post('/validate',           validateDiscount);
router.delete('/remove',  protect, removeDiscount);    // ← NEW

module.exports = router;
