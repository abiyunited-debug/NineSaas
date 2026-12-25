const db = require('../config/db');

// Helper to determine if user is a Sales role restricted to only their own sales orders.
// Admins, Managers, Cashiers, and all other non-sales roles can see every sales order.
const isRestrictedSalesRole = (user) => {
    if (!user) return false;
    const roleStr = String(user.role || '').trim().toLowerCase();
    if (!roleStr) return false;
    if (/admin|man[a]?ger|cashier|casher/i.test(roleStr)) return false;
    return /sale/i.test(roleStr);
};

exports.getOrders = async (req, res) => {
    try {
        let sql = `
            SELECT o.*, c.name as customerName, c.tin as customerTin, c.phone1 as customerPhone, c.phone2 as customerPhone2, u.username as userName, TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) as userFullName
            FROM salesorder o
            LEFT JOIN customers c ON o.CustomerId = c.id
            LEFT JOIN users u ON o.userId = u.id
        `;
        const params = [];
        if (isRestrictedSalesRole(req.user) && req.user?.id) {
            sql += ` WHERE o.userId = ? `;
            params.push(req.user.id);
        }
        sql += ` ORDER BY o.Date DESC `;

        const [rows] = await db.query(sql, params);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getOrderById = async (req, res) => {
    try {
        let sql = `
            SELECT o.*, c.name as customerName, c.tin as customerTin, c.phone1 as customerPhone, c.phone2 as customerPhone2, u.username as userName, TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) as userFullName
            FROM salesorder o
            LEFT JOIN customers c ON o.CustomerId = c.id
            LEFT JOIN users u ON o.userId = u.id
            WHERE o.ID = ?
        `;
        const params = [req.params.id];
        if (isRestrictedSalesRole(req.user) && req.user?.id) {
            sql += ` AND o.userId = ? `;
            params.push(req.user.id);
        }

        const [order] = await db.query(sql, params);

        if (order.length === 0) return res.status(404).json({ error: 'Order not found' });

        const [items] = await db.query(`
            SELECT oi.*, i.description as itemDescription, i.isService, t.amount as taxAmount
            FROM salesorderitem oi
            LEFT JOIN items i ON oi.ItemId = i.id
            LEFT JOIN taxes t ON i.taxId = t.id
            WHERE oi.SalesOrderId = ?
        `, [req.params.id]);

        res.json({ ...order[0], items });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createOrder = async (req, res) => {
    let connection;
    try {
        const { CustomerId, userId, Date: orderDate, SubPric, VAT, TotalPrice, items } = req.body;
        const effectiveUserId = (isRestrictedSalesRole(req.user) && req.user?.id) ? req.user.id : (userId || req.user?.id || null);

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [maxRow] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) as maxId FROM salesorder');
        const nextId = `ORD-${(maxRow[0].maxId || 0) + 1}`;

        await connection.query(
            'INSERT INTO salesorder (ID, CustomerId, userId, Date, SubPric, VAT, TotalPrice, Status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [nextId, CustomerId || null, effectiveUserId, orderDate || new Date(), SubPric || 0, VAT || 0, TotalPrice || 0, 'Pending']
        );

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const itemId = `ORI-${(maxRow[0].maxId || 0) + 1}-${i + 1}`;
            await connection.query(
                'INSERT INTO salesorderitem (Id, SalesOrderId, ItemId, Quantity, Price, Discount, VAT, TotalPrice) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [itemId, nextId, item.ItemId, item.Quantity, item.Price, item.Discount || 0, item.VAT, item.TotalPrice]
            );

            // Reserve stock (Move Available to Committed)
            const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
            if (qRows.length > 0) {
                const newAvail = parseFloat(qRows[0].available || 0) - parseFloat(item.Quantity);
                const newComm = parseFloat(qRows[0].committed || 0) + parseFloat(item.Quantity);
                if (newAvail < 0) throw new Error(`Insufficient stock for ${item.ItemId}`);
                await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
            }
        }

        await connection.commit();
        res.status(201).json({ message: 'Order created successfully', id: nextId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteOrder = async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [existingOrders] = await connection.query('SELECT * FROM salesorder WHERE ID = ?', [req.params.id]);
        if (existingOrders.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Order not found' });
        }
        const existingOrder = existingOrders[0];
        if (isRestrictedSalesRole(req.user) && req.user?.id && existingOrder.userId != req.user.id) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to delete your own sales orders' });
        }

        const [items] = await connection.query('SELECT ItemId, Quantity FROM salesorderitem WHERE SalesOrderId = ?', [req.params.id]);
        for (const item of items) {
            const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
            if (qRows.length > 0) {
                const newAvail = parseFloat(qRows[0].available || 0) + parseFloat(item.Quantity);
                const newComm = parseFloat(qRows[0].committed || 0) - parseFloat(item.Quantity);
                await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, Math.max(0, newComm), qRows[0].id]);
            }
        }

        await connection.query('DELETE FROM salesorder WHERE ID = ?', [req.params.id]);
        await connection.commit();
        res.json({ message: 'Order deleted and stock restored' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateOrderStatus = async (req, res) => {
    let connection;
    try {
        const { Status } = req.body;
        const { id } = req.params;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [existingOrders] = await connection.query('SELECT * FROM salesorder WHERE ID = ?', [id]);
        if (existingOrders.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Order not found' });
        }
        const existingOrder = existingOrders[0];
        if (isRestrictedSalesRole(req.user) && req.user?.id && existingOrder.userId != req.user.id) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to modify your own sales orders' });
        }

        // If transitioning TO Cancelled, restore stock
        if (Status === 'Cancelled') {
            if (existingOrder.Status !== 'Cancelled') {
                const [items] = await connection.query('SELECT ItemId, Quantity FROM salesorderitem WHERE SalesOrderId = ?', [id]);
                for (const item of items) {
                    const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
                    if (qRows.length > 0) {
                        const newAvail = parseFloat(qRows[0].available || 0) + parseFloat(item.Quantity);
                        const newComm = parseFloat(qRows[0].committed || 0) - parseFloat(item.Quantity);
                        await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, Math.max(0, newComm), qRows[0].id]);
                    }
                }
            }
        }

        await connection.query('UPDATE salesorder SET Status = ? WHERE ID = ?', [Status, id]);
        await connection.commit();
        res.json({ message: 'Order status updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateOrder = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { CustomerId, userId, Date: orderDate, SubPric, VAT, TotalPrice, items } = req.body;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [orders] = await connection.query('SELECT * FROM salesorder WHERE ID = ?', [id]);
        if (orders.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Order not found' });
        }
        const existingOrder = orders[0];
        if (isRestrictedSalesRole(req.user) && req.user?.id && existingOrder.userId != req.user.id) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to modify your own sales orders' });
        }

        const effectiveUserId = (isRestrictedSalesRole(req.user) && req.user?.id) ? req.user.id : (existingOrder.userId || userId || req.user?.id || null);

        // If order was not cancelled, restore previously committed stock
        if (existingOrder.Status !== 'Cancelled') {
            const [oldItems] = await connection.query('SELECT ItemId, Quantity FROM salesorderitem WHERE SalesOrderId = ?', [id]);
            for (const oldItem of oldItems) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [oldItem.ItemId]);
                if (qRows.length > 0) {
                    const newAvail = parseFloat(qRows[0].available || 0) + parseFloat(oldItem.Quantity);
                    const newComm = parseFloat(qRows[0].committed || 0) - parseFloat(oldItem.Quantity);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, Math.max(0, newComm), qRows[0].id]);
                }
            }
        }

        // Delete existing items
        await connection.query('DELETE FROM salesorderitem WHERE SalesOrderId = ?', [id]);

        // Insert new items and commit stock if not Cancelled
        const orderNum = id.replace(/[^0-9]/g, '') || Math.floor(Math.random() * 1000);
        if (items && Array.isArray(items)) {
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const itemId = `ORI-${orderNum}-${Date.now().toString().slice(-4)}-${i + 1}`;
                await connection.query(
                    'INSERT INTO salesorderitem (Id, SalesOrderId, ItemId, Quantity, Price, Discount, VAT, TotalPrice) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [itemId, id, item.ItemId, item.Quantity, item.Price, item.Discount || 0, item.VAT, item.TotalPrice]
                );

                if (existingOrder.Status !== 'Cancelled') {
                    const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
                    if (qRows.length > 0) {
                        const newAvail = parseFloat(qRows[0].available || 0) - parseFloat(item.Quantity);
                        const newComm = parseFloat(qRows[0].committed || 0) + parseFloat(item.Quantity);
                        if (newAvail < 0) throw new Error(`Insufficient stock for ${item.ItemId}`);
                        await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
                    }
                }
            }
        }

        // Update salesorder header
        await connection.query(
            'UPDATE salesorder SET CustomerId = ?, userId = ?, Date = ?, SubPric = ?, VAT = ?, TotalPrice = ? WHERE ID = ?',
            [CustomerId || null, effectiveUserId, orderDate || existingOrder.Date, SubPric || 0, VAT || 0, TotalPrice || 0, id]
        );

        await connection.commit();
        res.json({ message: 'Order updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
