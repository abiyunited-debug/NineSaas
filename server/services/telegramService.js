const axios = require('axios');
const db = require('../config/db');

/**
 * Sends a notification to the configured Telegram Chat ID
 * @param {string} text - The message to send
 */
async function sendTelegramNotification(text) {
    try {
        const [settings] = await db.query('SELECT telegramBotToken, telegramChatId FROM settings LIMIT 1');
        if (!settings.length) return;

        const { telegramBotToken, telegramChatId } = settings[0];
        if (!telegramBotToken || !telegramChatId) return;

        await axios.post(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
            chat_id: telegramChatId,
            text: text,
            parse_mode: 'Markdown'
        });
    } catch (error) {
        console.error('Failed to send Telegram notification:', error.message);
    }
}

module.exports = { sendTelegramNotification };
