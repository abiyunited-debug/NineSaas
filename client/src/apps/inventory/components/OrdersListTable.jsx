import React, { useState, useMemo } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const STATUS_STYLE = {
    Completed: 'var(--erp-success)',
    Confirmed: 'var(--erp-accent-dk)',
    Pending: 'var(--erp-warning)',
    Cancelled: 'var(--erp-danger)'
};

const OrdersListTable = ({
    orders = [],
    dateRange,
    setDateRange,
    onRowClick,
    onNewOrder,
    canAdd = true,
    calendarMode = 'GC'
}) => {
    const [statusFilter, setStatusFilter] = useState('All');

    const filtered = useMemo(() => {
        return (orders || []).filter(o => {
            const st = o.Status || 'Pending';
            if (statusFilter !== 'All' && st !== statusFilter) return false;
            const dStr = o.Date ? new Date(o.Date).toISOString().slice(0, 10) : '';
            if (dateRange?.from && dStr && dStr < dateRange.from) return false;
            if (dateRange?.to && dStr && dStr > dateRange.to) return false;
            return true;
        });
    }, [orders, statusFilter, dateRange]);

    const summary = useMemo(() => {
        return filtered.reduce((acc, o) => {
            acc.count += 1;
            acc.total += parseFloat(o.TotalPrice) || 0;
            if ((o.Status || 'Pending') === 'Pending') acc.pending += 1;
            if (o.Status === 'Confirmed') acc.confirmed += 1;
            return acc;
        }, { count: 0, total: 0, pending: 0, confirmed: 0 });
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
        if (setDateRange) setDateRange({ from: '', to: '' });
    };

    return (
        <div className="erp-sales-list">
            <div className="erp-card tabular-nums" style={{ padding: '9px 14px', marginBottom: 10, display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', fontSize: 12.5 }}>
                <span><strong>{summary.count}</strong> <span style={{ color: 'var(--erp-muted)' }}>Orders</span></span>
                <span><span style={{ color: 'var(--erp-muted)' }}>Total Value:</span> <strong>ETB {fmtETB(summary.total)}</strong></span>
                <span><span style={{ color: 'var(--erp-muted)' }}>Pending:</span> <strong style={{ color: 'var(--erp-warning)' }}>{summary.pending}</strong></span>
                <span><span style={{ color: 'var(--erp-muted)' }}>Confirmed:</span> <strong style={{ color: 'var(--erp-accent-dk)' }}>{summary.confirmed}</strong></span>
            </div>

            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {['All', 'Pending', 'Confirmed', 'Completed', 'Cancelled'].map(st => (
                        <button key={st} type="button" className={`erp-preset-btn ${statusFilter === st ? 'active' : ''}`} onClick={() => setStatusFilter(st)}>
                            {st}
                        </button>
                    ))}
                </div>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>From</span>
                    <input type="date" className="erp-input" value={dateRange?.from || ''} onChange={e => setDateRange(p => ({ ...p, from: e.target.value }))} />
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>To</span>
                    <input type="date" className="erp-input" value={dateRange?.to || ''} onChange={e => setDateRange(p => ({ ...p, to: e.target.value }))} />
                </div>

                {(statusFilter !== 'All' || dateRange?.from || dateRange?.to) && (
                    <button type="button" className="erp-btn" onClick={resetFilters}><RotateCcw size={13} /> Reset</button>
                )}

                {canAdd && onNewOrder && (
                    <button type="button" className="erp-btn active" style={{ marginLeft: 'auto' }} onClick={onNewOrder}>
                        <Plus size={13} /> New Order
                    </button>
                )}
            </div>

            <DataTableWrapper
                id="orders-list-dt"
                dataKey={`ord-${statusFilter}-${dateRange?.from || ''}-${dateRange?.to || ''}-${filtered.length}`}
                pageLength={15}
                order={[[1, 'desc'], [0, 'desc']]}
                exportTitle="Sales_Orders"
            >
                <thead>
                    <tr>
                        <th>Order ID</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>Staff</th>
                        <th>Status</th>
                        <th className="text-end">Subtotal</th>
                        <th className="text-end">VAT</th>
                        <th className="text-end">Total (ETB)</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(o => {
                        const st = o.Status || 'Pending';
                        return (
                            <tr key={o.ID} style={{ cursor: 'pointer' }} onClick={() => onRowClick && onRowClick(o.ID)}>
                                <td><span className="erp-id-accent">{o.ID}</span></td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={o.Date ? new Date(o.Date).getTime() : 0}>{fmtDate(o.Date)}</td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{o.customerName || 'Walk-in'}</div>
                                    {o.customerTin && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>TIN: {o.customerTin}</div>}
                                </td>
                                <td>{o.userName || '—'}</td>
                                <td style={{ fontWeight: 700, color: STATUS_STYLE[st] || 'var(--erp-muted)' }}>{st}</td>
                                <td className="text-end">{fmtETB(o.SubPric)}</td>
                                <td className="text-end">{fmtETB(o.VAT)}</td>
                                <td className="text-end"><strong>{fmtETB(o.TotalPrice)}</strong></td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </div>
    );
};

export default OrdersListTable;
