const db = require('../config/db');
const axios = require('axios');
const { generateFormattedId } = require('../services/idService');

exports.handleWebhook = async (req, res) => {
    try {
        const { message } = req.body;
        if (!message) return res.status(200).send('OK');

        const chatId = message.chat.id;
        const from = message.from;

        // 1. Get Settings for Bot Token
        const [settings] = await db.query('SELECT telegramBotToken FROM settings LIMIT 1');
        if (!settings.length || !settings[0].telegramBotToken) {
            return res.status(200).send('OK');
        }
        const token = settings[0].telegramBotToken;

        // 2. Handle Contact Sharing (Linking Account)
        if (message.contact) {
            let phone = message.contact.phone_number;
            // Remove + or other characters to match DB format if needed
            const cleanPhone = phone.replace(/\D/g, '').slice(-9); // Match last 9 digits to be safe

            const [custMatch] = await db.query(
                'SELECT id, name FROM customers WHERE phone1 LIKE ? OR phone2 LIKE ?',
                [`%${cleanPhone}`, `%${cleanPhone}`]
            );

            if (custMatch.length > 0) {
                await db.query('UPDATE customers SET telegramChatId = ? WHERE id = ?', [chatId, custMatch[0].id]);
                await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                    chat_id: chatId,
                    text: `✅ *Account Linked!* \n\nWelcome back, *${custMatch[0].name}*. You can now send us your support requests directly here.`,
                    parse_mode: 'Markdown',
                    reply_markup: { remove_keyboard: true }
                });
            } else {
                await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                    chat_id: chatId,
                    text: `❌ *No Match Found* \n\nYour phone number (${phone}) is not registered in our ERP. Please contact the office to register.`,
                    parse_mode: 'Markdown'
                });
            }
            return res.status(200).send('OK');
        }

        if (!message.text) return res.status(200).send('OK');
        const text = message.text;

        // 3. Identify Customer
        const [customer] = await db.query('SELECT id, name FROM customers WHERE telegramChatId = ?', [chatId]);
        
        // 4. Registration Flow for New Users
        if (customer.length === 0) {
            await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                chat_id: chatId,
                text: `👋 *Welcome to Support!* \n\nTo help you better, we need to link your Telegram account with your company profile.\n\nPlease click the button below to share your contact.`,
                parse_mode: 'Markdown',
                reply_markup: {
                    keyboard: [[{ text: "📲 Share My Phone Number", request_contact: true }]],
                    resize_keyboard: true,
                    one_time_keyboard: true
                }
            });
            return res.status(200).send('OK');
        }

        // 5. Create Ticket for Identified Customer
        const customerId = customer[0].id;
        const customerName = customer[0].name || 'Unknown Customer';

        const lines = text.split('\n');
        const title = lines[0].substring(0, 100);
        const description = text;

        // 6. Detect Priority based on Keywords
        let priority = 'Medium';
        const lowerText = text.toLowerCase();
        const highKeywords = ['urgent', 'emergency', 'asap', 'stopped', 'broken', 'down', 'high'];
        const lowKeywords = ['low', 'suggestion', 'info', 'minor'];

        if (highKeywords.some(word => lowerText.includes(word))) {
            priority = 'High';
        } else if (lowKeywords.some(word => lowerText.includes(word))) {
            priority = 'Low';
        }

        const ticketId = await generateFormattedId('tickets', 'TIK');

        await db.query(
            'INSERT INTO tickets (id, title, description, priority, status, customerId, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [ticketId, title, description, priority, 'Open', customerId, null]
        );

        // 7. Notify Admin / IT Team
        const { sendTelegramNotification } = require('../services/telegramService');
        const adminNotifyText = `🆕 *New Telegram Ticket* \n\n*ID:* ${ticketId}\n*Customer:* ${customerName}\n*Title:* ${title}\n*Priority:* ${priority}\n\nRespond via ERP.`;
        sendTelegramNotification(adminNotifyText);

        // 8. Reply to Customer
        const replyText = `✅ *Ticket Created!* \n\n*ID:* ${ticketId}\n*Customer:* ${customerName}\n*Title:* ${title}\n*Priority:* ${priority}\n\nOur team has been notified.`;
        
        await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
            chat_id: chatId,
            text: replyText,
            parse_mode: 'Markdown'
        });

        res.status(200).send('OK');
    } catch (error) {
        console.error('Telegram Webhook Error:', error.message);
        res.status(200).send('OK');
    }
};

// Register webhook URL with Telegram
exports.setupWebhook = async (req, res) => {
    try {
        const [settings] = await db.query('SELECT telegramBotToken FROM settings LIMIT 1');
        if (!settings.length || !settings[0].telegramBotToken) {
            return res.status(400).json({ success: false, message: 'Telegram Bot Token is not configured in Settings.' });
        }
        const token = settings[0].telegramBotToken;

        // Build the public webhook URL — must be HTTPS
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        const protocol = req.headers['x-forwarded-proto'] || 'https';
        const webhookUrl = `${protocol}://${host}/api/telegram/webhook`;

        const result = await axios.post(
            `https://api.telegram.org/bot${token}/setWebhook`,
            { url: webhookUrl, allowed_updates: ['message'] }
        );

        if (result.data.ok) {
            res.json({ success: true, message: `Webhook registered successfully!`, webhookUrl });
        } else {
            res.json({ success: false, message: result.data.description, webhookUrl });
        }
    } catch (error) {
        console.error('Setup Webhook Error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get current webhook info from Telegram
exports.getWebhookInfo = async (req, res) => {
    try {
        const [settings] = await db.query('SELECT telegramBotToken FROM settings LIMIT 1');
        if (!settings.length || !settings[0].telegramBotToken) {
            return res.status(400).json({ success: false, message: 'Telegram Bot Token is not configured in Settings.' });
        }
        const token = settings[0].telegramBotToken;

        const result = await axios.get(`https://api.telegram.org/bot${token}/getWebhookInfo`);
        res.json({ success: true, info: result.data.result });
    } catch (error) {
        console.error('Get Webhook Info Error:', error.message);
        res.json({ success: false, message: error.response?.data?.description || error.message });
    }
};
