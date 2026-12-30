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

    // 1. Get the latest running balance & timestamp for this customer (row-locked)
    const [[latestRow]] = await conn.query(`
        SELECT RunningBalance, TransactionDate 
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

    // If this entry is backdated before the latest ledger timestamp, recalculate all running balances chronologically
    if (latestRow && latestRow.TransactionDate && new Date(TransactionDate) < new Date(latestRow.TransactionDate)) {
        const recalcBal = await recalculateCustomerLedger(conn, CustomerId);
        return { id: result.insertId, runningBalance: recalcBal };
    }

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

    // If backdated relative to the previous latest row, recalculate chronological running balances
    if (latestRow && latestRow.TransactionDate && new Date(TransactionDate) < new Date(latestRow.TransactionDate)) {
        const finalBal = await recalculateVendorLedger(conn, VendorId);
        return { id: result.insertId, runningBalance: finalBal };
    }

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
        FOR UPDATE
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
        FOR UPDATE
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

const isCashAccountType = (accountType) => String(accountType || '').toLowerCase().includes('cash');

const BANK_LEDGER_ORDER_SQL = `
    DATE(TransactionDate) ASC,
    CASE WHEN TransactionType = 'Opening Balance' THEN 0 ELSE 1 END ASC,
    CreatedAt ASC,
    id ASC
`;

/**
 * Record a single entry into bank_ledger and compute its chronological running balance.
 * bank_ledger is the single source of truth — NEVER seed from paymentmethod.OpeningBalance
 * (Opening Balance is stored as its own row in bank_ledger).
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
    TransferGroupId = null,
    TransactionDate = new Date(),
    enforceNonNegative = false
}) {
    const conn = connection || db;
    if (!PaymentMethodId) return null;

    const amt = parseFloat(Amount || DebitAmount || CreditAmount || 0);
    let debit = parseFloat(DebitAmount || 0);
    let credit = parseFloat(CreditAmount || 0);

    if (Flow === 'Debit') {
        debit = amt;
        credit = 0;
    } else if (Flow === 'Credit') {
        credit = amt;
        debit = 0;
    }

    const [result] = await conn.query(`
        INSERT INTO bank_ledger 
        (PaymentMethodId, TransactionType, ReferenceId, Description, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, CounterpartyName, CounterpartyAccount, Category, Reconciled, UserId, TransferGroupId, TransactionDate)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, ?, ?, ?, ?, ?, ?)
    `, [
        PaymentMethodId,
        TransactionType,
        ReferenceId ? String(ReferenceId) : null,
        Description,
        debit.toFixed(2),
        credit.toFixed(2),
        amt.toFixed(2),
        Flow,
        CounterpartyName || null,
        CounterpartyAccount || null,
        Category || 'General',
        Reconciled ? 1 : 0,
        UserId || null,
        TransferGroupId || null,
        TransactionDate
    ]);

    const finalBalance = await recalculateBankLedger(conn, PaymentMethodId, { enforceNonNegative });
    return { id: result.insertId, runningBalance: finalBalance };
}

/**
 * Shared Non-Negative Timeline Validator.
 * - Cash accounts: allows negative balances and returns { ok: true, allowsNegative: true, minBalance, endingBalance }.
 * - Bank & Mobile Wallet accounts: walks all bank_ledger rows in strict Transaction-Date chronological order;
 *   throws a structured 400 error if any point in the timeline drops below -0.005 ETB.
 */
async function assertNonNegativeBankTimeline(connection, paymentMethodId) {
    const conn = connection || db;
    if (!paymentMethodId) return { ok: true, allowsNegative: true, minBalance: 0, endingBalance: 0 };

    const [[pm]] = await conn.query(
        'SELECT id, name, COALESCE(AccountType, "Bank") AS AccountType FROM paymentmethod WHERE id = ? FOR UPDATE',
        [paymentMethodId]
    );
    if (!pm) return { ok: true, allowsNegative: true, minBalance: 0, endingBalance: 0 };

    const [rows] = await conn.query(`
        SELECT id, Amount, Flow, TransactionDate, TransactionType
        FROM bank_ledger
        WHERE PaymentMethodId = ?
        ORDER BY ${BANK_LEDGER_ORDER_SQL}
        FOR UPDATE
    `, [paymentMethodId]);

    const allowsNegative = isCashAccountType(pm.AccountType);
    let running = 0;
    let minBalance = 0;

    for (const row of rows) {
        const amt = parseFloat(row.Amount || 0);
        if (row.Flow === 'Debit') running += amt;
        else if (row.Flow === 'Credit') running -= amt;

        if (running < minBalance) minBalance = running;

        if (!allowsNegative && running < -0.005) {
            const dateStr = row.TransactionDate ? new Date(row.TransactionDate).toISOString().slice(0, 10) : 'selected date';
            const err = new Error(
                `Blocked: ${pm.name} (${pm.AccountType}) cannot drop below 0 ETB. Balance on ${dateStr} would reach ${running.toFixed(2)} ETB. Record the prior deposit first or check the Transaction Date.`
            );
            err.statusCode = 400;
            err.code = 'NEGATIVE_BANK_BALANCE';
            throw err;
        }
    }

    return {
        ok: true,
        allowsNegative,
        minBalance: Number(minBalance.toFixed(2)),
        endingBalance: Number(running.toFixed(2))
    };
}

/**
 * Recalculates all running balances for a specific bank / payment method
 * strictly in user-entered TransactionDate chronological order starting from 0.
 * When enforceNonNegative is true, Bank & Mobile Wallet accounts are prevented
 * from dipping below 0.00 at any point in the chronological timeline.
 */
async function recalculateBankLedger(connection, paymentMethodId, options = {}) {
    const conn = connection || db;
    if (!paymentMethodId) return '0.00';

    const { enforceNonNegative = false } = options || {};

    const [[pm]] = await conn.query(
        'SELECT id, name, COALESCE(AccountType, "Bank") AS AccountType FROM paymentmethod WHERE id = ? FOR UPDATE',
        [paymentMethodId]
    );

    const [rows] = await conn.query(`
        SELECT id, Amount, Flow, RunningBalance, TransactionDate, TransactionType
        FROM bank_ledger
        WHERE PaymentMethodId = ?
        ORDER BY ${BANK_LEDGER_ORDER_SQL}
        FOR UPDATE
    `, [paymentMethodId]);

    const allowNegative = isCashAccountType(pm?.AccountType);
    let runningBal = 0;

    for (const row of rows) {
        const amt = parseFloat(row.Amount || 0);
        if (row.Flow === 'Debit') {
            runningBal += amt;
        } else if (row.Flow === 'Credit') {
            runningBal -= amt;
        }

        if (enforceNonNegative && !allowNegative && runningBal < -0.005) {
            const dt = row.TransactionDate ? new Date(row.TransactionDate).toISOString().slice(0, 10) : 'selected date';
            const err = new Error(
                `Blocked: ${pm?.name || 'Account'} (${pm?.AccountType || 'Bank'}) cannot drop below 0 ETB. Balance on ${dt} would reach ${runningBal.toFixed(2)} ETB. Record the prior deposit first or check the Transaction Date.`
            );
            err.statusCode = 400;
            err.code = 'NEGATIVE_BANK_BALANCE';
            throw err;
        }

        const formatted = runningBal.toFixed(2);
        if (Number(row.RunningBalance || 0).toFixed(2) !== formatted) {
            await conn.query('UPDATE bank_ledger SET RunningBalance = ? WHERE id = ?', [formatted, row.id]);
        }
    }

    const finalBal = runningBal.toFixed(2);
    await conn.query('UPDATE paymentmethod SET CurrentBalance = ? WHERE id = ?', [finalBal, paymentMethodId]);
    return finalBal;
}

module.exports = {
    recordCustomerLedgerEntry,
    recordVendorLedgerEntry,
    recordBankLedgerEntry,
    recalculateCustomerLedger,
    recalculateVendorLedger,
    recalculateBankLedger,
    assertNonNegativeBankTimeline,
    isCashAccountType,
    BANK_LEDGER_ORDER_SQL
};
