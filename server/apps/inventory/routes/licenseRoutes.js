const express = require('express');
const router = express.Router();
const { getLicenseStatus, activateLicense } = require('../controllers/licenseController');
const { requireAdmin } = require('../../../middleware/permissionMiddleware');

router.get('/status', getLicenseStatus);
router.post('/activate', requireAdmin, activateLicense);

module.exports = router;
