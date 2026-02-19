const express = require('express');
const router = express.Router();
const { registerUser, login, getAuthUser } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.post('/register', registerUser);
router.post('/login', login);
router.get('/profile', protect, getAuthUser);

module.exports = router;
