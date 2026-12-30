const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');
const { recalculateBankLedger } = require('../helpers/ledgerHelper');
const { invalidateUserAuthCache } = require('../../../utils/sessionAuth');

const SAFE_IDENT = /^[a-zA-Z0-9_]+$/;
const CHUNK_SIZE = 250;

const jsonToCsv = (items) => {
    if (!items || items.length === 0) return '';
    const header = Object.keys(items[0]);
    return [
        header.join(','),
        ...items.map(row => header.map(fieldName => {
            const val = row[fieldName];
            if (val === null || val === undefined) return '';
            const str = String(val).replace(/"/g, '""');
            return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
        }).join(','))
    ].join('\n');
};

const MODULE_TABLES = {
    inventory: [
        'categories', 'models', 'sizes', 'codes', 'units', 'itemtypes', 'taxes', 'items', 'quantities',
        'warehouses', 'warehouse_stock', 'beginning_balances',
        'adjustments', 'warehouse_transfers', 'transactions', 'bincards'
    ],
    sales: [
        'sales', 'salesitem', 'salesorder', 'salesorderitem',
        'proforma', 'proformaitem',
        'sale_deposits', 'credit_sales', 'credit_payments',
        'customer_wallet', 'customer_wallet_balance', 'wallet_applications', 'customer_ledger'
    ],
    purchases: [
        'purchase', 'purchaseitem', 'purchase_deposits', 'credit_purchases',
        'vendor_wallet', 'vendor_wallet_balance', 'vendor_wallet_applications',
        'purchase_wallet_payments', 'vendor_ledger'
    ],
    deliveries: [
        'delivery', 'deliveryitem', 'standalonedelivery', 'salelinkeddelivery'
    ],
    partners: [
        'customers', 'vendors', 'vendor_types'
    ],
    finance: [
        'paymentmethod', 'bank_transaction_categories', 'bank_ledger'
    ],
    production: [
        'production_orders', 'production_order_items', 'production_stock_orders', 'production_stock_order_items'
    ],
    tickets: [
        'tickets', 'ticket_resolutions'
    ],
    users: [
        'users', 'roles'
    ],
    settings: [
        'settings'
    ]
};

async function getTenantTableSet(conn) {
    const [tables] = await conn.query(
        'SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()'
    );
    return new Set(tables.map(r => r.table_name || r.TABLE_NAME));
}

async function logBackupHistory(conn, { operationType, moduleKey, format = 'JSON', recordCount = 0, sizeKb = 0, performedBy = 'Admin', notes = '' }) {
    try {
        const archiveCode = `BKP-${Date.now().toString(36).toUpperCase().slice(-6)}`;
        await conn.query(
            `INSERT INTO backup_history (archiveCode, operationType, moduleKey, format, recordCount, sizeKb, performedBy, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [archiveCode, operationType, moduleKey, String(format).toUpperCase(), recordCount, sizeKb, performedBy, notes ? String(notes).slice(0, 255) : null]
        );
        return archiveCode;
    } catch (_) {
        return null;
    }
}

function redactTableRows(tableName, rows) {
    if (!Array.isArray(rows)) return rows;
    if (tableName === 'users') {
        return rows.map(r => ({ ...r, password: '[REDACTED]' }));
    }
    if (tableName === 'settings') {
        return rows.map(r => ({
            ...r,
            telegramBotToken: r.telegramBotToken ? '[REDACTED]' : null,
            telegramWebhookSecret: r.telegramWebhookSecret ? '[REDACTED]' : null
        }));
    }
    return rows;
}

exports.getBackupHistory = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query('SELECT * FROM backup_history ORDER BY createdAt DESC, id DESC LIMIT 50');
        res.json(rows || []);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getBackupStats = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const existingSet = await getTenantTableSet(db);

        const safeCount = async (tableName) => {
            if (!existingSet.has(tableName)) return 0;
            try {
                const [[r]] = await db.query(`SELECT COUNT(*) AS c FROM \`${tableName}\``);
                return Number(r?.c || 0);
            } catch (_) { return 0; }
        };

        const modules = {};
        for (const [modKey, tableList] of Object.entries(MODULE_TABLES)) {
            const presentTables = tableList.filter(t => existingSet.has(t));
            let rowCount = 0;
            for (const t of presentTables) {
                rowCount += await safeCount(t);
            }
            modules[modKey] = { tables: presentTables, rowCount };
        }

        const [[skuRow]] = await db.query('SELECT COUNT(*) AS cnt FROM items WHERE isService = 0').catch(() => [[{ cnt: 0 }]]);
        const [[invValRow]] = await db.query(`
            SELECT COALESCE(SUM(COALESCE(q.onHand, 0) * COALESCE(i.cost, 0)), 0) AS totalCost
            FROM items i LEFT JOIN quantities q ON i.id = q.itemsId WHERE i.isService = 0
        `).catch(() => [[{ totalCost: 0 }]]);
        const [[treasuryRow]] = await db.query('SELECT COALESCE(SUM(CurrentBalance), 0) AS totalCash FROM paymentmethod').catch(() => [[{ totalCash: 0 }]]);

        const docsToArchive =
            (await safeCount('sales')) +
            (await safeCount('purchase')) +
            (await safeCount('salesorder')) +
            (await safeCount('proforma')) +
            (await safeCount('delivery'));

        res.json({
            modules,
            preClose: {
                physicalSkus: Number(skuRow?.cnt || 0),
                inventoryCostValue: Number(invValRow?.totalCost || 0).toFixed(2),
                treasuryCash: Number(treasuryRow?.totalCash || 0).toFixed(2),
                docsToArchive
            }
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.exportDatabase = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { type, format, module: moduleName } = req.query;
        const isCsv = format === 'csv';
        const redactSecrets = req.query.redactSecrets !== 'false';
        const performedBy = req.user?.username || 'Admin';

        if (type === 'ending_balance') {
            const [quantities] = await db.query(`
                SELECT i.id AS itemsId, i.description AS itemName,
                       IFNULL(q.onHand, 0) AS onHand,
                       IFNULL(q.available, 0) AS available,
                       IFNULL(q.committed, 0) AS committed
                FROM items i
                LEFT JOIN quantities q ON i.id = q.itemsId
                WHERE i.isService = 0
            `);

            const [warehouseStock] = await db.query(`
                SELECT i.id AS itemId, i.description AS itemName,
                       ws.warehouseId, IFNULL(w.name, 'Unknown') AS warehouseName,
                       IFNULL(ws.onHand, 0) AS onHand
                FROM items i
                JOIN warehouse_stock ws ON i.id = ws.itemId
                LEFT JOIN warehouses w ON ws.warehouseId = w.id
                WHERE i.isService = 0
            `);

            const [bankBalances] = await db.query(`
                SELECT id AS accountId, name AS accountName, COALESCE(AccountType, 'Bank') AS accountType,
                       COALESCE(CurrentBalance, 0) AS closingBalance
                FROM paymentmethod
                ORDER BY name ASC
            `).catch(() => [[]]);

            const payload = {
                backupDate: new Date().toISOString(),
                version: '2.1',
                format: isCsv ? 'csv' : 'json',
                type: 'ending_balance',
                data: isCsv
                    ? {
                        inventory_quantities: jsonToCsv(quantities),
                        warehouse_balances: jsonToCsv(warehouseStock),
                        bank_balances: jsonToCsv(bankBalances)
                    }
                    : {
                        inventory_quantities: quantities,
                        warehouse_balances: warehouseStock,
                        bank_balances: bankBalances
                    }
            };

            const sizeKb = Math.max(1, Math.round(Buffer.byteLength(JSON.stringify(payload), 'utf8') / 1024));
            await logBackupHistory(db, {
                operationType: 'Ending Balance Snapshot',
                moduleKey: 'ending_balance',
                format: isCsv ? 'CSV' : 'JSON',
                recordCount: quantities.length + warehouseStock.length + bankBalances.length,
                sizeKb,
                performedBy,
                notes: 'Pre-close inventory, warehouse, and bank closing snapshot'
            });

            return res.json(payload);
        }

        const existingSet = await getTenantTableSet(db);
        let tablesToExport = [];
        const targetModule = moduleName && moduleName !== 'full_database' ? moduleName : 'full_database';

        if (targetModule !== 'full_database') {
            if (!MODULE_TABLES[targetModule]) {
                return res.status(400).json({ error: `Unknown module: ${targetModule}` });
            }
            tablesToExport = MODULE_TABLES[targetModule].filter(t => existingSet.has(t));
        } else {
            tablesToExport = [...existingSet].filter(t => t !== 'backup_history');
        }

        const backupData = {};
        let totalRows = 0;

        for (const tableName of tablesToExport) {
            try {
                const [rawRows] = await db.query(`SELECT * FROM \`${tableName}\``);
                const rows = redactSecrets ? redactTableRows(tableName, rawRows) : rawRows;
                totalRows += rows.length;
                backupData[tableName] = isCsv ? jsonToCsv(rows) : rows;
            } catch (err) {
                console.warn(`Skipping table ${tableName}: ${err.message}`);
            }
        }

        const payload = {
            backupDate: new Date().toISOString(),
            version: '2.1',
            format: isCsv ? 'csv' : 'json',
            module: targetModule,
            redacted: redactSecrets,
            data: backupData
        };

        const sizeKb = Math.max(1, Math.round(Buffer.byteLength(JSON.stringify(payload), 'utf8') / 1024));
        await logBackupHistory(db, {
            operationType: targetModule === 'full_database' ? 'Full Backup' : 'Modular Export',
            moduleKey: targetModule,
            format: isCsv ? 'CSV' : 'JSON',
            recordCount: totalRows,
            sizeKb,
            performedBy,
            notes: redactSecrets ? 'Secrets redacted' : 'Full unredacted export'
        });

        res.json(payload);
    } catch (e) {
        console.error('Backup Error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.importDatabase = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const {
            data,
            closingDate,
            newFiscalYearLabel,
            carryForwardBankBalances = false,
            clearProductionAndTickets = false
        } = req.body || {};
        const { mode, module: targetModuleParam, dryRun } = req.query;
        const isDryRun = dryRun === 'true';
        const performedBy = req.user?.username || 'Admin';

        if (!data || typeof data !== 'object') {
            return res.status(400).json({ error: 'Invalid backup file format. Expected a "data" object.' });
        }

        // --- PERIOD CLOSE MODE ---
        if (mode === 'new_period') {
            const totalInventory = data.inventory_quantities || [];
            const warehouseBalances = data.warehouse_balances || [];
            if (!Array.isArray(totalInventory)) {
                return res.status(400).json({ error: 'Invalid format for inventory_quantities in snapshot.' });
            }

            const effectiveDate = closingDate ? new Date(`${closingDate}T00:00:00`) : new Date();
            const effectiveDateStr = effectiveDate.toISOString().slice(0, 10);

            connection = await db.getConnection();
            await connection.beginTransaction();
            await connection.query('SET FOREIGN_KEY_CHECKS = 0');

            // Compute bank closing balances BEFORE wiping if requested
            let bankClosingMap = [];
            if (carryForwardBankBalances) {
                const [accs] = await connection.query('SELECT id, name, CurrentBalance FROM paymentmethod ORDER BY id ASC FOR UPDATE');
                bankClosingMap = accs.map(a => ({ id: a.id, name: a.name, bal: parseFloat(a.CurrentBalance || 0) }));
            }

            const existingSet = await getTenantTableSet(connection);
            const tablesToWipe = [
                'salesitem', 'sales', 'salesorderitem', 'salesorder',
                'proformaitem', 'proforma', 'purchaseitem', 'purchase',
                'deliveryitem', 'delivery', 'salelinkeddelivery', 'standalonedelivery',
                'adjustments', 'bincards', 'warehouse_transfers', 'transactions', 'beginning_balances',
                'sale_deposits', 'credit_sales', 'credit_payments', 'customer_wallet', 'customer_wallet_balance', 'wallet_applications', 'customer_ledger',
                'purchase_deposits', 'credit_purchases', 'vendor_wallet', 'vendor_wallet_balance', 'vendor_wallet_applications', 'purchase_wallet_payments', 'vendor_ledger'
            ];
            if (clearProductionAndTickets) {
                tablesToWipe.push('production_order_items', 'production_orders', 'production_stock_order_items', 'production_stock_orders', 'ticket_resolutions', 'tickets');
            }
            if (carryForwardBankBalances) {
                tablesToWipe.push('bank_ledger');
            }

            for (const t of tablesToWipe) {
                if (!existingSet.has(t)) continue;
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
                    const q = parseFloat(wb.onHand || wb.quantity || 0);
                    if (q <= 0 || !wb.warehouseId) continue;
                    counter++;
                    const begId = `BEG-NEW-${counter}`;
                    const txId = `TRA-NEW-${counter}`;

                    await connection.query(
                        'INSERT INTO beginning_balances (id, itemId, quantity, warehouseId, date) VALUES (?, ?, ?, ?, ?)',
                        [begId, itemsId, q, wb.warehouseId, effectiveDate]
                    );
                    await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [txId, begId, q]);
                    await connection.query(
                        'INSERT INTO warehouse_stock (itemId, warehouseId, onHand) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE onHand = onHand + VALUES(onHand)',
                        [itemsId, wb.warehouseId, q]
                    );
                    await connection.query(
                        `INSERT INTO bincards (itemId, warehouseId, type, referenceId, qtyIn, qtyOut, balanceAfter, date)
                         VALUES (?, ?, 'Beginning', ?, ?, 0, ?, ?)`,
                        [itemsId, wb.warehouseId, begId, q, q, effectiveDate]
                    ).catch(() => {});
                }

                if (discrepancy > 0 && defaultWhseId) {
                    counter++;
                    const begId = `BEG-NEW-${counter}`;
                    const txId = `TRA-NEW-${counter}`;

                    await connection.query(
                        'INSERT INTO beginning_balances (id, itemId, quantity, warehouseId, date) VALUES (?, ?, ?, ?, ?)',
                        [begId, itemsId, discrepancy, defaultWhseId, effectiveDate]
                    );
                    await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [txId, begId, discrepancy]);
                    await connection.query(
                        'INSERT INTO warehouse_stock (itemId, warehouseId, onHand) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE onHand = onHand + VALUES(onHand)',
                        [itemsId, defaultWhseId, discrepancy]
                    );
                    await connection.query(
                        `INSERT INTO bincards (itemId, warehouseId, type, referenceId, qtyIn, qtyOut, balanceAfter, date)
                         VALUES (?, ?, 'Beginning', ?, ?, 0, ?, ?)`,
                        [itemsId, defaultWhseId, begId, discrepancy, discrepancy, effectiveDate]
                    ).catch(() => {});
                }

                await connection.query(
                    'UPDATE quantities SET onHand = ?, available = ?, committed = 0 WHERE itemsId = ?',
                    [totalQuantity, totalQuantity, itemsId]
                );
            }

            // Carry forward bank closing balances into clean dated Opening Balance entries
            if (carryForwardBankBalances) {
                for (const acc of bankClosingMap) {
                    const bal = acc.bal;
                    await connection.query(
                        'UPDATE paymentmethod SET OpeningBalance = ?, OpeningBalanceDate = ?, CurrentBalance = ? WHERE id = ?',
                        [bal.toFixed(2), effectiveDateStr, bal.toFixed(2), acc.id]
                    );
                    if (Math.abs(bal) > 0.005) {
                        await connection.query(
                            `INSERT INTO bank_ledger
                             (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                             VALUES (?, 'Opening Balance', ?, ?, ?, ?, ?, ?, ?, 'Period Close Carry-Forward', 'Opening Balance', ?)`,
                            [
                                acc.id, `INIT-${acc.id}`, `Opening balance carried forward (${newFiscalYearLabel || effectiveDateStr})`,
                                bal > 0 ? Math.abs(bal).toFixed(2) : '0.00',
                                bal < 0 ? Math.abs(bal).toFixed(2) : '0.00',
                                Math.abs(bal).toFixed(2),
                                bal >= 0 ? 'Debit' : 'Credit',
                                bal.toFixed(2),
                                effectiveDate
                            ]
                        );
                    }
                    await recalculateBankLedger(connection, acc.id, { enforceNonNegative: false });
                }
            }

            if (newFiscalYearLabel && String(newFiscalYearLabel).trim()) {
                await connection.query('UPDATE settings SET fiscalYearLabel = ?, updatedBy = ?', [String(newFiscalYearLabel).trim(), performedBy]).catch(() => {});
            }

            await logBackupHistory(connection, {
                operationType: 'Period Close',
                moduleKey: 'new_period',
                format: 'JSON',
                recordCount: counter,
                sizeKb: 1,
                performedBy,
                notes: `Opened ${newFiscalYearLabel || effectiveDateStr}${carryForwardBankBalances ? ' + bank balances rolled forward' : ''}`
            });

            await connection.query('SET FOREIGN_KEY_CHECKS = 1');
            await connection.commit();
            return res.json({ message: 'Period closed cleanly! Opening stock, warehouse bins, and balances synchronized.' });
        }

        // --- STRICT MODULE-SCOPED RESTORE MODE ---
        const targetModule = targetModuleParam || 'full_database';
        if (targetModule !== 'full_database' && !MODULE_TABLES[targetModule]) {
            return res.status(400).json({ error: `Invalid restore module scope: ${targetModule}` });
        }

        const existingTables = await getTenantTableSet(db);
        const scopeTables = targetModule === 'full_database'
            ? existingTables
            : new Set(MODULE_TABLES[targetModule].filter(t => existingTables.has(t)));

        const tableNames = Object.keys(data);
        const inspection = tableNames.map(t => {
            const rows = data[t];
            const validIdent = SAFE_IDENT.test(t) && existingTables.has(t);
            const allowedInTarget = validIdent && scopeTables.has(t);
            return {
                name: t,
                rowCount: Array.isArray(rows) ? rows.length : 0,
                allowedInTarget
            };
        });
        const disallowed = inspection.filter(i => !i.allowedInTarget).map(i => i.name);

        if (isDryRun) {
            return res.json({
                module: targetModule,
                tables: inspection,
                hasDisallowedTables: disallowed.length > 0,
                disallowedTables: disallowed
            });
        }

        if (disallowed.length > 0) {
            return res.status(400).json({
                error: `Restore blocked: backup contains table(s) outside the "${targetModule}" scope: ${disallowed.join(', ')}`,
                disallowedTables: disallowed
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        await connection.query('SET FOREIGN_KEY_CHECKS = 0');

        let totalRestoredRows = 0;
        let touchedAuth = false;

        for (const tableName of tableNames) {
            if (tableName === 'users' || tableName === 'roles') touchedAuth = true;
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
                for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
                    const chunk = rows.slice(i, i + CHUNK_SIZE);
                    const placeholders = chunk.map(() => `(${columns.map(() => '?').join(', ')})`).join(', ');
                    const values = [];
                    for (const row of chunk) {
                        for (const col of columns) values.push(row[col]);
                    }
                    await connection.query(`INSERT INTO \`${tableName}\` (${colNamesStr}) VALUES ${placeholders}`, values);
                }
                totalRestoredRows += rows.length;
            }
        }

        await logBackupHistory(connection, {
            operationType: 'Restore',
            moduleKey: targetModule,
            format: 'JSON',
            recordCount: totalRestoredRows,
            sizeKb: Math.max(1, Math.round(Buffer.byteLength(JSON.stringify(data), 'utf8') / 1024)),
            performedBy,
            notes: `Restored ${tableNames.length} table(s) in ${targetModule} scope`
        });

        await connection.query('SET FOREIGN_KEY_CHECKS = 1');
        await connection.commit();

        if (touchedAuth) {
            const sub = req.tenant?.subdomain || req.user?.subdomain || null;
            invalidateUserAuthCache(sub ? `${sub}:inventory` : null);
        }

        res.json({ message: `Restoration complete! Restored ${totalRestoredRows} rows across ${tableNames.length} table(s).` });
    } catch (e) {
        console.error('Restore Error:', e);
        if (connection) {
            await connection.rollback();
            try { await connection.query('SET FOREIGN_KEY_CHECKS = 1'); } catch (_) {}
        }
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
