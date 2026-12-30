import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { X, Plus, Trash2, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import API_URL from '../config';

const API_DELIVERIES = `${API_URL}/deliveries`;

const ProcessBincardModal = ({
    item: queueEntry, // { kind, direction, referenceId, batchId, party, date, lines }
    warehouses = [],
    warehouseStockRows = [],
    onClose,
    onSuccess,
    notify
}) => {
    const [processDate, setProcessDate] = useState(new Date().toISOString().split('T')[0]);
    const [allocsByItem, setAllocsByItem] = useState({});
    const [submitting, setSubmitting] = useState(false);

    const stockLookup = useMemo(() => {
        const m = new Map();
        for (const r of warehouseStockRows || []) {
            m.set(`${r.itemId}::${r.warehouseId}`, parseFloat(r.onHand || 0));
        }
        return m;
    }, [warehouseStockRows]);

    const getBinStock = (itemId, warehouseId) => stockLookup.get(`${itemId}::${warehouseId}`) || 0;

    useEffect(() => {
        if (!queueEntry) return;
        setProcessDate(new Date().toISOString().split('T')[0]);
        const defaultWh = warehouses?.[0]?.id ? String(warehouses[0].id) : '';
        const init = {};
        for (const ln of queueEntry.lines || []) {
            // For OUT movements, pick the warehouse with highest stock for this item if available
            let pickWh = defaultWh;
            if (queueEntry.direction === 'OUT' && warehouses.length > 0) {
                let bestWh = defaultWh;
                let bestStock = -1;
                for (const w of warehouses) {
                    const s = getBinStock(ln.itemId, w.id);
                    if (s > bestStock) {
                        bestStock = s;
                        bestWh = String(w.id);
                    }
                }
                pickWh = bestWh;
            }
            init[ln.itemId] = [{ warehouseId: pickWh, qty: String(ln.qty) }];
        }
        setAllocsByItem(init);
    }, [queueEntry, warehouses, stockLookup]);

    if (!queueEntry) return null;

    const isOut = queueEntry.direction === 'OUT';

    const updateAlloc = (itemId, idx, field, val) => {
        setAllocsByItem(prev => ({
            ...prev,
            [itemId]: (prev[itemId] || []).map((row, i) => i === idx ? { ...row, [field]: val } : row)
        }));
    };

    const addSplit = (itemId) => {
        const usedIds = new Set((allocsByItem[itemId] || []).map(a => String(a.warehouseId)));
        const nextWh = (warehouses || []).find(w => !usedIds.has(String(w.id))) || warehouses?.[0];
        setAllocsByItem(prev => ({
            ...prev,
            [itemId]: [...(prev[itemId] || []), { warehouseId: nextWh ? String(nextWh.id) : '', qty: '' }]
        }));
    };

    const removeSplit = (itemId, idx) => {
        setAllocsByItem(prev => ({
            ...prev,
            [itemId]: (prev[itemId] || []).filter((_, i) => i !== idx)
        }));
    };

    // Validation check across all items
    const validationErrors = [];
    for (const ln of queueEntry.lines || []) {
        const reqQty = parseFloat(ln.qty || 0);
        const rows = allocsByItem[ln.itemId] || [];
        const sum = rows.reduce((s, r) => s + (parseFloat(r.qty) || 0), 0);
        if (Math.abs(sum - reqQty) > 0.001) {
            validationErrors.push(`${ln.itemDescription}: allocated ${sum} ≠ required ${reqQty}`);
        }
        if (isOut) {
            for (const r of rows) {
                const q = parseFloat(r.qty) || 0;
                if (q <= 0) continue;
                const avail = getBinStock(ln.itemId, r.warehouseId);
                if (q > avail + 0.0001) {
                    const whName = (warehouses || []).find(w => String(w.id) === String(r.warehouseId))?.name || r.warehouseId;
                    validationErrors.push(`${ln.itemDescription} in ${whName}: requested ${q} > bin stock ${avail}`);
                }
            }
        }
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (validationErrors.length > 0) {
            notify && notify(validationErrors[0], 'error');
            return;
        }
        setSubmitting(true);
        try {
            const payloadAllocs = {};
            for (const ln of queueEntry.lines || []) {
                payloadAllocs[ln.itemId] = (allocsByItem[ln.itemId] || [])
                    .filter(r => parseFloat(r.qty || 0) > 0)
                    .map(r => ({ warehouseId: Number(r.warehouseId), qty: parseFloat(r.qty) }));
            }
            const res = await axios.post(`${API_DELIVERIES}/bincard/process`, {
                kind: queueEntry.kind,
                referenceId: queueEntry.referenceId,
                processDate,
                allocationsByItem: payloadAllocs
            });
            notify && notify(res.data?.message || 'Processed to Bincard', 'success');
            onSuccess && onSuccess();
            onClose();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to process Bincard', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const kindLabels = {
        Delivery: 'Sale / Consignment Delivery',
        RawMaterialOut: 'Raw Material for Production',
        FinishedGoodsIn: 'Finished Product from Production',
        Purchase: 'Purchase Receipt'
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1250 }}>
            <form
                onSubmit={handleSubmit}
                style={{
                    width: '96vw',
                    maxWidth: 880,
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
                            {isOut ? <ArrowUpRight size={18} color="#f87171" /> : <ArrowDownLeft size={18} color="#4ade80" />}
                            Process to Bincard · {queueEntry.referenceId}
                        </h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }}>
                            {kindLabels[queueEntry.kind] || queueEntry.kind} · {queueEntry.party}{queueEntry.batchId ? ` · Batch/Ref: ${queueEntry.batchId}` : ''}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={20} /></button>
                </div>

                {/* Direction Banner + Process Date */}
                <div style={{ padding: '10px 20px', background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: isOut ? 'var(--erp-danger)' : '#16a34a' }}>
                        {isOut ? 'STOCK OUT — Deducts physical stock from selected warehouse bin(s)' : 'STOCK IN — Adds physical stock into selected warehouse bin(s)'}
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <label style={{ fontSize: 11.5, fontWeight: 700 }}>Process Date</label>
                        <input type="date" className="erp-input" value={processDate} onChange={e => setProcessDate(e.target.value)} required />
                    </div>
                </div>

                {/* Body: Per-Item Multi-Warehouse Allocation & Splitting */}
                <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                    {(queueEntry.lines || []).map(ln => {
                        const rows = allocsByItem[ln.itemId] || [];
                        const reqQty = parseFloat(ln.qty || 0);
                        const sumAlloc = rows.reduce((s, r) => s + (parseFloat(r.qty) || 0), 0);
                        const exactMatch = Math.abs(sumAlloc - reqQty) <= 0.001;

                        return (
                            <div key={ln.itemId} className="erp-card" style={{ padding: 12, marginBottom: 12 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                                    <div>
                                        <span style={{ fontWeight: 700, fontSize: 13.5 }}>{ln.itemDescription}</span>
                                        <span style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginLeft: 8 }}>{ln.sku || ln.itemId}</span>
                                    </div>
                                    <div className="tabular-nums" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
                                        <span>Required: <strong>{reqQty}</strong></span>
                                        <span style={{ fontWeight: 700, color: exactMatch ? '#16a34a' : 'var(--erp-danger)' }}>
                                            Allocated: {sumAlloc}
                                        </span>
                                        {warehouses.length > 1 && (
                                            <button type="button" className="erp-btn" style={{ fontSize: 11, padding: '3px 8px' }} onClick={() => addSplit(ln.itemId)}>
                                                <Plus size={11} /> Split Warehouse
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gap: 6 }}>
                                    {rows.map((r, idx) => {
                                        const before = getBinStock(ln.itemId, r.warehouseId);
                                        const qtyNum = parseFloat(r.qty) || 0;
                                        const after = isOut ? before - qtyNum : before + qtyNum;
                                        const insufficient = isOut && qtyNum > before + 0.0001;

                                        return (
                                            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.5fr 120px 1.2fr auto', gap: 8, alignItems: 'center' }} className="tabular-nums">
                                                <select
                                                    className="erp-select"
                                                    value={r.warehouseId}
                                                    onChange={e => updateAlloc(ln.itemId, idx, 'warehouseId', e.target.value)}
                                                    required
                                                >
                                                    <option value="">Select warehouse...</option>
                                                    {(warehouses || []).map(w => (
                                                        <option key={w.id} value={w.id}>
                                                            {w.name} (On Hand: {getBinStock(ln.itemId, w.id)})
                                                        </option>
                                                    ))}
                                                </select>
                                                <input
                                                    type="number"
                                                    step="any"
                                                    min="0.01"
                                                    className="erp-input text-end"
                                                    style={{ borderColor: insufficient ? 'var(--erp-danger)' : undefined, fontWeight: 700 }}
                                                    value={r.qty}
                                                    onChange={e => updateAlloc(ln.itemId, idx, 'qty', e.target.value)}
                                                    placeholder="Qty"
                                                    required
                                                />
                                                <div style={{ fontSize: 11.5, color: insufficient ? 'var(--erp-danger)' : 'var(--erp-muted)', fontWeight: insufficient ? 700 : 500 }}>
                                                    Bin: {before} → <strong style={{ color: insufficient ? 'var(--erp-danger)' : (isOut ? 'var(--erp-warning)' : '#16a34a') }}>{after}</strong>
                                                    {insufficient && ' (Exceeds bin!)'}
                                                </div>
                                                <div>
                                                    {rows.length > 1 && (
                                                        <button type="button" className="erp-btn" style={{ padding: '4px 6px', color: 'var(--erp-danger)' }} onClick={() => removeSplit(ln.itemId, idx)}>
                                                            <Trash2 size={12} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}

                    {validationErrors.length > 0 && (
                        <div style={{ padding: '8px 12px', borderRadius: 6, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', fontSize: 12, color: 'var(--erp-danger)' }}>
                            {validationErrors[0]}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="erp-btn active" disabled={submitting || validationErrors.length > 0}>
                        {submitting ? 'Processing...' : `Confirm ${isOut ? 'Stock Out' : 'Stock In'} to Bincard`}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ProcessBincardModal;
