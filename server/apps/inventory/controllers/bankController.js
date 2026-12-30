const crypto = require('crypto');
const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');
const {
    recordBankLedgerEntry,
    recalculateBankLedger,
    assertNonNegativeBankTimeline,
    isCashAccountType
} = require('../helpers/ledgerHelper');

const SYSTEM_CATEGORIES = ['Opening Balance', 'Internal Transfer'];
const PROTECTED_TX_TYPES = [
    'Opening Balance',
    'Sale',
    'Purchase',
    'Sale Deposit',
    'Purchase Deposit',
    'Wallet Deposit',
    'Customer Payment',
    'Vendor Payment'
];

const combineDateWithCurrentTime = (dateStr) => {
    if (!dateStr) return new Date();
    if (String(dateStr).includes('T') || String(dateStr).includes(':')) {
        return new Date(dateStr);
    }
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    return new Date(`${dateStr}T${timeStr}`);
};

const toDateOnlyStr = (d) => {
    if (!d) return '';
    try {
        return new Date(d).toISOString().slice(0, 10);
    } catch (_) {
        return String(d).slice(0, 10);
    }
};

const safeCountQuery = async (sql, params = []) => {
    try {
        const [[row]] = await db.query(sql, params);
        return Number(row?.c || 0);
    } catch (_) {
        return 0;
    }
};

const extractFirstPmId = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'number') return raw;
    const str = String(raw).trim();
    if (!str) return null;
    try {
        const parsed = JSON.parse(str);
        if (Array.isArray(parsed) && parsed.length > 0) {
            const first = parsed[0];
            if (typeof first === 'object' && first !== null) return Number(first.id || first.paymentMethodId || first.PaymentMethodId) || null;
            return Number(first) || null;
        }
        if (typeof parsed === 'number') return parsed;
    } catch (_) {
        const num = parseInt(str.split(',')[0], 10);
        return Number.isNaN(num) ? null : num;
    }
    return null;
};

/**
 * Get all payment methods / bank accounts with BookBalance, ReconciledBalance, PendingCount & inflows/outflows
 */
exports.getAccounts = async (req, res) => {
    try {
        await ensureSchemaMigrated();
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
                COALESCE(SUM(CASE WHEN bl.Flow = 'Debit' THEN bl.Amount WHEN bl.Flow = 'Credit' THEN -bl.Amount ELSE 0 END), 0) AS BookBalance,
                COALESCE(SUM(CASE WHEN bl.Reconciled = 1 AND bl.Flow = 'Debit' THEN bl.Amount WHEN bl.Reconciled = 1 AND bl.Flow = 'Credit' THEN -bl.Amount ELSE 0 END), 0) AS ReconciledBalance,
                COALESCE(COUNT(bl.id), 0) AS transactionCount,
                COALESCE(SUM(CASE WHEN bl.Reconciled = 1 THEN 1 ELSE 0 END), 0) AS reconciledCount,
                COALESCE(SUM(CASE WHEN bl.Reconciled = 0 THEN 1 ELSE 0 END), 0) AS PendingCount,
                COALESCE(SUM(CASE WHEN bl.Flow = 'Debit' THEN bl.Amount ELSE 0 END), 0) AS totalInflow,
                COALESCE(SUM(CASE WHEN bl.Flow = 'Credit' THEN bl.Amount ELSE 0 END), 0) AS totalOutflow
            FROM paymentmethod pm
            LEFT JOIN bank_ledger bl ON pm.id = bl.PaymentMethodId
            GROUP BY pm.id
            ORDER BY pm.name ASC
        `);

        const enriched = (accounts || []).map((a) => {
            const bookBal = Number(a.transactionCount || 0) > 0
                ? parseFloat(a.BookBalance || 0)
                : parseFloat(a.CurrentBalance || 0);
            const recBal = parseFloat(a.ReconciledBalance || 0);
            const isCash = isCashAccountType(a.AccountType);
            return {
                ...a,
                CurrentBalance: bookBal.toFixed(2),
                BookBalance: bookBal.toFixed(2),
                ReconciledBalance: recBal.toFixed(2),
                UnreconciledVariance: (bookBal - recBal).toFixed(2),
                PendingCount: Number(a.PendingCount || 0),
                needsReplenishment: isCash && bookBal < -0.005
            };
        });
        res.json(enriched);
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
        await ensureSchemaMigrated();
        const { name, AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Account / Bank name is required' });
        }

        const accType = AccountType || 'Bank';
        const openBal = parseFloat(OpeningBalance) || 0;
        if (!isCashAccountType(accType) && openBal < -0.005) {
            return res.status(400).json({
                error: 'Blocked: Bank and Mobile Wallet accounts cannot start with a negative opening balance.'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const openDate = OpeningBalanceDate ? combineDateWithCurrentTime(OpeningBalanceDate) : new Date();

        const [result] = await connection.query(`
            INSERT INTO paymentmethod (name, AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate, CurrentBalance)
            VALUES (?, ?, ?, ?, ?, ?, 0.00)
        `, [
            name.trim(),
            AccountNo ? AccountNo.trim() : null,
            HolderName ? HolderName.trim() : null,
            accType,
            openBal.toFixed(2),
            OpeningBalanceDate || null
        ]);

        const accountId = result.insertId;

        if (Math.abs(openBal) > 0.005) {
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

        await assertNonNegativeBankTimeline(connection, accountId);
        await connection.commit();
        res.status(201).json({ message: 'Bank account created successfully', id: accountId });
    } catch (err) {
        if (connection) await connection.rollback();
        if (err.statusCode === 400) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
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
        await ensureSchemaMigrated();
        const { id } = req.params;
        const { name, AccountNo, HolderName, AccountType, OpeningBalance, OpeningBalanceDate } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Account / Bank name is required' });
        }

        const accType = AccountType || 'Bank';
        const openBal = parseFloat(OpeningBalance) || 0;
        if (!isCashAccountType(accType) && openBal < -0.005) {
            return res.status(400).json({
                error: 'Blocked: Bank and Mobile Wallet accounts cannot have a negative opening balance.'
            });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[existing]] = await connection.query('SELECT * FROM paymentmethod WHERE id = ? FOR UPDATE', [id]);
        if (!existing) {
            await connection.rollback();
            return res.status(404).json({ error: 'Account not found' });
        }

        const oldOpenBal = parseFloat(existing.OpeningBalance) || 0;
        const oldOpenDate = toDateOnlyStr(existing.OpeningBalanceDate);
        const newOpenDate = OpeningBalanceDate ? toDateOnlyStr(OpeningBalanceDate) : '';
        const typeChanged = String(existing.AccountType || 'Bank') !== String(accType);

        await connection.query(`
            UPDATE paymentmethod 
            SET name = ?, AccountNo = ?, HolderName = ?, AccountType = ?, OpeningBalance = ?, OpeningBalanceDate = ?
            WHERE id = ?
        `, [
            name.trim(),
            AccountNo ? AccountNo.trim() : null,
            HolderName ? HolderName.trim() : null,
            accType,
            openBal.toFixed(2),
            OpeningBalanceDate || null,
            id
        ]);

        if (Math.abs(openBal - oldOpenBal) > 0.005 || oldOpenDate !== newOpenDate || typeChanged) {
            const [[openEntry]] = await connection.query(
                'SELECT id FROM bank_ledger WHERE PaymentMethodId = ? AND TransactionType = "Opening Balance" LIMIT 1 FOR UPDATE',
                [id]
            );

            const effectiveDate = OpeningBalanceDate ? combineDateWithCurrentTime(OpeningBalanceDate) : new Date();

            if (openEntry) {
                if (Math.abs(openBal) <= 0.005) {
                    await connection.query('DELETE FROM bank_ledger WHERE id = ?', [openEntry.id]);
                } else {
                    await connection.query(`
                        UPDATE bank_ledger 
                        SET Amount = ?, DebitAmount = ?, CreditAmount = ?, Flow = ?, TransactionDate = ?, Description = ?
                        WHERE id = ?
                    `, [
                        Math.abs(openBal).toFixed(2),
                        openBal > 0 ? Math.abs(openBal).toFixed(2) : '0.00',
                        openBal < 0 ? Math.abs(openBal).toFixed(2) : '0.00',
                        openBal >= 0 ? 'Debit' : 'Credit',
                        effectiveDate,
                        `Initial opening balance for ${name.trim()}`,
                        openEntry.id
                    ]);
                }
            } else if (Math.abs(openBal) > 0.005) {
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
                    TransactionDate: effectiveDate
                });
            }

            await recalculateBankLedger(connection, id);
            await assertNonNegativeBankTimeline(connection, id);
        }

        await connection.commit();
        res.json({ message: 'Bank account updated successfully' });
    } catch (err) {
        if (connection) await connection.rollback();
        if (err.statusCode === 400) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
        console.error('updateAccount error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Delete a bank account if safe — checks ALL 8 financial tables and returns 409 Conflict if linked
 */
exports.deleteAccount = async (req, res) => {
    try {
        const { id } = req.params;
        const idStr = String(id);
        const likePattern = `%${idStr}%`;

        const [
            ledgerCount,
            salesCount,
            purchaseCount,
            creditPayCount,
            saleDepCount,
            purDepCount,
            cusWalletCount,
            venWalletCount
        ] = await Promise.all([
            safeCountQuery('SELECT COUNT(*) AS c FROM bank_ledger WHERE PaymentMethodId = ?', [id]),
            safeCountQuery('SELECT COUNT(*) AS c FROM sales WHERE PaymentMethodId = ?', [id]),
            safeCountQuery('SELECT COUNT(*) AS c FROM purchase WHERE PaymentMethodId = ?', [id]),
            safeCountQuery('SELECT COUNT(*) AS c FROM credit_payments WHERE PaymentMethodId = ?', [id]),
            safeCountQuery('SELECT COUNT(*) AS c FROM sale_deposits WHERE PaymentMethodIds LIKE ?', [likePattern]),
            safeCountQuery('SELECT COUNT(*) AS c FROM purchase_deposits WHERE PaymentMethodIds LIKE ?', [likePattern]),
            safeCountQuery('SELECT COUNT(*) AS c FROM customer_wallet WHERE PaymentMethodIds LIKE ?', [likePattern]),
            safeCountQuery('SELECT COUNT(*) AS c FROM vendor_wallet WHERE PaymentMethodIds LIKE ?', [likePattern])
        ]);

        const reasons = [];
        if (ledgerCount > 0) reasons.push(`${ledgerCount} bank ledger entries`);
        if (salesCount > 0) reasons.push(`${salesCount} sales`);
        if (purchaseCount > 0) reasons.push(`${purchaseCount} purchases`);
        if (creditPayCount > 0) reasons.push(`${creditPayCount} credit payments`);
        if (saleDepCount > 0) reasons.push(`${saleDepCount} sale deposits`);
        if (purDepCount > 0) reasons.push(`${purDepCount} purchase deposits`);
        if (cusWalletCount > 0) reasons.push(`${cusWalletCount} customer wallet deposits`);
        if (venWalletCount > 0) reasons.push(`${venWalletCount} vendor wallet deposits`);

        if (reasons.length > 0) {
            return res.status(409).json({
                error: `Delete blocked: account is referenced by ${reasons.join(', ')}.`,
                lockReasons: reasons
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
 * Get full ledger statement for a specific bank account OR 'all' (consolidated cashbook).
 * Supports filters: from, to, type, category, reconciled (all | 1 | 0), search.
 * Ordered newest user-entered TransactionDate first.
 */
exports.getBankLedger = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { accountId } = req.params;
        const { from, to, type, category, reconciled, search } = req.query;
        const isAll = String(accountId).toLowerCase() === 'all';

        let account = null;
        let openingBalance = 0;

        if (!isAll) {
            const [[accRow]] = await db.query('SELECT * FROM paymentmethod WHERE id = ?', [accountId]);
            if (!accRow) return res.status(404).json({ error: 'Account not found' });
            account = accRow;

            if (from && from.trim()) {
                const [[priorRow]] = await db.query(`
                    SELECT RunningBalance
                    FROM bank_ledger
                    WHERE PaymentMethodId = ? AND DATE(TransactionDate) < ?
                    ORDER BY
                        DATE(TransactionDate) DESC,
                        CASE WHEN TransactionType = 'Opening Balance' THEN 0 ELSE 1 END DESC,
                        CreatedAt DESC,
                        id DESC
                    LIMIT 1
                `, [accountId, from.trim()]);
                openingBalance = priorRow ? parseFloat(priorRow.RunningBalance || 0) : 0;
            }
        }

        let sql = `
            SELECT 
                bl.*,
                pm.name AS AccountName,
                pm.AccountNo AS AccountNo,
                COALESCE(pm.AccountType, 'Bank') AS AccountType,
                COALESCE(NULLIF(TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))), ''), u.username) AS RecordedByName,
                COALESCE(NULLIF(TRIM(CONCAT(COALESCE(u.firstName, ''), ' ', COALESCE(u.lastName, ''))), ''), u.username) AS userName,
                peer.id AS counterLegId,
                peer.PaymentMethodId AS counterAccountId,
                peerPm.name AS counterAccountName,
                peer.Reconciled AS counterReconciled
            FROM bank_ledger bl
            JOIN paymentmethod pm ON bl.PaymentMethodId = pm.id
            LEFT JOIN users u ON bl.UserId = u.id
            LEFT JOIN bank_ledger peer
                ON bl.TransferGroupId IS NOT NULL
                AND peer.TransferGroupId = bl.TransferGroupId
                AND peer.id <> bl.id
            LEFT JOIN paymentmethod peerPm ON peer.PaymentMethodId = peerPm.id
            WHERE 1=1
        `;
        const params = [];

        if (!isAll) {
            sql += ' AND bl.PaymentMethodId = ?';
            params.push(accountId);
        }
        if (from && from.trim()) {
            sql += ' AND DATE(bl.TransactionDate) >= ?';
            params.push(from.trim());
        }
        if (to && to.trim()) {
            sql += ' AND DATE(bl.TransactionDate) <= ?';
            params.push(to.trim());
        }
        if (type && type.trim() && type.trim() !== 'all') {
            sql += ' AND bl.TransactionType = ?';
            params.push(type.trim());
        }
        if (category && category.trim() && category.trim() !== 'all') {
            sql += ' AND bl.Category = ?';
            params.push(category.trim());
        }
        if (reconciled !== undefined && reconciled !== null && String(reconciled).trim() !== '' && String(reconciled) !== 'all') {
            sql += ' AND bl.Reconciled = ?';
            params.push(Number(reconciled) ? 1 : 0);
        }
        if (search && search.trim()) {
            sql += ' AND (bl.Description LIKE ? OR bl.ReferenceId LIKE ? OR bl.CounterpartyName LIKE ? OR bl.CounterpartyAccount LIKE ? OR bl.Category LIKE ? OR pm.name LIKE ?)';
            const q = `%${search.trim()}%`;
            params.push(q, q, q, q, q, q);
        }

        sql += `
            ORDER BY
                DATE(bl.TransactionDate) DESC,
                CASE WHEN bl.TransactionType = 'Opening Balance' THEN 1 ELSE 0 END ASC,
                bl.CreatedAt DESC,
                bl.id DESC
        `;

        const [transactions] = await db.query(sql, params);

        let totalInflow = 0;
        let totalOutflow = 0;
        let reconciledBalance = 0;
        let pendingCount = 0;
        for (const t of transactions) {
            const amt = parseFloat(t.Amount || 0);
            if (t.Flow === 'Debit') totalInflow += amt;
            if (t.Flow === 'Credit') totalOutflow += amt;
            if (Number(t.Reconciled) === 1) {
                reconciledBalance += (t.Flow === 'Debit' ? amt : t.Flow === 'Credit' ? -amt : 0);
            } else {
                pendingCount += 1;
            }
        }

        let currentBalance = 0;
        if (!isAll && account) {
            currentBalance = Number(account.CurrentBalance || 0);
        } else {
            const [[totRow]] = await db.query('SELECT COALESCE(SUM(CurrentBalance), 0) AS total FROM paymentmethod');
            currentBalance = Number(totRow?.total || 0);
        }

        res.json({
            account: account ? {
                ...account,
                needsReplenishment: isCashAccountType(account.AccountType) && currentBalance < -0.005
            } : null,
            openingBalance: openingBalance.toFixed(2),
            totalInflow: totalInflow.toFixed(2),
            totalOutflow: totalOutflow.toFixed(2),
            netFlow: (totalInflow - totalOutflow).toFixed(2),
            reconciledBalance: reconciledBalance.toFixed(2),
            pendingCount,
            currentBalance: currentBalance.toFixed(2),
            transactions
        });
    } catch (err) {
        console.error('getBankLedger error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * Recalculate chronological running balances for a specific bank account
 */
exports.recalculateAccountLedger = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { accountId } = req.params;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[account]] = await connection.query('SELECT id, name FROM paymentmethod WHERE id = ? FOR UPDATE', [accountId]);
        if (!account) {
            await connection.rollback();
            return res.status(404).json({ error: 'Account not found' });
        }

        const finalBalance = await recalculateBankLedger(connection, accountId, { enforceNonNegative: false });
        await connection.commit();
        res.json({ message: `Ledger recalculated for ${account.name}`, currentBalance: finalBalance });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('recalculateAccountLedger error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Add a manual bank transaction (Direct Deposit, Direct Withdrawal, or Expense)
 */
exports.addTransaction = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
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

        const [[acc]] = await connection.query('SELECT id, name, AccountType FROM paymentmethod WHERE id = ? FOR UPDATE', [PaymentMethodId]);
        if (!acc) {
            await connection.rollback();
            return res.status(404).json({ error: 'Account not found' });
        }

        const entry = await recordBankLedgerEntry(connection, {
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
        });

        await assertNonNegativeBankTimeline(connection, PaymentMethodId);
        await connection.commit();

        const finalBal = parseFloat(entry?.runningBalance || 0);
        res.status(201).json({
            message: 'Transaction recorded successfully',
            entry,
            needsReplenishment: isCashAccountType(acc.AccountType) && finalBal < -0.005
        });
    } catch (err) {
        if (connection) await connection.rollback();
        if (err.statusCode === 400) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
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
        await ensureSchemaMigrated();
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
        if (parseInt(FromAccountId, 10) === parseInt(ToAccountId, 10)) {
            return res.status(400).json({ error: 'Source and destination accounts cannot be the same' });
        }

        const amt = parseFloat(Amount);
        if (isNaN(amt) || amt <= 0) {
            return res.status(400).json({ error: 'Transfer amount must be greater than 0' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Lock both accounts in deterministic ascending ID order to avoid deadlocks
        const lockIds = [Number(FromAccountId), Number(ToAccountId)].sort((a, b) => a - b);
        const [lockedAccs] = await connection.query(
            'SELECT id, name, AccountNo, AccountType FROM paymentmethod WHERE id IN (?, ?) ORDER BY id ASC FOR UPDATE',
            lockIds
        );

        const fromAcc = lockedAccs.find(a => Number(a.id) === Number(FromAccountId));
        const toAcc = lockedAccs.find(a => Number(a.id) === Number(ToAccountId));

        if (!fromAcc || !toAcc) {
            await connection.rollback();
            return res.status(404).json({ error: 'One or both accounts could not be found' });
        }

        const transferGroupId = `TRFG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        const refNo = ReferenceId && ReferenceId.trim() ? ReferenceId.trim() : `TRF-${Date.now()}`;
        const txDate = TransactionDate ? combineDateWithCurrentTime(TransactionDate) : new Date();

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
            TransferGroupId: transferGroupId,
            UserId: req.user?.id || null,
            TransactionDate: txDate
        });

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
            TransferGroupId: transferGroupId,
            UserId: req.user?.id || null,
            TransactionDate: txDate
        });

        await assertNonNegativeBankTimeline(connection, FromAccountId);
        await connection.commit();
        res.status(201).json({
            message: 'Fund transfer completed successfully',
            referenceNo: refNo,
            transferGroupId
        });
    } catch (err) {
        if (connection) await connection.rollback();
        if (err.statusCode === 400) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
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
 * Delete a manual transaction or paired internal transfer (strictly via TransferGroupId, blocks reconciled & system entries)
 */
exports.deleteTransaction = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[entry]] = await connection.query('SELECT * FROM bank_ledger WHERE id = ? FOR UPDATE', [id]);
        if (!entry) {
            await connection.rollback();
            return res.status(404).json({ error: 'Transaction not found' });
        }

        if (PROTECTED_TX_TYPES.includes(entry.TransactionType)) {
            await connection.rollback();
            return res.status(400).json({
                error: entry.TransactionType === 'Opening Balance'
                    ? 'Opening Balance entries cannot be deleted directly. Edit the account to update its Opening Balance.'
                    : `This entry is linked to ${entry.TransactionType} (${entry.ReferenceId || 'system'}). Manage or void it from Sales or Purchases.`
            });
        }

        if (Number(entry.Reconciled) === 1) {
            await connection.rollback();
            return res.status(400).json({
                error: 'Cannot delete a reconciled ledger entry. Mark it as Pending first before deleting.'
            });
        }

        const affectedAccountIds = new Set([Number(entry.PaymentMethodId)]);

        if (entry.TransactionType === 'Transfer In' || entry.TransactionType === 'Transfer Out') {
            if (entry.TransferGroupId) {
                const [linked] = await connection.query(
                    'SELECT id, PaymentMethodId, Reconciled FROM bank_ledger WHERE TransferGroupId = ? FOR UPDATE',
                    [entry.TransferGroupId]
                );
                if (linked.some(r => Number(r.Reconciled) === 1)) {
                    await connection.rollback();
                    return res.status(400).json({
                        error: 'Cannot delete this transfer because its paired counter-leg is already reconciled. Unreconcile both legs first.'
                    });
                }
                linked.forEach(r => affectedAccountIds.add(Number(r.PaymentMethodId)));
                await connection.query('DELETE FROM bank_ledger WHERE TransferGroupId = ?', [entry.TransferGroupId]);
            } else {
                // Legacy transfer without TransferGroupId: match exact pair by (ReferenceId, Amount, DATE(TransactionDate))
                const txDateOnly = toDateOnlyStr(entry.TransactionDate);
                const [linked] = await connection.query(`
                    SELECT id, PaymentMethodId, Reconciled
                    FROM bank_ledger
                    WHERE TransferGroupId IS NULL
                      AND ReferenceId = ?
                      AND Amount = ?
                      AND DATE(TransactionDate) = ?
                      AND TransactionType IN ('Transfer In', 'Transfer Out')
                    FOR UPDATE
                `, [entry.ReferenceId, entry.Amount, txDateOnly]);

                if (linked.length !== 2) {
                    await connection.rollback();
                    return res.status(400).json({
                        error: 'Legacy transfer pair could not be uniquely matched (multiple entries share this ReferenceId). Contact admin to adjust manually.'
                    });
                }
                if (linked.some(r => Number(r.Reconciled) === 1)) {
                    await connection.rollback();
                    return res.status(400).json({
                        error: 'Cannot delete this transfer because its paired leg is already reconciled. Unreconcile both legs first.'
                    });
                }
                const pairIds = linked.map(r => r.id);
                linked.forEach(r => affectedAccountIds.add(Number(r.PaymentMethodId)));
                await connection.query('DELETE FROM bank_ledger WHERE id IN (?, ?)', pairIds);
            }
        } else {
            await connection.query('DELETE FROM bank_ledger WHERE id = ?', [id]);
        }

        // Recalculate and assert non-negative timeline on all affected accounts in deterministic order
        const sortedAccIds = [...affectedAccountIds].sort((a, b) => a - b);
        for (const accId of sortedAccIds) {
            await recalculateBankLedger(connection, accId);
            await assertNonNegativeBankTimeline(connection, accId);
        }

        await connection.commit();
        res.json({ message: 'Transaction deleted and running balance recalculated' });
    } catch (err) {
        if (connection) await connection.rollback();
        if (err.statusCode === 400) {
            return res.status(400).json({ error: err.message, code: err.code });
        }
        console.error('deleteTransaction error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

/**
 * Dynamic Bank Transaction Categories with ledger usage counts & total volume
 */
exports.getCategories = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT
                c.id,
                c.name,
                COALESCE(c.type, 'Both') AS type,
                c.createdAt,
                COALESCE(COUNT(bl.id), 0) AS entryCount,
                COALESCE(SUM(bl.Amount), 0) AS totalVolume
            FROM bank_transaction_categories c
            LEFT JOIN bank_ledger bl ON LOWER(bl.Category) = LOWER(c.name)
            GROUP BY c.id
            ORDER BY c.name ASC
        `);
        const enriched = (rows || []).map(r => ({
            ...r,
            entryCount: Number(r.entryCount || 0),
            totalVolume: Number(r.totalVolume || 0).toFixed(2),
            isSystem: SYSTEM_CATEGORIES.includes(r.name)
        }));
        res.json(enriched);
    } catch (err) {
        console.error('getCategories error:', err);
        res.status(500).json({ error: err.message });
    }
};

exports.addCategory = async (req, res) => {
    try {
        await ensureSchemaMigrated();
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

exports.updateCategory = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const { name, type } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Category name is required' });
        }
        const cleanName = name.trim();
        const scope = ['Income', 'Expense', 'Both'].includes(type) ? type : 'Both';

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[existing]] = await connection.query('SELECT * FROM bank_transaction_categories WHERE id = ? FOR UPDATE', [id]);
        if (!existing) {
            await connection.rollback();
            return res.status(404).json({ error: 'Category not found' });
        }
        if (SYSTEM_CATEGORIES.includes(existing.name)) {
            await connection.rollback();
            return res.status(400).json({ error: `"${existing.name}" is a protected system category and cannot be modified.` });
        }

        const [[dup]] = await connection.query(
            'SELECT id FROM bank_transaction_categories WHERE LOWER(name) = LOWER(?) AND id <> ?',
            [cleanName, id]
        );
        if (dup) {
            await connection.rollback();
            return res.status(409).json({ error: `Category "${cleanName}" already exists.` });
        }

        await connection.query(
            'UPDATE bank_transaction_categories SET name = ?, type = ? WHERE id = ?',
            [cleanName, scope, id]
        );

        if (existing.name.toLowerCase() !== cleanName.toLowerCase()) {
            await connection.query(
                'UPDATE bank_ledger SET Category = ? WHERE LOWER(Category) = LOWER(?)',
                [cleanName, existing.name]
            );
        }

        await connection.commit();
        res.json({ message: 'Category updated successfully', id: Number(id), name: cleanName, type: scope });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('updateCategory error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;
        const [[cat]] = await db.query('SELECT id, name FROM bank_transaction_categories WHERE id = ?', [id]);
        if (!cat) return res.status(404).json({ error: 'Category not found' });
        if (SYSTEM_CATEGORIES.includes(cat.name)) {
            return res.status(400).json({ error: `"${cat.name}" is a protected system category and cannot be deleted.` });
        }

        const [[usage]] = await db.query(
            'SELECT COUNT(*) AS c FROM bank_ledger WHERE LOWER(Category) = LOWER(?)',
            [cat.name]
        );
        if (Number(usage?.c || 0) > 0) {
            return res.status(409).json({
                error: `Cannot delete "${cat.name}" because ${usage.c} ledger entries reference it. Rename it instead.`
            });
        }

        await db.query('DELETE FROM bank_transaction_categories WHERE id = ?', [id]);
        res.json({ message: 'Category deleted successfully' });
    } catch (err) {
        console.error('deleteCategory error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * High-level finance summary cards + Reconciliation metrics + Petty Cash replenishment alerts
 */
exports.getFinanceSummary = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [allAccounts] = await db.query(`
            SELECT
                pm.id,
                pm.name,
                pm.AccountNo,
                COALESCE(pm.AccountType, 'Bank') AS AccountType,
                COALESCE(pm.CurrentBalance, 0) AS CurrentBalance,
                COALESCE(COUNT(bl.id), 0) AS txCount,
                COALESCE(SUM(CASE WHEN bl.Flow = 'Debit' THEN bl.Amount WHEN bl.Flow = 'Credit' THEN -bl.Amount ELSE 0 END), 0) AS bookBal,
                COALESCE(SUM(CASE WHEN bl.Reconciled = 1 AND bl.Flow = 'Debit' THEN bl.Amount WHEN bl.Reconciled = 1 AND bl.Flow = 'Credit' THEN -bl.Amount ELSE 0 END), 0) AS recBal,
                COALESCE(SUM(CASE WHEN bl.Reconciled = 0 THEN 1 ELSE 0 END), 0) AS pendingCount
            FROM paymentmethod pm
            LEFT JOIN bank_ledger bl ON pm.id = bl.PaymentMethodId
            GROUP BY pm.id
        `);

        let bankTotal = 0;
        let bankCount = 0;
        let walletTotal = 0;
        let cashTotal = 0;
        let reconciledTotal = 0;
        let pendingCount = 0;
        const negativeCashAccounts = [];

        for (const a of allAccounts) {
            const type = String(a.AccountType || 'Bank').toLowerCase();
            const bal = Number(a.txCount || 0) > 0 ? parseFloat(a.bookBal || 0) : parseFloat(a.CurrentBalance || 0);
            reconciledTotal += parseFloat(a.recBal || 0);
            pendingCount += Number(a.pendingCount || 0);

            if (type.includes('wallet')) {
                walletTotal += bal;
            } else if (type.includes('cash')) {
                cashTotal += bal;
                if (bal < -0.005) {
                    negativeCashAccounts.push({
                        id: a.id,
                        name: a.name,
                        AccountNo: a.AccountNo,
                        currentBalance: bal.toFixed(2),
                        shortfall: Math.abs(bal).toFixed(2)
                    });
                }
            } else {
                bankTotal += bal;
                bankCount += 1;
            }
        }

        const totalLiquidity = bankTotal + walletTotal + cashTotal;
        const unreconciledVariance = totalLiquidity - reconciledTotal;

        const [recentTransactions] = await db.query(`
            SELECT 
                bl.*,
                pm.name AS accountName,
                pm.AccountType
            FROM bank_ledger bl
            JOIN paymentmethod pm ON bl.PaymentMethodId = pm.id
            ORDER BY
                DATE(bl.TransactionDate) DESC,
                CASE WHEN bl.TransactionType = 'Opening Balance' THEN 1 ELSE 0 END ASC,
                bl.CreatedAt DESC,
                bl.id DESC
            LIMIT 10
        `);

        res.json({
            bankTotal: bankTotal.toFixed(2),
            bankCount,
            walletTotal: walletTotal.toFixed(2),
            cashTotal: cashTotal.toFixed(2),
            totalLiquidity: totalLiquidity.toFixed(2),
            reconciledTotal: reconciledTotal.toFixed(2),
            pendingCount,
            unreconciledVariance: unreconciledVariance.toFixed(2),
            negativeCashAccounts,
            recentTransactions
        });
    } catch (err) {
        console.error('getFinanceSummary error:', err);
        res.status(500).json({ error: err.message });
    }
};

/**
 * 1-Click Sync Historical Cash Settlements into Bank Ledger (no N+1, no unpaid credit fabrication)
 */
exports.syncHistoricalRecords = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Preload existing (TransactionType, ReferenceId) keys into a Set to eliminate N+1 queries
        const [existingRows] = await connection.query('SELECT TransactionType, ReferenceId FROM bank_ledger WHERE ReferenceId IS NOT NULL');
        const existingSet = new Set(existingRows.map(r => `${r.TransactionType}::${String(r.ReferenceId)}`));
        const affectedAccounts = new Set();

        let salesSynced = 0;
        let depositsSynced = 0;
        let purchasesSynced = 0;

        // 1. Paid cash/bank Sales (exclude credit_sales and wallet-only payment methods)
        const [sales] = await connection.query(`
            SELECT s.ID, s.Date, s.TotalPrice, s.FsNumber, s.PaymentMethodId, c.name AS customerName, pm.name AS pmName
            FROM sales s
            JOIN paymentmethod pm ON s.PaymentMethodId = pm.id
            LEFT JOIN customers c ON s.CustomerId = c.id
            LEFT JOIN credit_sales cs ON cs.SalesId = s.ID
            WHERE s.PaymentMethodId IS NOT NULL
              AND s.TotalPrice > 0
              AND cs.id IS NULL
              AND LOWER(pm.name) NOT LIKE '%wallet%'
        `);
        for (const s of sales) {
            const key = `Sale::${s.ID}`;
            if (existingSet.has(key)) continue;
            const amt = parseFloat(s.TotalPrice);
            await connection.query(`
                INSERT INTO bank_ledger
                (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                VALUES (?, 'Sale', ?, ?, ?, 0, ?, 'Debit', 0, ?, 'Sales Revenue', ?)
            `, [
                s.PaymentMethodId, s.ID,
                s.FsNumber ? `Sale ${s.ID} (FS: ${s.FsNumber})` : `Sale ${s.ID}`,
                amt.toFixed(2), amt.toFixed(2),
                s.customerName || 'Walk-in Customer',
                combineDateWithCurrentTime(s.Date)
            ]);
            existingSet.add(key);
            affectedAccounts.add(Number(s.PaymentMethodId));
            salesSynced++;
        }

        // 2. Actual Sale Deposits & Credit Payments
        try {
            const [sDeps] = await connection.query(`
                SELECT sd.id, sd.DepositDate, sd.DepositAmount, sd.PaymentMethodIds, sd.ReferenceNo, c.name AS customerName
                FROM sale_deposits sd
                LEFT JOIN customers c ON sd.CustomerId = c.id
                WHERE sd.DepositAmount > 0
            `);
            for (const d of sDeps) {
                const pmId = extractFirstPmId(d.PaymentMethodIds);
                const key = `Sale Deposit::${d.id}`;
                if (!pmId || existingSet.has(key)) continue;
                const amt = parseFloat(d.DepositAmount);
                await connection.query(`
                    INSERT INTO bank_ledger
                    (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                    VALUES (?, 'Sale Deposit', ?, ?, ?, 0, ?, 'Debit', 0, ?, 'Customer Payment', ?)
                `, [
                    pmId, d.id,
                    d.ReferenceNo ? `Sale Deposit ${d.id} (Ref: ${d.ReferenceNo})` : `Sale Deposit ${d.id}`,
                    amt.toFixed(2), amt.toFixed(2),
                    d.customerName || 'Customer',
                    combineDateWithCurrentTime(d.DepositDate)
                ]);
                existingSet.add(key);
                affectedAccounts.add(pmId);
                depositsSynced++;
            }
        } catch (_) {}

        try {
            const [cPays] = await connection.query(`
                SELECT cp.id, cp.PaymentDate, cp.AmountPaid, cp.PaymentMethodId, c.name AS customerName
                FROM credit_payments cp
                JOIN credit_sales cs ON cp.CreditSaleId = cs.id
                LEFT JOIN customers c ON cs.CustomerId = c.id
                WHERE cp.PaymentMethodId IS NOT NULL AND cp.AmountPaid > 0
            `);
            for (const p of cPays) {
                const key = `Customer Payment::${p.id}`;
                if (existingSet.has(key)) continue;
                const amt = parseFloat(p.AmountPaid);
                await connection.query(`
                    INSERT INTO bank_ledger
                    (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                    VALUES (?, 'Customer Payment', ?, ?, ?, 0, ?, 'Debit', 0, ?, 'Customer Payment', ?)
                `, [
                    p.PaymentMethodId, p.id, `Credit Payment ${p.id}`,
                    amt.toFixed(2), amt.toFixed(2),
                    p.customerName || 'Customer',
                    combineDateWithCurrentTime(p.PaymentDate)
                ]);
                existingSet.add(key);
                affectedAccounts.add(Number(p.PaymentMethodId));
                depositsSynced++;
            }
        } catch (_) {}

        // 3. Paid cash/bank Purchases (exclude credit_purchases and wallet-only payments)
        const [purchases] = await connection.query(`
            SELECT p.ID, p.Date, p.TotalPrice, p.FsNumber, p.PaymentMethodId, v.name AS vendorName, pm.name AS pmName
            FROM purchase p
            JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
            LEFT JOIN vendors v ON p.VendorId = v.id
            LEFT JOIN credit_purchases cp ON cp.PurchaseId = p.ID
            WHERE p.PaymentMethodId IS NOT NULL
              AND p.TotalPrice > 0
              AND cp.id IS NULL
              AND LOWER(pm.name) NOT LIKE '%wallet%'
        `);
        for (const p of purchases) {
            const key = `Purchase::${p.ID}`;
            if (existingSet.has(key)) continue;
            const amt = parseFloat(p.TotalPrice);
            await connection.query(`
                INSERT INTO bank_ledger
                (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                VALUES (?, 'Purchase', ?, ?, 0, ?, ?, 'Credit', 0, ?, 'Inventory Purchase', ?)
            `, [
                p.PaymentMethodId, p.ID,
                p.FsNumber ? `Purchase ${p.ID} (FS: ${p.FsNumber})` : `Purchase ${p.ID}`,
                amt.toFixed(2), amt.toFixed(2),
                p.vendorName || 'Supplier',
                combineDateWithCurrentTime(p.Date)
            ]);
            existingSet.add(key);
            affectedAccounts.add(Number(p.PaymentMethodId));
            purchasesSynced++;
        }

        // 4. Actual Purchase Deposits (AP payments)
        try {
            const [pDeps] = await connection.query(`
                SELECT pd.id, pd.DepositDate, pd.DepositAmount, pd.PaymentMethodIds, pd.ReferenceNo, v.name AS vendorName
                FROM purchase_deposits pd
                LEFT JOIN vendors v ON pd.VendorId = v.id
                WHERE pd.DepositAmount > 0
            `);
            for (const d of pDeps) {
                const pmId = extractFirstPmId(d.PaymentMethodIds);
                const key = `Purchase Deposit::${d.id}`;
                if (!pmId || existingSet.has(key)) continue;
                const amt = parseFloat(d.DepositAmount);
                await connection.query(`
                    INSERT INTO bank_ledger
                    (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, Category, TransactionDate)
                    VALUES (?, 'Purchase Deposit', ?, ?, 0, ?, ?, 'Credit', 0, ?, 'Vendor Payment', ?)
                `, [
                    pmId, d.id,
                    d.ReferenceNo ? `Purchase Deposit ${d.id} (Ref: ${d.ReferenceNo})` : `Purchase Deposit ${d.id}`,
                    amt.toFixed(2), amt.toFixed(2),
                    d.vendorName || 'Supplier',
                    combineDateWithCurrentTime(d.DepositDate)
                ]);
                existingSet.add(key);
                affectedAccounts.add(pmId);
                depositsSynced++;
            }
        } catch (_) {}

        // Recalculate all accounts cleanly
        const [allAccs] = await connection.query('SELECT id FROM paymentmethod ORDER BY id ASC');
        for (const acc of allAccs) {
            await recalculateBankLedger(connection, acc.id, { enforceNonNegative: false });
        }

        await connection.commit();
        res.json({
            message: `Synced ${salesSynced} paid sales, ${purchasesSynced} paid purchases, and ${depositsSynced} cash deposits; all ledgers recalculated.`,
            salesSynced,
            purchasesSynced,
            depositsSynced
        });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('syncHistoricalRecords error:', err);
        res.status(500).json({ error: err.message });
    } finally {
        if (connection) connection.release();
    }
};
