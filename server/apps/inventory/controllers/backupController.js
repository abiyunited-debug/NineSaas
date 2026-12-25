const db = require('../config/db');

const jsonToCsv = (items) => {
    if (!items || items.length === 0) return '';
    const header = Object.keys(items[0]);
    const csvContent = [
        header.join(','), 
        ...items.map(row => header.map(fieldName => {
            const val = row[fieldName];
            if (val === null || val === undefined) return '';
            const str = String(val).replace(/"/g, '""');
            return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
        }).join(','))
    ].join('\n');
    return csvContent;
};

const MODULE_TABLES = {
    inventory: [
        'categories', 'models', 'units', 'taxes', 'items', 'quantities', 
        'warehouses', 'warehouse_stock', 'beginning_balances', 
        'adjustments', 'warehouse_transfers', 'transactions', 'bincards'
    ],
    sales: [
        'sales', 'salesitem', 'salesorder', 'salesorderitem', 
        'proforma', 'proformaitem', 'paymentmethod',
        'sale_deposits', 'credit_sales', 'credit_payments',
        'customer_wallet', 'customer_wallet_balance'
    ],
    purchases: [
        'purchase', 'purchaseitem', 'purchase_deposits', 'credit_purchases',
        'vendor_wallet', 'vendor_wallet_balance'
    ],
    deliveries: [
        'delivery', 'deliveryitem', 'standalonedelivery', 'salelinkeddelivery'
    ],
    partners: [
        'customers', 'vendors', 'vendor_types'
    ],
    users: [
        'users', 'roles'
    ]
};

exports.exportDatabase = async (req, res) => {
    try {
        const { type, format } = req.query;
        const isCsv = format === 'csv';

        if (type === 'ending_balance') {
            const [quantities] = await db.query(`
                SELECT i.id as itemsId, i.description as itemName, 
                       IFNULL(q.onHand, 0) as onHand, 
                       IFNULL(q.available, 0) as available, 
                       IFNULL(q.committed, 0) as committed
                FROM items i
                LEFT JOIN quantities q ON i.id = q.itemsId
                WHERE i.isService = 0
            `);

            const [warehouseStock] = await db.query(`
                SELECT i.id as itemId, i.description as itemName, 
                       ws.warehouseId, IFNULL(w.name, 'Unknown') as warehouseName, 
                       IFNULL(ws.onHand, 0) as onHand
                FROM items i
                JOIN warehouse_stock ws ON i.id = ws.itemId
                LEFT JOIN warehouses w ON ws.warehouseId = w.id
                WHERE i.isService = 0
            `);

            if (isCsv) {
                return res.json({
                    backupDate: new Date().toISOString(),
                    format: "csv",
                    type: "ending_balance",
                    data: { 
                        inventory_quantities: jsonToCsv(quantities),
                        warehouse_balances: jsonToCsv(warehouseStock)
                    }
                });
            }

            return res.json({
                backupDate: new Date().toISOString(),
                version: "2.0",
                type: "ending_balance",
                data: { 
                    inventory_quantities: quantities,
                    warehouse_balances: warehouseStock
                }
            });
        }
        const { module: moduleName } = req.query;
        let tablesToExport = [];
        
        const [dbNameResult] = await db.query('SELECT DATABASE() as dbName');
        const dbName = dbNameResult[0].dbName;

        if (moduleName && moduleName !== 'full_database' && MODULE_TABLES[moduleName]) {
            tablesToExport = MODULE_TABLES[moduleName];
        } else {
            const [tables] = await db.query('SELECT table_name FROM information_schema.tables WHERE table_schema = ?', [dbName]);
            tablesToExport = tables.map(row => row.table_name || row.TABLE_NAME);
        }
        
        const backupData = {};

        for (const tableName of tablesToExport) {
            try {
                const [tableData] = await db.query(`SELECT * FROM \`${tableName}\``);
                backupData[tableName] = isCsv ? jsonToCsv(tableData) : tableData;
            } catch (err) {
                console.warn(`Skipping table ${tableName}: ${err.message}`);
            }
        }

        res.json({
            backupDate: new Date().toISOString(),
            version: "2.0",
            format: isCsv ? 'csv' : 'json',
            module: moduleName || 'full_database',
            data: backupData
        });
    } catch (e) {
        console.error("Backup Error:", e);
        res.status(500).json({ error: e.message });
    }
};

exports.importDatabase = async (req, res) => {
    let connection;
    try {
        const { data } = req.body;
        const { mode } = req.query; 
        
        if (!data || typeof data !== 'object') {
            return res.status(400).json({ error: 'Invalid backup file format. Expected a "data" object.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        await connection.query('SET FOREIGN_KEY_CHECKS = 0');

        if (mode === 'new_period') {
            const totalInventory = data.inventory_quantities || [];
            const warehouseBalances = data.warehouse_balances || [];
            
            if (!Array.isArray(totalInventory)) throw new Error("Invalid format for inventory quantities.");

            const tablesToWipe = [
                'salesitem', 'sales', 'salesorderitem', 'salesorder', 
                'proformaitem', 'proforma', 'purchaseitem', 'purchase', 
                'deliveryitem', 'delivery', 'salelinkeddelivery', 'standalonedelivery', 
                'adjustments', 'bincards', 'warehouse_transfers', 'transactions', 'beginning_balances',
                'sale_deposits', 'credit_sales', 'credit_payments', 'customer_wallet', 'customer_wallet_balance',
                'purchase_deposits', 'credit_purchases', 'vendor_wallet', 'vendor_wallet_balance'
            ];
            for (const t of tablesToWipe) {
                try { await connection.query(`DELETE FROM \`${t}\``); } catch (e) { console.warn(`Wipe failed for ${t}: ${e.message}`); }
            }

            await connection.query('UPDATE quantities SET onHand = 0, available = 0, committed = 0');
            await connection.query('UPDATE warehouse_stock SET onHand = 0');

            const [warehouses] = await connection.query('SELECT id FROM warehouses LIMIT 1');
            const defaultWhseId = warehouses.length > 0 ? warehouses[0].id : null;

            let counter = 0;
            for (const inv of totalInventory) {
                const { itemsId } = inv;
                const totalQuantity = parseFloat(inv.onHand || 0); 
                if (!itemsId || totalQuantity <= 0) continue;

                const whsesForThisItem = warehouseBalances.filter(wb => wb.itemId === itemsId);
                const sumInWhses = whsesForThisItem.reduce((acc, curr) => acc + parseFloat(curr.onHand || curr.quantity || 0), 0);
                const discrepancy = totalQuantity - sumInWhses;

                for (const wb of whsesForThisItem) {
                    counter++;
                    const begId = `BEG-NEW-${counter}`;
                    const txId = `TRA-NEW-${counter}`;
                    const q = parseFloat(wb.onHand || wb.quantity || 0);

                    await connection.query('INSERT INTO beginning_balances (id, itemId, quantity, warehouseId) VALUES (?, ?, ?, ?)', [begId, itemsId, q, wb.warehouseId]);
                    await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [txId, begId, q]);
                    await connection.query('UPDATE warehouse_stock SET onHand = onHand + ? WHERE itemId = ? AND warehouseId = ?', [q, itemsId, wb.warehouseId]);
                }

                if (discrepancy > 0 && defaultWhseId) {
                    counter++;
                    const begId = `BEG-NEW-${counter}`;
                    const txId = `TRA-NEW-${counter}`;
                    
                    await connection.query('INSERT INTO beginning_balances (id, itemId, quantity, warehouseId) VALUES (?, ?, ?, ?)', [begId, itemsId, discrepancy, defaultWhseId]);
                    await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [txId, begId, discrepancy]);
                    await connection.query('UPDATE warehouse_stock SET onHand = onHand + ? WHERE itemId = ? AND warehouseId = ?', [discrepancy, itemsId, defaultWhseId]);
                }

                await connection.query(`
                    UPDATE quantities 
                    SET onHand = ?, available = ?, committed = ? 
                    WHERE itemsId = ?
                `, [inv.onHand || 0, inv.available || 0, inv.committed || 0, itemsId]);
            }

            await connection.query('SET FOREIGN_KEY_CHECKS = 1');
            await connection.commit();
            return res.json({ message: 'Period closed! Inventory and Warehouse balances synchronized.' });
        }

        // --- NORMAL RESTORE MODE ---
        // Build strict schema allowlist for current tenant DB to prevent SQL injection / cross-DB access
        const [schemaTables] = await connection.query(
            'SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()'
        );
        const allowedTables = new Set(schemaTables.map(r => r.table_name || r.TABLE_NAME));
        const SAFE_IDENT = /^[a-zA-Z0-9_]+$/;

        const tableNames = Object.keys(data);
        for (const tableName of tableNames) {
            if (!SAFE_IDENT.test(tableName) || !allowedTables.has(tableName)) {
                throw new Error(`Invalid or disallowed table name in backup: ${tableName}`);
            }

            const rows = data[tableName];
            await connection.query(`DELETE FROM \`${tableName}\``);
            
            if (Array.isArray(rows) && rows.length > 0) {
                const [schemaCols] = await connection.query(
                    'SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?',
                    [tableName]
                );
                const allowedCols = new Set(schemaCols.map(c => c.column_name || c.COLUMN_NAME));
                const columns = Object.keys(rows[0]).filter(c => SAFE_IDENT.test(c) && allowedCols.has(c));
                if (columns.length === 0) {
                    throw new Error(`No valid columns found for table: ${tableName}`);
                }

                const colNamesStr = columns.map(c => `\`${c}\``).join(', ');
                const placeholders = rows.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ');
                const values = rows.reduce((acc, row) => {
                    columns.forEach(col => acc.push(row[col]));
                    return acc;
                }, []);
                await connection.query(`INSERT INTO \`${tableName}\` (${colNamesStr}) VALUES ${placeholders}`, values);
            }
        }

        await connection.query('SET FOREIGN_KEY_CHECKS = 1');
        await connection.commit();
        res.json({ message: 'Restoration complete!' });
    } catch (e) {
        console.error("Restore Error:", e);
        if (connection) {
            await connection.rollback();
            try { await connection.query('SET FOREIGN_KEY_CHECKS = 1'); } catch (err) {}
        }
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
