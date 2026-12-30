import React, { useMemo } from 'react';
import { X, Plus, Trash2, Scan } from 'lucide-react';
import SearchableSelect from '../../../components/SearchableSelect';
import { numberToWords } from '../../../utils/numberToWords';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const NewProformaModal = ({
    isOpen,
    onClose,
    isEditing,
    isSaving,
    proformaFormData,
    setProformaFormData,
    customers = [],
    items = [],
    getEffectiveAvailable,
    onItemChange,
    onAddItem,
    onRemoveItem,
    onSubmit,
    onOpenScanner
}) => {
    const customerOptions = useMemo(() => customers.map(c => ({
        value: String(c.id),
        label: `[${c.partnerType || 'Company'}] ${c.name}${c.tin ? ` (${c.tin})` : ''}`,
        searchText: `${c.name} ${c.phone1 || ''} ${c.tin || ''} ${c.id}`
    })), [customers]);

    const itemOptions = useMemo(() => items.map(it => {
        const avail = getEffectiveAvailable ? getEffectiveAvailable(it.id) : 0;
        return {
            value: String(it.id),
            label: `${it.description}${it.isService ? ' [SERVICE]' : ` (Avail: ${Number(avail).toLocaleString()})`}`,
            searchText: `${it.description} ${it.id} ${it.codeName || ''}`
        };
    }), [items, getEffectiveAvailable]);

    if (!isOpen) return null;

    const isReservation = proformaFormData?.Type === 'Reservation';
    const grandTotal = parseFloat(proformaFormData?.TotalPrice) || 0;

    return (
        <div className="modal-overlay" style={{ zIndex: 1100 }}>
            <div className="erp-card" style={{ width: '96vw', maxWidth: '1020px', maxHeight: '90vh', padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: 8 }}>
                <div style={{ padding: '12px 18px', background: '#1a3a3f', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#ffffff' }}>
                            {isEditing ? `Edit ${proformaFormData.Type || 'Proforma'}` : `New ${proformaFormData.Type || 'Proforma'}`}
                        </h3>
                        <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.75)' }}>
                            {isReservation ? 'Reservation secures & validates available inventory until expiry' : 'Price quote only — does not reserve inventory'}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: '#fff', borderRadius: 6, padding: '6px 8px', cursor: 'pointer' }}><X size={16} /></button>
                </div>

                <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                    <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--erp-border)', background: 'var(--erp-card)', flexShrink: 0 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.8fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
                            <div>
                                <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--erp-muted)', display: 'block', marginBottom: 4 }}>Document Type</label>
                                <div className="erp-preset-group" style={{ width: '100%' }}>
                                    {['Proforma', 'Reservation'].map(tp => (
                                        <button
                                            key={tp}
                                            type="button"
                                            style={{ flex: 1 }}
                                            className={`erp-preset-btn ${(proformaFormData.Type || 'Proforma') === tp ? 'active' : ''}`}
                                            onClick={() => setProformaFormData(prev => ({ ...prev, Type: tp }))}
                                        >
                                            {tp}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--erp-muted)', display: 'block', marginBottom: 4 }}>Customer *</label>
                                <SearchableSelect
                                    options={customerOptions}
                                    value={String(proformaFormData.CustomerId || '')}
                                    onChange={(val) => setProformaFormData(prev => ({ ...prev, CustomerId: val }))}
                                    placeholder="Search Customer..."
                                />
                            </div>
                            <div>
                                <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--erp-muted)', display: 'block', marginBottom: 4 }}>Issue Date *</label>
                                <input type="date" className="erp-input" style={{ width: '100%', padding: '7px 8px' }} value={proformaFormData.Date || ''} onChange={e => setProformaFormData(prev => ({ ...prev, Date: e.target.value }))} required />
                            </div>
                            <div>
                                <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--erp-muted)', display: 'block', marginBottom: 4 }}>Expiry Date *</label>
                                <input type="date" className="erp-input" style={{ width: '100%', padding: '7px 8px' }} value={proformaFormData.ExpirationDate || ''} onChange={e => setProformaFormData(prev => ({ ...prev, ExpirationDate: e.target.value }))} required />
                            </div>
                        </div>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', background: 'var(--erp-card)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--erp-text)' }}>Quoted Items ({proformaFormData.items?.length || 0})</span>
                            <div style={{ display: 'flex', gap: 8 }}>
                                {onOpenScanner && <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)' }} onClick={onOpenScanner}><Scan size={13} color="var(--erp-accent-dk)" /> Quick Scan SKU</button>}
                                <button type="button" onClick={onAddItem} style={{ background: 'var(--erp-accent-tint)', color: 'var(--erp-accent-dk)', border: '1px solid var(--erp-accent)', borderRadius: 6, padding: '6px 13px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}><Plus size={14} /> Add Line</button>
                            </div>
                        </div>

                        <div className="erp-card" style={{ padding: 0, overflow: 'visible' }}>
                            <table className="table mb-0 tabular-nums" style={{ width: '100%', fontSize: 12.5, color: 'var(--erp-text)' }}>
                                <thead style={{ fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)', borderBottom: '1px solid var(--erp-border)' }}>
                                    <tr>
                                        <th style={{ width: '44%', padding: '8px 10px' }}>Item</th>
                                        <th style={{ width: '12%', padding: '8px 8px' }}>Qty</th>
                                        <th style={{ width: '16%', padding: '8px 8px' }}>Unit Price</th>
                                        <th style={{ width: '10%', padding: '8px 8px' }}>Disc %</th>
                                        <th style={{ width: '14%', padding: '8px 10px' }} className="text-end">Line Total</th>
                                        <th style={{ width: '4%', padding: '8px 6px' }}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(proformaFormData.items || []).map((row, idx) => {
                                        const effAvail = row.ItemId && getEffectiveAvailable ? getEffectiveAvailable(row.ItemId) : 0;
                                        const isOver = isReservation && row.ItemId && !row.isService && (parseFloat(row.Quantity) || 0) > effAvail + 1e-6;
                                        const lineVat = (parseFloat(row.VAT) || 0) * (parseFloat(row.Quantity) || 0);
                                        return (
                                            <tr key={idx}>
                                                <td style={{ padding: '7px 10px' }}>
                                                    <SearchableSelect options={itemOptions} value={String(row.ItemId || '')} onChange={(val) => onItemChange(idx, 'ItemId', val)} placeholder="Select item..." />
                                                    {row.ItemId && (
                                                        <div style={{ fontSize: 11.5, marginTop: 4, color: isOver ? 'var(--erp-danger)' : '#16a34a', fontWeight: 700 }}>
                                                            {row.isService ? 'SERVICE' : `Avail: ${Number(effAvail).toLocaleString()}${isOver ? ' — Exceeds stock!' : ''}`}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '7px 8px' }}><input type="number" step="any" min="0.01" className="erp-input" style={{ width: '100%', borderColor: isOver ? 'var(--erp-danger)' : undefined }} value={row.Quantity} onChange={e => onItemChange(idx, 'Quantity', e.target.value)} required /></td>
                                                <td style={{ padding: '7px 8px' }}><input type="number" step="any" min="0" className="erp-input" style={{ width: '100%' }} value={row.Price} onChange={e => onItemChange(idx, 'Price', e.target.value)} required /></td>
                                                <td style={{ padding: '7px 8px' }}><input type="number" step="any" min="0" max="100" className="erp-input" style={{ width: '100%' }} value={row.Discount} onChange={e => onItemChange(idx, 'Discount', e.target.value)} /></td>
                                                <td style={{ padding: '7px 10px' }} className="text-end">
                                                    <div style={{ fontWeight: 700 }}>ETB {fmtETB(row.TotalPrice)}</div>
                                                    <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>VAT ({parseFloat(row.taxPercentage) || 0}%) ETB {fmtETB(lineVat)}</div>
                                                </td>
                                                <td style={{ padding: '7px 6px' }}><button type="button" onClick={() => onRemoveItem(idx)} style={{ background: 'transparent', border: 'none', color: 'var(--erp-danger)', cursor: 'pointer', padding: 4 }}><Trash2 size={14} /></button></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div style={{ padding: '14px 20px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-canvas)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexShrink: 0 }} className="tabular-nums">
                        <div style={{ fontSize: 12.5, color: 'var(--erp-muted)' }}>
                            <span>Subtotal: <strong style={{ color: 'var(--erp-text)' }}>ETB {fmtETB(proformaFormData.SubPric)}</strong> &nbsp;•&nbsp; VAT: <strong style={{ color: 'var(--erp-text)' }}>ETB {fmtETB(proformaFormData.VAT)}</strong></span>
                            {grandTotal > 0 && <div style={{ fontSize: 11, marginTop: 2 }}>{numberToWords(grandTotal)}</div>}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                            <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Quoted Total</div>
                                <div style={{ fontSize: 19, fontWeight: 800, color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(grandTotal)}</div>
                            </div>
                            <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)', padding: '7px 14px' }} onClick={onClose}>Cancel</button>
                            <button type="submit" disabled={isSaving} style={{ background: '#62c9d5', color: '#0f172a', border: '1px solid #46b0bc', borderRadius: 6, padding: '7px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                                {isSaving ? 'Saving...' : isEditing ? 'Update' : `Save ${proformaFormData.Type || 'Proforma'}`}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default NewProformaModal;
