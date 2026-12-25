const axios = require('axios');
const db = require('../config/db');

const DEFAULT_SMS_TEMPLATE = 'ሰላም {tenantName}፣ የ{unitName} ({buildingName}) የ{month} የቤት ኪራይ ክፍያ ብር {total} (ደረሰኝ #{invoiceNumber}) የመክፈያ ቀን {dueDate} ({statusText}) ስለሆነ በወቅቱ እንዲከፍሉ በአክብሮት እናሳስባለን። - {companyName}';

function normalizeSingleEthiopianPhone(raw) {
    if (!raw) return '';
    const digitsAndPlus = String(raw).trim().replace(/[^\d+]/g, '');
    if (!digitsAndPlus) return '';
    if (digitsAndPlus.startsWith('09') && digitsAndPlus.length === 10) {
        return '+251' + digitsAndPlus.slice(1);
    }
    if (digitsAndPlus.startsWith('07') && digitsAndPlus.length === 10) {
        return '+251' + digitsAndPlus.slice(1);
    }
    if (digitsAndPlus.startsWith('9') && digitsAndPlus.length === 9) {
        return '+251' + digitsAndPlus;
    }
    if (digitsAndPlus.startsWith('7') && digitsAndPlus.length === 9) {
        return '+251' + digitsAndPlus;
    }
    if (digitsAndPlus.startsWith('251') && digitsAndPlus.length === 12) {
        return '+' + digitsAndPlus;
    }
    return digitsAndPlus;
}

/**
 * Extracts and normalizes all unique phone numbers from one or more inputs
 * (e.g. primary contactPhone, secondPhone, or slash/comma-separated numbers).
 */
function extractEthiopianPhones(...phoneInputs) {
    const result = [];
    const seen = new Set();

    const processValue = (val) => {
        if (!val) return;
        if (Array.isArray(val)) {
            val.forEach(processValue);
            return;
        }
        const parts = String(val).split(/[\/,;\n\r]+/);
        for (const part of parts) {
            const normalized = normalizeSingleEthiopianPhone(part);
            if (normalized && normalized.replace(/\D/g, '').length >= 9 && !seen.has(normalized)) {
                seen.add(normalized);
                result.push(normalized);
            }
        }
    };

    phoneInputs.forEach(processValue);
    return result;
}

function normalizeEthiopianPhone(phone) {
    const phones = extractEthiopianPhones(phone);
    return phones[0] || '';
}

function formatInvoiceSmsText(template, inv, companyName = 'Building Management') {
    const tpl = (template && template.trim()) ? template : DEFAULT_SMS_TEMPLATE;
    const dueStr = inv.dueDate ? new Date(inv.dueDate).toISOString().slice(0, 10) : 'Due Now';
    const bankStr = inv.paymentMethodName
        ? `${inv.paymentMethodName} (${inv.paymentMethodAccount || ''})`
        : 'our registered bank account';

    const days = Number(inv.daysUntilDue ?? 0);
    let statusText = `${days} ቀን ይቀረዋል (Due in ${days}d)`;
    if (days < 0) statusText = `${Math.abs(days)} ቀን አልፎታል (Overdue by ${Math.abs(days)}d)`;
    else if (days === 0) statusText = 'ዛሬ ይከፈላል (Due Today)';

    const formattedTotal = Number(inv.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const tenantDisplay = inv.tenantCompanyName || inv.tenantContactName || 'Tenant';
    const contactDisplay = inv.tenantContactName || inv.tenantCompanyName || 'Tenant';

    return tpl
        .replace(/\{tenantName\}/gi, tenantDisplay)
        .replace(/\{tenant\}/gi, tenantDisplay)
        .replace(/\{contactName\}/gi, contactDisplay)
        .replace(/\{contact\}/gi, contactDisplay)
        .replace(/\{invoiceNumber\}/gi, inv.invoiceNumber || '')
        .replace(/\{invoiceNo\}/gi, inv.invoiceNumber || '')
        .replace(/\{unitName\}/gi, inv.unitName || '')
        .replace(/\{unit\}/gi, inv.unitName || '')
        .replace(/\{buildingName\}/gi, inv.buildingName || '')
        .replace(/\{building\}/gi, inv.buildingName || '')
        .replace(/\{total\}/gi, formattedTotal)
        .replace(/\{amount\}/gi, formattedTotal)
        .replace(/\{dueDate\}/gi, dueStr)
        .replace(/\{month\}/gi, inv.month || '')
        .replace(/\{period\}/gi, inv.month || '')
        .replace(/\{statusText\}/gi, statusText)
        .replace(/\{bank\}/gi, bankStr)
        .replace(/\{companyName\}/gi, companyName || 'Building Management')
        .replace(/\{company\}/gi, companyName || 'Building Management');
}

function buildSmsUri(phoneOrPhones, message) {
    const cleanPhones = extractEthiopianPhones(phoneOrPhones);
    const joined = cleanPhones.join(',');
    return `sms:${joined}?body=${encodeURIComponent(message || '')}`;
}

/**
 * Sends an SMS to one or both/multiple phone numbers using the user's configured Phone SMS Gateway
 */
async function sendPhoneGatewaySms(phoneOrPhones, message, customSettings = null) {
    const cleanPhones = extractEthiopianPhones(phoneOrPhones);
    if (cleanPhones.length === 0) {
        return { success: false, message: 'Tenant phone number is missing or invalid.' };
    }

    const joinedPhones = cleanPhones.join(', ');

    let cfg = customSettings;
    if (!cfg) {
        const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
        cfg = rows[0] || {};
    }

    const mode = cfg.smsGatewayMode || 'PHONE_LINK';

    if (mode === 'PHONE_LINK') {
        return {
            success: true,
            mode: 'PHONE_LINK',
            phone: joinedPhones,
            phones: cleanPhones,
            smsUri: buildSmsUri(cleanPhones, message),
            perPhoneLinks: cleanPhones.map(p => ({ phone: p, smsUri: buildSmsUri(p, message) })),
            message: `Direct Phone SMS link ready for ${cleanPhones.length} phone number(s): ${joinedPhones}`
        };
    }

    try {
        if (mode === 'ANDROID_WIFI') {
            const rawUrl = (cfg.smsGatewayUrl || '').trim();
            if (!rawUrl) {
                return { success: false, message: 'Phone Wi-Fi Gateway URL is not configured in Settings -> Telegram & Phone SMS.' };
            }
            const user = (cfg.smsGatewayUser || '').trim();
            const pass = (cfg.smsGatewayPass || '').trim();

            const headers = { 'Content-Type': 'application/json' };
            if (user && pass) {
                const basicAuth = Buffer.from(`${user}:${pass}`).toString('base64');
                headers['Authorization'] = `Basic ${basicAuth}`;
            } else if (pass) {
                headers['Authorization'] = pass;
            }

            // Send to each phone so both CAPCOM6 ("phoneNumbers": [...]) and Traccar ("to": "...") deliver to both numbers without duplicate/missed issues
            for (const singlePhone of cleanPhones) {
                const payload = {
                    message,
                    phoneNumbers: [singlePhone],
                    to: singlePhone
                };
                await axios.post(rawUrl, payload, { headers, timeout: 10000 });
            }

            return {
                success: true,
                mode: 'ANDROID_WIFI',
                phone: joinedPhones,
                phones: cleanPhones,
                message: `SMS sent via Android Phone Wi-Fi Gateway to ${cleanPhones.length} number(s): ${joinedPhones}`
            };
        }

        if (mode === 'TEXTBEE') {
            const deviceId = (cfg.smsGatewayUser || '').trim();
            const apiKey = (cfg.smsGatewayPass || '').trim();
            if (!deviceId || !apiKey) {
                return { success: false, message: 'TextBee Device ID and API Key are required in Settings -> Telegram & Phone SMS.' };
            }
            const url = `https://api.textbee.dev/api/v1/gateway/devices/${encodeURIComponent(deviceId)}/send-sms`;
            await axios.post(
                url,
                { recipients: cleanPhones, message },
                { headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' }, timeout: 12000 }
            );
            return {
                success: true,
                mode: 'TEXTBEE',
                phone: joinedPhones,
                phones: cleanPhones,
                message: `SMS sent via your Android Phone (TextBee) to ${cleanPhones.length} number(s): ${joinedPhones}`
            };
        }

        if (mode === 'CUSTOM_HTTP') {
            const rawUrl = (cfg.smsGatewayUrl || '').trim();
            if (!rawUrl) {
                return { success: false, message: 'Custom SMS Gateway URL is required in Settings -> Telegram & Phone SMS.' };
            }
            const headers = { 'Content-Type': 'application/json' };
            if (cfg.smsGatewayPass) {
                headers['Authorization'] = cfg.smsGatewayPass.startsWith('Bearer ')
                    ? cfg.smsGatewayPass
                    : `Bearer ${cfg.smsGatewayPass}`;
            }
            for (const singlePhone of cleanPhones) {
                await axios.post(
                    rawUrl,
                    {
                        to: singlePhone,
                        phone: singlePhone,
                        recipients: [singlePhone],
                        phoneNumbers: [singlePhone],
                        message,
                        text: message
                    },
                    { headers, timeout: 12000 }
                );
            }
            return {
                success: true,
                mode: 'CUSTOM_HTTP',
                phone: joinedPhones,
                phones: cleanPhones,
                message: `SMS sent via Custom Phone Gateway to ${cleanPhones.length} number(s): ${joinedPhones}`
            };
        }

        return { success: false, message: `Unsupported SMS gateway mode: ${mode}` };
    } catch (err) {
        const errDetail = err.response?.data?.message || err.response?.data?.error || err.message;
        return {
            success: false,
            mode,
            phone: joinedPhones,
            phones: cleanPhones,
            smsUri: buildSmsUri(cleanPhones, message),
            message: `Gateway error (${joinedPhones}): ${errDetail}`
        };
    }
}

module.exports = {
    DEFAULT_SMS_TEMPLATE,
    normalizeEthiopianPhone,
    extractEthiopianPhones,
    formatInvoiceSmsText,
    buildSmsUri,
    sendPhoneGatewaySms
};
