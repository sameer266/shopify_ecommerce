const express = require('express');
const router = express.Router();
const { getAlerts, markRead, markAllRead, deleteAlert } = require('../controllers/alertController');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect, adminOnly);

router.get('/', getAlerts);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', markRead);
router.delete('/:id', deleteAlert);

module.exports = router;
