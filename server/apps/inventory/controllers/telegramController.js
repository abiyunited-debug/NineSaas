const crypto = require('crypto');
const axios = require('axios');
const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');
const { generateFormattedId } = require('../services/idService');

function timingSafeMatch(a, b) {
    if (!a || !b) return false;
    const bufA = Buffer.from(String(a), 'utf8');
    const bufB = Buffer.from(String(b), 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

exports.handleWebhook = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [settingsRows] = await db.query(
            'SELECT telegramBotToken, telegramWebhookSecret, telegramRequireVerifiedContact, telegramNotifyOnNewTicket FROM settings LIMIT 1'
        );
        if (!settingsRows.length || !settingsRows[0].telegramBotToken) {
            return res.status(200).send('OK');
        }
        const cfg = settingsRows[0];

        // 1. Strict Telegram secret-token header verification (timing-safe)
        const expectedSecret = cfg.telegramWebhookSecret ? String(cfg.telegramWebhookSecret).trim() : '';
        const providedSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '').trim();
        if (!expectedSecret || !timingSafeMatch(providedSecret, expectedSecret)) {
            return res.status(401).json({ error: 'Invalid or missing Telegram webhook secret token' });
        }

        const { message } = req.body || {};
        if (!message) return res.status(200).send('OK');

        const chatId = message.chat?.id;
        const from = message.from;
        const token = cfg.telegramBotToken;

        // 2. Handle Contact Sharing (with Contact-Spoofing Guard)
        if (message.contact) {
            const requireVerified = cfg.telegramRequireVerifiedContact !== 0;
            if (requireVerified && Number(message.contact.user_id) !== Number(from?.id)) {
                await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                    chat_id: chatId,
                    text: '⚠️ *Verification Required*\n\nPlease use the "Share My Phone Number" button to share *your own* Telegram contact rather than forwarding another person\'s contact.',
                    parse_mode: 'Markdown'
                });
                return res.status(200).send('OK');
            }

            const phone = String(message.contact.phone_number || '');
            const cleanPhone = phone.replace(/\D/g, '').slice(-9);

            const [custMatch] = await db.query(
                'SELECT id, name FROM customers WHERE phone1 LIKE ? OR phone2 LIKE ?',
                [`%${cleanPhone}`, `%${cleanPhone}`]
            );

            if (custMatch.length > 0) {
                await db.query('UPDATE customers SET telegramChatId = ? WHERE id = ?', [chatId, custMatch[0].id]);
                await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                    chat_id: chatId,
                    text: `✅ *Account Linked!*\n\nWelcome back, *${custMatch[0].name}*. You can now send us your support requests directly here.`,
                    parse_mode: 'Markdown',
                    reply_markup: { remove_keyboard: true }
                });
            } else {
                await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                    chat_id: chatId,
                    text: `❌ *No Match Found*\n\nYour phone number (${phone}) is not registered in our ERP. Please contact the office to register.`,
                    parse_mode: 'Markdown'
                });
            }
            return res.status(200).send('OK');
        }

        if (!message.text) return res.status(200).send('OK');
        const text = message.text;

        // 3. Identify Customer
        const [customer] = await db.query('SELECT id, name FROM customers WHERE telegramChatId = ?', [chatId]);

        if (customer.length === 0) {
            await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                chat_id: chatId,
                text: '👋 *Welcome to Support!*\n\nTo help you better, we need to link your Telegram account with your company profile.\n\nPlease click the button below to share your own contact.',
                parse_mode: 'Markdown',
                reply_markup: {
                    keyboard: [[{ text: '📲 Share My Phone Number', request_contact: true }]],
                    resize_keyboard: true,
                    one_time_keyboard: true
                }
            });
            return res.status(200).send('OK');
        }

        // 4. Create Support Ticket
        const customerId = customer[0].id;
        const customerName = customer[0].name || 'Unknown Customer';
        const lines = text.split('\n');
        const title = lines[0].substring(0, 100);
        const description = text;

        let priority = 'Medium';
        const lowerText = text.toLowerCase();
        if (['urgent', 'emergency', 'asap', 'stopped', 'broken', 'down', 'high'].some(w => lowerText.includes(w))) {
            priority = 'High';
        } else if (['low', 'suggestion', 'info', 'minor'].some(w => lowerText.includes(w))) {
            priority = 'Low';
        }

        const ticketId = await generateFormattedId('tickets', 'TIK');
        await db.query(
            'INSERT INTO tickets (id, title, description, priority, status, customerId, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [ticketId, title, description, priority, 'Open', customerId, null]
        );

        if (cfg.telegramNotifyOnNewTicket !== 0) {
            const { sendTelegramNotification } = require('../services/telegramService');
            const adminNotifyText = `🆕 *New Telegram Ticket*\n\n*ID:* ${ticketId}\n*Customer:* ${customerName}\n*Title:* ${title}\n*Priority:* ${priority}\n\nRespond via ERP.`;
            sendTelegramNotification(adminNotifyText);
        }

        await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
            chat_id: chatId,
            text: `✅ *Ticket Created!*\n\n*ID:* ${ticketId}\n*Customer:* ${customerName}\n*Title:* ${title}\n*Priority:* ${priority}\n\nOur team has been notified.`,
            parse_mode: 'Markdown'
        });

        res.status(200).send('OK');
    } catch (error) {
        console.error('Telegram Webhook Error:', error.message);
        res.status(200).send('OK');
    }
};

// POST /setup-webhook — Registers /api/inv/telegram/webhook with secret_token
exports.setupWebhook = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query('SELECT id, telegramBotToken, telegramWebhookSecret FROM settings LIMIT 1');
        if (!rows.length || !rows[0].telegramBotToken) {
            return res.status(400).json({ success: false, message: 'Telegram Bot Token is not configured in Settings.' });
        }

        const row = rows[0];
        const token = row.telegramBotToken;
        let secret = row.telegramWebhookSecret ? String(row.telegramWebhookSecret).trim() : '';
        if (!secret) {
            secret = crypto.randomBytes(16).toString('hex');
            await db.query('UPDATE settings SET telegramWebhookSecret = ? WHERE id = ?', [secret, row.id]);
        }

        const host = req.headers['x-forwarded-host'] || req.headers.host;
        const protocol = req.headers['x-forwarded-proto'] || 'https';
        const webhookUrl = `${protocol}://${host}/api/inv/telegram/webhook`;

        const result = await axios.post(
            `https://api.telegram.org/bot${token}/setWebhook`,
            {
                url: webhookUrl,
                secret_token: secret,
                allowed_updates: ['message']
            }
        );

        if (result.data.ok) {
            res.json({ success: true, message: 'Webhook registered with secret token verification!', webhookUrl, telegramWebhookSecret: secret });
        } else {
            res.status(400).json({ success: false, message: result.data.description, webhookUrl });
        }
    } catch (error) {
        console.error('Setup Webhook Error:', error.message);
        res.status(500).json({ success: false, message: error.response?.data?.description || error.message });
    }
};

// POST /test-message — Sends a real diagnostic message to configured Admin Chat ID
exports.sendTestMessage = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query('SELECT companyName, telegramBotToken, telegramChatId FROM settings LIMIT 1');
        if (!rows.length || !rows[0].telegramBotToken) {
            return res.status(400).json({ success: false, message: 'Telegram Bot Token is not configured.' });
        }
        const chatId = req.body?.telegramChatId || rows[0].telegramChatId;
        if (!chatId) {
            return res.status(400).json({ success: false, message: 'Admin Telegram Chat ID is not configured.' });
        }

        const company = rows[0].companyName || 'Nine Inventory';
        const result = await axios.post(`https://api.telegram.org/bot${rows[0].telegramBotToken}/sendMessage`, {
            chat_id: String(chatId).trim(),
            text: `✅ *${company} — Telegram Diagnostic Test*\n\nBot connectivity and admin alert delivery are working properly.\nTime: ${new Date().toISOString()}`,
            parse_mode: 'Markdown'
        });

        res.json({ success: Boolean(result.data?.ok), message: 'Diagnostic alert delivered to Telegram.', telegramResponse: result.data });
    } catch (error) {
        console.error('Send Test Message Error:', error.message);
        res.status(400).json({ success: false, message: error.response?.data?.description || error.message });
    }
};

// GET /webhook-info
exports.getWebhookInfo = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [settings] = await db.query('SELECT telegramBotToken FROM settings LIMIT 1');
        if (!settings.length || !settings[0].telegramBotToken) {
            return res.status(400).json({ success: false, message: 'Telegram Bot Token is not configured in Settings.' });
        }
        const result = await axios.get(`https://api.telegram.org/bot${settings[0].telegramBotToken}/getWebhookInfo`);
        res.json({ success: true, info: result.data.result });
    } catch (error) {
        console.error('Get Webhook Info Error:', error.message);
        res.json({ success: false, message: error.response?.data?.description || error.message });
    }
};
