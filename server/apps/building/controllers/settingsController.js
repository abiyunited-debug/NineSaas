const db = require('../config/db');
const { DEFAULT_SMS_TEMPLATE, sendPhoneGatewaySms } = require('../services/smsService');

async function ensureContractTemplateColumn() {
    try {
        const [cols] = await db.query("SHOW COLUMNS FROM settings LIKE 'contractTemplateJson'");
        if (!cols || cols.length === 0) {
            await db.query('ALTER TABLE settings ADD COLUMN contractTemplateJson LONGTEXT DEFAULT NULL');
        }
    } catch (_) {}
}

function parseContractTemplate(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

exports.getSettings = async (req, res) => {
    try {
        await ensureContractTemplateColumn();
        const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
        if (rows.length === 0) {
            return res.json({
                companyName: 'Nine PMG',
                address: 'Addis Ababa, Ethiopia',
                tin: '',
                phone: '',
                salesHeader: 'Tax Invoice',
                purchaseHeader: 'Purchase Order',
                orderHeader: 'Sales Order',
                proformaHeader: 'Proforma / Reservation',
                deliveryHeader: 'Delivery Note',
                document_header: null,
                telegramBotToken: '',
                telegramChatId: '',
                smsGatewayMode: 'PHONE_LINK',
                smsGatewayUrl: '',
                smsGatewayUser: '',
                smsGatewayPass: '',
                smsAutoSendDue: 0,
                smsTemplate: DEFAULT_SMS_TEMPLATE,
                contractTemplate: {}
            });
        }
        const cfg = rows[0];
        if (!cfg.smsTemplate) cfg.smsTemplate = DEFAULT_SMS_TEMPLATE;
        if (!cfg.smsGatewayMode) cfg.smsGatewayMode = 'PHONE_LINK';
        cfg.contractTemplate = parseContractTemplate(cfg.contractTemplateJson);
        res.json(cfg);
    } catch (e) {
        console.error('getSettings Error:', e.message);
        res.status(500).json({ error: e.message });
    }
};

exports.updateSettings = async (req, res) => {
    try {
        await ensureContractTemplateColumn();
        const payload = { ...(req.body || {}) };
        if (payload.contractTemplate !== undefined && payload.contractTemplateJson === undefined) {
            payload.contractTemplateJson = typeof payload.contractTemplate === 'string'
                ? payload.contractTemplate
                : JSON.stringify(payload.contractTemplate || {});
        }
        const [rows] = await db.query('SELECT id FROM settings LIMIT 1');
        
        // Dynamically match table columns to prevent ER_BAD_FIELD_ERROR
        const [columns] = await db.query('DESCRIBE settings');
        const validFields = columns.map(c => c.Field).filter(f => f !== 'id');

        const fieldsToUpdate = [];
        const values = [];

        for (const field of validFields) {
            if (payload[field] !== undefined) {
                fieldsToUpdate.push(`${field}=?`);
                values.push(payload[field]);
            }
        }

        if (rows.length > 0) {
            if (fieldsToUpdate.length > 0) {
                values.push(rows[0].id);
                await db.query(`UPDATE settings SET ${fieldsToUpdate.join(', ')} WHERE id=?`, values);
            }
        } else {
            const insertFields = [];
            const insertPlaceholders = [];
            const insertValues = [];
            for (const field of validFields) {
                if (payload[field] !== undefined) {
                    insertFields.push(field);
                    insertPlaceholders.push('?');
                    insertValues.push(payload[field]);
                }
            }
            if (insertFields.length > 0) {
                await db.query(
                    `INSERT INTO settings (${insertFields.join(', ')}) VALUES (${insertPlaceholders.join(', ')})`,
                    insertValues
                );
            }
        }

        res.json({ message: 'Settings updated successfully' });
    } catch (e) {
        console.error('updateSettings Error:', e.message);
        res.status(500).json({ error: e.message });
    }
};

exports.testPhoneSms = async (req, res) => {
    try {
        const { phone, message, smsGatewayMode, smsGatewayUrl, smsGatewayUser, smsGatewayPass } = req.body;
        if (!phone) {
            return res.status(400).json({ message: 'Please enter a test recipient phone number.' });
        }
        const testMsg = message || 'ይህ የሙከራ መልእክት ነው (Test SMS from Nine PMG Building Management System).';
        const result = await sendPhoneGatewaySms(phone, testMsg, {
            smsGatewayMode: smsGatewayMode || 'PHONE_LINK',
            smsGatewayUrl,
            smsGatewayUser,
            smsGatewayPass
        });
        if (result.success) {
            return res.json(result);
        } else {
            return res.status(400).json(result);
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
