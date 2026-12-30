import React, { useState, useEffect, useRef, useMemo } from 'react';
import axios from 'axios';
import {
    X, ArrowRightLeft, Plus, Trash2, Edit2, CheckCircle, Clock, Lock,
    RefreshCw, AlertTriangle, Tag, FileText, Printer
} from 'lucide-react';
import { formatERPDate } from '../../../utils/calendarMode';
import { printElement } from '../../../utils/printUtils';
import API_URL from '../config';

const API_FINANCE = `${API_URL}/finance`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isCashType = (t) => String(t || '').toLowerCase().includes('cash');

const fmtDate = (d, calendarMode) => formatERPDate(d, calendarMode);

const fmtDateTime = (d) => {
    if (!d) return '—';
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return String(d);
    return dt.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/**
 * Simulate inserting a hypothetical entry on `txDateStr` (YYYY-MM-DD) into an account's
 * chronological ledger timeline. Returns:
 * - balanceOnTxDateBefore
 * - balanceOnTxDateAfter
 * - endingBalanceBefore
 * - endingBalanceAfter
 * - violation: { date, balance } | null (earliest date where running balance < -0.005)
 */
function simulateTimelineImpact(transactions = [], txDateStr, signedDelta) {
    const asc = [...transactions].sort((a, b) => {
        const dA = a.TransactionDate ? new Date(a.TransactionDate).toISOString().slice(0, 10) : '';
        const dB = b.TransactionDate ? new Date(b.TransactionDate).toISOString().slice(0, 10) : '';
        if (dA !== dB) return dA.localeCompare(dB);
        const oA = a.TransactionType === 'Opening Balance' ? 0 : 1;
        const oB = b.TransactionType === 'Opening Balance' ? 0 : 1;
        if (oA !== oB) return oA - oB;
        return Number(a.id || 0) - Number(b.id || 0);
    });

    const targetDate = txDateStr || new Date().toISOString().slice(0, 10);
    let balBeforeOnDate = 0;
    let endingBefore = 0;
    let runningWithNew = 0;
    let inserted = false;
    let violation = null;

    for (const row of asc) {
        const rDate = row.TransactionDate ? new Date(row.TransactionDate).toISOString().slice(0, 10) : '';
        const delta = row.Flow === 'Debit' ? parseFloat(row.Amount || 0) : row.Flow === 'Credit' ? -parseFloat(row.Amount || 0) : 0;

        if (!inserted && rDate > targetDate) {
            runningWithNew += signedDelta;
            inserted = true;
            if (!violation && runningWithNew < -0.005) {
                violation = { date: targetDate, balance: runningWithNew };
            }
        }

        if (rDate <= targetDate) balBeforeOnDate += delta;
        endingBefore += delta;
        runningWithNew += delta;

        if (inserted && !violation && runningWithNew < -0.005) {
            violation = { date: rDate, balance: runningWithNew };
        }
    }

    if (!inserted) {
        runningWithNew += signedDelta;
        if (!violation && runningWithNew < -0.005) {
            violation = { date: targetDate, balance: runningWithNew };
        }
    }

    return {
        balanceOnTxDateBefore: balBeforeOnDate,
        balanceOnTxDateAfter: balBeforeOnDate + signedDelta,
        endingBalanceBefore: endingBefore,
        endingBalanceAfter: endingBefore + signedDelta,
        violation
    };
}

/* ───────────────────────────────────────────────────────────────────────────
   1. ACCOUNT 360° DETAIL OVERLAY (Row Click on Accounts Table)
   ─────────────────────────────────────────────────────────────────────────── */
export const AccountDetailModal = ({
    account,
    calendarMode = 'GC',
    canAdd,
    canEdit,
    canDelete,
    onClose,
    onViewStatement,
    onRecordEntry,
    onTransfer,
    onReplenish,
    onRecalculate,
    onEdit,
    onDelete
}) => {
    const [confirmDel, setConfirmDel] = useState(false);
    const [recentEntries, setRecentEntries] = useState([]);
    const [loadingRecent, setLoadingRecent] = useState(false);
    const printRef = useRef(null);

    useEffect(() => {
        setConfirmDel(false);
        if (!account?.id) return;
        let cancelled = false;
        setLoadingRecent(true);
        axios.get(`${API_FINANCE}/ledger/${account.id}`)
            .then(res => {
                if (!cancelled) setRecentEntries((res.data?.transactions || []).slice(0, 6));
            })
            .catch(() => { if (!cancelled) setRecentEntries([]); })
            .finally(() => { if (!cancelled) setLoadingRecent(false); });
        return () => { cancelled = true; };
    }, [account?.id]);

    if (!account) return null;

    const bookBal = parseFloat(account.BookBalance ?? account.CurrentBalance ?? 0);
    const recBal = parseFloat(account.ReconciledBalance || 0);
    const variance = bookBal - recBal;
    const isCash = isCashType(account.AccountType);
    const needsReplenish = isCash && bookBal < -0.005;
    const isLocked = Number(account.transactionCount || 0) > 0;

    return (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw', maxWidth: 780, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                        <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginBottom: 4 }}>
                            <span className="erp-id-accent">ACC-{account.id}</span> · {account.AccountType || 'Bank'}
                            {account.AccountNo ? ` · #${account.AccountNo}` : ''}
                        </div>
                        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{account.name}</h3>
                        <div style={{ fontSize: 12.5, color: 'var(--erp-muted)', marginTop: 2 }}>
                            Holder: {account.HolderName || 'Company Account'}
                            {account.OpeningBalanceDate ? ` · Opened ${fmtDate(account.OpeningBalanceDate, calendarMode)}` : ''}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                <div ref={printRef} style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
                    {needsReplenish && (
                        <div className="no-print" style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                            padding: '10px 14px', borderRadius: 8, marginBottom: 16,
                            background: 'rgba(217,119,6,0.12)', border: '1px solid rgba(217,119,6,0.4)', fontSize: 12.5
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#d97706' }}>
                                <AlertTriangle size={16} />
                                <span><strong>Replenish Cash:</strong> Negative petty cash balance of <strong>ETB {fmtETB(bookBal)}</strong>.</span>
                            </div>
                            {canAdd && (
                                <button type="button" className="erp-btn active" style={{ whiteSpace: 'nowrap' }} onClick={() => onReplenish(account)}>
                                    <ArrowRightLeft size={13} /> Replenish Now
                                </button>
                            )}
                        </div>
                    )}

                    {/* 5-Card Account 360° Strip */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: 12 }} className="tabular-nums">
                        <div style={{ padding: '11px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Book Balance</div>
                            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 3, color: bookBal < 0 ? '#d97706' : 'var(--erp-text)' }}>
                                ETB {fmtETB(bookBal)}
                            </div>
                        </div>
                        <div style={{ padding: '11px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Reconciled Balance</div>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 3, color: '#16a34a' }}>
                                ETB {fmtETB(recBal)}
                            </div>
                        </div>
                        <div style={{ padding: '11px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Unreconciled Variance</div>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 3, color: Math.abs(variance) > 0.005 ? '#d97706' : 'var(--erp-muted)' }}>
                                ETB {fmtETB(variance)}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>{Number(account.PendingCount || 0)} pending entries</div>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }} className="tabular-nums">
                        <div style={{ padding: '9px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                            <span style={{ color: 'var(--erp-muted)' }}>Total Inflow</span>
                            <strong style={{ color: '#16a34a' }}>+ETB {fmtETB(account.totalInflow)}</strong>
                        </div>
                        <div style={{ padding: '9px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                            <span style={{ color: 'var(--erp-muted)' }}>Total Outflow</span>
                            <strong style={{ color: 'var(--erp-danger)' }}>-ETB {fmtETB(account.totalOutflow)}</strong>
                        </div>
                    </div>

                    {/* Quick Action Buttons */}
                    <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                        <button type="button" className="erp-btn active" onClick={() => onViewStatement(account)}>
                            <FileText size={14} /> Open Full Account Ledger
                        </button>
                        {canAdd && (
                            <>
                                <button type="button" className="erp-btn" onClick={() => onRecordEntry(account)}>
                                    <Plus size={14} /> Record Entry
                                </button>
                                <button type="button" className="erp-btn" onClick={() => onTransfer(account)}>
                                    <ArrowRightLeft size={14} /> Transfer Funds
                                </button>
                            </>
                        )}
                        {canEdit && (
                            <button type="button" className="erp-btn" onClick={() => onRecalculate(account)}>
                                <RefreshCw size={14} /> Recalculate
                            </button>
                        )}
                    </div>

                    {/* Latest 6 Entries */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                            Latest 6 Ledger Entries
                        </div>
                        <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>Ordered by Transaction Date</span>
                    </div>
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 14 }}>
                        <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', color: 'var(--erp-muted)', fontSize: 11 }}>
                                <tr>
                                    <th style={{ padding: '8px 10px' }}>Tx Date</th>
                                    <th style={{ padding: '8px 10px' }}>Type · Ref</th>
                                    <th style={{ padding: '8px 10px' }}>Category</th>
                                    <th style={{ padding: '8px 10px' }} className="text-end">Amount</th>
                                    <th style={{ padding: '8px 10px' }} className="text-end">Running Bal</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loadingRecent ? (
                                    <tr><td colSpan={5} style={{ padding: 14, textAlign: 'center', color: 'var(--erp-muted)' }}>Loading recent entries...</td></tr>
                                ) : recentEntries.length === 0 ? (
                                    <tr><td colSpan={5} style={{ padding: 14, textAlign: 'center', color: 'var(--erp-muted)' }}>No ledger entries recorded yet.</td></tr>
                                ) : recentEntries.map(r => (
                                    <tr key={r.id} style={{ borderTop: '1px solid var(--erp-border)' }}>
                                        <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>{fmtDate(r.TransactionDate, calendarMode)}</td>
                                        <td style={{ padding: '8px 10px' }}>
                                            <strong>{r.TransactionType}</strong>
                                            {r.ReferenceId ? <span style={{ color: 'var(--erp-muted)' }}> · {r.ReferenceId}</span> : ''}
                                        </td>
                                        <td style={{ padding: '8px 10px', color: 'var(--erp-muted)' }}>{r.Category || 'General'}</td>
                                        <td style={{ padding: '8px 10px', fontWeight: 700, color: r.Flow === 'Debit' ? '#16a34a' : 'var(--erp-danger)' }} className="text-end">
                                            {r.Flow === 'Debit' ? '+' : '-'}{fmtETB(r.Amount)}
                                        </td>
                                        <td style={{ padding: '8px 10px', fontWeight: 700 }} className="text-end">
                                            {fmtETB(r.RunningBalance)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {isLocked && (
                        <div className="no-print" style={{
                            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 8,
                            background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)', fontSize: 12
                        }}>
                            <Lock size={14} style={{ color: '#d97706', flexShrink: 0 }} />
                            <span>Delete locked because this account has {account.transactionCount} financial ledger entries.</span>
                        </div>
                    )}
                </div>

                <div className="no-print" style={{ padding: '12px 22px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                        {canDelete && !isLocked ? (
                            confirmDel ? (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 12, color: 'var(--erp-danger)', fontWeight: 600 }}>Delete account?</span>
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete(account.id)}>Confirm</button>
                                    <button type="button" className="erp-btn" onClick={() => setConfirmDel(false)}>Cancel</button>
                                </div>
                            ) : (
                                <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDel(true)}>
                                    <Trash2 size={14} /> Delete
                                </button>
                            )
                        ) : (
                            <span style={{ fontSize: 12, color: 'var(--erp-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <Lock size={13} /> Delete locked
                            </span>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="erp-btn" onClick={() => printRef.current && printElement(printRef.current, `Account_Summary_${account.name}`)}>
                            <Printer size={14} /> Print Summary
                        </button>
                        {canEdit && (
                            <button type="button" className="erp-btn active" onClick={() => onEdit(account)}>
                                <Edit2 size={14} /> Edit Account
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   2. TRANSACTION DETAIL VOUCHER OVERLAY (Row Click on Ledger / Reconciliation)
   ─────────────────────────────────────────────────────────────────────────── */
export const TransactionDetailModal = ({
    tx,
    accountName,
    calendarMode = 'GC',
    canEdit,
    canDelete,
    onClose,
    onToggleReconcile,
    onDelete
}) => {
    const [confirmDel, setConfirmDel] = useState(false);
    const voucherRef = useRef(null);
    useEffect(() => { setConfirmDel(false); }, [tx?.id]);
    if (!tx) return null;

    const protectedTypes = [
        'Opening Balance', 'Sale', 'Purchase', 'Sale Deposit',
        'Purchase Deposit', 'Wallet Deposit', 'Customer Payment', 'Vendor Payment'
    ];
    const isSystemLocked = protectedTypes.includes(tx.TransactionType);
    const isTransfer = tx.TransactionType === 'Transfer In' || tx.TransactionType === 'Transfer Out';
    const isReconciled = Number(tx.Reconciled) === 1;
    const isCounterReconciled = isTransfer && Number(tx.counterReconciled) === 1;

    const deleteLockReason = isSystemLocked
        ? (tx.TransactionType === 'Opening Balance'
            ? 'Opening Balance entries are managed via Edit Account.'
            : `System-linked ${tx.TransactionType} (${tx.ReferenceId || 'system'}). Manage from Sales/Purchases.`)
        : isReconciled
            ? 'Entry is already reconciled. Mark Pending first before deleting.'
            : isCounterReconciled
                ? `Linked counter-leg (${tx.counterAccountName || 'counter account'}) is reconciled. Unreconcile both legs first.`
                : null;

    return (
        <div className="modal-overlay" style={{ zIndex: 1210 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 640, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                            Voucher · {tx.TransactionType} #{tx.id}
                        </h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }}>
                            {tx.AccountName || accountName} · Tx Date: {fmtDate(tx.TransactionDate, calendarMode)}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                <div ref={voucherRef} style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }} className="tabular-nums">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                        <div style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{tx.Flow === 'Debit' ? 'Money In (Debit)' : 'Money Out (Credit)'}</div>
                            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 3, color: tx.Flow === 'Debit' ? '#16a34a' : 'var(--erp-danger)' }}>
                                {tx.Flow === 'Debit' ? '+' : '-'}ETB {fmtETB(tx.Amount)}
                            </div>
                        </div>
                        <div style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Account Running Balance After Entry</div>
                            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 3, color: parseFloat(tx.RunningBalance) < 0 ? 'var(--erp-danger)' : 'var(--erp-text)' }}>
                                ETB {fmtETB(tx.RunningBalance)}
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 12.5, paddingBottom: 14, borderBottom: '1px solid var(--erp-border)', marginBottom: 14 }}>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Transaction Date (Ledger Sort Date)</div>
                            <div style={{ fontWeight: 700 }}>{fmtDate(tx.TransactionDate, calendarMode)}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Recorded At / By (Audit Trail)</div>
                            <div style={{ fontWeight: 600 }}>{fmtDateTime(tx.CreatedAt)} · {tx.RecordedByName || tx.userName || 'System'}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Reference #</div>
                            <div style={{ fontWeight: 600 }}>{tx.ReferenceId || '—'}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Category</div>
                            <div style={{ fontWeight: 600 }}>{tx.Category || 'General'}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Counterparty</div>
                            <div style={{ fontWeight: 600 }}>{tx.CounterpartyName || '—'}{tx.CounterpartyAccount ? ` (${tx.CounterpartyAccount})` : ''}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Statement Reconciliation</div>
                            <div style={{ fontWeight: 700, color: isReconciled ? '#16a34a' : '#d97706' }}>
                                {isReconciled ? 'Reconciled (Verified)' : 'Pending Verification'}
                            </div>
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Memo / Description</div>
                            <div style={{ fontWeight: 500 }}>{tx.Description || '—'}</div>
                        </div>
                    </div>

                    {isTransfer && (
                        <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)', fontSize: 12, marginBottom: 14 }}>
                            <div style={{ fontWeight: 700, marginBottom: 4 }}>Linked Internal Transfer Counter-Leg</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, color: 'var(--erp-muted)' }}>
                                <span>Group: <strong className="erp-id-accent">{tx.TransferGroupId || 'Legacy'}</strong></span>
                                <span>Counter-Account: <strong style={{ color: 'var(--erp-text)' }}>{tx.counterAccountName || tx.CounterpartyName || '—'}</strong></span>
                                <span>Counter-Leg Status: <strong style={{ color: isCounterReconciled ? '#16a34a' : '#d97706' }}>{isCounterReconciled ? 'Reconciled' : 'Pending'}</strong></span>
                            </div>
                        </div>
                    )}

                    {deleteLockReason && (
                        <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 6, background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)', fontSize: 12 }}>
                            <Lock size={14} style={{ color: '#d97706', flexShrink: 0 }} />
                            <span>{deleteLockReason}</span>
                        </div>
                    )}
                </div>

                <div className="no-print" style={{ padding: '12px 20px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                        {canDelete && !deleteLockReason && (
                            confirmDel ? (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 12, color: 'var(--erp-danger)', fontWeight: 600 }}>
                                        {isTransfer ? 'Delete both transfer legs?' : 'Delete entry?'}
                                    </span>
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete(tx.id)}>Confirm</button>
                                    <button type="button" className="erp-btn" onClick={() => setConfirmDel(false)}>Cancel</button>
                                </div>
                            ) : (
                                <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDel(true)}>
                                    <Trash2 size={14} /> {isTransfer ? 'Delete Transfer Pair' : 'Delete Entry'}
                                </button>
                            )
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="erp-btn" onClick={() => voucherRef.current && printElement(voucherRef.current, `Voucher_${tx.id}`)}>
                            <Printer size={14} /> Print Voucher
                        </button>
                        {canEdit && (
                            <button type="button" className="erp-btn active" onClick={() => onToggleReconcile(tx)}>
                                {isReconciled ? <Clock size={14} /> : <CheckCircle size={14} />}
                                {isReconciled ? 'Mark Pending' : 'Mark Reconciled'}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   3. CREATE / EDIT ACCOUNT MODAL
   ─────────────────────────────────────────────────────────────────────────── */
export const AccountFormModal = ({ isOpen, initialAccount, saving, errorMsg = '', onClose, onSave }) => {
    const [form, setForm] = useState({
        id: null, name: '', AccountNo: '', HolderName: '', AccountType: 'Bank',
        OpeningBalance: '', OpeningBalanceDate: new Date().toISOString().split('T')[0]
    });

    useEffect(() => {
        if (isOpen) {
            if (initialAccount) {
                setForm({
                    id: initialAccount.id,
                    name: initialAccount.name || '',
                    AccountNo: initialAccount.AccountNo || '',
                    HolderName: initialAccount.HolderName || '',
                    AccountType: initialAccount.AccountType || 'Bank',
                    OpeningBalance: initialAccount.OpeningBalance ?? '',
                    OpeningBalanceDate: initialAccount.OpeningBalanceDate
                        ? new Date(initialAccount.OpeningBalanceDate).toISOString().split('T')[0]
                        : new Date().toISOString().split('T')[0]
                });
            } else {
                setForm({
                    id: null, name: '', AccountNo: '', HolderName: '', AccountType: 'Bank',
                    OpeningBalance: '', OpeningBalanceDate: new Date().toISOString().split('T')[0]
                });
            }
        }
    }, [isOpen, initialAccount]);

    if (!isOpen) return null;

    const openBalNum = parseFloat(form.OpeningBalance) || 0;
    const isCash = isCashType(form.AccountType);
    const invalidNegative = !isCash && openBalNum < -0.005;

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 560, background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                        {form.id ? 'Edit Bank / Cash Account' : 'Add Bank / Cash Account'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); if (!invalidNegative) onSave(form); }} style={{ padding: 20 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="erp-field-label">Account / Bank Name *</label>
                            <input className="erp-input w-100" required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. CBE Main, Telebirr, Petty Cash" />
                        </div>
                        <div>
                            <label className="erp-field-label">Account Type</label>
                            <select className="erp-select w-100" value={form.AccountType} onChange={e => setForm(f => ({ ...f, AccountType: e.target.value }))}>
                                <option value="Bank">Bank</option>
                                <option value="Mobile Wallet">Mobile Wallet</option>
                                <option value="Cash">Cash</option>
                            </select>
                        </div>
                        <div>
                            <label className="erp-field-label">Account Number / Phone</label>
                            <input className="erp-input w-100" value={form.AccountNo} onChange={e => setForm(f => ({ ...f, AccountNo: e.target.value }))} placeholder="1000XXXXXXXX" />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="erp-field-label">Account Holder Name</label>
                            <input className="erp-input w-100" value={form.HolderName} onChange={e => setForm(f => ({ ...f, HolderName: e.target.value }))} placeholder="Company or Custodian Name" />
                        </div>
                        <div>
                            <label className="erp-field-label">Opening Balance (ETB)</label>
                            <input type="number" step="0.01" className="erp-input w-100 tabular-nums" value={form.OpeningBalance} onChange={e => setForm(f => ({ ...f, OpeningBalance: e.target.value }))} placeholder="0.00" />
                        </div>
                        <div>
                            <label className="erp-field-label">Opening Balance Date</label>
                            <input type="date" className="erp-input w-100" value={form.OpeningBalanceDate} onChange={e => setForm(f => ({ ...f, OpeningBalanceDate: e.target.value }))} />
                        </div>
                    </div>

                    <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 6, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)', fontSize: 11.5, color: 'var(--erp-muted)' }}>
                        {isCash
                            ? 'Policy (Cash): Negative petty cash balances are allowed and automatically flagged for replenishment.'
                            : 'Policy (Bank / Mobile Wallet): Strict non-negative balance enforced across the entire chronological timeline.'}
                    </div>

                    {(invalidNegative || errorMsg) && (
                        <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 6, background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)', fontSize: 12, color: 'var(--erp-danger)' }}>
                            {invalidNegative ? 'Blocked: Bank & Mobile Wallet accounts cannot have a negative opening balance.' : errorMsg}
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                        <button type="submit" className="erp-btn active" disabled={saving || invalidNegative}>
                            {saving ? 'Saving...' : form.id ? 'Update Account' : 'Create Account'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   4. RECORD MANUAL TRANSACTION MODAL (With Live Chronological Timeline Preview)
   ─────────────────────────────────────────────────────────────────────────── */
export const RecordTransactionModal = ({
    isOpen,
    defaultAccountId,
    accounts = [],
    categories = [],
    saving,
    errorMsg = '',
    onClose,
    onSave,
    onAddCategory
}) => {
    const [form, setForm] = useState({
        PaymentMethodId: '',
        TransactionType: 'Expense',
        Amount: '',
        TransactionDate: new Date().toISOString().split('T')[0],
        Category: 'Operating Expense',
        CounterpartyName: '',
        CounterpartyAccount: '',
        ReferenceId: '',
        Description: ''
    });
    const [accountLedger, setAccountLedger] = useState([]);
    const [addingCat, setAddingCat] = useState(false);
    const [newCatName, setNewCatName] = useState('');

    useEffect(() => {
        if (isOpen) {
            const firstId = defaultAccountId && defaultAccountId !== 'all' ? defaultAccountId : (accounts[0]?.id ? String(accounts[0].id) : '');
            setForm({
                PaymentMethodId: firstId,
                TransactionType: 'Expense',
                Amount: '',
                TransactionDate: new Date().toISOString().split('T')[0],
                Category: 'Operating Expense',
                CounterpartyName: '',
                CounterpartyAccount: '',
                ReferenceId: '',
                Description: ''
            });
            setAddingCat(false);
            setNewCatName('');
        }
    }, [isOpen, defaultAccountId, accounts]);

    useEffect(() => {
        if (!isOpen || !form.PaymentMethodId) { setAccountLedger([]); return; }
        let cancelled = false;
        axios.get(`${API_FINANCE}/ledger/${form.PaymentMethodId}`)
            .then(res => { if (!cancelled) setAccountLedger(res.data?.transactions || []); })
            .catch(() => { if (!cancelled) setAccountLedger([]); });
        return () => { cancelled = true; };
    }, [isOpen, form.PaymentMethodId]);

    const acc = accounts.find(a => String(a.id) === String(form.PaymentMethodId));
    const amt = parseFloat(form.Amount) || 0;
    const isInflow = form.TransactionType === 'Direct Deposit';
    const signedDelta = isInflow ? amt : -amt;
    const isCash = isCashType(acc?.AccountType);

    const sim = useMemo(
        () => simulateTimelineImpact(accountLedger, form.TransactionDate, signedDelta),
        [accountLedger, form.TransactionDate, signedDelta]
    );

    if (!isOpen) return null;

    const blockedByTimeline = !isCash && amt > 0 && Boolean(sim.violation);
    const cashWarning = isCash && amt > 0 && (sim.balanceOnTxDateAfter < -0.005 || sim.endingBalanceAfter < -0.005);
    const selectableCategories = (categories || []).filter(c => !c.isSystem);

    const handleQuickAddCat = async () => {
        if (!newCatName.trim()) return;
        const ok = await onAddCategory(newCatName.trim(), isInflow ? 'Income' : 'Expense');
        if (ok) {
            setForm(f => ({ ...f, Category: newCatName.trim() }));
            setNewCatName('');
            setAddingCat(false);
        }
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 640, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>Record Manual Entry</h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); if (!blockedByTimeline && amt > 0) onSave(form); }} style={{ padding: 20, overflowY: 'auto' }}>
                    <div className="erp-seg-group mb-3" style={{ width: '100%' }}>
                        {[
                            { val: 'Expense', label: 'Operating Expense' },
                            { val: 'Direct Deposit', label: 'Direct Deposit' },
                            { val: 'Direct Withdrawal', label: 'Cash Withdrawal' }
                        ].map(item => (
                            <button
                                key={item.val}
                                type="button"
                                className={`erp-seg-btn ${form.TransactionType === item.val ? 'active' : ''}`}
                                style={{ flex: 1, justifyContent: 'center' }}
                                onClick={() => setForm(f => ({
                                    ...f,
                                    TransactionType: item.val,
                                    Category: item.val === 'Direct Deposit' ? 'General' : 'Operating Expense'
                                }))}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="erp-field-label">Account *</label>
                            <select className="erp-select w-100" required value={form.PaymentMethodId} onChange={e => setForm(f => ({ ...f, PaymentMethodId: e.target.value }))}>
                                <option value="">Select Account...</option>
                                {accounts.map(a => (
                                    <option key={a.id} value={a.id}>
                                        {a.name} ({a.AccountType || 'Bank'}) — ETB {fmtETB(a.BookBalance ?? a.CurrentBalance)}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="erp-field-label">Amount (ETB) *</label>
                            <input type="number" step="0.01" min="0.01" required className="erp-input w-100 tabular-nums" value={form.Amount} onChange={e => setForm(f => ({ ...f, Amount: e.target.value }))} placeholder="0.00" />
                        </div>
                        <div>
                            <label className="erp-field-label">Transaction Date *</label>
                            <input type="date" required className="erp-input w-100" value={form.TransactionDate} onChange={e => setForm(f => ({ ...f, TransactionDate: e.target.value }))} />
                        </div>
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <label className="erp-field-label">Category</label>
                                <button type="button" style={{ background: 'none', border: 'none', color: 'var(--erp-accent-dk)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }} onClick={() => setAddingCat(v => !v)}>
                                    {addingCat ? 'Cancel' : '+ Quick Add'}
                                </button>
                            </div>
                            {addingCat ? (
                                <div style={{ display: 'flex', gap: 6 }}>
                                    <input className="erp-input flex-grow-1" value={newCatName} onChange={e => setNewCatName(e.target.value)} placeholder="Category name" />
                                    <button type="button" className="erp-btn active" onClick={handleQuickAddCat}>Add</button>
                                </div>
                            ) : (
                                <select className="erp-select w-100" value={form.Category} onChange={e => setForm(f => ({ ...f, Category: e.target.value }))}>
                                    <option value="General">General</option>
                                    <option value="Operating Expense">Operating Expense</option>
                                    {selectableCategories.map(c => (
                                        <option key={c.id} value={c.name}>{c.name}</option>
                                    ))}
                                </select>
                            )}
                        </div>
                        <div>
                            <label className="erp-field-label">Reference / Slip #</label>
                            <input className="erp-input w-100" value={form.ReferenceId} onChange={e => setForm(f => ({ ...f, ReferenceId: e.target.value }))} placeholder="FT / Check / Voucher #" />
                        </div>
                        <div>
                            <label className="erp-field-label">Counterparty Name</label>
                            <input className="erp-input w-100" value={form.CounterpartyName} onChange={e => setForm(f => ({ ...f, CounterpartyName: e.target.value }))} placeholder="Payee / Payer" />
                        </div>
                        <div>
                            <label className="erp-field-label">Counterparty Account</label>
                            <input className="erp-input w-100" value={form.CounterpartyAccount} onChange={e => setForm(f => ({ ...f, CounterpartyAccount: e.target.value }))} placeholder="Optional" />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="erp-field-label">Description / Narration</label>
                            <input className="erp-input w-100" value={form.Description} onChange={e => setForm(f => ({ ...f, Description: e.target.value }))} placeholder="Purpose of transaction" />
                        </div>
                    </div>

                    {/* Dual Chronological Balance Preview */}
                    {acc && (
                        <div className="tabular-nums" style={{
                            marginTop: 14, padding: '10px 12px', borderRadius: 8, fontSize: 12,
                            background: blockedByTimeline ? 'rgba(220,53,69,0.1)' : cashWarning ? 'rgba(217,119,6,0.12)' : 'var(--erp-card-alt)',
                            border: `1px solid ${blockedByTimeline ? 'rgba(220,53,69,0.45)' : cashWarning ? 'rgba(217,119,6,0.45)' : 'var(--erp-border)'}`
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <span style={{ color: 'var(--erp-muted)' }}>Balance on Tx Date ({form.TransactionDate}):</span>
                                <strong>
                                    ETB {fmtETB(sim.balanceOnTxDateBefore)}
                                    {amt > 0 ? ` → ETB ${fmtETB(sim.balanceOnTxDateAfter)}` : ''}
                                </strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: 'var(--erp-muted)' }}>Current Ending Balance:</span>
                                <strong>
                                    ETB {fmtETB(sim.endingBalanceBefore)}
                                    {amt > 0 ? ` → ETB ${fmtETB(sim.endingBalanceAfter)}` : ''}
                                </strong>
                            </div>
                            {blockedByTimeline && (
                                <div style={{ color: 'var(--erp-danger)', marginTop: 6, fontWeight: 700 }}>
                                    Blocked: {acc.name} ({acc.AccountType}) cannot drop below 0 ETB. Balance on {sim.violation.date} would reach ETB {fmtETB(sim.violation.balance)}. Record the prior deposit first or check the Transaction Date.
                                </div>
                            )}
                            {cashWarning && (
                                <div style={{ color: '#d97706', marginTop: 6, fontWeight: 600 }}>
                                    Petty Cash Replenishment Notice: Balance dips below 0 ETB. Allowed for Cash accounts — remember to replenish from a bank account.
                                </div>
                            )}
                        </div>
                    )}

                    {errorMsg && (
                        <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 6, background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)', fontSize: 12, color: 'var(--erp-danger)' }}>
                            {errorMsg}
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                        <button type="submit" className="erp-btn active" disabled={saving || blockedByTimeline || amt <= 0}>
                            {saving ? 'Recording...' : `Save ${form.TransactionType}`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   5. INTERNAL FUND TRANSFER MODAL (Dual Chronological Preview)
   ─────────────────────────────────────────────────────────────────────────── */
export const TransferFundsModal = ({
    isOpen,
    prefill = null,
    accounts = [],
    saving,
    errorMsg = '',
    onClose,
    onSave
}) => {
    const [form, setForm] = useState({
        FromAccountId: '',
        ToAccountId: '',
        Amount: '',
        TransactionDate: new Date().toISOString().split('T')[0],
        ReferenceId: '',
        Description: ''
    });
    const [fromLedger, setFromLedger] = useState([]);

    useEffect(() => {
        if (isOpen) {
            setForm({
                FromAccountId: prefill?.FromAccountId || '',
                ToAccountId: prefill?.ToAccountId || '',
                Amount: prefill?.Amount || '',
                TransactionDate: new Date().toISOString().split('T')[0],
                ReferenceId: '',
                Description: prefill?.Description || ''
            });
        }
    }, [isOpen, prefill]);

    useEffect(() => {
        if (!isOpen || !form.FromAccountId) { setFromLedger([]); return; }
        let cancelled = false;
        axios.get(`${API_FINANCE}/ledger/${form.FromAccountId}`)
            .then(res => { if (!cancelled) setFromLedger(res.data?.transactions || []); })
            .catch(() => { if (!cancelled) setFromLedger([]); });
        return () => { cancelled = true; };
    }, [isOpen, form.FromAccountId]);

    const fromAcc = accounts.find(a => String(a.id) === String(form.FromAccountId));
    const toAcc = accounts.find(a => String(a.id) === String(form.ToAccountId));
    const amt = parseFloat(form.Amount) || 0;
    const isSame = form.FromAccountId && form.ToAccountId && String(form.FromAccountId) === String(form.ToAccountId);
    const isFromCash = isCashType(fromAcc?.AccountType);

    const simFrom = useMemo(
        () => simulateTimelineImpact(fromLedger, form.TransactionDate, -amt),
        [fromLedger, form.TransactionDate, amt]
    );

    if (!isOpen) return null;

    const blockedByTimeline = fromAcc && !isFromCash && amt > 0 && Boolean(simFrom.violation);
    const cashWarning = fromAcc && isFromCash && amt > 0 && (simFrom.balanceOnTxDateAfter < -0.005 || simFrom.endingBalanceAfter < -0.005);
    const toEnding = parseFloat(toAcc?.BookBalance ?? toAcc?.CurrentBalance ?? 0);

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 590, background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                        {prefill?.title || 'Internal Fund Transfer'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); if (!isSame && !blockedByTimeline && amt > 0) onSave(form); }} style={{ padding: 20 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="erp-field-label">From Source Account *</label>
                            <select className="erp-select w-100" required value={form.FromAccountId} onChange={e => setForm(f => ({ ...f, FromAccountId: e.target.value }))}>
                                <option value="">Select Source Account...</option>
                                {accounts.map(a => (
                                    <option key={a.id} value={a.id}>{a.name} ({a.AccountType || 'Bank'}) — ETB {fmtETB(a.BookBalance ?? a.CurrentBalance)}</option>
                                ))}
                            </select>
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="erp-field-label">To Destination Account *</label>
                            <select className="erp-select w-100" required value={form.ToAccountId} onChange={e => setForm(f => ({ ...f, ToAccountId: e.target.value }))}>
                                <option value="">Select Destination Account...</option>
                                {accounts.map(a => (
                                    <option key={a.id} value={a.id}>{a.name} ({a.AccountType || 'Bank'}) — ETB {fmtETB(a.BookBalance ?? a.CurrentBalance)}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="erp-field-label">Amount (ETB) *</label>
                            <input type="number" step="0.01" min="0.01" required className="erp-input w-100 tabular-nums" value={form.Amount} onChange={e => setForm(f => ({ ...f, Amount: e.target.value }))} placeholder="0.00" />
                        </div>
                        <div>
                            <label className="erp-field-label">Transfer Date *</label>
                            <input type="date" required className="erp-input w-100" value={form.TransactionDate} onChange={e => setForm(f => ({ ...f, TransactionDate: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Reference #</label>
                            <input className="erp-input w-100" value={form.ReferenceId} onChange={e => setForm(f => ({ ...f, ReferenceId: e.target.value }))} placeholder="Auto-generated if blank" />
                        </div>
                        <div>
                            <label className="erp-field-label">Description</label>
                            <input className="erp-input w-100" value={form.Description} onChange={e => setForm(f => ({ ...f, Description: e.target.value }))} placeholder="Transfer memo" />
                        </div>
                    </div>

                    {(fromAcc || toAcc) && (
                        <div className="tabular-nums" style={{
                            marginTop: 14, padding: '10px 12px', borderRadius: 8, fontSize: 12,
                            background: blockedByTimeline ? 'rgba(220,53,69,0.1)' : cashWarning ? 'rgba(217,119,6,0.12)' : 'var(--erp-card-alt)',
                            border: `1px solid ${blockedByTimeline ? 'rgba(220,53,69,0.45)' : cashWarning ? 'rgba(217,119,6,0.45)' : 'var(--erp-border)'}`
                        }}>
                            {fromAcc && (
                                <>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                        <span style={{ color: 'var(--erp-muted)' }}>Source ({fromAcc.name}) on {form.TransactionDate}:</span>
                                        <strong>ETB {fmtETB(simFrom.balanceOnTxDateBefore)}{amt > 0 ? ` → ETB ${fmtETB(simFrom.balanceOnTxDateAfter)}` : ''}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: toAcc ? 4 : 0 }}>
                                        <span style={{ color: 'var(--erp-muted)' }}>Source Current Ending Balance:</span>
                                        <strong>ETB {fmtETB(simFrom.endingBalanceBefore)}{amt > 0 ? ` → ETB ${fmtETB(simFrom.endingBalanceAfter)}` : ''}</strong>
                                    </div>
                                </>
                            )}
                            {toAcc && (
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span style={{ color: 'var(--erp-muted)' }}>Destination ({toAcc.name}) After Inflow:</span>
                                    <strong style={{ color: '#16a34a' }}>ETB {fmtETB(toEnding)}{amt > 0 ? ` → ETB ${fmtETB(toEnding + amt)}` : ''}</strong>
                                </div>
                            )}
                            {blockedByTimeline && (
                                <div style={{ color: 'var(--erp-danger)', marginTop: 6, fontWeight: 700 }}>
                                    Blocked: {fromAcc.name} ({fromAcc.AccountType}) cannot drop below 0 ETB. Balance on {simFrom.violation.date} would reach ETB {fmtETB(simFrom.violation.balance)}.
                                </div>
                            )}
                            {cashWarning && (
                                <div style={{ color: '#d97706', marginTop: 6, fontWeight: 600 }}>
                                    Source Cash account will go negative — replenishment will be required.
                                </div>
                            )}
                        </div>
                    )}

                    {(isSame || errorMsg) && (
                        <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 6, background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)', fontSize: 12, color: 'var(--erp-danger)' }}>
                            {isSame ? 'Source and destination accounts cannot be the same.' : errorMsg}
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                        <button type="submit" className="erp-btn active" disabled={saving || isSame || blockedByTimeline || amt <= 0}>
                            {saving ? 'Transferring...' : 'Confirm Transfer'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   6. CATEGORY CREATE / EDIT / DELETE MODAL (Row Click on Categories Tab)
   ─────────────────────────────────────────────────────────────────────────── */
export const CategoryFormModal = ({
    isOpen,
    category,
    canEdit,
    canDelete,
    saving,
    onClose,
    onSave,
    onDelete
}) => {
    const [name, setName] = useState('');
    const [type, setType] = useState('Both');
    const [confirmDel, setConfirmDel] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setName(category?.name || '');
            setType(category?.type || 'Both');
            setConfirmDel(false);
        }
    }, [isOpen, category]);

    if (!isOpen) return null;

    const isEditing = Boolean(category?.id);
    const isSystem = Boolean(category?.isSystem);
    const inUse = Number(category?.entryCount || 0) > 0;

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 460, background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Tag size={16} /> {isEditing ? 'Edit Category' : 'New Transaction Category'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); if (!isSystem && name.trim()) onSave({ id: category?.id || null, name: name.trim(), type }); }} style={{ padding: 20 }}>
                    {isSystem && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 6, marginBottom: 12, background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)', fontSize: 12 }}>
                            <Lock size={14} style={{ color: '#d97706' }} />
                            <span>Protected system category — cannot be renamed or deleted.</span>
                        </div>
                    )}

                    <div className="mb-3">
                        <label className="erp-field-label">Category Name *</label>
                        <input className="erp-input w-100" required disabled={isSystem} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Office Rent, Utilities, Consulting" />
                    </div>
                    <div className="mb-3">
                        <label className="erp-field-label">Flow Scope</label>
                        <select className="erp-select w-100" disabled={isSystem} value={type} onChange={e => setType(e.target.value)}>
                            <option value="Both">Both (Income &amp; Expense)</option>
                            <option value="Income">Income Only</option>
                            <option value="Expense">Expense Only</option>
                        </select>
                    </div>

                    {isEditing && inUse && !isSystem && (
                        <div style={{ padding: '8px 12px', borderRadius: 6, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)', fontSize: 12, color: 'var(--erp-muted)' }}>
                            Used by <strong>{category.entryCount}</strong> ledger entries (ETB {fmtETB(category.totalVolume)}). Renaming cascades to all linked entries; deletion is locked while in use.
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <div>
                            {isEditing && canDelete && !isSystem && !inUse ? (
                                confirmDel ? (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete(category.id)}>Confirm</button>
                                        <button type="button" className="erp-btn" onClick={() => setConfirmDel(false)}>Cancel</button>
                                    </div>
                                ) : (
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDel(true)}>
                                        <Trash2 size={14} /> Delete
                                    </button>
                                )
                            ) : isEditing ? (
                                <span style={{ fontSize: 11.5, color: 'var(--erp-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <Lock size={12} /> {isSystem ? 'System' : 'In use'}
                                </span>
                            ) : null}
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" className="erp-btn" onClick={onClose}>Close</button>
                            {!isSystem && (!isEditing || canEdit) && (
                                <button type="submit" className="erp-btn active" disabled={saving || !name.trim()}>
                                    {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Category'}
                                </button>
                            )}
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};
