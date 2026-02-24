const express = require('express');
const router = express.Router();
const {
  verifyShopifyWebhook,
  onProductCreate,
  onProductUpdate,
  onProductDelete,
  onCustomerUpdate,
  onOrderCreate,
  onOrderPaid,
  onOrderUpdate
} = require('../controllers/webhookController');

// All webhook routes verify HMAC signature first
router.use(verifyShopifyWebhook);

router.post('/products-create', onProductCreate);
router.post('/products-update', onProductUpdate);
router.post('/products-delete', onProductDelete);
router.post('/customers-create', onCustomerUpdate);
router.post('/customers-update', onCustomerUpdate);
router.post('/orders-create', onOrderCreate);
router.post('/orders-paid', onOrderPaid);
router.post('/orders-update', onOrderUpdate);

module.exports = router;
