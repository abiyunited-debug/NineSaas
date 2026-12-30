const crypto = require('crypto');
const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');

const MAX_LOGO_BYTES = 500 * 1024; // 500 KB decoded
const ALLOWED_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,([A-Za-z0-9+/=\r\n]+)$/;

const DEFAULT_PUBLIC_SETTINGS = {
    companyName: 'ENIN INVENTORY',
    address: 'Addis Ababa, Ethiopia',
    tin: '0043431122',
    phone: '+251 911 123456',
    email: '',
    website: '',
    invoiceFooterNote: '',
    fiscalYearLabel: '',
    salesHeader: 'Tax Invoice',
    purchaseHeader: 'Purchase Order',
    orderHeader: 'Sales Order',
    proformaHeader: 'Proforma / Reservation',
    deliveryHeader: 'Delivery Note',
    document_header: null
};

const maskToken = (token) => {
    if (!token || typeof token !== 'string') return '';
    const trimmed = token.trim();
    if (trimmed.length <= 8) return '••••••••';
    return `${trimmed.slice(0, 4)}••••••••••••••${trimmed.slice(-4)}`;
};

const pickPublicFields = (row) => ({
    id: row.id,
    companyName: row.companyName || DEFAULT_PUBLIC_SETTINGS.companyName,
    address: row.address || '',
    tin: row.tin || '',
    phone: row.phone || '',
    email: row.email || '',
    website: row.website || '',
    invoiceFooterNote: row.invoiceFooterNote || '',
    fiscalYearLabel: row.fiscalYearLabel || '',
    salesHeader: row.salesHeader || 'Tax Invoice',
    purchaseHeader: row.purchaseHeader || 'Purchase Order',
    orderHeader: row.orderHeader || 'Sales Order',
    proformaHeader: row.proformaHeader || 'Proforma / Reservation',
    deliveryHeader: row.deliveryHeader || 'Delivery Note',
    document_header: row.document_header || null,
    updatedAt: row.updatedAt || null,
    updatedBy: row.updatedBy || null
});

/**
 * GET /settings — Authenticated non-secret print/branding settings.
 * NEVER returns telegramBotToken or telegramWebhookSecret.
 */
exports.getSettings = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
        if (rows.length === 0) {
            return res.json(DEFAULT_PUBLIC_SETTINGS);
        }
        res.json(pickPublicFields(rows[0]));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

/**
 * GET /settings/admin — Full settings with masked Telegram token (never plaintext)
 */
exports.getAdminSettings = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
        if (rows.length === 0) {
            return res.json({
                ...DEFAULT_PUBLIC_SETTINGS,
                telegramHasToken: false,
                telegramBotTokenMasked: '',
                telegramChatId: '',
                telegramWebhookSecret: '',
                telegramRequireVerifiedContact: true,
                telegramNotifyOnNewTicket: true,
                telegramNotifyOnLowStock: false,
                telegramNotifyOnLargeSale: false
            });
        }
        const row = rows[0];
        res.json({
            ...pickPublicFields(row),
            telegramHasToken: Boolean(row.telegramBotToken && String(row.telegramBotToken).trim()),
            telegramBotTokenMasked: maskToken(row.telegramBotToken),
            telegramChatId: row.telegramChatId || '',
            telegramWebhookSecret: row.telegramWebhookSecret || '',
            telegramRequireVerifiedContact: row.telegramRequireVerifiedContact !== 0,
            telegramNotifyOnNewTicket: row.telegramNotifyOnNewTicket !== 0,
            telegramNotifyOnLowStock: Boolean(row.telegramNotifyOnLowStock),
            telegramNotifyOnLargeSale: Boolean(row.telegramNotifyOnLargeSale)
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

/**
 * PUT /settings/general (and PUT /settings) — Updates ONLY General, Headers, Footer, Fiscal Year & Logo.
 * NEVER touches telegramBotToken, telegramChatId, or telegramWebhookSecret.
 */
exports.updateGeneralSettings = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const {
            companyName, address, tin, phone, email, website,
            invoiceFooterNote, fiscalYearLabel,
            salesHeader, purchaseHeader, orderHeader, proformaHeader, deliveryHeader,
            document_header
        } = req.body;

        // Validate document_header image MIME & 500 KB decoded limit
        if (document_header && typeof document_header === 'string' && document_header.trim() !== '') {
            const match = document_header.trim().match(ALLOWED_IMAGE_RE);
            if (!match) {
                return res.status(400).json({
                    error: 'Invalid logo format. Please upload a PNG, JPEG, WebP, or SVG image.'
                });
            }
            const base64Body = match[2].replace(/\s+/g, '');
            const decodedBytes = Math.floor((base64Body.length * 3) / 4) - (base64Body.endsWith('==') ? 2 : base64Body.endsWith('=') ? 1 : 0);
            if (decodedBytes > MAX_LOGO_BYTES) {
                return res.status(413).json({
                    error: `Logo image is too large (${Math.round(decodedBytes / 1024)} KB). Maximum allowed size is 500 KB.`
                });
            }
        }

        const updatedBy = req.user?.username || req.user?.firstName || 'Admin';
        const [rows] = await db.query('SELECT id FROM settings LIMIT 1');

        if (rows.length > 0) {
            await db.query(
                `UPDATE settings
                 SET companyName = ?, address = ?, tin = ?, phone = ?, email = ?, website = ?,
                     invoiceFooterNote = ?, fiscalYearLabel = ?,
                     salesHeader = ?, purchaseHeader = ?, orderHeader = ?, proformaHeader = ?, deliveryHeader = ?,
                     document_header = ?, updatedBy = ?
                 WHERE id = ?`,
                [
                    companyName || '', address || '', tin || '', phone || '', email || null, website || null,
                    invoiceFooterNote || null, fiscalYearLabel || null,
                    salesHeader || 'Tax Invoice', purchaseHeader || 'Purchase Order',
                    orderHeader || 'Sales Order', proformaHeader || 'Proforma / Reservation',
                    deliveryHeader || 'Delivery Note', document_header || null, updatedBy, rows[0].id
                ]
            );
        } else {
            await db.query(
                `INSERT INTO settings
                 (companyName, address, tin, phone, email, website, invoiceFooterNote, fiscalYearLabel,
                  salesHeader, purchaseHeader, orderHeader, proformaHeader, deliveryHeader, document_header, updatedBy)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    companyName || '', address || '', tin || '', phone || '', email || null, website || null,
                    invoiceFooterNote || null, fiscalYearLabel || null,
                    salesHeader || 'Tax Invoice', purchaseHeader || 'Purchase Order',
                    orderHeader || 'Sales Order', proformaHeader || 'Proforma / Reservation',
                    deliveryHeader || 'Delivery Note', document_header || null, updatedBy
                ]
            );
        }

        res.json({ message: 'Company & document settings saved successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

/**
 * PUT /settings/telegram — Write-only Bot Token update/clear/preserve + webhook secret & notification flags
 */
exports.updateTelegramSettings = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const {
            newBotToken,
            clearBotToken,
            telegramChatId,
            telegramWebhookSecret,
            telegramRequireVerifiedContact,
            telegramNotifyOnNewTicket,
            telegramNotifyOnLowStock,
            telegramNotifyOnLargeSale
        } = req.body;

        const updatedBy = req.user?.username || 'Admin';
        const [rows] = await db.query('SELECT id, telegramBotToken, telegramWebhookSecret FROM settings LIMIT 1');

        const existingToken = rows.length > 0 ? rows[0].telegramBotToken : null;
        const nextToken = clearBotToken === true
            ? null
            : (newBotToken && String(newBotToken).trim() ? String(newBotToken).trim() : existingToken);

        const nextSecret = (telegramWebhookSecret && String(telegramWebhookSecret).trim())
            ? String(telegramWebhookSecret).trim()
            : (rows.length > 0 && rows[0].telegramWebhookSecret
                ? rows[0].telegramWebhookSecret
                : crypto.randomBytes(16).toString('hex'));

        const reqVerified = telegramRequireVerifiedContact === undefined ? 1 : (telegramRequireVerifiedContact ? 1 : 0);
        const notifyTicket = telegramNotifyOnNewTicket === undefined ? 1 : (telegramNotifyOnNewTicket ? 1 : 0);
        const notifyLow = telegramNotifyOnLowStock ? 1 : 0;
        const notifyLarge = telegramNotifyOnLargeSale ? 1 : 0;

        if (rows.length > 0) {
            await db.query(
                `UPDATE settings
                 SET telegramBotToken = ?, telegramChatId = ?, telegramWebhookSecret = ?,
                     telegramRequireVerifiedContact = ?, telegramNotifyOnNewTicket = ?,
                     telegramNotifyOnLowStock = ?, telegramNotifyOnLargeSale = ?, updatedBy = ?
                 WHERE id = ?`,
                [
                    nextToken, telegramChatId ? String(telegramChatId).trim() : null, nextSecret,
                    reqVerified, notifyTicket, notifyLow, notifyLarge, updatedBy, rows[0].id
                ]
            );
        } else {
            await db.query(
                `INSERT INTO settings
                 (companyName, telegramBotToken, telegramChatId, telegramWebhookSecret,
                  telegramRequireVerifiedContact, telegramNotifyOnNewTicket,
                  telegramNotifyOnLowStock, telegramNotifyOnLargeSale, updatedBy)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    DEFAULT_PUBLIC_SETTINGS.companyName, nextToken,
                    telegramChatId ? String(telegramChatId).trim() : null, nextSecret,
                    reqVerified, notifyTicket, notifyLow, notifyLarge, updatedBy
                ]
            );
        }

        res.json({
            message: 'Telegram configuration updated successfully',
            telegramHasToken: Boolean(nextToken),
            telegramBotTokenMasked: maskToken(nextToken),
            telegramWebhookSecret: nextSecret
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
