const axios = require('axios');
const db = require('../config/db');

/**
 * Sends a notification to all configured Telegram Admin Chat IDs
 * Supports multiple IDs separated by comma, semicolon, newline, or space
 * @param {string} text - The message to send
 * @returns {Promise<{ success: boolean, message?: string, deliveredCount?: number, totalCount?: number }>}
 */
async function sendTelegramNotification(text) {
    try {
        const [settings] = await db.query('SELECT telegramBotToken, telegramChatId FROM settings LIMIT 1');
        if (!settings.length) {
            return { success: false, message: 'Settings record not found in database.' };
        }

        const { telegramBotToken, telegramChatId } = settings[0];
        if (!telegramBotToken || !telegramChatId) {
            return { 
                success: false, 
                message: 'Telegram Bot Token or Admin Chat ID is not configured in Settings.' 
            };
        }

        // Split multiple chat IDs (supports comma, semicolon, newline, or space)
        const chatIds = String(telegramChatId)
            .split(/[\s,;\n\r]+/)
            .map(id => id.trim())
            .filter(Boolean);

        if (chatIds.length === 0) {
            return { success: false, message: 'No valid Telegram Admin Chat IDs found in Settings.' };
        }

        const results = await Promise.allSettled(
            chatIds.map(chatId => 
                axios.post(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
                    chat_id: chatId,
                    text: text,
                    parse_mode: 'Markdown'
                })
            )
        );

        const successful = results.filter(r => r.status === 'fulfilled' && r.value?.data?.ok);
        const failed = results.filter(r => r.status === 'rejected' || !r.value?.data?.ok);

        if (successful.length > 0) {
            if (failed.length > 0) {
                console.warn(`[TELEGRAM] Sent to ${successful.length}/${chatIds.length} admins. Some deliveries failed.`);
            }
            return { 
                success: true, 
                deliveredCount: successful.length, 
                totalCount: chatIds.length 
            };
        } else {
            const firstErr = results.find(r => r.status === 'rejected')?.reason?.response?.data?.description 
                || results.find(r => r.status === 'rejected')?.reason?.message 
                || 'Telegram API returned an error for all configured Chat IDs.';
            return { success: false, message: firstErr };
        }
    } catch (error) {
        console.error('Failed to send Telegram notification:', error.message);
        return { 
            success: false, 
            message: error.response?.data?.description || error.message 
        };
    }
}

module.exports = { sendTelegramNotification };
