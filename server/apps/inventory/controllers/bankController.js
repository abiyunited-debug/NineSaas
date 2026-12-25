const db = require('../config/db');
const { recordBankLedgerEntry, recalculateBankLedger } = require('../helpers/ledgerHelper');

const combineDateWithCurrentTime = (dateStr) => {
    if (!dateStr) return new Date();
    if (String(dateStr).includes('T') || String(dateStr).includes(':')) {
        return new Date(dateStr);
    }
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    return new Date(`${dateStr}T${timeStr}`);
};

/**
 * Get all payment methods / bank accounts with running balances & transaction counts
 */
exports.getAccounts = async (req, res) => {
    try {
        const [accounts] = await db.query(`
            SELECT 
                pm.id,
                pm.name,
                pm.AccountNo,
                pm.HolderName,
                COALESCE(pm.AccountType, 'Bank') AS AccountType,
                COALESCE(pm.OpeningBalance, 0) AS OpeningBalance,
                pm.OpeningBalanceDate,
                COALESCE(pm.CurrentBalance, 0) AS CurrentBalance,
                COALESCE(COUNT(bl.id), 0) AS transactionCount,
                COALESCE(SUM(CASE WHEN bl.Flow = 'Debit' THEN bl.Amount ELSE 0 END), 0) AS totalInflow,
                COALESCE(SUM(CASE WHEN bl.Flow = 'Credit' THEN bl.Amount ELSE 0 END), 0) AS totalOutflow
            FROM paymentmethod pm
            LEFT JOIN bank_ledger bl ON pm.id = bl.PaymentMethodId
            GROUP BY pm.id
            ORDER BY pm.name ASC
        `);
        res.json(accounts);
    } catch (err) {
        console.error('getAccounts error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * Create a new bank account or payment method
 */
exports.createAccount = async (req, res) => {
    let connection;
    try {
        const { name, AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Account / Bank name is required' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const openBal = parseFloat(OpeningBalance) || 0;
        const openDate = OpeningBalanceDate ? combineDateWithCurrentTime(OpeningBalanceDate) : new Date();

        const [result] = await connection.query(`
            INSERT INTO paymentmethod (name, AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate, CurrentBalance)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
            name.trim(),
            AccountNo ? AccountNo.trim() : null,
            HolderName ? HolderName.trim() : null,
            AccountType || 'Bank',
            openBal.toFixed(2),
            OpeningBalanceDate || null,
            openBal.toFixed(2)
        ]);

        const accountId = result.insertId;

        // If an opening balance is configured, record it in bank_ledger
        if (openBal !== 0) {
            await recordBankLedgerEntry(connection, {
                PaymentMethodId: accountId,
                TransactionType: 'Opening Balance',
                ReferenceId: `INIT-${accountId}`,
                Description: `Initial opening balance for ${name.trim()}`,
                Amount: Math.abs(openBal),
                DebitAmount: openBal > 0 ? Math.abs(openBal) : 0,
                CreditAmount: openBal < 0 ? Math.abs(openBal) : 0,
                Flow: openBal >= 0 ? 'Debit' : 'Credit',
                CounterpartyName: HolderName || 'System Setup',
                Category: 'Opening Balance',
                UserId: req.user?.id || null,
                TransactionDate: openDate
            });
        }

        await connection.commit();
        res.status(201).json({ message: 'Bank account created successfully', id: accountId });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('createAccount error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Update an existing bank account
 */
exports.updateAccount = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const { name, AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Account / Bank name is required' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[existing]] = await connection.query('SELECT * FROM paymentmethod WHERE id = ?', [id]);
        if (!existing) {
            await connection.rollback();
            return res.status(404).json({ error: 'Account not found' });
        }

        const openBal = parseFloat(OpeningBalance) || 0;
        const oldOpenBal = parseFloat(existing.OpeningBalance) || 0;

        await connection.query(`
            UPDATE paymentmethod 
            SET name = ?, AccountNo = ?, HolderName = ?, AccountType = ?, OpeningBalance = ?, OpeningBalanceDate = ?
            WHERE id = ?
        `, [
            name.trim(),
            AccountNo ? AccountNo.trim() : null,
            HolderName ? HolderName.trim() : null,
            AccountType || 'Bank',
            openBal.toFixed(2),
            OpeningBalanceDate || null,
            id
        ]);

        // If opening balance changed, update or create the opening balance record in bank_ledger
        if (openBal !== oldOpenBal) {
            const [[openEntry]] = await connection.query(
                'SELECT id FROM bank_ledger WHERE PaymentMethodId = ? AND TransactionType = "Opening Balance" LIMIT 1',
                [id]
            );

            if (openEntry) {
                if (openBal === 0) {
                    await connection.query('DELETE FROM bank_ledger WHERE id = ?', [openEntry.id]);
                } else {
                    await connection.query(`
                        UPDATE bank_ledger 
                        SET Amount = ?, DebitAmount = ?, CreditAmount = ?, Flow = ?, TransactionDate = ?
                        WHERE id = ?
                    `, [
                        Math.abs(openBal),
                        openBal > 0 ? Math.abs(openBal) : 0,
                        openBal < 0 ? Math.abs(openBal) : 0,
                        openBal >= 0 ? 'Debit' : 'Credit',
                        OpeningBalanceDate ? combineDateWithCurrentTime(OpeningBalanceDate) : new Date(),
                        openEntry.id
                    ]);
                }
            } else if (openBal !== 0) {
                await recordBankLedgerEntry(connection, {
                    PaymentMethodId: id,
                    TransactionType: 'Opening Balance',
                    ReferenceId: `INIT-${id}`,
                    Description: `Initial opening balance for ${name.trim()}`,
                    Amount: Math.abs(openBal),
                    DebitAmount: openBal > 0 ? Math.abs(openBal) : 0,
                    CreditAmount: openBal < 0 ? Math.abs(openBal) : 0,
                    Flow: openBal >= 0 ? 'Debit' : 'Credit',
                    CounterpartyName: HolderName || 'System Setup',
                    Category: 'Opening Balance',
                    UserId: req.user?.id || null,
                    TransactionDate: OpeningBalanceDate ? combineDateWithCurrentTime(OpeningBalanceDate) : new Date()
                });
            }

            await recalculateBankLedger(connection, id);
        }

        await connection.commit();
        res.json({ message: 'Bank account updated successfully' });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('updateAccount error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Delete a bank account if safe
 */
exports.deleteAccount = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if referenced in sales or purchases
        const [[sCount]] = await db.query('SELECT COUNT(*) as c FROM sales WHERE PaymentMethodId = ?', [id]);
        const [[pCount]] = await db.query('SELECT COUNT(*) as c FROM purchase WHERE PaymentMethodId = ?', [id]);
        const [[lCount]] = await db.query('SELECT COUNT(*) as c FROM bank_ledger WHERE PaymentMethodId = ?', [id]);

        if (sCount.c > 0 || pCount.c > 0 || lCount.c > 0) {
            return res.status(400).json({
                error: `Cannot delete this account because it has active transaction records (${sCount.c} sales, ${pCount.c} purchases, ${lCount.c} ledger entries). You can edit its name or balance instead.`
            });
        }

        await db.query('DELETE FROM paymentmethod WHERE id = ?', [id]);
        res.json({ message: 'Account deleted successfully' });
    } catch (err) {
        console.error('deleteAccount error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * Get full ledger statement for a bank account with date and category filters
 */
exports.getBankLedger = async (req, res) => {
    try {
        const { accountId } = req.params;
        const { from, to, type, category, search } = req.query;

        const [[account]] = await db.query('SELECT * FROM paymentmethod WHERE id = ?', [accountId]);
        if (!account) return res.status(404).json({ error: 'Account not found' });

        let sql = `
            SELECT 
                bl.*,
                COALESCE(NULLIF(TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))), ''), u.username) AS userName
            FROM bank_ledger bl
            LEFT JOIN users u ON bl.UserId = u.id
            WHERE bl.PaymentMethodId = ?
        `;
        const params = [accountId];

        if (from && from.trim()) {
            sql += ' AND bl.TransactionDate >= ?';
            params.push(`${from.trim()} 00:00:00`);
        }
        if (to && to.trim()) {
            sql += ' AND bl.TransactionDate <= ?';
            params.push(`${to.trim()} 23:59:59`);
        }
        if (type && type.trim() && type.trim() !== 'all') {
            sql += ' AND bl.TransactionType = ?';
            params.push(type.trim());
        }
        if (category && category.trim() && category.trim() !== 'all') {
            sql += ' AND bl.Category = ?';
            params.push(category.trim());
        }
        if (search && search.trim()) {
            sql += ' AND (bl.Description LIKE ? OR bl.ReferenceId LIKE ? OR bl.CounterpartyName LIKE ? OR bl.CounterpartyAccount LIKE ?)';
            const q = `%${search.trim()}%`;
            params.push(q, q, q, q);
        }

        sql += ' ORDER BY bl.TransactionDate ASC, bl.id ASC';

        const [transactions] = await db.query(sql, params);

        // Overall summary for this account
        let totalInflow = 0;
        let totalOutflow = 0;
        for (const t of transactions) {
            if (t.Flow === 'Debit') totalInflow += parseFloat(t.Amount || 0);
            if (t.Flow === 'Credit') totalOutflow += parseFloat(t.Amount || 0);
        }

        res.json({
            account,
            totalInflow: totalInflow.toFixed(2),
            totalOutflow: totalOutflow.toFixed(2),
            netFlow: (totalInflow - totalOutflow).toFixed(2),
            currentBalance: Number(account.CurrentBalance || 0).toFixed(2),
            transactions
        });
    } catch (err) {
        console.error('getBankLedger error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * Add a manual bank transaction (Direct Deposit, Direct Withdrawal, or Operating Expense)
 */
exports.addTransaction = async (req, res) => {
    let connection;
    try {
        const {
            PaymentMethodId,
            TransactionType,
            Amount,
            TransactionDate,
            Category,
            CounterpartyName,
            CounterpartyAccount,
            ReferenceId,
            Description
        } = req.body;

        if (!PaymentMethodId) return res.status(400).json({ error: 'Please select a bank account' });
        const amt = parseFloat(Amount);
        if (isNaN(amt) || amt <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });

        const validTypes = ['Direct Deposit', 'Direct Withdrawal', 'Expense'];
        if (!validTypes.includes(TransactionType)) {
            return res.status(400).json({ error: `Transaction type must be one of: ${validTypes.join(', ')}` });
        }

        const flow = TransactionType === 'Direct Deposit' ? 'Debit' : 'Credit';
        const txDate = TransactionDate ? combineDateWithCurrentTime(TransactionDate) : new Date();

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [entry] = await Promise.all([
            recordBankLedgerEntry(connection, {
                PaymentMethodId,
                TransactionType,
                ReferenceId: ReferenceId ? ReferenceId.trim() : null,
                Description: Description ? Description.trim() : `${TransactionType} recorded`,
                Amount: amt,
                DebitAmount: flow === 'Debit' ? amt : 0,
                CreditAmount: flow === 'Credit' ? amt : 0,
                Flow: flow,
                CounterpartyName: CounterpartyName ? CounterpartyName.trim() : null,
                CounterpartyAccount: CounterpartyAccount ? CounterpartyAccount.trim() : null,
                Category: Category || (TransactionType === 'Expense' ? 'Operating Expense' : 'General'),
                UserId: req.user?.id || null,
                TransactionDate: txDate
            })
        ]);

        await connection.commit();
        res.status(201).json({ message: 'Transaction recorded successfully', entry });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('addTransaction error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Record internal fund transfer between two bank / cash accounts
 */
exports.addTransfer = async (req, res) => {
    let connection;
    try {
        const {
            FromAccountId,
            ToAccountId,
            Amount,
            TransactionDate,
            ReferenceId,
            Description
        } = req.body;

        if (!FromAccountId || !ToAccountId) {
            return res.status(400).json({ error: 'Source and destination accounts are required' });
        }
        if (parseInt(FromAccountId) === parseInt(ToAccountId)) {
            return res.status(400).json({ error: 'Source and destination accounts cannot be the same' });
        }

        const amt = parseFloat(Amount);
        if (isNaN(amt) || amt <= 0) {
            return res.status(400).json({ error: 'Transfer amount must be greater than 0' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[fromAcc]] = await connection.query('SELECT name, AccountNo FROM paymentmethod WHERE id = ?', [FromAccountId]);
        const [[toAcc]] = await connection.query('SELECT name, AccountNo FROM paymentmethod WHERE id = ?', [ToAccountId]);

        if (!fromAcc || !toAcc) {
            await connection.rollback();
            return res.status(404).json({ error: 'One or both accounts could not be found' });
        }

        const refNo = ReferenceId && ReferenceId.trim() ? ReferenceId.trim() : `TRF-${Date.now()}`;
        const txDate = TransactionDate ? combineDateWithCurrentTime(TransactionDate) : new Date();

        // 1. Record Outflow from source account
        await recordBankLedgerEntry(connection, {
            PaymentMethodId: FromAccountId,
            TransactionType: 'Transfer Out',
            ReferenceId: refNo,
            Description: Description ? Description.trim() : `Transfer to ${toAcc.name}`,
            Amount: amt,
            DebitAmount: 0,
            CreditAmount: amt,
            Flow: 'Credit',
            CounterpartyName: toAcc.name,
            CounterpartyAccount: toAcc.AccountNo || '',
            Category: 'Internal Transfer',
            UserId: req.user?.id || null,
            TransactionDate: txDate
        });

        // 2. Record Inflow into destination account
        await recordBankLedgerEntry(connection, {
            PaymentMethodId: ToAccountId,
            TransactionType: 'Transfer In',
            ReferenceId: refNo,
            Description: Description ? Description.trim() : `Transfer from ${fromAcc.name}`,
            Amount: amt,
            DebitAmount: amt,
            CreditAmount: 0,
            Flow: 'Debit',
            CounterpartyName: fromAcc.name,
            CounterpartyAccount: fromAcc.AccountNo || '',
            Category: 'Internal Transfer',
            UserId: req.user?.id || null,
            TransactionDate: txDate
        });

        await connection.commit();
        res.status(201).json({ message: 'Fund transfer completed successfully', referenceNo: refNo });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('addTransfer error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Toggle reconciliation status for a ledger entry
 */
exports.toggleReconcile = async (req, res) => {
    try {
        const { id } = req.params;
        const [[entry]] = await db.query('SELECT Reconciled FROM bank_ledger WHERE id = ?', [id]);
        if (!entry) return res.status(404).json({ error: 'Ledger entry not found' });

        const nextStatus = entry.Reconciled ? 0 : 1;
        await db.query('UPDATE bank_ledger SET Reconciled = ? WHERE id = ?', [nextStatus, id]);
        res.json({ message: 'Reconciliation status updated', reconciled: nextStatus });
    } catch (err) {
        console.error('toggleReconcile error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * Delete a manual transaction or transfer
 */
exports.deleteTransaction = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[entry]] = await connection.query('SELECT * FROM bank_ledger WHERE id = ?', [id]);
        if (!entry) {
            await connection.rollback();
            return res.status(404).json({ error: 'Transaction not found' });
        }

        // Prevent direct deletion of system sales/purchases through this endpoint
        if (['Sale', 'Purchase', 'Customer Payment', 'Vendor Payment'].includes(entry.TransactionType)) {
            await connection.rollback();
            return res.status(400).json({
                error: `This entry is linked to ${entry.TransactionType} #${entry.ReferenceId}. Please manage or void it from the Sales or Purchases module.`
            });
        }

        // If it's a Transfer, remove both the In and Out legs
        if (entry.TransactionType === 'Transfer In' || entry.TransactionType === 'Transfer Out') {
            const [linked] = await connection.query(
                'SELECT id, PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType IN ("Transfer In", "Transfer Out")',
                [entry.ReferenceId]
            );
            await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType IN ("Transfer In", "Transfer Out")', [entry.ReferenceId]);
            
            for (const item of linked) {
                await recalculateBankLedger(connection, item.PaymentMethodId);
            }
        } else {
            await connection.query('DELETE FROM bank_ledger WHERE id = ?', [id]);
            await recalculateBankLedger(connection, entry.PaymentMethodId);
        }

        await connection.commit();
        res.json({ message: 'Transaction deleted and running balance recalculated' });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('deleteTransaction error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Dynamic Bank Transaction Categories
 */
exports.getCategories = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM bank_transaction_categories ORDER BY name ASC');
        res.json(rows);
    } catch (err) {
        console.error('getCategories error:', err);
        res.status(500).json({ error: err.message });
    }
};

exports.addCategory = async (req, res) => {
    try {
        const { name, type } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Category name is required' });
        }
        const cleanName = name.trim();
        const [result] = await db.query(
            'INSERT INTO bank_transaction_categories (name, type) VALUES (?, ?) ON DUPLICATE KEY UPDATE type = VALUES(type)',
            [cleanName, type || 'Both']
        );
        res.status(201).json({ message: 'Category added successfully', id: result.insertId, name: cleanName });
    } catch (err) {
        console.error('addCategory error:', err);
        res.status(500).json({ error: err.message });
    }
};

exports.deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;
        await db.query('DELETE FROM bank_transaction_categories WHERE id = ?', [id]);
        res.json({ message: 'Category deleted successfully' });
    } catch (err) {
        console.error('deleteCategory error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * High-level finance summary cards
 */
exports.getFinanceSummary = async (req, res) => {
    try {
        const [accounts] = await db.query(`
            SELECT 
                AccountType,
                COALESCE(SUM(CurrentBalance), 0) AS totalBalance,
                COUNT(id) AS accountCount
            FROM paymentmethod
            GROUP BY AccountType
        `);

        let bankTotal = 0;
        let walletTotal = 0;
        let cashTotal = 0;

        for (const a of accounts) {
            const type = (a.AccountType || 'Bank').toLowerCase();
            const bal = parseFloat(a.totalBalance) || 0;
            if (type.includes('bank')) bankTotal += bal;
            else if (type.includes('wallet')) walletTotal += bal;
            else if (type.includes('cash')) cashTotal += bal;
            else bankTotal += bal;
        }

        const [recentTransactions] = await db.query(`
            SELECT 
                bl.*,
                pm.name AS accountName,
                pm.AccountType
            FROM bank_ledger bl
            JOIN paymentmethod pm ON bl.PaymentMethodId = pm.id
            ORDER BY bl.TransactionDate DESC, bl.id DESC
            LIMIT 10
        `);

        res.json({
            bankTotal: bankTotal.toFixed(2),
            walletTotal: walletTotal.toFixed(2),
            cashTotal: cashTotal.toFixed(2),
            totalLiquidity: (bankTotal + walletTotal + cashTotal).toFixed(2),
            recentTransactions
        });
    } catch (err) {
        console.error('getFinanceSummary error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * 1-Click Sync Historical Sales & Purchases into Bank Ledger
 */
exports.syncHistoricalRecords = async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. Sync historical Sales
        const [sales] = await connection.query(`
            SELECT s.ID, s.Date, s.TotalPrice, s.FsNumber, s.PaymentMethodId, c.name as customerName
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            WHERE s.PaymentMethodId IS NOT NULL AND s.TotalPrice > 0
        `);

        let salesSynced = 0;
        for (const s of sales) {
            const [[exists]] = await connection.query(
                'SELECT id FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Sale" LIMIT 1',
                [s.ID]
            );
            if (!exists) {
                const amt = parseFloat(s.TotalPrice);
                await connection.query(`
                    INSERT INTO bank_ledger 
                    (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                    VALUES (?, "Sale", ?, ?, ?, 0, ?, "Debit", 0, ?, "Sales Revenue", ?)
                `, [
                    s.PaymentMethodId,
                    s.ID,
                    s.FsNumber ? `Sale ${s.ID} (FS: ${s.FsNumber})` : `Sale ${s.ID}`,
                    amt.toFixed(2),
                    amt.toFixed(2),
                    s.customerName || 'Walk-in Customer',
                    combineDateWithCurrentTime(s.Date)
                ]);
                salesSynced++;
            }
        }

        // 2. Sync historical Purchases
        const [purchases] = await connection.query(`
            SELECT p.ID, p.Date, p.TotalPrice, p.FsNumber, p.PaymentMethodId, v.name as vendorName
            FROM purchase p
            LEFT JOIN vendors v ON p.VendorId = v.id
            WHERE p.PaymentMethodId IS NOT NULL AND p.TotalPrice > 0
        `);

        let purchasesSynced = 0;
        for (const p of purchases) {
            const [[exists]] = await connection.query(
                'SELECT id FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase" LIMIT 1',
                [p.ID]
            );
            if (!exists) {
                const amt = parseFloat(p.TotalPrice);
                await connection.query(`
                    INSERT INTO bank_ledger 
                    (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                    VALUES (?, "Purchase", ?, ?, 0, ?, ?, "Credit", 0, ?, "Inventory Purchase", ?)
                `, [
                    p.PaymentMethodId,
                    p.ID,
                    p.FsNumber ? `Purchase ${p.ID} (FS: ${p.FsNumber})` : `Purchase ${p.ID}`,
                    amt.toFixed(2),
                    amt.toFixed(2),
                    p.vendorName || 'Supplier',
                    combineDateWithCurrentTime(p.Date)
                ]);
                purchasesSynced++;
            }
        }

        // 3. Recalculate all bank ledger balances
        const [accounts] = await connection.query('SELECT id FROM paymentmethod');
        for (const acc of accounts) {
            await recalculateBankLedger(connection, acc.id);
        }

        await connection.commit();
        res.json({
            message: `Successfully synchronized historical records: ${salesSynced} sales and ${purchasesSynced} purchases into bank ledger.`,
            salesSynced,
            purchasesSynced
        });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('syncHistoricalRecords error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

