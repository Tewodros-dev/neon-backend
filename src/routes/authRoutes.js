const express = require('express');
const {
   register,
   verifyEmail,
   forgotPassword,
   resetPassword,
   login,
 } = require('../controllers/authController');

const router = express.Router();

router.post('/register', register);
router.post('/verify-email', verifyEmail);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/login', login);

module.exports = router;