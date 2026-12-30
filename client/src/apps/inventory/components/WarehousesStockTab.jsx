import React, { useState, useMemo } from 'react';
import axios from 'axios';
import { Plus, Warehouse, MapPin, User, Phone, X, Trash2, Lock } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import ZoomableItemImage from './ZoomableItemImage';

const API_INVENTORY = `${API_URL}/inventory`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const WarehousesStockTab = ({
    warehouses = [],
    items = [],
    categories = [],
    warehouseStockRows = [],
    canAdd = false,
    canEdit = false,
    canDelete = false,
    onRefreshAll,
    notify
}) => {
    const [catFilter, setCatFilter] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingWh, setEditingWh] = useState(null);
    const [form, setForm] = useState({ name: '', location: '', manager: '', phone: '' });
    const [confirmDel, setConfirmDel] = useState(false);
    const [saving, setSaving] = useState(false);

    const stockByItemWh = useMemo(() => {
        const m = new Map();
        for (const r of warehouseStockRows || []) {
            m.set(`${r.itemId}::${r.warehouseId}`, parseFloat(r.onHand || 0));
        }
        return m;
    }, [warehouseStockRows]);

    const stockableItems = useMemo(() => {
        return (items || []).filter(i => {
            if (i.isService) return false;
            if (catFilter && String(i.categoryId || '') !== String(catFilter)) return false;
            return true;
        });
    }, [items, catFilter]);

    const openAdd = () => {
        setEditingWh(null);
        setForm({ name: '', location: '', manager: '', phone: '' });
        setConfirmDel(false);
        setModalOpen(true);
    };

    const openEdit = (w) => {
        setEditingWh(w);
        setForm({ name: w.name || '', location: w.location || '', manager: w.manager || '', phone: w.phone || '' });
        setConfirmDel(false);
        setModalOpen(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) return;
        setSaving(true);
        try {
            if (editingWh) {
                await axios.put(`${API_INVENTORY}/warehouses/${editingWh.id}`, form);
                notify && notify('Warehouse updated', 'success');
            } else {
                await axios.post(`${API_INVENTORY}/warehouses`, form);
                notify && notify('Warehouse created', 'success');
            }
            setModalOpen(false);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to save warehouse', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!editingWh) return;
        setSaving(true);
        try {
            await axios.delete(`${API_INVENTORY}/warehouses/${editingWh.id}`);
            notify && notify('Warehouse deleted', 'success');
            setModalOpen(false);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Cannot delete warehouse', 'error');
        } finally {
            setSaving(false);
        }
    };

    const isDelLocked = editingWh && (parseFloat(editingWh.totalUnits || 0) > 0 || editingWh.hasHistory);

    return (
        <div>
            {/* Warehouse Cards Grid */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 700 }}>Active Warehouses ({warehouses.length})</h4>
                {canAdd && (
                    <button type="button" className="erp-btn active" onClick={openAdd}>
                        <Plus size={13} /> Add Warehouse
                    </button>
                )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 10, marginBottom: 18 }} className="tabular-nums">
                {(warehouses || []).map(w => (
                    <div
                        key={w.id}
                        className="erp-card erp-strip-card"
                        style={{ padding: 14 }}
                        onClick={() => openEdit(w)}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                            <div style={{ padding: 6, borderRadius: 6, background: 'var(--erp-accent-tint)', color: 'var(--erp-accent-dk)' }}>
                                <Warehouse size={15} />
                            </div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>{w.name}</div>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', display: 'grid', gap: 3, marginBottom: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}><MapPin size={11} /> {w.location || 'No location set'}</div>
                            {w.manager && <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}><User size={11} /> {w.manager}</div>}
                            {w.phone && <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Phone size={11} /> {w.phone}</div>}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, paddingTop: 8, borderTop: '1px solid var(--erp-border)', fontSize: 11.5 }}>
                            <div><div style={{ color: 'var(--erp-muted)', fontSize: 10 }}>SKUs</div><strong>{Number(w.skuCount || 0)}</strong></div>
                            <div><div style={{ color: 'var(--erp-muted)', fontSize: 10 }}>Units</div><strong>{parseFloat(w.totalUnits || 0)}</strong></div>
                            <div><div style={{ color: 'var(--erp-muted)', fontSize: 10 }}>Value</div><strong style={{ color: 'var(--erp-accent-dk)' }}>{fmtETB(w.stockValue)}</strong></div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Cross-Warehouse Stock Matrix */}
            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>Cross-Warehouse Stock Matrix</span>
                <select className="erp-select" value={catFilter} onChange={e => setCatFilter(e.target.value)} style={{ marginLeft: 'auto' }}>
                    <option value="">All Categories</option>
                    {(categories || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>

            <DataTableWrapper
                id="del-wh-matrix-dt"
                dataKey={`wh-matrix-${catFilter}-${stockableItems.length}-${warehouses.length}`}
                pageLength={15}
                order={[[warehouses.length + 1, 'desc']]}
                exportTitle="Cross_Warehouse_Stock_Matrix"
            >
                <thead>
                    <tr>
                        <th>Item · SKU</th>
                        {(warehouses || []).map(w => (
                            <th key={w.id} className="text-end">{w.name}</th>
                        ))}
                        <th className="text-end">Total On Hand</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {stockableItems.map(it => {
                        let totalOnHand = 0;
                        const cells = (warehouses || []).map(w => {
                            const qty = stockByItemWh.get(`${it.id}::${w.id}`) || 0;
                            totalOnHand += qty;
                            return { whId: w.id, qty };
                        });
                        return (
                            <tr key={it.id}>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <ZoomableItemImage src={it.image} alt={it.description} caption={it.description} size={30} radius={5} />
                                        <div>
                                            <div style={{ fontWeight: 600 }}>{it.description}</div>
                                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>{it.codeName || it.id} · {it.categoryName || '—'}</div>
                                        </div>
                                    </div>
                                </td>
                                {cells.map(c => (
                                    <td key={c.whId} className="text-end" data-order={c.qty} style={{ color: c.qty > 0 ? 'var(--erp-text)' : 'var(--erp-muted)' }}>
                                        {c.qty}
                                    </td>
                                ))}
                                <td className="text-end" data-order={totalOnHand} style={{ fontWeight: 800, color: totalOnHand > 0 ? 'var(--erp-accent-dk)' : 'var(--erp-danger)' }}>
                                    {totalOnHand}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>

            {/* Warehouse Detail / Edit Overlay (No outside-click close) */}
            {modalOpen && (
                <div className="modal-overlay" style={{ zIndex: 1240 }}>
                    <form
                        onSubmit={handleSave}
                        style={{
                            width: '95vw',
                            maxWidth: 480,
                            background: 'var(--erp-card)',
                            color: 'var(--erp-text)',
                            border: '1px solid var(--erp-border)',
                            borderRadius: 10,
                            overflow: 'hidden'
                        }}
                    >
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                                {editingWh ? `Warehouse · ${editingWh.name}` : 'Add Warehouse'}
                            </h3>
                            <button type="button" onClick={() => setModalOpen(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Warehouse Name *</label>
                                <input type="text" className="erp-input" style={{ width: '100%' }} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>City / Location</label>
                                <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="e.g. Addis Ababa — Bole" value={form.location} onChange={e => setForm(p => ({ ...p, location: e.target.value }))} />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Manager</label>
                                    <input type="text" className="erp-input" style={{ width: '100%' }} value={form.manager} onChange={e => setForm(p => ({ ...p, manager: e.target.value }))} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Phone</label>
                                    <input type="text" className="erp-input" style={{ width: '100%' }} value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
                                </div>
                            </div>
                        </div>
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div>
                                {editingWh && canDelete && (
                                    isDelLocked ? (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--erp-muted)' }}>
                                            <Lock size={12} /> Has stock / Bincard history
                                        </span>
                                    ) : confirmDel ? (
                                        <div style={{ display: 'inline-flex', gap: 5 }}>
                                            <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)', fontSize: 11 }} disabled={saving} onClick={handleDelete}>Confirm Delete</button>
                                            <button type="button" className="erp-btn" style={{ fontSize: 11 }} onClick={() => setConfirmDel(false)}>Cancel</button>
                                        </div>
                                    ) : (
                                        <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDel(true)}>
                                            <Trash2 size={13} /> Delete
                                        </button>
                                    )
                                )}
                            </div>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                                <button type="button" className="erp-btn" onClick={() => setModalOpen(false)}>Cancel</button>
                                {((editingWh && canEdit) || (!editingWh && canAdd)) && (
                                    <button type="submit" className="erp-btn active" disabled={saving}>
                                        {saving ? 'Saving...' : editingWh ? 'Update' : 'Create'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default WarehousesStockTab;
