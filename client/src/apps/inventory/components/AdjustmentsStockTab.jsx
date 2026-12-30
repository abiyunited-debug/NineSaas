import React, { useState, useMemo, useRef, useEffect } from 'react';
import axios from 'axios';
import { Plus, Printer, Edit2, Trash2, X, RefreshCw } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import SearchableSelect from '../../../components/SearchableSelect';
import { printElement } from '../../../utils/printUtils';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const API_INVENTORY = `${API_URL}/inventory`;

const AdjustmentsStockTab = ({
    adjustments = [],
    beginBalances = [],
    transfers = [],
    items = [],
    quantities = [],
    warehouses = [],
    user,
    canAdd = false,
    canEdit = false,
    canDelete = false,
    onRefreshAll,
    notify,
    calendarMode = 'GC',
    externalModalTrigger = null, // { type: 'adjust' | 'transfer', itemId }
    onClearExternalTrigger
}) => {
    const [subTab, setSubTab] = useState('adjustments'); // adjustments | begin | transfers

    // Modals
    const [showAdjModal, setShowAdjModal] = useState(false);
    const [adjForm, setAdjForm] = useState({ itemId: '', warehouseId: '', adjustmentType: 'Increase', quantity: '', reason: '', date: new Date().toISOString().split('T')[0] });

    const [showTransModal, setShowTransModal] = useState(false);
    const [transForm, setTransForm] = useState({ itemId: '', fromId: '', toId: '', quantity: '', date: new Date().toISOString().split('T')[0] });

    const [showBegModal, setShowBegModal] = useState(false);
    const [begEditId, setBegEditId] = useState(null);
    const [begForm, setBegForm] = useState({ itemId: '', warehouseId: '', quantity: '' });

    const [voucher, setVoucher] = useState(null); // { kind: 'adj' | 'transfer' | 'beg', row }
    const [confirmDeleteBeg, setConfirmDeleteBeg] = useState(false);
    const [saving, setSaving] = useState(false);
    const [syncingBeg, setSyncingBeg] = useState(false);

    const voucherPrintRef = useRef(null);

    // Handle external Adjust / Transfer trigger from ItemDetailModal or StockMatrixTab
    useEffect(() => {
        if (!externalModalTrigger) return;
        const defaultWh = warehouses?.[0]?.id ? String(warehouses[0].id) : '';
        if (externalModalTrigger.type === 'adjust') {
            setAdjForm({
                itemId: externalModalTrigger.itemId ? String(externalModalTrigger.itemId) : '',
                warehouseId: defaultWh,
                adjustmentType: 'Increase',
                quantity: '',
                reason: '',
                date: new Date().toISOString().split('T')[0]
            });
            setShowAdjModal(true);
        } else if (externalModalTrigger.type === 'transfer') {
            setTransForm({
                itemId: externalModalTrigger.itemId ? String(externalModalTrigger.itemId) : '',
                fromId: defaultWh,
                toId: warehouses?.[1]?.id ? String(warehouses[1].id) : '',
                quantity: '',
                date: new Date().toISOString().split('T')[0]
            });
            setShowTransModal(true);
        }
        onClearExternalTrigger && onClearExternalTrigger();
    }, [externalModalTrigger, warehouses, onClearExternalTrigger]);

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const stockableItems = useMemo(() => (items || []).filter(i => !i.isService), [items]);
    const itemOptions = useMemo(() => stockableItems.map(i => ({
        value: i.id,
        label: `${i.description}${i.codeName ? ` (${i.codeName})` : ''}`,
        searchText: `${i.description || ''} ${i.codeName || ''} ${i.id || ''}`
    })), [stockableItems]);

    const qtyByItemId = useMemo(() => {
        const m = new Map();
        for (const q of quantities || []) m.set(String(q.itemsId), q);
        return m;
    }, [quantities]);

    // Live stock helpers for Adjustment & Transfer modals
    const adjStockInfo = useMemo(() => {
        const q = qtyByItemId.get(String(adjForm.itemId));
        const whOnHand = q?.warehouseStock?.[adjForm.warehouseId] ?? 0;
        const globalAvail = parseFloat(q?.available || 0);
        return { whOnHand: parseFloat(whOnHand || 0), globalAvail };
    }, [qtyByItemId, adjForm.itemId, adjForm.warehouseId]);

    const transSourceStock = useMemo(() => {
        const q = qtyByItemId.get(String(transForm.itemId));
        return parseFloat(q?.warehouseStock?.[transForm.fromId] ?? 0);
    }, [qtyByItemId, transForm.itemId, transForm.fromId]);

    const handleSaveAdjustment = async (e) => {
        e.preventDefault();
        const qty = parseFloat(adjForm.quantity);
        if (!adjForm.itemId || !adjForm.warehouseId || !(qty > 0)) {
            notify && notify('Select item, warehouse, and a quantity > 0', 'error');
            return;
        }
        if (adjForm.adjustmentType === 'Decrease') {
            if (qty > adjStockInfo.whOnHand) {
                notify && notify(`Cannot decrease by ${qty}: warehouse on-hand is ${adjStockInfo.whOnHand}`, 'error');
                return;
            }
            if (qty > adjStockInfo.globalAvail) {
                notify && notify(`Cannot decrease by ${qty}: uncommitted available stock is ${adjStockInfo.globalAvail}`, 'error');
                return;
            }
        }
        setSaving(true);
        try {
            await axios.post(`${API_INVENTORY}/adjustments`, { ...adjForm, quantity: qty, userId: user?.id || null });
            notify && notify('Stock adjustment recorded', 'success');
            setShowAdjModal(false);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to save adjustment', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSaveTransfer = async (e) => {
        e.preventDefault();
        const qty = parseFloat(transForm.quantity);
        if (!transForm.itemId || !transForm.fromId || !transForm.toId) {
            notify && notify('Select item, source, and destination warehouses', 'error');
            return;
        }
        if (String(transForm.fromId) === String(transForm.toId)) {
            notify && notify('Source and destination warehouses cannot be the same', 'error');
            return;
        }
        if (!(qty > 0)) {
            notify && notify('Quantity must be greater than zero', 'error');
            return;
        }
        if (qty > transSourceStock) {
            notify && notify(`Insufficient stock in source warehouse (available: ${transSourceStock})`, 'error');
            return;
        }
        setSaving(true);
        try {
            await axios.post(`${API_INVENTORY}/transfers`, { ...transForm, quantity: qty, userId: user?.id || null });
            notify && notify('Warehouse transfer recorded', 'success');
            setShowTransModal(false);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to save transfer', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSaveBeginBalance = async (e) => {
        e.preventDefault();
        const qty = parseFloat(begForm.quantity);
        if (!begForm.itemId || !(qty > 0)) {
            notify && notify('Select an item and a quantity > 0', 'error');
            return;
        }
        setSaving(true);
        try {
            const payload = { ...begForm, quantity: qty, userId: user?.id || null };
            if (begEditId) {
                await axios.put(`${API_INVENTORY}/beginbalances/${begEditId}`, payload);
                notify && notify('Beginning balance updated', 'success');
            } else {
                await axios.post(`${API_INVENTORY}/beginbalances`, payload);
                notify && notify('Beginning balance recorded', 'success');
            }
            setShowBegModal(false);
            setBegEditId(null);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to save beginning balance', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteBeginBalance = async (id) => {
        try {
            await axios.delete(`${API_INVENTORY}/beginbalances/${id}`);
            notify && notify('Beginning balance deleted and stock reversed', 'success');
            setVoucher(null);
            setConfirmDeleteBeg(false);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to delete beginning balance', 'error');
        }
    };

    const handleSyncBeg = async () => {
        setSyncingBeg(true);
        try {
            const res = await axios.post(`${API_INVENTORY}/beginbalances/sync`);
            notify && notify(res.data?.message || 'Synced beginning balances', 'success');
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Sync failed', 'error');
        } finally {
            setSyncingBeg(false);
        }
    };

    const openContextNew = () => {
        const defaultWh = warehouses?.[0]?.id ? String(warehouses[0].id) : '';
        if (subTab === 'adjustments') {
            setAdjForm({ itemId: '', warehouseId: defaultWh, adjustmentType: 'Increase', quantity: '', reason: '', date: new Date().toISOString().split('T')[0] });
            setShowAdjModal(true);
        } else if (subTab === 'begin') {
            setBegEditId(null);
            setBegForm({ itemId: '', warehouseId: defaultWh, quantity: '' });
            setShowBegModal(true);
        } else {
            setTransForm({ itemId: '', fromId: defaultWh, toId: warehouses?.[1]?.id ? String(warehouses[1].id) : '', quantity: '', date: new Date().toISOString().split('T')[0] });
            setShowTransModal(true);
        }
    };

    return (
        <div>
            {/* Sub-Switcher + Context-Aware + New Button */}
            <div className="erp-filter-bar" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {[
                        { id: 'adjustments', label: `Stock Adjustments (${(adjustments || []).length})` },
                        { id: 'begin', label: `Beginning Balances (${(beginBalances || []).length})` },
                        { id: 'transfers', label: `Warehouse Transfers (${(transfers || []).length})` }
                    ].map(t => (
                        <button key={t.id} type="button" className={`erp-preset-btn ${subTab === t.id ? 'active' : ''}`} onClick={() => setSubTab(t.id)}>
                            {t.label}
                        </button>
                    ))}
                </div>

                <div style={{ display: 'inline-flex', gap: 6 }}>
                    {subTab === 'begin' && canAdd && (
                        <button type="button" className="erp-btn" disabled={syncingBeg} onClick={handleSyncBeg}>
                            <RefreshCw size={13} className={syncingBeg ? 'spin' : ''} /> Sync Unposted
                        </button>
                    )}
                    {canAdd && (
                        <button type="button" className="erp-btn active" onClick={openContextNew}>
                            <Plus size={13} /> {subTab === 'adjustments' ? 'New Adjustment' : subTab === 'begin' ? 'New Opening Stock' : 'New Transfer'}
                        </button>
                    )}
                </div>
            </div>

            {/* SUB-TAB 1: STOCK ADJUSTMENTS */}
            {subTab === 'adjustments' && (
                <DataTableWrapper
                    id="inv-adjustments-dt"
                    dataKey={`inv-adj-${(adjustments || []).length}`}
                    pageLength={15}
                    order={[[1, 'desc'], [0, 'desc']]}
                    exportTitle="Stock_Adjustments"
                >
                    <thead>
                        <tr>
                            <th>Adjustment ID</th>
                            <th>Date</th>
                            <th>Item</th>
                            <th>Warehouse</th>
                            <th>Type</th>
                            <th className="text-end">Quantity</th>
                            <th>Reason</th>
                            <th>Staff</th>
                        </tr>
                    </thead>
                    <tbody className="tabular-nums">
                        {(adjustments || []).map(a => (
                            <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => { setConfirmDeleteBeg(false); setVoucher({ kind: 'adj', row: a }); }}>
                                <td><span className="erp-id-accent">{a.id}</span></td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={a.date ? new Date(a.date).getTime() : 0}>{fmtDate(a.date)}</td>
                                <td style={{ fontWeight: 600 }}>{a.itemDesc || a.itemId}</td>
                                <td>{a.warehouseName || '—'}</td>
                                <td style={{ fontWeight: 700, color: a.adjustmentType === 'Increase' ? '#16a34a' : 'var(--erp-danger)' }}>{a.adjustmentType}</td>
                                <td className="text-end" data-order={parseFloat(a.quantity || 0)} style={{ fontWeight: 700 }}>{a.adjustmentType === 'Increase' ? `+${a.quantity}` : `-${a.quantity}`}</td>
                                <td style={{ fontSize: 12, color: 'var(--erp-muted)' }}>{a.reason || '—'}</td>
                                <td>{a.userName || '—'}</td>
                            </tr>
                        ))}
                    </tbody>
                </DataTableWrapper>
            )}

            {/* SUB-TAB 2: BEGINNING BALANCES */}
            {subTab === 'begin' && (
                <DataTableWrapper
                    id="inv-begin-dt"
                    dataKey={`inv-beg-${(beginBalances || []).length}`}
                    pageLength={15}
                    order={[]}
                    exportTitle="Beginning_Balances"
                >
                    <thead>
                        <tr>
                            <th>Reference ID</th>
                            <th>Date</th>
                            <th>Item</th>
                            <th>Warehouse</th>
                            <th className="text-end">Opening Qty</th>
                        </tr>
                    </thead>
                    <tbody className="tabular-nums">
                        {(beginBalances || []).map(b => (
                            <tr key={b.id} style={{ cursor: 'pointer' }} onClick={() => { setConfirmDeleteBeg(false); setVoucher({ kind: 'beg', row: b }); }}>
                                <td><span className="erp-id-accent">{b.id}</span></td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={b.date ? new Date(b.date).getTime() : 0}>{fmtDate(b.date)}</td>
                                <td style={{ fontWeight: 600 }}>{b.itemDesc || b.itemId}</td>
                                <td>{b.warehouseName || 'Default'}</td>
                                <td className="text-end" data-order={parseFloat(b.quantity || 0)} style={{ fontWeight: 700, color: '#16a34a' }}>+{b.quantity}</td>
                            </tr>
                        ))}
                    </tbody>
                </DataTableWrapper>
            )}

            {/* SUB-TAB 3: WAREHOUSE TRANSFERS */}
            {subTab === 'transfers' && (
                <DataTableWrapper
                    id="inv-transfers-dt"
                    dataKey={`inv-tr-${(transfers || []).length}`}
                    pageLength={15}
                    order={[[1, 'desc'], [0, 'desc']]}
                    exportTitle="Warehouse_Transfers"
                >
                    <thead>
                        <tr>
                            <th>Transfer ID</th>
                            <th>Date</th>
                            <th>Item</th>
                            <th>From Warehouse</th>
                            <th>To Warehouse</th>
                            <th className="text-end">Quantity</th>
                            <th>Staff</th>
                        </tr>
                    </thead>
                    <tbody className="tabular-nums">
                        {(transfers || []).map(tr => (
                            <tr key={tr.id} style={{ cursor: 'pointer' }} onClick={() => { setConfirmDeleteBeg(false); setVoucher({ kind: 'transfer', row: tr }); }}>
                                <td><span className="erp-id-accent">{tr.id}</span></td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={tr.date ? new Date(tr.date).getTime() : 0}>{fmtDate(tr.date)}</td>
                                <td style={{ fontWeight: 600 }}>{tr.itemDesc || tr.itemId}</td>
                                <td>{tr.fromWarehouseName || tr.fromId}</td>
                                <td>{tr.toWarehouseName || tr.toId}</td>
                                <td className="text-end" data-order={parseFloat(tr.quantity || 0)} style={{ fontWeight: 700 }}>{tr.quantity}</td>
                                <td>{tr.userName || '—'}</td>
                            </tr>
                        ))}
                    </tbody>
                </DataTableWrapper>
            )}

            {/* PRINTABLE VOUCHER / DETAIL MODAL */}
            {voucher && (
                <div className="modal-overlay" style={{ zIndex: 1230 }}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 540, background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden' }}>
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                                {voucher.kind === 'adj' ? `Stock Adjustment · ${voucher.row.id}` : voucher.kind === 'transfer' ? `Warehouse Transfer · ${voucher.row.id}` : `Beginning Balance · ${voucher.row.id}`}
                            </h3>
                            <button type="button" onClick={() => setVoucher(null)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div ref={voucherPrintRef} style={{ padding: '18px 20px', fontSize: 13 }} className="tabular-nums">
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                                <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Reference</div><strong>{voucher.row.id}</strong></div>
                                <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Date</div><strong>{fmtDate(voucher.row.date)}</strong></div>
                                <div style={{ gridColumn: '1 / -1' }}><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Item</div><strong>{voucher.row.itemDesc || voucher.row.itemId}</strong></div>
                                {voucher.kind === 'adj' && (
                                    <>
                                        <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Warehouse</div><strong>{voucher.row.warehouseName}</strong></div>
                                        <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Adjustment</div><strong style={{ color: voucher.row.adjustmentType === 'Increase' ? '#16a34a' : 'var(--erp-danger)' }}>{voucher.row.adjustmentType} ({voucher.row.quantity})</strong></div>
                                        <div style={{ gridColumn: '1 / -1' }}><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Reason</div><div>{voucher.row.reason || '—'}</div></div>
                                    </>
                                )}
                                {voucher.kind === 'transfer' && (
                                    <>
                                        <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>From Warehouse</div><strong>{voucher.row.fromWarehouseName}</strong></div>
                                        <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>To Warehouse</div><strong>{voucher.row.toWarehouseName}</strong></div>
                                        <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Quantity</div><strong>{voucher.row.quantity}</strong></div>
                                    </>
                                )}
                                {voucher.kind === 'beg' && (
                                    <>
                                        <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Warehouse</div><strong>{voucher.row.warehouseName || 'Default'}</strong></div>
                                        <div><div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Opening Quantity</div><strong style={{ color: '#16a34a' }}>+{voucher.row.quantity}</strong></div>
                                    </>
                                )}
                            </div>
                        </div>
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                {voucher.kind === 'beg' && canDelete && (
                                    confirmDeleteBeg ? (
                                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                            <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => handleDeleteBeginBalance(voucher.row.id)}>Confirm Delete</button>
                                            <button type="button" className="erp-btn" onClick={() => setConfirmDeleteBeg(false)}>Cancel</button>
                                        </div>
                                    ) : (
                                        <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDeleteBeg(true)}><Trash2 size={13} /> Delete</button>
                                    )
                                )}
                            </div>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                                {voucher.kind === 'beg' && canEdit && (
                                    <button type="button" className="erp-btn" onClick={() => {
                                        const r = voucher.row;
                                        setVoucher(null);
                                        setBegEditId(r.id);
                                        setBegForm({ itemId: r.itemId || '', warehouseId: r.warehouseId ? String(r.warehouseId) : '', quantity: String(r.quantity || '') });
                                        setShowBegModal(true);
                                    }}>
                                        <Edit2 size={13} /> Edit
                                    </button>
                                )}
                                <button type="button" className="erp-btn active" onClick={() => voucherPrintRef.current && printElement(voucherPrintRef.current, `Voucher_${voucher.row.id}`)}>
                                    <Printer size={13} /> Print
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* NEW ADJUSTMENT MODAL */}
            {showAdjModal && (
                <div className="modal-overlay" style={{ zIndex: 1240 }}>
                    <form onSubmit={handleSaveAdjustment} onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 520, background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden' }}>
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>New Stock Adjustment</h3>
                            <button type="button" onClick={() => setShowAdjModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Item *</label>
                                <SearchableSelect options={itemOptions} value={adjForm.itemId} onChange={v => setAdjForm(p => ({ ...p, itemId: v }))} placeholder="Select product..." />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Warehouse *</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={adjForm.warehouseId} onChange={e => setAdjForm(p => ({ ...p, warehouseId: e.target.value }))} required>
                                        <option value="">Select warehouse...</option>
                                        {(warehouses || []).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Type *</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={adjForm.adjustmentType} onChange={e => setAdjForm(p => ({ ...p, adjustmentType: e.target.value }))}>
                                        <option value="Increase">Increase (+)</option>
                                        <option value="Decrease">Decrease (-)</option>
                                    </select>
                                </div>
                            </div>
                            {adjForm.itemId && adjForm.warehouseId && (
                                <div className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                    Warehouse On Hand: <strong style={{ color: 'var(--erp-text)' }}>{adjStockInfo.whOnHand}</strong> · Uncommitted Available: <strong style={{ color: '#16a34a' }}>{adjStockInfo.globalAvail}</strong>
                                </div>
                            )}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Quantity *</label>
                                    <input type="number" step="any" min="0.01" className="erp-input tabular-nums" style={{ width: '100%' }} value={adjForm.quantity} onChange={e => setAdjForm(p => ({ ...p, quantity: e.target.value }))} required />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Date</label>
                                    <input type="date" className="erp-input" style={{ width: '100%' }} value={adjForm.date} onChange={e => setAdjForm(p => ({ ...p, date: e.target.value }))} required />
                                </div>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Reason</label>
                                <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="Damaged, physical count variance, etc." value={adjForm.reason} onChange={e => setAdjForm(p => ({ ...p, reason: e.target.value }))} />
                            </div>
                        </div>
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button type="button" className="erp-btn" onClick={() => setShowAdjModal(false)}>Cancel</button>
                            <button type="submit" className="erp-btn active" disabled={saving}>{saving ? 'Saving...' : 'Record Adjustment'}</button>
                        </div>
                    </form>
                </div>
            )}

            {/* NEW TRANSFER MODAL */}
            {showTransModal && (
                <div className="modal-overlay" style={{ zIndex: 1240 }}>
                    <form onSubmit={handleSaveTransfer} onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 520, background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden' }}>
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>New Warehouse Transfer</h3>
                            <button type="button" onClick={() => setShowTransModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Item *</label>
                                <SearchableSelect options={itemOptions} value={transForm.itemId} onChange={v => setTransForm(p => ({ ...p, itemId: v }))} placeholder="Select product..." />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>From Warehouse *</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={transForm.fromId} onChange={e => setTransForm(p => ({ ...p, fromId: e.target.value }))} required>
                                        <option value="">Source...</option>
                                        {(warehouses || []).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>To Warehouse *</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={transForm.toId} onChange={e => setTransForm(p => ({ ...p, toId: e.target.value }))} required>
                                        <option value="">Destination...</option>
                                        {(warehouses || []).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                    </select>
                                </div>
                            </div>
                            {transForm.itemId && transForm.fromId && (
                                <div className="tabular-nums" style={{ fontSize: 11.5, color: transSourceStock <= 0 ? 'var(--erp-danger)' : '#16a34a', fontWeight: 600 }}>
                                    Source Warehouse On Hand: {transSourceStock}
                                </div>
                            )}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Quantity *</label>
                                    <input type="number" step="any" min="0.01" className="erp-input tabular-nums" style={{ width: '100%' }} value={transForm.quantity} onChange={e => setTransForm(p => ({ ...p, quantity: e.target.value }))} required />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Transfer Date</label>
                                    <input type="date" className="erp-input" style={{ width: '100%' }} value={transForm.date} onChange={e => setTransForm(p => ({ ...p, date: e.target.value }))} required />
                                </div>
                            </div>
                        </div>
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button type="button" className="erp-btn" onClick={() => setShowTransModal(false)}>Cancel</button>
                            <button type="submit" className="erp-btn active" disabled={saving}>{saving ? 'Saving...' : 'Transfer Stock'}</button>
                        </div>
                    </form>
                </div>
            )}

            {/* BEGINNING BALANCE MODAL */}
            {showBegModal && (
                <div className="modal-overlay" style={{ zIndex: 1240 }}>
                    <form onSubmit={handleSaveBeginBalance} onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 480, background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden' }}>
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>{begEditId ? `Edit Opening Stock (${begEditId})` : 'New Beginning Balance'}</h3>
                            <button type="button" onClick={() => setShowBegModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Item *</label>
                                <SearchableSelect options={itemOptions} value={begForm.itemId} onChange={v => setBegForm(p => ({ ...p, itemId: v }))} placeholder="Select product..." />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Warehouse *</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={begForm.warehouseId} onChange={e => setBegForm(p => ({ ...p, warehouseId: e.target.value }))} required>
                                        <option value="">Select warehouse...</option>
                                        {(warehouses || []).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Opening Quantity *</label>
                                    <input type="number" step="any" min="0.01" className="erp-input tabular-nums" style={{ width: '100%' }} value={begForm.quantity} onChange={e => setBegForm(p => ({ ...p, quantity: e.target.value }))} required />
                                </div>
                            </div>
                        </div>
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button type="button" className="erp-btn" onClick={() => setShowBegModal(false)}>Cancel</button>
                            <button type="submit" className="erp-btn active" disabled={saving}>{saving ? 'Saving...' : begEditId ? 'Update' : 'Save Opening Stock'}</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default AdjustmentsStockTab;
