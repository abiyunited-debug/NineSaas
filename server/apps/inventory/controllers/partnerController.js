const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');

// ─── Shared Normalization & Validation Helpers ───────────────────
const normalizePhoneDigits = (raw) => {
    if (raw === null || raw === undefined) return '';
    let digits = String(raw).replace(/\D/g, '');
    if (digits.startsWith('251') && digits.length === 12) {
        digits = '0' + digits.slice(3);
    }
    return digits;
};

const normalizeTin = (rawTin) => {
    const digits = (rawTin || '').toString().replace(/\D/g, '');
    if (!digits) return '0000000000';
    if (digits.length === 9) return digits.padStart(10, '0');
    return digits;
};

const normalizePartnerType = (rawType, tin) => {
    const t = (rawType || '').toString().trim().toLowerCase();
    if (t === 'personal' || t === 'individual') return 'Personal';
    if (t === 'company' || t === 'business') return 'Company';
    return tin && tin !== '0000000000' ? 'Company' : 'Personal';
};

function validateAndNormalizePartner(raw, roleLabel = 'Partner') {
    const name = (raw.name || '').toString().trim();
    if (!name) return { error: `${roleLabel} name is required` };

    const tin = normalizeTin(raw.tin);
    const partnerType = normalizePartnerType(raw.partnerType, tin);
    const phone1 = normalizePhoneDigits(raw.phone1);
    const phone2 = normalizePhoneDigits(raw.phone2);

    if (!/^\d{10}$/.test(tin)) {
        return { error: `TIN must be 10 digits (got: '${tin || raw.tin}')` };
    }

    if (partnerType === 'Company') {
        if (tin === '0000000000') {
            return { error: `Company ${roleLabel.toLowerCase()} must have a valid 10-digit unique TIN (cannot be 0000000000)` };
        }
    } else {
        if (!phone1 || phone1.length < 9) {
            return { error: `Personal ${roleLabel.toLowerCase()} must have a valid Primary Phone (at least 9 digits)` };
        }
    }

    const contactName = partnerType === 'Company' ? ((raw.contactName || '').toString().trim() || null) : null;
    const contactPosition = partnerType === 'Company' ? ((raw.contactPosition || '').toString().trim() || null) : null;
    const address = (raw.address || '').toString().trim() || null;

    return {
        data: {
            partnerType,
            name,
            contactName,
            contactPosition,
            tin,
            phone1: phone1 || null,
            phone2: phone2 || null,
            address
        }
    };
}

async function resolveSalesPerson(connection, salesPersonId, fallbackName) {
    if (!salesPersonId) {
        return { salesPersonId: null, salesPersonName: (fallbackName || '').toString().trim() || null };
    }
    const [[u]] = await connection.query(
        "SELECT id, username, TRIM(CONCAT(COALESCE(firstName, ''), ' ', COALESCE(lastName, ''))) AS fullName FROM users WHERE id = ?",
        [salesPersonId]
    );
    if (!u) {
        return { salesPersonId: null, salesPersonName: (fallbackName || '').toString().trim() || null };
    }
    const resolvedName = (u.fullName && u.fullName.trim()) ? u.fullName.trim() : u.username;
    return { salesPersonId: u.id, salesPersonName: resolvedName };
}

async function nextPartnerId(connection, table, prefix) {
    await connection.query('INSERT IGNORE INTO id_sequences (prefix, last_val) VALUES (?, 0)', [prefix]);
    const [[seqRow]] = await connection.query('SELECT last_val FROM id_sequences WHERE prefix = ? FOR UPDATE', [prefix]);
    const [[maxRow]] = await connection.query(
        `SELECT MAX(CAST(SUBSTRING(id, ?) AS UNSIGNED)) AS maxId FROM \`${table}\` WHERE id LIKE ?`,
        [prefix.length + 1, `${prefix}%`]
    );
    const nextVal = Math.max(Number(seqRow?.last_val || 0), Number(maxRow?.maxId || 0)) + 1;
    await connection.query('UPDATE id_sequences SET last_val = ? WHERE prefix = ?', [nextVal, prefix]);
    return `${prefix}${String(nextVal).padStart(4, '0')}`;
}

async function checkCustomerReferences(connection, customerId) {
    const [[counts]] = await connection.query(`
        SELECT
            (SELECT COUNT(*) FROM sales WHERE CustomerId = ?) AS salesCount,
            (SELECT COUNT(*) FROM credit_sales WHERE CustomerId = ?) AS creditCount,
            (SELECT COUNT(*) FROM proforma WHERE CustomerId = ?) AS proformaCount,
            (SELECT COUNT(*) FROM salesorder WHERE CustomerId = ?) AS orderCount,
            (SELECT COUNT(*) FROM sale_deposits WHERE CustomerId = ?) AS depositCount,
            (SELECT COUNT(*) FROM standalonedelivery WHERE CustomerId = ?) AS consignmentCount,
            (SELECT COUNT(*) FROM customer_wallet WHERE CustomerId = ?) AS walletRows,
            (SELECT COALESCE(SUM(AvailableBalance), 0) FROM customer_wallet_balance WHERE CustomerId = ?) AS walletBal,
            (SELECT COUNT(*) FROM customer_ledger WHERE CustomerId = ?) AS ledgerCount
    `, [customerId, customerId, customerId, customerId, customerId, customerId, customerId, customerId, customerId]);

    const lockReasons = [];
    if (counts.salesCount > 0) lockReasons.push(`${counts.salesCount} sale invoice(s)`);
    if (counts.creditCount > 0) lockReasons.push(`${counts.creditCount} credit sale record(s)`);
    if (counts.orderCount > 0) lockReasons.push(`${counts.orderCount} sales order(s)`);
    if (counts.proformaCount > 0) lockReasons.push(`${counts.proformaCount} proforma(s)`);
    if (counts.depositCount > 0) lockReasons.push(`${counts.depositCount} sale deposit(s)`);
    if (counts.consignmentCount > 0) lockReasons.push(`${counts.consignmentCount} consignment delivery(s)`);
    if (counts.walletRows > 0 || parseFloat(counts.walletBal || 0) !== 0) lockReasons.push(`customer wallet history (Bal: ETB ${parseFloat(counts.walletBal || 0).toFixed(2)})`);
    if (counts.ledgerCount > 0) lockReasons.push(`${counts.ledgerCount} customer ledger entry(s)`);
    return lockReasons;
}

async function checkVendorReferences(connection, vendorId) {
    const [[counts]] = await connection.query(`
        SELECT
            (SELECT COUNT(*) FROM purchase WHERE VendorId = ?) AS purchaseCount,
            (SELECT COUNT(*) FROM credit_purchases WHERE VendorId = ?) AS creditCount,
            (SELECT COUNT(*) FROM purchase_deposits WHERE VendorId = ?) AS depositCount,
            (SELECT COUNT(*) FROM vendor_wallet WHERE VendorId = ?) AS walletRows,
            (SELECT COALESCE(SUM(AvailableBalance), 0) FROM vendor_wallet_balance WHERE VendorId = ?) AS walletBal,
            (SELECT COUNT(*) FROM vendor_ledger WHERE VendorId = ?) AS ledgerCount
    `, [vendorId, vendorId, vendorId, vendorId, vendorId, vendorId]);

    const lockReasons = [];
    if (counts.purchaseCount > 0) lockReasons.push(`${counts.purchaseCount} purchase bill(s)`);
    if (counts.creditCount > 0) lockReasons.push(`${counts.creditCount} AP credit record(s)`);
    if (counts.depositCount > 0) lockReasons.push(`${counts.depositCount} purchase payment(s)`);
    if (counts.walletRows > 0 || parseFloat(counts.walletBal || 0) !== 0) lockReasons.push(`vendor wallet history (Bal: ETB ${parseFloat(counts.walletBal || 0).toFixed(2)})`);
    if (counts.ledgerCount > 0) lockReasons.push(`${counts.ledgerCount} vendor ledger entry(s)`);
    return lockReasons;
}

// ─── Vendor Types ────────────────────────────────────────────────
exports.getVendorTypes = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT vt.*, COALESCE(v.cnt, 0) AS vendorCount
            FROM vendor_types vt
            LEFT JOIN (SELECT vendorTypeId, COUNT(*) AS cnt FROM vendors GROUP BY vendorTypeId) v ON v.vendorTypeId = vt.id
            ORDER BY vt.name ASC
        `);
        res.json(rows);
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.createVendorType = async (req, res) => {
    try {
        const name = (req.body.name || '').toString().trim();
        if (!name) return res.status(400).json({ message: 'Vendor type name is required' });
        const [dup] = await db.query('SELECT id FROM vendor_types WHERE LOWER(name) = LOWER(?)', [name]);
        if (dup.length > 0) return res.status(400).json({ message: `Vendor type '${name}' already exists` });
        const [result] = await db.query('INSERT INTO vendor_types (name) VALUES (?)', [name]);
        res.status(201).json({ id: result.insertId, name, message: 'Vendor type created' });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.updateVendorType = async (req, res) => {
    try {
        const name = (req.body.name || '').toString().trim();
        if (!name) return res.status(400).json({ message: 'Vendor type name is required' });
        const [dup] = await db.query('SELECT id FROM vendor_types WHERE LOWER(name) = LOWER(?) AND id != ?', [name, req.params.id]);
        if (dup.length > 0) return res.status(400).json({ message: `Vendor type '${name}' already exists` });
        await db.query('UPDATE vendor_types SET name=? WHERE id=?', [name, req.params.id]);
        res.json({ message: 'Vendor type updated' });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.deleteVendorType = async (req, res) => {
    try {
        const [[cnt]] = await db.query('SELECT COUNT(*) AS c FROM vendors WHERE vendorTypeId = ?', [req.params.id]);
        if (Number(cnt?.c || 0) > 0) {
            return res.status(409).json({ message: `Cannot delete this vendor type because it is assigned to ${cnt.c} vendor(s).` });
        }
        await db.query('DELETE FROM vendor_types WHERE id=?', [req.params.id]);
        res.json({ message: 'Vendor type deleted' });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

// ─── Customers ───────────────────────────────────────────────────
exports.getCustomers = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT c.*,
                u.username AS salesPersonUsername,
                u.firstName AS salesPersonFirstName,
                u.lastName AS salesPersonLastName,
                r.role AS salesPersonRole,
                COALESCE(sl.salesCount, 0) AS salesCount,
                COALESCE(sl.totalSales, 0) AS totalSales,
                COALESCE(cs.arBalance, 0) AS arBalance,
                COALESCE(cw.walletBalance, 0) AS walletBalance,
                (
                    COALESCE(sl.salesCount, 0) > 0 OR
                    COALESCE(cs.creditCount, 0) > 0 OR
                    COALESCE(cw.walletRows, 0) > 0 OR
                    COALESCE(cl.ledgerCount, 0) > 0 OR
                    COALESCE(sd.depCount, 0) > 0 OR
                    COALESCE(so.orderCount, 0) > 0 OR
                    COALESCE(pf.profCount, 0) > 0
                ) AS isLocked
            FROM customers c
            LEFT JOIN users u ON c.salesPersonId = u.id
            LEFT JOIN roles r ON u.roleId = r.roleId
            LEFT JOIN (SELECT CustomerId, COUNT(*) AS salesCount, SUM(TotalPrice) AS totalSales FROM sales GROUP BY CustomerId) sl ON sl.CustomerId = c.id
            LEFT JOIN (SELECT CustomerId, COUNT(*) AS creditCount, SUM(CASE WHEN Status != 'Settled' THEN RemainingAmount ELSE 0 END) AS arBalance FROM credit_sales GROUP BY CustomerId) cs ON cs.CustomerId = c.id
            LEFT JOIN (SELECT CustomerId, COUNT(*) AS walletRows, SUM(AvailableBalance) AS walletBalance FROM customer_wallet GROUP BY CustomerId) cw ON cw.CustomerId = c.id
            LEFT JOIN (SELECT CustomerId, COUNT(*) AS ledgerCount FROM customer_ledger GROUP BY CustomerId) cl ON cl.CustomerId = c.id
            LEFT JOIN (SELECT CustomerId, COUNT(*) AS depCount FROM sale_deposits GROUP BY CustomerId) sd ON sd.CustomerId = c.id
            LEFT JOIN (SELECT CustomerId, COUNT(*) AS orderCount FROM salesorder GROUP BY CustomerId) so ON so.CustomerId = c.id
            LEFT JOIN (SELECT CustomerId, COUNT(*) AS profCount FROM proforma GROUP BY CustomerId) pf ON pf.CustomerId = c.id
            ORDER BY c.isActive DESC, c.name ASC
        `);

        const formatted = rows.map(r => {
            const fullRep = `${r.salesPersonFirstName || ''} ${r.salesPersonLastName || ''}`.trim();
            return {
                ...r,
                isActive: r.isActive === undefined ? true : (r.isActive === 1 || r.isActive === true),
                isLocked: r.isLocked === 1 || r.isLocked === true,
                arBalance: parseFloat(r.arBalance || 0),
                walletBalance: parseFloat(r.walletBalance || 0),
                totalSales: parseFloat(r.totalSales || 0),
                resolvedSalesRep: fullRep || r.salesPersonUsername || r.salesPersonName || ''
            };
        });
        res.json(formatted);
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.createCustomer = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { error, data } = validateAndNormalizePartner(req.body, 'Customer');
        if (error) return res.status(400).json({ message: error });

        const telegramChatId = (req.body.telegramChatId || '').toString().trim() || null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        if (data.tin !== '0000000000') {
            const [existingTin] = await connection.query('SELECT id, name FROM customers WHERE tin = ? FOR UPDATE', [data.tin]);
            if (existingTin.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Customer TIN '${data.tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
        }
        if (data.partnerType === 'Personal') {
            const [existingPhone] = await connection.query(
                "SELECT id, name FROM customers WHERE partnerType = 'Personal' AND phone1 = ? FOR UPDATE",
                [data.phone1]
            );
            if (existingPhone.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Phone '${data.phone1}' is already registered to Personal customer ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
        }

        const { salesPersonId, salesPersonName } = await resolveSalesPerson(connection, req.body.salesPersonId, req.body.salesPersonName);
        const id = await nextPartnerId(connection, 'customers', 'CUS');

        await connection.query(
            'INSERT INTO customers (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, telegramChatId, salesPersonId, salesPersonName, isActive) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)',
            [id, data.partnerType, data.name, data.contactName, data.contactPosition, data.tin, data.phone1, data.phone2, data.address, telegramChatId, salesPersonId, salesPersonName]
        );

        await connection.commit();
        res.status(201).json({ message: 'Customer created', id });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Server error', error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateCustomer = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { error, data } = validateAndNormalizePartner(req.body, 'Customer');
        if (error) return res.status(400).json({ message: error });

        const telegramChatId = (req.body.telegramChatId || '').toString().trim() || null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        if (data.tin !== '0000000000') {
            const [existingTin] = await connection.query('SELECT id, name FROM customers WHERE tin = ? AND id != ? FOR UPDATE', [data.tin, req.params.id]);
            if (existingTin.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Customer TIN '${data.tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
        }
        if (data.partnerType === 'Personal') {
            const [existingPhone] = await connection.query(
                "SELECT id, name FROM customers WHERE partnerType = 'Personal' AND phone1 = ? AND id != ? FOR UPDATE",
                [data.phone1, req.params.id]
            );
            if (existingPhone.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Phone '${data.phone1}' is already registered to Personal customer ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
        }

        const { salesPersonId, salesPersonName } = await resolveSalesPerson(connection, req.body.salesPersonId, req.body.salesPersonName);

        await connection.query(
            'UPDATE customers SET partnerType=?, name=?, contactName=?, contactPosition=?, tin=?, phone1=?, phone2=?, address=?, telegramChatId=?, salesPersonId=?, salesPersonName=? WHERE id=?',
            [data.partnerType, data.name, data.contactName, data.contactPosition, data.tin, data.phone1, data.phone2, data.address, telegramChatId, salesPersonId, salesPersonName, req.params.id]
        );

        await connection.commit();
        res.json({ message: 'Customer updated' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Server error', error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getCustomerActivity = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const customerId = req.params.id;

        const [salesRows] = await db.query(`
            SELECT s.ID as docId, s.Date as date, s.TotalPrice as amount,
                pm.name as pmName, cs.Status as creditStatus
            FROM sales s
            LEFT JOIN paymentmethod pm ON s.PaymentMethodId = pm.id
            LEFT JOIN credit_sales cs ON cs.SalesId = s.ID
            WHERE s.CustomerId = ?
            ORDER BY s.Date DESC
            LIMIT 10
        `, [customerId]);

        const [delRows] = await db.query(`
            SELECT d.ID as docId, d.Date as date, d.Type as delType, d.Status as status
            FROM delivery d
            LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            LEFT JOIN sales s ON sld.SalesId = s.ID
            WHERE sd.CustomerId = ? OR s.CustomerId = ?
            ORDER BY d.Date DESC
            LIMIT 10
        `, [customerId, customerId]);

        const [[stats]] = await db.query(`
            SELECT
                (SELECT COUNT(*) FROM credit_sales WHERE CustomerId = ? AND Status != 'Settled') AS openCreditsCount,
                (SELECT COUNT(DISTINCT d.ID) FROM delivery d
                 LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
                 LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
                 LEFT JOIN sales s ON sld.SalesId = s.ID
                 WHERE sd.CustomerId = ? OR s.CustomerId = ?) AS deliveriesCount
        `, [customerId, customerId, customerId]);

        const activity = [];
        for (const s of salesRows) {
            const st = s.creditStatus && s.creditStatus !== 'Settled' ? (s.creditStatus === 'Partial' ? 'Partial' : 'Credit') : 'Paid';
            const mode = s.pmName ? `Sale Invoice (${s.pmName})` : (st === 'Credit' ? 'Sale Invoice (Credit)' : 'Sale Invoice');
            activity.push({ docId: s.docId, date: s.date, activity: mode, status: st, amount: parseFloat(s.amount || 0) });
        }
        for (const d of delRows) {
            activity.push({
                docId: d.docId,
                date: d.date,
                activity: d.delType === 'Standalone' ? 'Consignment Delivery' : 'Sale Delivery',
                status: d.status || 'Pending',
                amount: null
            });
        }

        activity.sort((a, b) => new Date(b.date) - new Date(a.date));
        const lockReasons = await checkCustomerReferences(db, customerId);

        res.json({
            openCreditsCount: Number(stats?.openCreditsCount || 0),
            deliveriesCount: Number(stats?.deliveriesCount || 0),
            lockReasons,
            recentActivity: activity.slice(0, 7)
        });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.getVendorActivity = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const vendorId = req.params.id;

        const [purRows] = await db.query(`
            SELECT p.ID as docId, p.Date as date, p.TotalPrice as amount,
                pm.name as pmName, cp.Status as creditStatus
            FROM purchase p
            LEFT JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
            LEFT JOIN credit_purchases cp ON cp.PurchaseId = p.ID
            WHERE p.VendorId = ?
            ORDER BY p.Date DESC
            LIMIT 10
        `, [vendorId]);

        const [depRows] = await db.query(`
            SELECT id as docId, DepositDate as date, DepositAmount as amount, PurchaseId
            FROM purchase_deposits
            WHERE VendorId = ?
            ORDER BY DepositDate DESC
            LIMIT 10
        `, [vendorId]);

        const [[stats]] = await db.query(`
            SELECT
                (SELECT COUNT(*) FROM credit_purchases WHERE VendorId = ? AND Status != 'Settled') AS openCreditsCount,
                (SELECT COUNT(*) FROM purchase_deposits WHERE VendorId = ?) AS paymentsCount
        `, [vendorId, vendorId]);

        const activity = [];
        for (const p of purRows) {
            const st = p.creditStatus && p.creditStatus !== 'Settled' ? (p.creditStatus === 'Partial' ? 'Partial' : 'Credit') : 'Paid';
            const mode = p.pmName ? `Purchase Bill (${p.pmName})` : (st === 'Credit' ? 'Purchase Bill (AP Credit)' : 'Purchase Bill');
            activity.push({ docId: p.docId, date: p.date, activity: mode, status: st, amount: parseFloat(p.amount || 0) });
        }
        for (const d of depRows) {
            activity.push({
                docId: d.docId,
                date: d.date,
                activity: d.PurchaseId ? `Vendor Payment (${d.PurchaseId})` : 'Vendor Payment',
                status: 'Paid',
                amount: parseFloat(d.amount || 0)
            });
        }

        activity.sort((a, b) => new Date(b.date) - new Date(a.date));
        const lockReasons = await checkVendorReferences(db, vendorId);

        res.json({
            openCreditsCount: Number(stats?.openCreditsCount || 0),
            paymentsCount: Number(stats?.paymentsCount || 0),
            lockReasons,
            recentActivity: activity.slice(0, 7)
        });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.archiveCustomer = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [[existing]] = await db.query('SELECT id, isActive FROM customers WHERE id = ?', [req.params.id]);
        if (!existing) return res.status(404).json({ message: 'Customer not found' });
        const nextState = req.body.isActive !== undefined ? (req.body.isActive ? 1 : 0) : (existing.isActive ? 0 : 1);
        await db.query('UPDATE customers SET isActive = ? WHERE id = ?', [nextState, req.params.id]);
        res.json({ message: nextState ? 'Customer reactivated' : 'Customer archived', isActive: Boolean(nextState) });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.deleteCustomer = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[existing]] = await connection.query('SELECT id, name FROM customers WHERE id = ? FOR UPDATE', [req.params.id]);
        if (!existing) {
            await connection.rollback();
            return res.status(404).json({ message: 'Customer not found' });
        }

        const lockReasons = await checkCustomerReferences(connection, req.params.id);
        if (lockReasons.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: `Cannot permanently delete ${existing.name} because it has linked financial/transaction history (${lockReasons.join(', ')}). Archive this customer instead to preserve accounting integrity.`,
                lockReasons
            });
        }

        await connection.query('DELETE FROM customers WHERE id = ?', [req.params.id]);
        await connection.commit();
        res.json({ message: 'Customer deleted' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Server error', error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── Vendors ─────────────────────────────────────────────────────
exports.getVendors = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT v.*,
                vt.name AS vendorTypeName,
                COALESCE(pr.purchaseCount, 0) AS purchaseCount,
                COALESCE(pr.totalPurchased, 0) AS totalPurchased,
                COALESCE(cp.apBalance, 0) AS apBalance,
                COALESCE(vw.walletBalance, 0) AS walletBalance,
                (
                    COALESCE(pr.purchaseCount, 0) > 0 OR
                    COALESCE(cp.creditCount, 0) > 0 OR
                    COALESCE(vw.walletRows, 0) > 0 OR
                    COALESCE(vl.ledgerCount, 0) > 0 OR
                    COALESCE(pd.depCount, 0) > 0
                ) AS isLocked
            FROM vendors v
            LEFT JOIN vendor_types vt ON v.vendorTypeId = vt.id
            LEFT JOIN (SELECT VendorId, COUNT(*) AS purchaseCount, SUM(TotalPrice) AS totalPurchased FROM purchase GROUP BY VendorId) pr ON pr.VendorId = v.id
            LEFT JOIN (SELECT VendorId, COUNT(*) AS creditCount, SUM(CASE WHEN Status != 'Settled' THEN RemainingAmount ELSE 0 END) AS apBalance FROM credit_purchases GROUP BY VendorId) cp ON cp.VendorId = v.id
            LEFT JOIN (SELECT VendorId, COUNT(*) AS walletRows, SUM(AvailableBalance) AS walletBalance FROM vendor_wallet GROUP BY VendorId) vw ON vw.VendorId = v.id
            LEFT JOIN (SELECT VendorId, COUNT(*) AS ledgerCount FROM vendor_ledger GROUP BY VendorId) vl ON vl.VendorId = v.id
            LEFT JOIN (SELECT VendorId, COUNT(*) AS depCount FROM purchase_deposits GROUP BY VendorId) pd ON pd.VendorId = v.id
            ORDER BY v.isActive DESC, v.name ASC
        `);

        res.json(rows.map(r => ({
            ...r,
            isActive: r.isActive === undefined ? true : (r.isActive === 1 || r.isActive === true),
            isLocked: r.isLocked === 1 || r.isLocked === true,
            apBalance: parseFloat(r.apBalance || 0),
            walletBalance: parseFloat(r.walletBalance || 0),
            totalPurchased: parseFloat(r.totalPurchased || 0)
        })));
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.createVendor = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { error, data } = validateAndNormalizePartner(req.body, 'Vendor');
        if (error) return res.status(400).json({ message: error });

        const vendorTypeId = req.body.vendorTypeId || null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        if (data.tin !== '0000000000') {
            const [existingTin] = await connection.query('SELECT id, name FROM vendors WHERE tin = ? FOR UPDATE', [data.tin]);
            if (existingTin.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Vendor TIN '${data.tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
        }
        if (data.partnerType === 'Personal') {
            const [existingPhone] = await connection.query(
                "SELECT id, name FROM vendors WHERE partnerType = 'Personal' AND phone1 = ? FOR UPDATE",
                [data.phone1]
            );
            if (existingPhone.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Phone '${data.phone1}' is already registered to Personal vendor ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
        }

        const id = await nextPartnerId(connection, 'vendors', 'VEN');

        await connection.query(
            'INSERT INTO vendors (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, vendorTypeId, isActive) VALUES (?,?,?,?,?,?,?,?,?,?,1)',
            [id, data.partnerType, data.name, data.contactName, data.contactPosition, data.tin, data.phone1, data.phone2, data.address, vendorTypeId]
        );

        await connection.commit();
        res.status(201).json({ message: 'Vendor created', id });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Server error', error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateVendor = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { error, data } = validateAndNormalizePartner(req.body, 'Vendor');
        if (error) return res.status(400).json({ message: error });

        const vendorTypeId = req.body.vendorTypeId || null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        if (data.tin !== '0000000000') {
            const [existingTin] = await connection.query('SELECT id, name FROM vendors WHERE tin = ? AND id != ? FOR UPDATE', [data.tin, req.params.id]);
            if (existingTin.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Vendor TIN '${data.tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
        }
        if (data.partnerType === 'Personal') {
            const [existingPhone] = await connection.query(
                "SELECT id, name FROM vendors WHERE partnerType = 'Personal' AND phone1 = ? AND id != ? FOR UPDATE",
                [data.phone1, req.params.id]
            );
            if (existingPhone.length > 0) {
                await connection.rollback();
                return res.status(400).json({
                    message: `Phone '${data.phone1}' is already registered to Personal vendor ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
        }

        await connection.query(
            'UPDATE vendors SET partnerType=?, name=?, contactName=?, contactPosition=?, tin=?, phone1=?, phone2=?, address=?, vendorTypeId=? WHERE id=?',
            [data.partnerType, data.name, data.contactName, data.contactPosition, data.tin, data.phone1, data.phone2, data.address, vendorTypeId, req.params.id]
        );

        await connection.commit();
        res.json({ message: 'Vendor updated' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Server error', error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.archiveVendor = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [[existing]] = await db.query('SELECT id, isActive FROM vendors WHERE id = ?', [req.params.id]);
        if (!existing) return res.status(404).json({ message: 'Vendor not found' });
        const nextState = req.body.isActive !== undefined ? (req.body.isActive ? 1 : 0) : (existing.isActive ? 0 : 1);
        await db.query('UPDATE vendors SET isActive = ? WHERE id = ?', [nextState, req.params.id]);
        res.json({ message: nextState ? 'Vendor reactivated' : 'Vendor archived', isActive: Boolean(nextState) });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.deleteVendor = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[existing]] = await connection.query('SELECT id, name FROM vendors WHERE id = ? FOR UPDATE', [req.params.id]);
        if (!existing) {
            await connection.rollback();
            return res.status(404).json({ message: 'Vendor not found' });
        }

        const lockReasons = await checkVendorReferences(connection, req.params.id);
        if (lockReasons.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                message: `Cannot permanently delete ${existing.name} because it has linked financial/purchase history (${lockReasons.join(', ')}). Archive this vendor instead to preserve accounting integrity.`,
                lockReasons
            });
        }

        await connection.query('DELETE FROM vendors WHERE id = ?', [req.params.id]);
        await connection.commit();
        res.json({ message: 'Vendor deleted' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Server error', error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── Bulk Import: Customers ──────────────────────────────────────
exports.importCustomers = async (req, res) => {
    await ensureSchemaMigrated();
    const connection = await db.getConnection();
    try {
        const { customers } = req.body;
        if (!Array.isArray(customers) || customers.length === 0) {
            return res.status(400).json({ message: 'No customer data provided for import' });
        }

        await connection.beginTransaction();

        const [users] = await connection.query("SELECT id, username, TRIM(CONCAT(COALESCE(firstName, ''), ' ', COALESCE(lastName, ''))) AS fullName FROM users");
        const userMap = new Map();
        users.forEach(u => {
            if (u.username) userMap.set(u.username.toLowerCase(), u);
            if (u.fullName) userMap.set(u.fullName.toLowerCase(), u);
        });

        const [existingTins] = await connection.query("SELECT id, name, tin FROM customers WHERE tin IS NOT NULL AND tin != '0000000000' FOR UPDATE");
        const existingTinMap = new Map(existingTins.map(c => [c.tin, c]));

        const [existingPhones] = await connection.query("SELECT id, name, phone1 FROM customers WHERE partnerType = 'Personal' AND phone1 IS NOT NULL AND phone1 != '' FOR UPDATE");
        const existingPhoneMap = new Map(existingPhones.map(c => [c.phone1, c]));

        const inserted = [];
        const errors = [];

        for (let i = 0; i < customers.length; i++) {
            const row = customers[i];
            const rowNum = i + 1;
            const raw = {
                name: row.name || row.Name || row['Customer Name'] || row['Company Name'] || row['customer_name'] || '',
                tin: row.tin || row.TIN || row['Tin'] || row['Tax ID'] || '',
                partnerType: row.partnerType || row.Type || row['Partner Type'] || row['Customer Type'] || '',
                phone1: row.phone1 || row['Phone 1'] || row.phone || row.Phone || '',
                phone2: row.phone2 || row['Phone 2'] || '',
                contactName: row.contactName || row['Contact Name'] || row['Contact Person'] || '',
                contactPosition: row.contactPosition || row['Contact Position'] || row.Position || '',
                address: row.address || row.Address || ''
            };

            const { error, data } = validateAndNormalizePartner(raw, 'Customer');
            if (error) {
                errors.push(`Row ${rowNum} (${raw.name || 'Unnamed'}): ${error}`);
                continue;
            }

            if (data.partnerType === 'Personal' && existingPhoneMap.has(data.phone1)) {
                const ex = existingPhoneMap.get(data.phone1);
                errors.push(`Row ${rowNum} (${data.name}): Duplicate Personal phone '${data.phone1}' (registered to ${ex.name})`);
                continue;
            }
            if (data.tin !== '0000000000' && existingTinMap.has(data.tin)) {
                const ex = existingTinMap.get(data.tin);
                errors.push(`Row ${rowNum} (${data.name}): Duplicate TIN '${data.tin}' (registered to ${ex.name})`);
                continue;
            }

            const telegramChatId = (row.telegramChatId || row['Telegram ID'] || row.Telegram || '').toString().trim() || null;
            let salesPersonId = row.salesPersonId || null;
            let salesPersonName = (row.salesPersonName || row['Sales Rep'] || row['Assigned Sales Rep'] || row.Salesperson || '').toString().trim() || null;
            if (salesPersonName && !salesPersonId) {
                const matched = userMap.get(salesPersonName.toLowerCase());
                if (matched) {
                    salesPersonId = matched.id;
                    salesPersonName = matched.fullName || matched.username;
                }
            } else if (salesPersonId) {
                const resolved = await resolveSalesPerson(connection, salesPersonId, salesPersonName);
                salesPersonId = resolved.salesPersonId;
                salesPersonName = resolved.salesPersonName;
            }

            const id = await nextPartnerId(connection, 'customers', 'CUS');
            await connection.query(
                `INSERT INTO customers (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, telegramChatId, salesPersonId, salesPersonName, isActive)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
                [id, data.partnerType, data.name, data.contactName, data.contactPosition, data.tin, data.phone1, data.phone2, data.address, telegramChatId, salesPersonId, salesPersonName]
            );

            if (data.partnerType === 'Personal') existingPhoneMap.set(data.phone1, { id, name: data.name });
            if (data.tin !== '0000000000') existingTinMap.set(data.tin, { id, name: data.name });
            inserted.push(id);
        }

        if (errors.length > 0 && inserted.length === 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Validation failed for all rows', errors });
        }

        await connection.commit();
        res.status(200).json({
            message: `Successfully imported ${inserted.length} customer${inserted.length === 1 ? '' : 's'}.${errors.length > 0 ? ` (${errors.length} skipped)` : ''}`,
            count: inserted.length,
            errors
        });
    } catch (e) {
        await connection.rollback();
        res.status(500).json({ message: 'Failed to import customers', error: e.message });
    } finally {
        connection.release();
    }
};

// ─── Bulk Import: Vendors ────────────────────────────────────────
exports.importVendors = async (req, res) => {
    await ensureSchemaMigrated();
    const connection = await db.getConnection();
    try {
        const { vendors } = req.body;
        if (!Array.isArray(vendors) || vendors.length === 0) {
            return res.status(400).json({ message: 'No vendor data provided for import' });
        }

        await connection.beginTransaction();

        const [existingTypes] = await connection.query("SELECT * FROM vendor_types");
        const typeMap = new Map(existingTypes.map(vt => [vt.name.toLowerCase().trim(), vt.id]));

        const [existingTins] = await connection.query("SELECT id, name, tin FROM vendors WHERE tin IS NOT NULL AND tin != '0000000000' FOR UPDATE");
        const existingTinMap = new Map(existingTins.map(v => [v.tin, v]));

        const [existingPhones] = await connection.query("SELECT id, name, phone1 FROM vendors WHERE partnerType = 'Personal' AND phone1 IS NOT NULL AND phone1 != '' FOR UPDATE");
        const existingPhoneMap = new Map(existingPhones.map(v => [v.phone1, v]));

        const inserted = [];
        const errors = [];

        for (let i = 0; i < vendors.length; i++) {
            const row = vendors[i];
            const rowNum = i + 1;
            const raw = {
                name: row.name || row.Name || row['Vendor Name'] || row['Company Name'] || row['vendor_name'] || '',
                tin: row.tin || row.TIN || row['Tin'] || row['Tax ID'] || '',
                partnerType: row.partnerType || row.Type || row['Partner Type'] || '',
                phone1: row.phone1 || row['Phone 1'] || row.phone || row.Phone || '',
                phone2: row.phone2 || row['Phone 2'] || '',
                contactName: row.contactName || row['Contact Name'] || row['Contact Person'] || '',
                contactPosition: row.contactPosition || row['Contact Position'] || row.Position || '',
                address: row.address || row.Address || ''
            };

            const { error, data } = validateAndNormalizePartner(raw, 'Vendor');
            if (error) {
                errors.push(`Row ${rowNum} (${raw.name || 'Unnamed'}): ${error}`);
                continue;
            }

            if (data.partnerType === 'Personal' && existingPhoneMap.has(data.phone1)) {
                const ex = existingPhoneMap.get(data.phone1);
                errors.push(`Row ${rowNum} (${data.name}): Duplicate Personal phone '${data.phone1}' (registered to ${ex.name})`);
                continue;
            }
            if (data.tin !== '0000000000' && existingTinMap.has(data.tin)) {
                const ex = existingTinMap.get(data.tin);
                errors.push(`Row ${rowNum} (${data.name}): Duplicate TIN '${data.tin}' (registered to ${ex.name})`);
                continue;
            }

            const rawType = (row.vendorTypeName || row['Vendor Type'] || row.Category || '').toString().trim();
            let vendorTypeId = row.vendorTypeId || null;
            if (!vendorTypeId && rawType) {
                const lowerType = rawType.toLowerCase();
                if (typeMap.has(lowerType)) {
                    vendorTypeId = typeMap.get(lowerType);
                } else {
                    const [vtResult] = await connection.query('INSERT INTO vendor_types (name) VALUES (?)', [rawType]);
                    vendorTypeId = vtResult.insertId;
                    typeMap.set(lowerType, vendorTypeId);
                }
            }

            const id = await nextPartnerId(connection, 'vendors', 'VEN');
            await connection.query(
                `INSERT INTO vendors (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, vendorTypeId, isActive)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
                [id, data.partnerType, data.name, data.contactName, data.contactPosition, data.tin, data.phone1, data.phone2, data.address, vendorTypeId]
            );

            if (data.partnerType === 'Personal') existingPhoneMap.set(data.phone1, { id, name: data.name });
            if (data.tin !== '0000000000') existingTinMap.set(data.tin, { id, name: data.name });
            inserted.push(id);
        }

        if (errors.length > 0 && inserted.length === 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Validation failed for all rows', errors });
        }

        await connection.commit();
        res.status(200).json({
            message: `Successfully imported ${inserted.length} vendor${inserted.length === 1 ? '' : 's'}.${errors.length > 0 ? ` (${errors.length} skipped)` : ''}`,
            count: inserted.length,
            errors
        });
    } catch (e) {
        await connection.rollback();
        res.status(500).json({ message: 'Failed to import vendors', error: e.message });
    } finally {
        connection.release();
    }
};
