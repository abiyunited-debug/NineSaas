import React, { useState, useMemo } from 'react';
import { SlidersHorizontal, ArrowLeftRight } from 'lucide-react';
import DataTableWrapper from '../../../components/DataTableWrapper';

const StockMatrixTab = ({
    quantities = [],
    warehouses = [],
    items = [],
    onRowClick,
    onOpenAdjust,
    onOpenTransfer,
    canAdd = false
}) => {
    const [filter, setFilter] = useState('all'); // all | out | low | committed

    const itemById = useMemo(() => {
        const m = new Map();
        for (const it of items || []) m.set(String(it.id), it);
        return m;
    }, [items]);

    const filtered = useMemo(() => {
        return (quantities || []).filter(q => {
            const onHand = parseFloat(q.onHand || 0);
            const comm = parseFloat(q.committed || 0);
            const alertQty = parseFloat(q.lowStockAlertQuantity || 0);
            if (filter === 'out' && onHand > 0) return false;
            if (filter === 'low' && !(onHand > 0 && alertQty > 0 && onHand <= alertQty)) return false;
            if (filter === 'committed' && comm <= 0) return false;
            return true;
        });
    }, [quantities, filter]);

    return (
        <div>
            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {[
                        { id: 'all', label: 'All Stock' },
                        { id: 'out', label: 'Out of Stock' },
                        { id: 'low', label: 'Low Stock' },
                        { id: 'committed', label: 'Has Committed' }
                    ].map(f => (
                        <button key={f.id} type="button" className={`erp-preset-btn ${filter === f.id ? 'active' : ''}`} onClick={() => setFilter(f.id)}>
                            {f.label}
                        </button>
                    ))}
                </div>

                <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>
                    Read-only multi-warehouse ledger truth — use Adjustments or Transfers to move stock.
                </span>

                {canAdd && (
                    <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="erp-btn" onClick={() => onOpenTransfer && onOpenTransfer(null)}>
                            <ArrowLeftRight size={13} /> Transfer Stock
                        </button>
                        <button type="button" className="erp-btn active" onClick={() => onOpenAdjust && onOpenAdjust(null)}>
                            <SlidersHorizontal size={13} /> Adjust Stock
                        </button>
                    </div>
                )}
            </div>

            <DataTableWrapper
                id="inv-stock-matrix-dt"
                dataKey={`inv-matrix-${filter}-${filtered.length}-${(warehouses || []).length}`}
                pageLength={15}
                order={[[(warehouses || []).length + 1, 'asc']]}
                exportTitle="Inventory_Multi_Warehouse_Stock"
            >
                <thead>
                    <tr>
                        <th>Item · SKU</th>
                        {(warehouses || []).map(w => (
                            <th key={w.id} className="text-end">{w.name}</th>
                        ))}
                        <th className="text-end">Total On Hand</th>
                        <th className="text-end">Committed</th>
                        <th className="text-end">Available</th>
                        <th className="text-end">Alert Qty</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(q => {
                        const onHand = parseFloat(q.onHand || 0);
                        const comm = parseFloat(q.committed || 0);
                        const avail = parseFloat(q.available || 0);
                        const alertQty = parseFloat(q.lowStockAlertQuantity || 0);
                        const status = onHand <= 0 ? 'Out of Stock' : (alertQty > 0 && onHand <= alertQty ? 'Low Stock' : 'Healthy');
                        const statusColor = status === 'Out of Stock' ? 'var(--erp-danger)' : status === 'Low Stock' ? 'var(--erp-warning)' : '#16a34a';
                        const whMap = q.warehouseStock || {};
                        const fullItem = itemById.get(String(q.itemsId));

                        return (
                            <tr key={q.id || q.itemsId} style={{ cursor: 'pointer' }} onClick={() => fullItem && onRowClick && onRowClick(fullItem)}>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{q.itemDesc || fullItem?.description || q.itemsId}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{q.codeName || q.itemsId} · {q.categoryName || '—'}</div>
                                </td>
                                {(warehouses || []).map(w => {
                                    const wQty = parseFloat(whMap[w.id] || 0);
                                    return (
                                        <td key={w.id} className="text-end" data-order={wQty} style={{ color: wQty > 0 ? 'var(--erp-text)' : 'var(--erp-muted)' }}>
                                            {wQty}
                                        </td>
                                    );
                                })}
                                <td className="text-end" data-order={onHand} style={{ fontWeight: 700 }}>{onHand}</td>
                                <td className="text-end" data-order={comm} style={{ color: comm > 0 ? 'var(--erp-warning)' : 'var(--erp-muted)', fontWeight: comm > 0 ? 700 : 400 }}>{comm}</td>
                                <td className="text-end" data-order={avail} style={{ fontWeight: 700, color: avail <= 0 ? 'var(--erp-danger)' : '#16a34a' }}>{avail}</td>
                                <td className="text-end" data-order={alertQty}>{alertQty}</td>
                                <td style={{ fontWeight: 700, color: statusColor }}>{status}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </div>
    );
};

export default StockMatrixTab;
