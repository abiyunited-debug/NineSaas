import React, { useState, useMemo } from 'react';
import axios from 'axios';
import { Banknote, Wallet, Edit2, Trash2, X } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';
import PayVendorModal from './PayVendorModal';
import TopUpVendorWalletModal from './TopUpVendorWalletModal';
import VendorAccountDrawer from './VendorAccountDrawer';

const API_PURCHASES = `${API_URL}/purchases`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ageInDays = (dt) => {
    if (!dt) return 0;
    const ms = Date.now() - new Date(dt).getTime();
    return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
};

const VendorAPSection = ({
    mode = 'accounts', // 'accounts' | 'credits' | 'log'
    vendors = [],
    vendorBalances = [],
    vendorCredits = [],
    purchaseDeposits = [],
    vendorWallets = [],
    paymentMethods = [],
    canAdd = false,
    canEdit = false,
    canDelete = false,
    isAdmin = false,
    onRefreshAll,
    notify,
    calendarMode = 'GC'
}) => {
    const [acctFilter, setAcctFilter] = useState('all'); // all | ap | overdue | wallet
    const [creditStatusFilter, setCreditStatusFilter] = useState('all'); // all | Unpaid | Partial | Overdue | Settled
    const [agingBucket, setAgingBucket] = useState('all'); // all | 0_30 | 31_60 | 61_90 | 90_plus
    const [logTypeFilter, setLogTypeFilter] = useState('all'); // all | payment | topup | overflow
    const [confirmVoidId, setConfirmVoidId] = useState(null);

    // Modals & Drawer
    const [payModal, setPayModal] = useState({ open: false, mode: 'bank', vendorId: '', creditId: '', editingDeposit: null });
    const [topUpModal, setTopUpModal] = useState({ open: false, vendorId: '' });
    const [drawerState, setDrawerState] = useState({ vendor: null, tab: 'statement' });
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

    const walletByVendor = useMemo(() => {
        const m = new Map();
        for (const b of vendorBalances || []) m.set(String(b.id), parseFloat(b.walletBalance || 0));
        return m;
    }, [vendorBalances]);

    const pmNameById = useMemo(() => {
        const m = new Map();
        for (const pm of paymentMethods || []) m.set(String(pm.id), pm.name);
        return m;
    }, [paymentMethods]);

    const parsePmNames = (pmIds) => {
        if (!pmIds) return '—';
        try {
            const arr = typeof pmIds === 'string' ? JSON.parse(pmIds) : pmIds;
            if (Array.isArray(arr) && arr.length) {
                return arr.map(id => pmNameById.get(String(id)) || `#${id}`).join(', ');
            }
        } catch (_) {}
        return '—';
    };

    const agingStats = useMemo(() => {
        let all = 0, b0_30 = 0, b31_60 = 0, b61_90 = 0, b90_plus = 0;
        for (const c of vendorCredits || []) {
            if (c.Status === 'Settled') continue;
            const rem = parseFloat(c.RemainingAmount || 0);
            const days = ageInDays(c.CreatedAt);
            all += rem;
            if (days <= 30) b0_30 += rem;
            else if (days <= 60) b31_60 += rem;
            else if (days <= 90) b61_90 += rem;
            else b90_plus += rem;
        }
        return { all, b0_30, b31_60, b61_90, b90_plus };
    }, [vendorCredits]);

    const filteredAccounts = useMemo(() => {
        return (vendorBalances || []).filter(b => {
            const due = parseFloat(b.creditBalance || 0);
            const wal = parseFloat(b.walletBalance || 0);
            if (acctFilter === 'ap' && due <= 0) return false;
            if (acctFilter === 'overdue' && (due <= 0 || Number(b.oldestCreditDays || 0) < 30)) return false;
            if (acctFilter === 'wallet' && wal <= 0) return false;
            return true;
        });
    }, [vendorBalances, acctFilter]);

    const filteredCredits = useMemo(() => {
        return (vendorCredits || []).filter(c => {
            const days = ageInDays(c.CreatedAt);
            if (creditStatusFilter === 'Overdue' && (c.Status === 'Settled' || days < 30)) return false;
            else if (creditStatusFilter !== 'all' && creditStatusFilter !== 'Overdue' && c.Status !== creditStatusFilter) return false;

            if (agingBucket !== 'all') {
                if (c.Status === 'Settled') return false;
                if (agingBucket === '0_30' && days > 30) return false;
                if (agingBucket === '31_60' && (days <= 30 || days > 60)) return false;
                if (agingBucket === '61_90' && (days <= 60 || days > 90)) return false;
                if (agingBucket === '90_plus' && days <= 90) return false;
            }
            return true;
        });
    }, [vendorCredits, creditStatusFilter, agingBucket]);

    const unifiedLog = useMemo(() => {
        const items = [];
        for (const d of purchaseDeposits || []) {
            items.push({
                uid: `dep-${d.id}`,
                id: d.id,
                kind: 'payment',
                kindLabel: 'AP Payment',
                date: d.DepositDate,
                vendorName: d.vendorName || 'Vendor',
                ref: d.PurchaseId ? `Bill ${d.PurchaseId}${d.AppliedToCreditId ? ` · ${d.AppliedToCreditId}` : ''}` : '—',
                method: parsePmNames(d.PaymentMethodIds),
                bankRef: d.ReferenceNo || '—',
                amount: parseFloat(d.DepositAmount || 0),
                raw: d
            });
        }
        for (const w of vendorWallets || []) {
            const isOverflow = Boolean(w.SourceDepositId) || (w.Notes && (w.Notes.includes('Auto-wallet overflow') || w.Notes.includes('Overpayment')));
            items.push({
                uid: `wal-${w.id}`,
                id: w.id,
                kind: isOverflow ? 'overflow' : 'topup',
                kindLabel: isOverflow ? 'Wallet Overflow' : 'Wallet Top-Up',
                date: w.DepositDate,
                vendorName: w.vendorName || 'Vendor',
                ref: w.SourceDepositId ? `From ${w.SourceDepositId}` : (w.Notes || 'Advance Top-Up'),
                method: parsePmNames(w.PaymentMethodIds),
                bankRef: w.ReferenceNo || '—',
                amount: parseFloat(w.DepositAmount || 0),
                raw: w
            });
        }
        return items.filter(it => logTypeFilter === 'all' || it.kind === logTypeFilter);
    }, [purchaseDeposits, vendorWallets, logTypeFilter, pmNameById]);

    const openCreditDetail = async (id) => {
        setLoadingCreditDetail(true);
        try {
            const res = await axios.get(`${API_PURCHASES}/credit/${id}`);
            setCreditDetail(res.data);
        } catch (err) {
            notify && notify('Failed to load AP credit details', 'error');
        } finally {
            setLoadingCreditDetail(false);
        }
    };

    const handleVoidLogItem = async (row) => {
        try {
            if (row.kind === 'payment') {
                await axios.delete(`${API_PURCHASES}/deposits/purchase/${row.id}`);
                notify && notify(`Payment ${row.id} voided`, 'success');
            } else {
                await axios.delete(`${API_PURCHASES}/wallet/vendor/${row.id}`);
                notify && notify(`Wallet entry ${row.id} voided`, 'success');
            }
            setConfirmVoidId(null);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to void record', 'error');
        }
    };

    return (
        <div>
            {/* Quick Action Bar */}
            {canAdd && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 10 }}>
                    <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)' }} onClick={() => setTopUpModal({ open: true, vendorId: '' })}>
                        <Wallet size={13} /> Top Up Vendor Wallet
                    </button>
                    <button type="button" className="erp-btn active" onClick={() => setPayModal({ open: true, mode: 'bank', vendorId: '', creditId: '', editingDeposit: null })}>
                        <Banknote size={13} /> Pay Vendor
                    </button>
                </div>
            )}

            {/* ── TAB: VENDOR ACCOUNTS ── */}
            {mode === 'accounts' && (
                <div>
                    <div style={{ marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {[
                            { id: 'all', label: 'All Vendors' },
                            { id: 'ap', label: 'We Owe (AP)' },
                            { id: 'overdue', label: 'Overdue 30+d' },
                            { id: 'wallet', label: 'Has Wallet' }
                        ].map(f => (
                            <button key={f.id} type="button" className={`erp-btn ${acctFilter === f.id ? 'active' : ''}`} onClick={() => setAcctFilter(f.id)}>
                                {f.label}
                            </button>
                        ))}
                    </div>

                    <DataTableWrapper
                        id="vendor-accounts-dt"
                        dataKey={`v-accts-${acctFilter}-${filteredAccounts.length}`}
                        pageLength={15}
                        order={[[1, 'desc']]}
                        exportTitle="Vendor_Accounts"
                    >
                        <thead>
                            <tr>
                                <th>Vendor · TIN / Phone</th>
                                <th className="text-end">Open AP Due</th>
                                <th className="text-end">Vendor Wallet</th>
                                <th>Net Position (AP - Wallet)</th>
                                <th>Overdue Age</th>
                                <th className="text-end">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {filteredAccounts.map(b => {
                                const due = parseFloat(b.creditBalance || 0);
                                const wal = parseFloat(b.walletBalance || 0);
                                const net = due - wal;
                                const age = Number(b.oldestCreditDays || 0);
                                return (
                                    <tr key={b.id} style={{ cursor: 'pointer' }} onClick={() => setDrawerState({ vendor: b, tab: 'statement' })}>
                                        <td>
                                            <div style={{ fontWeight: 700 }}>{b.name}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{b.tin || 'No TIN'}{b.phone1 ? ` · ${b.phone1}` : ''}</div>
                                        </td>
                                        <td className="text-end" data-order={due}>
                                            <div style={{ fontWeight: 700, color: due > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>ETB {fmtETB(due)}</div>
                                            {due > 0 && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{b.openCreditsCount || 1} open bill(s)</div>}
                                        </td>
                                        <td className="text-end" data-order={wal} style={{ fontWeight: 700, color: wal > 0 ? '#16a34a' : 'var(--erp-muted)' }}>
                                            ETB {fmtETB(wal)}
                                        </td>
                                        <td style={{ fontWeight: 600, color: net > 0.01 ? 'var(--erp-danger)' : net < -0.01 ? '#16a34a' : 'var(--erp-muted)' }}>
                                            {net > 0.01 ? `We Owe ETB ${fmtETB(net)}` : net < -0.01 ? `Advance Credit ETB ${fmtETB(Math.abs(net))}` : 'Balanced'}
                                        </td>
                                        <td data-order={age} style={{ color: due > 0 && age >= 30 ? 'var(--erp-danger)' : 'var(--erp-muted)', fontWeight: age >= 30 ? 700 : 400 }}>
                                            {due > 0 ? `${age} days` : '—'}
                                        </td>
                                        <td className="text-end" onClick={e => e.stopPropagation()}>
                                            <div style={{ display: 'inline-flex', gap: 5 }}>
                                                {canAdd && due > 0 && (
                                                    <button type="button" className="erp-btn active" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setPayModal({ open: true, mode: 'bank', vendorId: b.id, creditId: '', editingDeposit: null })}>Pay</button>
                                                )}
                                                {canAdd && (
                                                    <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setTopUpModal({ open: true, vendorId: b.id })}>+ Wallet</button>
                                                )}
                                                <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setDrawerState({ vendor: b, tab: 'statement' })}>Statement</button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </DataTableWrapper>
                </div>
            )}

            {/* ── TAB: AP CREDITS & AGING ── */}
            {mode === 'credits' && (
                <div>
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
                        id="ap-credits-dt"
                        dataKey={`ap-credits-${creditStatusFilter}-${agingBucket}-${filteredCredits.length}`}
                        pageLength={15}
                        order={[[1, 'desc'], [0, 'desc']]}
                        exportTitle="AP_Credits_Aging"
                    >
                        <thead>
                            <tr>
                                <th>Credit · Bill #</th>
                                <th>Issued · Aging</th>
                                <th>Vendor</th>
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
                                const wal = walletByVendor.get(String(c.VendorId)) || 0;
                                return (
                                    <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => openCreditDetail(c.id)}>
                                        <td>
                                            <div className="erp-id-accent">{c.id}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{c.PurchaseId}</div>
                                        </td>
                                        <td data-order={c.CreatedAt ? new Date(c.CreatedAt).getTime() : 0}>
                                            <div>{fmtDate(c.CreatedAt)}</div>
                                            <div style={{ fontSize: 11, color: c.Status !== 'Settled' && days >= 30 ? 'var(--erp-danger)' : 'var(--erp-muted)', fontWeight: days >= 30 ? 700 : 400 }}>
                                                {c.Status === 'Settled' ? 'Settled' : `${days} days old`}
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 600 }}>{c.vendorName || 'Vendor'}</div>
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
                                                        <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setPayModal({ open: true, mode: 'wallet', vendorId: c.VendorId, creditId: c.id, editingDeposit: null })}>Use Wallet</button>
                                                    )}
                                                    <button type="button" className="erp-btn active" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => setPayModal({ open: true, mode: 'bank', vendorId: c.VendorId, creditId: c.id, editingDeposit: null })}>Pay</button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </DataTableWrapper>
                </div>
            )}

            {/* ── TAB: PAYMENTS & WALLET LOG ── */}
            {mode === 'log' && (
                <div>
                    <div style={{ marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {[
                            { id: 'all', label: 'All Entries' },
                            { id: 'payment', label: 'AP Payments' },
                            { id: 'topup', label: 'Wallet Top-Ups' },
                            { id: 'overflow', label: 'Wallet Overflow' }
                        ].map(f => (
                            <button key={f.id} type="button" className={`erp-btn ${logTypeFilter === f.id ? 'active' : ''}`} onClick={() => setLogTypeFilter(f.id)}>
                                {f.label}
                            </button>
                        ))}
                    </div>

                    <DataTableWrapper
                        id="vendor-log-dt"
                        dataKey={`v-log-${logTypeFilter}-${unifiedLog.length}-${confirmVoidId || ''}`}
                        pageLength={15}
                        order={[[1, 'desc'], [0, 'desc']]}
                        exportTitle="Vendor_Payments_Wallet_Log"
                    >
                        <thead>
                            <tr>
                                <th>ID · Type</th>
                                <th>Date</th>
                                <th>Vendor</th>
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
                                    <td style={{ fontWeight: 600 }}>{row.vendorName}</td>
                                    <td style={{ fontSize: 12 }}>{row.ref}</td>
                                    <td>
                                        <div>{row.method}</div>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{row.bankRef}</div>
                                    </td>
                                    <td className="text-end" data-order={row.amount} style={{ fontWeight: 700, color: '#16a34a' }}>ETB {fmtETB(row.amount)}</td>
                                    <td className="text-end">
                                        <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                                            {row.kind === 'payment' && canEdit && (
                                                <button type="button" className="erp-btn" style={{ padding: '4px 7px' }} title="Edit Payment" onClick={() => setPayModal({ open: true, mode: 'bank', vendorId: row.raw.VendorId, creditId: row.raw.AppliedToCreditId, editingDeposit: row.raw })}>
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

            {/* AP Credit Settlement History Modal */}
            {(creditDetail || loadingCreditDetail) && (
                <div className="modal-overlay" style={{ zIndex: 1220 }}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 640, maxHeight: '88vh', background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                                {creditDetail ? `AP Credit History · ${creditDetail.id} (${creditDetail.PurchaseId})` : 'Loading...'}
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
                                    <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Settlement History</h4>
                                    <table className="table table-sm mb-0" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                        <thead><tr><th>Type</th><th>Ref</th><th>Date</th><th className="text-end">Amount</th></tr></thead>
                                        <tbody>
                                            {(creditDetail.deposits || []).map(d => (
                                                <tr key={`d-${d.id}`}><td>Bank/Cash Payment</td><td>{d.id} {d.ReferenceNo ? `(${d.ReferenceNo})` : ''}</td><td>{fmtDate(d.DepositDate)}</td><td className="text-end">ETB {fmtETB(d.AppliedAmount || d.DepositAmount)}</td></tr>
                                            ))}
                                            {(creditDetail.walletApplications || []).map(w => (
                                                <tr key={`w-${w.id}`}><td>Wallet Applied</td><td>{w.WalletId}</td><td>{fmtDate(w.AppliedAt)}</td><td className="text-end">ETB {fmtETB(w.AmountApplied)}</td></tr>
                                            ))}
                                            {(!creditDetail.deposits?.length && !creditDetail.walletApplications?.length) && (
                                                <tr><td colSpan={4} className="text-center text-muted py-3">No payments recorded yet.</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </>
                            )}
                        </div>
                        {creditDetail && creditDetail.Status !== 'Settled' && canAdd && (
                            <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                                <button type="button" className="erp-btn" onClick={() => {
                                    const c = creditDetail;
                                    setCreditDetail(null);
                                    setPayModal({ open: true, mode: 'wallet', vendorId: c.VendorId, creditId: c.id, editingDeposit: null });
                                }}>Use Vendor Wallet</button>
                                <button type="button" className="erp-btn active" onClick={() => {
                                    const c = creditDetail;
                                    setCreditDetail(null);
                                    setPayModal({ open: true, mode: 'bank', vendorId: c.VendorId, creditId: c.id, editingDeposit: null });
                                }}>Pay Vendor</button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Modals & Drawer */}
            <PayVendorModal
                isOpen={payModal.open}
                onClose={() => setPayModal(p => ({ ...p, open: false, editingDeposit: null }))}
                initialMode={payModal.mode}
                initialVendorId={payModal.vendorId}
                initialCreditId={payModal.creditId}
                editingDeposit={payModal.editingDeposit}
                vendors={vendors}
                vendorBalances={vendorBalances}
                vendorCredits={vendorCredits}
                paymentMethods={paymentMethods}
                onSuccess={onRefreshAll}
                notify={notify}
            />

            <TopUpVendorWalletModal
                isOpen={topUpModal.open}
                onClose={() => setTopUpModal(p => ({ ...p, open: false }))}
                initialVendorId={topUpModal.vendorId}
                vendors={vendors}
                paymentMethods={paymentMethods}
                onSuccess={onRefreshAll}
                notify={notify}
            />

            <VendorAccountDrawer
                vendor={drawerState.vendor}
                initialTab={drawerState.tab}
                vendorCredits={vendorCredits}
                vendorWallets={vendorWallets}
                onClose={() => setDrawerState({ vendor: null, tab: 'statement' })}
                onPay={(vid, cid, m) => setPayModal({ open: true, mode: m || 'bank', vendorId: vid, creditId: cid || '', editingDeposit: null })}
                onTopUp={(vid) => setTopUpModal({ open: true, vendorId: vid })}
                onRefreshAll={onRefreshAll}
                canAdd={canAdd}
                isAdmin={isAdmin}
                notify={notify}
                calendarMode={calendarMode}
            />
        </div>
    );
};

export default VendorAPSection;
