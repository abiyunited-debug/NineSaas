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
                COALESCE((SELECT SUM(TotalPrice) FROM purchase WHERE VendorId = v.id), 0) as totalPurchased,
                COALESCE((SELECT SUM(RemainingAmount) FROM credit_purchases WHERE VendorId = v.id AND Status != 'Settled'), 0) as creditBalance,
                COALESCE((SELECT SUM(DepositAmount) FROM purchase_deposits WHERE VendorId = v.id), 0) as purchaseDeposits,
                COALESCE((SELECT SUM(DepositAmount) FROM vendor_wallet WHERE VendorId = v.id AND (Notes IS NULL OR Notes NOT LIKE '%Auto-wallet overflow%')), 0) as standaloneWalletDeposits,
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
                totalPurchased: purchased.toFixed(2),
                creditBalance: parseFloat(r.creditBalance || 0).toFixed(2),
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

        // Fetch vendor summary
        const [[summaryRow]] = await db.query(`
            SELECT 
                (SELECT COALESCE(SUM(TotalPrice), 0) FROM purchase WHERE VendorId = ?) as totalPurchased,
                (SELECT COALESCE(SUM(DepositAmount), 0) FROM purchase_deposits WHERE VendorId = ?) as purchaseDeposits,
                (SELECT COALESCE(SUM(DepositAmount), 0) FROM vendor_wallet WHERE VendorId = ? AND (Notes IS NULL OR Notes NOT LIKE '%Auto-wallet overflow%')) as standaloneWalletDeposits,
                (SELECT COALESCE(SUM(RemainingAmount), 0) FROM credit_purchases WHERE VendorId = ?) as creditBalance,
                (SELECT COALESCE(SUM(AvailableBalance), 0) FROM vendor_wallet WHERE VendorId = ?) as walletBalance
        `, [vendorId, vendorId, vendorId, vendorId, vendorId]);

        const totalPurchased = parseFloat(summaryRow?.totalPurchased || 0);
        const totalDeposited = parseFloat(summaryRow?.purchaseDeposits || 0) + parseFloat(summaryRow?.standaloneWalletDeposits || 0);
        const netBalance = totalPurchased - totalDeposited;

        // Read directly from physical vendor_ledger table
        const [ledgerRows] = await db.query(`
            SELECT 
                id,
                TransactionType as type,
                ReferenceId as refId,
                Detail as detail,
                Amount as amount,
                Flow as flow,
                RunningBalance as runningBalance,
                TransactionDate as rawDate,
                DATE_FORMAT(TransactionDate, '%Y-%m-%d %H:%i:%s') as dateTime,
                DATE_FORMAT(TransactionDate, '%Y-%m-%d') as date
            FROM vendor_ledger
            WHERE VendorId = ?
            ORDER BY TransactionDate DESC, id DESC
        `, [vendorId]);

        res.json({
            summary: {
                totalPurchased: totalPurchased.toFixed(2),
                totalDeposited: totalDeposited.toFixed(2),
                netBalance: netBalance.toFixed(2),
                creditBalance: parseFloat(summaryRow?.creditBalance || 0).toFixed(2),
                walletBalance: parseFloat(summaryRow?.walletBalance || 0).toFixed(2)
            },
            ledger: ledgerRows
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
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

        // Check if there is an open credit record for this purchase
        const [[credit]] = await connection.query(
            'SELECT * FROM credit_purchases WHERE PurchaseId = ? AND Status != "Settled"',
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
            INSERT INTO purchase_deposits (id, PurchaseId, VendorId, DepositAmount, AppliedToCreditId, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
            VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)
        `, [depId, PurchaseId, custId || null, amount.toFixed(2), appliedCreditId, JSON.stringify(pmIds), ReferenceNo || null, combineDateWithCurrentTime(DepositDate), Notes || null]);

        // Overflow to wallet
        let walId = null;
        if (overflowAmount > 0 && custId) {
            walId = await nextId(connection, 'vendor_wallet', 'VWL-');
            await connection.query(`
                INSERT INTO vendor_wallet (id, VendorId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?)
            `, [
                walId,
                custId,
                overflowAmount.toFixed(2),
                overflowAmount.toFixed(2),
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

        const [[oldDep]] = await connection.query('SELECT * FROM purchase_deposits WHERE id = ?', [depId]);
        if (!oldDep) throw new Error('Deposit not found');

        // Reverse old credit impact
        if (oldDep.AppliedToCreditId) {
            await connection.query(
                'UPDATE credit_purchases SET AmountPaid = GREATEST(0, AmountPaid - ?) WHERE id = ?',
                [parseFloat(oldDep.DepositAmount).toFixed(2), oldDep.AppliedToCreditId]
            );
            await updateCreditStatus(connection, oldDep.AppliedToCreditId);
        }

        // Delete old auto-wallet overflow
        if (oldDep.VendorId) {
            await connection.query(
                "DELETE FROM vendor_wallet WHERE VendorId = ? AND Notes LIKE ? AND DepositDate = ?",
                [oldDep.VendorId, `%Auto-wallet overflow%on Purchase ${oldDep.PurchaseId}%`, oldDep.DepositDate]
            );
            await syncWalletBalance(connection, oldDep.VendorId);
        }

        // Apply new credit impact
        const [[purchase]] = await connection.query('SELECT VendorId FROM purchase WHERE ID = ?', [PurchaseId]);
        const custId = VendorId || purchase.VendorId;
        const amount = parseFloat(DepositAmount);
        const pmIds = Array.isArray(PaymentMethodIds) ? PaymentMethodIds : (PaymentMethodIds ? [PaymentMethodIds] : []);

        const [[credit]] = await connection.query(
            'SELECT * FROM credit_purchases WHERE PurchaseId = ? AND Status != "Settled"',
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
            SET PurchaseId = ?, VendorId = ?, DepositAmount = ?, AppliedToCreditId = ?, BankName = NULL, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?, Notes = ?
            WHERE id = ?
        `, [PurchaseId, custId || null, amount.toFixed(2), appliedCreditId, JSON.stringify(pmIds), ReferenceNo || null, combineDateWithCurrentTime(DepositDate), Notes || null, depId]);

        // Record new overflow if applicable
        if (overflowAmount > 0 && custId) {
            const walId = await nextId(connection, 'vendor_wallet', 'VWL-');
            await connection.query(`
                INSERT INTO vendor_wallet (id, VendorId, DepositAmount, UsedAmount, AvailableBalance, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, 0, ?, NULL, ?, ?, ?, ?)
            `, [
                walId,
                custId,
                overflowAmount.toFixed(2),
                overflowAmount.toFixed(2),
                JSON.stringify(pmIds),
                ReferenceNo || null,
                combineDateWithCurrentTime(DepositDate),
                `Auto-wallet overflow from excess deposit on Purchase ${PurchaseId}`
            ]);
            await syncWalletBalance(connection, custId);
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

        const [[dep]] = await connection.query('SELECT * FROM purchase_deposits WHERE id = ?', [depId]);
        if (!dep) throw new Error('Deposit not found');

        // Reverse credit impact
        if (dep.AppliedToCreditId) {
            await connection.query(
                'UPDATE credit_purchases SET AmountPaid = GREATEST(0, AmountPaid - ?) WHERE id = ?',
                [parseFloat(dep.DepositAmount).toFixed(2), dep.AppliedToCreditId]
            );
            await updateCreditStatus(connection, dep.AppliedToCreditId);
        }

        // Delete auto-wallet overflow
        if (dep.VendorId) {
            await connection.query(
                "DELETE FROM vendor_wallet WHERE VendorId = ? AND Notes LIKE ? AND DepositDate = ?",
                [dep.VendorId, `%Auto-wallet overflow%on Purchase ${dep.PurchaseId}%`, dep.DepositDate]
            );
            await syncWalletBalance(connection, dep.VendorId);
        }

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

        const [[wallet]] = await connection.query('SELECT * FROM vendor_wallet WHERE id = ?', [walId]);
        if (!wallet) throw new Error('Wallet deposit not found');

        if (parseFloat(wallet.UsedAmount) > 0) {
            throw new Error('This wallet deposit cannot be edited because some or all of it has already been applied/used.');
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

        const [[wallet]] = await connection.query('SELECT * FROM vendor_wallet WHERE id = ?', [walId]);
        if (!wallet) throw new Error('Wallet deposit not found');

        if (parseFloat(wallet.UsedAmount) > 0) {
            throw new Error('This wallet deposit cannot be deleted because some or all of it has already been applied/used.');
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

        // Verify credit purchase exists by PurchaseId
        const [[credit]] = await connection.query(
            'SELECT * FROM credit_purchases WHERE PurchaseId = ? AND VendorId = ? AND Status != "Settled"',
            [CreditPurchaseId, VendorId]
        );
        if (!credit) throw new Error('No active credit purchase found for this vendor.');

        const remaining = parseFloat(credit.RemainingAmount);
        const amountToApply = Math.min(parseFloat(AmountToApply), remaining);

        // Fetch available wallet pre-deposits
        const [wallets] = await connection.query(
            'SELECT * FROM vendor_wallet WHERE VendorId = ? AND AvailableBalance > 0 ORDER BY DepositDate ASC, CreatedAt ASC',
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
