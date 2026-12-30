import React from 'react';
import { X, Edit2, Trash2, Printer, FileDown } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { formatERPDate, useCalendarMode } from '../../../utils/calendarMode';
import { numberToWords } from '../../../utils/numberToWords';
import DocumentPrintHeader from './DocumentPrintHeader';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const SaleDetailsModal = ({
    isOpen,
    onClose,
    sale,
    settings = {},
    paymentMethods = [],
    creditSales = [],
    taxes = [],
    canEdit = false,
    canDelete = false,
    onEdit,
    onDelete,
    onPrint,
    onSavePdf
}) => {
    const [calendarMode] = useCalendarMode();
    if (!isOpen || !sale) return null;

    const subtotal = parseFloat(sale.SubPric) || 0;
    const vat = parseFloat(sale.VAT) || 0;
    const withholding = parseFloat(sale.Withholding) || 0;
    const grandTotal = parseFloat(sale.TotalPrice) || 0;

    // Effective VAT % and live/effective Withholding %
    const vatPct = subtotal > 0 && vat > 0 ? Number(((vat / subtotal) * 100).toFixed(2)) : 0;
    const whTaxRow = (taxes || []).find(t => /withh?olding/i.test(t.name || ''));
    const effectiveWhPct = subtotal > 0 && withholding > 0
        ? Number(((withholding / subtotal) * 100).toFixed(2))
        : (whTaxRow ? parseFloat(whTaxRow.amount) : 0);

    // Payment / Credit status
    const cr = (creditSales || []).find(c => String(c.SalesId) === String(sale.ID));
    const remaining = cr ? (parseFloat(cr.RemainingAmount) || 0) : 0;
    const amountPaid = cr ? (parseFloat(cr.AmountPaid) || 0) : grandTotal;
    const payStatus = cr && remaining > 0.009 ? (amountPaid > 0.009 ? 'Partial' : 'Credit') : 'Paid';

    const pmObj = (paymentMethods || []).find(pm => String(pm.id) === String(sale.PaymentMethodId));
    const pmName = sale.paymentMethodName || pmObj?.name || (payStatus === 'Credit' ? 'Account Receivable' : 'Cash');

    const displayDate = sale.Date ? formatERPDate(sale.Date, calendarMode, '') : '';

    const sourceLabel = (() => {
        const t = String(sale.TranId || '').trim();
        if (!t) return 'Direct Sale';
        const up = t.toUpperCase();
        if (up.startsWith('DEL-')) return `Delivery: ${t}`;
        if (up.startsWith('ORD-') || up.startsWith('SO-')) return `Order: ${t}`;
        if (up.startsWith('PRF-')) return `Proforma: ${t}`;
        if (up.startsWith('RSV-')) return `Reservation: ${t}`;
        return `Ref: ${t}`;
    })();

    const staffName = sale.userFullName || sale.userName || '—';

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
                {/* Dark Teal Header matching screenshot (hidden on print in favor of full-width DocumentPrintHeader) */}
                <div className="no-print" style={{ padding: '14px 22px', background: '#1a3a3f', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#ffffff', fontFamily: 'var(--font-heading)' }}>
                            {settings.salesHeader || 'Tax Invoice'} · {sale.ID}
                        </h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2 }} className="tabular-nums">
                            {sale.FsNumber ? `FS-${sale.FsNumber}` : 'No FS #'}
                            {displayDate ? ` · ${displayDate}` : ''}
                            {` · ${sourceLabel}`}
                        </div>
                    </div>
                    <button
                        type="button"
                        className="no-print"
                        onClick={onClose}
                        style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.85)', cursor: 'pointer', padding: 4 }}
                        aria-label="Close"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', background: 'var(--erp-card)', color: 'var(--erp-text)' }}>
                    {/* Print-Only Full-Width Letterhead / Company Header */}
                    <DocumentPrintHeader
                        printOnly
                        settings={settings}
                        title={settings.salesHeader || 'Tax Invoice'}
                        docId={sale.ID}
                        subtitle={`${sale.FsNumber ? `FS-${sale.FsNumber} · ` : ''}${displayDate}`}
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
                            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{sale.customerName || 'Walk-in Customer'}</div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginTop: 2 }}>
                                {sale.customerTin ? `TIN ${sale.customerTin}` : (sale.customerPhone || '—')}
                            </div>
                        </div>

                        <div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>Settlement</div>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: payStatus === 'Paid' ? 'var(--erp-text)' : payStatus === 'Partial' ? 'var(--erp-warning)' : 'var(--erp-danger)' }}>
                                {payStatus} · {pmName}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginTop: 2 }}>
                                Paid ETB {fmtETB(amountPaid)}
                                {sale.BankReferenc ? ` · ${sale.BankReferenc}` : ''}
                                {remaining > 0.009 ? ` · Due ETB ${fmtETB(remaining)}` : ''}
                            </div>
                        </div>

                        <div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>References &amp; Staff</div>
                            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{sourceLabel}</div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginTop: 2 }}>
                                {sale.RefNumber ? `Ref ${sale.RefNumber} · ` : ''}By {staffName}
                            </div>
                        </div>
                    </div>

                    {/* Clean Bordered Line Items Card */}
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
                                {(sale.items || []).map((item, idx) => (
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
                                {Array.from({ length: Math.max(0, 4 - (sale.items || []).length) }).map((_, emptyIdx) => (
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

                    {/* Bottom Summary Row: QR + Amount in Words on left, Totals locked on right */}
                    <div className="print-summary-row" style={{ display: 'flex', flexWrap: 'nowrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 0', minWidth: 0 }}>
                            <div style={{ background: '#ffffff', padding: 5, borderRadius: 6, border: '1px solid var(--erp-border)', flexShrink: 0 }}>
                                <QRCodeCanvas value={`SALE_${sale.ID}`} size={58} />
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', lineHeight: 1.4 }}>
                                <div style={{ fontWeight: 600, color: 'var(--erp-text)', marginBottom: 2 }}>Amount in Words</div>
                                <div>{grandTotal > 0 ? numberToWords(grandTotal) : 'Zero Birr'}</div>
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
                            {withholding > 0 && (
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', fontSize: 13, color: 'var(--erp-danger)' }}>
                                    <span>Withholding ({effectiveWhPct}%)</span>
                                    <strong>-ETB {fmtETB(withholding)}</strong>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--erp-border)', marginTop: 8, paddingTop: 10 }}>
                                <span style={{ fontSize: 15, fontWeight: 700 }}>Grand Total</span>
                                <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(grandTotal)}</span>
                            </div>
                        </div>
                    </div>

                    {/* Print-Only Formal Invoice Signature Row */}
                    <div className="print-only-flex" style={{ justifyContent: 'space-between', gap: 24, marginTop: 36, paddingTop: 12, fontSize: 12, color: '#334155' }}>
                        <div style={{ flex: 1 }}>
                            <div style={{ borderTop: '1px solid #64748b', paddingTop: 6 }}>Prepared By: <strong>{staffName}</strong></div>
                        </div>
                        <div style={{ flex: 1 }}>
                            <div style={{ borderTop: '1px solid #64748b', paddingTop: 6 }}>Approved By</div>
                        </div>
                        <div style={{ flex: 1 }}>
                            <div style={{ borderTop: '1px solid #64748b', paddingTop: 6 }}>Customer Signature</div>
                        </div>
                    </div>
                </div>

                {/* Clean Footer Bar matching screenshot */}
                <div
                    className="no-print"
                    style={{
                        padding: '12px 22px',
                        borderTop: '1px solid var(--erp-border)',
                        background: 'var(--erp-card-alt)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexShrink: 0
                    }}
                >
                    <div>
                        {canDelete && (
                            <button
                                type="button"
                                className="erp-btn"
                                style={{ color: 'var(--erp-danger)', borderColor: 'rgba(220,53,69,0.3)' }}
                                onClick={() => onDelete(sale.ID)}
                            >
                                <Trash2 size={14} /> Delete
                            </button>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {canEdit && (
                            <button type="button" className="erp-btn" style={{ padding: '7px 14px' }} onClick={() => onEdit(sale.ID)}>
                                <Edit2 size={14} /> Edit Sale
                            </button>
                        )}
                        <button type="button" className="erp-btn" style={{ padding: '7px 14px' }} onClick={onSavePdf}>
                            <FileDown size={14} /> Save PDF
                        </button>
                        <button type="button" className="erp-btn active" style={{ padding: '7px 16px' }} onClick={onPrint}>
                            <Printer size={14} /> Print Invoice
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SaleDetailsModal;
