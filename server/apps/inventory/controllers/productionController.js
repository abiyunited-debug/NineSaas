const db = require('../config/db');

// Helper to generate next Production Order ID (PRD-1, PRD-2, ...)
async function getNextProductionId(connection) {
    const [rows] = await connection.query(`
        SELECT id FROM production_orders 
        ORDER BY CAST(SUBSTRING(id, 5) AS UNSIGNED) DESC 
        LIMIT 1
    `);
    if (rows.length === 0 || !rows[0].id) return 'PRD-1';
    const match = rows[0].id.match(/PRD-(\d+)/);
    const nextNum = match ? parseInt(match[1], 10) + 1 : 1;
    return `PRD-${nextNum}`;
}

// 1. Get All Production Orders with Filter Support
exports.getProductionOrders = async (req, res) => {
    try {
        const { from, to, status, search } = req.query;
        let query = `
            SELECT 
                po.*,
                i.description AS targetItemDesc,
                i.unitId,
                u.name AS unitName,
                w.name AS targetWarehouseName,
                usr.username AS userName,
                (SELECT COUNT(*) FROM production_order_items poi WHERE poi.productionOrderId = po.id) AS rawMaterialCount
            FROM production_orders po
            LEFT JOIN items i ON po.targetItemId = i.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN warehouses w ON po.targetWarehouseId = w.id
            LEFT JOIN users usr ON po.userId = usr.id
            WHERE 1=1
        `;
        const params = [];

        if (from) {
            query += ` AND po.date >= ?`;
            params.push(from);
        }
        if (to) {
            query += ` AND po.date <= ?`;
            params.push(to);
        }
        if (status && status !== 'all') {
            query += ` AND po.status = ?`;
            params.push(status);
        }
        if (search) {
            query += ` AND (po.id LIKE ? OR i.description LIKE ? OR po.notes LIKE ?)`;
            params.push(`%${search}%`, `%${search}%`, `%${search}%`);
        }

        query += ` ORDER BY po.createdAt DESC, po.date DESC`;
        const [rows] = await db.query(query, params);
        res.json(rows);
    } catch (err) {
        console.error('getProductionOrders error:', err);
        res.status(500).json({ error: err.message });
    }
};

// 2. Get Single Production Order Details (Header + Raw Materials)
exports.getProductionOrderById = async (req, res) => {
    try {
        const { id } = req.params;
        const [orders] = await db.query(`
            SELECT 
                po.*,
                i.description AS targetItemDesc,
                i.unitId,
                u.name AS unitName,
                w.name AS targetWarehouseName,
                usr.username AS userName
            FROM production_orders po
            LEFT JOIN items i ON po.targetItemId = i.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN warehouses w ON po.targetWarehouseId = w.id
            LEFT JOIN users usr ON po.userId = usr.id
            WHERE po.id = ?
        `, [id]);

        if (orders.length === 0) {
            return res.status(404).json({ error: 'Production order not found' });
        }

        const [rawMaterials] = await db.query(`
            SELECT 
                poi.*,
                i.description AS itemDesc,
                i.unitId,
                u.name AS unitName,
                w.name AS warehouseName
            FROM production_order_items poi
            LEFT JOIN items i ON poi.itemId = i.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN warehouses w ON poi.warehouseId = w.id
            WHERE poi.productionOrderId = ?
        `, [id]);

        res.json({
            ...orders[0],
            items: rawMaterials
        });
    } catch (err) {
        console.error('getProductionOrderById error:', err);
        res.status(500).json({ error: err.message });
    }
};

// 3. Create New Production Request (Request Raw Materials)
exports.createProductionOrder = async (req, res) => {
    let connection;
    try {
        const { date, targetItemId, targetQty, notes, items, userId } = req.body;

        if (!targetItemId || !targetQty || parseFloat(targetQty) <= 0) {
            return res.status(400).json({ error: 'Target finished product and positive quantity are required.' });
        }
        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'At least one raw material item is required.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const prdId = await getNextProductionId(connection);
        const orderDate = date || new Date().toISOString().split('T')[0];

        // Insert Header
        await connection.query(`
            INSERT INTO production_orders (id, date, targetItemId, targetQty, producedQty, status, notes, userId)
            VALUES (?, ?, ?, ?, 0.00, 'Requested', ?, ?)
        `, [prdId, orderDate, targetItemId, parseFloat(targetQty), notes || null, userId || null]);

        // Insert Raw Material Items
        for (const item of items) {
            const reqQty = parseFloat(item.requestedQty || item.Quantity || 0);
            if (!item.itemId && !item.ItemId) continue;
            if (reqQty <= 0) continue;

            await connection.query(`
                INSERT INTO production_order_items (productionOrderId, itemId, requestedQty, issuedQty, warehouseId)
                VALUES (?, ?, ?, 0.00, ?)
            `, [prdId, item.itemId || item.ItemId, reqQty, item.warehouseId || null]);
        }

        await connection.commit();
        res.status(201).json({ 
            message: `Production Order ${prdId} created successfully!`,
            id: prdId
        });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('createProductionOrder error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

// 3.5 Update Production Order (Only allowed when status = 'Requested')
exports.updateProductionOrder = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { date, targetItemId, targetQty, notes, items } = req.body;

        if (!targetItemId || !targetQty || parseFloat(targetQty) <= 0) {
            return res.status(400).json({ error: 'Target finished product and positive quantity are required.' });
        }
        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'At least one raw material item is required.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.query(`SELECT * FROM production_orders WHERE id = ? FOR UPDATE`, [id]);
        if (orders.length === 0) throw new Error('Production order not found.');
        if (orders[0].status !== 'Requested') {
            throw new Error(`Cannot edit production order in '${orders[0].status}' status.`);
        }

        // Update Header
        await connection.query(`
            UPDATE production_orders 
            SET date = ?, targetItemId = ?, targetQty = ?, notes = ?
            WHERE id = ?
        `, [date || orders[0].date, targetItemId, parseFloat(targetQty), notes || null, id]);

        // Delete old items and insert updated items
        await connection.query(`DELETE FROM production_order_items WHERE productionOrderId = ?`, [id]);

        for (const item of items) {
            const reqQty = parseFloat(item.requestedQty || item.Quantity || 0);
            if (!item.itemId && !item.ItemId) continue;
            if (reqQty <= 0) continue;

            await connection.query(`
                INSERT INTO production_order_items (productionOrderId, itemId, requestedQty, issuedQty, warehouseId)
                VALUES (?, ?, ?, 0.00, ?)
            `, [id, item.itemId || item.ItemId, reqQty, item.warehouseId || null]);
        }

        await connection.commit();
        res.json({ message: `Production Order ${id} updated successfully!` });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('updateProductionOrder error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

// 4. Issue Raw Materials (Store Keeper Dispatches Raw Materials to Production)
// Records "production RAW" in bincards (Stock OUT) and decrements warehouse stock
exports.issueRawMaterials = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { items, userId } = req.body; // items: [{ id, itemId, warehouseId, issuedQty }]

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.query(`SELECT * FROM production_orders WHERE id = ? FOR UPDATE`, [id]);
        if (orders.length === 0) throw new Error('Production order not found.');
        if (orders[0].status !== 'Requested') {
            throw new Error(`Cannot issue raw materials. Current status is '${orders[0].status}'.`);
        }

        const [existingItems] = await connection.query(`SELECT * FROM production_order_items WHERE productionOrderId = ?`, [id]);
        if (existingItems.length === 0) throw new Error('No raw material items found on this order.');

        // Reference ID formatted for clear Bincard identification
        const bincardRef = `${id}-RAW`;

        for (const rawItem of existingItems) {
            // Find user provided warehouse or use existing
            const matchedInput = (items || []).find(it => it.id === rawItem.id || it.itemId === rawItem.itemId);
            const warehouseId = matchedInput?.warehouseId || rawItem.warehouseId;
            const issueQty = parseFloat(matchedInput?.issuedQty || rawItem.requestedQty);

            if (!warehouseId) {
                throw new Error(`Warehouse is required for raw material item ID '${rawItem.itemId}'.`);
            }
            if (issueQty <= 0) {
                throw new Error(`Issued quantity must be greater than 0 for item '${rawItem.itemId}'.`);
            }

            // Update item record
            await connection.query(`
                UPDATE production_order_items 
                SET issuedQty = ?, warehouseId = ?
                WHERE id = ?
            `, [issueQty, warehouseId, rawItem.id]);

            // Bin Card OUT log
            await connection.query(`
                INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId)
                VALUES (?, ?, ?, 0.00, ?, ?)
            `, [rawItem.itemId, warehouseId, bincardRef, issueQty, userId || null]);

            // Decrement Warehouse Stock
            await connection.query(`
                INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
                VALUES (?, ?, -?) 
                ON DUPLICATE KEY UPDATE onHand = onHand - ?
            `, [rawItem.itemId, warehouseId, issueQty, issueQty]);
        }

        // Update Order Status to 'In Progress'
        await connection.query(`
            UPDATE production_orders 
            SET status = 'In Progress'
            WHERE id = ?
        `, [id]);

        await connection.commit();
        res.json({ message: `Raw materials successfully issued for ${id}. Production is now In Progress!` });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('issueRawMaterials error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

// 4.8 Finish Production (Production operator inputs produced quantity; status becomes 'Finished')
// The store keeper will then see it in Bincards to assign the warehouse and receive into stock.
exports.finishProduction = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { producedQty, notes } = req.body;

        const finalQty = parseFloat(producedQty);
        if (!finalQty || finalQty <= 0) {
            return res.status(400).json({ error: 'Please enter a valid positive finished quantity.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.query(`SELECT * FROM production_orders WHERE id = ? FOR UPDATE`, [id]);
        if (orders.length === 0) throw new Error('Production order not found.');
        if (orders[0].status !== 'In Progress' && orders[0].status !== 'Issued') {
            throw new Error(`Cannot finish production. Current status is '${orders[0].status}'. Must be 'In Progress'.`);
        }

        await connection.query(`
            UPDATE production_orders 
            SET producedQty = ?, status = 'Finished', notes = COALESCE(?, notes)
            WHERE id = ?
        `, [finalQty, notes || null, id]);

        await connection.commit();
        res.json({ message: `Production Order ${id} marked Finished (${finalQty} units)! Awaiting storekeeper receipt in Bincards.` });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('finishProduction error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

// 5. Complete Production & Receive Finished Goods into Store (Direct API fallback)
// Records "finished product" in bincards (Stock IN) and increments warehouse stock
exports.completeProduction = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { producedQty, targetWarehouseId, notes, userId } = req.body;

        const finalQty = parseFloat(producedQty);
        if (!finalQty || finalQty <= 0) {
            return res.status(400).json({ error: 'Valid finished product quantity is required.' });
        }
        if (!targetWarehouseId) {
            return res.status(400).json({ error: 'Target warehouse is required to receive finished goods.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.query(`SELECT * FROM production_orders WHERE id = ? FOR UPDATE`, [id]);
        if (orders.length === 0) throw new Error('Production order not found.');
        if (orders[0].status !== 'In Progress' && orders[0].status !== 'Issued') {
            throw new Error(`Cannot complete production order. Status is currently '${orders[0].status}'.`);
        }

        const targetItemId = orders[0].targetItemId;
        const bincardRef = `${id}-FIN`;

        // Bin Card IN log for Finished Product
        await connection.query(`
            INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId)
            VALUES (?, ?, ?, ?, 0.00, ?)
        `, [targetItemId, targetWarehouseId, bincardRef, finalQty, userId || null]);

        // Increment Warehouse Stock for Finished Product
        await connection.query(`
            INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
            VALUES (?, ?, ?) 
            ON DUPLICATE KEY UPDATE onHand = onHand + ?
        `, [targetItemId, targetWarehouseId, finalQty, finalQty]);

        // Update Order to 'Completed'
        await connection.query(`
            UPDATE production_orders 
            SET producedQty = ?, targetWarehouseId = ?, status = 'Completed', notes = COALESCE(?, notes)
            WHERE id = ?
        `, [finalQty, targetWarehouseId, notes || null, id]);

        await connection.commit();
        res.json({ message: `Production ${id} completed! ${finalQty} units received into inventory.` });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('completeProduction error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

// 6. Cancel Production Order
exports.cancelProductionOrder = async (req, res) => {
    try {
        const { id } = req.params;
        const [orders] = await db.query(`SELECT status FROM production_orders WHERE id = ?`, [id]);
        if (orders.length === 0) return res.status(404).json({ error: 'Production order not found.' });

        if (orders[0].status !== 'Requested') {
            return res.status(400).json({ 
                error: `Cannot cancel production order in '${orders[0].status}' status. Raw materials have already been processed.` 
            });
        }

        await db.query(`UPDATE production_orders SET status = 'Cancelled' WHERE id = ?`, [id]);
        res.json({ message: `Production order ${id} has been cancelled.` });
    } catch (err) {
        console.error('cancelProductionOrder error:', err);
        res.status(500).json({ error: err.message });
    }
};

// 7. Get Production Metrics (Summary Cards)
exports.getProductionMetrics = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT 
                COUNT(*) AS totalOrders,
                SUM(CASE WHEN status = 'Requested' THEN 1 ELSE 0 END) AS pendingRawMaterials,
                SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS inProgressCount,
                SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completedCount,
                COALESCE(SUM(CASE WHEN status = 'Completed' THEN producedQty ELSE 0 END), 0) AS totalProducedUnits
            FROM production_orders
        `);
        res.json(rows[0] || {
            totalOrders: 0,
            pendingRawMaterials: 0,
            inProgressCount: 0,
            completedCount: 0,
            totalProducedUnits: 0
        });
    } catch (err) {
        console.error('getProductionMetrics error:', err);
        res.status(500).json({ error: err.message });
    }
};
