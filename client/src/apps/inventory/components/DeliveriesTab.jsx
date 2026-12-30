import React, { useState, useMemo } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const DeliveriesTab = ({
    deliveries = [],
    typeFilter = 'All',
    setTypeFilter,
    statusFilter = 'All',
    setStatusFilter,
    onRowClick,
    onNewDelivery,
    canAdd = false,
    calendarMode = 'GC'
}) => {
    const [dateRange, setDateRange] = useState({ from: '', to: '' });

    const filtered = useMemo(() => {
        return (deliveries || []).filter(d => {
            const isStandalone = d.Type === 'Standalone';
            if (typeFilter === 'Sales' && isStandalone) return false;
            if (typeFilter === 'Standalone' && !isStandalone) return false;

            const st = d.Status || 'Pending';
            const isPendingBc = !d.bincardProcessed && st !== 'Returned' && st !== 'Sold';
            if (statusFilter === 'Pending Bincard' && !isPendingBc) return false;
            if (statusFilter === 'Processed' && !(d.bincardProcessed && st !== 'Returned' && st !== 'Sold')) return false;
            if (statusFilter === 'Returned' && st !== 'Returned') return false;
            if (statusFilter === 'Sold' && st !== 'Sold') return false;

            const dStr = d.Date ? new Date(d.Date).toISOString().slice(0, 10) : '';
            if (dateRange.from && dStr && dStr < dateRange.from) return false;
            if (dateRange.to && dStr && dStr > dateRange.to) return false;
            return true;
        });
    }, [deliveries, typeFilter, statusFilter, dateRange]);

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const resetFilters = () => {
        setTypeFilter && setTypeFilter('All');
        setStatusFilter && setStatusFilter('All');
        setDateRange({ from: '', to: '' });
    };

    return (
        <div>
            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {['All', 'Sales', 'Standalone'].map(tp => (
                        <button key={tp} type="button" className={`erp-preset-btn ${typeFilter === tp ? 'active' : ''}`} onClick={() => setTypeFilter && setTypeFilter(tp)}>
                            {tp === 'All' ? 'All Types' : tp}
                        </button>
                    ))}
                </div>

                <div className="erp-preset-group">
                    {['All', 'Pending Bincard', 'Processed', 'Returned', 'Sold'].map(st => (
                        <button key={st} type="button" className={`erp-preset-btn ${statusFilter === st ? 'active' : ''}`} onClick={() => setStatusFilter && setStatusFilter(st)}>
                            {st}
                        </button>
                    ))}
                </div>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>From</span>
                    <input type="date" className="erp-input" value={dateRange.from} onChange={e => setDateRange(p => ({ ...p, from: e.target.value }))} />
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>To</span>
                    <input type="date" className="erp-input" value={dateRange.to} onChange={e => setDateRange(p => ({ ...p, to: e.target.value }))} />
                </div>

                {(typeFilter !== 'All' || statusFilter !== 'All' || dateRange.from || dateRange.to) && (
                    <button type="button" className="erp-btn" onClick={resetFilters}><RotateCcw size={13} /> Reset</button>
                )}

                {canAdd && onNewDelivery && (
                    <button type="button" className="erp-btn active" style={{ marginLeft: 'auto' }} onClick={onNewDelivery}>
                        <Plus size={13} /> New Delivery
                    </button>
                )}
            </div>

            {/* DataTable — No Actions Column; Click Row for Delivery Detail Overlay */}
            <DataTableWrapper
                id="del-deliveries-dt"
                dataKey={`del-list-${typeFilter}-${statusFilter}-${dateRange.from}-${dateRange.to}-${filtered.length}`}
                pageLength={15}
                order={[[2, 'desc'], [0, 'desc']]}
                exportTitle="Deliveries_List"
            >
                <thead>
                    <tr>
                        <th>Delivery ID</th>
                        <th>Type · Linked Sale</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th className="text-end">Items · Units</th>
                        <th>Bincard</th>
                        <th>Status</th>
                        <th>Staff</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(d => {
                        const isStandalone = d.Type === 'Standalone';
                        const st = d.Status || 'Pending';
                        const statusColor = st === 'Returned' ? 'var(--erp-danger)'
                            : st === 'Sold' ? '#0891b2'
                            : d.bincardProcessed ? '#16a34a' : 'var(--erp-warning)';
                        const statusLabel = st === 'Returned' ? 'Returned'
                            : st === 'Sold' ? `Sold${d.convertedSaleId ? ` (${d.convertedSaleId})` : ''}`
                            : d.bincardProcessed ? 'Processed' : 'Pending Bincard';

                        return (
                            <tr key={d.ID} style={{ cursor: 'pointer' }} onClick={() => onRowClick && onRowClick(d.ID)}>
                                <td><span className="erp-id-accent">{d.ID}</span></td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{isStandalone ? 'Standalone Consignment' : 'Sale-Linked'}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>
                                        {d.SalesId ? `Sale: ${d.SalesId}` : (d.convertedSaleId ? `Sold: ${d.convertedSaleId}` : 'Consignment Out')}
                                    </div>
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={d.Date ? new Date(d.Date).getTime() : 0}>{fmtDate(d.Date)}</td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{d.customerName || 'Walk-in'}</div>
                                    {d.customerPhone && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{d.customerPhone}</div>}
                                </td>
                                <td className="text-end" data-order={parseFloat(d.totalQty || 0)}>
                                    <strong>{parseFloat(d.totalQty || 0)}</strong>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{d.itemCount || 0} line(s)</div>
                                </td>
                                <td style={{ fontWeight: 700, color: d.bincardProcessed ? '#16a34a' : 'var(--erp-warning)' }}>
                                    {d.bincardProcessed ? 'Processed' : 'Pending'}
                                </td>
                                <td style={{ fontWeight: 700, color: statusColor }}>{statusLabel}</td>
                                <td>{d.userName || '—'}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </div>
    );
};

export default DeliveriesTab;
