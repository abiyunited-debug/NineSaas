import React, { useState, useMemo } from 'react';
import axios from 'axios';
import { Banknote, Wallet, Edit2, Trash2, X } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';
import CollectPaymentModal from './CollectPaymentModal';
import TopUpWalletModal from './TopUpWalletModal';
import CustomerAccountDrawer from './CustomerAccountDrawer';

const API_SALES = `${API_URL}/sales`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ageInDays = (dt) => {
    if (!dt) return 0;
    const ms = Date.now() - new Date(dt).getTime();
    return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
};

const CreditBalancesSection = ({
    customers = [],
    customerBalances = [],
    creditSales = [],
    saleDeposits = [],
    walletDeposits = [],
    paymentMethods = [],
    canAdd = false,
    canEdit = false,
    canDelete = false,
    isAdmin = false,
    onRefreshAll,
    notify,
    calendarMode = 'GC'
}) => {
    const [subTab, setSubTab] = useState('accounts'); // 'accounts' | 'credits' | 'log'
    const [search, setSearch] = useState('');
    const [acctFilter, setAcctFilter] = useState('all'); // all | credit | overdue | wallet
    const [creditStatusFilter, setCreditStatusFilter] = useState('all'); // all | Unpaid | Partial | Overdue | Settled
    const [agingBucket, setAgingBucket] = useState('all'); // all | 0_30 | 31_60 | 61_90 | 90_plus
    const [logTypeFilter, setLogTypeFilter] = useState('all'); // all | collection | topup | overflow
    const [confirmVoidId, setConfirmVoidId] = useState(null);

    // Modals & Drawer
    const [collectModal, setCollectModal] = useState({ open: false, mode: 'bank', customerId: '', creditId: '', editingDeposit: null });
    const [topUpModal, setTopUpModal] = useState({ open: false, customerId: '' });
    const [drawerState, setDrawerState] = useState({ customer: null, tab: 'statement' });
    const [creditDetail, setCreditDetail] = useState(null);
    const [loadingCreditDetail, setLoadingCreditDetail] = useState(false);

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const walletByCustomer = useMemo(() => {
        const m = new Map();
        for (const b of customerBalances || []) {
            m.set(String(b.id), parseFloat(b.walletBalance || 0));
        }
        return m;
    }, [customerBalances]);

    // 4-KPI Summary Strip metrics
    const kpis = useMemo(() => {
        const openCredits = (creditSales || []).filter(c => c.Status !== 'Settled' && parseFloat(c.RemainingAmount) > 0);
        const totalReceivable = openCredits.reduce((s, c) => s + (parseFloat(c.RemainingAmount) || 0), 0);
        const overdue30 = openCredits.filter(c => ageInDays(c.CreatedAt) >= 30);
        const overdueAmount = overdue30.reduce((s, c) => s + (parseFloat(c.RemainingAmount) || 0), 0);
        const walletCustomers = (customerBalances || []).filter(b => parseFloat(b.walletBalance) > 0);
        const walletPool = walletCustomers.reduce((s, b) => s + (parseFloat(b.walletBalance) || 0), 0);
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const collectedThisPeriod = (saleDeposits || [])
            .filter(d => d.DepositDate && new Date(d.DepositDate) >= monthStart)
            .reduce((s, d) => s + (parseFloat(d.DepositAmount) || 0), 0);

        return {
            totalReceivable,
            openCount: openCredits.length,
            overdueAmount,
            overdueCount: overdue30.length,
            walletPool,
            walletCustCount: walletCustomers.length,
            collectedThisPeriod
        };
    }, [creditSales, customerBalances, saleDeposits]);

    // Aging Strip counts
    const agingStats = useMemo(() => {
        const open = (creditSales || []).filter(c => c.Status !== 'Settled' && parseFloat(c.RemainingAmount) > 0);
        const out = { all: 0, b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0 };
        for (const c of open) {
            const amt = parseFloat(c.RemainingAmount) || 0;
            const d = ageInDays(c.CreatedAt);
            out.all += amt;
            if (d <= 30) out.b0_30 += amt;
            else if (d <= 60) out.b31_60 += amt;
            else if (d <= 90) out.b61_90 += amt;
            else out.b90_plus += amt;
        }
        return out;
    }, [creditSales]);

    // Tab 1 filtered accounts
    const filteredAccounts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (customerBalances || []).filter(b => {
            const due = parseFloat(b.creditBalance || 0);
            const wal = parseFloat(b.walletBalance || 0);
            if (acctFilter === 'credit' && due <= 0) return false;
            if (acctFilter === 'overdue' && !(due > 0 && Number(b.oldestCreditDays || 0) >= 30)) return false;
            if (acctFilter === 'wallet' && wal <= 0) return false;
            if (q) {
                const hay = `${b.name || ''} ${b.tin || ''} ${b.phone1 || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [customerBalances, acctFilter, search]);

    // Tab 2 filtered credits
    const filteredCredits = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (creditSales || []).filter(c => {
            const d = ageInDays(c.CreatedAt);
            const rem = parseFloat(c.RemainingAmount || 0);
            if (creditStatusFilter === 'Overdue' && !(c.Status !== 'Settled' && rem > 0 && d >= 30)) return false;
            else if (creditStatusFilter !== 'all' && creditStatusFilter !== 'Overdue' && c.Status !== creditStatusFilter) return false;

            if (agingBucket !== 'all') {
                if (c.Status === 'Settled' || rem <= 0) return false;
                if (agingBucket === '0_30' && d > 30) return false;
                if (agingBucket === '31_60' && (d <= 30 || d > 60)) return false;
                if (agingBucket === '61_90' && (d <= 60 || d > 90)) return false;
                if (agingBucket === '90_plus' && d <= 90) return false;
            }
            if (q) {
                const hay = `${c.id || ''} ${c.SalesId || ''} ${c.customerName || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [creditSales, creditStatusFilter, agingBucket, search]);

    // Tab 3 unified collections & wallet log
    const unifiedLog = useMemo(() => {
        const pmMap = new Map((paymentMethods || []).map(p => [String(p.id), p.name]));
        const resolvePm = (raw) => {
            try {
                const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
                if (Array.isArray(arr) && arr.length > 0) return arr.map(id => pmMap.get(String(id)) || id).join(', ');
            } catch (_) {}
            return '—';
        };

        const rows = [
            ...(saleDeposits || []).map(d => ({
                uid: `dep-${d.id}`,
                id: d.id,
                kind: 'collection',
                kindLabel: 'Credit Collection',
                date: d.DepositDate,
                customerName: d.customerName || 'Customer',
                ref: d.SalesId || '',
                method: resolvePm(d.PaymentMethodIds),
                bankRef: d.ReferenceNo || '—',
                amount: parseFloat(d.DepositAmount || 0),
                raw: d
            })),
            ...(walletDeposits || []).map(w => {
                const isOverflow = Boolean(w.SourceDepositId) || /Auto-wallet overflow/i.test(w.Notes || '');
                return {
                    uid: `wal-${w.id}`,
                    id: w.id,
                    kind: isOverflow ? 'overflow' : 'topup',
                    kindLabel: isOverflow ? 'Wallet Overflow' : 'Wallet Top-Up',
                    date: w.DepositDate,
                    customerName: w.customerName || 'Customer',
                    ref: w.SourceDepositId ? `From ${w.SourceDepositId}` : (w.Notes || 'Advance'),
                    method: resolvePm(w.PaymentMethodIds),
                    bankRef: w.ReferenceNo || '—',
                    amount: parseFloat(w.DepositAmount || 0),
                    raw: w
                };
            })
        ].sort((a, b) => new Date(b.date) - new Date(a.date));

        const q = search.trim().toLowerCase();
        return rows.filter(r => {
            if (logTypeFilter !== 'all' && r.kind !== logTypeFilter) return false;
            if (q) {
                const hay = `${r.id} ${r.customerName} ${r.ref} ${r.bankRef} ${r.method} ${r.kindLabel}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [saleDeposits, walletDeposits, paymentMethods, logTypeFilter, search]);

    const openCreditDetail = async (creditId) => {
        setLoadingCreditDetail(true);
        try {
            const res = await axios.get(`${API_SALES}/credit/${creditId}`);
            setCreditDetail(res.data);
        } catch (err) {
            notify && notify('Failed to load credit payment history', 'error');
        } finally {
            setLoadingCreditDetail(false);
        }
    };

    const handleVoidLogItem = async (item) => {
        try {
            if (item.kind === 'collection') {
                await axios.delete(`${API_SALES}/deposits/sale/${item.id}`);
                notify && notify(`Voided collection ${item.id}`, 'success');
            } else {
                await axios.delete(`${API_SALES}/wallet/${item.id}`);
                notify && notify(`Deleted wallet deposit ${item.id}`, 'success');
            }
            setConfirmVoidId(null);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Unable to void record', 'error');
        }
    };

    return (
        <div className="erp-credit-balances">
            {/* 4-KPI Summary Strip */}
            <div className="erp-grid-4">
                <div className="erp-card">
                    <div className="erp-kpi-label"><span>Total Receivable (Credit Due)</span><span className="tabular-nums">{kpis.openCount} open</span></div>
                    <div className="erp-kpi-value">ETB {fmtETB(kpis.totalReceivable)}</div>
                </div>
                <div className="erp-card">
                    <div className="erp-kpi-label"><span>Overdue (30+ Days)</span><span className="tabular-nums" style={{ color: kpis.overdueCount > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>{kpis.overdueCount} inv</span></div>
                    <div className="erp-kpi-value" style={{ color: kpis.overdueAmount > 0 ? 'var(--erp-danger)' : 'var(--erp-text)' }}>ETB {fmtETB(kpis.overdueAmount)}</div>
                </div>
                <div className="erp-card">
                    <div className="erp-kpi-label"><span>Customer Wallet Pool</span><span className="tabular-nums">{kpis.walletCustCount} cust</span></div>
                    <div className="erp-kpi-value" style={{ color: '#16a34a' }}>ETB {fmtETB(kpis.walletPool)}</div>
                </div>
                <div className="erp-card">
                    <div className="erp-kpi-label"><span>Collected This Period</span><span>This Month</span></div>
                    <div className="erp-kpi-value" style={{ color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(kpis.collectedThisPeriod)}</div>
                </div>
            </div>

            {/* Unified Top Toolbar */}
            <div className="erp-filter-bar" style={{ justifyContent: 'space-between' }}>
                <div className="erp-preset-group">
                    {[
                        { id: 'accounts', label: 'Customer Accounts' },
                        { id: 'credits', label: 'Credit Sales & Aging' },
                        { id: 'log', label: 'Collections & Wallet Log' }
                    ].map(t => (
                        <button key={t.id} type="button" className={`erp-preset-btn ${subTab === t.id ? 'active' : ''}`} onClick={() => setSubTab(t.id)}>
                            {t.label}
                        </button>
                    ))}
                </div>

                {canAdd && (
                    <div style={{ display: 'inline-flex', gap: 8 }}>
                        <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)' }} onClick={() => setTopUpModal({ open: true, customerId: '' })}>
                            <Wallet size={13} /> Top Up Wallet
                        </button>
                        <button type="button" className="erp-btn active" onClick={() => setCollectModal({ open: true, mode: 'bank', customerId: '', creditId: '', editingDeposit: null })}>
                            <Banknote size={13} /> Collect Payment
                        </button>
                    </div>
                )}
            </div>

            {/* ── SUB-TAB 1: CUSTOMER ACCOUNTS ── */}
            {subTab === 'accounts' && (
                <div>
                    <div style={{ marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {[
                            { id: 'all', label: 'All' },
                            { id: 'credit', label: 'Has Credit Due' },
                            { id: 'overdue', label: 'Overdue 30+d' },
                            { id: 'wallet', label: 'Has Wallet' }
                        ].map(f => (
                            <button key={f.id} type="button" className={`erp-btn ${acctFilter === f.id ? 'active' : ''}`} onClick={() => setAcctFilter(f.id)}>
                                {f.label}
                            </button>
                        ))}
                    </div>

                    <DataTableWrapper
                        id="cb-accounts-dt"
                        dataKey={`cb-accts-${acctFilter}-${filteredAccounts.length}-${kpis.totalReceivable}-${kpis.walletPool}`}
                        pageLength={15}
                        order={[[2, 'desc']]}
                        exportTitle="Customer_Accounts"
                    >
                        <thead>
                            <tr>
                                <th>Customer · TIN / Phone</th>
                                <th className="text-end">Total Purchased</th>
                                <th className="text-end">Credit Due</th>
                                <th className="text-end">Wallet Available</th>
                                <th>Net Position</th>
                                <th className="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {filteredAccounts.map(b => {
                                const due = parseFloat(b.creditBalance || 0);
                                const wal = parseFloat(b.walletBalance || 0);
                                const net = due - wal;
                                return (
                                    <tr key={b.id} style={{ cursor: 'pointer' }} onClick={() => setDrawerState({ customer: b, tab: 'statement' })}>
                                        <td>
                                            <div style={{ fontWeight: 700 }}>{b.name}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{b.tin || 'No TIN'}{b.phone1 ? ` · ${b.phone1}` : ''}</div>
                                        </td>
                                        <td className="text-end" data-order={parseFloat(b.totalPurchased || 0)}>ETB {fmtETB(b.totalPurchased)}</td>
                                        <td className="text-end" data-order={due}>
                                            <div style={{ fontWeight: 700, color: due > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>ETB {fmtETB(due)}</div>
                                            {due > 0 && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{b.openCreditsCount || 1} open · {b.oldestCreditDays || 0}d oldest</div>}
                                        </td>
                                        <td className="text-end" data-order={wal} style={{ fontWeight: 700, color: wal > 0 ? '#16a34a' : 'var(--erp-muted)' }}>
                                            ETB {fmtETB(wal)}
                                        </td>
                                        <td style={{ fontWeight: 600, color: net > 0.01 ? 'var(--erp-danger)' : net < -0.01 ? '#16a34a' : 'var(--erp-muted)' }}>
                                            {net > 0.01 ? `Owes Us (ETB ${fmtETB(net)})` : net < -0.01 ? `Net Wallet Credit (ETB ${fmtETB(Math.abs(net))})` : 'Balanced'}
                                        </td>
                                        <td className="text-end" onClick={e => e.stopPropagation()}>
                                            <div style={{ display: 'inline-flex', gap: 5 }}>
                                                {canAdd && due > 0 && (
                                                    <button type="button" className="erp-btn active" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setCollectModal({ open: true, mode: 'bank', customerId: b.id, creditId: '', editingDeposit: null })}>Collect</button>
                                                )}
                                                {canAdd && (
                                                    <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setTopUpModal({ open: true, customerId: b.id })}>+ Wallet</button>
                                                )}
                                                <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setDrawerState({ customer: b, tab: 'statement' })}>Statement</button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </DataTableWrapper>
                </div>
            )}

            {/* ── SUB-TAB 2: CREDIT SALES & AGING ── */}
            {subTab === 'credits' && (
                <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8, marginBottom: 10 }} className="tabular-nums">
                        {[
                            { id: 'all', label: 'All Open', val: agingStats.all },
                            { id: '0_30', label: '0–30 Days', val: agingStats.b0_30 },
                            { id: '31_60', label: '31–60 Days', val: agingStats.b31_60 },
                            { id: '61_90', label: '61–90 Days', val: agingStats.b61_90 },
                            { id: '90_plus', label: '90+ Days', val: agingStats.b90_plus }
                        ].map(b => (
                            <div
                                key={b.id}
                                className="erp-card erp-strip-card"
                                onClick={() => setAgingBucket(b.id)}
                                style={{
                                    padding: '8px 12px',
                                    borderColor: agingBucket === b.id ? 'var(--erp-accent)' : undefined,
                                    background: agingBucket === b.id ? 'var(--erp-accent-tint)' : undefined
                                }}
                            >
                                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--erp-muted)' }}>{b.label}</div>
                                <div style={{ fontSize: 14.5, fontWeight: 700, color: (b.id === '61_90' || b.id === '90_plus') && b.val > 0 ? 'var(--erp-danger)' : 'var(--erp-text)' }}>
                                    ETB {fmtETB(b.val)}
                                </div>
                            </div>
                        ))}
                    </div>

                    <div style={{ marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {['all', 'Unpaid', 'Partial', 'Overdue', 'Settled'].map(st => (
                            <button key={st} type="button" className={`erp-btn ${creditStatusFilter === st ? 'active' : ''}`} onClick={() => setCreditStatusFilter(st)}>
                                {st === 'all' ? 'All' : st === 'Overdue' ? 'Overdue 30+d' : st}
                            </button>
                        ))}
                    </div>

                    <DataTableWrapper
                        id="cb-credits-dt"
                        dataKey={`cb-credits-${creditStatusFilter}-${agingBucket}-${filteredCredits.length}-${kpis.totalReceivable}`}
                        pageLength={15}
                        order={[[1, 'desc'], [0, 'desc']]}
                        exportTitle="Credit_Sales_Aging"
                    >
                        <thead>
                            <tr>
                                <th>Credit · Invoice #</th>
                                <th>Issued · Aging</th>
                                <th>Customer</th>
                                <th className="text-end">Total</th>
                                <th className="text-end">Paid</th>
                                <th className="text-end">Remaining</th>
                                <th>Status</th>
                                <th className="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {filteredCredits.map(c => {
                                const days = ageInDays(c.CreatedAt);
                                const wal = walletByCustomer.get(String(c.CustomerId)) || 0;
                                return (
                                    <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => openCreditDetail(c.id)}>
                                        <td>
                                            <div className="erp-id-accent">{c.id}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{c.SalesId}</div>
                                        </td>
                                        <td data-order={c.CreatedAt ? new Date(c.CreatedAt).getTime() : 0}>
                                            <div>{fmtDate(c.CreatedAt)}</div>
                                            <div style={{ fontSize: 11, color: c.Status !== 'Settled' && days >= 30 ? 'var(--erp-danger)' : 'var(--erp-muted)', fontWeight: days >= 30 ? 700 : 400 }}>
                                                {c.Status === 'Settled' ? 'Settled' : `${days} days old`}
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 600 }}>{c.customerName || 'Walk-in'}</div>
                                            {wal > 0 && <div style={{ fontSize: 11, color: '#16a34a', fontWeight: 600 }}>Wallet: ETB {fmtETB(wal)}</div>}
                                        </td>
                                        <td className="text-end" data-order={Number(c.TotalAmount || 0)}>{fmtETB(c.TotalAmount)}</td>
                                        <td className="text-end" data-order={Number(c.AmountPaid || 0)} style={{ color: '#16a34a' }}>{fmtETB(c.AmountPaid)}</td>
                                        <td className="text-end" data-order={Number(c.RemainingAmount || 0)} style={{ fontWeight: 700, color: Number(c.RemainingAmount) > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>{fmtETB(c.RemainingAmount)}</td>
                                        <td style={{ fontWeight: 700 }}>{c.Status}</td>
                                        <td className="text-end" onClick={e => e.stopPropagation()}>
                                            {c.Status !== 'Settled' && canAdd && (
                                                <div style={{ display: 'inline-flex', gap: 5 }}>
                                                    {wal > 0 && (
                                                        <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setCollectModal({ open: true, mode: 'wallet', customerId: c.CustomerId, creditId: c.id, editingDeposit: null })}>Use Wallet</button>
                                                    )}
                                                    <button type="button" className="erp-btn active" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setCollectModal({ open: true, mode: 'bank', customerId: c.CustomerId, creditId: c.id, editingDeposit: null })}>Collect</button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </DataTableWrapper>
                </>
            )}

            {/* ── SUB-TAB 3: COLLECTIONS & WALLET LOG ── */}
            {subTab === 'log' && (
                <div>
                    <div style={{ marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {[
                            { id: 'all', label: 'All Entries' },
                            { id: 'collection', label: 'Credit Collections' },
                            { id: 'topup', label: 'Wallet Top-Ups' },
                            { id: 'overflow', label: 'Wallet Overflow' }
                        ].map(f => (
                            <button key={f.id} type="button" className={`erp-btn ${logTypeFilter === f.id ? 'active' : ''}`} onClick={() => setLogTypeFilter(f.id)}>
                                {f.label}
                            </button>
                        ))}
                    </div>

                    <DataTableWrapper
                        id="cb-log-dt"
                        dataKey={`cb-log-${logTypeFilter}-${unifiedLog.length}-${confirmVoidId || ''}`}
                        pageLength={15}
                        order={[[1, 'desc'], [0, 'desc']]}
                        exportTitle="Collections_Wallet_Log"
                    >
                        <thead>
                            <tr>
                                <th>ID · Type</th>
                                <th>Date</th>
                                <th>Customer</th>
                                <th>Reference / Link</th>
                                <th>Method · Bank Ref</th>
                                <th className="text-end">Amount</th>
                                <th className="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {unifiedLog.map(row => (
                                <tr key={row.uid}>
                                    <td>
                                        <div className="erp-id-accent">{row.id}</div>
                                        <div style={{ fontSize: 11, color: row.kind === 'overflow' ? '#0891b2' : 'var(--erp-muted)', fontWeight: 600 }}>{row.kindLabel}</div>
                                    </td>
                                    <td style={{ whiteSpace: 'nowrap' }} data-order={row.date ? new Date(row.date).getTime() : 0}>{fmtDate(row.date)}</td>
                                    <td style={{ fontWeight: 600 }}>{row.customerName}</td>
                                    <td style={{ fontSize: 12 }}>{row.ref}</td>
                                    <td>
                                        <div>{row.method}</div>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{row.bankRef}</div>
                                    </td>
                                    <td className="text-end" data-order={Number(row.amount || 0)} style={{ fontWeight: 700, color: '#16a34a' }}>ETB {fmtETB(row.amount)}</td>
                                    <td className="text-end">
                                        <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                                            {row.kind === 'collection' && canEdit && (
                                                <button type="button" className="erp-btn" style={{ padding: '4px 7px' }} title="Edit Collection" onClick={() => setCollectModal({ open: true, mode: 'bank', customerId: row.raw.CustomerId, creditId: row.raw.AppliedToCreditId, editingDeposit: row.raw })}>
                                                    <Edit2 size={12} />
                                                </button>
                                            )}
                                            {canDelete && row.kind !== 'overflow' && (
                                                confirmVoidId === row.uid ? (
                                                    <>
                                                        <button type="button" className="erp-btn" style={{ padding: '3px 7px', color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)', fontSize: 11 }} onClick={() => handleVoidLogItem(row)}>Confirm Void</button>
                                                        <button type="button" className="erp-btn" style={{ padding: '3px 7px', fontSize: 11 }} onClick={() => setConfirmVoidId(null)}>Cancel</button>
                                                    </>
                                                ) : (
                                                    <button type="button" className="erp-btn" style={{ padding: '4px 7px', color: 'var(--erp-danger)' }} title="Void" onClick={() => setConfirmVoidId(row.uid)}>
                                                        <Trash2 size={12} />
                                                    </button>
                                                )
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                </div>
            )}

            {/* Unified Credit Payment History Modal (Payments + Deposits + Wallet Applications) */}
            {(creditDetail || loadingCreditDetail) && (
                <div className="modal-overlay" style={{ zIndex: 1220 }}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 640, maxHeight: '88vh', background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                                {creditDetail ? `Credit History · ${creditDetail.id} (${creditDetail.SalesId})` : 'Loading...'}
                            </h3>
                            <button type="button" onClick={() => setCreditDetail(null)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: '16px 20px', overflowY: 'auto' }} className="tabular-nums">
                            {creditDetail && (
                                <>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                                        <div className="erp-card" style={{ padding: 10 }}><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Total</div><strong>ETB {fmtETB(creditDetail.TotalAmount)}</strong></div>
                                        <div className="erp-card" style={{ padding: 10 }}><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Paid</div><strong style={{ color: '#16a34a' }}>ETB {fmtETB(creditDetail.AmountPaid)}</strong></div>
                                        <div className="erp-card" style={{ padding: 10 }}><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Remaining</div><strong style={{ color: 'var(--erp-danger)' }}>ETB {fmtETB(creditDetail.RemainingAmount)}</strong></div>
                                    </div>

                                    <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Unified Settlement History</h4>
                                    <table className="table table-sm mb-0" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                        <thead><tr><th>Type</th><th>Ref</th><th>Date</th><th className="text-end">Amount</th></tr></thead>
                                        <tbody>
                                            {[
                                                ...(creditDetail.payments || []).map(p => ({ k: `cp-${p.id}`, type: 'Credit Payment', ref: p.id, date: p.PaymentDate, amt: p.AmountPaid })),
                                                ...(creditDetail.deposits || []).map(d => ({ k: `dp-${d.id}`, type: 'Sale Deposit', ref: d.id, date: d.DepositDate, amt: d.AppliedAmount ?? d.DepositAmount })),
                                                ...(creditDetail.walletApplications || []).map(w => ({ k: `wa-${w.id}`, type: 'Wallet Applied', ref: w.WalletId, date: w.AppliedAt, amt: w.AmountApplied }))
                                            ].map(row => (
                                                <tr key={row.k}>
                                                    <td><strong>{row.type}</strong></td>
                                                    <td>{row.ref}</td>
                                                    <td>{fmtDate(row.date)}</td>
                                                    <td className="text-end" style={{ color: '#16a34a', fontWeight: 700 }}>ETB {fmtETB(row.amt)}</td>
                                                </tr>
                                            ))}
                                            {((creditDetail.payments?.length || 0) + (creditDetail.deposits?.length || 0) + (creditDetail.walletApplications?.length || 0)) === 0 && (
                                                <tr><td colSpan={4} className="text-center text-muted py-3">No payments recorded yet.</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Unified Collect Payment Modal */}
            <CollectPaymentModal
                isOpen={collectModal.open}
                onClose={() => setCollectModal(p => ({ ...p, open: false, editingDeposit: null }))}
                initialMode={collectModal.mode}
                initialCustomerId={collectModal.customerId}
                initialCreditId={collectModal.creditId}
                editingDeposit={collectModal.editingDeposit}
                customers={customers}
                customerBalances={customerBalances}
                creditSales={creditSales}
                paymentMethods={paymentMethods}
                onSuccess={onRefreshAll}
                notify={notify}
            />

            {/* Top Up Wallet Modal */}
            <TopUpWalletModal
                isOpen={topUpModal.open}
                onClose={() => setTopUpModal({ open: false, customerId: '' })}
                initialCustomerId={topUpModal.customerId}
                customers={customers}
                paymentMethods={paymentMethods}
                onSuccess={onRefreshAll}
                notify={notify}
            />

            {/* Customer Account Slide-Over Drawer */}
            <CustomerAccountDrawer
                customer={drawerState.customer}
                initialTab={drawerState.tab}
                onClose={() => setDrawerState({ customer: null, tab: 'statement' })}
                creditSales={creditSales}
                walletDeposits={walletDeposits}
                isAdmin={isAdmin}
                canAdd={canAdd}
                onCollect={(cid, crid, mode) => setCollectModal({ open: true, mode: mode || 'bank', customerId: cid, creditId: crid || '', editingDeposit: null })}
                onTopUp={(cid) => setTopUpModal({ open: true, customerId: cid })}
                onRefreshAll={onRefreshAll}
                notify={notify}
                calendarMode={calendarMode}
            />
        </div>
    );
};

export default CreditBalancesSection;
