const express = require('express');
const router = express.Router();
const telegramController = require('../controllers/telegramController');

router.post('/webhook', telegramController.handleWebhook);
router.get('/setup-webhook', telegramController.setupWebhook);
router.get('/webhook-info', telegramController.getWebhookInfo);

module.exports = router;
