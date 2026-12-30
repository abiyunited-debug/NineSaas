import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { X, Plus, Trash2 } from 'lucide-react';
import API_URL from '../config';
import SearchableSelect from '../../../components/SearchableSelect';

const API_DELIVERIES = `${API_URL}/deliveries`;

const NewDeliveryModal = ({
    isOpen,
    onClose,
    deliverableSales = [],
    customers = [],
    items = [],
    user,
    onSuccess,
    notify
}) => {
    const [mode, setMode] = useState('Sales'); // 'Sales' | 'Standalone'
    const [salesId, setSalesId] = useState('');
    const [customerId, setCustomerId] = useState('');
    const [delDate, setDelDate] = useState(new Date().toISOString().split('T')[0]);
    const [saleLines, setSaleLines] = useState([]);
    const [loadingSale, setLoadingSale] = useState(false);
    const [standaloneLines, setStandaloneLines] = useState([{ ItemId: '', Quantity: 1 }]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setMode('Sales');
        setSalesId('');
        setCustomerId('');
        setDelDate(new Date().toISOString().split('T')[0]);
        setSaleLines([]);
        setStandaloneLines([{ ItemId: '', Quantity: 1 }]);
    }, [isOpen]);

    // Fetch remaining deliverable lines when a Sale is chosen
    useEffect(() => {
        if (!salesId || mode !== 'Sales') {
            setSaleLines([]);
            return;
        }
        setLoadingSale(true);
        axios.get(`${API_DELIVERIES}/sale/${salesId}`)
            .then(res => {
                const lines = (res.data?.items || [])
                    .filter(it => !it.isService && parseFloat(it.RemainingQty || 0) > 0)
                    .map(it => ({
                        ...it,
                        dispatchQty: it.RemainingQty
                    }));
                setSaleLines(lines);
            })
            .catch(() => notify && notify('Failed to load sale deliverable items', 'error'))
            .finally(() => setLoadingSale(false));
    }, [salesId, mode]);

    const stockableItems = useMemo(() => (items || []).filter(i => !i.isService), [items]);
    const itemById = useMemo(() => {
        const m = new Map();
        for (const it of stockableItems) m.set(String(it.id), it);
        return m;
    }, [stockableItems]);

    const saleOptions = useMemo(() => (deliverableSales || []).map(s => ({
        value: s.ID,
        label: `${s.ID} — ${s.customerName || 'Walk-in'} (Rem: ${s.remainingQty})`,
        searchTerms: `${s.ID} ${s.customerName || ''} ${s.customerPhone || ''}`
    })), [deliverableSales]);

    const customerOptions = useMemo(() => (customers || []).map(c => ({
        value: c.id,
        label: `${c.name}${c.phone1 ? ` · ${c.phone1}` : ''}`,
        searchTerms: `${c.name || ''} ${c.tin || ''} ${c.phone1 || ''}`
    })), [customers]);

    const itemOptions = useMemo(() => stockableItems.map(i => ({
        value: i.id,
        label: `${i.description}${i.codeName ? ` (${i.codeName})` : ''} — Avail: ${i.qtyAvailable || 0}`,
        searchTerms: `${i.description || ''} ${i.codeName || ''} ${i.id || ''}`
    })), [stockableItems]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        let payloadItems = [];
        if (mode === 'Sales') {
            if (!salesId) {
                notify && notify('Please select a deliverable sale', 'error');
                return;
            }
            payloadItems = saleLines
                .filter(l => parseFloat(l.dispatchQty || 0) > 0)
                .map(l => ({ ItemId: l.ItemId, Quantity: parseFloat(l.dispatchQty) }));
            if (payloadItems.length === 0) {
                notify && notify('Enter a dispatch quantity > 0 for at least one line', 'error');
                return;
            }
        } else {
            if (!customerId) {
                notify && notify('Please select a customer for consignment', 'error');
                return;
            }
            payloadItems = standaloneLines
                .filter(l => l.ItemId && parseFloat(l.Quantity || 0) > 0)
                .map(l => ({ ItemId: l.ItemId, Quantity: parseFloat(l.Quantity) }));
            if (payloadItems.length === 0) {
                notify && notify('Add at least one item with quantity > 0', 'error');
                return;
            }
            for (const ln of payloadItems) {
                const it = itemById.get(String(ln.ItemId));
                const avail = parseFloat(it?.qtyAvailable || 0);
                if (ln.Quantity > avail) {
                    notify && notify(`Requested ${ln.Quantity} of "${it?.description || ln.ItemId}" exceeds available stock (${avail})`, 'error');
                    return;
                }
            }
        }

        setSaving(true);
        try {
            await axios.post(API_DELIVERIES, {
                Type: mode,
                SalesId: mode === 'Sales' ? salesId : null,
                CustomerId: mode === 'Standalone' ? customerId : null,
                Date: delDate,
                items: payloadItems,
                userId: user?.id || null
            });
            notify && notify('Delivery created and queued for Bincard fulfillment', 'success');
            onSuccess && onSuccess();
            onClose();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to create delivery', 'error');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" style={{ zIndex: 1210 }}>
            <form
                onSubmit={handleSubmit}
                style={{
                    width: '96vw',
                    maxWidth: 780,
                    maxHeight: '90vh',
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
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>New Delivery Note</h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                </div>

                <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                    {/* Mode Switch */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                        <div className="erp-preset-group">
                            <button type="button" className={`erp-preset-btn ${mode === 'Sales' ? 'active' : ''}`} onClick={() => setMode('Sales')}>
                                Sale-Linked Delivery
                            </button>
                            <button type="button" className={`erp-preset-btn ${mode === 'Standalone' ? 'active' : ''}`} onClick={() => setMode('Standalone')}>
                                Standalone Consignment
                            </button>
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <label style={{ fontSize: 11.5, fontWeight: 700 }}>Date</label>
                            <input type="date" className="erp-input" value={delDate} onChange={e => setDelDate(e.target.value)} required />
                        </div>
                    </div>

                    {mode === 'Sales' ? (
                        <div>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Deliverable Sale (Service lines auto-excluded) *</label>
                                <SearchableSelect options={saleOptions} value={salesId} onChange={setSalesId} placeholder="Search sale ID or customer..." />
                            </div>

                            {loadingSale && <div style={{ fontSize: 12.5, color: 'var(--erp-muted)', padding: 12 }}>Loading deliverable items...</div>}

                            {!loadingSale && saleLines.length > 0 && (
                                <div style={{ border: '1px solid var(--erp-border)', borderRadius: 6, overflow: 'hidden' }}>
                                    <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                                        <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                                            <tr>
                                                <th style={{ padding: '8px 10px' }}>Item</th>
                                                <th style={{ padding: '8px 8px' }} className="text-end">Sold</th>
                                                <th style={{ padding: '8px 8px' }} className="text-end">Delivered</th>
                                                <th style={{ padding: '8px 8px' }} className="text-end">Remaining</th>
                                                <th style={{ padding: '8px 10px', width: 120 }} className="text-end">Dispatch Qty</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {saleLines.map((ln, idx) => (
                                                <tr key={ln.ItemId}>
                                                    <td style={{ padding: '8px 10px', fontWeight: 600 }}>{ln.itemDescription}</td>
                                                    <td style={{ padding: '8px 8px' }} className="text-end">{ln.SoldQty}</td>
                                                    <td style={{ padding: '8px 8px' }} className="text-end">{ln.DeliveredQty}</td>
                                                    <td style={{ padding: '8px 8px', fontWeight: 700, color: 'var(--erp-accent-dk)' }} className="text-end">{ln.RemainingQty}</td>
                                                    <td style={{ padding: '6px 10px' }}>
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            min="0"
                                                            max={ln.RemainingQty}
                                                            className="erp-input text-end"
                                                            style={{ width: '100%' }}
                                                            value={ln.dispatchQty}
                                                            onChange={e => {
                                                                const val = e.target.value;
                                                                setSaleLines(prev => prev.map((r, i) => i === idx ? { ...r, dispatchQty: val } : r));
                                                            }}
                                                        />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div>
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Customer *</label>
                                <SearchableSelect options={customerOptions} value={customerId} onChange={setCustomerId} placeholder="Search customer..." />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <span style={{ fontSize: 12, fontWeight: 700 }}>Consignment Items</span>
                                <button type="button" className="erp-btn active" onClick={() => setStandaloneLines(p => [...p, { ItemId: '', Quantity: 1 }])}>
                                    <Plus size={12} /> Add Line
                                </button>
                            </div>

                            <div style={{ border: '1px solid var(--erp-border)', borderRadius: 6, overflow: 'visible' }}>
                                <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                                    <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                                        <tr>
                                            <th style={{ padding: '8px 10px', width: '66%' }}>Stockable Item</th>
                                            <th style={{ padding: '8px 8px', width: '14%' }} className="text-end">Avail</th>
                                            <th style={{ padding: '8px 8px', width: '14%' }} className="text-end">Qty</th>
                                            <th style={{ padding: '8px 6px', width: '6%' }}></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {standaloneLines.map((ln, idx) => {
                                            const it = itemById.get(String(ln.ItemId));
                                            const avail = parseFloat(it?.qtyAvailable || 0);
                                            const over = ln.ItemId && parseFloat(ln.Quantity || 0) > avail;
                                            return (
                                                <tr key={idx}>
                                                    <td style={{ padding: '7px 10px' }}>
                                                        <SearchableSelect
                                                            options={itemOptions}
                                                            value={ln.ItemId}
                                                            onChange={val => setStandaloneLines(p => p.map((r, i) => i === idx ? { ...r, ItemId: val } : r))}
                                                            placeholder="Select item..."
                                                        />
                                                    </td>
                                                    <td style={{ padding: '7px 8px', color: over ? 'var(--erp-danger)' : '#16a34a', fontWeight: 700 }} className="text-end">{ln.ItemId ? avail : '—'}</td>
                                                    <td style={{ padding: '7px 8px' }}>
                                                        <input
                                                            type="number"
                                                            step="any"
                                                            min="0.01"
                                                            className="erp-input text-end"
                                                            style={{ width: '100%', borderColor: over ? 'var(--erp-danger)' : undefined }}
                                                            value={ln.Quantity}
                                                            onChange={e => setStandaloneLines(p => p.map((r, i) => i === idx ? { ...r, Quantity: e.target.value } : r))}
                                                        />
                                                    </td>
                                                    <td style={{ padding: '7px 6px' }} className="text-end">
                                                        {standaloneLines.length > 1 && (
                                                            <button type="button" className="erp-btn" style={{ padding: '4px 6px', color: 'var(--erp-danger)' }} onClick={() => setStandaloneLines(p => p.filter((_, i) => i !== idx))}>
                                                                <Trash2 size={12} />
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>

                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="erp-btn active" disabled={saving}>
                        {saving ? 'Saving...' : 'Create Delivery'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default NewDeliveryModal;
