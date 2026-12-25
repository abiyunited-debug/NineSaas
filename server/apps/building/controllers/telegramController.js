const db = require('../config/db');
const axios = require('axios');
const { sendTelegramNotification } = require('../services/telegramService');

// In-memory cache of recent chats seen via webhook
let latestWebhookChats = [];

exports.handleWebhook = async (req, res) => {
    try {
        const { message } = req.body;
        if (!message) return res.status(200).send('OK');

        const chatId = message.chat.id;

        // Cache the incoming chat details for detection/shower
        const chatInfo = {
            chatId: chatId,
            type: message.chat.type || 'private',
            title: message.chat.title || '',
            firstName: message.from?.first_name || message.chat.first_name || '',
            lastName: message.from?.last_name || message.chat.last_name || '',
            username: message.from?.username || message.chat.username || '',
            text: message.text || '(media/action)',
            date: message.date ? new Date(message.date * 1000) : new Date()
        };

        latestWebhookChats = [chatInfo, ...latestWebhookChats.filter(c => c.chatId !== chatId)].slice(0, 10);

        const [settings] = await db.query('SELECT telegramBotToken FROM settings LIMIT 1');
        if (!settings.length || !settings[0].telegramBotToken) {
            return res.status(200).send('OK');
        }
        const token = settings[0].telegramBotToken;

        if (message.text) {
            await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                chat_id: chatId,
                text: `🏢 *Nine PMG Notification Bot*\n\nYour message was received by the Building Management system. Chat ID: \`${chatId}\``,
                parse_mode: 'Markdown'
            });
        }

        res.status(200).send('OK');
    } catch (error) {
        console.error('Telegram Webhook Error:', error.message);
        res.status(200).send('OK');
    }
};

// Check and show recent Admin Chat ID(s) from Telegram updates or webhook
exports.checkChatId = async (req, res) => {
    try {
        let token = req.query.botToken;
        if (!token) {
            const [settings] = await db.query('SELECT telegramBotToken FROM settings LIMIT 1');
            if (settings.length && settings[0].telegramBotToken) {
                token = settings[0].telegramBotToken;
            }
        }

        if (!token || !token.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Telegram Bot Token is required to detect Chat ID. Please enter your Bot Token first.' 
            });
        }

        token = token.trim();

        // 1. Attempt getUpdates from Telegram API
        try {
            const result = await axios.get(`https://api.telegram.org/bot${token}/getUpdates`, {
                timeout: 10000
            });

            if (result.data.ok) {
                const updates = result.data.result || [];
                const chats = [];
                const seen = new Set();

                for (let i = updates.length - 1; i >= 0; i--) {
                    const u = updates[i];
                    const msg = u.message || u.channel_post || u.edited_message || u.my_chat_member;
                    if (msg && msg.chat && !seen.has(msg.chat.id)) {
                        seen.add(msg.chat.id);
                        chats.push({
                            chatId: msg.chat.id,
                            type: msg.chat.type || 'private',
                            title: msg.chat.title || '',
                            firstName: msg.from?.first_name || msg.chat.first_name || '',
                            lastName: msg.from?.last_name || msg.chat.last_name || '',
                            username: msg.from?.username || msg.chat.username || '',
                            text: msg.text || '(action/media)',
                            date: msg.date ? new Date(msg.date * 1000) : new Date()
                        });
                    }
                }

                if (chats.length > 0) {
                    return res.json({
                        success: true,
                        source: 'getUpdates',
                        chats,
                        message: `Detected ${chats.length} chat(s) from recent messages.`
                    });
                }
            }
        } catch (getUpdatesErr) {
            const isWebhookConflict = getUpdatesErr.response?.status === 409 || 
                (getUpdatesErr.response?.data?.description && getUpdatesErr.response.data.description.includes('webhook is active'));

            if (isWebhookConflict) {
                // If webhook is active and we have cached webhook messages, return them
                if (latestWebhookChats.length > 0) {
                    return res.json({
                        success: true,
                        source: 'webhook_cache',
                        chats: latestWebhookChats,
                        message: `Detected ${latestWebhookChats.length} chat(s) via webhook.`
                    });
                }

                // If user requested temporary bypass to read getUpdates directly
                if (req.query.forceDropWebhook === 'true') {
                    try {
                        await axios.post(`https://api.telegram.org/bot${token}/deleteWebhook`);
                        const directRes = await axios.get(`https://api.telegram.org/bot${token}/getUpdates`, { timeout: 10000 });
                        if (directRes.data.ok) {
                            const updates = directRes.data.result || [];
                            const chats = [];
                            const seen = new Set();
                            for (let i = updates.length - 1; i >= 0; i--) {
                                const u = updates[i];
                                const msg = u.message || u.channel_post || u.edited_message;
                                if (msg && msg.chat && !seen.has(msg.chat.id)) {
                                    seen.add(msg.chat.id);
                                    chats.push({
                                        chatId: msg.chat.id,
                                        type: msg.chat.type || 'private',
                                        title: msg.chat.title || '',
                                        firstName: msg.from?.first_name || msg.chat.first_name || '',
                                        lastName: msg.from?.last_name || msg.chat.last_name || '',
                                        username: msg.from?.username || msg.chat.username || '',
                                        text: msg.text || '(action/media)',
                                        date: msg.date ? new Date(msg.date * 1000) : new Date()
                                    });
                                }
                            }
                            return res.json({
                                success: true,
                                source: 'direct_updates',
                                chats,
                                message: chats.length ? `Detected ${chats.length} chat(s).` : 'No messages found. Please send a message to your bot on Telegram first!'
                            });
                        }
                    } catch (e) {
                        console.error('Force drop webhook error:', e.message);
                    }
                }

                return res.status(200).json({
                    success: false,
                    isWebhookActive: true,
                    chats: latestWebhookChats,
                    message: 'Telegram webhook is currently active. Send any message (e.g. "/start") to your bot on Telegram, then click Check again.'
                });
            }

            console.error('getUpdates error:', getUpdatesErr.message);
            return res.status(400).json({
                success: false,
                message: getUpdatesErr.response?.data?.description || getUpdatesErr.message
            });
        }

        // If getUpdates returned empty updates, check if webhook cache has anything
        if (latestWebhookChats.length > 0) {
            return res.json({
                success: true,
                source: 'webhook_cache',
                chats: latestWebhookChats,
                message: `Detected ${latestWebhookChats.length} chat(s) from webhook activity.`
            });
        }

        return res.json({
            success: true,
            chats: [],
            message: 'No recent messages found. Open Telegram, send "/start" or "hello" to your bot, then click "Check Admin Chat ID" again.'
        });
    } catch (error) {
        console.error('Check Chat ID Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// Test notification sender (supports multiple Admin Chat IDs)
exports.testNotification = async (req, res) => {
    try {
        let { botToken, chatId } = req.body;
        if (!botToken || !chatId) {
            const [settings] = await db.query('SELECT telegramBotToken, telegramChatId FROM settings LIMIT 1');
            if (settings.length) {
                botToken = botToken || settings[0].telegramBotToken;
                chatId = chatId || settings[0].telegramChatId;
            }
        }

        if (!botToken || !chatId) {
            return res.status(400).json({ 
                success: false, 
                message: 'Both Telegram Bot Token and Admin Chat ID(s) are required to send a test message.' 
            });
        }

        const chatIds = String(chatId)
            .split(/[\s,;\n\r]+/)
            .map(id => id.trim())
            .filter(Boolean);

        if (chatIds.length === 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'No valid Admin Chat ID found to test.' 
            });
        }

        const testMsg = `🏢 *Nine PMG - Test Notification*\n\n` +
            `✅ *Integration Active!*\n` +
            `Your Telegram Bot is successfully configured with Nine PMG.\n` +
            `• *Total Configured Admins:* ${chatIds.length}\n` +
            `• *Timestamp:* ${new Date().toLocaleString()}\n\n` +
            `You will receive automated daily alerts for expiring lease contracts and rent payment reminders here.`;

        const results = await Promise.allSettled(
            chatIds.map(id =>
                axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                    chat_id: id,
                    text: testMsg,
                    parse_mode: 'Markdown'
                })
            )
        );

        const successful = results.filter(r => r.status === 'fulfilled' && r.value?.data?.ok);
        const failed = results.filter(r => r.status === 'rejected' || !r.value?.data?.ok);

        if (successful.length > 0) {
            let msg = `Test alert delivered to ${successful.length} of ${chatIds.length} admin chat(s)!`;
            if (failed.length > 0) {
                msg += ` (${failed.length} failed - check if they have started the bot).`;
            }
            res.json({ success: true, message: msg });
        } else {
            const firstErr = results.find(r => r.status === 'rejected')?.reason?.response?.data?.description 
                || results.find(r => r.status === 'rejected')?.reason?.message 
                || 'Telegram API returned an error for all chat IDs.';
            res.status(400).json({ success: false, message: firstErr });
        }
    } catch (error) {
        console.error('Test notification error:', error.message);
        res.status(400).json({ 
            success: false, 
            message: error.response?.data?.description || error.message 
        });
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

// Automated Daily Alert (Expiring Leases <= 15 days + Invoices Due <= 7 days or Overdue)
// Guaranteed once-a-day execution via settings.lastDailyAlertDate
exports.sendDailyAutomaticAlerts = async (req, res) => {
    try {
        const todayStr = new Date().toISOString().slice(0, 10);
        const force = req.query.force === 'true' || req.body?.force === true;

        const [settingsRows] = await db.query('SELECT telegramBotToken, telegramChatId, lastDailyAlertDate FROM settings LIMIT 1');
        if (!settingsRows.length || !settingsRows[0].telegramBotToken || !settingsRows[0].telegramChatId) {
            return res.json({ 
                success: false, 
                skipped: true, 
                message: 'Telegram is not configured. Please enter Bot Token and Admin Chat ID in Settings.' 
            });
        }

        const settings = settingsRows[0];
        if (!force && settings.lastDailyAlertDate === todayStr) {
            return res.json({ 
                success: true, 
                alreadySentToday: true, 
                message: 'Daily Telegram alert has already been sent today.' 
            });
        }

        // 1. Query expiring contracts (<= 15 days)
        const [contracts] = await db.query(`
            SELECT c.*, 
                   u.name as unitName, 
                   b.name as buildingName,
                   t.companyName as tenantCompanyName,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone,
                   DATEDIFF(c.endDate, CURDATE()) as daysRemaining
            FROM contracts c
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            WHERE c.status = 'Active' 
              AND DATEDIFF(c.endDate, CURDATE()) <= 15 
              AND DATEDIFF(c.endDate, CURDATE()) >= 0
            ORDER BY daysRemaining ASC
        `);

        // 2. Query due or overdue invoices (due in <= 7 days or overdue)
        const [invoices] = await db.query(`
            SELECT i.*, 
                   DATEDIFF(i.dueDate, CURDATE()) as daysUntilDue,
                   c.contractNumber,
                   u.name as unitName,
                   b.name as buildingName,
                   t.companyName as tenantCompanyName,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            WHERE i.status != 'Paid' 
              AND i.dueDate IS NOT NULL 
              AND DATEDIFF(i.dueDate, CURDATE()) <= 7
            ORDER BY daysUntilDue ASC, i.dueDate ASC
        `);

        if (contracts.length === 0 && invoices.length === 0) {
            // Update lastDailyAlertDate so we don't query repeatedly today
            await db.query('UPDATE settings SET lastDailyAlertDate = ?', [todayStr]);
            return res.json({ 
                success: true, 
                sent: false, 
                count: 0, 
                message: 'No expiring contracts (<= 15 days) or due invoices found today.' 
            });
        }

        // Send Contracts Alert if any
        if (contracts.length > 0) {
            let msg = `⚠️ *Lease Contract Expiry Alert* ⚠️\n`;
            msg += `There are *${contracts.length} lease agreement(s)* expiring within *15 days*:\n\n`;
            contracts.forEach((c, idx) => {
                const urgency = c.daysRemaining <= 7 ? '🚨 CRITICAL' : '⚠️ URGENT';
                msg += `${idx + 1}. *${c.contractNumber}* (${urgency})\n`;
                msg += `   • *Tenant:* ${c.tenantCompanyName || c.tenantContactName}\n`;
                msg += `   • *Space:* ${c.unitName} (${c.buildingName})\n`;
                msg += `   • *End Date:* ${new Date(c.endDate).toISOString().slice(0, 10)} (*${c.daysRemaining} days left*)\n`;
                msg += `   • *Monthly Rent:* ETB ${Number(c.unitPrice).toLocaleString()}\n`;
                if (c.tenantPhone) msg += `   • *Phone:* ${c.tenantPhone}\n`;
                msg += `\n`;
            });
            msg += `Please initiate lease renewal or vacation notice procedures.`;
            await sendTelegramNotification(msg);
        }

        // Send Invoices Alert if any
        if (invoices.length > 0) {
            let msg = `🔔 *Rent Payment Due Date Reminder* 🔔\n`;
            msg += `There are *${invoices.length} invoice(s)* due within *7 days* or currently overdue:\n\n`;
            invoices.forEach((inv, idx) => {
                const days = inv.daysUntilDue;
                const urgency = days < 0 
                    ? `⛔ OVERDUE by ${Math.abs(days)} day(s)` 
                    : days === 0 
                    ? `🚨 DUE TODAY` 
                    : `⏳ Due in ${days} day(s)`;

                msg += `${idx + 1}. *${inv.invoiceNumber}* (${urgency})\n`;
                msg += `   • *Tenant:* ${inv.tenantCompanyName || inv.tenantContactName}\n`;
                msg += `   • *Space:* ${inv.unitName} (${inv.buildingName})\n`;
                msg += `   • *Due Date:* ${new Date(inv.dueDate).toISOString().slice(0, 10)}\n`;
                msg += `   • *Total Amount:* ETB ${Number(inv.total).toLocaleString()}\n`;
                if (inv.tenantPhone) msg += `   • *Phone:* ${inv.tenantPhone}\n`;
                msg += `\n`;
            });
            msg += `Please follow up with tenants for timely collection.`;
            await sendTelegramNotification(msg);
        }

        // Record that today's daily alert has executed
        await db.query('UPDATE settings SET lastDailyAlertDate = ?', [todayStr]);

        return res.json({
            success: true,
            sent: true,
            expiringContractsCount: contracts.length,
            dueInvoicesCount: invoices.length,
            message: `Automated daily alert processed: ${contracts.length} expiring lease(s), ${invoices.length} due invoice(s).`
        });
    } catch (error) {
        console.error('sendDailyAutomaticAlerts error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};
