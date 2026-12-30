import React, { useState, useRef } from 'react';
import { X, Printer, Edit2, Trash2, ArrowLeftRight, SlidersHorizontal, Lock } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import ZoomableItemImage from './ZoomableItemImage';
import { printElement } from '../../../utils/printUtils';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ItemDetailModal = ({
    item,
    warehouses = [],
    quantityRow = null,
    bincards = [],
    onClose,
    onEdit,
    onDelete,
    onAdjust,
    onTransfer,
    canEdit = false,
    canDelete = false,
    canAdd = false,
    calendarMode = 'GC'
}) => {
    const [confirmDelete, setConfirmDelete] = useState(false);
    const labelRef = useRef(null);

    if (!item) return null;

    const basePrice = parseFloat(item.price || 0);
    const taxPct = parseFloat(item.taxAmount || 0);
    const taxAmt = basePrice * (taxPct / 100);
    const inclPrice = basePrice + taxAmt;
    const unitCost = parseFloat(item.effectiveCost ?? item.cost ?? 0);
    const marginPct = basePrice > 0 && unitCost > 0 ? ((basePrice - unitCost) / basePrice) * 100 : null;

    const onHand = parseFloat(quantityRow?.onHand ?? item.qtyOnHand ?? 0);
    const committed = parseFloat(quantityRow?.committed ?? item.qtyCommitted ?? 0);
    const available = parseFloat(quantityRow?.available ?? item.qtyAvailable ?? 0);
    const whMap = quantityRow?.warehouseStock || {};

    const itemBincards = (bincards || [])
        .filter(b => String(b.itemId) === String(item.id))
        .slice(0, 12);

    const deleteLocked = onHand > 0 || committed > 0 || item.hasHistory || itemBincards.length > 0;
    const lockReason = onHand > 0 || committed > 0
        ? 'Locked: item has active on-hand or committed stock.'
        : 'Locked: item has Bincard, sales, purchase, or opening stock history.';

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const handlePrintLabel = () => {
        if (labelRef.current) {
            printElement(labelRef.current, `Item_Label_${item.id}`);
        }
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw',
                    maxWidth: 840,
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
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#fff' }}>
                            {item.description}
                        </h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }}>
                            {item.codeName ? `SKU: ${item.codeName} · ` : ''}{item.id} · {item.categoryName || 'Uncategorized'} · {item.isService ? 'Service Item' : 'Stockable Product'}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }}>
                    {/* Top Row: Image + Pricing + QR Label */}
                    <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr 140px', gap: 16, alignItems: 'start', marginBottom: 18 }}>
                        <div>
                            <ZoomableItemImage src={item.image} alt={item.description} caption={`${item.codeName || item.id} — ${item.description}`} size={104} radius={8} />
                        </div>

                        <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, fontSize: 12.5 }}>
                            <div className="erp-card" style={{ padding: '9px 12px' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Selling Price (Incl. {taxPct}% Tax)</div>
                                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(inclPrice)}</div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Base: ETB {fmtETB(basePrice)} · Tax: ETB {fmtETB(taxAmt)}</div>
                            </div>
                            <div className="erp-card" style={{ padding: '9px 12px' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Unit Cost &amp; Margin</div>
                                <div style={{ fontSize: 16, fontWeight: 800 }}>ETB {fmtETB(unitCost)}</div>
                                <div style={{ fontSize: 11, color: marginPct !== null && marginPct < 0 ? 'var(--erp-danger)' : '#16a34a', fontWeight: 600 }}>
                                    {marginPct !== null ? `Gross Margin: ${marginPct.toFixed(1)}%` : 'Margin: —'}
                                </div>
                            </div>
                            <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12, color: 'var(--erp-muted)' }}>
                                <span>Unit: <strong style={{ color: 'var(--erp-text)' }}>{item.unitName || '—'}</strong></span>
                                {!item.isService && <span>Model: <strong style={{ color: 'var(--erp-text)' }}>{item.modelName || '—'}</strong></span>}
                                {!item.isService && <span>Size: <strong style={{ color: 'var(--erp-text)' }}>{item.sizeName || '—'}</strong></span>}
                                <span>Type: <strong style={{ color: 'var(--erp-text)' }}>{item.itemType || '—'}</strong></span>
                                {!item.isService && <span>Alert Qty: <strong style={{ color: 'var(--erp-text)' }}>{item.lowStockAlertQuantity || 0}</strong></span>}
                            </div>
                        </div>

                        {/* QR Label Card (Printable) */}
                        <div ref={labelRef} className="erp-card" style={{ padding: 10, textAlign: 'center' }}>
                            <QRCodeCanvas value={String(item.codeName || item.id)} size={96} level="M" includeMargin={false} />
                            <div className="tabular-nums" style={{ fontSize: 11, fontWeight: 700, marginTop: 6 }}>{item.codeName || item.id}</div>
                            <div style={{ fontSize: 10, color: 'var(--erp-muted)' }}>ETB {fmtETB(inclPrice)}</div>
                        </div>
                    </div>

                    {/* Stock by Warehouse Breakdown */}
                    {!item.isService && (
                        <div style={{ marginBottom: 18 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 700 }}>Stock by Warehouse</h4>
                                <div className="tabular-nums" style={{ fontSize: 12, display: 'flex', gap: 14 }}>
                                    <span>On Hand: <strong>{onHand}</strong></span>
                                    <span>Committed: <strong style={{ color: 'var(--erp-warning)' }}>{committed}</strong></span>
                                    <span>Available: <strong style={{ color: available <= 0 ? 'var(--erp-danger)' : '#16a34a' }}>{available}</strong></span>
                                </div>
                            </div>
                            <div style={{ border: '1px solid var(--erp-border)', borderRadius: 6, overflow: 'hidden' }}>
                                <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                                    <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                                        <tr>
                                            <th style={{ padding: '7px 12px' }}>Warehouse</th>
                                            <th style={{ padding: '7px 12px' }} className="text-end">On Hand</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(warehouses || []).map(w => (
                                            <tr key={w.id}>
                                                <td style={{ padding: '7px 12px', fontWeight: 600 }}>{w.name}</td>
                                                <td style={{ padding: '7px 12px', fontWeight: 700 }} className="text-end">{parseFloat(whMap[w.id] || 0)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Recent Bincard Movements */}
                    <div>
                        <h4 style={{ margin: '0 0 8px', fontSize: 13.5, fontWeight: 700 }}>Recent Bincard Movements</h4>
                        <div style={{ border: '1px solid var(--erp-border)', borderRadius: 6, overflow: 'hidden' }}>
                            <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                                    <tr>
                                        <th style={{ padding: '7px 10px' }}>Date</th>
                                        <th style={{ padding: '7px 10px' }}>Reference</th>
                                        <th style={{ padding: '7px 10px' }}>Warehouse</th>
                                        <th style={{ padding: '7px 10px' }} className="text-end">In (+)</th>
                                        <th style={{ padding: '7px 10px' }} className="text-end">Out (-)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {itemBincards.map((b, i) => (
                                        <tr key={b.id || i}>
                                            <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>{fmtDate(b.date)}</td>
                                            <td style={{ padding: '6px 10px', fontWeight: 600 }}>{b.referenceId || '—'}</td>
                                            <td style={{ padding: '6px 10px' }}>{b.warehouseName || '—'}</td>
                                            <td style={{ padding: '6px 10px', color: '#16a34a', fontWeight: 700 }} className="text-end">{parseFloat(b.quantityIn || 0) > 0 ? `+${b.quantityIn}` : '—'}</td>
                                            <td style={{ padding: '6px 10px', color: 'var(--erp-danger)', fontWeight: 700 }} className="text-end">{parseFloat(b.quantityOut || 0) > 0 ? `-${b.quantityOut}` : '—'}</td>
                                        </tr>
                                    ))}
                                    {itemBincards.length === 0 && (
                                        <tr><td colSpan={5} className="text-center text-muted py-3">No Bincard movements recorded yet.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                        {canDelete && (
                            deleteLocked ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                    <Lock size={13} /> {lockReason}
                                </span>
                            ) : confirmDelete ? (
                                <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                    <span style={{ fontSize: 12, color: 'var(--erp-danger)', fontWeight: 600 }}>Delete item?</span>
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete && onDelete(item.id)}>
                                        Confirm Delete
                                    </button>
                                    <button type="button" className="erp-btn" onClick={() => setConfirmDelete(false)}>Cancel</button>
                                </div>
                            ) : (
                                <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDelete(true)}>
                                    <Trash2 size={14} /> Delete
                                </button>
                            )
                        )}
                    </div>

                    <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="erp-btn" onClick={handlePrintLabel}>
                            <Printer size={14} /> Print Label
                        </button>
                        {!item.isService && canAdd && onAdjust && (
                            <button type="button" className="erp-btn" onClick={() => onAdjust(item)}>
                                <SlidersHorizontal size={14} /> Adjust
                            </button>
                        )}
                        {!item.isService && canAdd && onTransfer && (
                            <button type="button" className="erp-btn" onClick={() => onTransfer(item)}>
                                <ArrowLeftRight size={14} /> Transfer
                            </button>
                        )}
                        {canEdit && onEdit && (
                            <button type="button" className="erp-btn active" onClick={() => onEdit(item)}>
                                <Edit2 size={14} /> Edit
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ItemDetailModal;
