const express = require('express');
const router = express.Router();
const {
  getProducts,
  getAllProducts,
  getProductById,
  setThreshold,
  setVisibility
} = require('../controllers/productController');
const { protect, adminOnly } = require('../middleware/auth');

router.get('/', getProducts);
router.get('/all', protect, adminOnly, getAllProducts);
router.get('/:id', getProductById);
router.patch('/:id/threshold', protect, adminOnly, setThreshold);
router.patch('/:id/visibility', protect, adminOnly, setVisibility);

module.exports = router;
