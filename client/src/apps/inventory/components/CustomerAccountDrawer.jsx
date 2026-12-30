import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { X, Download, Printer, RefreshCw, Banknote, Wallet } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const API_SALES = `${API_URL}/sales`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CustomerAccountDrawer = ({
    customer,
    initialTab = 'statement', // 'credits' | 'wallet' | 'statement'
    onClose,
    creditSales = [],
    walletDeposits = [],
    isAdmin = false,
    canAdd = false,
    onCollect,
    onTopUp,
    onRefreshAll,
    notify,
    calendarMode = 'GC'
}) => {
    const [tab, setTab] = useState(initialTab);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [ledgerData, setLedgerData] = useState({ summary: {}, openingBalance: '0.00', ledger: [] });
    const [loadingLedger, setLoadingLedger] = useState(false);
    const [rebuilding, setRebuilding] = useState(false);

    useEffect(() => {
        setTab(initialTab || 'statement');
    }, [customer?.id, initialTab]);

    const fetchLedger = useCallback(async () => {
        if (!customer?.id) return;
        setLoadingLedger(true);
        try {
            const params = {};
            if (startDate) params.startDate = startDate;
            if (endDate) params.endDate = endDate;
            const res = await axios.get(`${API_SALES}/customer-ledger/${customer.id}`, { params });
            setLedgerData(res.data || { summary: {}, openingBalance: '0.00', ledger: [] });
        } catch (err) {
            notify && notify('Failed to load customer ledger', 'error');
        } finally {
            setLoadingLedger(false);
        }
    }, [customer?.id, startDate, endDate]);

    useEffect(() => {
        fetchLedger();
    }, [fetchLedger]);

    if (!customer) return null;

    const custCredits = (creditSales || []).filter(c => String(c.CustomerId) === String(customer.id));
    const custWallets = (walletDeposits || []).filter(w => String(w.CustomerId) === String(customer.id));
    const summary = ledgerData.summary || {};

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const handleRebuild = async () => {
        if (!window.confirm(`Rebuild physical ledger for ${customer.name}? This will recompute all running balances chronologically.`)) return;
        setRebuilding(true);
        try {
            const res = await axios.post(`${API_SALES}/customer-ledger/${customer.id}/rebuild`);
            notify && notify(res.data?.message || 'Ledger rebuilt successfully', 'success');
            await fetchLedger();
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to rebuild ledger', 'error');
        } finally {
            setRebuilding(false);
        }
    };

    const exportStatementCsv = () => {
        const headers = ['Date', 'Type', 'Reference', 'Detail', 'Debit', 'Credit', 'Running Balance'];
        const rows = [
            headers.join(','),
            ...(startDate ? [[startDate, 'Opening Balance', '', 'Balance brought forward', '', '', ledgerData.openingBalance || '0.00'].join(',')] : []),
            ...(ledgerData.ledger || []).map(r => [
                r.date || '',
                `"${String(r.type || '').replace(/"/g, '""')}"`,
                r.refId || '',
                `"${String(r.detail || '').replace(/"/g, '""')}"`,
                r.flow === 'Debit' ? r.amount : '',
                r.flow === 'Credit' ? r.amount : '',
                r.runningBalance || '0.00'
            ].join(','))
        ];
        const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Statement_${String(customer.name || customer.id).replace(/\s+/g, '_')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="erp-drawer-backdrop" style={{ zIndex: 1200 }}>
            <div className="erp-drawer" style={{ width: 680, maxWidth: '96vw' }} onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: '#fff', fontFamily: 'var(--font-heading)' }}>{customer.name}</h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)' }}>
                            {customer.tin ? `TIN ${customer.tin}` : 'No TIN'}{customer.phone1 ? ` · ${customer.phone1}` : ''}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={20} /></button>
                </div>

                {/* 4 Summary Metrics + Quick CTAs */}
                <div style={{ padding: '12px 20px', background: 'var(--erp-canvas)', borderBottom: '1px solid var(--erp-border)', flexShrink: 0 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 10 }} className="tabular-nums">
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Purchased</div>
                            <div style={{ fontSize: 14, fontWeight: 700 }}>ETB {fmtETB(summary.totalPurchased ?? customer.totalPurchased)}</div>
                        </div>
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Credit Due</div>
                            <div style={{ fontSize: 14, fontWeight: 700, color: Number(summary.creditBalance ?? customer.creditBalance) > 0 ? 'var(--erp-danger)' : 'var(--erp-text)' }}>
                                ETB {fmtETB(summary.creditBalance ?? customer.creditBalance)}
                            </div>
                        </div>
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Wallet</div>
                            <div style={{ fontSize: 14, fontWeight: 700, color: '#16a34a' }}>ETB {fmtETB(summary.walletBalance ?? customer.walletBalance)}</div>
                        </div>
                        <div className="erp-card" style={{ padding: '8px 10px' }}>
                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Net Balance</div>
                            <div style={{ fontSize: 14, fontWeight: 700 }}>ETB {fmtETB(summary.netBalance ?? customer.netBalance)}</div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <div className="erp-preset-group">
                            {[
                                { id: 'statement', label: 'Statement / Ledger' },
                                { id: 'credits', label: `Credits (${custCredits.length})` },
                                { id: 'wallet', label: `Wallet (${custWallets.length})` }
                            ].map(t => (
                                <button key={t.id} type="button" className={`erp-preset-btn ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        {canAdd && (
                            <div style={{ display: 'flex', gap: 6 }}>
                                <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)' }} onClick={() => onTopUp(customer.id)}>
                                    <Wallet size={13} /> Top Up
                                </button>
                                <button type="button" className="erp-btn active" onClick={() => onCollect(customer.id, '', 'bank')}>
                                    <Banknote size={13} /> Collect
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
                                        <button type="button" className="erp-btn" disabled={rebuilding} onClick={handleRebuild} title="Rebuild physical customer_ledger from source transactions">
                                            <RefreshCw size={12} className={rebuilding ? 'spin' : ''} /> Rebuild
                                        </button>
                                    )}
                                </div>
                            </div>

                            <DataTableWrapper
                                id={`drawer-ledger-dt-${customer.id}`}
                                dataKey={`drawer-ledger-${customer.id}-${startDate}-${endDate}-${(ledgerData.ledger || []).length}-${ledgerData.openingBalance}`}
                                pageLength={15}
                                order={[[0, 'desc']]}
                                exportTitle={`Statement_${(customer.name || 'Customer').replace(/\s+/g, '_')}`}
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
                                            <td style={{ whiteSpace: 'nowrap' }} data-order={(r.rawDate || r.date) ? (new Date(r.rawDate || r.date).getTime() + idx) : idx}>{fmtDate(r.rawDate || r.date)}</td>
                                            <td>
                                                <div style={{ fontWeight: 600 }}>{r.type} · {r.refId}</div>
                                                {r.detail && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{r.detail}</div>}
                                            </td>
                                            <td style={{ color: 'var(--erp-danger)' }} className="text-end">
                                                {r.flow === 'Debit' ? fmtETB(r.amount) : '—'}
                                            </td>
                                            <td style={{ color: '#16a34a' }} className="text-end">
                                                {r.flow === 'Credit' ? fmtETB(r.amount) : '—'}
                                            </td>
                                            <td style={{ fontWeight: 700 }} className="text-end">
                                                {fmtETB(r.runningBalance)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </DataTableWrapper>
                        </div>
                    )}

                    {tab === 'credits' && (
                        <DataTableWrapper
                            id={`drawer-credits-dt-${customer.id}`}
                            dataKey={`drawer-credits-${customer.id}-${custCredits.length}`}
                            pageLength={10}
                            order={[[0, 'desc']]}
                            exportTitle={`Credits_${(customer.name || 'Customer').replace(/\s+/g, '_')}`}
                        >
                            <thead>
                                <tr>
                                    <th>Credit · Sale</th>
                                    <th className="text-end">Total</th>
                                    <th className="text-end">Remaining</th>
                                    <th>Status</th>
                                    <th className="text-end">Action</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {custCredits.map(c => (
                                    <tr key={c.id}>
                                        <td data-order={c.CreatedAt ? new Date(c.CreatedAt).getTime() : 0}>
                                            <div style={{ fontWeight: 700 }}>{c.id}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{c.SalesId} · {fmtDate(c.CreatedAt)}</div>
                                        </td>
                                        <td className="text-end">{fmtETB(c.TotalAmount)}</td>
                                        <td style={{ fontWeight: 700, color: Number(c.RemainingAmount) > 0 ? 'var(--erp-danger)' : '#16a34a' }} className="text-end">{fmtETB(c.RemainingAmount)}</td>
                                        <td style={{ fontWeight: 600 }}>{c.Status}</td>
                                        <td className="text-end">
                                            {c.Status !== 'Settled' && canAdd && (
                                                <div style={{ display: 'inline-flex', gap: 4 }}>
                                                    {Number(summary.walletBalance ?? customer.walletBalance) > 0 && (
                                                        <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => onCollect(customer.id, c.id, 'wallet')}>Use Wallet</button>
                                                    )}
                                                    <button type="button" className="erp-btn active" style={{ fontSize: 11, padding: '3px 7px' }} onClick={() => onCollect(customer.id, c.id, 'bank')}>Collect</button>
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
                            id={`drawer-wallet-dt-${customer.id}`}
                            dataKey={`drawer-wallet-${customer.id}-${custWallets.length}`}
                            pageLength={10}
                            order={[[1, 'desc'], [0, 'desc']]}
                            exportTitle={`Wallet_${(customer.name || 'Customer').replace(/\s+/g, '_')}`}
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
                                {custWallets.map(w => (
                                    <tr key={w.id}>
                                        <td>
                                            <div style={{ fontWeight: 700 }}>{w.id}</div>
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

export default CustomerAccountDrawer;
