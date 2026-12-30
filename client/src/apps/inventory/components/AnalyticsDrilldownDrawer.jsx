import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { X, Loader2 } from 'lucide-react';
import API_URL from '../config';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const fmtETB = (n) => `ETB ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const AnalyticsDrilldownDrawer = ({ target, onClose, calendarMode = 'GC' }) => {
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!target) return;
        let cancelled = false;
        setLoading(true);
        setError('');
        setData(null);

        axios.get(`${API_URL}/dashboard/drilldown`, { params: { type: target.type, id: target.id } })
            .then(res => { if (!cancelled) setData(res.data); })
            .catch(err => { if (!cancelled) setError(err.response?.data?.error || 'Failed to load details'); })
            .finally(() => { if (!cancelled) setLoading(false); });

        return () => { cancelled = true; };
    }, [target]);

    if (!target) return null;

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    };

    return (
        <div className="erp-drawer-backdrop">
            <div className="erp-drawer" onClick={(e) => e.stopPropagation()}>
                <div className="erp-drawer-header">
                    <div>
                        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                            {target.type === 'customer' ? 'Customer Detail' : target.type === 'sku' ? 'SKU Detail' : 'Credit Detail'}
                        </div>
                        <h3 style={{ margin: '2px 0 0', fontSize: 16, fontWeight: 700 }}>{target.label || target.id}</h3>
                    </div>
                    <button type="button" className="erp-btn" onClick={onClose} aria-label="Close drawer">
                        <X size={15} />
                    </button>
                </div>

                <div className="erp-drawer-body">
                    {loading && (
                        <div style={{ textAlign: 'center', padding: 36, color: 'var(--erp-muted)' }}>
                            <Loader2 size={22} className="spin" />
                            <div style={{ marginTop: 8, fontSize: 12.5 }}>Loading details...</div>
                        </div>
                    )}

                    {error && (
                        <div style={{ padding: 12, borderRadius: 6, background: 'rgba(220,53,69,0.1)', color: 'var(--erp-danger)', fontSize: 12.5 }}>
                            {error}
                        </div>
                    )}

                    {!loading && data && data.type === 'customer' && (
                        <div>
                            <div className="erp-card" style={{ marginBottom: 12 }}>
                                <div style={{ fontSize: 12, color: 'var(--erp-muted)' }}>TIN: <strong style={{ color: 'var(--erp-text)' }}>{data.entity?.tin || '—'}</strong> &nbsp;•&nbsp; Phone: <strong style={{ color: 'var(--erp-text)' }}>{data.entity?.phone1 || '—'}</strong></div>
                                {data.entity?.address && <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginTop: 4 }}>{data.entity.address}</div>}
                            </div>

                            <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Recent Invoices ({data.invoices?.length || 0})</h4>
                            <table className="table table-sm tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                <thead>
                                    <tr><th>Invoice</th><th>Date</th><th>FS #</th><th className="text-end">Total</th></tr>
                                </thead>
                                <tbody>
                                    {(data.invoices || []).map(inv => (
                                        <tr key={inv.ID}>
                                            <td><strong>{inv.ID}</strong></td>
                                            <td>{fmtDate(inv.Date)}</td>
                                            <td>{inv.FsNumber || '—'}</td>
                                            <td className="text-end">{fmtETB(inv.TotalPrice)}</td>
                                        </tr>
                                    ))}
                                    {(!data.invoices || data.invoices.length === 0) && <tr><td colSpan={4} className="text-center text-muted">No invoices</td></tr>}
                                </tbody>
                            </table>

                            <h4 style={{ fontSize: 13, fontWeight: 700, margin: '14px 0 8px' }}>Credit History ({data.credits?.length || 0})</h4>
                            <table className="table table-sm tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                <thead>
                                    <tr><th>Credit ID</th><th>Status</th><th className="text-end">Paid</th><th className="text-end">Remaining</th></tr>
                                </thead>
                                <tbody>
                                    {(data.credits || []).map(c => (
                                        <tr key={c.id}>
                                            <td><strong>{c.id}</strong></td>
                                            <td>{c.Status}</td>
                                            <td className="text-end">{fmtETB(c.AmountPaid)}</td>
                                            <td className="text-end" style={{ color: Number(c.RemainingAmount) > 0 ? 'var(--erp-danger)' : 'var(--erp-success)', fontWeight: 700 }}>{fmtETB(c.RemainingAmount)}</td>
                                        </tr>
                                    ))}
                                    {(!data.credits || data.credits.length === 0) && <tr><td colSpan={4} className="text-center text-muted">No credit records</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {!loading && data && data.type === 'sku' && (
                        <div>
                            <div className="erp-card" style={{ marginBottom: 12 }}>
                                <div style={{ fontSize: 12, color: 'var(--erp-muted)' }}>
                                    Category: <strong style={{ color: 'var(--erp-text)' }}>{data.entity?.categoryName || '—'}</strong> &nbsp;•&nbsp;
                                    Unit: <strong style={{ color: 'var(--erp-text)' }}>{data.entity?.unitName || '—'}</strong> &nbsp;•&nbsp;
                                    Retail: <strong style={{ color: 'var(--erp-text)' }}>{fmtETB(data.entity?.price)}</strong>
                                </div>
                                <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 12.5 }} className="tabular-nums">
                                    <span>On Hand: <strong>{Number(data.entity?.onHand || 0).toLocaleString()}</strong></span>
                                    <span>Committed: <strong>{Number(data.entity?.committed || 0).toLocaleString()}</strong></span>
                                    <span>Available: <strong style={{ color: 'var(--erp-accent-dk)' }}>{Number(data.entity?.available || 0).toLocaleString()}</strong></span>
                                </div>
                            </div>

                            <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Warehouse Breakdown</h4>
                            <table className="table table-sm tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                <thead><tr><th>Warehouse</th><th className="text-end">On Hand</th></tr></thead>
                                <tbody>
                                    {(data.warehouseStock || []).map((w, idx) => (
                                        <tr key={idx}><td>{w.warehouseName}</td><td className="text-end"><strong>{Number(w.onHand || 0).toLocaleString()}</strong></td></tr>
                                    ))}
                                    {(!data.warehouseStock || data.warehouseStock.length === 0) && <tr><td colSpan={2} className="text-center text-muted">No warehouse stock rows</td></tr>}
                                </tbody>
                            </table>

                            <h4 style={{ fontSize: 13, fontWeight: 700, margin: '14px 0 8px' }}>Recent Sales ({data.recentSales?.length || 0})</h4>
                            <table className="table table-sm tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                <thead><tr><th>Sale ID</th><th>Date</th><th className="text-end">Qty</th><th className="text-end">Total</th></tr></thead>
                                <tbody>
                                    {(data.recentSales || []).map((s, idx) => (
                                        <tr key={idx}>
                                            <td><strong>{s.ID}</strong></td>
                                            <td>{fmtDate(s.Date)}</td>
                                            <td className="text-end">{Number(s.Quantity || 0).toLocaleString()}</td>
                                            <td className="text-end">{fmtETB(s.TotalPrice)}</td>
                                        </tr>
                                    ))}
                                    {(!data.recentSales || data.recentSales.length === 0) && <tr><td colSpan={4} className="text-center text-muted">No recent sales</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {!loading && data && data.type === 'credit' && (
                        <div>
                            <div className="erp-card tabular-nums" style={{ marginBottom: 12 }}>
                                <div style={{ fontSize: 13, fontWeight: 700 }}>{data.entity?.customerName || 'Customer'} — Sale {data.entity?.SalesId}</div>
                                <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 12.5 }}>
                                    <span>Total: <strong>{fmtETB(data.entity?.TotalAmount)}</strong></span>
                                    <span>Paid: <strong style={{ color: 'var(--erp-success)' }}>{fmtETB(data.entity?.AmountPaid)}</strong></span>
                                    <span>Remaining: <strong style={{ color: 'var(--erp-danger)' }}>{fmtETB(data.entity?.RemainingAmount)}</strong></span>
                                </div>
                            </div>

                            <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Payment Progress ({data.payments?.length || 0})</h4>
                            <table className="table table-sm tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                <thead><tr><th>Payment ID</th><th>Date</th><th className="text-end">Amount</th></tr></thead>
                                <tbody>
                                    {(data.payments || []).map(p => (
                                        <tr key={p.id}>
                                            <td><strong>{p.id}</strong></td>
                                            <td>{fmtDate(p.PaymentDate)}</td>
                                            <td className="text-end" style={{ color: 'var(--erp-success)', fontWeight: 700 }}>{fmtETB(p.AmountPaid)}</td>
                                        </tr>
                                    ))}
                                    {(!data.payments || data.payments.length === 0) && <tr><td colSpan={3} className="text-center text-muted">No payments recorded yet</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AnalyticsDrilldownDrawer;
