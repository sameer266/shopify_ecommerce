const express = require('express');
const router = express.Router();
const { protect, adminOnly } = require('../middleware/auth');
const { getAllTags, runTagging, tagCustomer, tagProduct } = require('../controllers/tagController');

router.get('/', getAllTags);
router.post('/run', protect, adminOnly, runTagging);
router.post('/customer/:id', protect, adminOnly, tagCustomer);
router.post('/product/:id', protect, adminOnly, tagProduct);

module.exports = router;
