import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { X, Download, Printer, RefreshCw, Banknote, Wallet } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const API_PURCHASES = `${API_URL}/purchases`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const VendorAccountDrawer = ({
    vendor,
    initialTab = 'statement',
    vendorCredits = [],
    vendorWallets = [],
    onClose,
    onPay,
    onTopUp,
    onRefreshAll,
    canAdd = false,
    isAdmin = false,
    notify,
    calendarMode = 'GC'
}) => {
    const [tab, setTab] = useState(initialTab);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [ledgerData, setLedgerData] = useState({ summary: {}, openingBalance: 0, closingBalance: 0, ledger: [] });
    const [loadingLedger, setLoadingLedger] = useState(false);
    const [rebuilding, setRebuilding] = useState(false);

    useEffect(() => {
        if (vendor) setTab(initialTab || 'statement');
    }, [vendor, initialTab]);

    const loadLedger = useCallback(async () => {
        if (!vendor?.id) return;
        setLoadingLedger(true);
        try {
            const params = new URLSearchParams();
            if (startDate) params.set('startDate', startDate);
            if (endDate) params.set('endDate', endDate);
            const qs = params.toString() ? `?${params.toString()}` : '';
            const res = await axios.get(`${API_PURCHASES}/vendors/${vendor.id}/statement${qs}`);
            setLedgerData(res.data || { summary: {}, openingBalance: 0, closingBalance: 0, ledger: [] });
        } catch (err) {
            notify && notify('Failed to load vendor statement', 'error');
        } finally {
            setLoadingLedger(false);
        }
    }, [vendor?.id, startDate, endDate]);

    useEffect(() => {
        if (vendor?.id) loadLedger();
    }, [vendor?.id, loadLedger]);

    if (!vendor) return null;

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const vendCredits = (vendorCredits || []).filter(c => String(c.VendorId) === String(vendor.id));
    const vendWallets = (vendorWallets || []).filter(w => String(w.VendorId) === String(vendor.id));

    const handleRebuild = async () => {
        setRebuilding(true);
        try {
            await axios.post(`${API_PURCHASES}/vendors/${vendor.id}/recalculate-ledger`);
            notify && notify('Vendor ledger rebuilt cleanly', 'success');
            await loadLedger();
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to rebuild vendor ledger', 'error');
        } finally {
            setRebuilding(false);
        }
    };

    const exportStatementCsv = () => {
        const headers = ['Date', 'Type', 'Reference', 'Detail', 'Debit', 'Credit', 'Running Balance'];
        const rows = [];
        if (startDate) {
            rows.push([startDate, 'Opening Balance', '', '', '', '', Number(ledgerData.openingBalance || 0).toFixed(2)]);
        }
        for (const r of ledgerData.ledger || []) {
            rows.push([
                r.date || '',
                r.type || '',
                r.refId || '',
                (r.detail || '').replace(/"/g, '""'),
                r.flow === 'Debit' ? Number(r.amount || 0).toFixed(2) : '',
                r.flow === 'Credit' ? Number(r.amount || 0).toFixed(2) : '',
                Number(r.runningBalance || 0).toFixed(2)
            ]);
        }
        const csv = [headers.join(','), ...rows.map(r => r.map(v => `"${v}"`).join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Vendor_Statement_${(vendor.name || vendor.id).replace(/\s+/g, '_')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const summary = ledgerData.summary || {};

    return (
        <div className="erp-drawer-backdrop" style={{ zIndex: 1220 }}>
            <div className="erp-drawer" style={{ width: 680, maxWidth: '96vw' }} onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#fff' }}>{vendor.name}</h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                            {vendor.tin ? `TIN: ${vendor.tin}` : 'No TIN'}{vendor.phone1 ? ` · ${vendor.phone1}` : ''}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* 4 Summary Metrics + Quick Actions */}
                <div style={{ padding: '14px 20px', background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginBottom: 12 }} className="tabular-nums">
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 600 }}>Total Purchased</div>
                            <div style={{ fontSize: 14, fontWeight: 700 }}>ETB {fmtETB(summary.totalPurchased ?? vendor.totalPurchased)}</div>
                        </div>
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 600 }}>Open AP Due</div>
                            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--erp-danger)' }}>ETB {fmtETB(summary.creditBalance ?? vendor.creditBalance)}</div>
                        </div>
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 600 }}>Vendor Wallet</div>
                            <div style={{ fontSize: 14, fontWeight: 700, color: '#16a34a' }}>ETB {fmtETB(summary.walletBalance ?? vendor.walletBalance)}</div>
                        </div>
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 600 }}>Net Position</div>
                            <div style={{ fontSize: 14, fontWeight: 700 }}>
                                ETB {fmtETB((parseFloat(summary.creditBalance ?? vendor.creditBalance) || 0) - (parseFloat(summary.walletBalance ?? vendor.walletBalance) || 0))}
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div className="erp-preset-group">
                            {[
                                { id: 'statement', label: 'Ledger Statement' },
                                { id: 'credits', label: `Open AP (${vendCredits.length})` },
                                { id: 'wallet', label: `Wallet (${vendWallets.length})` }
                            ].map(t => (
                                <button key={t.id} type="button" className={`erp-preset-btn ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        {canAdd && (
                            <div style={{ display: 'flex', gap: 6 }}>
                                <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)' }} onClick={() => onTopUp(vendor.id)}>
                                    <Wallet size={13} /> + Wallet
                                </button>
                                <button type="button" className="erp-btn active" onClick={() => onPay(vendor.id, '', 'bank')}>
                                    <Banknote size={13} /> Pay Vendor
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Body */}
                <div className="erp-drawer-body" style={{ padding: '14px 20px', background: 'var(--erp-card)' }}>
                    {tab === 'statement' && (
                        <div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 12 }} className="no-print">
                                <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>From</span>
                                <input type="date" className="erp-input" value={startDate} onChange={e => setStartDate(e.target.value)} />
                                <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>To</span>
                                <input type="date" className="erp-input" value={endDate} onChange={e => setEndDate(e.target.value)} />
                                <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                                    <button type="button" className="erp-btn" onClick={exportStatementCsv}><Download size={12} /> CSV</button>
                                    <button type="button" className="erp-btn" onClick={() => window.print()}><Printer size={12} /> Print</button>
                                    {isAdmin && (
                                        <button type="button" className="erp-btn" disabled={rebuilding} onClick={handleRebuild} title="Rebuild physical vendor_ledger from source records">
                                            <RefreshCw size={12} className={rebuilding ? 'spin' : ''} /> Rebuild
                                        </button>
                                    )}
                                </div>
                            </div>

                            <DataTableWrapper
                                id={`vendor-ledger-dt-${vendor.id}`}
                                dataKey={`v-ledger-${vendor.id}-${startDate}-${endDate}-${(ledgerData.ledger || []).length}-${ledgerData.openingBalance}`}
                                pageLength={15}
                                order={[[0, 'desc']]}
                                exportTitle={`Vendor_Statement_${(vendor.name || 'Vendor').replace(/\s+/g, '_')}`}
                            >
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Type · Ref</th>
                                        <th className="text-end">Debit (+)</th>
                                        <th className="text-end">Credit (-)</th>
                                        <th className="text-end">Balance</th>
                                    </tr>
                                </thead>
                                <tbody className="tabular-nums">
                                    {startDate && (
                                        <tr style={{ background: 'var(--erp-card-alt)', fontWeight: 700 }}>
                                            <td data-order={0}>{fmtDate(startDate)}</td>
                                            <td>Opening Balance</td>
                                            <td className="text-end">—</td>
                                            <td className="text-end">—</td>
                                            <td className="text-end">ETB {fmtETB(ledgerData.openingBalance)}</td>
                                        </tr>
                                    )}
                                    {(ledgerData.ledger || []).map((r, idx) => (
                                        <tr key={r.id}>
                                            <td style={{ whiteSpace: 'nowrap' }} data-order={(r.rawDate || r.date) ? (new Date(r.rawDate || r.date).getTime() + idx) : idx}>
                                                {fmtDate(r.rawDate || r.date)}
                                            </td>
                                            <td>
                                                <div style={{ fontWeight: 600 }}>{r.type} · {r.refId}</div>
                                                {r.detail && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{r.detail}</div>}
                                            </td>
                                            <td style={{ color: 'var(--erp-danger)' }} className="text-end">{r.flow === 'Debit' ? fmtETB(r.amount) : '—'}</td>
                                            <td style={{ color: '#16a34a' }} className="text-end">{r.flow === 'Credit' ? fmtETB(r.amount) : '—'}</td>
                                            <td style={{ fontWeight: 700 }} className="text-end">{fmtETB(r.runningBalance)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </DataTableWrapper>
                        </div>
                    )}

                    {tab === 'credits' && (
                        <DataTableWrapper
                            id={`vendor-credits-dt-${vendor.id}`}
                            dataKey={`v-credits-${vendor.id}-${vendCredits.length}`}
                            pageLength={10}
                            order={[[0, 'desc']]}
                            exportTitle={`Vendor_Credits_${(vendor.name || 'Vendor').replace(/\s+/g, '_')}`}
                        >
                            <thead>
                                <tr>
                                    <th>Credit · Bill</th>
                                    <th className="text-end">Total</th>
                                    <th className="text-end">Remaining</th>
                                    <th>Status</th>
                                    <th className="text-end">Action</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {vendCredits.map(c => (
                                    <tr key={c.id}>
                                        <td data-order={c.CreatedAt ? new Date(c.CreatedAt).getTime() : 0}>
                                            <div className="erp-id-accent">{c.id}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{c.PurchaseId} · {fmtDate(c.CreatedAt)}</div>
                                        </td>
                                        <td className="text-end">{fmtETB(c.TotalAmount)}</td>
                                        <td style={{ fontWeight: 700, color: Number(c.RemainingAmount) > 0 ? 'var(--erp-danger)' : '#16a34a' }} className="text-end">{fmtETB(c.RemainingAmount)}</td>
                                        <td style={{ fontWeight: 600 }}>{c.Status}</td>
                                        <td className="text-end">
                                            {c.Status !== 'Settled' && canAdd && (
                                                <div style={{ display: 'inline-flex', gap: 4 }}>
                                                    {Number(summary.walletBalance ?? vendor.walletBalance) > 0 && (
                                                        <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => onPay(vendor.id, c.id, 'wallet')}>Use Wallet</button>
                                                    )}
                                                    <button type="button" className="erp-btn active" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => onPay(vendor.id, c.id, 'bank')}>Pay</button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    )}

                    {tab === 'wallet' && (
                        <DataTableWrapper
                            id={`vendor-wallet-dt-${vendor.id}`}
                            dataKey={`v-wallet-${vendor.id}-${vendWallets.length}`}
                            pageLength={10}
                            order={[[1, 'desc'], [0, 'desc']]}
                            exportTitle={`Vendor_Wallet_${(vendor.name || 'Vendor').replace(/\s+/g, '_')}`}
                        >
                            <thead>
                                <tr>
                                    <th>Wallet ID</th>
                                    <th>Date</th>
                                    <th className="text-end">Deposited</th>
                                    <th className="text-end">Used</th>
                                    <th className="text-end">Available</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {vendWallets.map(w => (
                                    <tr key={w.id}>
                                        <td>
                                            <div className="erp-id-accent">{w.id}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>
                                                {w.SourceDepositId ? `Overflow from ${w.SourceDepositId}` : (w.Notes || w.ReferenceNo || 'Top-up')}
                                            </div>
                                        </td>
                                        <td data-order={w.DepositDate ? new Date(w.DepositDate).getTime() : 0}>{fmtDate(w.DepositDate)}</td>
                                        <td className="text-end">{fmtETB(w.DepositAmount)}</td>
                                        <td className="text-end">{fmtETB(w.UsedAmount)}</td>
                                        <td style={{ fontWeight: 700, color: '#16a34a' }} className="text-end">{fmtETB(w.AvailableBalance)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    )}
                </div>
            </div>
        </div>
    );
};

export default VendorAccountDrawer;
