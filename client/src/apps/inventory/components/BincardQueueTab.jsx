import React, { useState, useMemo } from 'react';
import axios from 'axios';
import { Plus, Trash2, X, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import SearchableSelect from '../../../components/SearchableSelect';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const API_DELIVERIES = `${API_URL}/deliveries`;

const KIND_META = {
    Delivery: { label: 'Sale / Delivery', dir: 'OUT', color: 'var(--erp-danger)' },
    RawMaterialOut: { label: 'Raw Material', dir: 'OUT', color: 'var(--erp-warning)' },
    FinishedGoodsIn: { label: 'Finished Goods', dir: 'IN', color: '#16a34a' },
    Purchase: { label: 'Purchase Receipt', dir: 'IN', color: '#0891b2' }
};

const BincardQueueTab = ({
    queue = [],
    items = [],
    onSelectQueueItem,
    onRefreshAll,
    canAdd = false,
    notify,
    calendarMode = 'GC'
}) => {
    const [kindFilter, setKindFilter] = useState('All'); // All | Delivery | RawMaterialOut | FinishedGoodsIn | Purchase
    const [showSlipModal, setShowSlipModal] = useState(false);
    const [slipForm, setSlipForm] = useState({
        kind: 'RawMaterialOut',
        batchId: '',
        department: 'Production Floor',
        date: new Date().toISOString().split('T')[0],
        notes: '',
        lines: [{ itemId: '', qty: 1 }]
    });
    const [savingSlip, setSavingSlip] = useState(false);

    const counts = useMemo(() => {
        const c = { All: (queue || []).length, Delivery: 0, RawMaterialOut: 0, FinishedGoodsIn: 0, Purchase: 0 };
        for (const q of queue || []) {
            if (c[q.kind] !== undefined) c[q.kind] += 1;
        }
        return c;
    }, [queue]);

    const filtered = useMemo(() => {
        return (queue || []).filter(q => kindFilter === 'All' || q.kind === kindFilter);
    }, [queue, kindFilter]);

    const stockableItems = useMemo(() => (items || []).filter(i => !i.isService), [items]);
    const itemOptions = useMemo(() => stockableItems.map(i => ({
        value: i.id,
        label: `${i.description}${i.codeName ? ` (${i.codeName})` : ''}`,
        searchTerms: `${i.description || ''} ${i.codeName || ''} ${i.id || ''}`
    })), [stockableItems]);

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const handleCreateSlip = async (e) => {
        e.preventDefault();
        const validLines = slipForm.lines.filter(l => l.itemId && parseFloat(l.qty || 0) > 0);
        if (validLines.length === 0) {
            notify && notify('Add at least one item line with qty > 0', 'error');
            return;
        }
        setSavingSlip(true);
        try {
            await axios.post(`${API_DELIVERIES}/production-orders`, {
                ...slipForm,
                lines: validLines.map(l => ({ itemId: l.itemId, qty: parseFloat(l.qty) }))
            });
            notify && notify('Production stock slip created and added to Bincard queue', 'success');
            setShowSlipModal(false);
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to create production slip', 'error');
        } finally {
            setSavingSlip(false);
        }
    };

    return (
        <div>
            {/* Type Filter Pills + Production Slip CTA */}
            <div className="erp-filter-bar" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                <div className="erp-preset-group">
                    {[
                        { id: 'All', label: `All Pending (${counts.All})` },
                        { id: 'Delivery', label: `Delivery OUT (${counts.Delivery})` },
                        { id: 'RawMaterialOut', label: `Raw Material OUT (${counts.RawMaterialOut})` },
                        { id: 'FinishedGoodsIn', label: `Finished Goods IN (${counts.FinishedGoodsIn})` },
                        { id: 'Purchase', label: `Purchase IN (${counts.Purchase})` }
                    ].map(f => (
                        <button key={f.id} type="button" className={`erp-preset-btn ${kindFilter === f.id ? 'active' : ''}`} onClick={() => setKindFilter(f.id)}>
                            {f.label}
                        </button>
                    ))}
                </div>

                {canAdd && (
                    <button
                        type="button"
                        className="erp-btn active"
                        onClick={() => {
                            setSlipForm({
                                kind: 'RawMaterialOut',
                                batchId: '',
                                department: 'Production Floor',
                                date: new Date().toISOString().split('T')[0],
                                notes: '',
                                lines: [{ itemId: '', qty: 1 }]
                            });
                            setShowSlipModal(true);
                        }}
                    >
                        <Plus size={13} /> Production Stock Slip
                    </button>
                )}
            </div>

            {/* Unified Queue DataTable — No Actions Column; Click Row to Process */}
            <DataTableWrapper
                id="del-bincard-queue-dt"
                dataKey={`bc-queue-${kindFilter}-${filtered.length}`}
                pageLength={15}
                order={[[4, 'desc'], [0, 'desc']]}
                exportTitle="Pending_Bincard_Queue"
            >
                <thead>
                    <tr>
                        <th>Reference ID</th>
                        <th>Movement Type · Direction</th>
                        <th>Batch / Source Ref</th>
                        <th>Party / Department</th>
                        <th>Date</th>
                        <th>Items Preview</th>
                        <th className="text-end">Total Units</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(q => {
                        const meta = KIND_META[q.kind] || { label: q.kind, dir: q.direction, color: 'var(--erp-text)' };
                        const totalUnits = (q.lines || []).reduce((s, l) => s + parseFloat(l.qty || 0), 0);
                        const firstItem = q.lines?.[0]?.itemDescription || '—';
                        const extraCount = (q.lines?.length || 0) - 1;
                        return (
                            <tr key={`${q.kind}-${q.referenceId}`} style={{ cursor: 'pointer' }} onClick={() => onSelectQueueItem && onSelectQueueItem(q)}>
                                <td><span className="erp-id-accent">{q.referenceId}</span></td>
                                <td>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: meta.color }}>
                                        {meta.dir === 'OUT' ? <ArrowUpRight size={13} /> : <ArrowDownLeft size={13} />}
                                        {meta.label} ({meta.dir})
                                    </div>
                                </td>
                                <td style={{ fontSize: 12 }}>{q.batchId || '—'}</td>
                                <td style={{ fontWeight: 600 }}>{q.party || '—'}</td>
                                <td style={{ whiteSpace: 'nowrap' }} data-order={q.date ? new Date(q.date).getTime() : 0}>{fmtDate(q.date)}</td>
                                <td style={{ fontSize: 12 }}>
                                    {firstItem}{extraCount > 0 && <span style={{ color: 'var(--erp-muted)' }}> +{extraCount} more</span>}
                                </td>
                                <td className="text-end" data-order={totalUnits} style={{ fontWeight: 700 }}>{totalUnits}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>

            {/* + Production Stock Slip Modal (No outside-click close) */}
            {showSlipModal && (
                <div className="modal-overlay" style={{ zIndex: 1240 }}>
                    <form
                        onSubmit={handleCreateSlip}
                        style={{
                            width: '95vw',
                            maxWidth: 680,
                            maxHeight: '90vh',
                            background: 'var(--erp-card)',
                            color: 'var(--erp-text)',
                            border: '1px solid var(--erp-border)',
                            borderRadius: 10,
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden'
                        }}
                    >
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>New Production Stock Slip</h3>
                            <button type="button" onClick={() => setShowSlipModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>

                        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                            <div className="erp-preset-group" style={{ width: '100%', marginBottom: 14 }}>
                                <button
                                    type="button"
                                    className={`erp-preset-btn ${slipForm.kind === 'RawMaterialOut' ? 'active' : ''}`}
                                    style={{ flex: 1, padding: '8px 10px' }}
                                    onClick={() => setSlipForm(p => ({ ...p, kind: 'RawMaterialOut' }))}
                                >
                                    Raw Material Issue (OUT · RAW-)
                                </button>
                                <button
                                    type="button"
                                    className={`erp-preset-btn ${slipForm.kind === 'FinishedGoodsIn' ? 'active' : ''}`}
                                    style={{ flex: 1, padding: '8px 10px' }}
                                    onClick={() => setSlipForm(p => ({ ...p, kind: 'FinishedGoodsIn' }))}
                                >
                                    Finished Goods Receipt (IN · FG-)
                                </button>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Batch ID</label>
                                    <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="PRO-1001" value={slipForm.batchId} onChange={e => setSlipForm(p => ({ ...p, batchId: e.target.value }))} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Department / Line</label>
                                    <input type="text" className="erp-input" style={{ width: '100%' }} value={slipForm.department} onChange={e => setSlipForm(p => ({ ...p, department: e.target.value }))} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Date</label>
                                    <input type="date" className="erp-input" style={{ width: '100%' }} value={slipForm.date} onChange={e => setSlipForm(p => ({ ...p, date: e.target.value }))} required />
                                </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <span style={{ fontSize: 12, fontWeight: 700 }}>Items</span>
                                <button type="button" className="erp-btn active" onClick={() => setSlipForm(p => ({ ...p, lines: [...p.lines, { itemId: '', qty: 1 }] }))}>
                                    <Plus size={12} /> Add Line
                                </button>
                            </div>

                            <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
                                {slipForm.lines.map((ln, idx) => (
                                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 110px auto', gap: 8, alignItems: 'center' }}>
                                        <SearchableSelect
                                            options={itemOptions}
                                            value={ln.itemId}
                                            onChange={val => setSlipForm(p => ({ ...p, lines: p.lines.map((r, i) => i === idx ? { ...r, itemId: val } : r) }))}
                                            placeholder="Select item..."
                                        />
                                        <input
                                            type="number"
                                            step="any"
                                            min="0.01"
                                            className="erp-input text-end tabular-nums"
                                            value={ln.qty}
                                            onChange={e => setSlipForm(p => ({ ...p, lines: p.lines.map((r, i) => i === idx ? { ...r, qty: e.target.value } : r) }))}
                                            required
                                        />
                                        {slipForm.lines.length > 1 && (
                                            <button type="button" className="erp-btn" style={{ padding: '5px 7px', color: 'var(--erp-danger)' }} onClick={() => setSlipForm(p => ({ ...p, lines: p.lines.filter((_, i) => i !== idx) }))}>
                                                <Trash2 size={12} />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Notes</label>
                                <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="Optional shift / batch notes..." value={slipForm.notes} onChange={e => setSlipForm(p => ({ ...p, notes: e.target.value }))} />
                            </div>
                        </div>

                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button type="button" className="erp-btn" onClick={() => setShowSlipModal(false)}>Cancel</button>
                            <button type="submit" className="erp-btn active" disabled={savingSlip}>
                                {savingSlip ? 'Saving...' : 'Create Slip'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default BincardQueueTab;
