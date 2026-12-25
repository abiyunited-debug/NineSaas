const express = require('express');
const router = express.Router();
const telegramController = require('../controllers/telegramController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.post('/webhook', telegramController.handleWebhook);
router.get('/setup-webhook', requirePermission('settings', 'edit'), telegramController.setupWebhook);
router.get('/webhook-info', requirePermission('settings', 'view'), telegramController.getWebhookInfo);

module.exports = router;
