const express = require('express');
const router = express.Router();
const c = require('../controllers/settingsController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

// Public authenticated branding/headers (NEVER exposes Telegram secrets)
router.get('/', c.getSettings);

// Admin/settings-scoped full configuration with masked Telegram bot token
router.get('/admin', requirePermission('settings', 'view'), c.getAdminSettings);

// Separate partial updates so tabs never clobber each other
router.put('/', requirePermission('settings', 'edit'), c.updateGeneralSettings);
router.put('/general', requirePermission('settings', 'edit'), c.updateGeneralSettings);
router.put('/telegram', requirePermission('settings', 'edit'), c.updateTelegramSettings);

module.exports = router;
