const express = require('express');
const router = express.Router();
const c = require('../controllers/settingsController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', c.getSettings);
router.put('/', requirePermission('settings', 'edit'), c.updateSettings);
router.post('/test-sms', requirePermission('settings', 'edit'), c.testPhoneSms);

module.exports = router;
