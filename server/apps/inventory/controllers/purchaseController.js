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

const syncVendorWalletBalance = async (connection, vendorId) => {
    if (!vendorId) return;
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

// --- PURCHASES ---
exports.getPurchases = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT p.*, v.name as vendorName, v.tin as vendorTin, u.username as userName, pm.name as paymentMethodName
            FROM purchase p
            LEFT JOIN vendors v ON p.VendorId = v.id
            LEFT JOIN users u ON p.userId = u.id
            LEFT JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
            ORDER BY p.Date DESC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getPurchaseById = async (req, res) => {
    try {
        const [purchase] = await db.query(`
            SELECT p.*, v.name as vendorName, v.tin as vendorTin, u.username as userName, pm.name as paymentMethodName
            FROM purchase p
            LEFT JOIN vendors v ON p.VendorId = v.id
            LEFT JOIN users u ON p.userId = u.id
            LEFT JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
            WHERE p.ID = ?
        `, [req.params.id]);

        if (purchase.length === 0) {
            return res.status(404).json({ error: 'Purchase not found' });
        }

        const [items] = await db.query(`
            SELECT pi.*, i.description as itemDescription, i.isService
            FROM purchaseitem pi
            LEFT JOIN items i ON pi.ItemId = i.id
            WHERE pi.PurchaseId = ?
        `, [req.params.id]);

        const [[credit]] = await db.query('SELECT * FROM credit_purchases WHERE PurchaseId = ?', [req.params.id]);
        const [[initialDep]] = await db.query("SELECT DepositAmount FROM purchase_deposits WHERE PurchaseId = ? AND Notes LIKE 'Initial%'", [req.params.id]);

        let amountPaid = purchase[0].TotalPrice;
        if (credit) {
            amountPaid = initialDep ? initialDep.DepositAmount : 0;
        }

        res.json({ ...purchase[0], AmountPaid: amountPaid, items });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createPurchase = async (req, res) => {
    let connection;
    try {
        const {
            VendorId, userId, Date: purchaseDate, SubPric, VAT, TotalPrice, Withholding,
            FsNumber, RefNumber, MRC, SourceType, SourceRefId, PaymentMethodId, BankReferenc, items, AmountPaid
        } = req.body;

        if (!items || items.length === 0) {
            return res.status(400).json({ error: 'At least one item is required.' });
        }

        const rawPaid = AmountPaid;
        let amtPaid = (rawPaid === null || rawPaid === undefined || rawPaid === '') ? 0 : parseFloat(rawPaid);
        if (isNaN(amtPaid)) amtPaid = 0;

        if (amtPaid > 0 && !PaymentMethodId) {
            return res.status(400).json({ error: 'Payment method is required when amount paid is greater than zero.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. Generate Purchase ID with PUR- prefix
        const [purchaseMax] = await connection.query('SELECT MAX(CAST(SUBSTRING(ID, 5) AS UNSIGNED)) as maxId FROM purchase');
        const nextIdNum = (purchaseMax[0].maxId || 0) + 1;
        const purchaseId = `PUR-${nextIdNum}`;

        const cleanVendorId = (VendorId === "" || !VendorId) ? null : VendorId;
        const cleanUserId = userId || null;
        const cleanPMId = (PaymentMethodId === "" || !PaymentMethodId) ? null : PaymentMethodId;

        const purchaseValues = [
            purchaseId, cleanUserId, cleanVendorId, combineDateWithCurrentTime(purchaseDate), 
            SubPric || 0, VAT || 0, TotalPrice || 0, Withholding || 0, 
            FsNumber || null, RefNumber || null, MRC || null, SourceType || 'Direct', SourceRefId || null, cleanPMId, BankReferenc || null
        ];

        await connection.query(`
            INSERT INTO purchase (
                ID, userId, VendorId, Date, SubPric, VAT, TotalPrice, Withholding,
                FsNumber, RefNumber, MRC, SourceType, SourceRefId, PaymentMethodId, BankReferenc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, purchaseValues);

        // 2. Insert into purchaseitem and update inventory
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const { ItemId, Quantity, Price, VAT: itemVAT, TotalPrice: itemTotal, warehouseId } = item;
            
            if (!ItemId) {
                throw new Error(`Item at position ${i+1} has no Item ID.`);
            }

            const itemUniqueId = `PUI-${nextIdNum}-${i + 1}`;
            const itemValues = [
                itemUniqueId, ItemId, Quantity || 0, Price || 0, 
                itemVAT || 0, itemTotal || 0, purchaseId, warehouseId || null
            ];

            await connection.query(`
                INSERT INTO purchaseitem (
                    Id, ItemId, Quantity, Price, VAT, TotalPrice, PurchaseId, warehouseId
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, itemValues);

            // [NEW] Stock Logic: Increase Committed and Available
            const [itemInfo] = await connection.query('SELECT isService FROM items WHERE id = ?', [ItemId]);
            if (itemInfo.length > 0 && !itemInfo[0].isService) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [ItemId]);
                if (qRows.length > 0) {
                    const newAvail = parseFloat(qRows[0].available || 0) + parseFloat(Quantity || 0);
                    const newComm = parseFloat(qRows[0].committed || 0) + parseFloat(Quantity || 0);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
                } else {
                    await connection.query('INSERT INTO quantities (itemsId, onHand, available, committed) VALUES (?, 0, ?, ?)', [ItemId, Quantity, Quantity]);
                }
            }
        }

        // 3. Payment and Credit Tracking
        const totPrice = parseFloat(TotalPrice || 0);

        // Check if selected payment method name contains "deposit" or "wallet"
        let isDepositPayment = false;
        if (cleanPMId) {
            const [[pm]] = await connection.query('SELECT name FROM paymentmethod WHERE id = ?', [cleanPMId]);
            if (pm && (pm.name.toLowerCase().includes('deposit') || pm.name.toLowerCase().includes('wallet'))) {
                isDepositPayment = true;
            }
        }

        // Apply direct vendor wallet deduction if wallet payment mode is selected
        if (isDepositPayment && cleanVendorId && amtPaid > 0) {
            const [wallets] = await connection.query(
                'SELECT * FROM vendor_wallet WHERE VendorId = ? AND AvailableBalance > 0 ORDER BY DepositDate ASC, CreatedAt ASC FOR UPDATE',
                [cleanVendorId]
            );
            let remainingToPay = amtPaid;
            for (const wallet of wallets) {
                if (remainingToPay <= 0) break;
                const avail = parseFloat(wallet.AvailableBalance);
                const deduct = Math.min(avail, remainingToPay);
                await connection.query(
                    'UPDATE vendor_wallet SET UsedAmount = UsedAmount + ?, AvailableBalance = GREATEST(0, AvailableBalance - ?) WHERE id = ?',
                    [deduct.toFixed(2), deduct.toFixed(2), wallet.id]
                );
                await connection.query(
                    'INSERT INTO purchase_wallet_payments (PurchaseId, WalletId, VendorId, AmountApplied, AppliedAt) VALUES (?, ?, ?, ?, NOW())',
                    [purchaseId, wallet.id, cleanVendorId, deduct.toFixed(2)]
                );
                remainingToPay -= deduct;
            }
            amtPaid = amtPaid - remainingToPay;
            await syncVendorWalletBalance(connection, cleanVendorId);
        }

        // Deduct from vendor's wallet if deposit/wallet payment method is selected
        if (isDepositPayment && cleanVendorId) {
            const [wallets] = await connection.query(
                'SELECT * FROM vendor_wallet WHERE VendorId = ? AND AvailableBalance > 0 ORDER BY DepositDate ASC, CreatedAt ASC FOR UPDATE',
                [cleanVendorId]
            );

            let remainingToPay = amtPaid;
            for (const wallet of wallets) {
                if (remainingToPay <= 0) break;
                const avail = parseFloat(wallet.AvailableBalance);
                const deduct = Math.min(avail, remainingToPay);

                await connection.query(
                    'UPDATE vendor_wallet SET UsedAmount = UsedAmount + ?, AvailableBalance = GREATEST(0, AvailableBalance - ?) WHERE id = ?',
                    [deduct.toFixed(2), deduct.toFixed(2), wallet.id]
                );

                await connection.query(
                    'INSERT INTO purchase_wallet_payments (PurchaseId, WalletId, VendorId, AmountApplied, AppliedAt) VALUES (?, ?, ?, ?, NOW())',
                    [purchaseId, wallet.id, cleanVendorId, deduct.toFixed(2)]
                );

                remainingToPay -= deduct;
            }

            // Adjust amtPaid to actual wallet balance successfully deducted
            amtPaid = amtPaid - remainingToPay;

            // Sync wallet balance summary table
            await syncVendorWalletBalance(connection, cleanVendorId);
        }

        let creditId = null;

        // If unpaid or partially paid, create a credit record
        if (amtPaid < totPrice) {
            const [credMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM credit_purchases");
            const nextCredNum = (credMax[0].maxId || 0) + 1;
            creditId = `CRP-${nextCredNum}`;

            const remainingAmount = totPrice - amtPaid;
            const status = amtPaid <= 0 ? 'Unpaid' : 'Partial';

            await connection.query(`
                INSERT INTO credit_purchases (id, PurchaseId, VendorId, TotalAmount, AmountPaid, RemainingAmount, Status, CreatedAt)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                creditId,
                purchaseId,
                cleanVendorId || null,
                totPrice.toFixed(2),
                amtPaid.toFixed(2),
                remainingAmount.toFixed(2),
                status,
                combineDateWithCurrentTime(purchaseDate)
            ]);
        }

        // If any amount was paid and it is NOT a wallet deduction, record it as a purchase deposit
        if (amtPaid > 0 && !isDepositPayment) {
            const [depMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM purchase_deposits");
            const nextDepNum = (depMax[0].maxId || 0) + 1;
            const depId = `PUD-${nextDepNum}`;
            const pmIds = cleanPMId ? [cleanPMId] : [];
            const depositAmount = Math.min(amtPaid, totPrice);

            await connection.query(`
                INSERT INTO purchase_deposits (id, PurchaseId, VendorId, DepositAmount, AppliedAmount, AppliedToCreditId, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                depId,
                purchaseId,
                cleanVendorId || null,
                depositAmount.toFixed(2),
                creditId ? depositAmount.toFixed(2) : null,
                creditId, // Will be null if fully paid
                JSON.stringify(pmIds),
                RefNumber || null,
                combineDateWithCurrentTime(purchaseDate),
                `Initial deposit/payment on purchase ${purchaseId}`
            ]);

            // Record outflow from bank_ledger
            if (cleanPMId) {
                let venName = 'Supplier';
                if (cleanVendorId) {
                    const [[v]] = await connection.query('SELECT name FROM vendors WHERE id = ?', [cleanVendorId]);
                    if (v) venName = v.name;
                }
                await recordBankLedgerEntry(connection, {
                    PaymentMethodId: cleanPMId,
                    TransactionType: 'Purchase',
                    ReferenceId: purchaseId,
                    Description: FsNumber ? `Purchase ${purchaseId} (FS: ${FsNumber})` : `Purchase ${purchaseId} payment`,
                    Amount: depositAmount,
                    DebitAmount: 0,
                    CreditAmount: depositAmount,
                    Flow: 'Credit',
                    CounterpartyName: venName,
                    CounterpartyAccount: BankReferenc || null,
                    Category: 'Inventory Purchase',
                    UserId: cleanUserId,
                    TransactionDate: combineDateWithCurrentTime(purchaseDate)
                });
            }
        }

        // If overpaid and NOT using a wallet payment, move excess to wallet
        if (amtPaid > totPrice && cleanVendorId && !isDepositPayment) {
            const excess = amtPaid - totPrice;
            const [walMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM vendor_wallet");
            const nextWalNum = (walMax[0].maxId || 0) + 1;
            const walId = `VWL-${nextWalNum}`;
            const pmIds = cleanPMId ? [cleanPMId] : [];

            await connection.query(`
                INSERT INTO vendor_wallet (id, VendorId, DepositAmount, UsedAmount, AvailableBalance, SourceDepositId, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                VALUES (?, ?, ?, 0, ?, ?, NULL, ?, ?, ?, ?)
            `, [
                walId,
                cleanVendorId,
                excess.toFixed(2),
                excess.toFixed(2),
                purchaseId,
                JSON.stringify(pmIds),
                RefNumber || null,
                combineDateWithCurrentTime(purchaseDate),
                `Overpayment on purchase ${purchaseId}`
            ]);

            await syncVendorWalletBalance(connection, cleanVendorId);

            await recordVendorLedgerEntry(connection, {
                VendorId: cleanVendorId,
                TransactionType: 'Wallet Deposit',
                ReferenceId: walId,
                Detail: RefNumber || `Overpayment on purchase ${purchaseId}`,
                Amount: excess,
                Flow: 'Info',
                TransactionDate: combineDateWithCurrentTime(purchaseDate)
            });
        }

        // Record physical ledger entries for Vendor
        if (cleanVendorId) {
            if (creditId) {
                await recordVendorLedgerEntry(connection, {
                    VendorId: cleanVendorId,
                    TransactionType: 'Credit Created',
                    ReferenceId: creditId,
                    Detail: `Linked to Purchase: ${purchaseId}`,
                    Amount: totPrice,
                    Flow: 'Info',
                    TransactionDate: combineDateWithCurrentTime(purchaseDate)
                });
            }

            const [[pmRow]] = cleanPMId ? await connection.query('SELECT name FROM paymentmethod WHERE id = ?', [cleanPMId]) : [[]];
            const pmName = pmRow && pmRow.name ? pmRow.name : 'N/A';

            await recordVendorLedgerEntry(connection, {
                VendorId: cleanVendorId,
                TransactionType: 'Purchase',
                ReferenceId: purchaseId,
                Detail: `${FsNumber || 'Invoice'} (Mode: ${pmName})`,
                Amount: totPrice,
                Flow: 'Debit',
                TransactionDate: combineDateWithCurrentTime(purchaseDate)
            });

            if (amtPaid > 0 && !isDepositPayment) {
                const depositAmount = Math.min(amtPaid, totPrice);
                const [depRows] = await connection.query('SELECT id FROM purchase_deposits WHERE PurchaseId = ? ORDER BY id DESC LIMIT 1', [purchaseId]);
                const lastDepId = depRows.length > 0 ? depRows[0].id : `PUD-${purchaseId}`;
                await recordVendorLedgerEntry(connection, {
                    VendorId: cleanVendorId,
                    TransactionType: 'Purchase Deposit',
                    ReferenceId: lastDepId,
                    Detail: RefNumber || `Initial deposit on purchase ${purchaseId}`,
                    Amount: depositAmount,
                    Flow: 'Credit',
                    TransactionDate: combineDateWithCurrentTime(purchaseDate)
                });
            }
        }

        await connection.commit();
        res.status(201).json({ message: 'Purchase recorded successfully', purchaseId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updatePurchase = async (req, res) => {
    let connection;
    try {
        const purchaseId = req.params.id;
        const {
            VendorId, userId, Date: purchaseDate, SubPric, VAT, TotalPrice, Withholding,
            FsNumber, RefNumber, MRC, SourceType, SourceRefId, PaymentMethodId, BankReferenc, items, AmountPaid
        } = req.body;

        if (!items || items.length === 0) {
            return res.status(400).json({ error: 'At least one item is required.' });
        }

        const rawPaid = AmountPaid;
        let amtPaid = (rawPaid === null || rawPaid === undefined || rawPaid === '') ? 0 : parseFloat(rawPaid);
        if (isNaN(amtPaid)) amtPaid = 0;

        if (amtPaid > 0 && !PaymentMethodId) {
            return res.status(400).json({ error: 'Payment method is required when amount paid is greater than zero.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // Check if processed and capture old VendorId
        const [purchaseRow] = await connection.query('SELECT status, VendorId FROM purchase WHERE ID = ? FOR UPDATE', [purchaseId]);
        if (purchaseRow.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Purchase not found' });
        }
        if (purchaseRow[0].status === 'Processed') {
            await connection.rollback();
            return res.status(409).json({ error: 'Cannot edit a processed purchase. It has already moved to Bincards.' });
        }
        const oldVendorId = purchaseRow[0].VendorId || null;

        // Refund any previous direct wallet payments for this purchase
        const [prevWalletPays] = await connection.query('SELECT * FROM purchase_wallet_payments WHERE PurchaseId = ?', [purchaseId]);
        for (const pwp of prevWalletPays) {
            await connection.query('SELECT id FROM vendor_wallet WHERE id = ? FOR UPDATE', [pwp.WalletId]);
            await connection.query(
                'UPDATE vendor_wallet SET AvailableBalance = AvailableBalance + ?, UsedAmount = GREATEST(0, UsedAmount - ?) WHERE id = ?',
                [pwp.AmountApplied, pwp.AmountApplied, pwp.WalletId]
            );
        }
        if (prevWalletPays.length > 0) {
            await connection.query('DELETE FROM purchase_wallet_payments WHERE PurchaseId = ?', [purchaseId]);
            if (oldVendorId) await syncVendorWalletBalance(connection, oldVendorId);
        }

        // Remove any previous overpayment wallet rows created by this purchase (block if already spent)
        const [oldOverflows] = await connection.query(
            'SELECT id, UsedAmount, VendorId FROM vendor_wallet WHERE SourceDepositId = ? OR (SourceDepositId IS NULL AND Notes LIKE ?) FOR UPDATE',
            [purchaseId, `%Overpayment%${purchaseId}%`]
        );
        for (const ov of oldOverflows) {
            if (parseFloat(ov.UsedAmount || 0) > 0) {
                await connection.rollback();
                return res.status(400).json({ error: `Cannot edit purchase because its overpayment wallet credit (${ov.id}) has already been partially or fully used.` });
            }
        }
        if (oldOverflows.length > 0) {
            for (const ov of oldOverflows) {
                await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [ov.id]);
                await connection.query('DELETE FROM vendor_wallet WHERE id = ?', [ov.id]);
            }
            if (oldVendorId) await syncVendorWalletBalance(connection, oldVendorId);
        }

        // Reverse old items stock
        const [oldItems] = await connection.query('SELECT ItemId, Quantity FROM purchaseitem WHERE PurchaseId = ?', [purchaseId]);
        for (const item of oldItems) {
            const [itemInfo] = await connection.query('SELECT isService FROM items WHERE id = ?', [item.ItemId]);
            if (itemInfo.length > 0 && !itemInfo[0].isService) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [item.ItemId]);
                if (qRows.length > 0) {
                    const newAvail = Math.max(0, parseFloat(qRows[0].available || 0) - parseFloat(item.Quantity || 0));
                    const newComm = Math.max(0, parseFloat(qRows[0].committed || 0) - parseFloat(item.Quantity || 0));
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
                }
            }
        }

        await connection.query('DELETE FROM purchaseitem WHERE PurchaseId = ?', [purchaseId]);

        const cleanVendorId = (VendorId === "" || !VendorId) ? null : VendorId;
        const cleanUserId = userId || req.user?.id || null;
        const cleanPMId = (PaymentMethodId === "" || !PaymentMethodId) ? null : PaymentMethodId;

        await connection.query(`
            UPDATE purchase SET 
                VendorId=?, Date=?, SubPric=?, VAT=?, TotalPrice=?, Withholding=?,
                FsNumber=?, RefNumber=?, MRC=?, SourceType=?, SourceRefId=?, PaymentMethodId=?, BankReferenc=?
            WHERE ID = ?
        `, [
            cleanVendorId, combineDateWithCurrentTime(purchaseDate), SubPric || 0, VAT || 0, TotalPrice || 0, Withholding || 0,
            FsNumber || null, RefNumber || null, MRC || null, SourceType || 'Direct', SourceRefId || null, cleanPMId, BankReferenc || null, purchaseId
        ]);

        const nextIdNum = parseInt(purchaseId.split('-')[1]);
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const { ItemId, Quantity, Price, VAT: itemVAT, TotalPrice: itemTotal, warehouseId } = item;
            
            if (!ItemId) throw new Error(`Item at position ${i+1} has no Item ID.`);

            const itemUniqueId = `PUI-${nextIdNum}-${i + 1}`;
            await connection.query(`
                INSERT INTO purchaseitem (
                    Id, ItemId, Quantity, Price, VAT, TotalPrice, PurchaseId, warehouseId
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `, [itemUniqueId, ItemId, Quantity || 0, Price || 0, itemVAT || 0, itemTotal || 0, purchaseId, warehouseId || null]);

            const [itemInfo] = await connection.query('SELECT isService FROM items WHERE id = ?', [ItemId]);
            if (itemInfo.length > 0 && !itemInfo[0].isService) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ?', [ItemId]);
                if (qRows.length > 0) {
                    const newAvail = parseFloat(qRows[0].available || 0) + parseFloat(Quantity || 0);
                    const newComm = parseFloat(qRows[0].committed || 0) + parseFloat(Quantity || 0);
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
                } else {
                    await connection.query('INSERT INTO quantities (itemsId, onHand, available, committed) VALUES (?, 0, ?, ?)', [ItemId, Quantity, Quantity]);
                }
            }
        }

        // 6. Update credit purchases and initial deposits
        const totPrice = parseFloat(TotalPrice || 0);

        // Check if selected payment method name contains "deposit" or "wallet"
        let isDepositPayment = false;
        if (cleanPMId) {
            const [[pm]] = await connection.query('SELECT name FROM paymentmethod WHERE id = ?', [cleanPMId]);
            if (pm && (pm.name.toLowerCase().includes('deposit') || pm.name.toLowerCase().includes('wallet'))) {
                isDepositPayment = true;
            }
        }

        // Apply direct vendor wallet deduction if wallet payment mode is selected
        if (isDepositPayment && cleanVendorId && amtPaid > 0) {
            const [wallets] = await connection.query(
                'SELECT * FROM vendor_wallet WHERE VendorId = ? AND AvailableBalance > 0 ORDER BY DepositDate ASC, CreatedAt ASC FOR UPDATE',
                [cleanVendorId]
            );
            let remainingToPay = amtPaid;
            for (const wallet of wallets) {
                if (remainingToPay <= 0) break;
                const avail = parseFloat(wallet.AvailableBalance);
                const deduct = Math.min(avail, remainingToPay);
                await connection.query(
                    'UPDATE vendor_wallet SET UsedAmount = UsedAmount + ?, AvailableBalance = GREATEST(0, AvailableBalance - ?) WHERE id = ?',
                    [deduct.toFixed(2), deduct.toFixed(2), wallet.id]
                );
                await connection.query(
                    'INSERT INTO purchase_wallet_payments (PurchaseId, WalletId, VendorId, AmountApplied, AppliedAt) VALUES (?, ?, ?, ?, NOW())',
                    [purchaseId, wallet.id, cleanVendorId, deduct.toFixed(2)]
                );
                remainingToPay -= deduct;
            }
            amtPaid = amtPaid - remainingToPay;
            await syncVendorWalletBalance(connection, cleanVendorId);
        }

        // Fetch existing credit and initial deposit
        const [[existingCredit]] = await connection.query('SELECT * FROM credit_purchases WHERE PurchaseId = ?', [purchaseId]);
        const [[initialDeposit]] = await connection.query("SELECT * FROM purchase_deposits WHERE PurchaseId = ? AND Notes LIKE 'Initial%'", [purchaseId]);

        const pmIds = cleanPMId ? [cleanPMId] : [];

        if (amtPaid < totPrice) {
            let creditId = existingCredit ? existingCredit.id : null;

            if (existingCredit) {
                // Update existing credit
                const oldInitialPaid = initialDeposit ? parseFloat(initialDeposit.DepositAmount) : 0;
                const diff = amtPaid - oldInitialPaid;
                const newAmountPaid = parseFloat(existingCredit.AmountPaid) + diff;

                await connection.query(`
                    UPDATE credit_purchases 
                    SET VendorId = ?, TotalAmount = ?, AmountPaid = ?, RemainingAmount = ?, Status = ?
                    WHERE id = ?
                `, [
                    cleanVendorId || null,
                    totPrice.toFixed(2),
                    newAmountPaid.toFixed(2),
                    (totPrice - newAmountPaid).toFixed(2),
                    newAmountPaid <= 0 ? 'Unpaid' : ((totPrice - newAmountPaid) <= 0 ? 'Settled' : 'Partial'),
                    creditId
                ]);
            } else {
                // Create new credit record
                const [credMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM credit_purchases");
                const nextCredNum = (credMax[0].maxId || 0) + 1;
                creditId = `CRP-${nextCredNum}`;

                const remainingAmount = totPrice - amtPaid;
                const status = amtPaid <= 0 ? 'Unpaid' : 'Partial';

                await connection.query(`
                    INSERT INTO credit_purchases (id, PurchaseId, VendorId, TotalAmount, AmountPaid, RemainingAmount, Status, CreatedAt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    creditId,
                    purchaseId,
                    cleanVendorId || null,
                    totPrice.toFixed(2),
                    amtPaid.toFixed(2),
                    remainingAmount.toFixed(2),
                    status,
                    combineDateWithCurrentTime(purchaseDate)
                ]);
            }

            // Handle initial deposit
            if (amtPaid > 0 && !isDepositPayment) {
                if (initialDeposit) {
                    await connection.query(`
                        UPDATE purchase_deposits 
                        SET VendorId = ?, DepositAmount = ?, AppliedToCreditId = ?, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?
                        WHERE id = ?
                    `, [
                        cleanVendorId || null,
                        amtPaid.toFixed(2),
                        creditId,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(purchaseDate),
                        initialDeposit.id
                    ]);
                } else {
                    const [depMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM purchase_deposits");
                    const nextDepNum = (depMax[0].maxId || 0) + 1;
                    const depId = `PUD-${nextDepNum}`;

                    await connection.query(`
                        INSERT INTO purchase_deposits (id, PurchaseId, VendorId, DepositAmount, AppliedToCreditId, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `, [
                        depId,
                        purchaseId,
                        cleanVendorId || null,
                        amtPaid.toFixed(2),
                        creditId,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(purchaseDate),
                        `Initial deposit/payment on purchase ${purchaseId}`
                    ]);
                }
            } else if (initialDeposit) {
                // Delete initial deposit if payment became 0 or wallet payment
                await connection.query('DELETE FROM purchase_deposits WHERE id = ?', [initialDeposit.id]);
            }

        } else {
            // amtPaid >= totPrice (fully paid or overpaid)
            if (existingCredit) {
                // Fully settle the credit purchase
                await connection.query(`
                    UPDATE credit_purchases 
                    SET VendorId = ?, TotalAmount = ?, AmountPaid = ?, RemainingAmount = 0, Status = 'Settled'
                    WHERE id = ?
                `, [cleanVendorId || null, totPrice.toFixed(2), totPrice.toFixed(2), existingCredit.id]);
            }

            // Handle initial deposit (should match totPrice since it's fully paid)
            if (amtPaid > 0 && !isDepositPayment) {
                const depositAmount = Math.min(amtPaid, totPrice);
                if (initialDeposit) {
                    await connection.query(`
                        UPDATE purchase_deposits 
                        SET VendorId = ?, DepositAmount = ?, AppliedToCreditId = ?, PaymentMethodIds = ?, ReferenceNo = ?, DepositDate = ?
                        WHERE id = ?
                    `, [
                        cleanVendorId || null,
                        depositAmount.toFixed(2),
                        existingCredit ? existingCredit.id : null,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(purchaseDate),
                        initialDeposit.id
                    ]);
                } else {
                    const [depMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM purchase_deposits");
                    const nextDepNum = (depMax[0].maxId || 0) + 1;
                    const depId = `PUD-${nextDepNum}`;

                    await connection.query(`
                        INSERT INTO purchase_deposits (id, PurchaseId, VendorId, DepositAmount, AppliedToCreditId, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `, [
                        depId,
                        purchaseId,
                        cleanVendorId || null,
                        depositAmount.toFixed(2),
                        existingCredit ? existingCredit.id : null,
                        JSON.stringify(pmIds),
                        RefNumber || null,
                        combineDateWithCurrentTime(purchaseDate),
                        `Initial deposit/payment on purchase ${purchaseId}`
                    ]);
                }
            } else if (initialDeposit) {
                await connection.query('DELETE FROM purchase_deposits WHERE id = ?', [initialDeposit.id]);
            }

            // Handle overpayment (wallet balance)
            if (amtPaid > totPrice && cleanVendorId && !isDepositPayment) {
                const excess = amtPaid - totPrice;
                const [walMax] = await connection.query("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM vendor_wallet");
                const nextWalNum = (walMax[0].maxId || 0) + 1;
                const walId = `VWL-${nextWalNum}`;

                await connection.query(`
                    INSERT INTO vendor_wallet (id, VendorId, DepositAmount, UsedAmount, AvailableBalance, SourceDepositId, BankName, PaymentMethodIds, ReferenceNo, DepositDate, Notes)
                    VALUES (?, ?, ?, 0, ?, ?, NULL, ?, ?, ?, ?)
                `, [
                    walId,
                    cleanVendorId,
                    excess.toFixed(2),
                    excess.toFixed(2),
                    purchaseId,
                    JSON.stringify(pmIds),
                    RefNumber || null,
                    combineDateWithCurrentTime(purchaseDate),
                    `Overpayment adjust on Purchase ${purchaseId}`
                ]);

                await syncVendorWalletBalance(connection, cleanVendorId);

                await recordVendorLedgerEntry(connection, {
                    VendorId: cleanVendorId,
                    TransactionType: 'Wallet Deposit',
                    ReferenceId: walId,
                    Detail: RefNumber || `Overpayment adjust on Purchase ${purchaseId}`,
                    Amount: excess,
                    Flow: 'Info',
                    TransactionDate: combineDateWithCurrentTime(purchaseDate)
                });
            }
        }

        // Ensure all associated deposits for this purchase are updated to the new vendor
        await connection.query('UPDATE purchase_deposits SET VendorId = ? WHERE PurchaseId = ?', [cleanVendorId || null, purchaseId]);

        // Sync physical vendor_ledger for this purchase & its initial deposit
        await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase"', [purchaseId]);
        if (initialDeposit) {
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase Deposit"', [initialDeposit.id]);
        }
        if (existingCredit) {
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Credit Created"', [existingCredit.id]);
        }

        const [[updatedCredit]] = await connection.query('SELECT id FROM credit_purchases WHERE PurchaseId = ?', [purchaseId]);
        const [[updatedInitialDep]] = await connection.query("SELECT id, DepositAmount FROM purchase_deposits WHERE PurchaseId = ? AND Notes LIKE 'Initial%'", [purchaseId]);

        if (cleanVendorId) {
            const txDate = combineDateWithCurrentTime(purchaseDate);
            if (updatedCredit) {
                await recordVendorLedgerEntry(connection, {
                    VendorId: cleanVendorId,
                    TransactionType: 'Credit Created',
                    ReferenceId: updatedCredit.id,
                    Detail: `Linked to Purchase: ${purchaseId}`,
                    Amount: totPrice,
                    Flow: 'Info',
                    TransactionDate: txDate
                });
            }
            const [[pmRow]] = cleanPMId ? await connection.query('SELECT name FROM paymentmethod WHERE id = ?', [cleanPMId]) : [[]];
            const pmName = pmRow && pmRow.name ? pmRow.name : 'N/A';
            await recordVendorLedgerEntry(connection, {
                VendorId: cleanVendorId,
                TransactionType: 'Purchase',
                ReferenceId: purchaseId,
                Detail: `${FsNumber || 'Invoice'} (Mode: ${pmName})`,
                Amount: totPrice,
                Flow: 'Debit',
                TransactionDate: txDate
            });
            if (updatedInitialDep && parseFloat(updatedInitialDep.DepositAmount) > 0) {
                await recordVendorLedgerEntry(connection, {
                    VendorId: cleanVendorId,
                    TransactionType: 'Purchase Deposit',
                    ReferenceId: updatedInitialDep.id,
                    Detail: RefNumber || `Initial deposit on purchase ${purchaseId}`,
                    Amount: parseFloat(updatedInitialDep.DepositAmount),
                    Flow: 'Credit',
                    TransactionDate: txDate
                });
            }
            await recalculateVendorLedger(connection, cleanVendorId);
        }
        if (oldVendorId && oldVendorId !== cleanVendorId) {
            await recalculateVendorLedger(connection, oldVendorId);
        }

        // Sync bank_ledger for this purchase
        const [oldBankRows] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase"', [purchaseId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase"', [purchaseId]);
        for (const ob of oldBankRows) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        if (amtPaid > 0 && !isDepositPayment && cleanPMId) {
            let venName = 'Supplier';
            if (cleanVendorId) {
                const [[v]] = await connection.query('SELECT name FROM vendors WHERE id = ?', [cleanVendorId]);
                if (v) venName = v.name;
            }
            await recordBankLedgerEntry(connection, {
                PaymentMethodId: cleanPMId,
                TransactionType: 'Purchase',
                ReferenceId: purchaseId,
                Description: FsNumber ? `Purchase ${purchaseId} (FS: ${FsNumber})` : `Purchase ${purchaseId} payment`,
                Amount: amtPaid,
                DebitAmount: 0,
                CreditAmount: amtPaid,
                Flow: 'Credit',
                CounterpartyName: venName,
                CounterpartyAccount: BankReferenc || null,
                Category: 'Inventory Purchase',
                UserId: cleanUserId,
                TransactionDate: combineDateWithCurrentTime(purchaseDate)
            });
        }

        await connection.commit();
        res.json({ message: 'Purchase updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deletePurchase = async (req, res) => {
    let connection;
    try {
        const purchaseId = req.params.id;
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Lock purchase row & block deletion if already Processed to Bincards
        const [[purchaseRow]] = await connection.query('SELECT status, VendorId FROM purchase WHERE ID = ? FOR UPDATE', [purchaseId]);
        if (!purchaseRow) {
            await connection.rollback();
            return res.status(404).json({ error: 'Purchase not found' });
        }
        if (purchaseRow.status === 'Processed') {
            await connection.rollback();
            return res.status(409).json({ error: 'Cannot delete a processed purchase. It has already moved to Bincards.' });
        }
        const cleanVendorId = purchaseRow.VendorId || null;

        // Check overflow wallet rows created by this purchase — block if already spent
        const [walletsCreated] = await connection.query(
            'SELECT id, UsedAmount FROM vendor_wallet WHERE SourceDepositId = ? OR (SourceDepositId IS NULL AND Notes LIKE ?) FOR UPDATE',
            [purchaseId, `%${purchaseId}%`]
        );
        for (const w of walletsCreated) {
            if (parseFloat(w.UsedAmount || 0) > 0) {
                await connection.rollback();
                return res.status(400).json({ error: `Cannot delete purchase because its overpayment wallet credit (${w.id}) has already been used.` });
            }
        }

        // Remove from bank_ledger and recalculate
        const [oldBank] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase"', [purchaseId]);
        await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase"', [purchaseId]);
        for (const ob of oldBank) {
            await recalculateBankLedger(connection, ob.PaymentMethodId);
        }

        // Reverse stock updates (committed & available)
        const [items] = await connection.query('SELECT ItemId, Quantity FROM purchaseitem WHERE PurchaseId = ?', [purchaseId]);
        for (const item of items) {
            const [itemInfo] = await connection.query('SELECT isService FROM items WHERE id = ?', [item.ItemId]);
            if (itemInfo.length > 0 && !itemInfo[0].isService) {
                const [qRows] = await connection.query('SELECT id, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE', [item.ItemId]);
                if (qRows.length > 0) {
                    const newAvail = Math.max(0, parseFloat(qRows[0].available || 0) - parseFloat(item.Quantity || 0));
                    const newComm = Math.max(0, parseFloat(qRows[0].committed || 0) - parseFloat(item.Quantity || 0));
                    await connection.query('UPDATE quantities SET available = ?, committed = ? WHERE id = ?', [newAvail, newComm, qRows[0].id]);
                }
            }
        }

        // Refund direct wallet payments made on this purchase
        const [directWalletPays] = await connection.query('SELECT * FROM purchase_wallet_payments WHERE PurchaseId = ?', [purchaseId]);
        for (const pwp of directWalletPays) {
            await connection.query('SELECT id FROM vendor_wallet WHERE id = ? FOR UPDATE', [pwp.WalletId]);
            await connection.query(
                'UPDATE vendor_wallet SET AvailableBalance = AvailableBalance + ?, UsedAmount = GREATEST(0, UsedAmount - ?) WHERE id = ?',
                [pwp.AmountApplied, pwp.AmountApplied, pwp.WalletId]
            );
        }
        await connection.query('DELETE FROM purchase_wallet_payments WHERE PurchaseId = ?', [purchaseId]);

        // Refund credit wallet applications
        const [creditRows] = await connection.query('SELECT id FROM credit_purchases WHERE PurchaseId = ?', [purchaseId]);
        const [depositRows] = await connection.query('SELECT id FROM purchase_deposits WHERE PurchaseId = ?', [purchaseId]);
        const [walletApps] = await connection.query('SELECT * FROM vendor_wallet_applications WHERE CreditPurchaseId IN (SELECT id FROM credit_purchases WHERE PurchaseId = ?)', [purchaseId]);
        for (const app of walletApps) {
            await connection.query('SELECT id FROM vendor_wallet WHERE id = ? FOR UPDATE', [app.WalletId]);
            await connection.query(
                'UPDATE vendor_wallet SET AvailableBalance = AvailableBalance + ?, UsedAmount = GREATEST(0, UsedAmount - ?) WHERE id = ?',
                [app.AmountApplied, app.AmountApplied, app.WalletId]
            );
        }
        await connection.query('DELETE FROM vendor_wallet_applications WHERE CreditPurchaseId IN (SELECT id FROM credit_purchases WHERE PurchaseId = ?)', [purchaseId]);

        for (const w of walletsCreated) {
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Wallet Deposit"', [w.id]);
            await connection.query('DELETE FROM vendor_wallet WHERE id = ?', [w.id]);
        }

        // Clean up bank_ledger for any purchase_deposits belonging to this purchase
        for (const dep of depositRows) {
            const [depBank] = await connection.query('SELECT PaymentMethodId FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Vendor Payment"', [dep.id]);
            await connection.query('DELETE FROM bank_ledger WHERE ReferenceId = ? AND TransactionType = "Vendor Payment"', [dep.id]);
            for (const dbRow of depBank) {
                await recalculateBankLedger(connection, dbRow.PaymentMethodId);
            }
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase Deposit"', [dep.id]);
        }
        for (const cr of creditRows) {
            await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType IN ("Credit Created", "Wallet Applied")', [cr.id]);
        }
        await connection.query('DELETE FROM vendor_ledger WHERE ReferenceId = ? AND TransactionType = "Purchase"', [purchaseId]);

        await connection.query('DELETE FROM purchase_deposits WHERE PurchaseId = ?', [purchaseId]);
        await connection.query('DELETE FROM credit_purchases WHERE PurchaseId = ?', [purchaseId]);
        await connection.query('DELETE FROM purchase WHERE ID = ?', [purchaseId]);

        if (cleanVendorId) {
            await syncVendorWalletBalance(connection, cleanVendorId);
            await recalculateVendorLedger(connection, cleanVendorId);
        }

        await connection.commit();
        res.json({ message: 'Purchase deleted successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
