const express = require('express');
const router = express.Router();
const telegramController = require('../controllers/telegramController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.post('/webhook', telegramController.handleWebhook);
router.get('/setup-webhook', requirePermission('settings', 'edit'), telegramController.setupWebhook);
router.get('/webhook-info', requirePermission('settings', 'view'), telegramController.getWebhookInfo);
router.get('/check-chat-id', requirePermission('settings', 'view'), telegramController.checkChatId);
router.post('/test-notification', requirePermission('settings', 'edit'), telegramController.testNotification);
router.post('/auto-daily-alert', requirePermission('settings', 'edit'), telegramController.sendDailyAutomaticAlerts);

module.exports = router;
