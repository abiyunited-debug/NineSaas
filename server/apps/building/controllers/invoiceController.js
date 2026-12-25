const db = require('../config/db');
const { sendTelegramNotification } = require('../services/telegramService');
const {
    formatInvoiceSmsText,
    buildSmsUri,
    normalizeEthiopianPhone,
    extractEthiopianPhones,
    sendPhoneGatewaySms
} = require('../services/smsService');
const {
    saveInvoiceUnits,
    attachInvoicesRelationalData
} = require('../helpers/contractSchemaHelper');

exports.getInvoices = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT i.*, 
                   DATEDIFF(i.dueDate, CURDATE()) as daysUntilDue,
                   c.contractNumber,
                   c.startDate as contractStartDate,
                   c.endDate as contractEndDate,
                   c.renewedToContractId,
                   u.id as unitId,
                   u.name as unitName,
                   b.id as buildingId,
                   b.name as buildingName,
                   t.id as tenantId,
                   t.companyName as tenantCompanyName,
                   t.tin as tenantTin,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone,
                   t.secondContactName as tenantSecondContactName,
                   t.secondPhone as tenantSecondPhone,
                   pm.bankName as paymentMethodName,
                   pm.accountNo as paymentMethodAccount
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            LEFT JOIN payment_methods pm ON i.paymentMethodId = pm.id
            ORDER BY i.id DESC
        `);
        const formatted = await attachInvoicesRelationalData(rows);
        res.json(formatted);
    } catch (e) {
        console.error('getInvoices error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.getInvoiceById = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT i.*, 
                   DATEDIFF(i.dueDate, CURDATE()) as daysUntilDue,
                   c.contractNumber,
                   u.id as unitId,
                   u.name as unitName,
                   u.size as unitSize,
                   b.id as buildingId,
                   b.name as buildingName,
                   b.location as buildingLocation,
                   t.id as tenantId,
                   t.companyName as tenantCompanyName,
                   t.tin as tenantTin,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone,
                   t.secondContactName as tenantSecondContactName,
                   t.secondPhone as tenantSecondPhone,
                   pm.bankName as paymentMethodName,
                   pm.accountNo as paymentMethodAccount
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            LEFT JOIN payment_methods pm ON i.paymentMethodId = pm.id
            WHERE i.id = ?
        `, [req.params.id]);

        if (rows.length === 0) return res.status(404).json({ message: 'Invoice not found' });
        const [formatted] = await attachInvoicesRelationalData(rows);
        res.json(formatted);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createInvoice = async (req, res) => {
    try {
        const {
            contractId, unitPrice, month, months, subtotal, vat, whd, total,
            status, paymentMethodId, reference, fsNumber, invoiceDate, dueDate
        } = req.body;

        if (!contractId || !month) {
            return res.status(400).json({ message: 'Contract and Billing Month are required.' });
        }

        const numMonths = parseInt(months) || parseInt(month) || 1;

        // Check contract duration and existing billed months
        const [[contract]] = await db.query(
            `SELECT id, contractNumber, startDate, endDate,
                    GREATEST(1, ROUND((DATEDIFF(endDate, startDate) + 1) / 30.4375)) as totalContractMonths
             FROM contracts WHERE id = ?`,
            [contractId]
        );

        if (!contract) {
            return res.status(404).json({ message: 'Contract not found.' });
        }

        const totalContractMonths = parseInt(contract.totalContractMonths) || 1;

        // Sum existing non-cancelled billed months for this contract
        const [[billedRow]] = await db.query(
            `SELECT COALESCE(SUM(COALESCE(months, 1)), 0) as billedMonths
             FROM invoices
             WHERE contractId = ? AND status != 'Cancelled'`,
            [contractId]
        );

        const alreadyBilledMonths = parseInt(billedRow.billedMonths) || 0;
        const remainingMonths = Math.max(0, totalContractMonths - alreadyBilledMonths);

        if (numMonths > remainingMonths) {
            return res.status(400).json({
                message: `Cannot invoice for ${numMonths} month(s). This lease contract has a total duration of ${totalContractMonths} month(s), of which ${alreadyBilledMonths} month(s) have already been invoiced. Only ${remainingMonths} month(s) remain.`
            });
        }

        // Generate formatted invoice number: INV-1, INV-2, etc.
        const [[maxRow]] = await db.query('SELECT MAX(id) as maxId FROM invoices');
        const nextId = (maxRow?.maxId || 0) + 1;
        const invoiceNumber = `INV-${nextId}`;

        const priceVal = parseFloat(unitPrice) || 0;
        const subVal = parseFloat(subtotal) || priceVal;
        const vatVal = parseFloat(vat) || 0;
        const whdVal = parseFloat(whd) || 0;
        const totVal = parseFloat(total) || (subVal + vatVal - whdVal);

        const [result] = await db.query(`
            INSERT INTO invoices 
            (invoiceNumber, contractId, unitPrice, months, month, subtotal, vat, whd, total, status, paymentMethodId, reference, fsNumber, invoiceDate, dueDate) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            invoiceNumber,
            contractId,
            priceVal,
            numMonths,
            month,
            subVal,
            vatVal,
            whdVal,
            totVal,
            status || 'Unpaid',
            paymentMethodId || null,
            reference || null,
            fsNumber || null,
            invoiceDate || new Date().toISOString().slice(0, 10),
            dueDate || null
        ]);

        // Record each leased unit separately in invoice_units table
        await saveInvoiceUnits(result.insertId, contractId, numMonths, subVal, vatVal, whdVal, totVal, req.body.invoiceUnits);

        res.status(201).json({ id: result.insertId, invoiceNumber, message: 'Invoice generated successfully' });
    } catch (e) {
        console.error('createInvoice error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.updateInvoice = async (req, res) => {
    try {
        const {
            contractId, unitPrice, month, months, subtotal, vat, whd, total,
            status, paymentMethodId, reference, fsNumber, invoiceDate, dueDate
        } = req.body;

        const numMonths = parseInt(months) || parseInt(month) || 1;

        // Check contract duration and existing billed months (excluding this invoice)
        if (contractId) {
            const [[contract]] = await db.query(
                `SELECT id, contractNumber, startDate, endDate,
                        GREATEST(1, ROUND((DATEDIFF(endDate, startDate) + 1) / 30.4375)) as totalContractMonths
                 FROM contracts WHERE id = ?`,
                [contractId]
            );

            if (contract && status !== 'Cancelled') {
                const totalContractMonths = parseInt(contract.totalContractMonths) || 1;

                const [[billedRow]] = await db.query(
                    `SELECT COALESCE(SUM(COALESCE(months, 1)), 0) as billedMonths
                     FROM invoices
                     WHERE contractId = ? AND status != 'Cancelled' AND id != ?`,
                    [contractId, req.params.id]
                );

                const alreadyBilledMonths = parseInt(billedRow.billedMonths) || 0;
                const remainingMonths = Math.max(0, totalContractMonths - alreadyBilledMonths);

                if (numMonths > remainingMonths) {
                    return res.status(400).json({
                        message: `Cannot invoice for ${numMonths} month(s). This lease contract has a total duration of ${totalContractMonths} month(s), of which ${alreadyBilledMonths} month(s) are billed on other invoices. Maximum allowable for this invoice is ${remainingMonths} month(s).`
                    });
                }
            }
        }

        const priceVal = parseFloat(unitPrice) || 0;
        const subVal = parseFloat(subtotal) || priceVal;
        const vatVal = parseFloat(vat) || 0;
        const whdVal = parseFloat(whd) || 0;
        const totVal = parseFloat(total) || (subVal + vatVal - whdVal);

        await db.query(`
            UPDATE invoices 
            SET contractId = ?, unitPrice = ?, months = ?, month = ?, subtotal = ?, vat = ?, whd = ?, total = ?, 
                status = ?, paymentMethodId = ?, reference = ?, fsNumber = ?, invoiceDate = ?, dueDate = ?
            WHERE id = ?
        `, [
            contractId,
            priceVal,
            numMonths,
            month,
            subVal,
            vatVal,
            whdVal,
            totVal,
            status,
            paymentMethodId || null,
            reference || null,
            fsNumber || null,
            invoiceDate,
            dueDate || null,
            req.params.id
        ]);

        // Re-sync per-unit records in invoice_units table
        await saveInvoiceUnits(req.params.id, contractId, numMonths, subVal, vatVal, whdVal, totVal, req.body.invoiceUnits);

        res.json({ message: 'Invoice updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.payInvoice = async (req, res) => {
    try {
        const { paymentMethodId, reference, fsNumber } = req.body;
        await db.query(`
            UPDATE invoices 
            SET status = 'Paid', paymentMethodId = ?, reference = ?, fsNumber = COALESCE(?, fsNumber)
            WHERE id = ?
        `, [paymentMethodId || null, reference || null, fsNumber || null, req.params.id]);

        res.json({ message: 'Invoice marked as Paid successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteInvoice = async (req, res) => {
    try {
        await db.query('DELETE FROM invoice_units WHERE invoiceId = ?', [req.params.id]);
        await db.query('DELETE FROM invoices WHERE id = ?', [req.params.id]);
        res.json({ message: 'Invoice deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// Check and send Telegram notification for invoices due within <= 15 days or overdue
exports.notifyDueInvoicesTelegram = async (req, res) => {
    try {
        const { id } = req.params; // optional specific invoice ID
        let query = `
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
            WHERE i.status != 'Cancelled'
              AND i.dueDate IS NOT NULL
              AND DATEDIFF(i.dueDate, CURDATE()) <= 15
              AND NOT (
                  i.status = 'Paid' AND (
                      c.renewedToContractId IS NOT NULL
                      OR EXISTS (
                          SELECT 1 FROM invoices i2
                          WHERE i2.contractId = i.contractId
                            AND i2.status != 'Cancelled'
                            AND i2.id != i.id
                            AND (i2.dueDate > i.dueDate OR (i2.dueDate = i.dueDate AND i2.id > i.id))
                      )
                  )
              )
        `;
        const params = [];

        if (id) {
            query += ` AND i.id = ?`;
            params.push(id);
        }

        query += ` ORDER BY daysUntilDue ASC, i.dueDate ASC`;

        const [rawRows] = await db.query(query, params);
        const rows = await attachInvoicesRelationalData(rawRows);

        if (rows.length === 0) {
            return res.json({ 
                success: true, 
                count: 0, 
                message: id ? 'Invoice is not currently due within 15 days or overdue.' : 'No invoices are due within the next 15 days or overdue.' 
            });
        }

        let msg = `🔔 *Payment Due Date Reminder* 🔔\n`;
        msg += `The following *${rows.length} invoice(s)* have upcoming payment deadlines (<= 15 days) or are overdue:\n\n`;

        rows.forEach((inv, idx) => {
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
            if (inv.tenantPhone) msg += `   • *Tenant Phone:* ${inv.tenantPhone}\n`;
            msg += `\n`;
        });

        msg += `Please initiate payment follow-up with the respective tenants.`;

        const result = await sendTelegramNotification(msg);
        if (result.success) {
            return res.json({ 
                success: true, 
                count: rows.length, 
                message: `Telegram payment reminder successfully sent for ${rows.length} invoice(s).` 
            });
        } else {
            return res.status(400).json({ 
                success: false, 
                count: rows.length, 
                message: result.message || 'Failed to send Telegram message. Please check Telegram Bot settings.' 
            });
        }
    } catch (e) {
        console.error('notifyDueInvoicesTelegram error:', e);
        res.status(500).json({ error: e.message });
    }
};

// Send SMS reminder to tenant(s) via Phone Gateway or return direct SMS link
exports.notifyDueInvoicesSms = async (req, res) => {
    try {
        const { id } = req.params;
        const { customPhone, customMessage } = req.body || {};

        const [sRows] = await db.query('SELECT * FROM settings LIMIT 1');
        const cfg = sRows[0] || {};

        let query = `
            SELECT i.*, 
                   DATEDIFF(i.dueDate, CURDATE()) as daysUntilDue,
                   c.contractNumber,
                   u.name as unitName,
                   b.name as buildingName,
                   t.companyName as tenantCompanyName,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone,
                   t.secondContactName as tenantSecondContactName,
                   t.secondPhone as tenantSecondPhone,
                   pm.bankName as paymentMethodName,
                   pm.accountNo as paymentMethodAccount
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            LEFT JOIN payment_methods pm ON i.paymentMethodId = pm.id
            WHERE i.status != 'Cancelled'
        `;
        const params = [];

        if (id) {
            query += ` AND i.id = ?`;
            params.push(id);
        } else {
            query += ` AND i.dueDate IS NOT NULL AND DATEDIFF(i.dueDate, CURDATE()) <= 15
                       AND NOT (
                           i.status = 'Paid' AND (
                               c.renewedToContractId IS NOT NULL
                               OR EXISTS (
                                   SELECT 1 FROM invoices i2
                                   WHERE i2.contractId = i.contractId
                                     AND i2.status != 'Cancelled'
                                     AND i2.id != i.id
                                     AND (i2.dueDate > i.dueDate OR (i2.dueDate = i.dueDate AND i2.id > i.id))
                               )
                           )
                       )`;
        }

        query += ` ORDER BY daysUntilDue ASC, i.dueDate ASC`;

        const [rawRows] = await db.query(query, params);
        const rows = await attachInvoicesRelationalData(rawRows);

        if (rows.length === 0) {
            return res.json({
                success: true,
                count: 0,
                message: id ? 'Invoice not found or cancelled.' : 'No invoices are due within 15 days or overdue.'
            });
        }

        // Single invoice SMS (sends to BOTH primary and secondary tenant phone numbers unless customPhone overrides)
        if (id) {
            const inv = rows[0];
            const targetPhones = customPhone
                ? extractEthiopianPhones(customPhone)
                : extractEthiopianPhones(inv.tenantPhone, inv.tenantSecondPhone);
            const messageText = customMessage || formatInvoiceSmsText(cfg.smsTemplate, inv, cfg.companyName);
            const smsUri = buildSmsUri(targetPhones, messageText);

            if (targetPhones.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: `Tenant "${inv.tenantCompanyName || inv.tenantContactName}" does not have a phone number recorded.`
                });
            }

            const result = await sendPhoneGatewaySms(targetPhones, messageText, cfg);
            return res.status(result.success ? 200 : 400).json({
                ...result,
                phone: targetPhones.join(', '),
                phones: targetPhones,
                message: messageText,
                messageText,
                smsUri,
                smsLinks: [{
                    invoiceId: inv.id,
                    invoiceNumber: inv.invoiceNumber,
                    tenantName: inv.tenantCompanyName || inv.tenantContactName,
                    phone: targetPhones.join(', '),
                    phones: targetPhones,
                    perPhoneLinks: targetPhones.map(p => ({ phone: p, smsUri: buildSmsUri(p, messageText) })),
                    message: messageText,
                    smsUri
                }]
            });
        }

        // Bulk due-date SMS for all due/overdue invoices (includes BOTH primary and secondary phones)
        if (!cfg.smsGatewayMode || cfg.smsGatewayMode === 'PHONE_LINK') {
            // Return list of prepared SMS links if in Direct Phone Link mode
            const smsLinks = rows
                .filter(inv => extractEthiopianPhones(inv.tenantPhone, inv.tenantSecondPhone).length > 0)
                .map(inv => {
                    const text = formatInvoiceSmsText(cfg.smsTemplate, inv, cfg.companyName);
                    const phones = extractEthiopianPhones(inv.tenantPhone, inv.tenantSecondPhone);
                    return {
                        invoiceId: inv.id,
                        invoiceNumber: inv.invoiceNumber,
                        tenantName: inv.tenantCompanyName || inv.tenantContactName,
                        phone: phones.join(', '),
                        phones,
                        perPhoneLinks: phones.map(p => ({ phone: p, smsUri: buildSmsUri(p, text) })),
                        message: text,
                        messageText: text,
                        smsUri: buildSmsUri(phones, text)
                    };
                });
            return res.json({
                success: true,
                mode: 'PHONE_LINK',
                count: smsLinks.length,
                smsLinks,
                prepared: smsLinks,
                message: `Prepared ${smsLinks.length} direct phone SMS reminder(s) (including both primary and secondary tenant numbers).`
            });
        }

        let delivered = 0;
        let totalPhonesSent = 0;
        let failed = 0;
        let lastErr = '';
        for (const inv of rows) {
            const phones = extractEthiopianPhones(inv.tenantPhone, inv.tenantSecondPhone);
            if (phones.length === 0) {
                failed++;
                continue;
            }
            const text = formatInvoiceSmsText(cfg.smsTemplate, inv, cfg.companyName);
            const r = await sendPhoneGatewaySms(phones, text, cfg);
            if (r.success) {
                delivered++;
                totalPhonesSent += phones.length;
            } else {
                failed++;
                lastErr = r.message;
            }
        }

        if (delivered > 0) {
            return res.json({
                success: true,
                mode: cfg.smsGatewayMode,
                count: delivered,
                totalPhonesSent,
                failed,
                message: `Sent SMS reminder via your Phone Gateway to ${delivered} tenant(s) (${totalPhonesSent} phone number(s) total)${failed > 0 ? ` (${failed} failed)` : ''}.`
            });
        } else {
            return res.status(400).json({
                success: false,
                mode: cfg.smsGatewayMode,
                message: lastErr || 'Could not send SMS. Please check your Phone SMS Gateway connection in Settings.'
            });
        }
    } catch (e) {
        console.error('notifyDueInvoicesSms error:', e);
        res.status(500).json({ error: e.message });
    }
};

