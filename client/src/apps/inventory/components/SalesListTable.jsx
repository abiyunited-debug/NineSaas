import React, { useState, useMemo } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const getSourceTag = (tranId) => {
    if (!tranId) return { label: 'Direct', bg: 'var(--erp-card-alt)', color: 'var(--erp-muted)' };
    const t = String(tranId).toUpperCase();
    if (t.startsWith('ORD-') || t.startsWith('SO-')) return { label: tranId, bg: 'rgba(98,201,213,0.14)', color: 'var(--erp-accent-dk)' };
    if (t.startsWith('PRF-') || t.startsWith('RSV-')) return { label: tranId, bg: 'rgba(139,92,246,0.12)', color: '#7c3aed' };
    if (t.startsWith('DEL-')) return { label: tranId, bg: 'rgba(40,167,69,0.12)', color: 'var(--erp-success)' };
    return { label: tranId, bg: 'var(--erp-card-alt)', color: 'var(--erp-text)' };
};

const SalesListTable = ({
    sales = [],
    creditSales = [],
    paymentMethods = [],
    dateRange,
    setDateRange,
    onRowClick,
    onNewSale,
    canAdd = true,
    calendarMode = 'GC'
}) => {
    const [statusFilter, setStatusFilter] = useState('All'); // All | Paid | Partial | Credit
    const [pmFilter, setPmFilter] = useState('');

    const creditBySaleId = useMemo(() => {
        const map = new Map();
        for (const c of creditSales || []) {
            if (c.SalesId) map.set(String(c.SalesId), c);
        }
        return map;
    }, [creditSales]);

    const enrichedSales = useMemo(() => {
        return (sales || []).map(s => {
            const cr = creditBySaleId.get(String(s.ID));
            const total = parseFloat(s.TotalPrice) || 0;
            const remaining = cr ? (parseFloat(cr.RemainingAmount) || 0) : 0;
            const paid = cr ? (parseFloat(cr.AmountPaid) || 0) : total;
            let payStatus = 'Paid';
            if (cr && remaining > 0.009) {
                payStatus = paid > 0.009 ? 'Partial' : 'Credit';
            }
            return { ...s, _total: total, _paid: paid, _remaining: remaining, _payStatus: payStatus };
        });
    }, [sales, creditBySaleId]);

    const filtered = useMemo(() => {
        return enrichedSales.filter(s => {
            if (statusFilter !== 'All' && s._payStatus !== statusFilter) return false;
            if (pmFilter && String(s.PaymentMethodId || '') !== String(pmFilter)) return false;
            const dStr = s.Date ? new Date(s.Date).toISOString().slice(0, 10) : '';
            if (dateRange?.from && dStr && dStr < dateRange.from) return false;
            if (dateRange?.to && dStr && dStr > dateRange.to) return false;
            return true;
        });
    }, [enrichedSales, statusFilter, pmFilter, dateRange]);

    const summary = useMemo(() => {
        return filtered.reduce((acc, s) => {
            acc.count += 1;
            acc.gross += s._total;
            acc.collected += Math.max(0, s._total - s._remaining);
            acc.due += s._remaining;
            return acc;
        }, { count: 0, gross: 0, collected: 0, due: 0 });
    }, [filtered]);

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const resetFilters = () => {
        setStatusFilter('All');
        setPmFilter('');
        if (setDateRange) setDateRange({ from: '', to: '' });
    };

    return (
        <div className="erp-sales-list">
            {/* Divider-Separated KPI Summary Strip */}
            <div className="erp-kpi-strip tabular-nums">
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Invoices</div>
                    <div className="erp-kpi-strip-val">{summary.count}</div>
                </div>
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Gross Sales (Inc. VAT)</div>
                    <div className="erp-kpi-strip-val">ETB {fmtETB(summary.gross)}</div>
                </div>
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Collected</div>
                    <div className="erp-kpi-strip-val" style={{ color: 'var(--erp-success)' }}>ETB {fmtETB(summary.collected)}</div>
                </div>
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Unpaid / Credit Due</div>
                    <div className="erp-kpi-strip-val" style={{ color: summary.due > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>ETB {fmtETB(summary.due)}</div>
                </div>
            </div>

            {/* Single-Row Filter Toolbar */}
            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {['All', 'Paid', 'Partial', 'Credit'].map(st => (
                        <button key={st} type="button" className={`erp-preset-btn ${statusFilter === st ? 'active' : ''}`} onClick={() => setStatusFilter(st)}>
                            {st}
                        </button>
                    ))}
                </div>

                <select className="erp-select" value={pmFilter} onChange={e => setPmFilter(e.target.value)}>
                    <option value="">All Payment Modes</option>
                    {(paymentMethods || []).map(pm => <option key={pm.id} value={pm.id}>{pm.name}</option>)}
                </select>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>From</span>
                    <input type="date" className="erp-input" value={dateRange?.from || ''} onChange={e => setDateRange(p => ({ ...p, from: e.target.value }))} />
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>To</span>
                    <input type="date" className="erp-input" value={dateRange?.to || ''} onChange={e => setDateRange(p => ({ ...p, to: e.target.value }))} />
                </div>

                {(statusFilter !== 'All' || pmFilter || dateRange?.from || dateRange?.to) && (
                    <button type="button" className="erp-btn" onClick={resetFilters}><RotateCcw size={13} /> Reset</button>
                )}

                {canAdd && onNewSale && (
                    <button type="button" className="erp-btn active" style={{ marginLeft: 'auto' }} onClick={onNewSale}>
                        <Plus size={13} /> New Sale
                    </button>
                )}
            </div>

            {/* DataTable (All Columns Visible, No Actions Column — Click Row for Details) */}
            <DataTableWrapper
                id="sales-list-dt"
                dataKey={`sales-${statusFilter}-${pmFilter}-${dateRange?.from || ''}-${dateRange?.to || ''}-${filtered.length}`}
                pageLength={15}
                order={[[2, 'desc'], [0, 'desc']]}
                exportTitle="Sales_Invoices"
            >
                <thead>
                    <tr>
                        <th>Invoice · FS #</th>
                        <th>Reference ID · Ref</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>Staff</th>
                        <th>Payment</th>
                        <th className="text-end">Subtotal</th>
                        <th className="text-end">VAT</th>
                        <th className="text-end">WHT</th>
                        <th className="text-end">Total (ETB)</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(s => {
                        const src = getSourceTag(s.TranId);
                        const statusColor = s._payStatus === 'Paid' ? 'var(--erp-success)' : s._payStatus === 'Partial' ? 'var(--erp-warning)' : 'var(--erp-danger)';
                        const invoicedBy = s.userFullName || s.userName || '—';
                        const creator = s.orderCreatorFullName || s.orderCreatorUserName || '';
                        return (
                            <tr key={s.ID} style={{ cursor: 'pointer' }} onClick={() => onRowClick && onRowClick(s.ID)}>
                                <td>
                                    <div className="erp-id-accent">{s.ID}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{s.FsNumber ? `FS: ${s.FsNumber}` : 'No FS #'}</div>
                                </td>
                                <td>
                                    <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: src.bg, color: src.color }}>
                                        {src.label}
                                    </span>
                                    {s.RefNumber && <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>Ref: {s.RefNumber}</div>}
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={s.Date ? new Date(s.Date).getTime() : 0}>{fmtDate(s.Date)}</td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{s.customerName || 'Walk-in'}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>
                                        {s.customerTin ? `TIN: ${s.customerTin}` : (s.customerPhone || '—')}
                                    </div>
                                </td>
                                <td>
                                    <div>{invoicedBy}</div>
                                    {creator && creator !== invoicedBy && (
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>By: {creator}</div>
                                    )}
                                </td>
                                <td>
                                    <div style={{ fontWeight: 700, color: statusColor }}>
                                        {s._payStatus}
                                        {s._remaining > 0.009 && <span style={{ fontWeight: 500, fontSize: 11 }}> (Due {fmtETB(s._remaining)})</span>}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{s.paymentMethodName || (s._payStatus === 'Credit' ? 'Credit' : '—')}</div>
                                </td>
                                <td className="text-end">{fmtETB(s.SubPric)}</td>
                                <td className="text-end">{fmtETB(s.VAT)}</td>
                                <td className="text-end">{parseFloat(s.Withholding) > 0 ? fmtETB(s.Withholding) : '0.00'}</td>
                                <td className="text-end"><strong>{fmtETB(s._total)}</strong></td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </div>
    );
};

export default SalesListTable;
