const express = require('express');
const router = express.Router();
const { getLicenseStatus, activateLicense } = require('../controllers/licenseController');

router.get('/status', getLicenseStatus);
router.post('/activate', activateLicense);

module.exports = router;
