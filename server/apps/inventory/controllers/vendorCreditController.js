const db = require('../config/db');
const { recordVendorLedgerEntry, recalculateVendorLedger, recordBankLedgerEntry, recalculateBankLedger } = require('../helpers/ledgerHelper');

const combineDateWithCurrentTime = (dateStr) => {
    if (!dateStr) return new Date();
    if (String(dateStr).includes('T') || String(dateStr).includes(':')) {
        return new Date(dateStr);
    }
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    return new Date(`${dateStr}T${timeStr}`);
};

const nextId = async (connection, table, prefix) => {
    const [rows] = await connection.query(
        `SELECT MAX(CAST(SUBSTRING(id, ?) AS UNSIGNED)) AS maxId FROM \`${table}\``,
        [prefix.length + 1]
    );
    return `${prefix}${(rows[0].maxId || 0) + 1}`;
};

const updateCreditStatus = async (connection, creditId) => {
    const [[credit]] = await connection.query(
        'SELECT TotalAmount, AmountPaid FROM credit_purchases WHERE id = ?', [creditId]
    );
    const remaining = parseFloat(credit.TotalAmount) - parseFloat(credit.AmountPaid);
    const safeRemaining = Math.max(0, remaining);
    let status = 'Unpaid';
    if (parseFloat(credit.AmountPaid) > 0) status = safeRemaining <= 0 ? 'Settled' : 'Partial';

    await connection.query(
        'UPDATE credit_purchases SET RemainingAmount = ?, Status = ? WHERE id = ?',
        [safeRemaining.toFixed(2), status, creditId]
    );
};

const syncWalletBalance = async (connection, vendorId) => {
    const [[totals]] = await connection.query(`
        SELECT
            COALESCE(SUM(DepositAmount), 0)    AS totalDeposited,
            COALESCE(SUM(UsedAmount), 0)       AS totalUsed,
            COALESCE(SUM(AvailableBalance), 0) AS availableBalance
        FROM vendor_wallet WHERE VendorId = ?
    `, [vendorId]);

    await connection.query(`
        INSERT INTO vendor_wallet_balance (VendorId, TotalDeposited, TotalUsed, AvailableBalance)
        VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            TotalDeposited   = VALUES(TotalDeposited),
            TotalUsed        = VALUES(TotalUsed),
            AvailableBalance = VALUES(AvailableBalance),
            UpdatedAt        = NOW()
    `, [vendorId, parseFloat(totals.totalDeposited).toFixed(2), parseFloat(totals.totalUsed).toFixed(2), parseFloat(totals.availableBalance).toFixed(2)]);
};

exports.getVendorBalances = async (req, res) => {
    try {
        const query = `
            SELECT 
                v.id,
                v.name,
                v.tin,
                v.phone1,
                COALESCE((SELECT SUM(TotalPrice) FROM purchase WHERE VendorId = v.id), 0) as totalPurchased,
                COALESCE((SELECT SUM(RemainingAmount) FROM credit_purchases WHERE VendorId = v.id AND Status != 'Settled'), 0) as creditBalance,
                COALESCE((SELECT COUNT(*) FROM credit_purchases WHERE VendorId = v.id AND Status != 'Settled'), 0) as openCreditsCount,
                COALESCE((SELECT MAX(DATEDIFF(NOW(), CreatedAt)) FROM credit_purchases WHERE VendorId = v.id AND Status != 'Settled'), 0) as oldestCreditDays,
                COALESCE((SELECT SUM(DepositAmount) FROM purchase_deposits WHERE VendorId = v.id), 0) as purchaseDeposits,
                COALESCE((SELECT SUM(DepositAmount) FROM vendor_wallet WHERE VendorId = v.id AND SourceDepositId IS NULL AND (Notes IS NULL OR Notes NOT LIKE '%Auto-wallet overflow%')), 0) as standaloneWalletDeposits,
                COALESCE((SELECT SUM(AvailableBalance) FROM vendor_wallet WHERE VendorId = v.id), 0) as walletBalance
            FROM vendors v
            ORDER BY v.name ASC
        `;
        const [rows] = await db.query(query);

        const formatted = rows.map(r => {
            const purchased = parseFloat(r.totalPurchased || 0);
            const deposited = parseFloat(r.purchaseDeposits || 0) + parseFloat(r.standaloneWalletDeposits || 0);
            const net = purchased - deposited;
            return {
                id: r.id,
                name: r.name,
                tin: r.tin || 'N/A',
                phone1: r.phone1 || '',
                totalPurchased: purchased.toFixed(2),
                creditBalance: parseFloat(r.creditBalance || 0).toFixed(2),
                openCreditsCount: Number(r.openCreditsCount || 0),
                oldestCreditDays: Math.max(0, Number(r.oldestCreditDays || 0)),
                totalPurchaseDeposits: parseFloat(r.purchaseDeposits || 0).toFixed(2),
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

exports.getVendorLedger = async (req, res) => {
    try {
        const { vendorId } = req.params;
        const { startDate, endDate } = req.query;

        // Fetch vendor summary
        const [[summaryRow]] = await db.query(`
            SELECT 
                (SELECT COALESCE(SUM(TotalPrice), 0) FROM purchase WHERE VendorId = ?) as totalPurchased,
                (SELECT COALESCE(SUM(DepositAmount), 0) FROM purchase_deposits WHERE VendorId = ?) as purchaseDeposits,
                (SELECT COALESCE(SUM(DepositAmount), 0) FROM vendor_wallet WHERE VendorId = ? AND SourceDepositId IS NULL AND (Notes IS NULL OR Notes NOT LIKE '%Auto-wallet overflow%')) as standaloneWalletDeposits,
                (SELECT COALESCE(SUM(RemainingAmount), 0) FROM credit_purchases WHERE VendorId = ? AND Status != 'Settled') as creditBalance,
                (SELECT COALESCE(SUM(AvailableBalance), 0) FROM vendor_wallet WHERE VendorId = ?) as walletBalance
        `, [vendorId, vendorId, vendorId, vendorId, vendorId]);

        const totalPurchased = parseFloat(summaryRow?.totalPurchased || 0);
        const totalDeposited = parseFloat(summaryRow?.purchaseDeposits || 0) + parseFloat(summaryRow?.standaloneWalletDeposits || 0);
        const netBalance = totalPurchased - totalDeposited;

        // Compute Opening Balance if startDate is supplied
        let openingBalance = 0;
        if (startDate) {
            const [[prevRow]] = await db.query(`
                SELECT RunningBalance
                FROM vendor_ledger
                WHERE VendorId = ? AND DATE(TransactionDate) < ?
                ORDER BY TransactionDate DESC, id DESC
                LIMIT 1
            `, [vendorId, startDate]);
            openingBalance = prevRow ? parseFloat(prevRow.RunningBalance || 0) : 0;
        }

        const whereParts = ['VendorId = ?'];
        const params = [vendorId];
        if (startDate) {
            whereParts.push('DATE(TransactionDate) >= ?');
            params.push(startDate);
        }
        if (endDate) {
            whereParts.push('DATE(TransactionDate) <= ?');
            params.push(endDate);
        }

        // Read directly from physical vendor_ledger table
        const [ledgerRows] = await db.query(`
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
            FROM vendor_ledger
            WHERE ${whereParts.join(' AND ')}
            ORDER BY TransactionDate ASC, id ASC
        `, params);

        const closingBalance = ledgerRows.length > 0
            ? parseFloat(ledgerRows[ledgerRows.length - 1].runningBalance || 0)
            : openingBalance;

        res.json({
            summary: {
                totalPurchased: totalPurchased.toFixed(2),
                totalDeposited: totalDeposited.toFixed(2),
                netBalance: netBalance.toFixed(2),
                creditBalance: parseFloat(summaryRow?.creditBalance || 0).toFixed(2),
                walletBalance: parseFloat(summaryRow?.walletBalance || 0).toFixed(2)
            },
            openingBalance: openingBalance.toFixed(2),
            closingBalance: closingBalance.toFixed(2),
            ledger: ledgerRows,
            entries: ledgerRows
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.rebuildVendorLedger = async (req, res) => {
    let connection;
    try {
        const { vendorId } = req.params;
        connection = await db.getConnection();
        await connection.beginTransaction();

        await connection.query('DELETE FROM vendor_ledger WHERE VendorId = ?', [vendorId]);

        const [purchases] = await connection.query(`
            SELECT p.ID, p.Date, p.TotalPrice, p.FsNumber, pm.name as pmName
            FROM purchase p
            LEFT JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
            WHERE p.VendorId = ?
            ORDER BY p.Date ASC, p.ID ASC
        `, [vendorId]);

        const [credits] = await connection.query(
            'SELECT id, PurchaseId, TotalAmount, CreatedAt FROM credit_purchases WHERE VendorId = ? ORDER BY CreatedAt ASC, id ASC',
            [vendorId]
        );

        const [deposits] = await connection.query(
            'SELECT id, PurchaseId, DepositAmount, ReferenceNo, Notes, DepositDate FROM purchase_deposits WHERE VendorId = ? ORDER BY DepositDate ASC, id ASC',
            [vendorId]
        );

        const [wallets] = await connection.query(
            'SELECT id, DepositAmount, ReferenceNo, Notes, SourceDepositId, DepositDate FROM vendor_wallet WHERE VendorId = ? ORDER BY DepositDate ASC, id ASC',
            [vendorId]
        );

        const [walletApps] = await connection.query(`
            SELECT vwa.id, vwa.CreditPurchaseId, vwa.AmountApplied, vwa.AppliedAt, cp.PurchaseId
            FROM vendor_wallet_applications vwa
            JOIN credit_purchases cp ON vwa.CreditPurchaseId = cp.id
            WHERE cp.VendorId = ?
            ORDER BY vwa.AppliedAt ASC, vwa.id ASC
        `, [vendorId]);

        const events = [];
        for (const p of purchases) {
            events.push({
                date: new Date(p.Date),
                order: 1,
                type: 'Purchase',
                refId: p.ID,
                detail: `${p.FsNumber || 'Invoice'} (Mode: ${p.pmName || 'N/A'})`,
                amount: parseFloat(p.TotalPrice || 0),
                flow: 'Debit'
            });
        }
        for (const c of credits) {
            events.push({
                date: new Date(c.CreatedAt),
                order: 2,
                type: 'Credit Created',
                refId: c.id,
                detail: `Linked to Purchase: ${c.PurchaseId}`,
                amount: parseFloat(c.TotalAmount || 0),
                flow: 'Info'
            });
        }
        for (const d of deposits) {
            events.push({
                date: new Date(d.DepositDate),
                order: 3,
                type: 'Purchase Deposit',
                refId: d.id,
                detail: (d.ReferenceNo || '') + (d.Notes ? ` ${d.Notes}` : ''),
                amount: parseFloat(d.DepositAmount || 0),
                flow: 'Credit'
            });
        }
        for (const w of wallets) {
            const isOverflow = Boolean(w.SourceDepositId) || (w.Notes && w.Notes.includes('Auto-wallet overflow')) || (w.Notes && w.Notes.includes('Overpayment'));
            events.push({
                date: new Date(w.DepositDate),
                order: 4,
                type: 'Wallet Deposit',
                refId: w.id,
                detail: (w.ReferenceNo || '') + (w.Notes ? ` ${w.Notes}` : ''),
                amount: parseFloat(w.DepositAmount || 0),
                flow: isOverflow ? 'Info' : 'Credit'
            });
        }
        for (const wa of walletApps) {
            events.push({
                date: new Date(wa.AppliedAt),
                order: 5,
                type: 'Wallet Applied',
                refId: String(wa.CreditPurchaseId),
                detail: `Applied to Purchase: ${wa.PurchaseId}`,
                amount: parseFloat(wa.AmountApplied || 0),
                flow: 'Info'
            });
        }

        events.sort((a, b) => (a.date.getTime() - b.date.getTime()) || (a.order - b.order));

        let runningBal = 0;
        for (const ev of events) {
            const amt = parseFloat(ev.amount || 0);
            let debit = 0;
            let credit = 0;
            if (ev.flow === 'Debit') { debit = amt; runningBal += amt; }
            else if (ev.flow === 'Credit') { credit = amt; runningBal -= amt; }
            await connection.query(`
                INSERT INTO vendor_ledger
                (VendorId, TransactionType, ReferenceId, Detail, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, TransactionDate)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [vendorId, ev.type, String(ev.refId), ev.detail || '', debit.toFixed(2), credit.toFixed(2), amt.toFixed(2), ev.flow, runningBal.toFixed(2), ev.date]);
        }

        await recalculateVendorLedger(connection, vendorId);
        await syncWalletBalance(connection, vendorId);

        await connection.commit();
        res.json({ message: 'Vendor ledger rebuilt successfully', entriesCount: events.length, closingBalance: runningBal.toFixed(2) });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.addPurchaseDeposit = async (req, res) => {
    let connection;
    try {
        const { PurchaseId, VendorId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!PurchaseId) return res.status(400).json({ error: 'PurchaseId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Verify purchase exists
        const [[purchase]] = await connection.query('SELECT VendorId FROM purchase WHERE ID = ?', [PurchaseId]);
        if (!purchase) throw new Error('Purchase not found');

        const custId = VendorId || purchase.VendorId;
        const depId = await nextId(connection, 'purchase_deposits', 'PUD-');
        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);

        // Check if there is an open credit record for this purchase (locked)
        const [[credit]] = await connection.query(
            'SELECT * FROM credit_purchases WHERE PurchaseId = ? AND Status != "Settled" FOR UPDATE',
            [PurchaseId]
        );

        let appliedAmount = amount;
        let overflowAmount = 0;
        let appliedCreditId = null;

        if (credit && credit.Status !== 'Settled') {
            const remaining = parseFloat(credit.RemainingAmount);
            if (amount > remaining) {
                appliedAmount = remaining;
                overflowAmount = amount - remaining;
            }
            if (appliedAmount > 0) {
                appliedCreditId = credit.id;
                await connection.query(
                    'UPDATE credit_purchases SET AmountPaid = AmountPaid + ? WHERE id = ?',
                    [appliedAmount.toFixed(2), credit.id]
                );
                await updateCreditStatus(connection, credit.id);
            }
        } else {
            // No credit or already settled
            overflowAmount = amount;
            appliedAmount = 0;
        }

        // Save purchase deposit
        await connection.query(`
            INSERT INTO purchase_deposits (id, PurchaseId, VendorId, DepositAmount, AppliedAmount, AppliedToCreditId, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
            VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)
        `, [depId, PurchaseId, custId || null, amount.toFixed(2), appliedCreditId ? appliedAmount.toFixed(2) : null, appliedCreditId, JSON.stringify(pmIds), ReferenceNo || null, combineDateWithCurrentTime(DepositDate), Notes || null]);

        // Overflow to wallet (linked via SourceDepositId)
        let walId = null;
        if (overflowAmount > 0 && custId) {
            walId = await nextId(connection, 'vendor_wallet', 'VWL-');
            await connection.query(`
                INSERT INTO vendor_wallet (id, VendorId, DepositAmount, UsedAmount, AvailableBalance, SourceDepositId, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, 0, ?, ?, NULL, ?, ?, ?, ?)
            `, [
                walId,
                custId,
                overflowAmount.toFixed(2),
                overflowAmount.toFixed(2),
                depId,
                JSON.stringify(pmIds),
                ReferenceNo || null,
                combineDateWithCurrentTime(DepositDate),
                `Auto-wallet overflow from excess deposit on Purchase ${PurchaseId}`
            ]);
            await syncWalletBalance(connection, custId);

            await recordVendorLedgerEntry(connection, {
                VendorId: custId,
                TransactionType: 'Wallet Deposit',
                ReferenceId: walId,
                Detail: `Auto-overflow on purchase ${PurchaseId}`,
                Amount: overflowAmount,
                Flow: 'Info',
                TransactionDate: combineDateWithCurrentTime(DepositDate)
            });
        }

        if (custId && amount > 0) {
            await recordVendorLedgerEntry(connection, {
                VendorId: custId,
                TransactionType: 'Purchase Deposit',
                ReferenceId: depId,
                Detail: (ReferenceNo || '') + (Notes ? ` ${Notes}` : ''),
                Amount: amount,
                Flow: 'Credit',
                TransactionDate: combineDateWithCurrentTime(DepositDate)
            });
        }

        if (pmIds && pmIds.length > 0 && amount > 0) {
            let venName = 'Supplier';
            if (custId) {
                const [[v]] = await connection.query('SELECT name FROM vendors WHERE id = ?', [custId]);
                if (v) venName = v.name;
            }
            await recordBankLedgerEntry(connection, {
                PaymentMethodId: pmIds[0],
                TransactionType: 'Vendor Payment',
                ReferenceId: depId,
                Description: `Payment to ${venName} for Purchase ${PurchaseId}${Notes ? ' - ' + Notes : ''}`,
                Amount: amount,
                DebitAmount: 0,
                CreditAmount: amount,
                Flow: 'Credit',
                CounterpartyName: venName,
                CounterpartyAccount: ReferenceNo || null,
                Category: 'Vendor Payment',
                UserId: req.user?.id || null,
                TransactionDate: combineDateWithCurrentTime(DepositDate)
            });
        }

        await connection.commit();
        res.status(201).json({ message: 'Purchase deposit recorded successfully', depositId: depId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updatePurchaseDeposit = async (req, res) => {
    let connection;
    try {
        const { depId } = req.params;
        const { PurchaseId, VendorId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!PurchaseId) return res.status(400).json({ error: 'PurchaseId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[oldDep]] = await connection.query('SELECT * FROM purchase_deposits WHERE id = ? FOR UPDATE', [depId]);
        if (!oldDep) throw new Error('Deposit not found');

        // Check linked overflow wallet rows before reversing (block if already spent)
        const [oldOverflows] = await connection.query(
            'SELECT id, UsedAmount FROM vendor_wallet WHERE SourceDepositId = ? OR (SourceDepositId IS NULL AND VendorId = ? AND Notes LIKE ? AND DepositDate = ?) FOR UPDATE',
            [depId, oldDep.VendorId, `%Auto-wallet overflow%on Purchase ${oldDep.PurchaseId}%`, oldDep.DepositDate]
        );
        for (const ov of oldOverflows) {
            if (parseFloat(ov.UsedAmount || 0) > 0) {
                await connection.rollback();
                return res.status(400).json({ error: `Cannot edit deposit because its overflow wallet credit (${ov.id}) has already been used.` });
            }
        }

        // Reverse old credit impact using exact AppliedAmount
        if (oldDep.AppliedToCreditId) {
            await connection.query('SELECT id FROM credit_purchases WHERE id = ? FOR UPDATE', [oldDep.AppliedToCreditId]);
            const oldApplied = oldDep.AppliedAmount !== null && oldDep.AppliedAmount !== undefined
                ? parseFloat(oldDep.AppliedAmount)
                : parseFloat(oldDep.DepositAmount);
            await connection.query(
                'UPDATE credit_purchases SET AmountPaid = GREATEST(0, AmountPaid - ?) WHERE id = ?',
                [oldApplied.toFixed(2), oldDep.AppliedToCreditId]
            );
            await updateCreditStatus(connection, oldDep.AppliedToCreditId);
        }

        // Delete old auto-wallet overflow and its ledger row
        for (const ov of oldOverflows) {
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [ov.id]);
            await connection.query('DELETE FROM vendor_wallet WHERE id = ?', [ov.id]);
        }
        if (oldDep.VendorId) await syncWalletBalance(connection, oldDep.VendorId);

        // Delete old vendor_ledger & bank_ledger rows for this deposit
        await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase Deposit"', [depId]);
        const [oldBankRows] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Vendor Payment"', [depId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Vendor Payment"', [depId]);
        for (const ob of oldBankRows) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        // Apply new credit impact
        const [[purchase]] = await connection.query('SELECT VendorId FROM purchase WHERE ID = ?', [PurchaseId]);
        const custId = VendorId || purchase.VendorId;
        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);
        const txDate = combineDateWithCurrentTime(DepositDate);

        const [[credit]] = await connection.query(
            'SELECT * FROM credit_purchases WHERE PurchaseId = ? AND Status != "Settled" FOR UPDATE',
            [PurchaseId]
        );

        let appliedAmount = amount;
        let overflowAmount = 0;
        let appliedCreditId = null;

        if (credit && credit.Status !== 'Settled') {
            const remaining = parseFloat(credit.RemainingAmount);
            if (amount > remaining) {
                appliedAmount = remaining;
                overflowAmount = amount - remaining;
            }
            if (appliedAmount > 0) {
                appliedCreditId = credit.id;
                await connection.query(
                    'UPDATE credit_purchases SET AmountPaid = AmountPaid + ? WHERE id = ?',
                    [appliedAmount.toFixed(2), credit.id]
                );
                await updateCreditStatus(connection, credit.id);
            }
        } else {
            overflowAmount = amount;
            appliedAmount = 0;
        }

        // Update deposit record
        await connection.query(`
            UPDATE purchase_deposits 
            SET PurchaseId = ?, VendorId = ?, DepositAmount = ?, AppliedAmount = ?, AppliedToCreditId = ?, BankName = NULL, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?, Notes = ?
            WHERE id = ?
        `, [PurchaseId, custId || null, amount.toFixed(2), appliedCreditId ? appliedAmount.toFixed(2) : null, appliedCreditId, JSON.stringify(pmIds), ReferenceNo || null, txDate, Notes || null, depId]);

        // Record new overflow if applicable
        if (overflowAmount > 0 && custId) {
            const walId = await nextId(connection, 'vendor_wallet', 'VWL-');
            await connection.query(`
                INSERT INTO vendor_wallet (id, VendorId, DepositAmount, UsedAmount, AvailableBalance, SourceDepositId, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, 0, ?, ?, NULL, ?, ?, ?, ?)
            `, [
                walId,
                custId,
                overflowAmount.toFixed(2),
                overflowAmount.toFixed(2),
                depId,
                JSON.stringify(pmIds),
                ReferenceNo || null,
                txDate,
                `Auto-wallet overflow from excess deposit on Purchase ${PurchaseId}`
            ]);
            await syncWalletBalance(connection, custId);

            await recordVendorLedgerEntry(connection, {
                VendorId: custId,
                TransactionType: 'Wallet Deposit',
                ReferenceId: walId,
                Detail: `Auto-overflow on purchase ${PurchaseId}`,
                Amount: overflowAmount,
                Flow: 'Info',
                TransactionDate: txDate
            });
        }

        if (custId && amount > 0) {
            await recordVendorLedgerEntry(connection, {
                VendorId: custId,
                TransactionType: 'Purchase Deposit',
                ReferenceId: depId,
                Detail: (ReferenceNo || '') + (Notes ? ` ${Notes}` : ''),
                Amount: amount,
                Flow: 'Credit',
                TransactionDate: txDate
            });
            await recalculateVendorLedger(connection, custId);
        }
        if (oldDep.VendorId && oldDep.VendorId !== custId) {
            await recalculateVendorLedger(connection, oldDep.VendorId);
        }

        if (pmIds && pmIds.length > 0 && amount > 0) {
            let venName = 'Supplier';
            if (custId) {
                const [[v]] = await connection.query('SELECT name FROM vendors WHERE id = ?', [custId]);
                if (v) venName = v.name;
            }
            await recordBankLedgerEntry(connection, {
                PaymentMethodId: pmIds[0],
                TransactionType: 'Vendor Payment',
                ReferenceId: depId,
                Description: `Payment to ${venName} for Purchase ${PurchaseId}${Notes ? ' - ' + Notes : ''}`,
                Amount: amount,
                DebitAmount: 0,
                CreditAmount: amount,
                Flow: 'Credit',
                CounterpartyName: venName,
                CounterpartyAccount: ReferenceNo || null,
                Category: 'Vendor Payment',
                UserId: req.user?.id || null,
                TransactionDate: txDate
            });
        }

        await connection.commit();
        res.json({ message: 'Purchase deposit updated successfully', overflowAmount });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deletePurchaseDeposit = async (req, res) => {
    let connection;
    try {
        const { depId } = req.params;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[dep]] = await connection.query('SELECT * FROM purchase_deposits WHERE id = ? FOR UPDATE', [depId]);
        if (!dep) throw new Error('Deposit not found');

        // Check linked overflow wallet rows (block if already spent)
        const [linkedOverflows] = await connection.query(
            'SELECT id, UsedAmount FROM vendor_wallet WHERE SourceDepositId = ? OR (SourceDepositId IS NULL AND VendorId = ? AND Notes LIKE ? AND DepositDate = ?) FOR UPDATE',
            [depId, dep.VendorId, `%Auto-wallet overflow%on Purchase ${dep.PurchaseId}%`, dep.DepositDate]
        );
        for (const ov of linkedOverflows) {
            if (parseFloat(ov.UsedAmount || 0) > 0) {
                await connection.rollback();
                return res.status(400).json({ error: `Cannot void deposit because its overflow wallet credit (${ov.id}) has already been used.` });
            }
        }

        // Reverse credit impact using exact AppliedAmount
        if (dep.AppliedToCreditId) {
            await connection.query('SELECT id FROM credit_purchases WHERE id = ? FOR UPDATE', [dep.AppliedToCreditId]);
            const appliedAmt = dep.AppliedAmount !== null && dep.AppliedAmount !== undefined
                ? parseFloat(dep.AppliedAmount)
                : parseFloat(dep.DepositAmount);
            await connection.query(
                'UPDATE credit_purchases SET AmountPaid = GREATEST(0, AmountPaid - ?) WHERE id = ?',
                [appliedAmt.toFixed(2), dep.AppliedToCreditId]
            );
            await updateCreditStatus(connection, dep.AppliedToCreditId);
        }

        // Delete linked overflow wallet rows & their ledger entries
        for (const ov of linkedOverflows) {
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [ov.id]);
            await connection.query('DELETE FROM vendor_wallet WHERE id = ?', [ov.id]);
        }
        if (dep.VendorId) await syncWalletBalance(connection, dep.VendorId);

        await connection.query('DELETE FROM purchase_deposits WHERE id = ?', [depId]);

        if (dep.VendorId) {
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase Deposit"', [depId]);
            await recalculateVendorLedger(connection, dep.VendorId);
        }

        // Delete from bank_ledger and recalculate
        const [oldBank] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Vendor Payment"', [depId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Vendor Payment"', [depId]);
        for (const ob of oldBank) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        await connection.commit();
        res.json({ message: 'Purchase deposit deleted successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.addVendorWalletDeposit = async (req, res) => {
    let connection;
    try {
        const { VendorId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!VendorId) return res.status(400).json({ error: 'VendorId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const walId = await nextId(connection, 'vendor_wallet', 'VWL-');
        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);

        await connection.query(`
            INSERT INTO vendor_wallet (id, VendorId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
            VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?)
        `, [walId, VendorId, amount.toFixed(2), amount.toFixed(2), JSON.stringify(pmIds), ReferenceNo || null, combineDateWithCurrentTime(DepositDate), Notes || null]);

        await syncWalletBalance(connection, VendorId);

        await recordVendorLedgerEntry(connection, {
            VendorId,
            TransactionType: 'Wallet Deposit',
            ReferenceId: walId,
            Detail: (ReferenceNo || '') + (Notes ? ` ${Notes}` : ''),
            Amount: amount,
            Flow: 'Credit',
            TransactionDate: combineDateWithCurrentTime(DepositDate)
        });

        await connection.commit();
        res.status(201).json({ message: 'Vendor wallet deposit recorded', walletId: walId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateVendorWalletDeposit = async (req, res) => {
    let connection;
    try {
        const { walId } = req.params;
        const { VendorId, DepositAmount, PaymentMethodIds, ReferenceNo, DepositDate, Notes } = req.body;
        if (!VendorId) return res.status(400).json({ error: 'VendorId is required' });
        if (!DepositAmount || parseFloat(DepositAmount) <= 0)
            return res.status(400).json({ error: 'DepositAmount must be greater than 0' });
        if (!DepositDate) return res.status(400).json({ error: 'DepositDate is required' });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[wallet]] = await connection.query('SELECT * FROM vendor_wallet WHERE id = ? FOR UPDATE', [walId]);
        if (!wallet) throw new Error('Wallet deposit not found');

        if (parseFloat(wallet.UsedAmount) > 0) {
            await connection.rollback();
            return res.status(400).json({ error: 'This wallet deposit cannot be edited because some or all of it has already been applied/used.' });
        }

        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);

        await connection.query(`
            UPDATE vendor_wallet
            SET VendorId = ?, DepositAmount = ?, AvailableBalance = ?, BankName = NULL, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?, Notes = ?
            WHERE id = ?
        `, [VendorId, amount.toFixed(2), amount.toFixed(2), JSON.stringify(pmIds), ReferenceNo || null, combineDateWithCurrentTime(DepositDate), Notes || null, walId]);

        await syncWalletBalance(connection, VendorId);
        await connection.commit();
        res.json({ message: 'Wallet deposit updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteVendorWalletDeposit = async (req, res) => {
    let connection;
    try {
        const { walId } = req.params;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[wallet]] = await connection.query('SELECT * FROM vendor_wallet WHERE id = ? FOR UPDATE', [walId]);
        if (!wallet) throw new Error('Wallet deposit not found');

        if (parseFloat(wallet.UsedAmount) > 0) {
            await connection.rollback();
            return res.status(400).json({ error: 'This wallet deposit cannot be deleted because some or all of it has already been applied/used.' });
        }

        await connection.query('DELETE FROM vendor_wallet WHERE id = ?', [walId]);
        await syncWalletBalance(connection, wallet.VendorId);

        await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [walId]);
        await recalculateVendorLedger(connection, wallet.VendorId);

        await connection.commit();
        res.json({ message: 'Wallet deposit deleted successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.applyVendorWalletBalance = async (req, res) => {
    let connection;
    try {
        const { VendorId, CreditPurchaseId, AmountToApply } = req.body;
        if (!VendorId || !CreditPurchaseId || !AmountToApply || parseFloat(AmountToApply) <= 0) {
            return res.status(400).json({ error: 'VendorId, CreditPurchaseId, and AmountToApply (greater than 0) are required' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Verify credit purchase exists by id (CRP-*) OR PurchaseId (PUR-*) with FOR UPDATE lock
        const [[credit]] = await connection.query(
            'SELECT * FROM credit_purchases WHERE (id = ? OR PurchaseId = ?) AND VendorId = ? AND Status != "Settled" FOR UPDATE',
            [CreditPurchaseId, CreditPurchaseId, VendorId]
        );
        if (!credit) {
            await connection.rollback();
            return res.status(404).json({ error: 'No active credit purchase found for this vendor.' });
        }

        const remaining = parseFloat(credit.RemainingAmount);
        const amountToApply = Math.min(parseFloat(AmountToApply), remaining);

        // Fetch available wallet pre-deposits with FOR UPDATE lock
        const [wallets] = await connection.query(
            'SELECT * FROM vendor_wallet WHERE VendorId = ? AND AvailableBalance > 0 ORDER BY DepositDate ASC, CreatedAt ASC FOR UPDATE',
            [VendorId]
        );

        let remainingAllocation = amountToApply;
        for (const wallet of wallets) {
            if (remainingAllocation <= 0) break;
            const avail = parseFloat(wallet.AvailableBalance);
            const deduct = Math.min(avail, remainingAllocation);

            // Record application
            await connection.query(`
                INSERT INTO vendor_wallet_applications (WalletId, CreditPurchaseId, AmountApplied, AppliedAt)
                VALUES (?, ?, ?, NOW())
            `, [wallet.id, credit.id, deduct.toFixed(2)]);

            // Deduct from wallet
            await connection.query(`
                UPDATE vendor_wallet 
                SET UsedAmount = UsedAmount + ?, AvailableBalance = GREATEST(0, AvailableBalance - ?) 
                WHERE id = ?
            `, [deduct.toFixed(2), deduct.toFixed(2), wallet.id]);

            remainingAllocation -= deduct;
        }

        const totalDeducted = amountToApply - remainingAllocation;

        // Update credit purchase
        await connection.query(`
            UPDATE credit_purchases 
            SET AmountPaid = AmountPaid + ? 
            WHERE id = ?
        `, [totalDeducted.toFixed(2), credit.id]);

        await updateCreditStatus(connection, credit.id);
        await syncWalletBalance(connection, VendorId);

        // Record physical ledger entry
        await recordVendorLedgerEntry(connection, {
            VendorId,
            TransactionType: 'Wallet Applied',
            ReferenceId: String(credit.id),
            Detail: `Applied to Credit: ${CreditPurchaseId}`,
            Amount: totalDeducted,
            Flow: 'Info',
            TransactionDate: new Date()
        });

        await connection.commit();
        res.json({ message: 'Wallet balance applied successfully', amountApplied: totalDeducted });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getVendorWalletSummary = async (req, res) => {
    try {
        const { vendorId } = req.params;
        const [[summary]] = await db.query(`
            SELECT 
                COALESCE(TotalDeposited, 0) as totalDeposited,
                COALESCE(TotalUsed, 0) as totalUsed,
                COALESCE(AvailableBalance, 0) as availableBalance
            FROM vendor_wallet_balance
            WHERE VendorId = ?
        `, [vendorId]);

        res.json(summary || { totalDeposited: '0.00', totalUsed: '0.00', availableBalance: '0.00' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getVendorWalletDeposits = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT vw.*, v.name as vendorName, v.tin as vendorTin
            FROM vendor_wallet vw
            JOIN vendors v ON vw.VendorId = v.id
            ORDER BY vw.DepositDate DESC, vw.CreatedAt DESC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getPurchaseDeposits = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT pd.*, v.name as vendorName, v.tin as vendorTin
            FROM purchase_deposits pd
            LEFT JOIN vendors v ON pd.VendorId = v.id
            ORDER BY pd.DepositDate DESC, pd.CreatedAt DESC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getVendorCredits = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT cp.*, v.name as vendorName, v.tin as vendorTin, p.Date as purchaseDate
            FROM credit_purchases cp
            LEFT JOIN vendors v ON cp.VendorId = v.id
            LEFT JOIN purchase p ON cp.PurchaseId = p.ID
            ORDER BY cp.CreatedAt DESC
        `);
        // Fetch deposits for credits
        const [deposits] = await db.query(`SELECT * FROM purchase_deposits WHERE AppliedToCreditId IS NOT NULL`);
        const [wallets] = await db.query(`SELECT * FROM vendor_wallet_applications WHERE CreditPurchaseId IS NOT NULL`);
        
        const credits = rows.map(cred => {
            return {
                ...cred,
                deposits: deposits.filter(d => d.AppliedToCreditId === cred.id),
                walletApplications: wallets.filter(w => w.CreditPurchaseId === cred.id)
            };
        });

        res.json(credits);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getVendorCreditSummary = async (req, res) => {
    try {
        const [[outstanding]] = await db.query(`
            SELECT 
                COUNT(*) as totalCount,
                SUM(CASE WHEN Status != 'Settled' THEN 1 ELSE 0 END) as unsettledCount,
                SUM(CASE WHEN Status != 'Settled' THEN RemainingAmount ELSE 0 END) as totalOutstanding,
                SUM(AmountPaid) as totalCollected
            FROM credit_purchases
        `);

        const [[walletTotal]] = await db.query(`
            SELECT SUM(AvailableBalance) as totalWalletAvailable FROM vendor_wallet
        `);

        const [[depositTotal]] = await db.query(`
            SELECT SUM(DepositAmount) as totalPurchaseDeposits FROM purchase_deposits
        `);

        res.json({
            totalCount: outstanding?.totalCount || 0,
            unsettledCount: outstanding?.unsettledCount || 0,
            totalOutstanding: parseFloat(outstanding?.totalOutstanding || 0).toFixed(2),
            totalCreditBalance: parseFloat(outstanding?.totalOutstanding || 0).toFixed(2),
            totalCollected: parseFloat(outstanding?.totalCollected || 0).toFixed(2),
            totalWalletAvailable: parseFloat(walletTotal?.totalWalletAvailable || 0).toFixed(2),
            totalPurchaseDeposits: parseFloat(depositTotal?.totalPurchaseDeposits || 0).toFixed(2)
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getVendorCreditById = async (req, res) => {
    try {
        const { id } = req.params;
        const [[credit]] = await db.query(`
            SELECT cp.*, v.name as vendorName, v.tin as vendorTin, p.Date as purchaseDate
            FROM credit_purchases cp
            LEFT JOIN vendors v ON cp.VendorId = v.id
            LEFT JOIN purchase p ON cp.PurchaseId = p.ID
            WHERE cp.id = ?
        `, [id]);

        if (!credit) return res.status(404).json({ error: 'Credit purchase not found' });

        const [deposits] = await db.query(`SELECT * FROM purchase_deposits WHERE AppliedToCreditId = ? ORDER BY DepositDate DESC, CreatedAt DESC`, [id]);
        const [wallets] = await db.query(`SELECT * FROM vendor_wallet_applications WHERE CreditPurchaseId = ? ORDER BY AppliedAt DESC`, [id]);

        res.json({
            ...credit,
            deposits,
            walletApplications: wallets
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
