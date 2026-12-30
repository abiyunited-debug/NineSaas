const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');
const { recordCustomerLedgerEntry, recalculateCustomerLedger, recordBankLedgerEntry, recalculateBankLedger } = require('../helpers/ledgerHelper');

const combineDateWithCurrentTime = (dateStr) => {
    if (!dateStr) return new Date();
    if (String(dateStr).includes('T') || String(dateStr).includes(':')) {
        return new Date(dateStr);
    }
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    return new Date(`${dateStr}T${timeStr}`);
};

// --- PAYMENT METHODS ---
exports.getPaymentMethods = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT pm.*,
                   COALESCE(COUNT(bl.id), 0) AS ledgerCount
            FROM paymentmethod pm
            LEFT JOIN bank_ledger bl ON pm.id = bl.PaymentMethodId
            GROUP BY pm.id
            ORDER BY pm.isDefault DESC, pm.name ASC
        `);
        res.json((rows || []).map(r => ({
            ...r,
            isDefault: Boolean(r.isDefault),
            ledgerCount: Number(r.ledgerCount || 0)
        })));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createPaymentMethod = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const cleanName = String(req.body?.name || '').trim();
        if (!cleanName) return res.status(400).json({ error: 'Payment method name is required' });

        const { AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate, isDefault } = req.body;
        const openBal = parseFloat(OpeningBalance) || 0;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[dup]] = await connection.query(
            'SELECT id FROM paymentmethod WHERE LOWER(name) = LOWER(?) LIMIT 1',
            [cleanName]
        );
        if (dup) {
            await connection.rollback();
            return res.status(409).json({ error: `Payment method "${cleanName}" already exists.` });
        }

        if (isDefault) {
            await connection.query('UPDATE paymentmethod SET isDefault = 0');
        }

        const [result] = await connection.query(
            `INSERT INTO paymentmethod (name, AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate, CurrentBalance, isDefault)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [cleanName, AccountNo || null, HolderName || null, AccountType || 'Bank', openBal, OpeningBalanceDate || null, openBal, isDefault ? 1 : 0]
        );
        await connection.commit();
        res.status(201).json({ message: 'Payment method created successfully', id: result.insertId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updatePaymentMethod = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[existing]] = await connection.query('SELECT * FROM paymentmethod WHERE id = ? FOR UPDATE', [id]);
        if (!existing) {
            await connection.rollback();
            return res.status(404).json({ error: 'Payment method not found' });
        }

        const nextName = req.body.name !== undefined ? String(req.body.name || '').trim() : existing.name;
        if (!nextName) {
            await connection.rollback();
            return res.status(400).json({ error: 'Payment method name is required' });
        }

        const [[dup]] = await connection.query(
            'SELECT id FROM paymentmethod WHERE LOWER(name) = LOWER(?) AND id <> ? LIMIT 1',
            [nextName, id]
        );
        if (dup) {
            await connection.rollback();
            return res.status(409).json({ error: `Payment method "${nextName}" already exists.` });
        }

        // Partial update ONLY explicitly provided metadata — strictly preserve AccountType, OpeningBalance, OpeningBalanceDate, CurrentBalance
        const nextAccountNo = req.body.AccountNo !== undefined ? (String(req.body.AccountNo || '').trim() || null) : existing.AccountNo;
        const nextHolderName = req.body.HolderName !== undefined ? (String(req.body.HolderName || '').trim() || null) : existing.HolderName;
        const nextIsDefault = req.body.isDefault !== undefined ? (req.body.isDefault ? 1 : 0) : (existing.isDefault ? 1 : 0);

        if (nextIsDefault === 1) {
            await connection.query('UPDATE paymentmethod SET isDefault = 0 WHERE id <> ?', [id]);
        }

        await connection.query(
            'UPDATE paymentmethod SET name = ?, AccountNo = ?, HolderName = ?, isDefault = ? WHERE id = ?',
            [nextName, nextAccountNo, nextHolderName, nextIsDefault, id]
        );

        await connection.commit();
        res.json({ message: 'Payment method updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deletePaymentMethod = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const [[existing]] = await db.query('SELECT id, name, isDefault FROM paymentmethod WHERE id = ?', [id]);
        if (!existing) return res.status(404).json({ error: 'Payment method not found' });

        if (existing.isDefault) {
            return res.status(409).json({ error: 'Cannot delete the default payment method. Set another account as default first.' });
        }

        const safeCount = async (sql, params) => {
            try { const [[r]] = await db.query(sql, params); return Number(r?.c || 0); } catch (_) { return 0; }
        };
        const likeId = `%${id}%`;
        const [bl, sl, pr, cp, sd, pd] = await Promise.all([
            safeCount('SELECT COUNT(*) AS c FROM bank_ledger WHERE PaymentMethodId = ?', [id]),
            safeCount('SELECT COUNT(*) AS c FROM sales WHERE PaymentMethodId = ?', [id]),
            safeCount('SELECT COUNT(*) AS c FROM purchase WHERE PaymentMethodId = ?', [id]),
            safeCount('SELECT COUNT(*) AS c FROM credit_payments WHERE PaymentMethodId = ?', [id]),
            safeCount('SELECT COUNT(*) AS c FROM sale_deposits WHERE PaymentMethodIds LIKE ?', [likeId]),
            safeCount('SELECT COUNT(*) AS c FROM purchase_deposits WHERE PaymentMethodIds LIKE ?', [likeId])
        ]);

        if (bl + sl + pr + cp + sd + pd > 0) {
            return res.status(409).json({
                error: 'Cannot delete payment method with existing transactions. Archive or manage it in Bank & Finance instead.'
            });
        }

        await db.query('DELETE FROM paymentmethod WHERE id = ?', [id]);
        res.json({ message: 'Payment method deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// --- SALES ---
exports.getSales = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT s.*, c.name as customerName, c.tin as customerTin, c.phone1 as customerPhone, c.phone2 as customerPhone2, u.username as userName, TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) as userFullName, pm.name as paymentMethodName, pm.AccountNo as paymentMethodAccountNo,
                   COALESCE(u_so.username, u_pr.username, u_dl.username) as orderCreatorUserName,
                   COALESCE(
                       NULLIF(TRIM(CONCAT(COALESCE(u_so.firstName, ''), ' ', COALESCE(u_so.lastName, ''))), ''),
                       NULLIF(TRIM(CONCAT(COALESCE(u_pr.firstName, ''), ' ', COALESCE(u_pr.lastName, ''))), ''),
                       NULLIF(TRIM(CONCAT(COALESCE(u_dl.firstName, ''), ' ', COALESCE(u_dl.lastName, ''))), '')
                   ) as orderCreatorFullName
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            LEFT JOIN users u ON s.userId = u.id
            LEFT JOIN paymentmethod pm ON s.PaymentMethodId = pm.id
            LEFT JOIN salesorder so ON s.TranId = so.ID
            LEFT JOIN users u_so ON so.userId = u_so.id
            LEFT JOIN proforma pr ON s.TranId = pr.ID
            LEFT JOIN users u_pr ON pr.userId = u_pr.id
            LEFT JOIN delivery dl ON s.TranId = dl.ID
            LEFT JOIN users u_dl ON dl.userId = u_dl.id
            ORDER BY s.Date DESC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getSaleById = async (req, res) => {
    try {
        const [sale] = await db.query(`
            SELECT s.*, c.name as customerName, c.tin as customerTin, c.phone1 as customerPhone, c.phone2 as customerPhone2, u.username as userName, TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))) as userFullName, pm.name as paymentMethodName, pm.AccountNo as paymentMethodAccountNo,
                   COALESCE(u_so.username, u_pr.username, u_dl.username) as orderCreatorUserName,
                   COALESCE(
                       NULLIF(TRIM(CONCAT(COALESCE(u_so.firstName, ''), ' ', COALESCE(u_so.lastName, ''))), ''),
                       NULLIF(TRIM(CONCAT(COALESCE(u_pr.firstName, ''), ' ', COALESCE(u_pr.lastName, ''))), ''),
                       NULLIF(TRIM(CONCAT(COALESCE(u_dl.firstName, ''), ' ', COALESCE(u_dl.lastName, ''))), '')
                   ) as orderCreatorFullName
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            LEFT JOIN users u ON s.userId = u.id
            LEFT JOIN paymentmethod pm ON s.PaymentMethodId = pm.id
            LEFT JOIN salesorder so ON s.TranId = so.ID
            LEFT JOIN users u_so ON so.userId = u_so.id
            LEFT JOIN proforma pr ON s.TranId = pr.ID
            LEFT JOIN users u_pr ON pr.userId = u_pr.id
            LEFT JOIN delivery dl ON s.TranId = dl.ID
            LEFT JOIN users u_dl ON dl.userId = u_dl.id
            WHERE s.ID = ?
        `, [req.params.id]);

        if (sale.length === 0) {
            return res.status(404).json({ error: 'Sale not found' });
        }

        const [items] = await db.query(`
            SELECT si.*, i.description as itemDescription, i.isService
            FROM salesitem si
            LEFT JOIN items i ON si.ItemId = i.id
            WHERE si.SalesID = ?
        `, [req.params.id]);

        res.json({ ...sale[0], items });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createSale = async (req, res) => {
    let connection;
    try {
        console.log('--- Incoming Create Sale Request ---');
        console.log(JSON.stringify(req.body, null, 2));
        const {
            TranId, CustomerId, userId, Date: saleDate, SubPric, VAT, TotalPrice, Withholding,
            FsNumber, RefNumber, PaymentMethodId, BankReferenc, items, isFromStandaloneDelivery
        } = req.body;

        if (!items || items.length === 0) {
            return res.status(400).json({ error: 'At least one item is required.' });
        }

        const rawPaid = req.body.AmountPaid;
        let amtPaid = (rawPaid === null || rawPaid === undefined || rawPaid === '') ? 0 : parseFloat(rawPaid);
        if (isNaN(amtPaid)) amtPaid = 0;

        if (amtPaid > 0 && !PaymentMethodId) {
            return res.status(400).json({ error: 'Payment method is required when amount paid is greater than zero.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Check if TranId is unique if provided
        if (TranId) {
            const [existing] = await connection.query('SELECT ID FROM sales WHERE TranId = ?', [TranId]);
            if (existing.length > 0) {
                throw new Error(`Order/Proforma ID "${TranId}" has already been invoiced.`);
            }
        }

        // 1. Generate Sales ID with SAL- prefix
        const [salesMax] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) as maxId FROM sales');
        const nextIdNum = (salesMax[0].maxId || 0) + 1;
        const saleId = `SAL-${nextIdNum}`.trim();

        // 2. Insert into sales table
        const cleanCustomerId = (CustomerId === "" || !CustomerId) ? null : CustomerId;
        const cleanUserId = userId || null;
        const cleanPMId = (PaymentMethodId === "" || !PaymentMethodId) ? null : PaymentMethodId;

        const salesValues = [
            saleId, TranId || null, cleanCustomerId, cleanUserId, combineDateWithCurrentTime(saleDate),
            SubPric || 0, VAT || 0, TotalPrice || 0, Withholding || 0,
            FsNumber || null, RefNumber || null, cleanPMId, BankReferenc || null
        ];

        await connection.query(`
            INSERT INTO sales (
                ID, TranId, CustomerId, userId, Date, SubPric, VAT, TotalPrice, Withholding,
                FsNumber, RefNumber, PaymentMethodId, BankReferenc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, salesValues);

        // 3. Prepare Transaction IDs
        const [txMax] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM transactions');
        let currentTxNum = txMax[0].maxId || 0;

        // 4. Insert into SalesItem
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const { ItemId, Quantity, Price, Discount, VAT: itemVAT, TotalPrice: itemTotal } = item;

            if (!ItemId) {
                throw new Error(`Item at position ${i + 1} has no Item ID.`);
            }

            const itemIsFromStandalone = isFromStandaloneDelivery || (TranId && TranId.startsWith('DEL-'));

            const itemUniqueId = `SLI-${nextIdNum}-${i + 1}`.trim();
            const itemValues = [
                itemUniqueId, ItemId, Quantity || 0, Price || 0,
                Discount || 0, itemVAT || 0, itemTotal || 0, saleId
            ];

            await connection.query(`
                INSERT INTO salesitem (
                    Id, ItemId, Quantity, Price, Discount, VAT, TotalPrice, SalesID
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, itemValues);

            const [itemInfo] = await connection.query('SELECT isService FROM items WHERE id = ?', [ItemId]);
            const isService = itemInfo[0]?.isService;

            if (!itemIsFromStandalone && !isService) {
                const [qRows] = await connection.query('SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ?', [ItemId]);
                if (qRows.length > 0) {
                    const isFromOrderOrProformaOrReservation = TranId && (TranId.startsWith('ORD-') || TranId.startsWith('PRF-') || TranId.startsWith('SO-'));

                    let newAvailable = parseFloat(qRows[0].available || 0);
                    let newCommitted = parseFloat(qRows[0].committed || 0);

                    // Check if stock was already committed (salesorder or reservation)
                    let alreadyCommitted = false;
                    if (TranId) {
                        if (TranId.startsWith('ORD-')) {
                            alreadyCommitted = true;
                        } else if (TranId.startsWith('PRF-')) {
                            const [pRows] = await connection.query('SELECT Type FROM proforma WHERE ID = ?', [TranId]);
                            if (pRows.length > 0 && pRows[0].Type === 'Reservation') {
                                alreadyCommitted = true;
                            }
                        }
                    }

                    if (!alreadyCommitted) {
                        newAvailable -= parseFloat(Quantity || 0);
                        newCommitted += parseFloat(Quantity || 0);
                    }

                    // If it comes from sales order, proforma, or reservation, do not check for available quantities
                    if (!isFromOrderOrProformaOrReservation && newAvailable < 0) {
                        throw new Error(`Insufficient stock for item: ${ItemId}. Available: ${qRows[0].available}`);
                    }

                    await connection.query(
                        'UPDATE quantities SET available = ?, committed = ? WHERE id = ?',
                        [newAvailable, newCommitted, qRows[0].id]
                    );
                } else {
                    const isFromOrderOrProformaOrReservation = TranId && (TranId.startsWith('ORD-') || TranId.startsWith('PRF-') || TranId.startsWith('SO-'));
                    if (!isFromOrderOrProformaOrReservation) {
                        throw new Error(`Inventory record not found for item: ${ItemId}`);
                    }
                }
            }

            currentTxNum++;
            const nextTId = `TRA-${currentTxNum}`;
            await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [nextTId, saleId, -Quantity]);
        }

        // 5. Update Source Document status
        if (TranId) {
            if (TranId.startsWith('ORD-')) {
                await connection.query('UPDATE salesorder SET Status = "Completed" WHERE ID = ?', [TranId]);
            } else if (TranId.startsWith('PRF-')) {
                await connection.query('UPDATE proforma SET Status = "Completed" WHERE ID = ?', [TranId]);
            } else if (TranId.startsWith('DEL-')) {
                await connection.query('INSERT INTO salelinkeddelivery (DeliveryId, SalesId) VALUES (?, ?) ON DUPLICATE KEY UPDATE SalesId = ?', [TranId, saleId, saleId]);
                await connection.query('UPDATE delivery SET Status = "Full Delivery" WHERE ID = ?', [TranId]);
            }
        }

        // 6. Payment tracking: AmountPaid is always a number (0 if not provided)
        const totPrice = parseFloat(TotalPrice || 0);

        // Check if selected payment method name contains "deposit" or "wallet"
        let isDepositPayment = false;
        if (cleanPMId) {
            const [[pm]] = await connection.query('SELECT name FROM paymentmethod WHERE id = ?', [cleanPMId]);
            if (pm && (pm.name.toLowerCase().includes('deposit') || pm.name.toLowerCase().includes('wallet'))) {
                isDepositPayment = true;
            }
        }

        // Deduct from customer's wallet if deposit/wallet payment method is selected
        if (isDepositPayment && cleanCustomerId) {
            const [wallets] = await connection.query(
                'SELECT * FROM customer_wallet WHERE CustomerId = ? AND AvailableBalance > 0 ORDER BY DepositDate ASC, CreatedAt ASC',
                [cleanCustomerId]
            );

            let remainingToPay = amtPaid;
            for (const wallet of wallets) {
                if (remainingToPay <= 0) break;
                const avail = parseFloat(wallet.AvailableBalance);
                const deduct = Math.min(avail, remainingToPay);

                await connection.query(
                    'UPDATE customer_wallet SET UsedAmount = UsedAmount + ?, AvailableBalance = GREATEST(0, AvailableBalance - ?) WHERE id = ?',
                    [deduct.toFixed(2), deduct.toFixed(2), wallet.id]
                );

                remainingToPay -= deduct;
            }

            // Adjust amtPaid to actual wallet balance successfully deducted
            amtPaid = amtPaid - remainingToPay;

            // Sync wallet balance summary table
            const [[totals]] = await connection.query(`
                SELECT
                    COALESCE(SUM(DepositAmount), 0)    AS totalDeposited,
                    COALESCE(SUM(UsedAmount), 0)       AS totalUsed,
                    COALESCE(SUM(AvailableBalance), 0) AS availableBalance
                FROM customer_wallet WHERE CustomerId = ?
            `, [cleanCustomerId]);
            await connection.query(`
                INSERT INTO customer_wallet_balance (CustomerId, TotalDeposited, TotalUsed, AvailableBalance)
                VALUES (?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    TotalDeposited   = VALUES(TotalDeposited),
                    TotalUsed        = VALUES(TotalUsed),
                    AvailableBalance = VALUES(AvailableBalance),
                    UpdatedAt        = NOW()
            `, [cleanCustomerId, parseFloat(totals.totalDeposited).toFixed(2), parseFloat(totals.totalUsed).toFixed(2), parseFloat(totals.availableBalance).toFixed(2)]);
        }

        let creditId = null;

        // If unpaid or partially paid, create a credit record
        if (amtPaid < totPrice) {
            const [credMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM credit_sales");
            const nextCredNum = (credMax[0].maxId || 0) + 1;
            creditId = `CRD-${nextCredNum}`;

            const remainingAmount = totPrice - amtPaid;
            const status = amtPaid <= 0 ? 'Unpaid' : 'Partial';

            await connection.query(`
                INSERT INTO credit_sales (id, SalesId, CustomerId, TotalAmount, AmountPaid, RemainingAmount, Status, CreatedAt)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                creditId,
                saleId,
                cleanCustomerId || null,
                totPrice.toFixed(2),
                amtPaid.toFixed(2),
                remainingAmount.toFixed(2),
                status,
                combineDateWithCurrentTime(saleDate)
            ]);
        }

        // If any amount was paid and it is NOT a wallet deduction, record it as a sale deposit
        if (amtPaid > 0 && !isDepositPayment) {
            const [depMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM sale_deposits");
            const nextDepNum = (depMax[0].maxId || 0) + 1;
            const depId = `DEP-${nextDepNum}`;
            const pmIds = cleanPMId ? [cleanPMId] : [];
            const depositAmount = Math.min(amtPaid, totPrice);

            await connection.query(`
                INSERT INTO sale_deposits (id, SalesId, CustomerId, DepositAmount, AppliedToCreditId, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                depId,
                saleId,
                cleanCustomerId || null,
                depositAmount.toFixed(2),
                creditId, // Will be null if fully paid
                JSON.stringify(pmIds),
                RefNumber || null,
                combineDateWithCurrentTime(saleDate),
                `Initial deposit/payment on sale ${saleId}`
            ]);

            // Record inflow into bank_ledger
            if (cleanPMId) {
                let custName = 'Walk-in Customer';
                if (cleanCustomerId) {
                    const [[c]] = await connection.query('SELECT name FROM customers WHERE id = ?', [cleanCustomerId]);
                    if (c) custName = c.name;
                }
                await recordBankLedgerEntry(connection, {
                    PaymentMethodId: cleanPMId,
                    TransactionType: 'Sale',
                    ReferenceId: saleId,
                    Description: FsNumber ? `Sale ${saleId} (FS: ${FsNumber})` : `Sale ${saleId} payment`,
                    Amount: depositAmount,
                    DebitAmount: depositAmount,
                    CreditAmount: 0,
                    Flow: 'Debit',
                    CounterpartyName: custName,
                    CounterpartyAccount: BankReferenc || null,
                    Category: 'Sales Revenue',
                    UserId: cleanUserId,
                    TransactionDate: combineDateWithCurrentTime(saleDate)
                });
            }
        }

        // If overpaid and NOT using a wallet payment, move excess to wallet
        if (amtPaid > totPrice && cleanCustomerId && !isDepositPayment) {
            const excess = amtPaid - totPrice;
            const [walMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM customer_wallet");
            const nextWalNum = (walMax[0].maxId || 0) + 1;
            const walId = `WAL-${nextWalNum}`;
            const pmIds = cleanPMId ? [cleanPMId] : [];

            await connection.query(`
                INSERT INTO customer_wallet (id, CustomerId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?)
            `, [
                walId,
                cleanCustomerId,
                excess.toFixed(2),
                excess.toFixed(2),
                JSON.stringify(pmIds),
                RefNumber || null,
                combineDateWithCurrentTime(saleDate),
                `Overpayment on sale ${saleId}`
            ]);

            // Sync wallet balance summary table
            const [[totals]] = await connection.query(`
                SELECT
                    COALESCE(SUM(DepositAmount), 0)    AS totalDeposited,
                    COALESCE(SUM(UsedAmount), 0)       AS totalUsed,
                    COALESCE(SUM(AvailableBalance), 0) AS availableBalance
                FROM customer_wallet WHERE CustomerId = ?
            `, [cleanCustomerId]);
            await connection.query(`
                INSERT INTO customer_wallet_balance (CustomerId, TotalDeposited, TotalUsed, AvailableBalance)
                VALUES (?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    TotalDeposited   = VALUES(TotalDeposited),
                    TotalUsed        = VALUES(TotalUsed),
                    AvailableBalance = VALUES(AvailableBalance),
                    UpdatedAt        = NOW()
            `, [cleanCustomerId, parseFloat(totals.totalDeposited).toFixed(2), parseFloat(totals.totalUsed).toFixed(2), parseFloat(totals.availableBalance).toFixed(2)]);

            await recordCustomerLedgerEntry(connection, {
                CustomerId: cleanCustomerId,
                TransactionType: 'Wallet Deposit',
                ReferenceId: walId,
                Detail: RefNumber || `Overpayment on sale ${saleId}`,
                Amount: excess,
                Flow: 'Info',
                TransactionDate: combineDateWithCurrentTime(saleDate)
            });
        }

        // Record physical ledger entries for Customer
        if (cleanCustomerId) {
            if (creditId) {
                await recordCustomerLedgerEntry(connection, {
                    CustomerId: cleanCustomerId,
                    TransactionType: 'Credit Created',
                    ReferenceId: creditId,
                    Detail: `Linked to Sale: ${saleId}`,
                    Amount: totPrice,
                    Flow: 'Info',
                    TransactionDate: combineDateWithCurrentTime(saleDate)
                });
            }

            const [[pmRow]] = cleanPMId ? await connection.query('SELECT name FROM paymentmethod WHERE id = ?', [cleanPMId]) : [[]];
            const pmName = pmRow && pmRow.name ? pmRow.name : 'N/A';

            await recordCustomerLedgerEntry(connection, {
                CustomerId: cleanCustomerId,
                TransactionType: 'Sale',
                ReferenceId: saleId,
                Detail: `${FsNumber || 'Invoice'} (Mode: ${pmName})`,
                Amount: totPrice,
                Flow: 'Debit',
                TransactionDate: combineDateWithCurrentTime(saleDate)
            });

            if (amtPaid > 0 && !isDepositPayment) {
                const depositAmount = Math.min(amtPaid, totPrice);
                const [depRows] = await connection.query('SELECT id FROM sale_deposits WHERE SalesId = ? ORDER BY id DESC LIMIT 1', [saleId]);
                const lastDepId = depRows.length > 0 ? depRows[0].id : `DEP-${saleId}`;
                await recordCustomerLedgerEntry(connection, {
                    CustomerId: cleanCustomerId,
                    TransactionType: 'Sale Deposit',
                    ReferenceId: lastDepId,
                    Detail: RefNumber || `Initial deposit on sale ${saleId}`,
                    Amount: depositAmount,
                    Flow: 'Credit',
                    TransactionDate: combineDateWithCurrentTime(saleDate)
                });
            }
        }

        await connection.commit();
        res.status(201).json({ message: 'Sale created successfully', saleId, creditId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateSale = async (req, res) => {
    let connection;
    try {
        const {
            TranId, CustomerId, userId, Date: saleDate, SubPric, VAT, TotalPrice, Withholding,
            FsNumber, RefNumber, PaymentMethodId, BankReferenc, items, AmountPaid
        } = req.body;
        const saleId = req.params.id;

        connection = await db.getConnection();
        await connection.beginTransaction();

        if (TranId) {
            const [existing] = await connection.query('SELECT ID FROM sales WHERE TranId = ? AND ID != ?', [TranId, saleId]);
            if (existing.length > 0) {
                throw new Error(`Order/Proforma ID "${TranId}" is already used in another sale.`);
            }
        }

        const [saleRow] = await connection.query('SELECT TranId, CustomerId FROM sales WHERE ID = ?', [saleId]);
        const oldTranId = saleRow[0]?.TranId;
        const oldCustomerId = saleRow[0]?.CustomerId || null;
        const wasFromCommitment = oldTranId && (oldTranId.startsWith('ORD-') || oldTranId.startsWith('PRF-'));

        const [oldItems] = await connection.query(`
            SELECT si.ItemId, si.Quantity, i.isService 
            FROM salesitem si
            JOIN items i ON si.ItemId = i.id
            WHERE si.SalesID = ?
        `, [saleId]);

        for (const item of oldItems) {
            const [qRows] = await connection.query('SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
            if (qRows.length > 0) {
                let newAvailable = parseFloat(qRows[0].available || 0);
                let newCommitted = parseFloat(qRows[0].committed || 0);
                if (!wasFromCommitment) {
                    newAvailable += parseFloat(item.Quantity || 0);
                    newCommitted -= parseFloat(item.Quantity || 0);
                }
                await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvailable, Math.max(0, newCommitted), qRows[0].id]);
            }
        }

        await connection.query('DELETE FROM salesitem WHERE SalesID = ?', [saleId]);
        await connection.query('DELETE FROM transactions WHERE tranIDs = ?', [saleId]);

        const cleanCustomerId = (CustomerId === "" || !CustomerId) ? null : CustomerId;
        const cleanPMId = (PaymentMethodId === "" || !PaymentMethodId) ? null : PaymentMethodId;
        await connection.query(`
            UPDATE sales SET TranId=?, CustomerId=?, userId=?, Date=?, SubPric=?, VAT=?, TotalPrice=?, Withholding=?, FsNumber=?, RefNumber=?, PaymentMethodId=?, BankReferenc=? WHERE ID=?
        `, [TranId || null, cleanCustomerId, userId, combineDateWithCurrentTime(saleDate), SubPric || 0, VAT || 0, TotalPrice || 0, Withholding || 0, FsNumber || null, RefNumber || null, cleanPMId, BankReferenc || null, saleId]);

        const saleNum = saleId.split('-')[1];
        const [txMax] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM transactions');
        let currentTxNum = txMax[0].maxId || 0;

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const itemUniqueId = `SLI-${saleNum}-${i + 1}`;
            await connection.query(`INSERT INTO salesitem (Id, ItemId, Quantity, Price, Discount, VAT, TotalPrice, SalesID) VALUES (?,?,?,?,?,?,?,?)`,
                [itemUniqueId, item.ItemId, item.Quantity, item.Price, item.Discount, item.VAT, item.TotalPrice, saleId]);

            const [itemInfo] = await connection.query('SELECT isService FROM items WHERE id = ?', [item.ItemId]);
            const isService = itemInfo[0]?.isService;

            if (!isService) {
                const [qRows] = await connection.query('SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
                if (qRows.length > 0) {
                    const isFromCommitment = TranId && (TranId.startsWith('ORD-') || TranId.startsWith('PRF-'));
                    let newAvailable = parseFloat(qRows[0].available || 0);
                    let newCommitted = parseFloat(qRows[0].committed || 0);
                    if (!isFromCommitment) {
                        newAvailable -= parseFloat(item.Quantity || 0);
                        newCommitted += parseFloat(item.Quantity || 0);
                    }
                    if (!isFromCommitment && newAvailable < 0) throw new Error(`Insufficient stock for item: ${item.ItemId}`);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvailable, newCommitted, qRows[0].id]);
                }
            }
            // Transaction log
            currentTxNum++;
            const nextTId = `TRA-${currentTxNum}`;
            await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [nextTId, saleId, -item.Quantity]);
        }

        // 6. Update credit sales and initial deposits
        const totPrice = parseFloat(TotalPrice || 0);
        let amtPaid = (AmountPaid === null || AmountPaid === undefined || AmountPaid === '') ? 0 : parseFloat(AmountPaid);
        if (isNaN(amtPaid)) amtPaid = 0;

        // Check if selected payment method name contains "deposit" or "wallet"
        let isDepositPayment = false;
        if (cleanPMId) {
            const [[pm]] = await connection.query('SELECT name FROM paymentmethod WHERE id = ?', [cleanPMId]);
            if (pm && (pm.name.toLowerCase().includes('deposit') || pm.name.toLowerCase().includes('wallet'))) {
                isDepositPayment = true;
            }
        }

        // Fetch existing credit and initial deposit
        const [[existingCredit]] = await connection.query('SELECT * FROM credit_sales WHERE SalesId = ?', [saleId]);
        const [[initialDeposit]] = await connection.query("SELECT * FROM sale_deposits WHERE SalesId = ? AND Notes LIKE 'Initial%'", [saleId]);

        const pmIds = cleanPMId ? [cleanPMId] : [];

        if (amtPaid < totPrice) {
            let creditId = existingCredit ? existingCredit.id : null;

            if (existingCredit) {
                // Update existing credit
                const oldInitialPaid = initialDeposit ? parseFloat(initialDeposit.DepositAmount) : 0;
                const diff = amtPaid - oldInitialPaid;
                const newAmountPaid = parseFloat(existingCredit.AmountPaid) + diff;

                await connection.query(`
                    UPDATE credit_sales 
                    SET CustomerId = ?, TotalAmount = ?, AmountPaid = ?, RemainingAmount = ?, Status = ?
                    WHERE id = ?
                `, [
                    cleanCustomerId || null,
                    totPrice.toFixed(2),
                    newAmountPaid.toFixed(2),
                    (totPrice - newAmountPaid).toFixed(2),
                    newAmountPaid <= 0 ? 'Unpaid' : ((totPrice - newAmountPaid) <= 0 ? 'Settled' : 'Partial'),
                    creditId
                ]);
            } else {
                // Create new credit record
                const [credMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM credit_sales");
                const nextCredNum = (credMax[0].maxId || 0) + 1;
                creditId = `CRD-${nextCredNum}`;

                const remainingAmount = totPrice - amtPaid;
                const status = amtPaid <= 0 ? 'Unpaid' : 'Partial';

                await connection.query(`
                    INSERT INTO credit_sales (id, SalesId, CustomerId, TotalAmount, AmountPaid, RemainingAmount, Status, CreatedAt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    creditId,
                    saleId,
                    cleanCustomerId || null,
                    totPrice.toFixed(2),
                    amtPaid.toFixed(2),
                    remainingAmount.toFixed(2),
                    status,
                    combineDateWithCurrentTime(saleDate)
                ]);
            }

            // Handle initial deposit
            if (amtPaid > 0 && !isDepositPayment) {
                if (initialDeposit) {
                    await connection.query(`
                        UPDATE sale_deposits 
                        SET CustomerId = ?, DepositAmount = ?, AppliedToCreditId = ?, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?
                        WHERE id = ?
                    `, [
                        cleanCustomerId || null,
                        amtPaid.toFixed(2),
                        creditId,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(saleDate),
                        initialDeposit.id
                    ]);
                } else {
                    const [depMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM sale_deposits");
                    const nextDepNum = (depMax[0].maxId || 0) + 1;
                    const depId = `DEP-${nextDepNum}`;

                    await connection.query(`
                        INSERT INTO sale_deposits (id, SalesId, CustomerId, DepositAmount, AppliedToCreditId, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `, [
                        depId,
                        saleId,
                        cleanCustomerId || null,
                        amtPaid.toFixed(2),
                        creditId,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(saleDate),
                        `Initial deposit/payment on sale ${saleId}`
                    ]);
                }
            } else if (initialDeposit) {
                // Delete initial deposit if payment became 0 or wallet payment
                await connection.query('DELETE FROM sale_deposits WHERE id = ?', [initialDeposit.id]);
            }

        } else {
            // amtPaid >= totPrice (fully paid or overpaid)
            if (existingCredit) {
                // Fully settle the credit sale
                await connection.query(`
                    UPDATE credit_sales 
                    SET CustomerId = ?, TotalAmount = ?, AmountPaid = ?, RemainingAmount = 0, Status = 'Settled'
                    WHERE id = ?
                `, [cleanCustomerId || null, totPrice.toFixed(2), totPrice.toFixed(2), existingCredit.id]);
            }

            // Handle initial deposit (should match totPrice since it's fully paid)
            if (amtPaid > 0 && !isDepositPayment) {
                const depositAmount = Math.min(amtPaid, totPrice);
                if (initialDeposit) {
                    await connection.query(`
                        UPDATE sale_deposits 
                        SET CustomerId = ?, DepositAmount = ?, AppliedToCreditId = ?, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?
                        WHERE id = ?
                    `, [
                        cleanCustomerId || null,
                        depositAmount.toFixed(2),
                        existingCredit ? existingCredit.id : null,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(saleDate),
                        initialDeposit.id
                    ]);
                } else {
                    const [depMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM sale_deposits");
                    const nextDepNum = (depMax[0].maxId || 0) + 1;
                    const depId = `DEP-${nextDepNum}`;

                    await connection.query(`
                        INSERT INTO sale_deposits (id, SalesId, CustomerId, DepositAmount, AppliedToCreditId, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `, [
                        depId,
                        saleId,
                        cleanCustomerId || null,
                        depositAmount.toFixed(2),
                        existingCredit ? existingCredit.id : null,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(saleDate),
                        `Initial deposit/payment on sale ${saleId}`
                    ]);
                }
            } else if (initialDeposit) {
                await connection.query('DELETE FROM sale_deposits WHERE id = ?', [initialDeposit.id]);
            }

            // Handle overpayment (wallet balance)
            if (amtPaid > totPrice && cleanCustomerId && !isDepositPayment) {
                const excess = amtPaid - totPrice;
                const [walMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM customer_wallet");
                const nextWalNum = (walMax[0].maxId || 0) + 1;
                const walId = `WAL-${nextWalNum}`;

                await connection.query(`
                    INSERT INTO customer_wallet (id, CustomerId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                    VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?)
                `, [
                    walId,
                    cleanCustomerId,
                    excess.toFixed(2),
                    excess.toFixed(2),
                    JSON.stringify(pmIds),
                    RefNumber || null,
                    combineDateWithCurrentTime(saleDate),
                    `Overpayment adjust on Sale ${saleId}`
                ]);

                // Sync wallet balance
                const [[totals]] = await connection.query(`
                    SELECT
                        COALESCE(SUM(DepositAmount), 0)    AS totalDeposited,
                        COALESCE(SUM(UsedAmount), 0)       AS totalUsed,
                        COALESCE(SUM(AvailableBalance), 0) AS availableBalance
                    FROM customer_wallet WHERE CustomerId = ?
                `, [cleanCustomerId]);
                await connection.query(`
                    INSERT INTO customer_wallet_balance (CustomerId, TotalDeposited, TotalUsed, AvailableBalance)
                    VALUES (?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                        TotalDeposited   = VALUES(TotalDeposited),
                        TotalUsed        = VALUES(TotalUsed),
                        AvailableBalance = VALUES(AvailableBalance),
                        UpdatedAt        = NOW()
                `, [cleanCustomerId, parseFloat(totals.totalDeposited).toFixed(2), parseFloat(totals.totalUsed).toFixed(2), parseFloat(totals.availableBalance).toFixed(2)]);
            }
        }

        // Ensure all associated deposits for this sale are updated to the new customer
        await connection.query('UPDATE sale_deposits SET CustomerId = ? WHERE SalesId = ?', [cleanCustomerId || null, saleId]);

        // Sync physical customer_ledger for this sale & its initial deposit
        const [saleDepRows] = await connection.query('SELECT id, DepositAmount, DepositDate, ReferenceNo, Notes FROM sale_deposits WHERE SalesId = ?', [saleId]);
        await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType IN ("Sale", "Sale Deposit")', [saleId]);
        for (const sd of saleDepRows) {
            await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Sale Deposit"', [sd.id]);
        }

        const saleTxDate = combineDateWithCurrentTime(saleDate);
        if (cleanCustomerId) {
            await recordCustomerLedgerEntry(connection, {
                CustomerId: cleanCustomerId,
                TransactionType: 'Sale',
                ReferenceId: saleId,
                Detail: FsNumber ? `FS #${FsNumber}` : (RefNumber ? `Ref: ${RefNumber}` : `Sale ${saleId}`),
                Amount: parseFloat(TotalPrice) || 0,
                Flow: 'Debit',
                TransactionDate: saleTxDate
            });
            for (const sd of saleDepRows) {
                await recordCustomerLedgerEntry(connection, {
                    CustomerId: cleanCustomerId,
                    TransactionType: 'Sale Deposit',
                    ReferenceId: sd.id,
                    Detail: (sd.ReferenceNo || '') + (sd.Notes ? ` ${sd.Notes}` : ''),
                    Amount: parseFloat(sd.DepositAmount) || 0,
                    Flow: 'Credit',
                    TransactionDate: sd.DepositDate || saleTxDate
                });
            }
            if (saleDepRows.length === 0 && amtPaid > 0 && !isDepositPayment) {
                await recordCustomerLedgerEntry(connection, {
                    CustomerId: cleanCustomerId,
                    TransactionType: 'Sale Deposit',
                    ReferenceId: saleId,
                    Detail: BankReferenc ? `Payment (${BankReferenc})` : `Direct payment on ${saleId}`,
                    Amount: amtPaid,
                    Flow: 'Credit',
                    TransactionDate: saleTxDate
                });
            }
            await recalculateCustomerLedger(connection, cleanCustomerId);
        }
        if (oldCustomerId && String(oldCustomerId) !== String(cleanCustomerId || '')) {
            await recalculateCustomerLedger(connection, oldCustomerId);
        }

        // Sync bank_ledger for this sale
        const [oldBankRows] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Sale"', [saleId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Sale"', [saleId]);
        for (const ob of oldBankRows) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        if (amtPaid > 0 && !isDepositPayment && cleanPMId) {
            let custName = 'Walk-in Customer';
            if (cleanCustomerId) {
                const [[c]] = await connection.query('SELECT name FROM customers WHERE id = ?', [cleanCustomerId]);
                if (c) custName = c.name;
            }
            await recordBankLedgerEntry(connection, {
                PaymentMethodId: cleanPMId,
                TransactionType: 'Sale',
                ReferenceId: saleId,
                Description: FsNumber ? `Sale ${saleId} (FS: ${FsNumber})` : `Sale ${saleId} payment`,
                Amount: amtPaid,
                DebitAmount: amtPaid,
                CreditAmount: 0,
                Flow: 'Debit',
                CounterpartyName: custName,
                CounterpartyAccount: BankReferenc || null,
                Category: 'Sales Revenue',
                UserId: cleanUserId,
                TransactionDate: combineDateWithCurrentTime(saleDate)
            });
        }

        await connection.commit();
        res.json({ message: 'Sale updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteSale = async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        const [saleRow] = await connection.query('SELECT TranId, CustomerId FROM sales WHERE ID = ?', [req.params.id]);
        const tranId = saleRow[0]?.TranId;
        const oldCustomerId = saleRow[0]?.CustomerId || null;
        const wasFromCommitment = tranId && (tranId.startsWith('ORD-') || tranId.startsWith('PRF-'));

        const [linkedDeposits] = await connection.query('SELECT id FROM sale_deposits WHERE SalesId = ?', [req.params.id]);

        const [items] = await connection.query(`SELECT si.ItemId, si.Quantity, i.isService FROM salesitem si JOIN items i ON si.ItemId = i.id WHERE si.SalesID = ?`, [req.params.id]);
        for (const item of items) {
            const [qRows] = await connection.query('SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
            if (qRows.length > 0) {
                let newAvailable = parseFloat(qRows[0].available || 0);
                let newCommitted = parseFloat(qRows[0].committed || 0);
                if (!wasFromCommitment) {
                    newAvailable += parseFloat(item.Quantity || 0);
                    newCommitted -= parseFloat(item.Quantity || 0);
                }
                await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvailable, Math.max(0, newCommitted), qRows[0].id]);
            }
        }
        await connection.query('DELETE FROM salesitem WHERE SalesID = ?', [req.params.id]);
        await connection.query('DELETE FROM sales WHERE ID = ?', [req.params.id]);
        await connection.query('DELETE FROM sale_deposits WHERE SalesId = ?', [req.params.id]);

        // Clean physical customer_ledger rows & recalculate running balance
        await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType IN ("Sale", "Sale Deposit")', [req.params.id]);
        for (const ld of linkedDeposits) {
            await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Sale Deposit"', [ld.id]);
        }
        if (oldCustomerId) {
            await recalculateCustomerLedger(connection, oldCustomerId);
        }

        // Remove from bank_ledger and recalculate
        const [oldBank] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Sale"', [req.params.id]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Sale"', [req.params.id]);
        for (const ob of oldBank) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        await connection.commit();
        res.json({ message: 'Sale deleted successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
