const express = require('express');
const router = express.Router();
const { protect, adminOnly } = require('../middleware/auth');
const {
  syncAll,
  syncProductsCtrl,
  syncCustomersCtrl,
  syncOrdersCtrl,
  syncDiscountsCtrl,
  syncRefundsCtrl
} = require('../controllers/syncController');

router.post('/all',       protect, adminOnly, syncAll);
router.post('/products',  protect, adminOnly, syncProductsCtrl);
router.post('/customers', protect, adminOnly, syncCustomersCtrl);
router.post('/orders',    protect, adminOnly, syncOrdersCtrl);
router.post('/discounts', protect, adminOnly, syncDiscountsCtrl);
router.post('/refunds',   protect, adminOnly, syncRefundsCtrl);

module.exports = router;
