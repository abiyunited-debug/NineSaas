import React, { useState, useMemo } from 'react';
import { Plus, RotateCcw, Columns } from 'lucide-react';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PurchaseBillsTable = ({
    purchases = [],
    vendorCredits = [],
    dateRange,
    setDateRange,
    onRowClick,
    onNewPurchase,
    canAdd = true,
    calendarMode = 'GC'
}) => {
    const [payFilter, setPayFilter] = useState('All'); // All | Paid | Partial | Credit
    const [bincardFilter, setBincardFilter] = useState('All'); // All | Pending | Processed
    const [showTaxCols, setShowTaxCols] = useState(false);

    const creditByPurchaseId = useMemo(() => {
        const m = new Map();
        for (const c of vendorCredits || []) {
            if (c.PurchaseId) m.set(String(c.PurchaseId), c);
        }
        return m;
    }, [vendorCredits]);

    const enriched = useMemo(() => {
        return (purchases || []).map(p => {
            const cr = creditByPurchaseId.get(String(p.ID));
            const total = parseFloat(p.TotalPrice || 0);
            const remaining = cr ? parseFloat(cr.RemainingAmount || 0) : 0;
            const paid = cr ? parseFloat(cr.AmountPaid || 0) : total;
            let payStatus = 'Paid';
            if (cr && remaining > 0.009) {
                payStatus = paid > 0.009 ? 'Partial' : 'Credit';
            }
            const bincardStatus = p.status === 'Processed' ? 'Processed' : 'Pending';
            return { ...p, _total: total, _paid: paid, _remaining: remaining, _payStatus: payStatus, _bincardStatus: bincardStatus };
        });
    }, [purchases, creditByPurchaseId]);

    const filtered = useMemo(() => {
        return enriched.filter(p => {
            if (payFilter !== 'All' && p._payStatus !== payFilter) return false;
            if (bincardFilter !== 'All' && p._bincardStatus !== bincardFilter) return false;
            const dStr = p.Date ? new Date(p.Date).toISOString().slice(0, 10) : '';
            if (dateRange?.from && dStr && dStr < dateRange.from) return false;
            if (dateRange?.to && dStr && dStr > dateRange.to) return false;
            return true;
        });
    }, [enriched, payFilter, bincardFilter, dateRange]);

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const resetFilters = () => {
        setPayFilter('All');
        setBincardFilter('All');
        if (setDateRange) setDateRange({ from: '', to: '' });
    };

    return (
        <div>
            {/* Toolbar */}
            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {['All', 'Paid', 'Partial', 'Credit'].map(st => (
                        <button key={st} type="button" className={`erp-preset-btn ${payFilter === st ? 'active' : ''}`} onClick={() => setPayFilter(st)}>
                            {st}
                        </button>
                    ))}
                </div>

                <div className="erp-preset-group">
                    {['All', 'Pending', 'Processed'].map(st => (
                        <button key={st} type="button" className={`erp-preset-btn ${bincardFilter === st ? 'active' : ''}`} onClick={() => setBincardFilter(st)}>
                            {st === 'All' ? 'All Bincard' : st}
                        </button>
                    ))}
                </div>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>From</span>
                    <input type="date" className="erp-input" value={dateRange?.from || ''} onChange={e => setDateRange && setDateRange(p => ({ ...p, from: e.target.value }))} />
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>To</span>
                    <input type="date" className="erp-input" value={dateRange?.to || ''} onChange={e => setDateRange && setDateRange(p => ({ ...p, to: e.target.value }))} />
                </div>

                <button type="button" className={`erp-btn ${showTaxCols ? 'active' : ''}`} onClick={() => setShowTaxCols(v => !v)} title="Toggle Subtotal / VAT / WHT columns">
                    <Columns size={13} /> Sub · VAT · WHT
                </button>

                {(payFilter !== 'All' || bincardFilter !== 'All' || dateRange?.from || dateRange?.to) && (
                    <button type="button" className="erp-btn" onClick={resetFilters}><RotateCcw size={13} /> Reset</button>
                )}

                {canAdd && onNewPurchase && (
                    <button type="button" className="erp-btn active" style={{ marginLeft: 'auto' }} onClick={onNewPurchase}>
                        <Plus size={13} /> New Purchase
                    </button>
                )}
            </div>

            {/* DataTable (No Actions Column — Click Row for Purchase Voucher Modal) */}
            <DataTableWrapper
                id="purchase-bills-dt"
                dataKey={`pur-bills-${payFilter}-${bincardFilter}-${showTaxCols ? 1 : 0}-${dateRange?.from || ''}-${dateRange?.to || ''}-${filtered.length}`}
                pageLength={15}
                order={[[2, 'desc'], [0, 'desc']]}
                exportTitle="Purchase_Bills"
            >
                <thead>
                    <tr>
                        <th>Purchase · FS #</th>
                        <th>Supplier Ref · Source</th>
                        <th>Date</th>
                        <th>Vendor</th>
                        <th>Bincard</th>
                        <th>Payment</th>
                        {showTaxCols && <th className="text-end">Sub · VAT · WHT</th>}
                        <th className="text-end">Total (ETB)</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(p => {
                        const payColor = p._payStatus === 'Paid' ? 'var(--erp-success)' : p._payStatus === 'Partial' ? 'var(--erp-warning)' : 'var(--erp-danger)';
                        const binColor = p._bincardStatus === 'Processed' ? 'var(--erp-success)' : 'var(--erp-warning)';
                        const srcType = p.SourceType || 'Direct';
                        return (
                            <tr key={p.ID} style={{ cursor: 'pointer' }} onClick={() => onRowClick && onRowClick(p.ID)}>
                                <td>
                                    <div className="erp-id-accent">{p.ID}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>
                                        {p.FsNumber ? `FS: ${p.FsNumber}` : 'No FS #'}{p.MRC ? ` · MRC: ${p.MRC}` : ''}
                                    </div>
                                </td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{p.RefNumber || '—'}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>
                                        {srcType}{p.SourceRefId ? `: ${p.SourceRefId}` : ''}
                                    </div>
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={p.Date ? new Date(p.Date).getTime() : 0}>
                                    {fmtDate(p.Date)}
                                </td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{p.vendorName || 'Direct Supplier'}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{p.vendorTin ? `TIN: ${p.vendorTin}` : '—'}</div>
                                </td>
                                <td>
                                    <span style={{ fontWeight: 700, color: binColor }}>{p._bincardStatus}</span>
                                </td>
                                <td>
                                    <div style={{ fontWeight: 700, color: payColor }}>
                                        {p._payStatus}
                                        {p._remaining > 0.009 && <span style={{ fontWeight: 500, fontSize: 11 }}> (Due {fmtETB(p._remaining)})</span>}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{p.paymentMethodName || (p._payStatus === 'Credit' ? 'AP Credit' : '—')}</div>
                                </td>
                                {showTaxCols && (
                                    <td className="text-end" style={{ fontSize: 11.5 }}>
                                        <div>Sub: {fmtETB(p.SubPric)}</div>
                                        <div style={{ color: 'var(--erp-muted)' }}>
                                            VAT: {fmtETB(p.VAT)}{parseFloat(p.Withholding || 0) > 0 ? ` · WHT: -${fmtETB(p.Withholding)}` : ''}
                                        </div>
                                    </td>
                                )}
                                <td className="text-end" data-order={p._total}>
                                    <strong>{fmtETB(p._total)}</strong>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </div>
    );
};

export default PurchaseBillsTable;
