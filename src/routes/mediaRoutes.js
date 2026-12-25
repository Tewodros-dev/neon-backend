const express = require('express');
const authenticate = require('../middleware/authenticate');
const { upload } = require('../config/cloudinary');
const { uploadMedia } = require('../controllers/mediaController');

const router = express.Router();

router.use(authenticate);
router.post('/upload', upload.single('file'), uploadMedia);

module.exports = router;