const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');
const { recordCustomerLedgerEntry } = require('../helpers/ledgerHelper');

const combineDateWithCurrentTime = (dateStr) => {
    if (!dateStr) return new Date();
    if (String(dateStr).includes('T') || String(dateStr).includes(':')) {
        return new Date(dateStr);
    }
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    return new Date(`${dateStr}T${timeStr}`);
};

async function nextAtomicId(connection, table, idCol, prefix) {
    await connection.query('INSERT IGNORE INTO id_sequences (prefix, last_val) VALUES (?, 0)', [prefix]);
    const [[seqRow]] = await connection.query('SELECT last_val FROM id_sequences WHERE prefix = ? FOR UPDATE', [prefix]);
    const [maxRows] = await connection.query(
        `SELECT MAX(CAST(SUBSTRING(\`${idCol}\`, ?) AS UNSIGNED)) AS maxId FROM \`${table}\` WHERE \`${idCol}\` LIKE ?`,
        [prefix.length + 1, `${prefix}%`]
    );
    const nextVal = Math.max(Number(seqRow?.last_val || 0), Number(maxRows?.[0]?.maxId || 0)) + 1;
    await connection.query('UPDATE id_sequences SET last_val = ? WHERE prefix = ?', [nextVal, prefix]);
    return `${prefix}${nextVal}`;
}

// GET all deliveries
exports.getDeliveries = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT d.*,
                sd.CustomerId as StandaloneCustomerId,
                sd.ReturnStatus,
                sld.SalesId,
                s.CustomerId as SaleCustomerId,
                c_sale.name as saleCustomerName,
                c_sale.phone1 as saleCustomerPhone,
                c_sale.phone2 as saleCustomerPhone2,
                c_stand.name as standaloneCustomerName,
                c_stand.phone1 as standaloneCustomerPhone,
                c_stand.phone2 as standaloneCustomerPhone2,
                u.username as userName,
                (SELECT COUNT(*) FROM deliveryitem di WHERE di.DeliveryId = d.ID) as itemCount,
                (SELECT COALESCE(SUM(di.Quantity), 0) FROM deliveryitem di WHERE di.DeliveryId = d.ID) as totalQty,
                EXISTS(SELECT 1 FROM bincards b WHERE b.referenceId = d.ID) as hasBincard
            FROM delivery d
            LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            LEFT JOIN sales s ON sld.SalesId = s.ID
            LEFT JOIN customers c_sale ON s.CustomerId = c_sale.id
            LEFT JOIN customers c_stand ON sd.CustomerId = c_stand.id
            LEFT JOIN users u ON d.userId = u.id
            ORDER BY d.Date DESC, CAST(SUBSTRING(d.ID, 5) AS UNSIGNED) DESC
        `);

        const formattedRows = rows.map(r => {
            const bincardProcessed = Boolean(r.bincardProcessed === 1 || r.hasBincard === 1 || r.Status === 'Processed');
            return {
                ...r,
                bincardProcessed,
                hasBincard: Boolean(r.hasBincard === 1),
                customerName: r.standaloneCustomerName || r.saleCustomerName || 'Walk-in',
                customerPhone: r.standaloneCustomerPhone || r.saleCustomerPhone || '',
                customerPhone2: r.standaloneCustomerPhone2 || r.saleCustomerPhone2 || '',
                CustomerId: r.StandaloneCustomerId || r.SaleCustomerId
            };
        });
        res.json(formattedRows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// GET deliverable sales (Single Aggregated SQL Query, excludes Service items)
exports.getDeliverableSales = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT
                s.ID,
                s.Date,
                s.CustomerId,
                c.name as customerName,
                c.phone1 as customerPhone,
                c.phone2 as customerPhone2,
                SUM(si.Quantity) as totalSoldQty,
                SUM(COALESCE(del.deliveredQty, 0)) as totalDeliveredQty,
                SUM(GREATEST(0, si.Quantity - COALESCE(del.deliveredQty, 0))) as remainingQty,
                COUNT(DISTINCT si.ItemId) as stockItemCount
            FROM sales s
            JOIN salesitem si ON si.SalesID = s.ID
            JOIN items i ON si.ItemId = i.id AND (i.isService IS NULL OR i.isService = 0)
            LEFT JOIN customers c ON s.CustomerId = c.id
            LEFT JOIN (
                SELECT sld.SalesId, di.ItemId, SUM(di.Quantity) as deliveredQty
                FROM deliveryitem di
                JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
                JOIN delivery d ON d.ID = di.DeliveryId
                WHERE d.Status IS NULL OR d.Status != 'Returned'
                GROUP BY sld.SalesId, di.ItemId
            ) del ON del.SalesId = s.ID AND del.ItemId = si.ItemId
            GROUP BY s.ID, s.Date, s.CustomerId, c.name, c.phone1, c.phone2
            HAVING SUM(GREATEST(0, si.Quantity - COALESCE(del.deliveredQty, 0))) > 0.0001
            ORDER BY s.Date DESC
        `);

        const result = rows.map(r => ({
            ID: r.ID,
            Date: r.Date,
            CustomerId: r.CustomerId,
            customerName: r.customerName || 'Walk-in',
            customerPhone: r.customerPhone || '',
            customerPhone2: r.customerPhone2 || '',
            totalSoldQty: parseFloat(r.totalSoldQty || 0),
            totalDeliveredQty: parseFloat(r.totalDeliveredQty || 0),
            remainingQty: parseFloat(r.remainingQty || 0),
            deliveryStatus: parseFloat(r.totalDeliveredQty || 0) > 0 ? 'Partial Delivery' : 'Pending'
        }));

        res.json(result);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// GET delivery by ID (with items & warehouse bincard allocations)
exports.getDeliveryById = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [delivery] = await db.query(`
            SELECT d.*,
                sd.CustomerId as StandaloneCustomerId,
                sd.ReturnStatus,
                sld.SalesId,
                s.CustomerId as SaleCustomerId,
                c_sale.name as saleCustomerName,
                c_sale.tin as saleCustomerTin,
                c_stand.name as standaloneCustomerName,
                c_stand.tin as standaloneCustomerTin,
                u.username as userName,
                EXISTS(SELECT 1 FROM bincards b WHERE b.referenceId = d.ID) as hasBincard
            FROM delivery d
            LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            LEFT JOIN sales s ON sld.SalesId = s.ID
            LEFT JOIN customers c_sale ON s.CustomerId = c_sale.id
            LEFT JOIN customers c_stand ON sd.CustomerId = c_stand.id
            LEFT JOIN users u ON d.userId = u.id
            WHERE d.ID = ?
        `, [req.params.id]);

        if (delivery.length === 0) return res.status(404).json({ error: 'Delivery not found' });

        const d = delivery[0];
        d.customerName = d.standaloneCustomerName || d.saleCustomerName || 'Walk-in';
        d.customerTin = d.standaloneCustomerTin || d.saleCustomerTin || '';
        d.CustomerId = d.StandaloneCustomerId || d.SaleCustomerId;
        d.bincardProcessed = Boolean(d.bincardProcessed === 1 || d.hasBincard === 1 || d.Status === 'Processed');
        d.hasBincard = Boolean(d.hasBincard === 1);

        const [items] = await db.query(`
            SELECT di.*, i.description as itemDescription, i.isService, i.image, i.price, cd.name as codeName, u.name as unitName
            FROM deliveryitem di
            LEFT JOIN items i ON di.ItemId = i.id
            LEFT JOIN codes cd ON i.codeId = cd.id
            LEFT JOIN units u ON i.unitId = u.unitId
            WHERE di.DeliveryId = ?
        `, [req.params.id]);

        const [bincardRows] = await db.query(`
            SELECT b.*, w.name as warehouseName
            FROM bincards b
            LEFT JOIN warehouses w ON b.warehouseId = w.id
            WHERE b.referenceId = ?
            ORDER BY b.id ASC
        `, [req.params.id]);

        res.json({ ...d, items, bincardAllocations: bincardRows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// GET sale info with its stockable sold items + already-delivered quantities (excludes services)
exports.getSaleDeliveryStatus = async (req, res) => {
    try {
        const saleId = req.params.saleId;
        const [saleItems] = await db.query(`
            SELECT si.ItemId, si.Quantity as SoldQty, i.description as itemDescription, i.isService, cd.name as codeName, i.image
            FROM salesitem si
            JOIN items i ON si.ItemId = i.id
            LEFT JOIN codes cd ON i.codeId = cd.id
            WHERE si.SalesID = ? AND (i.isService IS NULL OR i.isService = 0)
        `, [saleId]);

        if (saleItems.length === 0) return res.status(404).json({ error: 'Sale not found or has no stockable items.' });

        const [deliveredRows] = await db.query(`
            SELECT di.ItemId, SUM(di.Quantity) as DeliveredQty
            FROM deliveryitem di
            JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
            JOIN delivery d ON d.ID = di.DeliveryId
            WHERE sld.SalesId = ? AND (d.Status IS NULL OR d.Status != 'Returned')
            GROUP BY di.ItemId
        `, [saleId]);

        const deliveredMap = {};
        deliveredRows.forEach(r => { deliveredMap[r.ItemId] = parseFloat(r.DeliveredQty || 0); });

        const itemStatus = saleItems.map(item => ({
            ItemId: item.ItemId,
            itemDescription: item.itemDescription,
            codeName: item.codeName || '',
            image: item.image || null,
            isService: false,
            SoldQty: parseFloat(item.SoldQty),
            DeliveredQty: deliveredMap[item.ItemId] || 0,
            RemainingQty: Math.max(0, parseFloat(item.SoldQty) - (deliveredMap[item.ItemId] || 0))
        }));

        const [previousDeliveries] = await db.query(`
            SELECT d.ID, d.Date, d.Status, d.bincardProcessed
            FROM delivery d
            JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            WHERE sld.SalesId = ?
            ORDER BY d.Date ASC
        `, [saleId]);

        res.json({ saleId, items: itemStatus, previousDeliveries });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// POST create delivery (excludes service items, does not overwrite sibling Processed deliveries)
exports.createDelivery = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { SalesId, CustomerId, Type, Date: deliveryDate, items, userId } = req.body;
        const isStandalone = Type === 'Standalone';

        if (!isStandalone && !SalesId) return res.status(400).json({ error: 'SalesId is required for sale-linked deliveries.' });
        if (isStandalone && !CustomerId) return res.status(400).json({ error: 'CustomerId is required for standalone deliveries.' });
        if (!items || items.length === 0) return res.status(400).json({ error: 'At least one item is required.' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Filter out non-stock service items and zero-qty rows
        const validStockItems = [];
        for (const it of items) {
            const qty = parseFloat(it.Quantity || 0);
            if (!it.ItemId || qty <= 0) continue;
            const [[itemInfo]] = await connection.query('SELECT id, description, isService FROM items WHERE id = ?', [it.ItemId]);
            if (!itemInfo) throw new Error(`Item ${it.ItemId} not found.`);
            if (itemInfo.isService === 1 || itemInfo.isService === true) continue;
            validStockItems.push({ ...it, Quantity: qty, description: itemInfo.description });
        }

        if (validStockItems.length === 0) {
            await connection.rollback();
            return res.status(400).json({ error: 'At least one non-service stockable item with quantity > 0 is required.' });
        }

        if (!isStandalone) {
            const [saleItems] = await connection.query(`
                SELECT si.ItemId, si.Quantity as SoldQty
                FROM salesitem si
                JOIN items i ON si.ItemId = i.id AND (i.isService IS NULL OR i.isService = 0)
                WHERE si.SalesID = ?
            `, [SalesId]);
            if (saleItems.length === 0) throw new Error('Sale not found or has no stockable items.');

            const [deliveredRows] = await connection.query(`
                SELECT di.ItemId, SUM(di.Quantity) as DeliveredQty
                FROM deliveryitem di
                JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
                JOIN delivery d ON d.ID = di.DeliveryId
                WHERE sld.SalesId = ? AND (d.Status IS NULL OR d.Status != 'Returned')
                GROUP BY di.ItemId
            `, [SalesId]);

            const deliveredMap = {};
            deliveredRows.forEach(r => { deliveredMap[r.ItemId] = parseFloat(r.DeliveredQty || 0); });
            const soldMap = {};
            saleItems.forEach(s => { soldMap[s.ItemId] = parseFloat(s.SoldQty); });

            for (const item of validStockItems) {
                const soldQty = soldMap[item.ItemId] || 0;
                const remaining = soldQty - (deliveredMap[item.ItemId] || 0);
                if (item.Quantity > remaining + 0.0001) {
                    await connection.rollback();
                    return res.status(400).json({ error: `Cannot deliver ${item.Quantity} of "${item.description}". Only ${Math.max(0, remaining)} remaining.` });
                }
            }
        }

        // Atomic Delivery ID
        const deliveryId = await nextAtomicId(connection, 'delivery', 'ID', 'DEL-');
        const nextIdNum = deliveryId.replace(/^DEL-/, '');

        // Standardize lifecycle: all new deliveries start as 'Pending' until Bincard-processed
        await connection.query(
            'INSERT INTO delivery (ID, Type, Date, Status, bincardProcessed, userId) VALUES (?, ?, ?, ?, 0, ?)',
            [deliveryId, isStandalone ? 'Standalone' : 'Sales', combineDateWithCurrentTime(deliveryDate), 'Pending', userId || req.user?.id || null]
        );

        if (isStandalone) {
            await connection.query(
                'INSERT INTO standalonedelivery (DeliveryId, CustomerId, ReturnStatus) VALUES (?, ?, ?)',
                [deliveryId, CustomerId, 'None']
            );
        } else {
            await connection.query(
                'INSERT INTO salelinkeddelivery (DeliveryId, SalesId) VALUES (?, ?)',
                [deliveryId, SalesId]
            );
        }

        for (let i = 0; i < validStockItems.length; i++) {
            const { ItemId, Quantity, warehouseId, description } = validStockItems[i];
            const itemUniqueId = `DTI-${nextIdNum}-${i + 1}`;
            await connection.query(
                'INSERT INTO deliveryitem (Id, DeliveryId, ItemId, Quantity, warehouseId) VALUES (?, ?, ?, ?, ?)',
                [itemUniqueId, deliveryId, ItemId, Quantity, warehouseId || null]
            );

            // Reserve stock for Standalone deliveries (Available -> Committed) with FOR UPDATE lock
            if (isStandalone) {
                const [qRows] = await connection.query(
                    'SELECT id, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE',
                    [ItemId]
                );
                if (qRows.length === 0) throw new Error(`Inventory record not found for item: ${description}`);
                const currentAvailable = parseFloat(qRows[0].available || 0);
                const currentCommitted = parseFloat(qRows[0].committed || 0);
                if (currentAvailable < Quantity) {
                    await connection.rollback();
                    return res.status(400).json({ error: `Insufficient available stock for "${description}". Available: ${currentAvailable}, Requested: ${Quantity}` });
                }
                await connection.query(
                    'UPDATE quantities SET available = ?, committed = ? WHERE id = ?',
                    [currentAvailable - Quantity, currentCommitted + Quantity, qRows[0].id]
                );
            }
        }

        await connection.commit();
        res.status(201).json({ message: 'Delivery recorded successfully', deliveryId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// DELETE delivery (hard immutability lock if Bincard-processed)
exports.deleteDelivery = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const deliveryId = req.params.id;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [delRows] = await connection.query(`
            SELECT d.ID, d.Type, d.Status, d.bincardProcessed, sld.SalesId
            FROM delivery d
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            WHERE d.ID = ?
            FOR UPDATE
        `, [deliveryId]);

        if (delRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Delivery not found' });
        }

        const del = delRows[0];
        const [bcRows] = await connection.query('SELECT 1 FROM bincards WHERE referenceId = ? LIMIT 1', [deliveryId]);
        if (bcRows.length > 0 || del.bincardProcessed === 1 || ['Processed', 'Returned', 'Sold'].includes(del.Status)) {
            await connection.rollback();
            return res.status(409).json({ error: 'Cannot delete this delivery because it has already been processed to Bincard (or marked Returned/Sold).' });
        }

        // Release committed reservation back to available for unprocessed Standalone deliveries
        if (del.Type === 'Standalone') {
            const [items] = await connection.query('SELECT ItemId, Quantity FROM deliveryitem WHERE DeliveryId = ?', [deliveryId]);
            for (const item of items) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE', [item.ItemId]);
                if (qRows.length > 0) {
                    const qty = parseFloat(item.Quantity || 0);
                    await connection.query(
                        'UPDATE quantities SET available = available + ?, committed = GREATEST(0, committed - ?) WHERE id = ?',
                        [qty, qty, qRows[0].id]
                    );
                }
            }
        }

        await connection.query('DELETE FROM deliveryitem WHERE DeliveryId = ?', [deliveryId]);
        await connection.query('DELETE FROM standalonedelivery WHERE DeliveryId = ?', [deliveryId]);
        await connection.query('DELETE FROM salelinkeddelivery WHERE DeliveryId = ?', [deliveryId]);
        await connection.query('DELETE FROM delivery WHERE ID = ?', [deliveryId]);

        await connection.commit();
        res.json({ message: 'Delivery deleted successfully.' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// POST return delivery (Standalone consignment only; restores exact warehouse_stock bins + Return In bincards if processed)
exports.returnDelivery = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const deliveryId = req.params.id;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[del]] = await connection.query(`
            SELECT d.ID, d.Type, d.Status, d.bincardProcessed, sd.ReturnStatus
            FROM delivery d
            LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
            WHERE d.ID = ?
            FOR UPDATE
        `, [deliveryId]);

        if (!del) {
            await connection.rollback();
            return res.status(404).json({ error: 'Delivery not found' });
        }
        if (del.Type !== 'Standalone') {
            await connection.rollback();
            return res.status(400).json({ error: 'Only Standalone (consignment) deliveries can be returned via this action.' });
        }
        if (del.Status === 'Sold' || del.Status === 'Returned' || del.ReturnStatus === 'Full') {
            await connection.rollback();
            return res.status(400).json({ error: 'This delivery is already Sold or Returned.' });
        }

        const [issuedBincards] = await connection.query(
            'SELECT itemId, warehouseId, quantityOut, unitCost FROM bincards WHERE referenceId = ? AND quantityOut > 0',
            [deliveryId]
        );
        const wasProcessed = del.bincardProcessed === 1 || issuedBincards.length > 0;
        const returnDate = new Date();
        const actorId = req.user?.id || null;

        if (wasProcessed) {
            // Restore exact physical quantities back to the exact warehouses from which they were issued
            for (const bc of issuedBincards) {
                const qty = parseFloat(bc.quantityOut || 0);
                if (qty <= 0) continue;

                await connection.query(
                    'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ? FOR UPDATE',
                    [bc.itemId, bc.warehouseId]
                );
                await connection.query(`
                    INSERT INTO warehouse_stock (itemId, warehouseId, onHand)
                    VALUES (?, ?, ?)
                    ON DUPLICATE KEY UPDATE onHand = onHand + ?
                `, [bc.itemId, bc.warehouseId, qty, qty]);

                const [qRows] = await connection.query('SELECT id FROM quantities WHERE itemsId = ? FOR UPDATE', [bc.itemId]);
                if (qRows.length > 0) {
                    await connection.query('UPDATE quantities SET onHand = onHand + ?, available = available + ? WHERE id = ?', [qty, qty, qRows[0].id]);
                }

                await connection.query(
                    'INSERT INTO bincards (itemId, warehouseId, referenceId, movementType, quantityIn, quantityOut, unitCost, userId, date) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)',
                    [bc.itemId, bc.warehouseId, deliveryId, 'Return In', qty, parseFloat(bc.unitCost || 0).toFixed(2), actorId, returnDate]
                );
            }
        } else {
            // Release committed reservation back to available
            const [items] = await connection.query('SELECT ItemId, Quantity FROM deliveryitem WHERE DeliveryId = ?', [deliveryId]);
            for (const item of items) {
                const qty = parseFloat(item.Quantity || 0);
                const [qRows] = await connection.query('SELECT id FROM quantities WHERE itemsId = ? FOR UPDATE', [item.ItemId]);
                if (qRows.length > 0) {
                    await connection.query(
                        'UPDATE quantities SET available = available + ?, committed = GREATEST(0, committed - ?) WHERE id = ?',
                        [qty, qty, qRows[0].id]
                    );
                }
            }
        }

        await connection.query('UPDATE standalonedelivery SET ReturnStatus = "Full" WHERE DeliveryId = ?', [deliveryId]);
        await connection.query('UPDATE delivery SET Status = "Returned" WHERE ID = ?', [deliveryId]);

        await connection.commit();
        res.json({
            message: wasProcessed
                ? 'Consignment returned: exact warehouse bins restored and Return In Bincard entries logged.'
                : 'Unprocessed consignment returned and reserved stock released.'
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// POST convert standalone delivery to a Sale atomically (does NOT double-deduct stock if already Bincard-processed)
exports.convertDeliveryToSale = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const deliveryId = req.params.id;
        const { PaymentMethodId = null, markAsCredit = true, FsNumber = null, RefNumber = null } = req.body || {};

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[del]] = await connection.query(`
            SELECT d.*, sd.CustomerId as StandaloneCustomerId, sd.ReturnStatus
            FROM delivery d
            LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
            WHERE d.ID = ?
            FOR UPDATE
        `, [deliveryId]);

        if (!del) {
            await connection.rollback();
            return res.status(404).json({ error: 'Delivery not found' });
        }
        if (del.Type !== 'Standalone') {
            await connection.rollback();
            return res.status(400).json({ error: 'Only Standalone deliveries can be converted to a Sale.' });
        }
        if (del.Status === 'Returned' || del.ReturnStatus === 'Full' || del.Status === 'Sold') {
            await connection.rollback();
            return res.status(409).json({ error: `Delivery is already ${del.Status} and cannot be converted.` });
        }

        const [delItems] = await connection.query(`
            SELECT di.ItemId, di.Quantity, i.price, COALESCE(t.amount, 0) as taxPct
            FROM deliveryitem di
            JOIN items i ON di.ItemId = i.id
            LEFT JOIN taxes t ON i.taxId = t.id
            WHERE di.DeliveryId = ?
        `, [deliveryId]);

        if (delItems.length === 0) throw new Error('Delivery has no items to invoice.');

        const saleId = await nextAtomicId(connection, 'sales', 'ID', 'SAL-');
        const nextSaleNum = saleId.replace(/^SAL-/, '');
        const saleDate = new Date();
        const customerId = del.StandaloneCustomerId || null;
        const actorId = req.user?.id || del.userId || null;

        let subTotal = 0;
        let totalVat = 0;
        const computedLines = delItems.map((it, idx) => {
            const qty = parseFloat(it.Quantity || 0);
            const price = parseFloat(it.price || 0);
            const lineSub = qty * price;
            const lineVat = lineSub * (parseFloat(it.taxPct || 0) / 100);
            subTotal += lineSub;
            totalVat += lineVat;
            return {
                id: `SLI-${nextSaleNum}-${idx + 1}`,
                ItemId: it.ItemId,
                Quantity: qty,
                Price: price,
                VAT: lineVat,
                TotalPrice: lineSub + lineVat
            };
        });
        const grandTotal = subTotal + totalVat;

        await connection.query(`
            INSERT INTO sales (ID, userId, CustomerId, Date, SubPric, VAT, TotalPrice, Withholding, FsNumber, RefNumber, TranId, PaymentMethodId)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
        `, [
            saleId,
            actorId,
            customerId,
            saleDate,
            subTotal.toFixed(2),
            totalVat.toFixed(2),
            grandTotal.toFixed(2),
            FsNumber || null,
            RefNumber || `Converted from ${deliveryId}`,
            deliveryId,
            markAsCredit ? null : PaymentMethodId
        ]);

        for (const ln of computedLines) {
            await connection.query(`
                INSERT INTO salesitem (Id, ItemId, Quantity, Price, VAT, TotalPrice, SalesID)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `, [ln.id, ln.ItemId, ln.Quantity, ln.Price.toFixed(2), ln.VAT.toFixed(2), ln.TotalPrice.toFixed(2), saleId]);
        }

        // Note: Stock was already reserved (if pending) OR already physically deducted via Bincard (if processed) — do NOT double-deduct!
        await connection.query(
            'INSERT INTO salelinkeddelivery (DeliveryId, SalesId) VALUES (?, ?) ON DUPLICATE KEY UPDATE SalesId = VALUES(SalesId)',
            [deliveryId, saleId]
        );
        await connection.query('UPDATE delivery SET Status = "Sold", convertedSaleId = ? WHERE ID = ?', [saleId, deliveryId]);

        if (markAsCredit && customerId) {
            const credId = await nextAtomicId(connection, 'credit_sales', 'id', 'CRD-');
            await connection.query(`
                INSERT INTO credit_sales (id, SalesId, CustomerId, TotalAmount, AmountPaid, RemainingAmount, Status, CreatedAt)
                VALUES (?, ?, ?, ?, 0, ?, 'Unpaid', ?)
            `, [credId, saleId, customerId, grandTotal.toFixed(2), grandTotal.toFixed(2), saleDate]);
        }

        if (customerId) {
            await recordCustomerLedgerEntry(connection, {
                CustomerId: customerId,
                TransactionType: 'Sale',
                ReferenceId: saleId,
                Detail: `Converted from Consignment ${deliveryId}`,
                Amount: grandTotal,
                Flow: 'Debit',
                TransactionDate: saleDate
            });
        }

        await connection.commit();
        res.status(201).json({ message: `Converted to Sale ${saleId} successfully`, saleId, deliveryId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// PUT mark delivery as sold (link to existing SalesId)
exports.markAsSold = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { SalesId } = req.body;
        const deliveryId = req.params.id;
        if (!SalesId) return res.status(400).json({ error: 'SalesId is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[del]] = await connection.query('SELECT Type, Status FROM delivery WHERE ID = ? FOR UPDATE', [deliveryId]);
        if (!del) {
            await connection.rollback();
            return res.status(404).json({ error: 'Delivery not found' });
        }
        if (del.Status === 'Returned' || del.Status === 'Sold') {
            await connection.rollback();
            return res.status(409).json({ error: `Delivery is already ${del.Status}.` });
        }

        await connection.query(
            'INSERT INTO salelinkeddelivery (DeliveryId, SalesId) VALUES (?, ?) ON DUPLICATE KEY UPDATE SalesId = ?',
            [deliveryId, SalesId, SalesId]
        );
        await connection.query('UPDATE delivery SET Status = "Sold", convertedSaleId = ? WHERE ID = ?', [SalesId, deliveryId]);

        await connection.commit();
        res.json({ message: 'Delivery marked as sold and linked to sale.' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// Strictly Read-Only Warehouse Stock endpoint (no side-effecting sync calls)
exports.getWarehouseStock = async (req, res) => {
    try {
        const [wsRows] = await db.query(`
            SELECT ws.itemId, ws.warehouseId, i.description AS itemDescription, w.name AS warehouseName, ws.onHand
            FROM warehouse_stock ws
            JOIN items i ON ws.itemId = i.id
            JOIN warehouses w ON ws.warehouseId = w.id
            ORDER BY i.description ASC, w.name ASC
        `);

        const [qRows] = await db.query(`
            SELECT q.itemsId AS itemId, i.description AS itemDescription,
                   q.onHand, q.available, q.committed
            FROM quantities q
            JOIN items i ON q.itemsId = i.id
            WHERE i.isService IS NULL OR i.isService = 0
            ORDER BY i.description ASC
        `);

        res.json({ warehouseStock: wsRows, globalStock: qRows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ============================================================================
// UNIFIED 4-TYPE BINCARDS QUEUE, PRODUCTION STOCK SLIPS, PROCESS & HISTORY
// ============================================================================

// POST create a Production Stock Slip (RawMaterialOut -> RAW- | FinishedGoodsIn -> FG-)
exports.createProductionStockOrder = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { kind, batchId, department, date, notes, lines } = req.body;
        if (!['RawMaterialOut', 'FinishedGoodsIn'].includes(kind)) {
            return res.status(400).json({ error: 'kind must be RawMaterialOut or FinishedGoodsIn' });
        }
        if (!Array.isArray(lines) || lines.length === 0) {
            return res.status(400).json({ error: 'At least one item line is required' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const prefix = kind === 'RawMaterialOut' ? 'RAW-' : 'FG-';
        const orderId = await nextAtomicId(connection, 'production_stock_orders', 'id', prefix);
        const orderDate = combineDateWithCurrentTime(date);

        await connection.query(`
            INSERT INTO production_stock_orders (id, kind, batchId, department, date, notes, status, bincardProcessed, userId)
            VALUES (?, ?, ?, ?, ?, ?, 'Pending', 0, ?)
        `, [orderId, kind, batchId || null, department || 'Production Floor', orderDate, notes || null, req.user?.id || null]);

        for (const ln of lines) {
            const qty = parseFloat(ln.qty ?? ln.quantity ?? 0);
            if (!ln.itemId || qty <= 0) continue;
            await connection.query(
                'INSERT INTO production_stock_order_items (orderId, itemId, quantity) VALUES (?, ?, ?)',
                [orderId, ln.itemId, qty]
            );
        }

        await connection.commit();
        res.status(201).json({ message: `Production slip ${orderId} created`, id: orderId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// GET unified 4-type pending Bincard queue
exports.getBincardQueue = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const queue = [];

        // 1. Pending Deliveries (OUT)
        const [deliveries] = await db.query(`
            SELECT d.ID as referenceId, d.Date as date, d.Type as subType, sld.SalesId,
                COALESCE(c_stand.name, c_sale.name, 'Walk-in') as party
            FROM delivery d
            LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            LEFT JOIN sales s ON sld.SalesId = s.ID
            LEFT JOIN customers c_sale ON s.CustomerId = c_sale.id
            LEFT JOIN customers c_stand ON sd.CustomerId = c_stand.id
            WHERE d.bincardProcessed = 0
              AND (d.Status IS NULL OR d.Status NOT IN ('Processed', 'Returned', 'Sold'))
              AND NOT EXISTS (SELECT 1 FROM bincards b WHERE b.referenceId = d.ID)
            ORDER BY d.Date DESC
        `);

        if (deliveries.length > 0) {
            const delIds = deliveries.map(d => d.referenceId);
            const [delItems] = await db.query(`
                SELECT di.DeliveryId as refId, di.ItemId as itemId, di.Quantity as qty,
                    i.description as itemDescription, cd.name as sku, i.image,
                    COALESCE(NULLIF(i.cost, 0), i.price, 0) as unitCost
                FROM deliveryitem di
                JOIN items i ON di.ItemId = i.id AND (i.isService IS NULL OR i.isService = 0)
                LEFT JOIN codes cd ON i.codeId = cd.id
                WHERE di.DeliveryId IN (?)
            `, [delIds]);
            const byRef = new Map();
            for (const it of delItems) {
                if (!byRef.has(it.refId)) byRef.set(it.refId, []);
                byRef.get(it.refId).push({ ...it, qty: parseFloat(it.qty || 0), unitCost: parseFloat(it.unitCost || 0) });
            }
            for (const d of deliveries) {
                const lines = byRef.get(d.referenceId) || [];
                if (lines.length === 0) continue;
                queue.push({
                    kind: 'Delivery',
                    direction: 'OUT',
                    referenceId: d.referenceId,
                    batchId: d.SalesId || (d.subType === 'Standalone' ? 'Consignment' : null),
                    party: d.party,
                    date: d.date,
                    notes: d.subType === 'Standalone' ? 'Standalone Consignment' : `Sale ${d.SalesId || ''}`,
                    lines
                });
            }
        }

        // 2 & 3. Pending Production Stock Orders (RawMaterialOut -> OUT, FinishedGoodsIn -> IN)
        const [prodSlips] = await db.query(`
            SELECT * FROM production_stock_orders
            WHERE bincardProcessed = 0 AND status = 'Pending'
            ORDER BY date DESC
        `);
        if (prodSlips.length > 0) {
            const pIds = prodSlips.map(p => p.id);
            const [pItems] = await db.query(`
                SELECT pi.orderId as refId, pi.itemId, pi.quantity as qty,
                    i.description as itemDescription, cd.name as sku, i.image,
                    COALESCE(NULLIF(i.cost, 0), i.price, 0) as unitCost
                FROM production_stock_order_items pi
                JOIN items i ON pi.itemId = i.id
                LEFT JOIN codes cd ON i.codeId = cd.id
                WHERE pi.orderId IN (?)
            `, [pIds]);
            const byRef = new Map();
            for (const it of pItems) {
                if (!byRef.has(it.refId)) byRef.set(it.refId, []);
                byRef.get(it.refId).push({ ...it, qty: parseFloat(it.qty || 0), unitCost: parseFloat(it.unitCost || 0) });
            }
            for (const p of prodSlips) {
                const lines = byRef.get(p.id) || [];
                if (lines.length === 0) continue;
                queue.push({
                    kind: p.kind,
                    direction: p.kind === 'RawMaterialOut' ? 'OUT' : 'IN',
                    referenceId: p.id,
                    batchId: p.batchId || null,
                    party: p.department || 'Production Floor',
                    date: p.date,
                    notes: p.notes || '',
                    lines
                });
            }
        }

        // 4. Un-received Purchase Bills (IN)
        const [purchases] = await db.query(`
            SELECT p.ID as referenceId, p.Date as date, p.RefNumber,
                COALESCE(v.name, 'Direct Supplier') as party
            FROM purchase p
            LEFT JOIN vendors v ON p.VendorId = v.id
            WHERE (p.status IS NULL OR p.status != 'Processed')
              AND NOT EXISTS (SELECT 1 FROM bincards b WHERE b.referenceId = p.ID)
            ORDER BY p.Date DESC
        `);
        if (purchases.length > 0) {
            const purIds = purchases.map(p => p.referenceId);
            const [purItems] = await db.query(`
                SELECT pi.PurchaseId as refId, pi.ItemId as itemId, pi.Quantity as qty,
                    pi.Price as unitCost, i.description as itemDescription, cd.name as sku, i.image
                FROM purchaseitem pi
                JOIN items i ON pi.ItemId = i.id AND (i.isService IS NULL OR i.isService = 0)
                LEFT JOIN codes cd ON i.codeId = cd.id
                WHERE pi.PurchaseId IN (?)
            `, [purIds]);
            const byRef = new Map();
            for (const it of purItems) {
                if (!byRef.has(it.refId)) byRef.set(it.refId, []);
                byRef.get(it.refId).push({ ...it, qty: parseFloat(it.qty || 0), unitCost: parseFloat(it.unitCost || 0) });
            }
            for (const p of purchases) {
                const lines = byRef.get(p.referenceId) || [];
                if (lines.length === 0) continue;
                queue.push({
                    kind: 'Purchase',
                    direction: 'IN',
                    referenceId: p.referenceId,
                    batchId: p.RefNumber || null,
                    party: p.party,
                    date: p.date,
                    notes: p.RefNumber ? `Supplier Ref: ${p.RefNumber}` : 'Purchase Receipt',
                    lines
                });
            }
        }

        queue.sort((a, b) => new Date(b.date) - new Date(a.date));
        res.json(queue);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// POST unified transactional Bincard processor with multi-warehouse splitting
exports.processUnifiedBincard = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { kind, referenceId, processDate, allocationsByItem } = req.body;
        if (!kind || !referenceId || !allocationsByItem) {
            return res.status(400).json({ error: 'kind, referenceId, and allocationsByItem are required.' });
        }

        const isOut = kind === 'Delivery' || kind === 'RawMaterialOut';
        const isIn = kind === 'FinishedGoodsIn' || kind === 'Purchase';
        if (!isOut && !isIn) {
            return res.status(400).json({ error: `Unsupported Bincard kind: ${kind}` });
        }

        const movementTypeMap = {
            Delivery: 'Delivery Out',
            RawMaterialOut: 'Raw Material Out',
            FinishedGoodsIn: 'Production Finished In',
            Purchase: 'Purchase In'
        };
        const movementType = movementTypeMap[kind];
        const txDate = combineDateWithCurrentTime(processDate);
        const actorId = req.user?.id || null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. Lock source document and fetch required lines
        let requiredLines = [];
        let batchId = null;

        if (kind === 'Delivery') {
            const [[doc]] = await connection.query('SELECT ID, Status, bincardProcessed FROM delivery WHERE ID = ? FOR UPDATE', [referenceId]);
            if (!doc) { await connection.rollback(); return res.status(404).json({ error: 'Delivery not found.' }); }
            if (doc.bincardProcessed === 1 || doc.Status === 'Processed') {
                await connection.rollback();
                return res.status(409).json({ error: `Delivery ${referenceId} is already processed to Bincard.` });
            }
            const [bcDup] = await connection.query('SELECT 1 FROM bincards WHERE referenceId = ? LIMIT 1', [referenceId]);
            if (bcDup.length > 0) {
                await connection.rollback();
                return res.status(409).json({ error: `Delivery ${referenceId} already has Bincard entries.` });
            }
            const [[sld]] = await connection.query('SELECT SalesId FROM salelinkeddelivery WHERE DeliveryId = ? LIMIT 1', [referenceId]);
            batchId = sld?.SalesId || null;

            const [rows] = await connection.query(`
                SELECT di.ItemId as itemId, SUM(di.Quantity) as qty, COALESCE(NULLIF(i.cost, 0), i.price, 0) as unitCost, i.description
                FROM deliveryitem di
                JOIN items i ON di.ItemId = i.id AND (i.isService IS NULL OR i.isService = 0)
                WHERE di.DeliveryId = ?
                GROUP BY di.ItemId, i.cost, i.price, i.description
            `, [referenceId]);
            requiredLines = rows;
        } else if (kind === 'RawMaterialOut' || kind === 'FinishedGoodsIn') {
            const [[doc]] = await connection.query('SELECT * FROM production_stock_orders WHERE id = ? FOR UPDATE', [referenceId]);
            if (!doc) { await connection.rollback(); return res.status(404).json({ error: 'Production slip not found.' }); }
            if (doc.bincardProcessed === 1 || doc.status === 'Processed') {
                await connection.rollback();
                return res.status(409).json({ error: `Production slip ${referenceId} is already processed.` });
            }
            batchId = doc.batchId || null;
            const [rows] = await connection.query(`
                SELECT pi.itemId, SUM(pi.quantity) as qty, COALESCE(NULLIF(i.cost, 0), i.price, 0) as unitCost, i.description
                FROM production_stock_order_items pi
                JOIN items i ON pi.itemId = i.id
                WHERE pi.orderId = ?
                GROUP BY pi.itemId, i.cost, i.price, i.description
            `, [referenceId]);
            requiredLines = rows;
        } else if (kind === 'Purchase') {
            const [[doc]] = await connection.query('SELECT ID, status, RefNumber FROM purchase WHERE ID = ? FOR UPDATE', [referenceId]);
            if (!doc) { await connection.rollback(); return res.status(404).json({ error: 'Purchase not found.' }); }
            if (doc.status === 'Processed') {
                await connection.rollback();
                return res.status(409).json({ error: `Purchase ${referenceId} is already processed to Bincard.` });
            }
            const [bcDup] = await connection.query('SELECT 1 FROM bincards WHERE referenceId = ? LIMIT 1', [referenceId]);
            if (bcDup.length > 0) {
                await connection.rollback();
                return res.status(409).json({ error: `Purchase ${referenceId} already has Bincard entries.` });
            }
            batchId = doc.RefNumber || null;
            const [rows] = await connection.query(`
                SELECT pi.ItemId as itemId, SUM(pi.Quantity) as qty, AVG(pi.Price) as unitCost, i.description
                FROM purchaseitem pi
                JOIN items i ON pi.ItemId = i.id AND (i.isService IS NULL OR i.isService = 0)
                WHERE pi.PurchaseId = ?
                GROUP BY pi.ItemId, i.description
            `, [referenceId]);
            requiredLines = rows;
        }

        if (requiredLines.length === 0) {
            await connection.rollback();
            return res.status(400).json({ error: 'No stockable item lines found to process.' });
        }

        // 2. Validate exact per-item allocations & apply stock updates
        for (const reqLine of requiredLines) {
            const reqQty = parseFloat(reqLine.qty || 0);
            const allocs = (allocationsByItem[reqLine.itemId] || []).filter(a => parseFloat(a.qty || 0) > 0);
            const sumAlloc = allocs.reduce((s, a) => s + parseFloat(a.qty || 0), 0);

            if (Math.abs(sumAlloc - reqQty) > 0.001) {
                await connection.rollback();
                return res.status(400).json({
                    error: `Allocated quantity (${sumAlloc}) for "${reqLine.description}" must exactly equal required quantity (${reqQty}).`
                });
            }

            // Lock global quantities row
            const [qRows] = await connection.query('SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE', [reqLine.itemId]);

            for (const al of allocs) {
                const whId = Number(al.warehouseId);
                const qty = parseFloat(al.qty);
                if (!whId || !(qty > 0)) {
                    await connection.rollback();
                    return res.status(400).json({ error: `Valid warehouse and quantity are required for "${reqLine.description}".` });
                }

                if (isOut) {
                    const [wsRows] = await connection.query(
                        'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ? FOR UPDATE',
                        [reqLine.itemId, whId]
                    );
                    const binAvail = wsRows.length > 0 ? parseFloat(wsRows[0].onHand || 0) : 0;
                    if (binAvail < qty - 0.0001) {
                        const [[wh]] = await connection.query('SELECT name FROM warehouses WHERE id = ?', [whId]);
                        await connection.rollback();
                        return res.status(400).json({
                            error: `Insufficient stock in "${wh?.name || whId}" for "${reqLine.description}". Available: ${binAvail}, Requested: ${qty}`
                        });
                    }
                    await connection.query(
                        'UPDATE warehouse_stock SET onHand = onHand - ? WHERE itemId = ? AND warehouseId = ?',
                        [qty, reqLine.itemId, whId]
                    );
                } else {
                    await connection.query(`
                        INSERT INTO warehouse_stock (itemId, warehouseId, onHand)
                        VALUES (?, ?, ?)
                        ON DUPLICATE KEY UPDATE onHand = onHand + ?
                    `, [reqLine.itemId, whId, qty, qty]);
                }

                await connection.query(`
                    INSERT INTO bincards (itemId, warehouseId, referenceId, movementType, batchId, quantityIn, quantityOut, unitCost, userId, date)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    reqLine.itemId,
                    whId,
                    referenceId,
                    movementType,
                    batchId,
                    isIn ? qty : 0,
                    isOut ? qty : 0,
                    parseFloat(reqLine.unitCost || 0).toFixed(2),
                    actorId,
                    txDate
                ]);
            }

            // Update global quantities table consistently
            if (qRows.length > 0) {
                if (kind === 'Purchase') {
                    await connection.query(
                        'UPDATE quantities SET onHand = onHand + ?, committed = GREATEST(0, committed - ?) WHERE id = ?',
                        [reqQty, reqQty, qRows[0].id]
                    );
                } else if (kind === 'FinishedGoodsIn') {
                    await connection.query(
                        'UPDATE quantities SET onHand = onHand + ?, available = available + ? WHERE id = ?',
                        [reqQty, reqQty, qRows[0].id]
                    );
                } else if (kind === 'RawMaterialOut') {
                    await connection.query(
                        'UPDATE quantities SET onHand = GREATEST(0, onHand - ?), available = GREATEST(0, available - ?) WHERE id = ?',
                        [reqQty, reqQty, qRows[0].id]
                    );
                } else if (kind === 'Delivery') {
                    await connection.query(
                        'UPDATE quantities SET onHand = GREATEST(0, onHand - ?), committed = GREATEST(0, committed - ?) WHERE id = ?',
                        [reqQty, reqQty, qRows[0].id]
                    );
                }
            } else if (isIn) {
                await connection.query(
                    'INSERT INTO quantities (itemsId, onHand, available, committed) VALUES (?, ?, ?, 0)',
                    [reqLine.itemId, reqQty, reqQty]
                );
            }
        }

        // 3. Mark source document processed
        if (kind === 'Delivery') {
            await connection.query('UPDATE delivery SET Status = "Processed", bincardProcessed = 1 WHERE ID = ?', [referenceId]);
        } else if (kind === 'RawMaterialOut' || kind === 'FinishedGoodsIn') {
            await connection.query('UPDATE production_stock_orders SET status = "Processed", bincardProcessed = 1 WHERE id = ?', [referenceId]);
        } else if (kind === 'Purchase') {
            await connection.query('UPDATE purchase SET status = "Processed" WHERE ID = ?', [referenceId]);
        }

        await connection.commit();
        res.json({ message: `${movementType} (${referenceId}) processed to Bincard successfully.` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// GET Bincard History (with live bin balance, total item stock, item metadata, and movementType fallback)
exports.getBincardHistory = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { type, warehouseId, startDate, endDate } = req.query;
        const where = ['1=1'];
        const params = [];

        if (warehouseId) {
            where.push('b.warehouseId = ?');
            params.push(warehouseId);
        }
        if (startDate) {
            where.push('DATE(b.date) >= ?');
            params.push(startDate);
        }
        if (endDate) {
            where.push('DATE(b.date) <= ?');
            params.push(endDate);
        }

        const [rows] = await db.query(`
            SELECT b.*,
                i.description as itemDesc,
                i.image as itemImage,
                cd.name as sku,
                COALESCE(NULLIF(b.unitCost, 0), NULLIF(i.cost, 0), i.price, 0) as resolvedUnitCost,
                w.name as warehouseName,
                u.username as userName,
                COALESCE(ws.onHand, 0) as liveBinBalance,
                COALESCE(q.onHand, 0) as totalCompanyStock,
                sld.SalesId as linkedSalesId
            FROM bincards b
            LEFT JOIN items i ON b.itemId = i.id
            LEFT JOIN codes cd ON i.codeId = cd.id
            LEFT JOIN warehouses w ON b.warehouseId = w.id
            LEFT JOIN users u ON b.userId = u.id
            LEFT JOIN warehouse_stock ws ON ws.itemId = b.itemId AND ws.warehouseId = b.warehouseId
            LEFT JOIN quantities q ON q.itemsId = b.itemId
            LEFT JOIN salelinkeddelivery sld ON b.referenceId = sld.DeliveryId
            WHERE ${where.join(' AND ')}
            ORDER BY b.date DESC, b.id DESC
            LIMIT 2000
        `, params);

        const inferred = rows.map(r => {
            let mvType = r.movementType;
            if (!mvType) {
                const ref = String(r.referenceId || '').toUpperCase();
                const qIn = parseFloat(r.quantityIn || 0);
                if (ref.startsWith('DEL-')) mvType = qIn > 0 ? 'Return In' : 'Delivery Out';
                else if (ref.startsWith('RAW-') || ref.endsWith('-RAW')) mvType = 'Raw Material Out';
                else if (ref.startsWith('FG-') || ref.endsWith('-FIN')) mvType = 'Production Finished In';
                else if (ref.startsWith('PUR-') || ref.startsWith('PO-')) mvType = 'Purchase In';
                else if (ref.startsWith('BEG-')) mvType = 'Opening Balance';
                else if (ref.startsWith('ADJ-')) mvType = qIn > 0 ? 'Adjustment In' : 'Adjustment Out';
                else if (ref.startsWith('WTR-')) mvType = qIn > 0 ? 'Transfer In' : 'Transfer Out';
                else mvType = qIn > 0 ? 'Stock In' : 'Stock Out';
            }
            const qIn = parseFloat(r.quantityIn || 0);
            const qOut = parseFloat(r.quantityOut || 0);
            const signedQty = qIn > 0 ? qIn : -qOut;
            return {
                ...r,
                movementType: mvType,
                direction: qIn > 0 ? 'IN' : 'OUT',
                signedQty,
                unitCost: parseFloat(r.resolvedUnitCost || 0),
                liveBinBalance: parseFloat(r.liveBinBalance || 0),
                totalCompanyStock: parseFloat(r.totalCompanyStock || 0)
            };
        });

        const finalRows = type && type !== 'All'
            ? inferred.filter(r => r.movementType === type)
            : inferred;

        res.json(finalRows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
