const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  recommendations,
  guestRecommendations,
  personalizedOffer
} = require('../controllers/personalizationController');

router.get('/recommendations', protect, recommendations);
router.get('/recommendations/guest', guestRecommendations);
router.get('/offer', protect, personalizedOffer);

module.exports = router;
