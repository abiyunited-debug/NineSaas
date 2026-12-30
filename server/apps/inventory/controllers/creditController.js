const db = require('../config/db');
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

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

const nextId = async (connection, table, prefix) => {
    const [rows] = await connection.query(
        `SELECT MAX(CAST(SUBSTRING(id, ?) AS UNSIGNED)) AS maxId FROM \`${table}\``,
        [prefix.length + 1]
    );
    return `${prefix}${(rows[0].maxId || 0) + 1}`;
};

const updateCreditStatus = async (connection, creditId) => {
    const [[credit]] = await connection.query(
        'SELECT TotalAmount, AmountPaid FROM credit_sales WHERE id = ?', [creditId]
    );
    const remaining = parseFloat(credit.TotalAmount) - parseFloat(credit.AmountPaid);
    const safeRemaining = Math.max(0, remaining);
    let status = 'Unpaid';
    if (parseFloat(credit.AmountPaid) > 0) status = safeRemaining <= 0 ? 'Settled' : 'Partial';

    await connection.query(
        'UPDATE credit_sales SET RemainingAmount = ?, Status = ? WHERE id = ?',
        [safeRemaining.toFixed(2), status, creditId]
    );
    return { remaining: safeRemaining, status };
};

// Recalculates and upserts the customer_wallet_balance summary row for a customer
const syncWalletBalance = async (connection, customerId) => {
    const [[totals]] = await connection.query(`
        SELECT
            COALESCE(SUM(DepositAmount), 0)    AS totalDeposited,
            COALESCE(SUM(UsedAmount), 0)       AS totalUsed,
            COALESCE(SUM(AvailableBalance), 0) AS availableBalance
        FROM customer_wallet
        WHERE CustomerId = ?
    `, [customerId]);

    await connection.query(`
        INSERT INTO customer_wallet_balance (CustomerId, TotalDeposited, TotalUsed, AvailableBalance)
        VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            TotalDeposited   = VALUES(TotalDeposited),
            TotalUsed        = VALUES(TotalUsed),
            AvailableBalance = VALUES(AvailableBalance),
            UpdatedAt        = NOW()
    `, [
        customerId,
        parseFloat(totals.totalDeposited).toFixed(2),
        parseFloat(totals.totalUsed).toFixed(2),
        parseFloat(totals.availableBalance).toFixed(2)
    ]);
};

// ─────────────────────────────────────────────
// CREDIT SALES
// ─────────────────────────────────────────────

exports.getCreditSales = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT cs.*,
                   s.Date as SaleDate, s.FsNumber, s.RefNumber,
                   c.name as customerName, c.phone1 as customerPhone
            FROM credit_sales cs
            LEFT JOIN sales s ON cs.SalesId = s.ID
            LEFT JOIN customers c ON cs.CustomerId = c.id
            ORDER BY cs.CreatedAt DESC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getCreditSaleById = async (req, res) => {
    try {
        const [[credit]] = await db.query(`
            SELECT cs.*,
                   s.Date as SaleDate, s.FsNumber, s.RefNumber, s.TotalPrice as SaleTotalPrice,
                   c.name as customerName, c.phone1 as customerPhone
            FROM credit_sales cs
            LEFT JOIN sales s ON cs.SalesId = s.ID
            LEFT JOIN customers c ON cs.CustomerId = c.id
            WHERE cs.id = ?
        `, [req.params.id]);

        if (!credit) return res.status(404).json({ error: 'Credit sale not found' });

        const [payments] = await db.query(`
            SELECT cp.*, pm.name as paymentMethodName
            FROM credit_payments cp
            LEFT JOIN paymentmethod pm ON cp.PaymentMethodId = pm.id
            WHERE cp.CreditSaleId = ?
            ORDER BY cp.PaymentDate ASC
        `, [req.params.id]);

        const [deposits] = await db.query(`
            SELECT sd.*, c.name as customerName
            FROM sale_deposits sd
            LEFT JOIN customers c ON sd.CustomerId = c.id
            WHERE sd.AppliedToCreditId = ?
            ORDER BY sd.DepositDate ASC
        `, [req.params.id]);

        const [walletApps] = await db.query(`
            SELECT wa.*, cw.BankName, cw.ReferenceNo,
                   c.name as customerName
            FROM wallet_applications wa
            LEFT JOIN customer_wallet cw ON wa.WalletId = cw.id
            LEFT JOIN customers c ON cw.CustomerId = c.id
            WHERE wa.CreditSaleId = ?
            ORDER BY wa.AppliedAt ASC
        `, [req.params.id]);

        res.json({ ...credit, payments, deposits, walletApplications: walletApps });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createCreditSale = async (req, res) => {
    let connection;
    try {
        const { SalesId, CustomerId, Notes } = req.body;
        if (!SalesId) return res.status(400).json({ error: 'SalesId is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Prevent duplicates
        const [existing] = await connection.query('SELECT id FROM credit_sales WHERE SalesId = ?', [SalesId]);
        if (existing.length > 0) {
            await connection.rollback();
            return res.status(409).json({ error: 'Credit sale already exists for this sale', creditId: existing[0].id });
        }

        // Get sale total
        const [[sale]] = await connection.query('SELECT TotalPrice, CustomerId FROM sales WHERE ID = ?', [SalesId]);
        if (!sale) throw new Error(`Sale ${SalesId} not found`);

        const totalAmount = parseFloat(sale.TotalPrice) || 0;
        const customerId = CustomerId || sale.CustomerId;

        const creditId = await nextId(connection, 'credit_sales', 'CRD-');

        await connection.query(`
            INSERT INTO credit_sales (id, SalesId, CustomerId, TotalAmount, AmountPaid, RemainingAmount, Status, Notes)
            VALUES (?, ?, ?, ?, 0, ?, 'Unpaid', ?)
        `, [creditId, SalesId, customerId || null, totalAmount, totalAmount, Notes || null]);

        // Auto-apply any existing sale_deposits for this SalesId
        const [pendingDeposits] = await connection.query(`
            SELECT * FROM sale_deposits WHERE SalesId = ? AND AppliedToCreditId IS NULL
        `, [SalesId]);

        let appliedSum = 0;
        for (const dep of pendingDeposits) {
            const depositAmt = parseFloat(dep.DepositAmount);
            appliedSum += depositAmt;
            await connection.query(
                'UPDATE sale_deposits SET AppliedToCreditId = ? WHERE id = ?',
                [creditId, dep.id]
            );
        }

        if (appliedSum > 0) {
            await connection.query(
                'UPDATE credit_sales SET AmountPaid = ? WHERE id = ?',
                [Math.min(appliedSum, totalAmount).toFixed(2), creditId]
            );
            await updateCreditStatus(connection, creditId);
        }

        await connection.commit();
        res.status(201).json({ message: 'Credit sale created', creditId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─────────────────────────────────────────────
// CREDIT PAYMENTS
// ─────────────────────────────────────────────

exports.addCreditPayment = async (req, res) => {
    let connection;
    try {
        const { AmountPaid, PaymentDate, PaymentMethodId, Notes } = req.body;
        const creditId = req.params.id;

        if (!AmountPaid || parseFloat(AmountPaid) <= 0)
            return res.status(400).json({ error: 'AmountPaid must be greater than 0' });
        if (!PaymentDate)
            return res.status(400).json({ error: 'PaymentDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[credit]] = await connection.query(
            'SELECT RemainingAmount, Status, CustomerId FROM credit_sales WHERE id = ? FOR UPDATE', [creditId]
        );
        if (!credit) throw new Error('Credit sale not found');
        if (credit.Status === 'Settled') throw new Error('This credit sale is already fully settled');

        const amount = Math.min(parseFloat(AmountPaid), parseFloat(credit.RemainingAmount));

        const payId = await nextId(connection, 'credit_payments', 'CPY-');
        await connection.query(`
            INSERT INTO credit_payments (id, CreditSaleId, AmountPaid, PaymentDate, PaymentMethodId, Notes)
            VALUES (?, ?, ?, ?, ?, ?)
        `, [payId, creditId, amount.toFixed(2), PaymentDate, PaymentMethodId || null, Notes || null]);

        await connection.query(
            'UPDATE credit_sales SET AmountPaid = AmountPaid + ? WHERE id = ?',
            [amount.toFixed(2), creditId]
        );
        const updated = await updateCreditStatus(connection, creditId);

        if (credit.CustomerId) {
            await recordCustomerLedgerEntry(connection, {
                CustomerId: credit.CustomerId,
                TransactionType: 'Credit Payment',
                ReferenceId: payId,
                Detail: Notes ? `Ref: ${Notes}` : 'Credit payment',
                Amount: amount,
                Flow: 'Credit',
                TransactionDate: combineDateWithCurrentTime(PaymentDate)
            });
        }

        if (PaymentMethodId) {
            let custName = 'Customer';
            if (credit.CustomerId) {
                const [[c]] = await connection.query('SELECT name FROM customers WHERE id = ?', [credit.CustomerId]);
                if (c) custName = c.name;
            }
            await recordBankLedgerEntry(connection, {
                PaymentMethodId,
                TransactionType: 'Customer Payment',
                ReferenceId: payId,
                Description: `Credit payment for ${creditId}${Notes ? ' - ' + Notes : ''}`,
                Amount: amount,
                DebitAmount: amount,
                CreditAmount: 0,
                Flow: 'Debit',
                CounterpartyName: custName,
                Category: 'Credit Collection',
                UserId: req.user?.id || null,
                TransactionDate: combineDateWithCurrentTime(PaymentDate)
            });
        }

        await connection.commit();
        res.status(201).json({ message: 'Payment recorded', paymentId: payId, ...updated });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteCreditPayment = async (req, res) => {
    let connection;
    try {
        const { id: creditId, payId } = req.params;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[payment]] = await connection.query(
            'SELECT AmountPaid FROM credit_payments WHERE id = ? AND CreditSaleId = ?', [payId, creditId]
        );
        if (!payment) throw new Error('Payment not found');

        const [[credit]] = await connection.query(
            'SELECT CustomerId FROM credit_sales WHERE id = ?', [creditId]
        );

        await connection.query('DELETE FROM credit_payments WHERE id = ?', [payId]);
        await connection.query(
            'UPDATE credit_sales SET AmountPaid = GREATEST(0, AmountPaid - ?) WHERE id = ?',
            [parseFloat(payment.AmountPaid), creditId]
        );
        await updateCreditStatus(connection, creditId);

        if (credit && credit.CustomerId) {
            await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Credit Payment"', [payId]);
            await recalculateCustomerLedger(connection, credit.CustomerId);
        }

        // Delete from bank_ledger and recalculate
        const [oldBank] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Customer Payment"', [payId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Customer Payment"', [payId]);
        for (const ob of oldBank) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        await connection.commit();
        res.json({ message: 'Payment deleted and balance reversed' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─────────────────────────────────────────────
// SALE DEPOSITS
// ─────────────────────────────────────────────

exports.getSaleDeposits = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT sd.*, c.name as customerName, cs.Status as creditStatus
            FROM sale_deposits sd
            LEFT JOIN customers c ON sd.CustomerId = c.id
            LEFT JOIN credit_sales cs ON sd.AppliedToCreditId = cs.id
            WHERE sd.SalesId = ?
            ORDER BY sd.DepositDate DESC
        `, [req.params.saleId]);

        // Enrich with payment method names
        const [pms] = await db.query('SELECT id, name FROM paymentmethod');
        const pmMap = Object.fromEntries(pms.map(p => [String(p.id), p.name]));
        const enriched = rows.map(r => ({
            ...r,
            PaymentMethodNames: r.PaymentMethodIds
                ? (Array.isArray(r.PaymentMethodIds) ? r.PaymentMethodIds : JSON.parse(r.PaymentMethodIds || '[]'))
                    .map(id => pmMap[String(id)] || id).join(', ')
                : (r.BankName || null)
        }));
        res.json(enriched);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getAllSaleDeposits = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT sd.*, c.name as customerName, cs.Status as creditStatus
            FROM sale_deposits sd
            LEFT JOIN customers c ON sd.CustomerId = c.id
            LEFT JOIN credit_sales cs ON sd.AppliedToCreditId = cs.id
            ORDER BY sd.CreatedAt DESC
        `);
        const [pms] = await db.query('SELECT id, name FROM paymentmethod');
        const pmMap = Object.fromEntries(pms.map(p => [String(p.id), p.name]));
        const enriched = rows.map(r => ({
            ...r,
            PaymentMethodNames: r.PaymentMethodIds
                ? (Array.isArray(r.PaymentMethodIds) ? r.PaymentMethodIds : JSON.parse(r.PaymentMethodIds || '[]'))
                    .map(id => pmMap[String(id)] || id).join(', ')
                : (r.BankName || null)
        }));
        res.json(enriched);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.addSaleDeposit = async (req, res) => {
    let connection;
    try {
        const { SalesId, CustomerId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!SalesId) return res.status(400).json({ error: 'SalesId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Get sale and its optional credit record
        const [[sale]] = await connection.query('SELECT ID, CustomerId from sales WHERE ID = ?', [SalesId]);
        if (!sale) throw new Error(`Sale ${SalesId} not found`);

        const custId = CustomerId || sale.CustomerId;
        const depId = await nextId(connection, 'sale_deposits', 'SDP-');
        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);

        // Check if this sale has a credit record (row-locked to prevent concurrent over-application)
        const [[credit]] = await connection.query(
            'SELECT id, RemainingAmount, Status FROM credit_sales WHERE SalesId = ? FOR UPDATE', [SalesId]
        );

        let appliedCreditId = null;
        let appliedAmount = amount;
        let overflowAmount = 0;

        if (credit && credit.Status !== 'Settled') {
            const remaining = parseFloat(credit.RemainingAmount);
            if (amount > remaining) {
                appliedAmount = remaining;
                overflowAmount = amount - remaining;
            }
            if (appliedAmount > 0) {
                appliedCreditId = credit.id;
                await connection.query(
                    'UPDATE credit_sales SET AmountPaid = AmountPaid + ? WHERE id = ?',
                    [appliedAmount.toFixed(2), credit.id]
                );
                await updateCreditStatus(connection, credit.id);
            }
        } else if (credit && credit.Status === 'Settled') {
            // Already settled, entire deposit is overflow
            overflowAmount = amount;
            appliedAmount = 0;
        }

        const depDateObj = combineDateWithCurrentTime(DepositDate);

        // Save sale deposit with exact AppliedAmount
        await connection.query(`
            INSERT INTO sale_deposits (id, SalesId, CustomerId, DepositAmount, AppliedAmount, AppliedToCreditId, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
            VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)
        `, [depId, SalesId, custId || null, amount.toFixed(2), appliedAmount.toFixed(2), appliedCreditId, JSON.stringify(pmIds), ReferenceNo || null, depDateObj, Notes || null]);

        // If there's overflow, deposit the remaining excess to the customer's wallet linked via SourceDepositId
        let walId = null;
        if (overflowAmount > 0 && custId) {
            walId = await nextId(connection, 'customer_wallet', 'WAL-');
            await connection.query(`
                INSERT INTO customer_wallet (id, CustomerId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes, SourceDepositId)
                VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?, ?)
            `, [
                walId,
                custId,
                overflowAmount.toFixed(2),
                overflowAmount.toFixed(2),
                JSON.stringify(pmIds),
                ReferenceNo || null,
                depDateObj,
                `Auto-wallet overflow from excess deposit on Sale ${SalesId}`,
                depId
            ]);

            await syncWalletBalance(connection, custId);

            await recordCustomerLedgerEntry(connection, {
                CustomerId: custId,
                TransactionType: 'Wallet Deposit',
                ReferenceId: walId,
                Detail: `Auto-overflow on sale ${SalesId} (${depId})`,
                Amount: overflowAmount,
                Flow: 'Info',
                TransactionDate: depDateObj
            });
        }

        if (custId && amount > 0) {
            await recordCustomerLedgerEntry(connection, {
                CustomerId: custId,
                TransactionType: 'Sale Deposit',
                ReferenceId: depId,
                Detail: (ReferenceNo || '') + (Notes ? ` ${Notes}` : ''),
                Amount: amount,
                Flow: 'Credit',
                TransactionDate: depDateObj
            });
        }

        if (pmIds.length > 0 && pmIds[0]) {
            let custName = 'Customer';
            if (custId) {
                const [[c]] = await connection.query('SELECT name FROM customers WHERE id = ?', [custId]);
                if (c) custName = c.name;
            }
            await recordBankLedgerEntry(connection, {
                PaymentMethodId: pmIds[0],
                TransactionType: 'Customer Payment',
                ReferenceId: depId,
                Description: `Sale deposit on ${SalesId}${ReferenceNo ? ' - ' + ReferenceNo : ''}`,
                Amount: amount,
                DebitAmount: amount,
                CreditAmount: 0,
                Flow: 'Debit',
                CounterpartyName: custName,
                CounterpartyAccount: ReferenceNo || null,
                Category: 'Credit Collection',
                UserId: req.user?.id || null,
                TransactionDate: depDateObj
            });
        }

        await connection.commit();
        res.status(201).json({
            message: overflowAmount > 0 ? `Sale deposit recorded. Excess of ${overflowAmount.toFixed(2)} ETB moved to customer wallet.` : 'Sale deposit recorded',
            depositId: depId,
            appliedToCredit: appliedCreditId !== null,
            overflowAmount
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateSaleDeposit = async (req, res) => {
    let connection;
    try {
        const { depId } = req.params;
        const { SalesId, CustomerId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!SalesId) return res.status(400).json({ error: 'SalesId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. Get existing deposit (row-locked)
        const [[oldDep]] = await connection.query('SELECT * FROM sale_deposits WHERE id = ? FOR UPDATE', [depId]);
        if (!oldDep) throw new Error('Deposit record not found');

        // 2. Check linked overflow wallet rows BEFORE mutating — block if already spent
        const [linkedWallets] = await connection.query(
            `SELECT id, UsedAmount FROM customer_wallet
             WHERE SourceDepositId = ?
                OR (SourceDepositId IS NULL AND CustomerId = ? AND Notes LIKE ? AND DepositDate = ?)
             FOR UPDATE`,
            [depId, oldDep.CustomerId, `%Auto-wallet overflow%on Sale ${oldDep.SalesId}%`, oldDep.DepositDate]
        );
        if (linkedWallets.some(w => parseFloat(w.UsedAmount || 0) > 0)) {
            await connection.rollback();
            return res.status(400).json({ error: 'Cannot edit deposit: its overflow wallet funds have already been spent.' });
        }

        // 3. Revert old credit payment allocation using exact AppliedAmount
        if (oldDep.AppliedToCreditId) {
            const [[oldCredit]] = await connection.query('SELECT TotalAmount, AmountPaid FROM credit_sales WHERE id = ? FOR UPDATE', [oldDep.AppliedToCreditId]);
            if (oldCredit) {
                const prevApplied = oldDep.AppliedAmount !== null && oldDep.AppliedAmount !== undefined
                    ? parseFloat(oldDep.AppliedAmount)
                    : parseFloat(oldDep.DepositAmount);
                const toSubtract = Math.min(prevApplied, parseFloat(oldCredit.AmountPaid));
                await connection.query(
                    'UPDATE credit_sales SET AmountPaid = GREATEST(0, AmountPaid - ?) WHERE id = ?',
                    [toSubtract.toFixed(2), oldDep.AppliedToCreditId]
                );
                await updateCreditStatus(connection, oldDep.AppliedToCreditId);
            }
        }

        // 4. Delete old overflow wallet rows and their ledger rows
        for (const lw of linkedWallets) {
            await connection.query('DELETE FROM customer_wallet WHERE id = ?', [lw.id]);
            await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [lw.id]);
        }
        await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Sale Deposit"', [depId]);

        const [oldBankRows] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Customer Payment"', [depId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Customer Payment"', [depId]);
        for (const ob of oldBankRows) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        // 5. Calculate new allocation
        const [[sale]] = await connection.query('SELECT ID, CustomerId from sales WHERE ID = ?', [SalesId]);
        if (!sale) throw new Error(`Sale ${SalesId} not found`);

        const custId = CustomerId || sale.CustomerId;
        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);
        const depDateObj = combineDateWithCurrentTime(DepositDate);

        const [[credit]] = await connection.query(
            'SELECT id, RemainingAmount, Status FROM credit_sales WHERE SalesId = ? FOR UPDATE', [SalesId]
        );

        let appliedCreditId = null;
        let appliedAmount = amount;
        let overflowAmount = 0;

        if (credit && credit.Status !== 'Settled') {
            const remaining = parseFloat(credit.RemainingAmount);
            if (amount > remaining) {
                appliedAmount = remaining;
                overflowAmount = amount - remaining;
            }
            if (appliedAmount > 0) {
                appliedCreditId = credit.id;
                await connection.query(
                    'UPDATE credit_sales SET AmountPaid = AmountPaid + ? WHERE id = ?',
                    [appliedAmount.toFixed(2), credit.id]
                );
                await updateCreditStatus(connection, credit.id);
            }
        } else if (credit && credit.Status === 'Settled') {
            overflowAmount = amount;
            appliedAmount = 0;
        }

        // 6. Update deposit record with AppliedAmount
        await connection.query(`
            UPDATE sale_deposits 
            SET SalesId = ?, CustomerId = ?, DepositAmount = ?, AppliedAmount = ?, AppliedToCreditId = ?, BankName = NULL, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?, Notes = ?
            WHERE id = ?
        `, [SalesId, custId || null, amount.toFixed(2), appliedAmount.toFixed(2), appliedCreditId, JSON.stringify(pmIds), ReferenceNo || null, depDateObj, Notes || null, depId]);

        // 7. Record new overflow & ledger rows
        if (overflowAmount > 0 && custId) {
            const walId = await nextId(connection, 'customer_wallet', 'WAL-');
            await connection.query(`
                INSERT INTO customer_wallet (id, CustomerId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes, SourceDepositId)
                VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?, ?)
            `, [
                walId,
                custId,
                overflowAmount.toFixed(2),
                overflowAmount.toFixed(2),
                JSON.stringify(pmIds),
                ReferenceNo || null,
                depDateObj,
                `Auto-wallet overflow from excess deposit on Sale ${SalesId}`,
                depId
            ]);
            await recordCustomerLedgerEntry(connection, {
                CustomerId: custId,
                TransactionType: 'Wallet Deposit',
                ReferenceId: walId,
                Detail: `Auto-overflow on sale ${SalesId} (${depId})`,
                Amount: overflowAmount,
                Flow: 'Info',
                TransactionDate: depDateObj
            });
        }

        if (custId && amount > 0) {
            await recordCustomerLedgerEntry(connection, {
                CustomerId: custId,
                TransactionType: 'Sale Deposit',
                ReferenceId: depId,
                Detail: (ReferenceNo || '') + (Notes ? ` ${Notes}` : ''),
                Amount: amount,
                Flow: 'Credit',
                TransactionDate: depDateObj
            });
            await recalculateCustomerLedger(connection, custId);
            await syncWalletBalance(connection, custId);
        }
        if (oldDep.CustomerId && String(oldDep.CustomerId) !== String(custId || '')) {
            await recalculateCustomerLedger(connection, oldDep.CustomerId);
            await syncWalletBalance(connection, oldDep.CustomerId);
        }

        if (pmIds.length > 0 && pmIds[0]) {
            let custName = 'Customer';
            if (custId) {
                const [[c]] = await connection.query('SELECT name FROM customers WHERE id = ?', [custId]);
                if (c) custName = c.name;
            }
            await recordBankLedgerEntry(connection, {
                PaymentMethodId: pmIds[0],
                TransactionType: 'Customer Payment',
                ReferenceId: depId,
                Description: `Sale deposit on ${SalesId}${ReferenceNo ? ' - ' + ReferenceNo : ''}`,
                Amount: amount,
                DebitAmount: amount,
                CreditAmount: 0,
                Flow: 'Debit',
                CounterpartyName: custName,
                CounterpartyAccount: ReferenceNo || null,
                Category: 'Credit Collection',
                UserId: req.user?.id || null,
                TransactionDate: depDateObj
            });
            await recalculateBankLedger(connection, pmIds[0]);
        }

        await connection.commit();
        res.json({ message: 'Sale deposit updated successfully', overflowAmount });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteSaleDeposit = async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[dep]] = await connection.query(
            'SELECT * FROM sale_deposits WHERE id = ? FOR UPDATE', [req.params.depId]
        );
        if (!dep) throw new Error('Deposit not found');

        // Guard against deleting a deposit whose overflow wallet funds were already spent
        const [linkedWallets] = await connection.query(
            `SELECT id, UsedAmount FROM customer_wallet
             WHERE SourceDepositId = ?
                OR (SourceDepositId IS NULL AND CustomerId = ? AND Notes LIKE ? AND DepositDate = ?)
             FOR UPDATE`,
            [dep.id, dep.CustomerId, `%Auto-wallet overflow%on Sale ${dep.SalesId}%`, dep.DepositDate]
        );
        if (linkedWallets.some(w => parseFloat(w.UsedAmount || 0) > 0)) {
            await connection.rollback();
            return res.status(400).json({ error: 'Cannot void deposit: its overflow wallet funds have already been applied to another invoice.' });
        }

        // Reverse exact credit application (AppliedAmount, not blind DepositAmount)
        if (dep.AppliedToCreditId) {
            const appliedToReverse = dep.AppliedAmount !== null && dep.AppliedAmount !== undefined
                ? parseFloat(dep.AppliedAmount)
                : parseFloat(dep.DepositAmount);
            await connection.query(
                'UPDATE credit_sales SET AmountPaid = GREATEST(0, AmountPaid - ?) WHERE id = ?',
                [appliedToReverse.toFixed(2), dep.AppliedToCreditId]
            );
            await updateCreditStatus(connection, dep.AppliedToCreditId);
        }

        for (const lw of linkedWallets) {
            await connection.query('DELETE FROM customer_wallet WHERE id = ?', [lw.id]);
            await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [lw.id]);
        }

        await connection.query('DELETE FROM sale_deposits WHERE id = ?', [req.params.depId]);

        const [oldBankRows] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Customer Payment"', [req.params.depId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Customer Payment"', [req.params.depId]);
        for (const ob of oldBankRows) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        if (dep.CustomerId) {
            await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Sale Deposit"', [req.params.depId]);
            await recalculateCustomerLedger(connection, dep.CustomerId);
            await syncWalletBalance(connection, dep.CustomerId);
        }

        await connection.commit();
        res.json({ message: 'Sale deposit deleted and balance reversed' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─────────────────────────────────────────────
// CUSTOMER WALLET
// ─────────────────────────────────────────────

exports.getWallet = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT cw.*, c.name as customerName
            FROM customer_wallet cw
            LEFT JOIN customers c ON cw.CustomerId = c.id
            ORDER BY cw.CreatedAt DESC
        `);
        const [pms] = await db.query('SELECT id, name FROM paymentmethod');
        const pmMap = Object.fromEntries(pms.map(p => [String(p.id), p.name]));
        const enriched = rows.map(r => ({
            ...r,
            PaymentMethodNames: r.PaymentMethodIds
                ? (Array.isArray(r.PaymentMethodIds) ? r.PaymentMethodIds : JSON.parse(r.PaymentMethodIds || '[]'))
                    .map(id => pmMap[String(id)] || id).join(', ')
                : (r.BankName || null)
        }));
        res.json(enriched);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getWalletByCustomer = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT cw.*, c.name as customerName
            FROM customer_wallet cw
            LEFT JOIN customers c ON cw.CustomerId = c.id
            WHERE cw.CustomerId = ?
            ORDER BY cw.CreatedAt DESC
        `, [req.params.customerId]);

        const [pms] = await db.query('SELECT id, name FROM paymentmethod');
        const pmMap = Object.fromEntries(pms.map(p => [String(p.id), p.name]));
        const enriched = rows.map(r => ({
            ...r,
            PaymentMethodNames: r.PaymentMethodIds
                ? (Array.isArray(r.PaymentMethodIds) ? r.PaymentMethodIds : JSON.parse(r.PaymentMethodIds || '[]'))
                    .map(id => pmMap[String(id)] || id).join(', ')
                : (r.BankName || null)
        }));

        const totalAvailable = enriched.reduce((sum, r) => sum + parseFloat(r.AvailableBalance || 0), 0);
        res.json({ deposits: enriched, totalAvailable });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.addWalletDeposit = async (req, res) => {
    let connection;
    try {
        const { CustomerId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!CustomerId) return res.status(400).json({ error: 'CustomerId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const walId = await nextId(connection, 'customer_wallet', 'WAL-');
        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);

        await connection.query(`
            INSERT INTO customer_wallet (id, CustomerId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
            VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?)
        `, [walId, CustomerId, amount.toFixed(2), amount.toFixed(2), JSON.stringify(pmIds), ReferenceNo || null, combineDateWithCurrentTime(DepositDate), Notes || null]);

        await syncWalletBalance(connection, CustomerId);

        await recordCustomerLedgerEntry(connection, {
            CustomerId,
            TransactionType: 'Wallet Deposit',
            ReferenceId: walId,
            Detail: (ReferenceNo || '') + (Notes ? ` ${Notes}` : ''),
            Amount: amount,
            Flow: 'Credit',
            TransactionDate: combineDateWithCurrentTime(DepositDate)
        });

        await connection.commit();
        res.status(201).json({ message: 'Wallet deposit recorded', walletId: walId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateWalletDeposit = async (req, res) => {
    let connection;
    try {
        const { walId } = req.params;
        const { CustomerId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!CustomerId) return res.status(400).json({ error: 'CustomerId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[wallet]] = await connection.query('SELECT * FROM customer_wallet WHERE id = ?', [walId]);
        if (!wallet) throw new Error('Wallet deposit not found');

        // Verify it hasn't been spent
        if (parseFloat(wallet.UsedAmount) > 0) {
            throw new Error('This wallet deposit cannot be edited because some or all of it has already been applied/used.');
        }

        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);

        await connection.query(`
            UPDATE customer_wallet
            SET CustomerId = ?, DepositAmount = ?, AvailableBalance = ?, BankName = NULL, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?, Notes = ?
            WHERE id = ?
        `, [CustomerId, amount.toFixed(2), amount.toFixed(2), JSON.stringify(pmIds), ReferenceNo || null, combineDateWithCurrentTime(DepositDate), Notes || null, walId]);

        await syncWalletBalance(connection, CustomerId);
        await connection.commit();
        res.json({ message: 'Wallet deposit updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.applyWalletToCredit = async (req, res) => {
    let connection;
    try {
        const { CreditSaleId, AmountToApply } = req.body;
        const walId = req.params.walId;

        if (!CreditSaleId || !AmountToApply)
            return res.status(400).json({ error: 'CreditSaleId and AmountToApply are required' });

        const amount = parseFloat(AmountToApply);
        if (amount <= 0) return res.status(400).json({ error: 'AmountToApply must be greater than 0' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[wallet]] = await connection.query(
            'SELECT * FROM customer_wallet WHERE id = ? FOR UPDATE', [walId]
        );
        if (!wallet) throw new Error('Wallet deposit not found');
        if (parseFloat(wallet.AvailableBalance) < amount)
            throw new Error(`Insufficient wallet balance. Available: ${wallet.AvailableBalance}`);

        const [[credit]] = await connection.query(
            'SELECT * FROM credit_sales WHERE id = ? FOR UPDATE', [CreditSaleId]
        );
        if (!credit) throw new Error('Credit sale not found');
        if (credit.Status === 'Settled') throw new Error('Credit sale is already settled');
        if (parseFloat(credit.RemainingAmount) < amount)
            throw new Error(`Amount exceeds remaining credit balance of ${credit.RemainingAmount}`);

        // Insert application record
        await connection.query(`
            INSERT INTO wallet_applications (WalletId, CreditSaleId, AmountApplied)
            VALUES (?, ?, ?)
        `, [walId, CreditSaleId, amount.toFixed(2)]);

        // Update wallet
        await connection.query(
            'UPDATE customer_wallet SET UsedAmount = UsedAmount + ?, AvailableBalance = GREATEST(0, AvailableBalance - ?) WHERE id = ?',
            [amount.toFixed(2), amount.toFixed(2), walId]
        );

        // Update credit
        await connection.query(
            'UPDATE credit_sales SET AmountPaid = AmountPaid + ? WHERE id = ?',
            [amount.toFixed(2), CreditSaleId]
        );
        const updated = await updateCreditStatus(connection, CreditSaleId);

        // Sync wallet balance summary
        await syncWalletBalance(connection, wallet.CustomerId);

        // Record physical ledger entry
        await recordCustomerLedgerEntry(connection, {
            CustomerId: wallet.CustomerId,
            TransactionType: 'Wallet Applied',
            ReferenceId: String(CreditSaleId),
            Detail: `Applied to Credit: ${CreditSaleId}`,
            Amount: amount,
            Flow: 'Info',
            TransactionDate: new Date()
        });

        await connection.commit();
        res.json({ message: 'Wallet applied to credit sale', ...updated });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.applyBalanceToCredit = async (req, res) => {
    let connection;
    try {
        const { CustomerId, CreditSaleId, AmountToApply } = req.body;
        if (!CustomerId || !CreditSaleId || !AmountToApply) {
            return res.status(400).json({ error: 'CustomerId, CreditSaleId, and AmountToApply are required' });
        }

        const amount = parseFloat(AmountToApply);
        if (amount <= 0) return res.status(400).json({ error: 'AmountToApply must be greater than 0' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[credit]] = await connection.query(
            'SELECT * FROM credit_sales WHERE id = ? FOR UPDATE', [CreditSaleId]
        );
        if (!credit) throw new Error('Credit sale not found');
        if (credit.Status === 'Settled') throw new Error('Credit sale is already settled');
        if (parseFloat(credit.RemainingAmount) < amount) {
            throw new Error(`Amount exceeds remaining credit balance of ${credit.RemainingAmount}`);
        }

        // Fetch wallet deposits with available balance, ordered by oldest first (FIFO, row-locked)
        const [wallets] = await connection.query(
            'SELECT * FROM customer_wallet WHERE CustomerId = ? AND AvailableBalance > 0 ORDER BY DepositDate ASC, CreatedAt ASC FOR UPDATE',
            [CustomerId]
        );

        let remainingToApply = amount;
        
        for (const wallet of wallets) {
            if (remainingToApply <= 0) break;

            const available = parseFloat(wallet.AvailableBalance);
            const applyFromThis = Math.min(available, remainingToApply);

            // Insert application record
            await connection.query(`
                INSERT INTO wallet_applications (WalletId, CreditSaleId, AmountApplied)
                VALUES (?, ?, ?)
            `, [wallet.id, CreditSaleId, applyFromThis.toFixed(2)]);

            // Update this specific wallet
            await connection.query(
                'UPDATE customer_wallet SET UsedAmount = UsedAmount + ?, AvailableBalance = GREATEST(0, AvailableBalance - ?) WHERE id = ?',
                [applyFromThis.toFixed(2), applyFromThis.toFixed(2), wallet.id]
            );

            remainingToApply -= applyFromThis;
        }

        if (remainingToApply > 0.001) {
            throw new Error('Failed to apply full amount due to a wallet data mismatch. Please contact support.');
        }

        // Update credit
        await connection.query(
            'UPDATE credit_sales SET AmountPaid = AmountPaid + ? WHERE id = ?',
            [amount.toFixed(2), CreditSaleId]
        );
        const updated = await updateCreditStatus(connection, CreditSaleId);

        // Sync overall balance
        await syncWalletBalance(connection, CustomerId);

        // Record physical ledger entry
        await recordCustomerLedgerEntry(connection, {
            CustomerId,
            TransactionType: 'Wallet Applied',
            ReferenceId: String(CreditSaleId),
            Detail: `Applied to Credit: ${CreditSaleId}`,
            Amount: amount,
            Flow: 'Info',
            TransactionDate: new Date()
        });

        await connection.commit();
        res.json({ message: 'Wallet balance applied to credit sale', ...updated });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteWalletDeposit = async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[wallet]] = await connection.query(
            'SELECT * FROM customer_wallet WHERE id = ? FOR UPDATE', [req.params.walId]
        );
        if (!wallet) throw new Error('Wallet deposit not found');

        // Check if it has been applied
        const [apps] = await connection.query(
            'SELECT * FROM wallet_applications WHERE WalletId = ?', [req.params.walId]
        );
        if (apps.length > 0) {
            throw new Error('Cannot delete: this deposit has already been applied to credit sales. Delete the applications first.');
        }

        await connection.query('DELETE FROM customer_wallet WHERE id = ?', [req.params.walId]);

        // Sync wallet balance summary after deletion
        await syncWalletBalance(connection, wallet.CustomerId);

        await connection.query('DELETE FROM customer_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [req.params.walId]);
        await recalculateCustomerLedger(connection, wallet.CustomerId);

        await connection.commit();
        res.json({ message: 'Wallet deposit deleted' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// ─────────────────────────────────────────────
// SUMMARY STATS
// ─────────────────────────────────────────────

exports.getCreditSummary = async (req, res) => {
    try {
        const [[outstanding]] = await db.query(`
            SELECT 
                COUNT(*) as totalCount,
                SUM(CASE WHEN Status != 'Settled' THEN 1 ELSE 0 END) as unsettledCount,
                SUM(CASE WHEN Status != 'Settled' THEN RemainingAmount ELSE 0 END) as totalOutstanding,
                SUM(AmountPaid) as totalCollected
            FROM credit_sales
        `);

        const [[walletTotal]] = await db.query(`
            SELECT SUM(AvailableBalance) as totalWalletAvailable FROM customer_wallet
        `);

        const [[depositTotal]] = await db.query(`
            SELECT SUM(DepositAmount) as totalSaleDeposits FROM sale_deposits
        `);

        res.json({
            totalCount: outstanding.totalCount || 0,
            unsettledCount: outstanding.unsettledCount || 0,
            totalOutstanding: parseFloat(outstanding.totalOutstanding || 0).toFixed(2),
            totalCollected: parseFloat(outstanding.totalCollected || 0).toFixed(2),
            totalWalletAvailable: parseFloat(walletTotal.totalWalletAvailable || 0).toFixed(2),
            totalSaleDeposits: parseFloat(depositTotal.totalSaleDeposits || 0).toFixed(2)
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getCustomerLedger = async (req, res) => {
    try {
        const { customerId } = req.params;
        const { startDate, endDate } = req.query;

        // 1. Fetch Summary Stats (using SourceDepositId IS NULL to exclude auto-overflow double counts)
        const [[stats]] = await db.query(`
            SELECT 
                (SELECT COALESCE(SUM(TotalPrice), 0) FROM sales WHERE CustomerId = ?) as totalPurchased,
                (SELECT COALESCE(SUM(DepositAmount), 0) FROM sale_deposits WHERE CustomerId = ?) as saleDeposits,
                (SELECT COALESCE(SUM(DepositAmount), 0) FROM customer_wallet WHERE CustomerId = ? AND SourceDepositId IS NULL AND (Notes IS NULL OR Notes NOT LIKE '%Auto-wallet overflow%')) as standaloneWalletDeposits,
                (SELECT COALESCE(SUM(cp.AmountPaid), 0) FROM credit_payments cp JOIN credit_sales cs ON cp.CreditSaleId = cs.id WHERE cs.CustomerId = ?) as directPayments,
                (SELECT COALESCE(SUM(RemainingAmount), 0) FROM credit_sales WHERE CustomerId = ? AND Status != 'Settled') as creditBalance,
                (SELECT COALESCE(SUM(AvailableBalance), 0) FROM customer_wallet WHERE CustomerId = ?) as walletBalance
        `, [customerId, customerId, customerId, customerId, customerId, customerId]);

        const totalPurchased = parseFloat(stats.totalPurchased || 0);
        const totalDeposited = parseFloat(stats.saleDeposits || 0) + parseFloat(stats.standaloneWalletDeposits || 0) + parseFloat(stats.directPayments || 0);
        const netBalance = totalPurchased - totalDeposited;

        // 2. Compute Opening Balance strictly before startDate (if provided)
        let openingBalance = 0;
        if (startDate) {
            const [[openRow]] = await db.query(`
                SELECT RunningBalance
                FROM customer_ledger
                WHERE CustomerId = ? AND TransactionDate < ?
                ORDER BY TransactionDate DESC, id DESC
                LIMIT 1
            `, [customerId, `${startDate} 00:00:00`]);
            openingBalance = openRow ? parseFloat(openRow.RunningBalance || 0) : 0;
        }

        // 3. Read directly from physical customer_ledger table (optionally filtered to [startDate, endDate])
        let ledgerSql = `
            SELECT 
                id,
                TransactionType as type,
                ReferenceId as refId,
                Detail as detail,
                DebitAmount as debitAmount,
                CreditAmount as creditAmount,
                Amount as amount,
                Flow as flow,
                RunningBalance as runningBalance,
                TransactionDate as rawDate,
                DATE_FORMAT(TransactionDate, '%Y-%m-%d %H:%i:%s') as dateTime,
                DATE_FORMAT(TransactionDate, '%Y-%m-%d') as date
            FROM customer_ledger
            WHERE CustomerId = ?
        `;
        const ledgerParams = [customerId];
        if (startDate) {
            ledgerSql += ' AND TransactionDate >= ?';
            ledgerParams.push(`${startDate} 00:00:00`);
        }
        if (endDate) {
            ledgerSql += ' AND TransactionDate <= ?';
            ledgerParams.push(`${endDate} 23:59:59`);
        }
        ledgerSql += ' ORDER BY TransactionDate ASC, id ASC';

        const [ledgerRows] = await db.query(ledgerSql, ledgerParams);

        res.json({
            summary: {
                totalPurchased: totalPurchased.toFixed(2),
                totalDeposited: totalDeposited.toFixed(2),
                netBalance: netBalance.toFixed(2),
                creditBalance: parseFloat(stats.creditBalance || 0).toFixed(2),
                walletBalance: parseFloat(stats.walletBalance || 0).toFixed(2)
            },
            openingBalance: openingBalance.toFixed(2),
            ledger: ledgerRows
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.rebuildCustomerLedger = async (req, res) => {
    let connection;
    try {
        const { customerId } = req.params;
        if (!customerId) return res.status(400).json({ error: 'customerId is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        await connection.query('DELETE FROM customer_ledger WHERE CustomerId = ?', [customerId]);

        const [salesRows] = await connection.query(
            'SELECT ID, TotalPrice, Date, FsNumber, RefNumber FROM sales WHERE CustomerId = ? ORDER BY Date ASC',
            [customerId]
        );
        const [depRows] = await connection.query(
            'SELECT id, SalesId, DepositAmount, DepositDate, ReferenceNo, Notes FROM sale_deposits WHERE CustomerId = ? ORDER BY DepositDate ASC',
            [customerId]
        );
        const [cpRows] = await connection.query(`
            SELECT cp.id, cp.CreditSaleId, cp.AmountPaid, cp.PaymentDate, cp.Notes
            FROM credit_payments cp
            JOIN credit_sales cs ON cp.CreditSaleId = cs.id
            WHERE cs.CustomerId = ?
            ORDER BY cp.PaymentDate ASC
        `, [customerId]);
        const [walRows] = await connection.query(
            'SELECT id, DepositAmount, DepositDate, ReferenceNo, Notes, SourceDepositId FROM customer_wallet WHERE CustomerId = ? ORDER BY DepositDate ASC',
            [customerId]
        );
        const [waRows] = await connection.query(`
            SELECT wa.id, wa.WalletId, wa.CreditSaleId, wa.AmountApplied, wa.AppliedAt
            FROM wallet_applications wa
            JOIN customer_wallet cw ON wa.WalletId = cw.id
            WHERE cw.CustomerId = ?
            ORDER BY wa.AppliedAt ASC
        `, [customerId]);

        const events = [
            ...salesRows.map(s => ({
                TransactionType: 'Sale',
                ReferenceId: s.ID,
                Detail: s.FsNumber ? `FS #${s.FsNumber}` : (s.RefNumber ? `Ref: ${s.RefNumber}` : `Sale ${s.ID}`),
                Amount: parseFloat(s.TotalPrice) || 0,
                Flow: 'Debit',
                TransactionDate: s.Date || new Date()
            })),
            ...depRows.map(d => ({
                TransactionType: 'Sale Deposit',
                ReferenceId: d.id,
                Detail: (d.ReferenceNo || `Sale ${d.SalesId}`) + (d.Notes ? ` - ${d.Notes}` : ''),
                Amount: parseFloat(d.DepositAmount) || 0,
                Flow: 'Credit',
                TransactionDate: d.DepositDate || new Date()
            })),
            ...cpRows.map(cp => ({
                TransactionType: 'Credit Payment',
                ReferenceId: cp.id,
                Detail: cp.Notes ? `Ref: ${cp.Notes}` : `Payment on ${cp.CreditSaleId}`,
                Amount: parseFloat(cp.AmountPaid) || 0,
                Flow: 'Credit',
                TransactionDate: cp.PaymentDate || new Date()
            })),
            ...walRows.map(w => {
                const isOverflow = Boolean(w.SourceDepositId) || /Auto-wallet overflow/i.test(w.Notes || '');
                return {
                    TransactionType: 'Wallet Deposit',
                    ReferenceId: w.id,
                    Detail: w.Notes || w.ReferenceNo || 'Wallet top-up',
                    Amount: parseFloat(w.DepositAmount) || 0,
                    Flow: isOverflow ? 'Info' : 'Credit',
                    TransactionDate: w.DepositDate || new Date()
                };
            }),
            ...waRows.map(wa => ({
                TransactionType: 'Wallet Applied',
                ReferenceId: String(wa.CreditSaleId),
                Detail: `Applied from ${wa.WalletId} to ${wa.CreditSaleId}`,
                Amount: parseFloat(wa.AmountApplied) || 0,
                Flow: 'Info',
                TransactionDate: wa.AppliedAt || new Date()
            }))
        ];

        events.sort((a, b) => new Date(a.TransactionDate) - new Date(b.TransactionDate));

        for (const ev of events) {
            await recordCustomerLedgerEntry(connection, { CustomerId: customerId, ...ev });
        }

        const finalBalance = await recalculateCustomerLedger(connection, customerId);
        await syncWalletBalance(connection, customerId);

        await connection.commit();
        res.json({ message: 'Customer ledger rebuilt successfully', entriesCount: events.length, runningBalance: finalBalance });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getCustomerBalances = async (req, res) => {
    try {
        const query = `
            SELECT 
                p.id,
                p.name,
                p.tin,
                p.phone1,
                COALESCE((SELECT SUM(TotalPrice) FROM sales WHERE CustomerId = p.id), 0) as totalPurchased,
                COALESCE((SELECT SUM(RemainingAmount) FROM credit_sales WHERE CustomerId = p.id AND Status != 'Settled'), 0) as creditBalance,
                COALESCE((SELECT COUNT(*) FROM credit_sales WHERE CustomerId = p.id AND Status != 'Settled' AND RemainingAmount > 0), 0) as openCreditsCount,
                COALESCE((SELECT MAX(DATEDIFF(NOW(), CreatedAt)) FROM credit_sales WHERE CustomerId = p.id AND Status != 'Settled' AND RemainingAmount > 0), 0) as oldestCreditDays,
                COALESCE((SELECT SUM(DepositAmount) FROM sale_deposits WHERE CustomerId = p.id), 0) as saleDeposits,
                COALESCE((SELECT SUM(DepositAmount) FROM customer_wallet WHERE CustomerId = p.id AND SourceDepositId IS NULL AND (Notes IS NULL OR Notes NOT LIKE '%Auto-wallet overflow%')), 0) as standaloneWalletDeposits,
                COALESCE((SELECT SUM(cp.AmountPaid) FROM credit_payments cp JOIN credit_sales cs ON cp.CreditSaleId = cs.id WHERE cs.CustomerId = p.id), 0) as directPayments,
                COALESCE((SELECT SUM(AvailableBalance) FROM customer_wallet WHERE CustomerId = p.id), 0) as walletBalance
            FROM customers p
            ORDER BY p.name ASC
        `;
        const [rows] = await db.query(query);
        
        const formatted = rows.map(r => {
            const purchased = parseFloat(r.totalPurchased || 0);
            const deposited = parseFloat(r.saleDeposits || 0) + parseFloat(r.standaloneWalletDeposits || 0) + parseFloat(r.directPayments || 0);
            const net = purchased - deposited;
            return {
                id: r.id,
                name: r.name,
                tin: r.tin || '',
                phone1: r.phone1 || '',
                totalPurchased: purchased.toFixed(2),
                creditBalance: parseFloat(r.creditBalance || 0).toFixed(2),
                openCreditsCount: Number(r.openCreditsCount || 0),
                oldestCreditDays: Number(r.oldestCreditDays || 0),
                totalSaleDeposits: parseFloat(r.saleDeposits || 0).toFixed(2),
                walletBalance: parseFloat(r.walletBalance || 0).toFixed(2),
                totalDeposited: deposited.toFixed(2),
                totalDeposits: deposited.toFixed(2),
                netBalance: net.toFixed(2)
            };
        });
        
        res.json(formatted);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─────────────────────────────────────────────
// WALLET BALANCE SUMMARY (per-customer running total)
// ─────────────────────────────────────────────

exports.getWalletBalanceSummary = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                wb.CustomerId,
                c.name        AS customerName,
                c.tin         AS customerTin,
                wb.TotalDeposited,
                wb.TotalUsed,
                wb.AvailableBalance,
                wb.UpdatedAt
            FROM customer_wallet_balance wb
            LEFT JOIN customers c ON wb.CustomerId = c.id
            ORDER BY c.name ASC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
