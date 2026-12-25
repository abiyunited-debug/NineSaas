const db = require('../config/db');

// Helper to determine if user has full access across all users' proformas
const isAdminOrManager = (user) => {
    if (!user) return false;
    if (user.roleId === 1 || user.roleId === 2) return true;
    const roleStr = String(user.role || '').toLowerCase();
    return /admin|man[a]?ger/i.test(roleStr);
};

exports.getProformas = async (req, res) => {
    try {
        let sql = `
            SELECT p.*, c.name as customerName, c.tin as customerTin, c.phone1 as customerPhone, c.phone2 as customerPhone2, u.username as userName, TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) as userFullName
            FROM proforma p
            LEFT JOIN customers c ON p.CustomerId = c.id
            LEFT JOIN users u ON p.userId = u.id
        `;
        const params = [];
        if (!isAdminOrManager(req.user) && req.user?.id) {
            sql += ` WHERE p.userId = ? `;
            params.push(req.user.id);
        }
        sql += ` ORDER BY p.Date DESC `;

        const [rows] = await db.query(sql, params);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getProformaById = async (req, res) => {
    try {
        let sql = `
            SELECT p.*, c.name as customerName, c.tin as customerTin, c.phone1 as customerPhone, c.phone2 as customerPhone2, u.username as userName, TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) as userFullName
            FROM proforma p
            LEFT JOIN customers c ON p.CustomerId = c.id
            LEFT JOIN users u ON p.userId = u.id
            WHERE p.ID = ?
        `;
        const params = [req.params.id];
        if (!isAdminOrManager(req.user) && req.user?.id) {
            sql += ` AND p.userId = ? `;
            params.push(req.user.id);
        }

        const [proforma] = await db.query(sql, params);

        if (proforma.length === 0) return res.status(404).json({ error: 'Proforma not found' });

        const [items] = await db.query(`
            SELECT pi.*, i.description as itemDescription, i.image as itemImage, i.isService, c.name as categoryName, t.amount as taxAmount
            FROM proformaitem pi
            LEFT JOIN items i ON pi.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN taxes t ON i.taxId = t.id
            WHERE pi.ProformaId = ?
        `, [req.params.id]);

        res.json({ ...proforma[0], items });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createProforma = async (req, res) => {
    let connection;
    try {
        const { CustomerId, userId, Date: pDate, ExpirationDate, Type, SubPric, VAT, TotalPrice, items } = req.body;
        const effectiveUserId = (!isAdminOrManager(req.user) && req.user?.id) ? req.user.id : (userId || req.user?.id || null);

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [maxRow] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) as maxId FROM proforma');
        const nextId = `PRF-${(maxRow[0].maxId || 0) + 1}`;

        await connection.query(
            'INSERT INTO proforma (ID, CustomerId, userId, Date, ExpirationDate, Type, SubPric, VAT, TotalPrice, Status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [nextId, CustomerId || null, effectiveUserId, pDate || new Date(), ExpirationDate || null, Type || 'Proforma', SubPric || 0, VAT || 0, TotalPrice || 0, 'Pending']
        );

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const itemId = `PRI-${(maxRow[0].maxId || 0) + 1}-${i + 1}`;
            await connection.query(
                'INSERT INTO proformaitem (Id, ProformaId, ItemId, Quantity, Price, Discount, VAT, TotalPrice) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [itemId, nextId, item.ItemId, item.Quantity, item.Price, item.Discount || 0, item.VAT, item.TotalPrice]
            );

            // Reserve stock if it's a Reservation
            if (Type === 'Reservation') {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
                if (qRows.length > 0) {
                    const newAvail = parseFloat(qRows[0].available || 0) - parseFloat(item.Quantity);
                    const newComm = parseFloat(qRows[0].committed || 0) + parseFloat(item.Quantity);
                    if (newAvail < 0) throw new Error(`Insufficient stock for ${item.ItemId}`);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
                }
            }
        }

        await connection.commit();
        res.status(201).json({ message: 'Proforma created successfully', id: nextId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteProforma = async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [prof] = await connection.query('SELECT * FROM proforma WHERE ID = ?', [req.params.id]);
        if (prof.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Proforma not found' });
        }
        if (!isAdminOrManager(req.user) && req.user?.id && prof[0].userId != req.user.id) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to delete your own proformas' });
        }

        if (prof[0].Type === 'Reservation') {
            const [items] = await connection.query('SELECT ItemId, Quantity FROM proformaitem WHERE ProformaId = ?', [req.params.id]);
            for (const item of items) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
                if (qRows.length > 0) {
                    const newAvail = parseFloat(qRows[0].available || 0) + parseFloat(item.Quantity);
                    const newComm = parseFloat(qRows[0].committed || 0) - parseFloat(item.Quantity);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, Math.max(0, newComm), qRows[0].id]);
                }
            }
        }

        await connection.query('DELETE FROM proforma WHERE ID = ?', [req.params.id]);
        await connection.commit();
        res.json({ message: 'Proforma deleted and stock restored' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateProformaStatus = async (req, res) => {
    let connection;
    try {
        const { Status } = req.body;
        const { id } = req.params;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [prof] = await connection.query('SELECT Status, Type, userId FROM proforma WHERE ID = ?', [id]);
        if (prof.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Proforma not found' });
        }
        if (!isAdminOrManager(req.user) && req.user?.id && prof[0].userId != req.user.id) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to update your own proformas' });
        }

        // If transitioning TO Cancelled and it's a Reservation, restore stock
        if (Status === 'Cancelled') {
            if (prof[0].Status !== 'Cancelled' && prof[0].Type === 'Reservation') {
                const [items] = await connection.query('SELECT ItemId, Quantity FROM proformaitem WHERE ProformaId = ?', [id]);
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

        await connection.query('UPDATE proforma SET Status = ? WHERE ID = ?', [Status, id]);
        await connection.commit();
        res.json({ message: 'Proforma status updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateProforma = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { CustomerId, userId, Date: pDate, ExpirationDate, Type, SubPric, VAT, TotalPrice, items } = req.body;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [profRows] = await connection.query('SELECT * FROM proforma WHERE ID = ?', [id]);
        if (profRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Proforma not found' });
        }
        const existingProf = profRows[0];
        if (!isAdminOrManager(req.user) && req.user?.id && existingProf.userId != req.user.id) {
            await connection.rollback();
            return res.status(403).json({ error: 'You are only allowed to modify your own proformas' });
        }

        const effectiveUserId = (!isAdminOrManager(req.user) && req.user?.id) ? req.user.id : (userId || existingProf.userId);

        // 1. If it was previously a Reservation and not Cancelled, restore committed stock
        if (existingProf.Type === 'Reservation' && existingProf.Status !== 'Cancelled') {
            const [oldItems] = await connection.query('SELECT ItemId, Quantity FROM proformaitem WHERE ProformaId = ?', [id]);
            for (const oldItem of oldItems) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [oldItem.ItemId]);
                if (qRows.length > 0) {
                    const newAvail = parseFloat(qRows[0].available || 0) + parseFloat(oldItem.Quantity);
                    const newComm = parseFloat(qRows[0].committed || 0) - parseFloat(oldItem.Quantity);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, Math.max(0, newComm), qRows[0].id]);
                }
            }
        }

        // 2. Delete old proforma items
        await connection.query('DELETE FROM proformaitem WHERE ProformaId = ?', [id]);

        // 3. Insert new items and commit stock if new Type is Reservation (and not Cancelled)
        const currentType = Type || existingProf.Type;
        const profNum = id.replace(/[^0-9]/g, '') || Math.floor(Math.random() * 1000);
        if (items && Array.isArray(items)) {
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const itemId = `PRI-${profNum}-${Date.now().toString().slice(-4)}-${i + 1}`;
                await connection.query(
                    'INSERT INTO proformaitem (Id, ProformaId, ItemId, Quantity, Price, Discount, VAT, TotalPrice) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [itemId, id, item.ItemId, item.Quantity, item.Price, item.Discount || 0, item.VAT, item.TotalPrice]
                );

                if (currentType === 'Reservation' && existingProf.Status !== 'Cancelled') {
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

        // 4. Update proforma header
        await connection.query(
            'UPDATE proforma SET CustomerId = ?, userId = ?, Date = ?, ExpirationDate = ?, Type = ?, SubPric = ?, VAT = ?, TotalPrice = ? WHERE ID = ?',
            [CustomerId || null, effectiveUserId, pDate || existingProf.Date, ExpirationDate || null, currentType, SubPric || 0, VAT || 0, TotalPrice || 0, id]
        );

        await connection.commit();
        res.json({ message: 'Proforma updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
