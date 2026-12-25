const db = require('../config/db');

const combineDateWithCurrentTime = (dateStr) => {
    if (!dateStr) return new Date();
    if (String(dateStr).includes('T') || String(dateStr).includes(':')) {
        return new Date(dateStr);
    }
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    return new Date(`${dateStr}T${timeStr}`);
};

// GET all deliveries
exports.getDeliveries = async (req, res) => {
    try {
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
                u.username as userName
            FROM delivery d
            LEFT JOIN standalonedelivery sd ON d.ID = sd.DeliveryId
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            LEFT JOIN sales s ON sld.SalesId = s.ID
            LEFT JOIN customers c_sale ON s.CustomerId = c_sale.id
            LEFT JOIN customers c_stand ON sd.CustomerId = c_stand.id
            LEFT JOIN users u ON d.userId = u.id
            ORDER BY d.Date DESC
        `);
        // Cleanup customer names: use standalone if it exists
        const formattedRows = rows.map(r => ({
            ...r,
            customerName: r.standaloneCustomerName || r.saleCustomerName || 'Walk-in',
            customerPhone: r.standaloneCustomerPhone || r.saleCustomerPhone || '',
            customerPhone2: r.standaloneCustomerPhone2 || r.saleCustomerPhone2 || '',
            CustomerId: r.StandaloneCustomerId || r.SaleCustomerId // For frontend compatibility
        }));
        res.json(formattedRows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// GET sales that are deliverable (Pending or Partially Delivered)
// These are sales that either have no delivery yet, or whose latest status is NOT 'Full Delivery'
exports.getDeliverableSales = async (req, res) => {
    try {
        // Get all sales
        const [allSales] = await db.query(`
            SELECT s.ID, s.Date, s.CustomerId, c.name as customerName, c.phone1 as customerPhone, c.phone2 as customerPhone2
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            ORDER BY s.Date DESC
        `);

        // For each sale, check delivery status by comparing sold vs delivered quantities
        const deliverableSales = [];
        for (const sale of allSales) {
            const [saleItems] = await db.query(
                'SELECT ItemId, Quantity FROM salesitem WHERE SalesID = ?', [sale.ID]
            );
            if (saleItems.length === 0) continue;

            const [deliveredRows] = await db.query(`
                SELECT di.ItemId, SUM(di.Quantity) as TotalDelivered
                FROM deliveryitem di
                JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
                WHERE sld.SalesId = ?
                GROUP BY di.ItemId
            `, [sale.ID]);

            const deliveredMap = {};
            deliveredRows.forEach(r => { deliveredMap[r.ItemId] = parseFloat(r.TotalDelivered || 0); });

            const isFullyDelivered = saleItems.every(si => {
                return (deliveredMap[si.ItemId] || 0) >= parseFloat(si.Quantity);
            });

            const hasAnyDelivery = deliveredRows.length > 0;
            const status = isFullyDelivered ? 'Full Delivery' : (hasAnyDelivery ? 'Partially Delivered' : 'Pending');

            if (status !== 'Full Delivery') {
                deliverableSales.push({ ...sale, deliveryStatus: status });
            }
        }

        res.json(deliverableSales);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// GET delivery by ID (with items)
exports.getDeliveryById = async (req, res) => {
    try {
        const [delivery] = await db.query(`
            SELECT d.*, 
                sd.CustomerId as StandaloneCustomerId,
                sd.ReturnStatus,
                sld.SalesId,
                c_sale.name as saleCustomerName, 
                c_stand.name as standaloneCustomerName,
                u.username as userName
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
        d.CustomerId = d.StandaloneCustomerId;

        const [items] = await db.query(`
            SELECT di.*, i.description as itemDescription, i.isService
            FROM deliveryitem di
            LEFT JOIN items i ON di.ItemId = i.id
            WHERE di.DeliveryId = ?
        `, [req.params.id]);

        res.json({ ...delivery[0], items });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// GET sale info with its sold items + already-delivered quantities
exports.getSaleDeliveryStatus = async (req, res) => {
    try {
        const saleId = req.params.saleId;

        // Fetch sold items
        const [saleItems] = await db.query(`
            SELECT si.ItemId, si.Quantity as SoldQty, i.description as itemDescription, i.isService
            FROM salesitem si
            LEFT JOIN items i ON si.ItemId = i.id
            WHERE si.SalesID = ?
        `, [saleId]);

        if (saleItems.length === 0) return res.status(404).json({ error: 'Sale not found or has no items.' });

        // Fetch previously delivered quantities per item
        const [deliveredRows] = await db.query(`
            SELECT di.ItemId, SUM(di.Quantity) as DeliveredQty
            FROM deliveryitem di
            JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
            WHERE sld.SalesId = ?
            GROUP BY di.ItemId
        `, [saleId]);

        const deliveredMap = {};
        deliveredRows.forEach(r => { deliveredMap[r.ItemId] = parseFloat(r.DeliveredQty || 0); });

        const itemStatus = saleItems.map(item => ({
            ItemId: item.ItemId,
            itemDescription: item.itemDescription,
            isService: item.isService,
            SoldQty: parseFloat(item.SoldQty),
            DeliveredQty: deliveredMap[item.ItemId] || 0,
            RemainingQty: parseFloat(item.SoldQty) - (deliveredMap[item.ItemId] || 0)
        }));

        // Fetch previous deliveries for display
        const [previousDeliveries] = await db.query(`
            SELECT d.ID, d.Date, d.Status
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

// POST create delivery
exports.createDelivery = async (req, res) => {
    let connection;
    try {
        const { SalesId, CustomerId, Type, Date: deliveryDate, items, userId } = req.body;
        const isStandalone = Type === 'Standalone';

        if (!isStandalone && !SalesId) return res.status(400).json({ error: 'SalesId is required for sale-linked deliveries.' });
        if (isStandalone && !CustomerId) return res.status(400).json({ error: 'CustomerId is required for standalone deliveries.' });
        if (!items || items.length === 0) return res.status(400).json({ error: 'At least one item is required.' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        let soldMap = {};
        let deliveredMap = {};
        let saleItems = [];

        if (!isStandalone) {
            // 1. Get sold quantities for this sale
            [saleItems] = await connection.query(
                'SELECT ItemId, Quantity as SoldQty FROM salesitem WHERE SalesID = ?', [SalesId]
            );
            if (saleItems.length === 0) throw new Error('Sale not found or has no items.');

            // 2. Get already-delivered quantities
            const [deliveredRows] = await connection.query(`
                SELECT di.ItemId, SUM(di.Quantity) as DeliveredQty
                FROM deliveryitem di
                JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
                WHERE sld.SalesId = ?
                GROUP BY di.ItemId
            `, [SalesId]);

            deliveredRows.forEach(r => { deliveredMap[r.ItemId] = parseFloat(r.DeliveredQty || 0); });
            saleItems.forEach(s => { soldMap[s.ItemId] = parseFloat(s.SoldQty); });

            // 3. Validate delivery quantities against sale
            for (const item of items) {
                const soldQty = soldMap[item.ItemId] || 0;
                const alreadyDelivered = deliveredMap[item.ItemId] || 0;
                const remaining = soldQty - alreadyDelivered;
                if (parseFloat(item.Quantity) > remaining) {
                    const [itemInfo] = await connection.query('SELECT description FROM items WHERE id = ?', [item.ItemId]);
                    const name = itemInfo[0]?.description || item.ItemId;
                    throw new Error(`Cannot deliver ${item.Quantity} of "${name}". Only ${remaining} remaining.`);
                }
            }
        }

        // 4. Generate Delivery ID
        const [maxRow] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) as maxId FROM delivery');
        const nextIdNum = (maxRow[0].maxId || 0) + 1;
        const deliveryId = `DEL-${nextIdNum}`;

        // 5. Insert Delivery record (Base table)
        await connection.query(
            'INSERT INTO delivery (ID, Type, Date, Status, userId) VALUES (?, ?, ?, ?, ?)',
            [deliveryId, Type || 'Sale-linked', combineDateWithCurrentTime(deliveryDate), isStandalone ? 'Full Delivery' : 'Pending', userId || null]
        );

        // [NEW] Insert into Extension tables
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

        // 6. Insert DeliveryItems and Update Inventory
        for (let i = 0; i < items.length; i++) {
            const { ItemId, Quantity, warehouseId } = items[i];
            if (!ItemId || parseFloat(Quantity) <= 0) continue;

            const itemId = `DTI-${nextIdNum}-${i + 1}`;
            await connection.query(
                'INSERT INTO deliveryitem (Id, DeliveryId, ItemId, Quantity, warehouseId) VALUES (?, ?, ?, ?, ?)',
                [itemId, deliveryId, ItemId, Quantity, warehouseId || null]
            );

            // Reserve stock for Standalone deliveries (move from Available to Committed)
            if (isStandalone) {
                const [qRows] = await connection.query(
                    'SELECT id, available, committed FROM quantities WHERE itemsId = ?', [ItemId]
                );
                if (qRows.length > 0) {
                    const currentAvailable = parseFloat(qRows[0].available || 0);
                    const currentCommitted = parseFloat(qRows[0].committed || 0);

                    if (currentAvailable < parseFloat(Quantity)) {
                        const [itemInfo] = await connection.query('SELECT description FROM items WHERE id = ?', [ItemId]);
                        throw new Error(`Insufficient stock for "${itemInfo[0]?.description || ItemId}". Available: ${currentAvailable}`);
                    }
                    await connection.query(
                        'UPDATE quantities SET available = ?, committed = ? WHERE id = ?',
                        [currentAvailable - parseFloat(Quantity), currentCommitted + parseFloat(Quantity), qRows[0].id]
                    );
                } else {
                    throw new Error(`Inventory record not found for item: ${ItemId}`);
                }
            }
        }

        // 7. Update Sales Status if linked
        if (!isStandalone) {
            const [allDelivered] = await connection.query(`
                SELECT di.ItemId, SUM(di.Quantity) as TotalDelivered
                FROM deliveryitem di
                JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
                WHERE sld.SalesId = ?
                GROUP BY di.ItemId
            `, [SalesId]);

            const totalDeliveredMap = {};
            allDelivered.forEach(r => { totalDeliveredMap[r.ItemId] = parseFloat(r.TotalDelivered); });

            const isFullDelivery = saleItems.every(s => {
                const delivered = totalDeliveredMap[s.ItemId] || 0;
                return delivered >= parseFloat(s.SoldQty);
            });

            const finalStatus = isFullDelivery ? 'Full Delivery' : 'Partially Delivered';
            await connection.query('UPDATE delivery d JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId SET d.Status = ? WHERE sld.SalesId = ?', [finalStatus, SalesId]);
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

// DELETE delivery
exports.deleteDelivery = async (req, res) => {
    let connection;
    try {
        const deliveryId = req.params.id;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [delRow] = await connection.query(`
            SELECT d.Type, d.Status, sld.SalesId 
            FROM delivery d
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            WHERE d.ID = ?
        `, [deliveryId]);
        if (delRow.length === 0) throw new Error('Delivery not found');
        
        if (delRow[0].Status === 'Processed') {
            throw new Error('Cannot delete a processed delivery. It has already left the warehouse.');
        }

        const isStandalone = delRow[0].Type === 'Standalone';
        const salesId = delRow[0]?.SalesId;

        // Restore committed back to available only for Standalone
        if (isStandalone) {
            const [items] = await connection.query('SELECT ItemId, Quantity FROM deliveryitem WHERE DeliveryId = ?', [deliveryId]);
            for (const item of items) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
                if (qRows.length > 0) {
                    const newAvailable = parseFloat(qRows[0].available || 0) + parseFloat(item.Quantity || 0);
                    const newCommitted = parseFloat(qRows[0].committed || 0) - parseFloat(item.Quantity || 0);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvailable, newCommitted, qRows[0].id]);
                }
            }
        }

        await connection.query('DELETE FROM delivery WHERE ID = ?', [deliveryId]);

        // Recalculate status for remaining deliveries
        if (salesId) {
            const [remaining] = await connection.query('SELECT DeliveryId as ID FROM salelinkeddelivery WHERE SalesId = ?', [salesId]);
            if (remaining.length > 0) {
                const [saleItems] = await connection.query('SELECT ItemId, Quantity as SoldQty FROM salesitem WHERE SalesID = ?', [salesId]);
                const [delivered] = await connection.query(`
                    SELECT di.ItemId, SUM(di.Quantity) as TotalDelivered
                    FROM deliveryitem di JOIN salelinkeddelivery sld ON di.DeliveryId = sld.DeliveryId
                    WHERE sld.SalesId = ? GROUP BY di.ItemId
                `, [salesId]);
                const deliveredMap2 = {};
                delivered.forEach(r => { deliveredMap2[r.ItemId] = parseFloat(r.TotalDelivered); });
                const isFull = saleItems.every(s => (deliveredMap2[s.ItemId] || 0) >= parseFloat(s.SoldQty));
                const newStatus = isFull ? 'Full Delivery' : 'Partially Delivered';
                await connection.query('UPDATE delivery d JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId SET d.Status = ? WHERE sld.SalesId = ?', [newStatus, salesId]);
            }
        }

        await connection.commit();
        res.json({ message: 'Delivery deleted and committed quantities restored.' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// POST return delivery (Standalone only)
exports.returnDelivery = async (req, res) => {
    let connection;
    try {
        const deliveryId = req.params.id;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [delivery] = await connection.query('SELECT Status, Type, ReturnStatus FROM delivery WHERE ID = ?', [deliveryId]);
        if (delivery.length === 0) throw new Error('Delivery not found');
        if (delivery[0].Status === 'Sold' || delivery[0].ReturnStatus === 'Full') {
            throw new Error('This delivery is already Sold or Returned.');
        }

        const [items] = await connection.query('SELECT ItemId, Quantity FROM deliveryitem WHERE DeliveryId = ?', [deliveryId]);
        
        for (const item of items) {
            const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
            if (qRows.length > 0) {
                const newAvailable = parseFloat(qRows[0].available || 0) + parseFloat(item.Quantity);
                const newCommitted = parseFloat(qRows[0].committed || 0) - parseFloat(item.Quantity);
                
                await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvailable, newCommitted, qRows[0].id]);
            }
        }

        await connection.query('UPDATE standalonedelivery SET ReturnStatus = "Full" WHERE DeliveryId = ?', [deliveryId]);
        await connection.query('UPDATE delivery SET Status = "Returned" WHERE ID = ?', [deliveryId]);

        await connection.commit();
        res.json({ message: 'Delivery items returned to inventory successfully.' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// PUT mark delivery as sold
exports.markAsSold = async (req, res) => {
    try {
        const { SalesId } = req.body;
        const deliveryId = req.params.id;
        if (!SalesId) return res.status(400).json({ error: 'SalesId is required' });

        // Transition from Standalone to Sale-linked if necessary, or just update the link
        const [existing] = await db.query('SELECT Type FROM delivery WHERE ID = ?', [deliveryId]);
        if (existing.length === 0) return res.status(404).json({ error: 'Delivery not found' });

        // If it was Standalone, we might want to keep the CustomerId info but also link to Sale
        // However, the rule is "remove null". 
        // Let's ensure it's in SaleLinkedDelivery now.
        await db.query('INSERT INTO salelinkeddelivery (DeliveryId, SalesId) VALUES (?, ?) ON DUPLICATE KEY UPDATE SalesId = ?', [deliveryId, SalesId, SalesId]);
        await db.query('UPDATE delivery SET Status = "Sold" WHERE ID = ?', [deliveryId]);
        
        res.json({ message: 'Delivery marked as sold and linked to sale.' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getWarehouseStock = async (req, res) => {
    try {
        const invCtrl = require('./inventoryController');
        if (invCtrl.syncBeginningBalancesStock) {
            await invCtrl.syncBeginningBalancesStock(db);
        }

        // Fetch per-warehouse breakdown from warehouse_stock (populated after bincard processing)
        const [wsRows] = await db.query(`
            SELECT ws.itemId, i.description AS itemDescription, w.name AS warehouseName, ws.onHand
            FROM warehouse_stock ws
            JOIN items i ON ws.itemId = i.id
            JOIN warehouses w ON ws.warehouseId = w.id
            ORDER BY i.description ASC, w.name ASC
        `);

        // Fetch global quantities for all items (always available)
        const [qRows] = await db.query(`
            SELECT q.itemsId AS itemId, i.description AS itemDescription, 
                   q.onHand, q.available, q.committed
            FROM quantities q
            JOIN items i ON q.itemsId = i.id
            ORDER BY i.description ASC
        `);

        res.json({ warehouseStock: wsRows, globalStock: qRows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
