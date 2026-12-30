import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Scan, Settings2 } from 'lucide-react';
import SearchableSelect from '../../../components/SearchableSelect';
import { numberToWords } from '../../../utils/numberToWords';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const detectSourcePrefix = (tranId) => {
    const t = String(tranId || '').toUpperCase();
    if (t.startsWith('SO-') || t.startsWith('ORD-')) return 'SO-';
    if (t.startsWith('PRF-')) return 'PRF-';
    if (t.startsWith('DEL-')) return 'DEL-';
    if (t.startsWith('RSV-')) return 'RSV-';
    return 'Direct';
};

const NewSaleModal = ({
    isOpen,
    onClose,
    isEditing,
    isSaving,
    saleFormData,
    setSaleFormData,
    customers = [],
    customerBalances = [],
    items = [],
    paymentMethods = [],
    getEffectiveAvailable,
    isSourced = false,
    applyWithholding,
    setApplyWithholding,
    taxes = [],
    markAsCredit,
    setMarkAsCredit,
    onItemChange,
    onAddItem,
    onRemoveItem,
    onUpdateTotals,
    onSubmit,
    onOpenPMModal,
    onOpenScanner
}) => {
    const [sourceType, setSourceType] = useState(() => detectSourcePrefix(saleFormData?.TranId));
    const [settlementMode, setSettlementMode] = useState('full'); // 'full' | 'partial' | 'credit'

    const grandTotal = parseFloat(saleFormData?.TotalPrice) || 0;
    const subtotalNum = parseFloat(saleFormData?.SubPric) || 0;
    const vatNum = parseFloat(saleFormData?.VAT) || 0;
    const whNum = parseFloat(saleFormData?.Withholding) || 0;
    const amountPaid = parseFloat(saleFormData?.AmountPaid) || 0;

    // Live withholding rate from the taxes table
    const whTaxObj = useMemo(
        () => (taxes || []).find(t => /withh?olding/i.test(t.name || '')),
        [taxes]
    );
    const liveWhRate = whTaxObj ? (parseFloat(whTaxObj.amount) || 0) : 0;
    const effectiveVatPct = subtotalNum > 0 && vatNum > 0
        ? Number(((vatNum / subtotalNum) * 100).toFixed(2))
        : (() => {
            const rates = [...new Set((saleFormData?.items || []).filter(i => i.ItemId).map(i => parseFloat(i.taxPercentage) || 0))];
            return rates.length === 1 ? rates[0] : 0;
        })();

    useEffect(() => {
        if (!isOpen) return;
        setSourceType(detectSourcePrefix(saleFormData?.TranId));
        if (markAsCredit || (!isEditing && amountPaid === 0 && grandTotal > 0 && !saleFormData?.PaymentMethodId)) {
            setSettlementMode('credit');
        } else if (amountPaid > 0 && Math.abs(amountPaid - grandTotal) > 0.01) {
            setSettlementMode('partial');
        } else {
            setSettlementMode('full');
        }
    }, [isOpen, isEditing]);

    useEffect(() => {
        if (!isOpen) return;
        if (settlementMode === 'full') {
            if (Math.abs((parseFloat(saleFormData?.AmountPaid) || 0) - grandTotal) > 0.009) {
                setSaleFormData(prev => ({ ...prev, AmountPaid: grandTotal.toFixed(2) }));
            }
            if (markAsCredit) setMarkAsCredit(false);
        } else if (settlementMode === 'credit') {
            if ((parseFloat(saleFormData?.AmountPaid) || 0) !== 0) {
                setSaleFormData(prev => ({ ...prev, AmountPaid: 0, PaymentMethodId: '' }));
            }
            if (!markAsCredit) setMarkAsCredit(true);
        }
    }, [settlementMode, grandTotal, isOpen]);

    const selectedCustomer = useMemo(
        () => customers.find(c => String(c.id) === String(saleFormData?.CustomerId)),
        [customers, saleFormData?.CustomerId]
    );
    const selectedBalance = useMemo(
        () => customerBalances.find(b => String(b.customerId || b.CustomerId || b.id) === String(saleFormData?.CustomerId)),
        [customerBalances, saleFormData?.CustomerId]
    );

    const customerOptions = useMemo(() => customers.map(c => ({
        value: String(c.id),
        label: `${c.name}${c.tin ? ` (${c.tin})` : ''}`,
        searchText: `${c.name} ${c.phone1 || ''} ${c.tin || ''} ${c.id}`
    })), [customers]);

    const itemOptions = useMemo(() => items.map(it => {
        const avail = getEffectiveAvailable ? getEffectiveAvailable(it.id) : 0;
        return {
            value: String(it.id),
            label: `${it.description}${it.isService ? ' [SERVICE]' : ''}`,
            searchText: `${it.description} ${it.id} ${it.codeName || ''} ${avail}`
        };
    }), [items, getEffectiveAvailable]);

    if (!isOpen) return null;

    const handleSourceChange = (nextSrc) => {
        setSourceType(nextSrc);
        if (nextSrc === 'Direct') {
            setSaleFormData(prev => ({ ...prev, TranId: '' }));
        } else if (!String(saleFormData.TranId || '').toUpperCase().startsWith(nextSrc)) {
            setSaleFormData(prev => ({ ...prev, TranId: nextSrc }));
        }
    };

    const handleModeSwitch = (mode) => {
        setSettlementMode(mode);
        if (mode === 'full') {
            setMarkAsCredit(false);
            setSaleFormData(prev => ({ ...prev, AmountPaid: (parseFloat(prev.TotalPrice) || 0).toFixed(2) }));
        } else if (mode === 'credit') {
            setMarkAsCredit(true);
            setSaleFormData(prev => ({ ...prev, AmountPaid: 0, PaymentMethodId: '' }));
        } else {
            const cur = parseFloat(saleFormData.AmountPaid) || 0;
            setMarkAsCredit(cur < grandTotal);
        }
    };

    const diff = grandTotal - amountPaid;

    return (
        <div className="modal-overlay" style={{ zIndex: 1100 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw',
                    maxWidth: '1040px',
                    maxHeight: '92vh',
                    background: 'var(--erp-card)',
                    color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)',
                    borderRadius: 10,
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden'
                }}
            >
                {/* Solid #1a3a3f Header */}
                <div style={{ padding: '14px 22px', background: '#1a3a3f', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                    <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: '#ffffff', fontFamily: 'var(--font-heading)' }}>
                        {isEditing ? 'Edit Sale' : 'New Sale'}{saleFormData.TranId ? ` — ${saleFormData.TranId}` : ''}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.85)', cursor: 'pointer', padding: 4 }}>
                        <X size={19} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                    {/* Clean White/Slate Main Body */}
                    <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px', background: 'var(--erp-card)' }}>
                        {/* Row 1: Customer, Billing Date, Machine FS # */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 14, marginBottom: 14 }}>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--erp-text)', display: 'block', marginBottom: 5 }}>Customer</label>
                                <SearchableSelect
                                    options={customerOptions}
                                    value={String(saleFormData.CustomerId || '')}
                                    onChange={(val) => setSaleFormData(prev => ({ ...prev, CustomerId: val }))}
                                    placeholder="Select Customer..."
                                />
                                {selectedCustomer && (
                                    <div className="tabular-nums" style={{ fontSize: 11.5, marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                        <span style={{ color: 'var(--erp-muted)' }}>TIN: {selectedCustomer.tin || '—'}</span>
                                        <span style={{ color: 'var(--erp-muted)' }}>·</span>
                                        <span style={{ color: '#16a34a', fontWeight: 700 }}>Wallet: ETB {fmtETB(selectedBalance?.walletBalance || 0)}</span>
                                        <span style={{ color: 'var(--erp-muted)' }}>·</span>
                                        <span style={{ color: '#d97706', fontWeight: 700 }}>Open Credit: ETB {fmtETB(selectedBalance?.creditBalance || 0)}</span>
                                    </div>
                                )}
                            </div>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--erp-text)', display: 'block', marginBottom: 5 }}>Billing Date</label>
                                <input
                                    type="date"
                                    className="erp-input"
                                    style={{ width: '100%', padding: '8px 11px', fontSize: 13, background: 'var(--erp-card)' }}
                                    value={saleFormData.Date || ''}
                                    onChange={e => setSaleFormData(prev => ({ ...prev, Date: e.target.value }))}
                                    required
                                />
                            </div>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--erp-text)', display: 'block', marginBottom: 5 }}>Machine FS #</label>
                                <input
                                    type="text"
                                    className="erp-input"
                                    style={{ width: '100%', padding: '8px 11px', fontSize: 13, background: 'var(--erp-card)' }}
                                    placeholder="FS-009473"
                                    value={saleFormData.FsNumber || ''}
                                    onChange={e => setSaleFormData(prev => ({ ...prev, FsNumber: e.target.value }))}
                                />
                            </div>
                        </div>

                        {/* Row 2: Reference ID + Reference */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 14, marginBottom: 18 }}>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--erp-text)', display: 'block', marginBottom: 5 }}>
                                    Reference ID <span style={{ fontWeight: 400, color: 'var(--erp-muted)' }}>(Sales Order, Proforma, Delivery, or Reservation)</span>
                                </label>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <select className="erp-select" style={{ width: 150, padding: '8px 10px', fontSize: 13, background: 'var(--erp-card)' }} value={sourceType} onChange={e => handleSourceChange(e.target.value)}>
                                        <option value="Direct">Direct Sale</option>
                                        <option value="SO-">Sales Order (SO-)</option>
                                        <option value="PRF-">Proforma (PRF-)</option>
                                        <option value="DEL-">Delivery (DEL-)</option>
                                        <option value="RSV-">Reservation (RSV-)</option>
                                    </select>
                                    <input
                                        type="text"
                                        className="erp-input"
                                        style={{ flex: 1, padding: '8px 11px', fontSize: 13, background: sourceType === 'Direct' ? 'var(--erp-card-alt)' : 'var(--erp-card)' }}
                                        placeholder={sourceType === 'Direct' ? 'None (Direct sale)' : `${sourceType}0001`}
                                        value={saleFormData.TranId || ''}
                                        onChange={e => setSaleFormData(prev => ({ ...prev, TranId: e.target.value }))}
                                    />
                                </div>
                            </div>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--erp-text)', display: 'block', marginBottom: 5 }}>
                                    Reference <span style={{ fontWeight: 400, color: 'var(--erp-muted)' }}>(PO # / Internal Ref)</span>
                                </label>
                                <input
                                    type="text"
                                    className="erp-input"
                                    style={{ width: '100%', padding: '8px 11px', fontSize: 13, background: 'var(--erp-card)' }}
                                    placeholder="Customer PO # / Department / Note"
                                    value={saleFormData.RefNumber || ''}
                                    onChange={e => setSaleFormData(prev => ({ ...prev, RefNumber: e.target.value }))}
                                />
                            </div>
                        </div>

                        {/* Line Items Header */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--erp-text)' }}>
                                Line Items ({saleFormData.items?.length || 0})
                            </span>
                            <div style={{ display: 'flex', gap: 8 }}>
                                {onOpenScanner && (
                                    <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)', padding: '6px 12px' }} onClick={onOpenScanner}>
                                        <Scan size={13} color="var(--erp-accent-dk)" /> Quick Scan SKU
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={onAddItem}
                                    style={{
                                        background: 'var(--erp-accent-tint)',
                                        color: 'var(--erp-accent-dk)',
                                        border: '1px solid var(--erp-accent)',
                                        borderRadius: 6,
                                        padding: '6px 13px',
                                        fontSize: 12.5,
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5
                                    }}
                                >
                                    <Plus size={14} /> Add Line
                                </button>
                            </div>
                        </div>

                        {/* Clean Bordered Line Items Box */}
                        <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'visible', background: 'var(--erp-card)' }}>
                            <table className="table mb-0 tabular-nums" style={{ width: '100%', fontSize: 13, color: 'var(--erp-text)' }}>
                                <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 12, color: 'var(--erp-muted)' }}>
                                    <tr>
                                        <th style={{ width: '43%', padding: '10px 14px', fontWeight: 600 }}>Item &amp; Availability</th>
                                        <th style={{ width: '11%', padding: '10px 8px', fontWeight: 600 }} className="text-center">Qty</th>
                                        <th style={{ width: '16%', padding: '10px 8px', fontWeight: 600 }} className="text-end">Unit Price</th>
                                        <th style={{ width: '10%', padding: '10px 8px', fontWeight: 600 }} className="text-center">Disc %</th>
                                        <th style={{ width: '16%', padding: '10px 14px', fontWeight: 600 }} className="text-end">Line Total</th>
                                        <th style={{ width: '4%', padding: '10px 8px' }}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(saleFormData.items || []).map((row, idx) => {
                                        const masterItem = items.find(it => String(it.id) === String(row.ItemId));
                                        const effAvail = row.ItemId && getEffectiveAvailable ? getEffectiveAvailable(row.ItemId) : 0;
                                        const isOverStock = !isSourced && row.ItemId && !row.isService && (parseFloat(row.Quantity) || 0) > effAvail + 1e-6;
                                        const lineVatTotal = (parseFloat(row.VAT) || 0) * (parseFloat(row.Quantity) || 0);
                                        return (
                                            <tr key={idx} style={{ borderBottom: idx < (saleFormData.items?.length || 0) - 1 ? '1px solid var(--erp-border)' : 'none' }}>
                                                <td style={{ padding: '10px 14px', verticalAlign: 'middle' }}>
                                                    <SearchableSelect
                                                        options={itemOptions}
                                                        value={String(row.ItemId || '')}
                                                        onChange={(val) => onItemChange(idx, 'ItemId', val)}
                                                        placeholder="Select item..."
                                                    />
                                                    {row.ItemId && (
                                                        <div style={{ fontSize: 11.5, marginTop: 4, display: 'flex', gap: 8, alignItems: 'center' }}>
                                                            <span style={{ color: 'var(--erp-muted)' }}>{masterItem?.codeName || row.ItemId}</span>
                                                            <span style={{ color: 'var(--erp-muted)' }}>·</span>
                                                            {row.isService ? (
                                                                <span style={{ color: 'var(--erp-accent-dk)', fontWeight: 700 }}>SERVICE</span>
                                                            ) : (
                                                                <span style={{ color: isOverStock ? 'var(--erp-danger)' : '#16a34a', fontWeight: 700 }}>
                                                                    Avail: {Number(effAvail).toLocaleString()} {masterItem?.unitName || ''}{isOverStock ? ' — Exceeds stock!' : ''}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '10px 8px', verticalAlign: 'middle' }}>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        min="0.01"
                                                        className="erp-input text-center"
                                                        style={{ width: '100%', padding: '7px 8px', fontWeight: 700, background: 'var(--erp-card)', borderColor: isOverStock ? 'var(--erp-danger)' : undefined }}
                                                        value={row.Quantity}
                                                        onChange={e => onItemChange(idx, 'Quantity', e.target.value)}
                                                        required
                                                    />
                                                </td>
                                                <td style={{ padding: '10px 8px', verticalAlign: 'middle' }}>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        min="0"
                                                        className="erp-input text-end"
                                                        style={{ width: '100%', padding: '7px 10px', background: 'var(--erp-card)' }}
                                                        value={row.Price}
                                                        onChange={e => onItemChange(idx, 'Price', e.target.value)}
                                                        required
                                                    />
                                                </td>
                                                <td style={{ padding: '10px 8px', verticalAlign: 'middle' }}>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        min="0"
                                                        max="100"
                                                        className="erp-input text-center"
                                                        style={{ width: '100%', padding: '7px 8px', background: 'var(--erp-card)' }}
                                                        value={row.Discount}
                                                        onChange={e => onItemChange(idx, 'Discount', e.target.value)}
                                                    />
                                                </td>
                                                <td style={{ padding: '10px 14px', verticalAlign: 'middle' }} className="text-end">
                                                    <div style={{ fontWeight: 700 }}>ETB {fmtETB(row.TotalPrice)}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>
                                                        VAT ({parseFloat(row.taxPercentage) || 0}%) ETB {fmtETB(lineVatTotal)}
                                                    </div>
                                                </td>
                                                <td style={{ padding: '10px 8px', verticalAlign: 'middle' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => onRemoveItem(idx)}
                                                        style={{ background: 'transparent', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer', padding: 4 }}
                                                        title="Remove line"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {(!saleFormData.items || saleFormData.items.length === 0) && (
                                        <tr>
                                            <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--erp-muted)' }}>
                                                Click <strong>+ Add Line</strong> or <strong>Quick Scan SKU</strong> to add items.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Warm Off-White (#f8f5f0) / Dark Slate (#0f172a) Sticky Bottom Dock */}
                    <div style={{ padding: '16px 22px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-canvas)', flexShrink: 0 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: 22, alignItems: 'start' }}>
                            {/* Left: Settlement Mode */}
                            <div style={{ paddingRight: 18, borderRight: '1px solid var(--erp-border)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--erp-text)' }}>Settlement Mode</span>
                                    <div style={{ display: 'inline-flex', background: 'var(--erp-card)', border: '1px solid var(--erp-border)', borderRadius: 6, padding: 3, gap: 3 }}>
                                        {[
                                            { id: 'full', label: 'Full Payment' },
                                            { id: 'partial', label: 'Partial Payment' },
                                            { id: 'credit', label: 'Credit Sale' }
                                        ].map(m => (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => handleModeSwitch(m.id)}
                                                style={{
                                                    border: 'none',
                                                    borderRadius: 4,
                                                    padding: '5px 12px',
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    background: settlementMode === m.id ? '#62c9d5' : 'transparent',
                                                    color: settlementMode === m.id ? '#0f172a' : 'var(--erp-muted)'
                                                }}
                                            >
                                                {m.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {settlementMode === 'credit' ? (
                                    <div style={{ padding: '10px 12px', borderRadius: 6, background: 'rgba(220,53,69,0.08)', border: '1px solid rgba(220,53,69,0.25)', fontSize: 12.5, color: 'var(--erp-danger)' }} className="tabular-nums">
                                        Full amount <strong>ETB {fmtETB(grandTotal)}</strong> will be recorded as an Account Receivable (Credit Sale).
                                    </div>
                                ) : (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr 1fr', gap: 10 }}>
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                                <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--erp-muted)' }}>Payment Mode</label>
                                                {onOpenPMModal && (
                                                    <button type="button" onClick={onOpenPMModal} style={{ background: 'transparent', border: 'none', color: 'var(--erp-accent-dk)', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                                                        + Manage
                                                    </button>
                                                )}
                                            </div>
                                            <select
                                                className="erp-select"
                                                style={{ width: '100%', padding: '8px 9px', fontSize: 12.5, background: 'var(--erp-card)' }}
                                                value={saleFormData.PaymentMethodId || ''}
                                                onChange={e => setSaleFormData(prev => ({ ...prev, PaymentMethodId: e.target.value }))}
                                                required={amountPaid > 0}
                                            >
                                                <option value="">Select Mode...</option>
                                                {paymentMethods.map(pm => <option key={pm.id} value={pm.id}>{pm.name}{pm.AccountNo ? ` (${pm.AccountNo})` : ''}</option>)}
                                            </select>
                                        </div>

                                        <div>
                                            <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--erp-muted)', display: 'block', marginBottom: 4 }}>Amount Paid (ETB)</label>
                                            {settlementMode === 'full' ? (
                                                <div className="erp-input tabular-nums" style={{ width: '100%', padding: '8px 10px', fontSize: 12.5, fontWeight: 700, background: 'var(--erp-card-alt)', color: 'var(--erp-text)' }}>
                                                    ETB {fmtETB(grandTotal)}
                                                </div>
                                            ) : (
                                                <input
                                                    type="number"
                                                    step="any"
                                                    min="0"
                                                    className="erp-input tabular-nums"
                                                    style={{ width: '100%', padding: '8px 10px', fontSize: 12.5, fontWeight: 700, background: 'var(--erp-card)' }}
                                                    value={saleFormData.AmountPaid ?? ''}
                                                    onChange={e => {
                                                        const val = e.target.value;
                                                        setSaleFormData(prev => ({ ...prev, AmountPaid: val }));
                                                        setMarkAsCredit((parseFloat(val) || 0) < grandTotal);
                                                    }}
                                                />
                                            )}
                                        </div>

                                        <div>
                                            <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--erp-muted)', display: 'block', marginBottom: 4 }}>Bank Ref / Slip #</label>
                                            <input
                                                type="text"
                                                className="erp-input"
                                                style={{ width: '100%', padding: '8px 10px', fontSize: 12.5, background: 'var(--erp-card)' }}
                                                placeholder="FT / Check / Note"
                                                value={saleFormData.BankReferenc || ''}
                                                onChange={e => setSaleFormData(prev => ({ ...prev, BankReferenc: e.target.value }))}
                                            />
                                        </div>
                                    </div>
                                )}

                                {settlementMode === 'partial' && Math.abs(diff) > 0.01 && (
                                    <div className="tabular-nums" style={{ marginTop: 8, fontSize: 11.5, fontWeight: 600, color: diff > 0 ? '#d97706' : '#0891b2' }}>
                                        {diff > 0
                                            ? `Remaining ETB ${fmtETB(diff)} will be recorded as Credit.`
                                            : `Excess ETB ${fmtETB(Math.abs(diff))} will be added to Customer Wallet.`}
                                    </div>
                                )}
                            </div>

                            {/* Right: Totals & Save Actions */}
                            <div className="tabular-nums">
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 5 }}>
                                    <span style={{ color: 'var(--erp-muted)' }}>Subtotal</span>
                                    <strong>ETB {fmtETB(subtotalNum)}</strong>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                                    <span style={{ color: 'var(--erp-muted)' }}>VAT{effectiveVatPct > 0 ? ` (${effectiveVatPct}%)` : ''}</span>
                                    <strong>ETB {fmtETB(vatNum)}</strong>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, marginBottom: 10 }}>
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer', color: 'var(--erp-text)' }}>
                                        <input
                                            type="checkbox"
                                            checked={applyWithholding}
                                            onChange={e => {
                                                const checked = e.target.checked;
                                                setApplyWithholding(checked);
                                                onUpdateTotals(saleFormData.items, checked);
                                            }}
                                        />
                                        Apply {liveWhRate}% Withholding
                                    </label>
                                    <span style={{ color: 'var(--erp-danger)', fontWeight: 700 }}>
                                        -ETB {fmtETB(whNum)}
                                    </span>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--erp-border)', paddingTop: 10, marginBottom: 12 }}>
                                    <span style={{ fontSize: 15, fontWeight: 700 }}>Grand Total</span>
                                    <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(grandTotal)}</span>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        style={{
                                            background: 'var(--erp-card)',
                                            color: 'var(--erp-text)',
                                            border: '1px solid var(--erp-border)',
                                            borderRadius: 6,
                                            padding: '8px 16px',
                                            fontSize: 13,
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={isSaving}
                                        style={{
                                            background: '#62c9d5',
                                            color: '#0f172a',
                                            border: '1px solid #46b0bc',
                                            borderRadius: 6,
                                            padding: '8px 18px',
                                            fontSize: 13,
                                            fontWeight: 700,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {isSaving ? 'Saving...' : isEditing ? 'Update Sale' : settlementMode === 'credit' ? 'Save Credit Sale' : 'Finalize & Save'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default NewSaleModal;
