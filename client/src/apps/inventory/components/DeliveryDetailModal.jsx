import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { X, Printer, Lock, Trash2, RotateCcw, ShoppingCart, PackageCheck } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import ZoomableItemImage from './ZoomableItemImage';
import DocumentPrintHeader from './DocumentPrintHeader';
import API_URL from '../config';
import { printElement } from '../../../utils/printUtils';
import { formatERPDate } from '../../../utils/calendarMode';

const DeliveryDetailModal = ({
    delivery,
    onClose,
    onProcessBincard,
    onReturnStandalone,
    onConvertToSale,
    onDelete,
    canAdd = false,
    canEdit = false,
    canDelete = false,
    calendarMode = 'GC'
}) => {
    const [inlineConfirm, setInlineConfirm] = useState(null); // 'return' | 'convert' | 'delete' | null
    const [busy, setBusy] = useState(false);
    const [settings, setSettings] = useState({});
    const waybillRef = useRef(null);

    useEffect(() => {
        if (!delivery) return;
        axios.get(`${API_URL}/settings`).then(r => setSettings(r.data || {})).catch(() => {});
    }, [delivery?.ID]);

    if (!delivery) return null;

    const isStandalone = delivery.Type === 'Standalone';
    const st = delivery.Status || 'Pending';
    const isProcessed = Boolean(delivery.bincardProcessed || delivery.hasBincard || st === 'Processed');
    const canProcess = canAdd && !isProcessed && st !== 'Returned' && st !== 'Sold';
    const canReturnOrConvert = canEdit && isStandalone && st !== 'Returned' && st !== 'Sold';
    const canDeleteNow = canDelete && !isProcessed && !delivery.hasBincard && st !== 'Returned' && st !== 'Sold';

    const fmtDate = (d) => formatERPDate(d, calendarMode);

    const allocsByItem = {};
    for (const a of delivery.bincardAllocations || []) {
        if (!allocsByItem[a.itemId]) allocsByItem[a.itemId] = [];
        allocsByItem[a.itemId].push(a);
    }

    const runAction = async (fn) => {
        setBusy(true);
        try {
            await fn();
            setInlineConfirm(null);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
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
                            Delivery Waybill · {delivery.ID}
                        </h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }}>
                            {isStandalone ? 'Standalone Consignment' : `Sale-Linked (${delivery.SalesId || '—'})`}
                            {` · ${fmtDate(delivery.Date)} · Status: ${st}`}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Printable Body */}
                <div ref={waybillRef} style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }}>
                    <DocumentPrintHeader
                        printOnly
                        settings={settings}
                        title={settings.deliveryHeader || 'Delivery Note'}
                        docId={delivery.ID}
                        subtitle={fmtDate(delivery.Date)}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 116px', gap: 14, paddingBottom: 14, marginBottom: 16, borderBottom: '1px solid var(--erp-border)', fontSize: 12.5, alignItems: 'start' }}>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Customer / Consignee</div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>{delivery.customerName || 'Walk-in'}</div>
                            {delivery.customerTin && <div style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>TIN: {delivery.customerTin}</div>}
                        </div>
                        <div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Fulfillment &amp; References</div>
                            <div style={{ fontWeight: 700 }}>
                                Bincard: <span style={{ color: isProcessed ? '#16a34a' : 'var(--erp-warning)' }}>{isProcessed ? 'Processed' : 'Pending Fulfillment'}</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                {delivery.SalesId ? `Linked Sale: ${delivery.SalesId}` : delivery.convertedSaleId ? `Converted Sale: ${delivery.convertedSaleId}` : 'Consignment'} · By {delivery.userName || '—'}
                            </div>
                        </div>
                        <div className="erp-card" style={{ padding: 6, textAlign: 'center' }}>
                            <QRCodeCanvas value={String(delivery.ID)} size={82} level="M" includeMargin={false} />
                            <div className="tabular-nums" style={{ fontSize: 10, fontWeight: 700, marginTop: 3 }}>{delivery.ID}</div>
                        </div>
                    </div>

                    {/* Items Table */}
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden' }}>
                        <table className="table mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                                <tr>
                                    <th style={{ padding: '9px 12px' }}>Item · SKU</th>
                                    <th style={{ padding: '9px 10px' }} className="text-end">Dispatched Qty</th>
                                    <th style={{ padding: '9px 12px' }}>Allocated Warehouses (Bincard)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(delivery.items || []).map((it, idx) => {
                                    const whAllocs = allocsByItem[it.ItemId] || [];
                                    return (
                                        <tr key={it.Id || idx} style={{ borderBottom: '1px solid var(--erp-border)' }}>
                                            <td style={{ padding: '9px 12px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                                    <ZoomableItemImage src={it.image} alt={it.itemDescription} caption={it.itemDescription} size={34} radius={6} />
                                                    <div>
                                                        <div style={{ fontWeight: 600 }}>{it.itemDescription || it.ItemId}</div>
                                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{it.codeName || it.ItemId}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ padding: '9px 10px', fontWeight: 700 }} className="text-end">
                                                {parseFloat(it.Quantity || 0)} {it.unitName || ''}
                                            </td>
                                            <td style={{ padding: '9px 12px', fontSize: 12 }}>
                                                {whAllocs.length > 0 ? whAllocs.map((a, i) => (
                                                    <div key={i}>
                                                        <strong>{a.warehouseName}</strong>:{' '}
                                                        <span style={{ color: parseFloat(a.quantityIn) > 0 ? '#16a34a' : 'var(--erp-danger)', fontWeight: 700 }}>
                                                            {parseFloat(a.quantityIn) > 0 ? `+${a.quantityIn} (Return In)` : `-${a.quantityOut}`}
                                                        </span>
                                                    </div>
                                                )) : (
                                                    <span style={{ color: 'var(--erp-muted)' }}>Awaiting Bincard allocation</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Inline Confirm Banner (No window.confirm) */}
                {inlineConfirm && (
                    <div style={{ padding: '10px 20px', background: 'var(--erp-accent-tint)', borderTop: '1px solid var(--erp-accent)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                            {inlineConfirm === 'return' && (isProcessed
                                ? 'Return this processed consignment? Exact quantities will be restored to their original warehouse bins with Return In Bincard entries.'
                                : 'Return this consignment and release reserved stock back to available?')}
                            {inlineConfirm === 'convert' && 'Convert this standalone consignment into a Sales Invoice (without double-deducting warehouse stock)?'}
                            {inlineConfirm === 'delete' && 'Permanently delete this unprocessed delivery note?'}
                        </span>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="erp-btn" onClick={() => setInlineConfirm(null)} disabled={busy}>Cancel</button>
                            <button
                                type="button"
                                className="erp-btn active"
                                style={inlineConfirm === 'delete' ? { background: 'var(--erp-danger)', borderColor: 'var(--erp-danger)', color: '#fff' } : undefined}
                                disabled={busy}
                                onClick={() => {
                                    if (inlineConfirm === 'return') runAction(() => onReturnStandalone(delivery.ID));
                                    else if (inlineConfirm === 'convert') runAction(() => onConvertToSale(delivery.ID));
                                    else if (inlineConfirm === 'delete') runAction(() => onDelete(delivery.ID));
                                }}
                            >
                                {busy ? 'Processing...' : 'Confirm'}
                            </button>
                        </div>
                    </div>
                )}

                {/* Footer */}
                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                        {canDeleteNow ? (
                            <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setInlineConfirm('delete')}>
                                <Trash2 size={13} /> Delete Delivery
                            </button>
                        ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                <Lock size={13} /> Locked by Bincard / Status ({st})
                            </span>
                        )}
                    </div>

                    <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="erp-btn" onClick={() => waybillRef.current && printElement(waybillRef.current, `Waybill_${delivery.ID}`)}>
                            <Printer size={13} /> Print Waybill
                        </button>
                        {canReturnOrConvert && (
                            <>
                                <button type="button" className="erp-btn" onClick={() => setInlineConfirm('return')}>
                                    <RotateCcw size={13} /> Return to Inventory
                                </button>
                                <button type="button" className="erp-btn" style={{ color: '#0891b2', borderColor: '#0891b2' }} onClick={() => setInlineConfirm('convert')}>
                                    <ShoppingCart size={13} /> Convert to Sale
                                </button>
                            </>
                        )}
                        {canProcess && onProcessBincard && (
                            <button type="button" className="erp-btn active" onClick={() => onProcessBincard(delivery)}>
                                <PackageCheck size={13} /> Process to Bincard
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DeliveryDetailModal;
