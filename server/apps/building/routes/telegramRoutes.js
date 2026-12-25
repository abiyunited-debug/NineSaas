const express = require('express');
const router = express.Router();
const telegramController = require('../controllers/telegramController');

router.post('/webhook', telegramController.handleWebhook);
router.get('/setup-webhook', telegramController.setupWebhook);
router.get('/webhook-info', telegramController.getWebhookInfo);
router.get('/check-chat-id', telegramController.checkChatId);
router.post('/test-notification', telegramController.testNotification);
router.post('/auto-daily-alert', telegramController.sendDailyAutomaticAlerts);

module.exports = router;
