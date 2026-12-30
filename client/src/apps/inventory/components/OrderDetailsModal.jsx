import React from 'react';
import { X, Edit2, Trash2, Printer, CheckCircle, Clock, XCircle, ArrowRight } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { formatERPDate, useCalendarMode } from '../../../utils/calendarMode';
import { numberToWords } from '../../../utils/numberToWords';
import DocumentPrintHeader from './DocumentPrintHeader';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const OrderDetailsModal = ({
    isOpen,
    onClose,
    order,
    settings = {},
    canEdit = false,
    canDelete = false,
    canAdd = false,
    onEdit,
    onDelete,
    onPrint,
    onStatusUpdate,
    onConvertToSale
}) => {
    const [calendarMode] = useCalendarMode();
    if (!isOpen || !order) return null;

    const subtotal = parseFloat(order.SubPric) || 0;
    const vat = parseFloat(order.VAT) || 0;
    const grandTotal = parseFloat(order.TotalPrice) || 0;
    const vatPct = subtotal > 0 && vat > 0 ? Number(((vat / subtotal) * 100).toFixed(2)) : 0;

    const displayDate = order.Date ? formatERPDate(order.Date, calendarMode, '') : '';

    const status = order.Status || 'Pending';
    const isConfirmed = status === 'Confirmed';
    const isCancelled = status === 'Cancelled';
    const isCompleted = status === 'Completed';

    const statusColor = status === 'Completed'
        ? 'var(--erp-success)'
        : status === 'Confirmed'
            ? 'var(--erp-accent-dk)'
            : status === 'Cancelled'
                ? 'var(--erp-danger)'
                : 'var(--erp-warning)';

    return (
        <div className="modal-overlay" style={{ zIndex: 1150 }}>
            <div
                className="modal-content print-area erp-card"
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw',
                    maxWidth: '860px',
                    maxHeight: '92vh',
                    padding: 0,
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden'
                }}
            >
                {/* Solid #1a3a3f Header */}
                <div className="no-print" style={{ padding: '14px 22px', background: '#1a3a3f', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#ffffff', fontFamily: 'var(--font-heading)' }}>
                            {settings.orderHeader || 'Sales Order'} · {order.ID}
                        </h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }} className="tabular-nums">
                            {displayDate} · Status: {status}
                        </div>
                    </div>
                    <button type="button" className="no-print" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.85)', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', background: 'var(--erp-card)', color: 'var(--erp-text)' }}>
                    <DocumentPrintHeader
                        printOnly
                        settings={settings}
                        title={settings.orderHeader || 'Sales Order'}
                        docId={order.ID}
                        subtitle={displayDate}
                    />

                    {/* 3-Column Metadata Strip */}
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                            gap: 16,
                            paddingBottom: 16,
                            marginBottom: 18,
                            borderBottom: '1px solid var(--erp-border)'
                        }}
                        className="tabular-nums"
                    >
                        <div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>Customer</div>
                            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{order.customerName || 'Walk-in Customer'}</div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginTop: 2 }}>
                                {order.customerTin ? `TIN ${order.customerTin}` : '—'}
                            </div>
                        </div>

                        <div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>Order Status</div>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: statusColor }}>{status}</div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginTop: 2 }}>
                                {isConfirmed ? 'Ready to finalize into Sale' : isCompleted ? 'Converted to Sale' : 'Pending confirmation'}
                            </div>
                        </div>

                        <div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>Order Info &amp; Staff</div>
                            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{order.ID}</div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginTop: 2 }}>
                                By {order.userName || 'System'}
                            </div>
                        </div>
                    </div>

                    {/* Workflow Status Controls (Non-printing) */}
                    <div
                        className="no-print"
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '10px 14px',
                            marginBottom: 16,
                            borderRadius: 8,
                            background: 'var(--erp-card-alt)',
                            border: '1px solid var(--erp-border)'
                        }}
                    >
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--erp-muted)', marginRight: 4 }}>Update Status:</span>
                            {[
                                { s: 'Pending', icon: <Clock size={12} /> },
                                { s: 'Confirmed', icon: <CheckCircle size={12} /> },
                                { s: 'Cancelled', icon: <XCircle size={12} /> }
                            ].map(item => {
                                const isCurrent = status === item.s;
                                const isDisabled = (isCancelled || isCompleted) || (isConfirmed && (item.s === 'Cancelled' || item.s === 'Pending')) || (isConfirmed && item.s === 'Confirmed');
                                return (
                                    <button
                                        key={item.s}
                                        type="button"
                                        disabled={(isDisabled && !isCurrent) || !canEdit}
                                        onClick={() => !isDisabled && canEdit && onStatusUpdate(order.ID, item.s)}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            padding: '5px 11px',
                                            borderRadius: 5,
                                            fontSize: 12,
                                            fontWeight: 700,
                                            cursor: (isDisabled && !isCurrent) || !canEdit ? 'not-allowed' : 'pointer',
                                            opacity: (isDisabled && !isCurrent) || !canEdit ? 0.5 : 1,
                                            border: `1px solid ${isCurrent ? '#46b0bc' : 'var(--erp-border)'}`,
                                            background: isCurrent ? '#62c9d5' : 'var(--erp-card)',
                                            color: isCurrent ? '#0f172a' : 'var(--erp-text)'
                                        }}
                                    >
                                        {item.icon} {item.s}
                                    </button>
                                );
                            })}
                        </div>

                        {status.toLowerCase() === 'confirmed' && canAdd && (
                            <button
                                type="button"
                                onClick={() => onConvertToSale(order)}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '6px 14px',
                                    borderRadius: 6,
                                    border: '1px solid #46b0bc',
                                    background: '#62c9d5',
                                    color: '#0f172a',
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                }}
                            >
                                Finalize as Sale <ArrowRight size={14} />
                            </button>
                        )}
                    </div>

                    {/* Line Items Card */}
                    <div className="print-invoice-wrap" style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 20 }}>
                        <table className="table mb-0 tabular-nums print-invoice-table" style={{ width: '100%', fontSize: 13, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 12, color: 'var(--erp-muted)' }}>
                                <tr>
                                    <th style={{ padding: '10px 10px', fontWeight: 600, width: 38 }} className="text-center">#</th>
                                    <th style={{ padding: '10px 14px', fontWeight: 600 }}>Item</th>
                                    <th style={{ padding: '10px 14px', fontWeight: 600 }} className="text-end">Qty</th>
                                    <th style={{ padding: '10px 14px', fontWeight: 600 }} className="text-end">Unit Price</th>
                                    <th style={{ padding: '10px 14px', fontWeight: 600 }} className="text-end">Line Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(order.items || []).map((item, idx) => (
                                    <tr key={idx} style={{ borderBottom: '1px solid var(--erp-border)' }}>
                                        <td style={{ padding: '12px 10px', color: 'var(--erp-muted)' }} className="text-center">{idx + 1}</td>
                                        <td style={{ padding: '12px 14px' }}>
                                            <div style={{ fontWeight: 700 }}>{item.itemDescription || '—'}</div>
                                            {parseFloat(item.Discount) > 0 && (
                                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginTop: 2 }}>
                                                    Disc {item.Discount}%
                                                </div>
                                            )}
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }} className="text-end">
                                            {Number(item.Quantity || 0).toLocaleString()} {item.unitName || ''}
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }} className="text-end">
                                            ETB {fmtETB(item.Price)}
                                        </td>
                                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', fontWeight: 700 }} className="text-end">
                                            ETB {fmtETB(item.TotalPrice)}
                                        </td>
                                    </tr>
                                ))}
                                {Array.from({ length: Math.max(0, 4 - (order.items || []).length) }).map((_, emptyIdx) => (
                                    <tr key={`empty-${emptyIdx}`} className="print-only-row" style={{ borderBottom: '1px solid var(--erp-border)', height: 36 }}>
                                        <td style={{ padding: '10px' }}>&nbsp;</td>
                                        <td style={{ padding: '10px 14px' }}>&nbsp;</td>
                                        <td style={{ padding: '10px 14px' }}>&nbsp;</td>
                                        <td style={{ padding: '10px 14px' }}>&nbsp;</td>
                                        <td style={{ padding: '10px 14px' }}>&nbsp;</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* QR + Totals */}
                    <div className="print-summary-row" style={{ display: 'flex', flexWrap: 'nowrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 0', minWidth: 0 }}>
                            <div style={{ background: '#ffffff', padding: 5, borderRadius: 6, border: '1px solid var(--erp-border)', flexShrink: 0 }}>
                                <QRCodeCanvas value={`ORDER_${order.ID}`} size={58} />
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', lineHeight: 1.4 }}>
                                <div style={{ fontWeight: 600, color: 'var(--erp-text)', marginBottom: 2 }}>Amount in Words</div>
                                <div>{grandTotal > 0 ? numberToWords(grandTotal, 'ETB') : 'Zero Birr'}</div>
                            </div>
                        </div>

                        <div style={{ width: 280, minWidth: 250, flexShrink: 0, marginLeft: 'auto' }} className="tabular-nums print-totals-box">
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13 }}>
                                <span style={{ color: 'var(--erp-muted)' }}>Subtotal</span>
                                <strong>ETB {fmtETB(subtotal)}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13 }}>
                                <span style={{ color: 'var(--erp-muted)' }}>VAT{vatPct > 0 ? ` (${vatPct}%)` : ''}</span>
                                <strong>ETB {fmtETB(vat)}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--erp-border)', marginTop: 8, paddingTop: 10 }}>
                                <span style={{ fontSize: 15, fontWeight: 700 }}>Order Total</span>
                                <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(grandTotal)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Warm Footer Bar */}
                <div
                    className="no-print"
                    style={{
                        padding: '12px 22px',
                        borderTop: '1px solid var(--erp-border)',
                        background: 'var(--erp-canvas)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexShrink: 0
                    }}
                >
                    <div>
                        {canDelete && (
                            <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)', color: 'var(--erp-danger)', borderColor: 'rgba(220,53,69,0.3)' }} onClick={() => onDelete(order.ID)}>
                                <Trash2 size={14} /> Delete
                            </button>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {canEdit && (
                            <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)', padding: '7px 14px' }} onClick={() => onEdit(order.ID)}>
                                <Edit2 size={14} /> Edit Order
                            </button>
                        )}
                        <button type="button" style={{ background: '#62c9d5', color: '#0f172a', border: '1px solid #46b0bc', borderRadius: 6, padding: '7px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={onPrint}>
                            <Printer size={14} /> Print Order
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OrderDetailsModal;
