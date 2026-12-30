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

const ProformasListTable = ({
    proformas = [],
    dateRange,
    setDateRange,
    onRowClick,
    onNewProforma,
    canAdd = true,
    calendarMode = 'GC'
}) => {
    const [typeFilter, setTypeFilter] = useState('All'); // All | Proforma | Reservation
    const [statusFilter, setStatusFilter] = useState('All');

    const filtered = useMemo(() => {
        return (proformas || []).filter(p => {
            const tp = p.Type || 'Proforma';
            const st = p.Status || 'Pending';
            if (typeFilter !== 'All' && tp !== typeFilter) return false;
            if (statusFilter !== 'All' && st !== statusFilter) return false;
            const dStr = p.Date ? new Date(p.Date).toISOString().slice(0, 10) : '';
            if (dateRange?.from && dStr && dStr < dateRange.from) return false;
            if (dateRange?.to && dStr && dStr > dateRange.to) return false;
            return true;
        });
    }, [proformas, typeFilter, statusFilter, dateRange]);

    const summary = useMemo(() => {
        return filtered.reduce((acc, p) => {
            acc.count += 1;
            acc.total += parseFloat(p.TotalPrice) || 0;
            if ((p.Type || 'Proforma') === 'Reservation') acc.reservations += 1;
            else acc.quotes += 1;
            return acc;
        }, { count: 0, total: 0, quotes: 0, reservations: 0 });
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
        setTypeFilter('All');
        setStatusFilter('All');
        if (setDateRange) setDateRange({ from: '', to: '' });
    };

    return (
        <div className="erp-sales-list">
            <div className="erp-card tabular-nums" style={{ padding: '9px 14px', marginBottom: 10, display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', fontSize: 12.5 }}>
                <span><strong>{summary.count}</strong> <span style={{ color: 'var(--erp-muted)' }}>Documents</span></span>
                <span><span style={{ color: 'var(--erp-muted)' }}>Quoted Value:</span> <strong>ETB {fmtETB(summary.total)}</strong></span>
                <span><span style={{ color: 'var(--erp-muted)' }}>Proformas:</span> <strong>{summary.quotes}</strong></span>
                <span><span style={{ color: 'var(--erp-muted)' }}>Reservations:</span> <strong style={{ color: '#7c3aed' }}>{summary.reservations}</strong></span>
            </div>

            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {['All', 'Proforma', 'Reservation'].map(tp => (
                        <button key={tp} type="button" className={`erp-preset-btn ${typeFilter === tp ? 'active' : ''}`} onClick={() => setTypeFilter(tp)}>
                            {tp}
                        </button>
                    ))}
                </div>

                <select className="erp-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                    {['All', 'Pending', 'Confirmed', 'Completed', 'Cancelled'].map(st => <option key={st} value={st}>{st === 'All' ? 'All Statuses' : st}</option>)}
                </select>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>From</span>
                    <input type="date" className="erp-input" value={dateRange?.from || ''} onChange={e => setDateRange(p => ({ ...p, from: e.target.value }))} />
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>To</span>
                    <input type="date" className="erp-input" value={dateRange?.to || ''} onChange={e => setDateRange(p => ({ ...p, to: e.target.value }))} />
                </div>

                {(typeFilter !== 'All' || statusFilter !== 'All' || dateRange?.from || dateRange?.to) && (
                    <button type="button" className="erp-btn" onClick={resetFilters}><RotateCcw size={13} /> Reset</button>
                )}

                {canAdd && onNewProforma && (
                    <button type="button" className="erp-btn active" style={{ marginLeft: 'auto' }} onClick={onNewProforma}>
                        <Plus size={13} /> New Proforma
                    </button>
                )}
            </div>

            <DataTableWrapper
                id="proformas-list-dt"
                dataKey={`prf-${typeFilter}-${statusFilter}-${dateRange?.from || ''}-${dateRange?.to || ''}-${filtered.length}`}
                pageLength={15}
                order={[[1, 'desc'], [0, 'desc']]}
                exportTitle="Proformas_Reservations"
            >
                <thead>
                    <tr>
                        <th>ID · Type</th>
                        <th>Date</th>
                        <th>Expires</th>
                        <th>Customer</th>
                        <th>Staff</th>
                        <th>Status</th>
                        <th className="text-end">Subtotal</th>
                        <th className="text-end">VAT</th>
                        <th className="text-end">Total (ETB)</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(p => {
                        const tp = p.Type || 'Proforma';
                        const st = p.Status || 'Pending';
                        const isExpired = p.ExpirationDate && new Date(p.ExpirationDate) < new Date() && st === 'Pending';
                        return (
                            <tr key={p.ID} style={{ cursor: 'pointer' }} onClick={() => onRowClick && onRowClick(p.ID)}>
                                <td>
                                    <div className="erp-id-accent">{p.ID}</div>
                                    <span style={{ fontSize: 11, fontWeight: 600, color: tp === 'Reservation' ? '#7c3aed' : 'var(--erp-muted)' }}>{tp}</span>
                                </td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={p.Date ? new Date(p.Date).getTime() : 0}>{fmtDate(p.Date)}</td>
                                <td style={{ whiteSpace: 'nowrap', color: isExpired ? 'var(--erp-danger)' : 'inherit' }} data-order={p.ExpirationDate ? new Date(p.ExpirationDate).getTime() : 0}>{fmtDate(p.ExpirationDate)}</td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{p.customerName || 'Walk-in'}</div>
                                    {p.customerTin && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>TIN: {p.customerTin}</div>}
                                </td>
                                <td>{p.userName || '—'}</td>
                                <td style={{ fontWeight: 700, color: STATUS_STYLE[st] || 'var(--erp-muted)' }}>{st}</td>
                                <td className="text-end">{fmtETB(p.SubPric)}</td>
                                <td className="text-end">{fmtETB(p.VAT)}</td>
                                <td className="text-end"><strong>{fmtETB(p.TotalPrice)}</strong></td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </div>
    );
};

export default ProformasListTable;
