const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');
const { recordCustomerLedgerEntry, recordBankLedgerEntry } = require('../helpers/ledgerHelper');

const VALID_PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];
const VALID_STATUSES = ['Pending', 'Quoted', 'Converted', 'Cancelled'];
const PRIORITY_RANK = { Urgent: 4, High: 3, Normal: 2, Low: 1 };

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

// Exact same ownership rule as orderController.js:5
const isRestrictedSalesRole = (user) => {
    if (!user) return false;
    const roleStr = String(user.role || '').trim().toLowerCase();
    if (!roleStr) return false;
    if (/admin|man[a]?ger|cashier|casher/i.test(roleStr)) return false;
    return /sale/i.test(roleStr);
};

const isAdminOrManager = (user) => {
    if (!user) return false;
    if (user.roleId === 1 || user.roleId === 2) return true;
    const roleStr = String(user.role || '').trim().toLowerCase();
    return /admin|man[a]?ger/i.test(roleStr);
};

const getAuthorName = (user) => {
    if (!user) return 'System';
    const full = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return full || user.username || `User #${user.id}`;
};

const resolveEffectiveUserId = (req, requestedUserId) => {
    if (!req.user || !req.user.id) return null;
    if (isRestrictedSalesRole(req.user) || !isAdminOrManager(req.user)) {
        return req.user.id;
    }
    return requestedUserId ? Number(requestedUserId) : req.user.id;
};

const checkOwnership = (req, inquiry) => {
    if (!isRestrictedSalesRole(req.user)) return true;
    return String(inquiry.userId || '') === String(req.user?.id || '');
};

const parseExplicitTaxRate = (val, fallback = 15) => {
    if (val === null || val === undefined || val === '') return fallback;
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0 || num > 100) return null;
    return num;
};

/**
 * Validate and recalculate all line items & header totals authoritatively on the server.
 * Never trusts client-computed SubPric, VAT, or TotalPrice.
 * Explicitly preserves 0% tax-exempt items.
 */
async function validateAndComputeLines(connection, rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        return { error: 'At least one line item is required.' };
    }

    const catalogIds = [...new Set(
        rawItems
            .map(it => (it.ItemId !== null && it.ItemId !== undefined && String(it.ItemId).trim() !== '' ? String(it.ItemId).trim() : null))
            .filter(Boolean)
    )];

    const catalogMap = new Map();
    if (catalogIds.length > 0) {
        const placeholders = catalogIds.map(() => '?').join(',');
        const [catRows] = await connection.query(`
            SELECT i.id, i.description, i.price, i.isService, t.amount AS taxAmount
            FROM items i
            LEFT JOIN taxes t ON i.taxId = t.id
            WHERE i.id IN (${placeholders})
        `, catalogIds);
        catRows.forEach(r => catalogMap.set(String(r.id), r));
    }

    const computedLines = [];
    let subTotal = 0;
    let totalVat = 0;
    let grandTotal = 0;

    for (let idx = 0; idx < rawItems.length; idx++) {
        const raw = rawItems[idx] || {};
        const itemId = (raw.ItemId !== null && raw.ItemId !== undefined && String(raw.ItemId).trim() !== '')
            ? String(raw.ItemId).trim()
            : null;

        let catalogRow = null;
        if (itemId) {
            catalogRow = catalogMap.get(itemId);
            if (!catalogRow) {
                return { error: `Line ${idx + 1}: Catalog item '${itemId}' does not exist.` };
            }
        }

        const itemDescription = String(raw.itemDescription || catalogRow?.description || '').trim();
        if (!itemId && !itemDescription) {
            return { error: `Line ${idx + 1}: Provide a catalog item or an item description.` };
        }

        const qty = Number(raw.Quantity);
        if (!Number.isFinite(qty) || qty <= 0) {
            return { error: `Line ${idx + 1}: Quantity must be greater than 0.` };
        }

        const price = raw.Price !== undefined && raw.Price !== null && raw.Price !== ''
            ? Number(raw.Price)
            : Number(catalogRow?.price || 0);
        if (!Number.isFinite(price) || price < 0) {
            return { error: `Line ${idx + 1}: Price must be 0 or greater.` };
        }

        const discount = raw.Discount !== undefined && raw.Discount !== null && raw.Discount !== ''
            ? Number(raw.Discount)
            : 0;
        if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
            return { error: `Line ${idx + 1}: Discount must be between 0 and 100.` };
        }

        // Explicit 0% tax-exempt preservation
        let fallbackTax = 15;
        if (catalogRow && catalogRow.taxAmount !== null && catalogRow.taxAmount !== undefined && catalogRow.taxAmount !== '') {
            fallbackTax = Number(catalogRow.taxAmount);
        }
        const taxPercentage = parseExplicitTaxRate(raw.taxPercentage, fallbackTax);
        if (taxPercentage === null) {
            return { error: `Line ${idx + 1}: Tax percentage must be between 0 and 100.` };
        }

        const gross = qty * price;
        const discountAmount = gross * (discount / 100);
        const net = round2(gross - discountAmount);
        const vat = round2(net * (taxPercentage / 100));
        const lineTotal = round2(net + vat);

        subTotal = round2(subTotal + net);
        totalVat = round2(totalVat + vat);
        grandTotal = round2(grandTotal + lineTotal);

        computedLines.push({
            ItemId: itemId,
            itemDescription,
            Quantity: round2(qty),
            Price: round2(price),
            Discount: round2(discount),
            VAT: vat,
            TotalPrice: lineTotal,
            isService: catalogRow ? (catalogRow.isService ? 1 : 0) : (raw.isService ? 1 : 0),
            taxPercentage: round2(taxPercentage),
            notes: raw.notes ? String(raw.notes).trim() : null
        });
    }

    return {
        lines: computedLines,
        SubPric: subTotal,
        VAT: totalVat,
        TotalPrice: grandTotal
    };
}

async function appendFollowUp(connection, { inquiryId, user, note, kind = 'note' }) {
    await connection.query(
        `INSERT INTO customer_inquiry_followups (inquiryId, authorUserId, authorName, note, kind)
         VALUES (?, ?, ?, ?, ?)`,
        [inquiryId, user?.id || null, getAuthorName(user), String(note || '').trim(), kind]
    );
}

/**
 * Enrich inquiry rows with child items (including live stock readiness) and append-only follow-ups.
 */
async function enrichInquiries(rows, warehouseId = null) {
    if (!rows || rows.length === 0) return [];
    const ids = rows.map(r => r.id);
    const placeholders = ids.map(() => '?').join(',');

    const whId = warehouseId ? Number(warehouseId) : null;
    const itemParams = whId ? [whId, ...ids] : [...ids];

    const [allItems] = await db.query(`
        SELECT cii.*,
               i.description AS catalogDescription,
               i.isService AS catalogIsService,
               t.amount AS taxAmount,
               q.available AS globalAvailable,
               q.onHand AS globalOnHand
               ${whId ? ', COALESCE(ws.onHand, 0) AS warehouseAvailable' : ''}
        FROM customer_inquiry_items cii
        LEFT JOIN items i ON cii.ItemId = i.id
        LEFT JOIN taxes t ON i.taxId = t.id
        LEFT JOIN quantities q ON q.itemsId = cii.ItemId
        ${whId ? 'LEFT JOIN warehouse_stock ws ON ws.itemId = cii.ItemId AND ws.warehouseId = ?' : ''}
        WHERE cii.inquiryId IN (${placeholders})
        ORDER BY cii.id ASC
    `, itemParams);

    const [allFollowUps] = await db.query(`
        SELECT id, inquiryId, authorUserId, authorName, note, kind, createdAt
        FROM customer_inquiry_followups
        WHERE inquiryId IN (${placeholders})
        ORDER BY createdAt ASC, id ASC
    `, ids);

    const itemMap = new Map();
    for (const raw of allItems) {
        const isService = Boolean(raw.catalogIsService ?? raw.isService);
        const qty = Number(raw.Quantity || 0);
        let availableQty = null;
        let shortageQty = 0;
        let lineReadiness = 'ready';

        if (!raw.ItemId) {
            availableQty = null;
            shortageQty = round2(qty);
            lineReadiness = 'uncatalogued';
        } else if (isService) {
            availableQty = null;
            shortageQty = 0;
            lineReadiness = 'ready';
        } else {
            availableQty = round2(whId ? Number(raw.warehouseAvailable || 0) : Number(raw.globalAvailable || 0));
            shortageQty = round2(Math.max(0, qty - availableQty));
            if (availableQty <= 0) lineReadiness = 'out_of_stock';
            else if (shortageQty > 0) lineReadiness = 'partial';
            else lineReadiness = 'ready';
        }

        const enrichedLine = {
            ...raw,
            isService: isService ? 1 : 0,
            availableQty,
            shortageQty,
            lineReadiness
        };
        if (!itemMap.has(raw.inquiryId)) itemMap.set(raw.inquiryId, []);
        itemMap.get(raw.inquiryId).push(enrichedLine);
    }

    const followUpMap = new Map();
    for (const f of allFollowUps) {
        if (!followUpMap.has(f.inquiryId)) followUpMap.set(f.inquiryId, []);
        followUpMap.get(f.inquiryId).push(f);
    }

    return rows.map(r => {
        let items = itemMap.get(r.id) || [];
        if (items.length === 0 && r.itemDescription) {
            items = [{
                id: `LEGACY-${r.id}`,
                inquiryId: r.id,
                ItemId: r.itemId || null,
                itemDescription: r.itemDescription,
                Quantity: Number(r.quantity || 1),
                Price: Number(r.targetPrice || 0),
                Discount: 0,
                VAT: 0,
                TotalPrice: round2((Number(r.quantity) || 1) * (Number(r.targetPrice) || 0)),
                isService: 0,
                taxPercentage: 0,
                availableQty: null,
                shortageQty: r.itemId ? 0 : Number(r.quantity || 1),
                lineReadiness: r.itemId ? 'ready' : 'uncatalogued'
            }];
        }

        const hasUncatalogued = items.some(it => !it.ItemId);
        const stockedLines = items.filter(it => it.ItemId && !it.isService);
        const allStockedOut = stockedLines.length > 0 && stockedLines.every(it => (it.availableQty ?? 0) <= 0);
        const hasShortage = stockedLines.some(it => (it.shortageQty || 0) > 0);

        let readiness = 'ready';
        if (hasUncatalogued) readiness = 'uncatalogued';
        else if (allStockedOut) readiness = 'out_of_stock';
        else if (hasShortage) readiness = 'partial';

        return {
            ...r,
            initialRemark: r.remark || r.notes || '',
            items,
            readiness,
            followUps: followUpMap.get(r.id) || []
        };
    });
}

// ─── LIST INQUIRIES ──────────────────────────────────────────
exports.getCustomerRequests = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;

        let sql = `
            SELECT ci.*,
                   COALESCE(ci.remark, ci.notes, '') AS remark,
                   COALESCE(c.name, ci.customerName, 'Walk-in Customer') AS resolvedCustomerName,
                   COALESCE(c.phone1, ci.customerPhone, '') AS resolvedCustomerPhone,
                   c.tin AS resolvedCustomerTin,
                   u.username AS userName,
                   TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) AS userFullName
            FROM customer_inquiries ci
            LEFT JOIN customers c ON ci.customerId = c.id
            LEFT JOIN users u ON ci.userId = u.id
        `;
        const params = [];
        if (isRestrictedSalesRole(req.user) && req.user?.id) {
            sql += ' WHERE ci.userId = ? ';
            params.push(req.user.id);
        }
        sql += ' ORDER BY ci.id DESC ';

        const [rows] = await db.query(sql, params);
        const enriched = await enrichInquiries(rows, warehouseId);
        res.json(enriched);
    } catch (e) {
        console.error('[GET CUSTOMER REQUESTS ERROR]', e);
        res.status(500).json({ error: e.message });
    }
};

// ─── GET SINGLE INQUIRY ──────────────────────────────────────
exports.getCustomerRequestById = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;
        const [rows] = await db.query(`
            SELECT ci.*,
                   COALESCE(ci.remark, ci.notes, '') AS remark,
                   COALESCE(c.name, ci.customerName, 'Walk-in Customer') AS resolvedCustomerName,
                   COALESCE(c.phone1, ci.customerPhone, '') AS resolvedCustomerPhone,
                   c.tin AS resolvedCustomerTin,
                   u.username AS userName,
                   TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) AS userFullName
            FROM customer_inquiries ci
            LEFT JOIN customers c ON ci.customerId = c.id
            LEFT JOIN users u ON ci.userId = u.id
            WHERE ci.id = ?
        `, [req.params.id]);

        if (rows.length === 0) return res.status(404).json({ error: 'Customer request not found.' });
        if (!checkOwnership(req, rows[0])) {
            return res.status(403).json({ error: 'You are only allowed to view your own customer requests.' });
        }

        const [enriched] = await enrichInquiries(rows, warehouseId);
        res.json(enriched);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── UNMET DEMAND AGGREGATION (FOR PURCHASING) ───────────────
exports.getUnmetDemand = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;
        const params = [];
        let whereScope = "ci.status IN ('Pending', 'Quoted')";
        if (isRestrictedSalesRole(req.user) && req.user?.id) {
            whereScope += ' AND ci.userId = ?';
            params.push(req.user.id);
        }

        const queryParams = warehouseId ? [warehouseId, ...params] : params;

        const [rows] = await db.query(`
            SELECT
                cii.ItemId,
                cii.itemDescription,
                cii.Quantity,
                cii.TotalPrice,
                cii.isService,
                i.description AS catalogDescription,
                i.isService AS catalogIsService,
                q.available AS globalAvailable,
                ${warehouseId ? 'COALESCE(ws.onHand, 0) AS warehouseAvailable,' : ''}
                ci.id AS inquiryId,
                ci.requestId,
                ci.Date,
                ci.priority
            FROM customer_inquiry_items cii
            INNER JOIN customer_inquiries ci ON ci.id = cii.inquiryId
            LEFT JOIN items i ON cii.ItemId = i.id
            LEFT JOIN quantities q ON q.itemsId = cii.ItemId
            ${warehouseId ? 'LEFT JOIN warehouse_stock ws ON ws.itemId = cii.ItemId AND ws.warehouseId = ?' : ''}
            WHERE ${whereScope}
            ORDER BY ci.Date ASC, ci.id ASC
        `, queryParams);

        const groups = new Map();
        for (const r of rows) {
            const isService = Boolean(r.catalogIsService ?? r.isService);
            if (isService && r.ItemId) continue;

            const isUncatalogued = !r.ItemId;
            const key = r.ItemId
                ? String(r.ItemId)
                : `CUSTOM:${String(r.itemDescription || '').trim().toLowerCase()}`;

            const avail = isUncatalogued
                ? 0
                : round2(warehouseId ? Number(r.warehouseAvailable || 0) : Number(r.globalAvailable || 0));

            if (!groups.has(key)) {
                groups.set(key, {
                    key,
                    itemId: r.ItemId || null,
                    itemDescription: r.catalogDescription || r.itemDescription || 'Custom Item',
                    isUncatalogued,
                    totalRequestedQty: 0,
                    availableQty: isUncatalogued ? null : avail,
                    estimatedValue: 0,
                    requestIds: new Set(),
                    earliestDate: r.Date || null,
                    highestPriority: r.priority || 'Normal'
                });
            }

            const g = groups.get(key);
            g.totalRequestedQty = round2(g.totalRequestedQty + Number(r.Quantity || 0));
            g.estimatedValue = round2(g.estimatedValue + Number(r.TotalPrice || 0));
            if (r.requestId) g.requestIds.add(r.requestId);
            if (r.Date && (!g.earliestDate || new Date(r.Date) < new Date(g.earliestDate))) {
                g.earliestDate = r.Date;
            }
            if ((PRIORITY_RANK[r.priority] || 0) > (PRIORITY_RANK[g.highestPriority] || 0)) {
                g.highestPriority = r.priority;
            }
        }

        const result = [];
        for (const g of groups.values()) {
            const netShortageQty = g.isUncatalogued
                ? g.totalRequestedQty
                : round2(Math.max(0, g.totalRequestedQty - (g.availableQty || 0)));

            if (g.isUncatalogued || netShortageQty > 0) {
                result.push({
                    key: g.key,
                    itemId: g.itemId,
                    itemDescription: g.itemDescription,
                    isUncatalogued: g.isUncatalogued,
                    totalRequestedQty: g.totalRequestedQty,
                    availableQty: g.availableQty,
                    netShortageQty,
                    estimatedValue: g.estimatedValue,
                    waitingRequestCount: g.requestIds.size,
                    requestIds: Array.from(g.requestIds),
                    earliestDate: g.earliestDate,
                    highestPriority: g.highestPriority
                });
            }
        }

        result.sort((a, b) =>
            (PRIORITY_RANK[b.highestPriority] || 0) - (PRIORITY_RANK[a.highestPriority] || 0) ||
            b.netShortageQty - a.netShortageQty
        );

        res.json(result);
    } catch (e) {
        console.error('[UNMET DEMAND ERROR]', e);
        res.status(500).json({ error: e.message });
    }
};

// ─── CREATE INQUIRY ──────────────────────────────────────────
exports.createCustomerRequest = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const effectiveUserId = resolveEffectiveUserId(req, req.body.userId);
        if (!effectiveUserId) {
            return res.status(401).json({ error: 'Authenticated user required.' });
        }

        const {
            customerId,
            customerName,
            customerPhone,
            Date: reqDate,
            warehouseId = null,
            priority = 'Normal',
            status = 'Pending',
            remark = '',
            notes = '',
            items = []
        } = req.body;

        if (!VALID_PRIORITIES.includes(priority)) {
            return res.status(400).json({ error: `Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}` });
        }
        const safeStatus = status === 'Quoted' ? 'Quoted' : 'Pending';
        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
        }

        const cleanCustomerId = customerId ? String(customerId).trim() : null;
        if (!cleanCustomerId && !String(customerName || '').trim()) {
            return res.status(400).json({ error: 'Select a CRM customer or enter a walk-in customer name.' });
        }

        const effectiveRemark = String(remark || notes || '').trim();
        const effectiveDate = reqDate || new Date().toISOString().split('T')[0];

        connection = await db.getConnection();
        await connection.beginTransaction();

        let resolvedName = customerName ? String(customerName).trim() : null;
        let resolvedPhone = customerPhone ? String(customerPhone).trim() : null;
        if (cleanCustomerId) {
            const [cRows] = await connection.query('SELECT id, name, phone1 FROM customers WHERE id = ?', [cleanCustomerId]);
            if (cRows.length === 0) {
                await connection.rollback();
                return res.status(400).json({ error: 'Selected CRM customer does not exist.' });
            }
            resolvedName = cRows[0].name;
            resolvedPhone = cRows[0].phone1 || resolvedPhone;
        }

        const calc = await validateAndComputeLines(connection, items);
        if (calc.error) {
            await connection.rollback();
            return res.status(400).json({ error: calc.error });
        }

        const primaryItemDesc = calc.lines[0]?.itemDescription || 'Customer Request';

        // Race-free requestId generation: insert with NULL, then derive REQ-LPAD(id, 4, '0')
        const [result] = await connection.query(`
            INSERT INTO customer_inquiries
            (requestId, customerId, customerName, customerPhone, Date, SubPric, VAT, TotalPrice, priority, status, remark, notes, itemDescription, warehouseId, userId)
            VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            cleanCustomerId,
            resolvedName,
            resolvedPhone,
            effectiveDate,
            calc.SubPric,
            calc.VAT,
            calc.TotalPrice,
            priority,
            safeStatus,
            effectiveRemark || null,
            effectiveRemark || null,
            primaryItemDesc,
            warehouseId ? Number(warehouseId) : null,
            effectiveUserId
        ]);

        const inquiryId = result.insertId;
        const nextReqId = `REQ-${String(inquiryId).padStart(4, '0')}`;
        await connection.query('UPDATE customer_inquiries SET requestId = ? WHERE id = ?', [nextReqId, inquiryId]);

        for (const line of calc.lines) {
            await connection.query(`
                INSERT INTO customer_inquiry_items
                (inquiryId, ItemId, itemDescription, Quantity, Price, Discount, VAT, TotalPrice, isService, taxPercentage, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                inquiryId,
                line.ItemId,
                line.itemDescription,
                line.Quantity,
                line.Price,
                line.Discount,
                line.VAT,
                line.TotalPrice,
                line.isService,
                line.taxPercentage,
                line.notes
            ]);
        }

        await connection.commit();
        res.status(201).json({
            message: 'Customer request recorded successfully',
            id: inquiryId,
            requestId: nextReqId,
            SubPric: calc.SubPric,
            VAT: calc.VAT,
            TotalPrice: calc.TotalPrice
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── UPDATE INQUIRY ──────────────────────────────────────────
exports.updateCustomerRequest = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const {
            customerId,
            customerName,
            customerPhone,
            Date: reqDate,
            warehouseId,
            priority,
            status,
            remark,
            notes,
            items
        } = req.body;

        if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
            return res.status(400).json({ error: `Invalid priority. Allowed: ${VALID_PRIORITIES.join(', ')}` });
        }
        if (status !== undefined && !VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [existingRows] = await connection.query('SELECT * FROM customer_inquiries WHERE id = ? FOR UPDATE', [id]);
        if (existingRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Customer request not found.' });
        }
        const existing = existingRows[0];
        if (!checkOwnership(req, existing)) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to edit your own customer requests.' });
        }
        if (existing.status === 'Converted' || existing.salesOrderId || existing.saleId) {
            await connection.rollback();
            return res.status(409).json({ error: 'Converted requests are locked and cannot be edited.' });
        }

        const cleanCustomerId = customerId ? String(customerId).trim() : null;
        let resolvedName = customerName ? String(customerName).trim() : null;
        let resolvedPhone = customerPhone ? String(customerPhone).trim() : null;
        if (cleanCustomerId) {
            const [cRows] = await connection.query('SELECT id, name, phone1 FROM customers WHERE id = ?', [cleanCustomerId]);
            if (cRows.length === 0) {
                await connection.rollback();
                return res.status(400).json({ error: 'Selected CRM customer does not exist.' });
            }
            resolvedName = cRows[0].name;
            resolvedPhone = cRows[0].phone1 || resolvedPhone;
        } else if (!resolvedName) {
            await connection.rollback();
            return res.status(400).json({ error: 'Select a CRM customer or enter a walk-in customer name.' });
        }

        const calc = await validateAndComputeLines(connection, items);
        if (calc.error) {
            await connection.rollback();
            return res.status(400).json({ error: calc.error });
        }

        const effectiveRemark = remark !== undefined ? String(remark).trim() : (notes !== undefined ? String(notes).trim() : existing.remark);
        const primaryItemDesc = calc.lines[0]?.itemDescription || 'Customer Request';

        await connection.query(`
            UPDATE customer_inquiries SET
                customerId = ?,
                customerName = ?,
                customerPhone = ?,
                Date = COALESCE(?, Date),
                warehouseId = ?,
                SubPric = ?,
                VAT = ?,
                TotalPrice = ?,
                priority = COALESCE(?, priority),
                status = COALESCE(?, status),
                remark = ?,
                notes = ?,
                itemDescription = ?,
                updatedAt = NOW()
            WHERE id = ?
        `, [
            cleanCustomerId,
            resolvedName,
            resolvedPhone,
            reqDate || null,
            warehouseId !== undefined ? (warehouseId ? Number(warehouseId) : null) : existing.warehouseId,
            calc.SubPric,
            calc.VAT,
            calc.TotalPrice,
            priority || null,
            status || null,
            effectiveRemark || null,
            effectiveRemark || null,
            primaryItemDesc,
            id
        ]);

        await connection.query('DELETE FROM customer_inquiry_items WHERE inquiryId = ?', [id]);
        for (const line of calc.lines) {
            await connection.query(`
                INSERT INTO customer_inquiry_items
                (inquiryId, ItemId, itemDescription, Quantity, Price, Discount, VAT, TotalPrice, isService, taxPercentage, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                id,
                line.ItemId,
                line.itemDescription,
                line.Quantity,
                line.Price,
                line.Discount,
                line.VAT,
                line.TotalPrice,
                line.isService,
                line.taxPercentage,
                line.notes
            ]);
        }

        await connection.commit();
        res.json({
            message: 'Customer request updated successfully',
            SubPric: calc.SubPric,
            VAT: calc.VAT,
            TotalPrice: calc.TotalPrice
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── APPEND FOLLOW-UP NOTE (PRESERVES INITIAL REMARK) ────────
exports.addFollowUp = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const note = String(req.body?.note || '').trim();
        if (!note) return res.status(400).json({ error: 'Follow-up note cannot be empty.' });

        connection = await db.getConnection();
        const [rows] = await connection.query('SELECT id, userId FROM customer_inquiries WHERE id = ?', [id]);
        if (rows.length === 0) return res.status(404).json({ error: 'Customer request not found.' });
        if (!checkOwnership(req, rows[0])) {
            return res.status(403).json({ error: 'You are only allowed to add follow-ups to your own requests.' });
        }

        await appendFollowUp(connection, { inquiryId: Number(id), user: req.user, note, kind: 'note' });
        res.status(201).json({ message: 'Follow-up note added.' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── LINK WALK-IN TO CRM CUSTOMER ────────────────────────────
exports.linkCustomer = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const customerId = String(req.body?.customerId || '').trim();
        if (!customerId) return res.status(400).json({ error: 'customerId is required.' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query('SELECT * FROM customer_inquiries WHERE id = ? FOR UPDATE', [id]);
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Customer request not found.' });
        }
        const inquiry = rows[0];
        if (!checkOwnership(req, inquiry)) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to modify your own requests.' });
        }
        if (inquiry.status === 'Converted' || inquiry.status === 'Cancelled') {
            await connection.rollback();
            return res.status(409).json({ error: `Cannot link customer on a ${inquiry.status.toLowerCase()} request.` });
        }

        const [cRows] = await connection.query('SELECT id, name, phone1 FROM customers WHERE id = ?', [customerId]);
        if (cRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Selected CRM customer not found.' });
        }
        const cust = cRows[0];

        await connection.query(
            'UPDATE customer_inquiries SET customerId = ?, customerName = ?, customerPhone = ?, updatedAt = NOW() WHERE id = ?',
            [cust.id, cust.name, cust.phone1 || inquiry.customerPhone, id]
        );
        await appendFollowUp(connection, {
            inquiryId: Number(id),
            user: req.user,
            note: `Linked walk-in request to CRM customer "${cust.name}" (${cust.id}).`,
            kind: 'customer_link'
        });

        await connection.commit();
        res.json({ message: 'Customer linked successfully.', customerId: cust.id, customerName: cust.name });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── MAP UNCATALOGUED LINE TO CATALOG SKU ────────────────────
exports.mapLineToCatalog = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id, lineId } = req.params;
        const itemId = String(req.body?.ItemId || req.body?.itemId || '').trim();
        const refreshPrice = req.body?.refreshPrice !== false;
        if (!itemId) return res.status(400).json({ error: 'Catalog ItemId is required.' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [inqRows] = await connection.query('SELECT * FROM customer_inquiries WHERE id = ? FOR UPDATE', [id]);
        if (inqRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Customer request not found.' });
        }
        const inquiry = inqRows[0];
        if (!checkOwnership(req, inquiry)) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to modify your own requests.' });
        }
        if (inquiry.status === 'Converted' || inquiry.status === 'Cancelled') {
            await connection.rollback();
            return res.status(409).json({ error: `Cannot map items on a ${inquiry.status.toLowerCase()} request.` });
        }

        const [lineRows] = await connection.query(
            'SELECT * FROM customer_inquiry_items WHERE id = ? AND inquiryId = ? FOR UPDATE',
            [lineId, id]
        );
        if (lineRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Inquiry line item not found.' });
        }
        const line = lineRows[0];

        const [catRows] = await connection.query(`
            SELECT i.id, i.description, i.price, i.isService, t.amount AS taxAmount
            FROM items i
            LEFT JOIN taxes t ON i.taxId = t.id
            WHERE i.id = ?
        `, [itemId]);
        if (catRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Selected catalog SKU does not exist.' });
        }
        const cat = catRows[0];

        const nextPrice = refreshPrice && Number(cat.price || 0) > 0 ? round2(cat.price) : round2(line.Price || 0);
        const nextTax = (cat.taxAmount !== null && cat.taxAmount !== undefined && cat.taxAmount !== '')
            ? round2(cat.taxAmount)
            : round2(line.taxPercentage || 0);
        const qty = round2(line.Quantity || 1);
        const disc = round2(line.Discount || 0);
        const net = round2(qty * nextPrice * (1 - disc / 100));
        const vat = round2(net * (nextTax / 100));
        const lineTotal = round2(net + vat);

        await connection.query(`
            UPDATE customer_inquiry_items
            SET ItemId = ?, itemDescription = ?, Price = ?, VAT = ?, TotalPrice = ?, isService = ?, taxPercentage = ?
            WHERE id = ?
        `, [cat.id, cat.description, nextPrice, vat, lineTotal, cat.isService ? 1 : 0, nextTax, lineId]);

        // Recompute header totals authoritatively
        const [allLines] = await connection.query('SELECT Quantity, Price, Discount, VAT, TotalPrice FROM customer_inquiry_items WHERE inquiryId = ?', [id]);
        let subTotal = 0;
        let totalVat = 0;
        let grandTotal = 0;
        for (const l of allLines) {
            const lNet = round2(Number(l.Quantity || 0) * Number(l.Price || 0) * (1 - Number(l.Discount || 0) / 100));
            subTotal = round2(subTotal + lNet);
            totalVat = round2(totalVat + Number(l.VAT || 0));
            grandTotal = round2(grandTotal + Number(l.TotalPrice || 0));
        }

        await connection.query(
            'UPDATE customer_inquiries SET SubPric = ?, VAT = ?, TotalPrice = ?, updatedAt = NOW() WHERE id = ?',
            [subTotal, totalVat, grandTotal, id]
        );

        await appendFollowUp(connection, {
            inquiryId: Number(id),
            user: req.user,
            note: `Mapped "${line.itemDescription}" to catalog SKU ${cat.id} (${cat.description}).`,
            kind: 'catalog_map'
        });

        await connection.commit();
        res.json({ message: 'Line mapped to catalog SKU.', SubPric: subTotal, VAT: totalVat, TotalPrice: grandTotal });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── UPDATE STATUS (APPEND-ONLY FOLLOW-UP) ───────────────────
exports.updateCustomerRequestStatus = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const { status, note } = req.body || {};

        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query('SELECT * FROM customer_inquiries WHERE id = ? FOR UPDATE', [id]);
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Customer request not found.' });
        }
        const inquiry = rows[0];
        if (!checkOwnership(req, inquiry)) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to update your own requests.' });
        }
        if (inquiry.status === 'Converted') {
            await connection.rollback();
            return res.status(409).json({ error: 'Converted requests cannot change status.' });
        }
        if (status === 'Converted') {
            await connection.rollback();
            return res.status(400).json({ error: 'Use the conversion endpoints to convert a request.' });
        }

        const [upd] = await connection.query(
            'UPDATE customer_inquiries SET status = ?, updatedAt = NOW() WHERE id = ?',
            [status, id]
        );
        if (upd.affectedRows === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Customer request not found.' });
        }

        const detail = note && String(note).trim()
            ? `Status changed from ${inquiry.status} to ${status}: ${String(note).trim()}`
            : `Status changed from ${inquiry.status} to ${status}.`;

        await appendFollowUp(connection, {
            inquiryId: Number(id),
            user: req.user,
            note: detail,
            kind: 'status_change'
        });

        await connection.commit();
        res.json({ message: 'Status updated successfully.' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── DELETE INQUIRY (BLOCKED IF CONVERTED) ───────────────────
exports.deleteCustomerRequest = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query('SELECT * FROM customer_inquiries WHERE id = ? FOR UPDATE', [id]);
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Customer request not found.' });
        }
        const inquiry = rows[0];
        if (!checkOwnership(req, inquiry)) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to delete your own requests.' });
        }
        if (inquiry.status === 'Converted' || inquiry.salesOrderId || inquiry.proformaId || inquiry.saleId) {
            await connection.rollback();
            return res.status(409).json({
                error: 'Cannot delete a request that has been converted or linked to a Proforma, Sales Order, or Sale.'
            });
        }

        const [del] = await connection.query('DELETE FROM customer_inquiries WHERE id = ?', [id]);
        if (del.affectedRows === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Customer request not found.' });
        }

        await connection.commit();
        res.json({ message: 'Customer request deleted successfully.' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── SHARED CONVERSION LOCK & VALIDATION HELPER ──────────────
async function loadAndLockForConversion(connection, req, targetType) {
    const { id } = req.params;
    const [rows] = await connection.query('SELECT * FROM customer_inquiries WHERE id = ? FOR UPDATE', [id]);
    if (rows.length === 0) {
        return { status: 404, error: 'Customer request not found.' };
    }
    const inquiry = rows[0];
    if (!checkOwnership(req, inquiry)) {
        return { status: 403, error: 'You are only allowed to convert your own customer requests.' };
    }
    if (inquiry.status === 'Cancelled') {
        return { status: 409, error: 'Cancelled requests cannot be converted.' };
    }
    if (inquiry.status === 'Converted' || inquiry.salesOrderId || inquiry.saleId) {
        return {
            status: 409,
            error: `Request ${inquiry.requestId || inquiry.id} is already converted (${inquiry.salesOrderId || inquiry.saleId}).`
        };
    }
    if (targetType === 'proforma' && inquiry.proformaId) {
        return {
            status: 409,
            error: `Request ${inquiry.requestId || inquiry.id} already has Proforma ${inquiry.proformaId}.`
        };
    }

    const [items] = await connection.query(`
        SELECT cii.*, i.isService AS catalogIsService, q.available AS globalAvailable, q.id AS qtyRowId
        FROM customer_inquiry_items cii
        LEFT JOIN items i ON cii.ItemId = i.id
        LEFT JOIN quantities q ON q.itemsId = cii.ItemId
        WHERE cii.inquiryId = ?
        ORDER BY cii.id ASC
    `, [id]);

    if (items.length === 0) {
        return { status: 422, error: 'Request has no line items to convert.', blockers: ['Request has no line items.'] };
    }

    const blockers = [];
    if (targetType === 'order' || targetType === 'sale') {
        if (!inquiry.customerId) {
            blockers.push('Walk-in customer must be linked to a CRM customer before conversion.');
        }
        const uncatalogued = items.filter(it => !it.ItemId);
        if (uncatalogued.length > 0) {
            blockers.push(`${uncatalogued.length} uncatalogued item(s) must be mapped to a catalog SKU first.`);
        }
        for (const it of items) {
            if (!it.ItemId) continue;
            const isSvc = Boolean(it.catalogIsService ?? it.isService);
            if (isSvc) continue;
            const avail = Number(it.globalAvailable || 0);
            const needed = Number(it.Quantity || 0);
            if (avail < needed) {
                blockers.push(`Insufficient stock for ${it.ItemId} (${it.itemDescription}): need ${needed}, available ${avail}.`);
            }
        }
    }

    if (blockers.length > 0) {
        return {
            status: 422,
            error: blockers[0],
            blockers
        };
    }

    return { inquiry, items };
}

// ─── CONVERT TO PROFORMA ─────────────────────────────────────
exports.convertToProforma = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const check = await loadAndLockForConversion(connection, req, 'proforma');
        if (check.error) {
            await connection.rollback();
            return res.status(check.status).json({ error: check.error, blockers: check.blockers || [] });
        }
        const { inquiry, items } = check;

        const [maxRow] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) AS maxId FROM proforma FOR UPDATE');
        const nextNum = (maxRow[0]?.maxId || 0) + 1;
        const proformaId = `PRF-${nextNum}`;

        const expirationDate = req.body?.ExpirationDate || new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

        await connection.query(
            `INSERT INTO proforma (ID, CustomerId, userId, Date, ExpirationDate, Type, SubPric, VAT, TotalPrice, Status)
             VALUES (?, ?, ?, NOW(), ?, 'Proforma', ?, ?, ?, 'Pending')`,
            [proformaId, inquiry.customerId || null, req.user?.id || inquiry.userId || null, expirationDate, inquiry.SubPric || 0, inquiry.VAT || 0, inquiry.TotalPrice || 0]
        );

        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const lineId = `PRI-${nextNum}-${i + 1}`;
            await connection.query(
                `INSERT INTO proformaitem (Id, ProformaId, ItemId, Quantity, Price, Discount, VAT, TotalPrice)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [lineId, proformaId, it.ItemId || null, it.Quantity, it.Price, it.Discount || 0, it.VAT || 0, it.TotalPrice || 0]
            );
        }

        await connection.query(
            `UPDATE customer_inquiries SET proformaId = ?, status = 'Quoted', updatedAt = NOW() WHERE id = ?`,
            [proformaId, inquiry.id]
        );

        await appendFollowUp(connection, {
            inquiryId: inquiry.id,
            user: req.user,
            note: `Converted to Proforma ${proformaId} (valid until ${expirationDate}).`,
            kind: 'conversion'
        });

        await connection.commit();
        res.status(201).json({
            message: `Proforma ${proformaId} created from ${inquiry.requestId}.`,
            proformaId,
            status: 'Quoted'
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── TRANSFER TO SALES ORDER ─────────────────────────────────
exports.convertToSalesOrder = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const check = await loadAndLockForConversion(connection, req, 'order');
        if (check.error) {
            await connection.rollback();
            return res.status(check.status).json({ error: check.error, blockers: check.blockers || [] });
        }
        const { inquiry, items } = check;

        const [maxRow] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) AS maxId FROM salesorder FOR UPDATE');
        const nextNum = (maxRow[0]?.maxId || 0) + 1;
        const orderId = `ORD-${nextNum}`;

        await connection.query(
            `INSERT INTO salesorder (ID, CustomerId, userId, Date, SubPric, VAT, TotalPrice, Status)
             VALUES (?, ?, ?, NOW(), ?, ?, ?, 'Pending')`,
            [orderId, inquiry.customerId, req.user?.id || inquiry.userId || null, inquiry.SubPric || 0, inquiry.VAT || 0, inquiry.TotalPrice || 0]
        );

        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const lineId = `ORI-${nextNum}-${i + 1}`;
            await connection.query(
                `INSERT INTO salesorderitem (Id, SalesOrderId, ItemId, Quantity, Price, Discount, VAT, TotalPrice)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [lineId, orderId, it.ItemId, it.Quantity, it.Price, it.Discount || 0, it.VAT || 0, it.TotalPrice || 0]
            );

            const isSvc = Boolean(it.catalogIsService ?? it.isService);
            if (!isSvc) {
                const [qRows] = await connection.query(
                    'SELECT id, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE',
                    [it.ItemId]
                );
                if (qRows.length === 0 || Number(qRows[0].available || 0) < Number(it.Quantity || 0)) {
                    await connection.rollback();
                    return res.status(422).json({
                        error: `Insufficient stock for ${it.ItemId} (${it.itemDescription}).`,
                        blockers: [`Insufficient stock for ${it.ItemId} (${it.itemDescription}).`]
                    });
                }
                const newAvail = round2(Number(qRows[0].available || 0) - Number(it.Quantity || 0));
                const newComm = round2(Number(qRows[0].committed || 0) + Number(it.Quantity || 0));
                await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
            }
        }

        await connection.query(
            `UPDATE customer_inquiries SET salesOrderId = ?, status = 'Converted', convertedAt = NOW(), updatedAt = NOW() WHERE id = ?`,
            [orderId, inquiry.id]
        );

        await appendFollowUp(connection, {
            inquiryId: inquiry.id,
            user: req.user,
            note: `Transferred to Sales Order ${orderId} (stock reserved).`,
            kind: 'conversion'
        });

        await connection.commit();
        res.status(201).json({
            message: `Sales Order ${orderId} created from ${inquiry.requestId}.`,
            salesOrderId: orderId,
            status: 'Converted'
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─── CONVERT TO DIRECT SALE ──────────────────────────────────
exports.convertToSale = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const check = await loadAndLockForConversion(connection, req, 'sale');
        if (check.error) {
            await connection.rollback();
            return res.status(check.status).json({ error: check.error, blockers: check.blockers || [] });
        }
        const { inquiry, items } = check;

        const [maxRow] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) AS maxId FROM sales FOR UPDATE');
        const nextNum = (maxRow[0]?.maxId || 0) + 1;
        const saleId = `SAL-${nextNum}`;

        const totalPrice = round2(inquiry.TotalPrice || 0);
        const amountPaid = round2(req.body?.AmountPaid || 0);
        const paymentMethodId = req.body?.PaymentMethodId ? Number(req.body.PaymentMethodId) : null;
        const fsNumber = req.body?.FsNumber ? String(req.body.FsNumber).trim() : null;
        const bankRef = req.body?.BankReferenc ? String(req.body.BankReferenc).trim() : null;

        await connection.query(
            `INSERT INTO sales (ID, TranId, CustomerId, userId, Date, SubPric, VAT, TotalPrice, Withholding, FsNumber, RefNumber, PaymentMethodId, BankReferenc)
             VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, 0, ?, ?, ?, ?)`,
            [
                saleId,
                inquiry.requestId || `REQ-${inquiry.id}`,
                inquiry.customerId,
                req.user?.id || inquiry.userId || null,
                inquiry.SubPric || 0,
                inquiry.VAT || 0,
                totalPrice,
                fsNumber,
                inquiry.requestId || null,
                paymentMethodId,
                bankRef
            ]
        );

        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const lineId = `SLI-${nextNum}-${i + 1}`;
            await connection.query(
                `INSERT INTO salesitem (Id, ItemId, Quantity, Price, Discount, VAT, TotalPrice, SalesID, TransactionId)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [lineId, it.ItemId, it.Quantity, it.Price, it.Discount || 0, it.VAT || 0, it.TotalPrice || 0, saleId, inquiry.requestId || null]
            );

            const isSvc = Boolean(it.catalogIsService ?? it.isService);
            if (!isSvc) {
                const [qRows] = await connection.query(
                    'SELECT id, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE',
                    [it.ItemId]
                );
                if (qRows.length === 0 || Number(qRows[0].available || 0) < Number(it.Quantity || 0)) {
                    await connection.rollback();
                    return res.status(422).json({
                        error: `Insufficient stock for ${it.ItemId} (${it.itemDescription}).`,
                        blockers: [`Insufficient stock for ${it.ItemId} (${it.itemDescription}).`]
                    });
                }
                const newAvail = round2(Number(qRows[0].available || 0) - Number(it.Quantity || 0));
                const newComm = round2(Number(qRows[0].committed || 0) + Number(it.Quantity || 0));
                await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
            }
        }

        // Record credit_sales if unpaid or partially paid
        const remaining = round2(Math.max(0, totalPrice - amountPaid));
        if (remaining > 0.005) {
            const creditId = `CRD-${Date.now().toString(36).toUpperCase()}`;
            await connection.query(
                `INSERT INTO credit_sales (id, SalesId, CustomerId, TotalAmount, AmountPaid, RemainingAmount, Status, Notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [creditId, saleId, inquiry.customerId, totalPrice, amountPaid, remaining, amountPaid > 0 ? 'Partial' : 'Unpaid', `Converted from ${inquiry.requestId}`]
            );
        }

        // Record customer_ledger debit (+ credit if paid)
        const now = new Date();
        await recordCustomerLedgerEntry(connection, {
            CustomerId: inquiry.customerId,
            TransactionType: 'Sale',
            ReferenceId: saleId,
            Detail: `Sale ${saleId} (from ${inquiry.requestId})`,
            Amount: totalPrice,
            Flow: 'Debit',
            TransactionDate: now
        });

        if (amountPaid > 0) {
            await recordCustomerLedgerEntry(connection, {
                CustomerId: inquiry.customerId,
                TransactionType: 'Sale Deposit',
                ReferenceId: saleId,
                Detail: bankRef ? `Payment (${bankRef})` : `Direct payment on ${saleId}`,
                Amount: amountPaid,
                Flow: 'Credit',
                TransactionDate: now
            });
            if (paymentMethodId) {
                const [[cust]] = await connection.query('SELECT name FROM customers WHERE id = ?', [inquiry.customerId]);
                await recordBankLedgerEntry(connection, {
                    PaymentMethodId: paymentMethodId,
                    TransactionType: 'Sale',
                    ReferenceId: saleId,
                    Description: `Sale ${saleId} (from ${inquiry.requestId})`,
                    Amount: amountPaid,
                    DebitAmount: amountPaid,
                    CreditAmount: 0,
                    Flow: 'Debit',
                    CounterpartyName: cust?.name || 'Customer',
                    CounterpartyAccount: bankRef,
                    Category: 'Sales Revenue',
                    UserId: req.user?.id || null,
                    TransactionDate: now
                });
            }
        }

        await connection.query(
            `UPDATE customer_inquiries SET saleId = ?, status = 'Converted', convertedAt = NOW(), updatedAt = NOW() WHERE id = ?`,
            [saleId, inquiry.id]
        );

        await appendFollowUp(connection, {
            inquiryId: inquiry.id,
            user: req.user,
            note: `Converted to Direct Sale ${saleId} (${remaining > 0 ? `Credit due ETB ${remaining.toFixed(2)}` : 'Paid in full'}).`,
            kind: 'conversion'
        });

        await connection.commit();
        res.status(201).json({
            message: `Sale ${saleId} created from ${inquiry.requestId}.`,
            saleId,
            status: 'Converted'
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
