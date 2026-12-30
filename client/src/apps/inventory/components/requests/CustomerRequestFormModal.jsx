import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import SearchableSelect from '../../../../components/SearchableSelect';
import { computeLineTotals, computeRequestTotals, resolveItemTaxRate, formatETB } from '../../utils/requestMath';

const createEmptyLine = () => ({
    ItemId: '',
    itemDescription: '',
    Quantity: 1,
    Price: '',
    Discount: 0,
    taxPercentage: 15,
    isService: 0,
    notes: ''
});

const CustomerRequestFormModal = ({
    isOpen,
    editingRequest = null,
    customers = [],
    items = [],
    saving = false,
    errorMsg = '',
    onClose,
    onSubmit
}) => {
    const isEdit = Boolean(editingRequest);

    const [isWalkIn, setIsWalkIn] = useState(false);
    const [customerId, setCustomerId] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [reqDate, setReqDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [priority, setPriority] = useState('Normal');
    const [status, setStatus] = useState('Pending');
    const [remark, setRemark] = useState('');
    const [lines, setLines] = useState([createEmptyLine()]);

    useEffect(() => {
        if (!isOpen) return;
        if (editingRequest) {
            const hasCrm = Boolean(editingRequest.customerId);
            setIsWalkIn(!hasCrm);
            setCustomerId(hasCrm ? String(editingRequest.customerId) : '');
            setCustomerName(editingRequest.customerName || editingRequest.resolvedCustomerName || '');
            setCustomerPhone(editingRequest.customerPhone || editingRequest.resolvedCustomerPhone || '');
            setReqDate(editingRequest.Date ? new Date(editingRequest.Date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
            setPriority(editingRequest.priority || 'Normal');
            setStatus(editingRequest.status === 'Quoted' ? 'Quoted' : 'Pending');
            setRemark(editingRequest.initialRemark ?? editingRequest.remark ?? '');
            const existingLines = Array.isArray(editingRequest.items) && editingRequest.items.length > 0
                ? editingRequest.items.map(it => ({
                    ItemId: it.ItemId ? String(it.ItemId) : '',
                    itemDescription: it.itemDescription || it.catalogDescription || '',
                    Quantity: Number(it.Quantity || 1),
                    Price: it.Price !== null && it.Price !== undefined ? String(it.Price) : '',
                    Discount: Number(it.Discount || 0),
                    taxPercentage: resolveItemTaxRate(it, 0),
                    isService: it.isService ? 1 : 0,
                    notes: it.notes || ''
                }))
                : [createEmptyLine()];
            setLines(existingLines);
        } else {
            setIsWalkIn(false);
            setCustomerId('');
            setCustomerName('');
            setCustomerPhone('');
            setReqDate(new Date().toISOString().split('T')[0]);
            setPriority('Normal');
            setStatus('Pending');
            setRemark('');
            setLines([createEmptyLine()]);
        }
    }, [isOpen, editingRequest]);

    const itemById = useMemo(() => {
        const map = new Map();
        items.forEach(it => map.set(String(it.id), it));
        return map;
    }, [items]);

    const customerOptions = useMemo(() =>
        customers.filter(c => c.isActive !== 0).map(c => ({
            value: String(c.id),
            label: `${c.name}${c.phone1 ? ` · ${c.phone1}` : ''}${c.tin && c.tin !== '0000000000' ? ` (TIN ${c.tin})` : ''}`
        })),
        [customers]
    );

    const itemOptions = useMemo(() => [
        { value: '', label: '-- Uncatalogued / Custom Item --' },
        ...items.map(it => ({
            value: String(it.id),
            label: `${it.description}${it.isService ? ' [SERVICE]' : ` (Avail: ${Number(it.available ?? it.availableQuantity ?? 0)})`}`
        }))
    ], [items]);

    const totals = useMemo(() => computeRequestTotals(lines), [lines]);

    const isFormValid = useMemo(() => {
        const hasCustomer = isWalkIn ? customerName.trim().length > 0 : Boolean(customerId);
        if (!hasCustomer || lines.length === 0) return false;
        return lines.every(l => {
            const hasDesc = Boolean(l.ItemId) || l.itemDescription.trim().length > 0;
            const validQty = Number(l.Quantity) > 0;
            const validPrice = l.Price === '' || Number(l.Price) >= 0;
            return hasDesc && validQty && validPrice;
        });
    }, [isWalkIn, customerName, customerId, lines]);

    if (!isOpen) return null;

    const updateLine = (idx, patch) => {
        setLines(prev => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
    };

    const handleSelectCatalogItem = (idx, selectedId) => {
        if (!selectedId) {
            updateLine(idx, { ItemId: '', itemDescription: '', isService: 0 });
            return;
        }
        const cat = itemById.get(String(selectedId));
        if (!cat) {
            updateLine(idx, { ItemId: '', itemDescription: '', isService: 0 });
            return;
        }
        updateLine(idx, {
            ItemId: String(cat.id),
            itemDescription: cat.description || '',
            Price: cat.price !== null && cat.price !== undefined ? String(cat.price) : '0',
            taxPercentage: resolveItemTaxRate(cat, 15),
            isService: cat.isService ? 1 : 0
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!isFormValid || saving) return;
        const payload = {
            customerId: !isWalkIn ? (customerId || null) : null,
            customerName: isWalkIn ? customerName.trim() : null,
            customerPhone: isWalkIn ? customerPhone.trim() : null,
            Date: reqDate,
            priority,
            status,
            remark: remark.trim(),
            items: lines.map(l => ({
                ItemId: l.ItemId ? l.ItemId : null,
                itemDescription: l.itemDescription.trim(),
                Quantity: Number(l.Quantity || 0),
                Price: Number(l.Price || 0),
                Discount: Number(l.Discount || 0),
                taxPercentage: Number(l.taxPercentage),
                isService: l.isService ? 1 : 0,
                notes: l.notes?.trim() || null
            }))
        };
        onSubmit(payload, editingRequest?.id || null);
    };

    return (
        <div
            style={{
                position: 'fixed', inset: 0, zIndex: 1050,
                background: 'rgba(15, 23, 42, 0.55)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
            }}
        >
            <form
                onSubmit={handleSubmit}
                style={{
                    width: '100%', maxWidth: 960, maxHeight: '92vh',
                    background: 'var(--erp-card, var(--card-bg, #ffffff))',
                    color: 'var(--erp-text, var(--text-dark, #0f172a))',
                    borderRadius: 8,
                    border: '1px solid var(--erp-border, var(--card-border, #e2e8f0))',
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 22px 55px rgba(15, 23, 42, 0.32)'
                }}
            >
                {/* Clean Surface Header */}
                <div style={{
                    padding: '16px 22px',
                    borderBottom: '1px solid var(--erp-border, var(--card-border, #e2e8f0))',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'
                }}>
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#0e7490', letterSpacing: '0.01em' }}>
                            Zero Inventory Stock Impact · Demand Capture
                        </div>
                        <h3 style={{ margin: '3px 0 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--erp-text, var(--text-dark, #0f172a))' }}>
                            {isEdit ? `Edit Customer Request · ${editingRequest.requestId || `#${editingRequest.id}`}` : 'New Customer Request'}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        style={{
                            background: 'transparent', border: 'none',
                            color: 'var(--erp-muted, var(--text-muted, #64748b))',
                            cursor: 'pointer', padding: 4, lineHeight: 1
                        }}
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div style={{ padding: '18px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
                    {errorMsg && (
                        <div style={{
                            padding: '10px 12px', borderRadius: 6,
                            background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)',
                            color: '#dc3545', fontSize: 13
                        }}>
                            {errorMsg}
                        </div>
                    )}

                    {/* Row 1: Customer + Inquiry Date + Priority + Workflow Stage */}
                    <div style={{ display: 'grid', gridTemplateColumns: '2.35fr 1fr 0.9fr 0.9fr', gap: 14, alignItems: 'start' }}>
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                <label style={{ fontSize: 12.5, fontWeight: 600, margin: 0 }}>Customer *</label>
                                <label style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 6,
                                    fontSize: 12, fontWeight: 500, color: '#0e7490', cursor: 'pointer', margin: 0
                                }}>
                                    <input
                                        type="checkbox"
                                        checked={isWalkIn}
                                        onChange={(e) => {
                                            setIsWalkIn(e.target.checked);
                                            if (e.target.checked) setCustomerId('');
                                        }}
                                        style={{ width: 14, height: 14, accentColor: '#0e7490', cursor: 'pointer' }}
                                    />
                                    <span>Walk-in / Unregistered Customer</span>
                                </label>
                            </div>

                            {!isWalkIn ? (
                                <SearchableSelect
                                    options={customerOptions}
                                    value={customerId}
                                    onChange={(val) => setCustomerId(val)}
                                    placeholder="Select CRM customer..."
                                />
                            ) : (
                                <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 8 }}>
                                    <input
                                        type="text"
                                        className="erp-input w-100"
                                        required
                                        value={customerName}
                                        onChange={(e) => setCustomerName(e.target.value)}
                                        placeholder="Walk-in customer name..."
                                    />
                                    <input
                                        type="text"
                                        className="erp-input w-100 font-mono-num"
                                        value={customerPhone}
                                        onChange={(e) => setCustomerPhone(e.target.value)}
                                        placeholder="Phone (09...)"
                                    />
                                </div>
                            )}
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Inquiry Date</label>
                            <input
                                type="date"
                                className="erp-input w-100 font-mono-num"
                                required
                                value={reqDate}
                                onChange={(e) => setReqDate(e.target.value)}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Priority</label>
                            <select className="erp-select w-100" value={priority} onChange={(e) => setPriority(e.target.value)}>
                                <option value="Normal">Normal</option>
                                <option value="Low">Low</option>
                                <option value="High">High</option>
                                <option value="Urgent">Urgent</option>
                            </select>
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Workflow Stage</label>
                            <select className="erp-select w-100" value={status} onChange={(e) => setStatus(e.target.value)}>
                                <option value="Pending">Pending</option>
                                <option value="Quoted">Quoted</option>
                            </select>
                        </div>
                    </div>

                    {/* Requested Items Section */}
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <div style={{ fontSize: 13, fontWeight: 700 }}>
                                Requested Items (Catalog SKUs or Custom Uncatalogued Specs)
                            </div>
                            <button
                                type="button"
                                onClick={() => setLines(prev => [...prev, createEmptyLine()])}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 5,
                                    padding: '6px 12px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
                                    border: '1px solid #62c9d5',
                                    background: 'rgba(98, 201, 213, 0.08)',
                                    color: '#0e7490',
                                    cursor: 'pointer'
                                }}
                            >
                                <Plus size={14} /> Add Line
                            </button>
                        </div>

                        <div style={{
                            border: '1px solid var(--erp-border, var(--card-border, #e2e8f0))',
                            borderRadius: 6,
                            overflow: 'visible'
                        }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                                <thead>
                                    <tr style={{
                                        background: 'var(--erp-card-alt, #f8fafc)',
                                        borderBottom: '1px solid var(--erp-border, var(--card-border, #e2e8f0))',
                                        color: 'var(--erp-muted, var(--text-muted, #64748b))'
                                    }}>
                                        <th style={{ textAlign: 'left', padding: '9px 12px', fontWeight: 600, width: '42%' }}>Catalog SKU / Custom Description</th>
                                        <th style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 600, width: '10%' }}>Qty</th>
                                        <th style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 600, width: '13%' }}>Unit Price</th>
                                        <th style={{ textAlign: 'right', padding: '9px 8px', fontWeight: 600, width: '9%' }}>Disc %</th>
                                        <th style={{ textAlign: 'center', padding: '9px 8px', fontWeight: 600, width: '11%' }}>VAT %</th>
                                        <th style={{ textAlign: 'right', padding: '9px 12px', fontWeight: 600, width: '12%' }}>Line Subtotal</th>
                                        <th style={{ width: '3%' }} />
                                    </tr>
                                </thead>
                                <tbody>
                                    {lines.map((line, idx) => {
                                        const calc = computeLineTotals(line);
                                        const cat = line.ItemId ? itemById.get(String(line.ItemId)) : null;
                                        const avail = cat ? Number(cat.available ?? cat.availableQuantity ?? 0) : null;
                                        const isShort = cat && !cat.isService && Number(line.Quantity || 0) > avail;

                                        return (
                                            <tr key={idx} style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--erp-border, var(--card-border, #e2e8f0))' }}>
                                                <td style={{ padding: '12px', verticalAlign: 'top' }}>
                                                    <SearchableSelect
                                                        options={itemOptions}
                                                        value={line.ItemId}
                                                        onChange={(val) => handleSelectCatalogItem(idx, val)}
                                                        placeholder="-- Uncatalogued / Custom Item --"
                                                    />

                                                    {!line.ItemId ? (
                                                        <>
                                                            <input
                                                                type="text"
                                                                className="erp-input w-100"
                                                                required
                                                                value={line.itemDescription}
                                                                onChange={(e) => updateLine(idx, { itemDescription: e.target.value })}
                                                                placeholder="Item description, model, or custom spec..."
                                                                style={{ marginTop: 8, borderColor: '#62c9d5' }}
                                                            />
                                                            <div style={{ fontSize: 11.5, color: '#b45309', marginTop: 5, fontWeight: 500 }}>
                                                                Uncatalogued demand — requires SKU mapping before Sales Order
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <div className="font-mono-num" style={{
                                                            fontSize: 11.5, marginTop: 6, fontWeight: 600,
                                                            color: cat?.isService ? '#0e7490' : (isShort ? '#d97706' : '#28a745')
                                                        }}>
                                                            {cat?.isService
                                                                ? 'Service item · Always ready'
                                                                : isShort
                                                                    ? `Avail: ${avail} (Short by ${Math.max(0, Number(line.Quantity || 0) - avail)})`
                                                                    : `Avail: ${avail} · In stock`}
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={{ padding: '12px 8px', verticalAlign: 'top' }}>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        min="0.01"
                                                        required
                                                        className="erp-input w-100 font-mono-num"
                                                        style={{ textAlign: 'center' }}
                                                        value={line.Quantity}
                                                        onChange={(e) => updateLine(idx, { Quantity: e.target.value })}
                                                    />
                                                </td>
                                                <td style={{ padding: '12px 8px', verticalAlign: 'top' }}>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        min="0"
                                                        className="erp-input w-100 font-mono-num"
                                                        style={{ textAlign: 'right' }}
                                                        value={line.Price}
                                                        placeholder="0.00"
                                                        onChange={(e) => updateLine(idx, { Price: e.target.value })}
                                                    />
                                                </td>
                                                <td style={{ padding: '12px 8px', verticalAlign: 'top' }}>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        min="0"
                                                        max="100"
                                                        className="erp-input w-100 font-mono-num"
                                                        style={{ textAlign: 'center' }}
                                                        value={line.Discount}
                                                        onChange={(e) => updateLine(idx, { Discount: e.target.value })}
                                                    />
                                                </td>
                                                <td style={{ padding: '12px 8px', verticalAlign: 'top' }}>
                                                    <select
                                                        className="erp-select w-100 font-mono-num"
                                                        value={String(line.taxPercentage)}
                                                        onChange={(e) => updateLine(idx, { taxPercentage: Number(e.target.value) })}
                                                    >
                                                        <option value="15">15% VAT</option>
                                                        <option value="0">0% Exempt</option>
                                                        {![0, 15].includes(Number(line.taxPercentage)) && (
                                                            <option value={String(line.taxPercentage)}>{line.taxPercentage}%</option>
                                                        )}
                                                    </select>
                                                </td>
                                                <td style={{ padding: '12px 12px 12px 8px', textAlign: 'right', verticalAlign: 'top' }}>
                                                    <div className="font-mono-num" style={{ fontWeight: 700, fontSize: 13 }}>
                                                        ETB {formatETB(calc.net)}
                                                    </div>
                                                    <div className="font-mono-num" style={{ fontSize: 11, color: 'var(--erp-muted, var(--text-muted, #64748b))', marginTop: 2 }}>
                                                        VAT ETB {formatETB(calc.VAT)}
                                                    </div>
                                                </td>
                                                <td style={{ padding: '14px 8px 12px 0', textAlign: 'center', verticalAlign: 'top' }}>
                                                    <button
                                                        type="button"
                                                        disabled={lines.length <= 1}
                                                        onClick={() => setLines(prev => prev.filter((_, i) => i !== idx))}
                                                        style={{
                                                            background: 'transparent', border: 'none',
                                                            color: lines.length <= 1 ? 'var(--erp-border, #cbd5e1)' : '#dc3545',
                                                            cursor: lines.length <= 1 ? 'not-allowed' : 'pointer', padding: 2
                                                        }}
                                                        title="Remove line"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Bottom 2-Column Row: Initial Remark + Summary Card */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 18, alignItems: 'start' }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                                Initial Inquiry Remark (Preserved Permanently)
                            </label>
                            <textarea
                                className="erp-input w-100"
                                rows={3}
                                value={remark}
                                onChange={(e) => setRemark(e.target.value)}
                                placeholder="Delivery timing, target price, site specs, or sourcing urgency..."
                                style={{ resize: 'vertical' }}
                            />
                        </div>

                        <div style={{
                            background: 'var(--erp-card-alt, #f8fafc)',
                            border: '1px solid var(--erp-border, var(--card-border, #e2e8f0))',
                            borderRadius: 6,
                            padding: '14px 16px',
                            marginTop: 22
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8, color: 'var(--erp-muted, var(--text-muted, #64748b))' }}>
                                <span>Estimated Subtotal (Excl. VAT)</span>
                                <strong className="font-mono-num" style={{ color: 'var(--erp-text, var(--text-dark, #0f172a))' }}>
                                    ETB {formatETB(totals.SubPric)}
                                </strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 12, color: 'var(--erp-muted, var(--text-muted, #64748b))' }}>
                                <span>Estimated VAT</span>
                                <strong className="font-mono-num" style={{ color: 'var(--erp-text, var(--text-dark, #0f172a))' }}>
                                    ETB {formatETB(totals.VAT)}
                                </strong>
                            </div>
                            <div style={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                paddingTop: 10, borderTop: '1px solid var(--erp-border, var(--card-border, #e2e8f0))'
                            }}>
                                <span style={{ fontWeight: 700, fontSize: 14.5 }}>Estimated Grand Total</span>
                                <span className="font-mono-num" style={{ fontWeight: 700, fontSize: 16.5, color: '#0e7490' }}>
                                    ETB {formatETB(totals.TotalPrice)}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div style={{
                    padding: '12px 22px',
                    borderTop: '1px solid var(--erp-border, var(--card-border, #e2e8f0))',
                    background: 'var(--erp-card, var(--card-bg, #ffffff))',
                    display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10
                }}>
                    <button type="button" className="erp-btn" onClick={onClose} disabled={saving} style={{ padding: '8px 16px' }}>
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={!isFormValid || saving}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: 7,
                            padding: '8px 18px', borderRadius: 6, fontSize: 13, fontWeight: 600,
                            border: 'none',
                            background: isFormValid && !saving ? '#0e7490' : '#94a3b8',
                            color: '#ffffff',
                            cursor: isFormValid && !saving ? 'pointer' : 'not-allowed',
                            opacity: saving ? 0.75 : 1
                        }}
                    >
                        <CheckCircle2 size={15} />
                        {saving ? 'Saving...' : (isEdit ? 'Save Customer Request' : 'Record Customer Request')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default CustomerRequestFormModal;
