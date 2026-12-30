import React, { useState, useMemo, useRef } from 'react';
import { X, Printer, Lock, ExternalLink, RotateCcw, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import DataTableWrapper from '../../../components/DataTableWrapper';
import ZoomableItemImage from './ZoomableItemImage';
import { printElement } from '../../../utils/printUtils';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MOVEMENT_TYPES = [
    'All',
    'Delivery Out',
    'Raw Material Out',
    'Production Finished In',
    'Purchase In',
    'Return In',
    'Opening Balance',
    'Adjustment In',
    'Adjustment Out',
    'Transfer In',
    'Transfer Out'
];

const BincardHistoryTab = ({
    history = [],
    warehouses = [],
    onOpenDelivery,
    calendarMode = 'GC'
}) => {
    const [typeFilter, setTypeFilter] = useState('All');
    const [whFilter, setWhFilter] = useState('');
    const [dateRange, setDateRange] = useState({ from: '', to: '' });
    const [selectedEntry, setSelectedEntry] = useState(null);
    const slipPrintRef = useRef(null);

    const filtered = useMemo(() => {
        return (history || []).filter(r => {
            if (typeFilter !== 'All' && r.movementType !== typeFilter) return false;
            if (whFilter && String(r.warehouseId || '') !== String(whFilter)) return false;
            const dStr = r.date ? new Date(r.date).toISOString().slice(0, 10) : '';
            if (dateRange.from && dStr && dStr < dateRange.from) return false;
            if (dateRange.to && dStr && dStr > dateRange.to) return false;
            return true;
        });
    }, [history, typeFilter, whFilter, dateRange]);

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    // Sibling lines for the selected Bincard History Detail Overlay (same referenceId & movementType)
    const siblingLines = useMemo(() => {
        if (!selectedEntry) return [];
        return (history || []).filter(r =>
            String(r.referenceId || '') === String(selectedEntry.referenceId || '') &&
            r.movementType === selectedEntry.movementType
        );
    }, [history, selectedEntry]);

    const siblingTotals = useMemo(() => {
        return siblingLines.reduce((acc, r) => {
            const absQty = Math.abs(parseFloat(r.signedQty || 0));
            acc.units += absQty;
            acc.cost += absQty * parseFloat(r.unitCost || 0);
            return acc;
        }, { units: 0, cost: 0 });
    }, [siblingLines]);

    return (
        <div>
            {/* Filter Bar */}
            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <select className="erp-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
                    {MOVEMENT_TYPES.map(mt => <option key={mt} value={mt}>{mt === 'All' ? 'All Movement Types' : mt}</option>)}
                </select>

                <select className="erp-select" value={whFilter} onChange={e => setWhFilter(e.target.value)}>
                    <option value="">All Warehouses</option>
                    {(warehouses || []).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>From</span>
                    <input type="date" className="erp-input" value={dateRange.from} onChange={e => setDateRange(p => ({ ...p, from: e.target.value }))} />
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>To</span>
                    <input type="date" className="erp-input" value={dateRange.to} onChange={e => setDateRange(p => ({ ...p, to: e.target.value }))} />
                </div>

                {(typeFilter !== 'All' || whFilter || dateRange.from || dateRange.to) && (
                    <button type="button" className="erp-btn" onClick={() => { setTypeFilter('All'); setWhFilter(''); setDateRange({ from: '', to: '' }); }}>
                        <RotateCcw size={13} /> Reset
                    </button>
                )}
            </div>

            {/* DataTable — No Actions Column; Every Row Clickable to Open Bincard History Detail Overlay */}
            <DataTableWrapper
                id="del-bincard-history-dt"
                dataKey={`bc-hist-${typeFilter}-${whFilter}-${dateRange.from}-${dateRange.to}-${filtered.length}`}
                pageLength={15}
                order={[[0, 'desc']]}
                exportTitle="Bincard_Movement_History"
            >
                <thead>
                    <tr>
                        <th>Date · Entry #</th>
                        <th>Reference · Batch</th>
                        <th>Movement Type</th>
                        <th>Item · SKU</th>
                        <th>Warehouse</th>
                        <th className="text-end">Qty Moved</th>
                        <th className="text-end">Live Bin Bal</th>
                        <th>Recorded By</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(r => {
                        const isIn = r.direction === 'IN';
                        return (
                            <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedEntry(r)}>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={r.date ? (new Date(r.date).getTime() + Number(r.id || 0)) : Number(r.id || 0)}>
                                    <div>{fmtDate(r.date)}</div>
                                    <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>BIN-{r.id}</div>
                                </td>
                                <td>
                                    <div className="erp-id-accent">{r.referenceId || '—'}</div>
                                    {(r.batchId || r.linkedSalesId) && (
                                        <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>{r.batchId || r.linkedSalesId}</div>
                                    )}
                                </td>
                                <td>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, color: isIn ? '#16a34a' : 'var(--erp-danger)' }}>
                                        {isIn ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                                        {r.movementType}
                                    </span>
                                </td>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <ZoomableItemImage src={r.itemImage} alt={r.itemDesc} caption={r.itemDesc} size={30} radius={5} />
                                        <div>
                                            <div style={{ fontWeight: 600 }}>{r.itemDesc || r.itemId}</div>
                                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>{r.sku || r.itemId}</div>
                                        </div>
                                    </div>
                                </td>
                                <td>{r.warehouseName || '—'}</td>
                                <td className="text-end" data-order={r.signedQty} style={{ fontWeight: 800, color: isIn ? '#16a34a' : 'var(--erp-danger)' }}>
                                    {isIn ? `+${Math.abs(r.signedQty)}` : `-${Math.abs(r.signedQty)}`}
                                </td>
                                <td className="text-end" data-order={r.liveBinBalance}>{r.liveBinBalance}</td>
                                <td>{r.userName || '—'}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>

            {/* BINCARDS HISTORY DETAIL OVERLAY (No outside-click close) */}
            {selectedEntry && (
                <div className="modal-overlay" style={{ zIndex: 1230 }}>
                    <div
                        style={{
                            width: '95vw',
                            maxWidth: 820,
                            maxHeight: '92vh',
                            background: 'var(--erp-card)',
                            color: 'var(--erp-text)',
                            border: '1px solid var(--erp-border)',
                            borderRadius: 10,
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                        }}
                    >
                        {/* Header */}
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                                    {selectedEntry.direction === 'IN' ? <ArrowDownLeft size={17} color="#4ade80" /> : <ArrowUpRight size={17} color="#f87171" />}
                                    {selectedEntry.movementType} ({selectedEntry.direction === 'IN' ? 'STOCK IN' : 'STOCK OUT'}) · {selectedEntry.referenceId}
                                </h3>
                                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }}>
                                    Entry BIN-{selectedEntry.id} · {fmtDate(selectedEntry.date)} · Recorded by {selectedEntry.userName || 'System'}
                                    {selectedEntry.batchId ? ` · Batch: ${selectedEntry.batchId}` : ''}
                                </div>
                            </div>
                            <button type="button" onClick={() => setSelectedEntry(null)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={20} /></button>
                        </div>

                        {/* Printable Body */}
                        <div ref={slipPrintRef} style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                            {/* Warehouse & Live Balance + Item Spotlight */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', gap: 12, marginBottom: 16 }} className="tabular-nums">
                                <div className="erp-card" style={{ padding: 12 }}>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', fontWeight: 700, marginBottom: 4 }}>Warehouse &amp; Live Balance</div>
                                    <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>{selectedEntry.warehouseName || '—'}</div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '3px 0' }}>
                                        <span style={{ color: 'var(--erp-muted)' }}>Live Bin Balance:</span>
                                        <strong style={{ color: 'var(--erp-accent-dk)' }}>{selectedEntry.liveBinBalance}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '3px 0' }}>
                                        <span style={{ color: 'var(--erp-muted)' }}>Total Company Stock:</span>
                                        <strong>{selectedEntry.totalCompanyStock}</strong>
                                    </div>
                                </div>

                                <div className="erp-card" style={{ padding: 12, display: 'flex', gap: 12, alignItems: 'center' }}>
                                    <ZoomableItemImage src={selectedEntry.itemImage} alt={selectedEntry.itemDesc} caption={selectedEntry.itemDesc} size={64} radius={8} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: 700, fontSize: 14 }}>{selectedEntry.itemDesc || selectedEntry.itemId}</div>
                                        <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 6 }}>{selectedEntry.sku || selectedEntry.itemId}</div>
                                        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
                                            <span>Qty: <strong style={{ color: selectedEntry.direction === 'IN' ? '#16a34a' : 'var(--erp-danger)' }}>{selectedEntry.direction === 'IN' ? `+${Math.abs(selectedEntry.signedQty)}` : `-${Math.abs(selectedEntry.signedQty)}`}</strong></span>
                                            <span>Unit Cost: <strong>ETB {fmtETB(selectedEntry.unitCost)}</strong></span>
                                            <span>Value: <strong>ETB {fmtETB(Math.abs(selectedEntry.signedQty) * selectedEntry.unitCost)}</strong></span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* All Bincard Lines for Same Reference ID & Movement Type */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>
                                        All Bincard Lines for {selectedEntry.referenceId} ({selectedEntry.movementType})
                                    </h4>
                                    <span className="tabular-nums" style={{ fontSize: 12, color: 'var(--erp-muted)' }}>
                                        Total: <strong style={{ color: 'var(--erp-text)' }}>{siblingTotals.units} units</strong> · <strong style={{ color: 'var(--erp-text)' }}>ETB {fmtETB(siblingTotals.cost)}</strong>
                                    </span>
                                </div>
                                <div style={{ border: '1px solid var(--erp-border)', borderRadius: 6, overflow: 'hidden' }}>
                                    <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                        <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                                            <tr>
                                                <th style={{ padding: '7px 10px' }}>Entry #</th>
                                                <th style={{ padding: '7px 10px' }}>Item</th>
                                                <th style={{ padding: '7px 10px' }}>Warehouse</th>
                                                <th style={{ padding: '7px 10px' }} className="text-end">Qty</th>
                                                <th style={{ padding: '7px 10px' }} className="text-end">Line Cost</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {siblingLines.map(sl => {
                                                const isCurrent = sl.id === selectedEntry.id;
                                                return (
                                                    <tr key={sl.id} style={{ background: isCurrent ? 'var(--erp-accent-tint)' : 'transparent', fontWeight: isCurrent ? 700 : 400 }}>
                                                        <td style={{ padding: '7px 10px' }}>BIN-{sl.id}</td>
                                                        <td style={{ padding: '7px 10px' }}>{sl.itemDesc || sl.itemId}</td>
                                                        <td style={{ padding: '7px 10px' }}>{sl.warehouseName || '—'}</td>
                                                        <td style={{ padding: '7px 10px', color: sl.direction === 'IN' ? '#16a34a' : 'var(--erp-danger)', fontWeight: 700 }} className="text-end">
                                                            {sl.direction === 'IN' ? `+${Math.abs(sl.signedQty)}` : `-${Math.abs(sl.signedQty)}`}
                                                        </td>
                                                        <td style={{ padding: '7px 10px' }} className="text-end">
                                                            ETB {fmtETB(Math.abs(sl.signedQty) * parseFloat(sl.unitCost || 0))}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                <Lock size={13} /> Immutable Bincard audit record
                            </span>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                                {String(selectedEntry.referenceId || '').toUpperCase().startsWith('DEL-') && onOpenDelivery && (
                                    <button
                                        type="button"
                                        className="erp-btn"
                                        onClick={() => {
                                            const delId = selectedEntry.referenceId;
                                            setSelectedEntry(null);
                                            onOpenDelivery(delId);
                                        }}
                                    >
                                        <ExternalLink size={13} /> Open Delivery {selectedEntry.referenceId}
                                    </button>
                                )}
                                <button type="button" className="erp-btn active" onClick={() => slipPrintRef.current && printElement(slipPrintRef.current, `Bincard_BIN-${selectedEntry.id}`)}>
                                    <Printer size={13} /> Print Slip
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BincardHistoryTab;
