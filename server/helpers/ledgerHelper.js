const db = require('../config/db');

/**
 * Record a single entry into customer_ledger and compute its running balance.
 * Uses row-locking (FOR UPDATE) to prevent race conditions during concurrent inserts.
 */
async function recordCustomerLedgerEntry(connection, {
    CustomerId,
    TransactionType,
    ReferenceId,
    Detail = '',
    DebitAmount = 0,
    CreditAmount = 0,
    Amount = 0,
    Flow = 'Info',
    TransactionDate = new Date()
}) {
    const conn = connection || db;

    // 1. Get the latest running balance for this customer
    const [[latestRow]] = await conn.query(`
        SELECT RunningBalance 
        FROM customer_ledger 
        WHERE CustomerId = ? 
        ORDER BY TransactionDate DESC, id DESC 
        LIMIT 1 
        FOR UPDATE
    `, [CustomerId]);

    let runningBal = latestRow ? parseFloat(latestRow.RunningBalance || 0) : 0;
    const amt = parseFloat(Amount || DebitAmount || CreditAmount || 0);

    let debit = parseFloat(DebitAmount || 0);
    let credit = parseFloat(CreditAmount || 0);

    if (Flow === 'Debit') {
        debit = amt;
        runningBal += amt;
    } else if (Flow === 'Credit') {
        credit = amt;
        runningBal -= amt;
    }

    const [result] = await conn.query(`
        INSERT INTO customer_ledger 
        (CustomerId, TransactionType, ReferenceId, Detail, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, TransactionDate)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
        CustomerId,
        TransactionType,
        String(ReferenceId),
        Detail,
        debit.toFixed(2),
        credit.toFixed(2),
        amt.toFixed(2),
        Flow,
        runningBal.toFixed(2),
        TransactionDate
    ]);

    return { id: result.insertId, runningBalance: runningBal.toFixed(2) };
}

/**
 * Record a single entry into vendor_ledger and compute its running balance.
 */
async function recordVendorLedgerEntry(connection, {
    VendorId,
    TransactionType,
    ReferenceId,
    Detail = '',
    DebitAmount = 0,
    CreditAmount = 0,
    Amount = 0,
    Flow = 'Info',
    TransactionDate = new Date()
}) {
    const conn = connection || db;

    const [[latestRow]] = await conn.query(`
        SELECT RunningBalance 
        FROM vendor_ledger 
        WHERE VendorId = ? 
        ORDER BY TransactionDate DESC, id DESC 
        LIMIT 1 
        FOR UPDATE
    `, [VendorId]);

    let runningBal = latestRow ? parseFloat(latestRow.RunningBalance || 0) : 0;
    const amt = parseFloat(Amount || DebitAmount || CreditAmount || 0);

    let debit = parseFloat(DebitAmount || 0);
    let credit = parseFloat(CreditAmount || 0);

    if (Flow === 'Debit') {
        debit = amt;
        runningBal += amt;
    } else if (Flow === 'Credit') {
        credit = amt;
        runningBal -= amt;
    }

    const [result] = await conn.query(`
        INSERT INTO vendor_ledger 
        (VendorId, TransactionType, ReferenceId, Detail, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, TransactionDate)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
        VendorId,
        TransactionType,
        String(ReferenceId),
        Detail,
        debit.toFixed(2),
        credit.toFixed(2),
        amt.toFixed(2),
        Flow,
        runningBal.toFixed(2),
        TransactionDate
    ]);

    return { id: result.insertId, runningBalance: runningBal.toFixed(2) };
}

/**
 * Recalculates all running balances for a specific customer.
 * Useful when past entries are deleted, edited, or reversed.
 */
async function recalculateCustomerLedger(connection, customerId) {
    const conn = connection || db;

    const [rows] = await conn.query(`
        SELECT id, DebitAmount, CreditAmount, Amount, Flow, TransactionDate 
        FROM customer_ledger 
        WHERE CustomerId = ? 
        ORDER BY TransactionDate ASC, id ASC
    `, [customerId]);

    let runningBal = 0;
    for (const row of rows) {
        const amt = parseFloat(row.Amount || 0);
        if (row.Flow === 'Debit') {
            runningBal += amt;
        } else if (row.Flow === 'Credit') {
            runningBal -= amt;
        }

        await conn.query(`
            UPDATE customer_ledger 
            SET RunningBalance = ? 
            WHERE id = ?
        `, [runningBal.toFixed(2), row.id]);
    }

    return runningBal.toFixed(2);
}

/**
 * Recalculates all running balances for a specific vendor.
 */
async function recalculateVendorLedger(connection, vendorId) {
    const conn = connection || db;

    const [rows] = await conn.query(`
        SELECT id, DebitAmount, CreditAmount, Amount, Flow, TransactionDate 
        FROM vendor_ledger 
        WHERE VendorId = ? 
        ORDER BY TransactionDate ASC, id ASC
    `, [vendorId]);

    let runningBal = 0;
    for (const row of rows) {
        const amt = parseFloat(row.Amount || 0);
        if (row.Flow === 'Debit') {
            runningBal += amt;
        } else if (row.Flow === 'Credit') {
            runningBal -= amt;
        }

        await conn.query(`
            UPDATE vendor_ledger 
            SET RunningBalance = ? 
            WHERE id = ?
        `, [runningBal.toFixed(2), row.id]);
    }

    return runningBal.toFixed(2);
}

/**
 * Record a single entry into bank_ledger and compute its running balance.
 * Flow 'Debit' = Inflow (Money In / Deposit / Sale) -> runningBal += Amount
 * Flow 'Credit' = Outflow (Money Out / Withdrawal / Purchase / Expense) -> runningBal -= Amount
 */
async function recordBankLedgerEntry(connection, {
    PaymentMethodId,
    TransactionType,
    ReferenceId = null,
    Description = '',
    DebitAmount = 0,
    CreditAmount = 0,
    Amount = 0,
    Flow = 'Debit',
    CounterpartyName = '',
    CounterpartyAccount = '',
    Category = 'General',
    Reconciled = 0,
    UserId = null,
    TransactionDate = new Date()
}) {
    const conn = connection || db;
    if (!PaymentMethodId) return null;

    const [[latestRow]] = await conn.query(`
        SELECT RunningBalance 
        FROM bank_ledger 
        WHERE PaymentMethodId = ? 
        ORDER BY TransactionDate DESC, id DESC 
        LIMIT 1 
        FOR UPDATE
    `, [PaymentMethodId]);

    let runningBal = latestRow ? parseFloat(latestRow.RunningBalance || 0) : 0;
    
    // If this is the very first ledger row, check if the account has an OpeningBalance configured
    if (!latestRow) {
        const [[pm]] = await conn.query('SELECT OpeningBalance FROM paymentmethod WHERE id = ?', [PaymentMethodId]);
        if (pm && pm.OpeningBalance) {
            runningBal = parseFloat(pm.OpeningBalance || 0);
        }
    }

    const amt = parseFloat(Amount || DebitAmount || CreditAmount || 0);
    let debit = parseFloat(DebitAmount || 0);
    let credit = parseFloat(CreditAmount || 0);

    if (Flow === 'Debit') {
        debit = amt;
        runningBal += amt;
    } else if (Flow === 'Credit') {
        credit = amt;
        runningBal -= amt;
    }

    const [result] = await conn.query(`
        INSERT INTO bank_ledger 
        (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, CounterpartyAccount, Category, Reconciled, UserId, TransactionDate)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
        PaymentMethodId,
        TransactionType,
        ReferenceId ? String(ReferenceId) : null,
        Description,
        debit.toFixed(2),
        credit.toFixed(2),
        amt.toFixed(2),
        Flow,
        runningBal.toFixed(2),
        CounterpartyName || null,
        CounterpartyAccount || null,
        Category || 'General',
        Reconciled ? 1 : 0,
        UserId || null,
        TransactionDate
    ]);

    // Keep cached CurrentBalance updated on paymentmethod table
    await conn.query('UPDATE paymentmethod SET CurrentBalance = ? WHERE id = ?', [runningBal.toFixed(2), PaymentMethodId]);

    return { id: result.insertId, runningBalance: runningBal.toFixed(2) };
}

/**
 * Recalculates all running balances for a specific bank / payment method.
 */
async function recalculateBankLedger(connection, paymentMethodId) {
    const conn = connection || db;
    if (!paymentMethodId) return 0;

    const [[pm]] = await conn.query('SELECT OpeningBalance FROM paymentmethod WHERE id = ?', [paymentMethodId]);
    let runningBal = pm && pm.OpeningBalance ? parseFloat(pm.OpeningBalance) : 0;

    const [rows] = await conn.query(`
        SELECT id, Amount, Flow 
        FROM bank_ledger 
        WHERE PaymentMethodId = ? 
        ORDER BY TransactionDate ASC, id ASC
    `, [paymentMethodId]);

    for (const row of rows) {
        const amt = parseFloat(row.Amount || 0);
        if (row.Flow === 'Debit') {
            runningBal += amt;
        } else if (row.Flow === 'Credit') {
            runningBal -= amt;
        }

        await conn.query(`
            UPDATE bank_ledger 
            SET RunningBalance = ? 
            WHERE id = ?
        `, [runningBal.toFixed(2), row.id]);
    }

    await conn.query('UPDATE paymentmethod SET CurrentBalance = ? WHERE id = ?', [runningBal.toFixed(2), paymentMethodId]);
    return runningBal.toFixed(2);
}

module.exports = {
    recordCustomerLedgerEntry,
    recordVendorLedgerEntry,
    recordBankLedgerEntry,
    recalculateCustomerLedger,
    recalculateVendorLedger,
    recalculateBankLedger
};
