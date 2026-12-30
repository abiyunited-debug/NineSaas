import React, { useState } from 'react';
import { X, Printer, Edit2, Trash2, Lock } from 'lucide-react';
import { formatERPDate } from '../../../utils/calendarMode';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PurchaseVoucherModal = ({
    purchase,
    onClose,
    onEdit,
    onDelete,
    onPrint,
    canEdit = false,
    canDelete = false,
    calendarMode = 'GC'
}) => {
    const [confirmDelete, setConfirmDelete] = useState(false);

    if (!purchase) return null;

    const isProcessed = purchase.status === 'Processed';
    const sub = parseFloat(purchase.SubPric || 0);
    const vat = parseFloat(purchase.VAT || 0);
    const wht = parseFloat(purchase.Withholding || 0);
    const total = parseFloat(purchase.TotalPrice || 0);
    const paid = parseFloat(purchase.AmountPaid || 0);
    const vatPct = sub > 0 ? Math.round((vat / sub) * 1000) / 10 : 0;
    const whtPct = sub > 0 ? Math.round((wht / sub) * 1000) / 10 : 0;

    const fmtDate = (d) => formatERPDate(d, calendarMode);

    const payStatus = paid >= total - 0.01 ? 'Paid' : paid > 0.01 ? 'Partial' : 'Credit (AP)';

    return (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
            <div
                onClick={e => e.stopPropagation()}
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
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#fff' }}>
                            Purchase Voucher · {purchase.ID}
                        </h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }}>
                            {purchase.FsNumber ? `FS: ${purchase.FsNumber}` : 'No FS #'}
                            {purchase.MRC ? ` · MRC: ${purchase.MRC}` : ''}
                            {` · ${fmtDate(purchase.Date)}`}
                            {purchase.SourceRefId ? ` · ${purchase.SourceType || 'Source'}: ${purchase.SourceRefId}` : ''}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }}>
                    {isProcessed && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', marginBottom: 14, borderRadius: 6, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)', fontSize: 12, color: 'var(--erp-muted)' }}>
                            <Lock size={14} />
                            <span><strong style={{ color: 'var(--erp-text)' }}>Processed to Bincard</strong> — locked from edit &amp; delete to preserve inventory stock integrity.</span>
                        </div>
                    )}

                    {/* 3-Column Meta Strip */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14, paddingBottom: 14, marginBottom: 16, borderBottom: '1px solid var(--erp-border)', fontSize: 12.5 }}>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginBottom: 2 }}>Vendor</div>
                            <div style={{ fontWeight: 700 }}>{purchase.vendorName || 'Direct Supplier'}</div>
                            <div style={{ color: 'var(--erp-muted)', fontSize: 11.5 }}>TIN {purchase.vendorTin || '—'}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginBottom: 2 }}>Settlement</div>
                            <div style={{ fontWeight: 700 }}>{payStatus} · {purchase.paymentMethodName || 'AP Credit'}</div>
                            <div className="tabular-nums" style={{ color: 'var(--erp-muted)', fontSize: 11.5 }}>
                                Paid ETB {fmtETB(paid)}{purchase.BankReferenc ? ` · ${purchase.BankReferenc}` : ''}
                            </div>
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginBottom: 2 }}>References &amp; Staff</div>
                            <div style={{ fontWeight: 700 }}>
                                {purchase.SourceType || 'Direct'}{purchase.SourceRefId ? `: ${purchase.SourceRefId}` : ''}
                            </div>
                            <div style={{ color: 'var(--erp-muted)', fontSize: 11.5 }}>
                                {purchase.RefNumber ? `Ref ${purchase.RefNumber} · ` : ''}By {purchase.userName || '—'}
                            </div>
                        </div>
                    </div>

                    {/* Items Table */}
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 16 }}>
                        <table className="table mb-0 tabular-nums" style={{ fontSize: 13, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                <tr>
                                    <th style={{ padding: '10px 14px' }}>Item</th>
                                    <th style={{ padding: '10px 12px' }} className="text-end">Qty</th>
                                    <th style={{ padding: '10px 12px' }} className="text-end">Unit Cost</th>
                                    <th style={{ padding: '10px 12px' }} className="text-end">Input VAT</th>
                                    <th style={{ padding: '10px 14px' }} className="text-end">Line Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(purchase.items || []).map((it, idx) => {
                                    const qty = parseFloat(it.Quantity || 0);
                                    const price = parseFloat(it.Price || 0);
                                    const lineVat = parseFloat(it.VAT || 0);
                                    const lineSub = qty * price;
                                    const linePct = lineSub > 0 ? Math.round((lineVat / lineSub) * 1000) / 10 : 0;
                                    return (
                                        <tr key={it.Id || idx} style={{ borderBottom: '1px solid var(--erp-border)' }}>
                                            <td style={{ padding: '10px 14px' }}>
                                                <div style={{ fontWeight: 700 }}>{it.itemDescription || '—'}</div>
                                            </td>
                                            <td style={{ padding: '10px 12px' }} className="text-end">{qty}</td>
                                            <td style={{ padding: '10px 12px' }} className="text-end">ETB {fmtETB(price)}</td>
                                            <td style={{ padding: '10px 12px' }} className="text-end">
                                                ETB {fmtETB(lineVat)}
                                                <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>({linePct}%)</div>
                                            </td>
                                            <td style={{ padding: '10px 14px', fontWeight: 700 }} className="text-end">
                                                ETB {fmtETB(it.TotalPrice || (lineSub + lineVat))}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Totals */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <div style={{ width: 320, fontSize: 13 }} className="tabular-nums">
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0' }}>
                                <span style={{ color: 'var(--erp-muted)' }}>Subtotal</span>
                                <span style={{ fontWeight: 600 }}>ETB {fmtETB(sub)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0' }}>
                                <span style={{ color: 'var(--erp-muted)' }}>Input VAT ({vatPct}%)</span>
                                <span style={{ fontWeight: 600 }}>ETB {fmtETB(vat)}</span>
                            </div>
                            {wht > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', color: 'var(--erp-danger)' }}>
                                    <span>Withholding ({whtPct}%)</span>
                                    <span style={{ fontWeight: 600 }}>-ETB {fmtETB(wht)}</span>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0 4px', marginTop: 4, borderTop: '1px solid var(--erp-border)', fontSize: 16, fontWeight: 800 }}>
                                <span>Grand Total</span>
                                <span style={{ color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(total)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                        {!isProcessed && canDelete && (
                            confirmDelete ? (
                                <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                    <span style={{ fontSize: 12, color: 'var(--erp-danger)', fontWeight: 600 }}>Delete this purchase?</span>
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete && onDelete(purchase.ID)}>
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

                    <div style={{ display: 'inline-flex', gap: 8 }}>
                        {!isProcessed && canEdit && (
                            <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)' }} onClick={() => onEdit && onEdit(purchase)}>
                                <Edit2 size={14} /> Edit Purchase
                            </button>
                        )}
                        <button type="button" className="erp-btn active" onClick={() => onPrint && onPrint(purchase)}>
                            <Printer size={14} /> Print Voucher
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PurchaseVoucherModal;
