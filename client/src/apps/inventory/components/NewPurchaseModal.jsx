import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Scan, Lock } from 'lucide-react';
import SearchableSelect from '../../../components/SearchableSelect';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const NewPurchaseModal = ({
    isOpen,
    onClose,
    onSubmit,
    isEditing = false,
    editPurchase = null,
    vendors = [],
    vendorBalances = [],
    items = [],
    taxes = [],
    paymentMethods = [],
    onOpenScanner,
    onOpenManagePM,
    saving = false
}) => {
    const [vendorId, setVendorId] = useState('');
    const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
    const [refNumber, setRefNumber] = useState('');
    const [sourceType, setSourceType] = useState('Direct');
    const [sourceRefId, setSourceRefId] = useState('');
    const [fsNumber, setFsNumber] = useState('');
    const [mrc, setMrc] = useState('');
    const [lines, setLines] = useState([{ ItemId: '', Quantity: 1, Price: 0, taxPercentage: 0, VAT: 0, TotalPrice: 0 }]);
    const [settlementMode, setSettlementMode] = useState('full'); // full | partial | credit
    const [paymentMethodId, setPaymentMethodId] = useState('');
    const [bankRef, setBankRef] = useState('');
    const [amountPaid, setAmountPaid] = useState('');
    const [applyWithholding, setApplyWithholding] = useState(false);
    const [skuInput, setSkuInput] = useState('');

    // Dynamic Withholding rate from taxes table (fallback 2%)
    const whtRate = useMemo(() => {
        const whtTax = (taxes || []).find(t => {
            const n = String(t.name || '').toLowerCase();
            return n.includes('withhold') || n.includes('wht');
        });
        const parsed = whtTax ? parseFloat(whtTax.amount) : 2;
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 2;
    }, [taxes]);

    // Resolve item VAT percentage from item.taxAmount or taxes table
    const getItemTaxPct = (itemObj) => {
        if (!itemObj) return 0;
        if (itemObj.taxAmount !== undefined && itemObj.taxAmount !== null && itemObj.taxAmount !== '') {
            return parseFloat(itemObj.taxAmount) || 0;
        }
        if (itemObj.taxId) {
            const t = (taxes || []).find(x => String(x.id) === String(itemObj.taxId));
            if (t) return parseFloat(t.amount) || 0;
        }
        return 0;
    };

    const isProcessedLocked = isEditing && editPurchase?.status === 'Processed';

    // Populate on open / edit
    useEffect(() => {
        if (!isOpen) return;
        if (isEditing && editPurchase) {
            setVendorId(editPurchase.VendorId || '');
            setPurchaseDate(editPurchase.Date ? new Date(editPurchase.Date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
            setRefNumber(editPurchase.RefNumber || '');
            setSourceType(editPurchase.SourceType || 'Direct');
            setSourceRefId(editPurchase.SourceRefId || '');
            setFsNumber(editPurchase.FsNumber || '');
            setMrc(editPurchase.MRC || '');
            setPaymentMethodId(editPurchase.PaymentMethodId || '');
            setBankRef(editPurchase.BankReferenc || '');
            setApplyWithholding(parseFloat(editPurchase.Withholding || 0) > 0);

            const mappedLines = (editPurchase.items || []).map(it => {
                const invItem = (items || []).find(i => String(i.id) === String(it.ItemId));
                const qty = parseFloat(it.Quantity || 0);
                const price = parseFloat(it.Price || 0);
                const sub = qty * price;
                const vat = parseFloat(it.VAT || 0);
                const pct = invItem ? getItemTaxPct(invItem) : (sub > 0 ? Math.round((vat / sub) * 1000) / 10 : 0);
                return {
                    ItemId: it.ItemId,
                    Quantity: qty,
                    Price: price,
                    taxPercentage: pct,
                    VAT: vat,
                    TotalPrice: parseFloat(it.TotalPrice || (sub + vat))
                };
            });
            setLines(mappedLines.length > 0 ? mappedLines : [{ ItemId: '', Quantity: 1, Price: 0, taxPercentage: 0, VAT: 0, TotalPrice: 0 }]);

            const tot = parseFloat(editPurchase.TotalPrice || 0);
            const paid = parseFloat(editPurchase.AmountPaid ?? tot);
            if (paid <= 0.009) {
                setSettlementMode('credit');
                setAmountPaid('0');
            } else if (paid < tot - 0.01) {
                setSettlementMode('partial');
                setAmountPaid(String(paid));
            } else {
                setSettlementMode('full');
                setAmountPaid(String(paid));
            }
        } else {
            setVendorId('');
            setPurchaseDate(new Date().toISOString().split('T')[0]);
            setRefNumber('');
            setSourceType('Direct');
            setSourceRefId('');
            setFsNumber('');
            setMrc('');
            setLines([{ ItemId: '', Quantity: 1, Price: 0, taxPercentage: 0, VAT: 0, TotalPrice: 0 }]);
            setSettlementMode('full');
            setPaymentMethodId(paymentMethods?.[0]?.id || '');
            setBankRef('');
            setAmountPaid('');
            setApplyWithholding(false);
        }
    }, [isOpen, isEditing, editPurchase]);

    const selectedVendor = useMemo(() => {
        if (!vendorId) return null;
        const v = (vendors || []).find(x => String(x.id) === String(vendorId));
        const bal = (vendorBalances || []).find(b => String(b.id) === String(vendorId));
        return {
            ...(v || {}),
            openAP: parseFloat(bal?.creditBalance || 0),
            wallet: parseFloat(bal?.walletBalance || 0)
        };
    }, [vendorId, vendors, vendorBalances]);

    const totals = useMemo(() => {
        let sub = 0;
        let vat = 0;
        for (const l of lines) {
            const q = parseFloat(l.Quantity || 0);
            const p = parseFloat(l.Price || 0);
            const lSub = q * p;
            const lVat = lSub * (parseFloat(l.taxPercentage || 0) / 100);
            sub += lSub;
            vat += lVat;
        }
        const wht = applyWithholding ? sub * (whtRate / 100) : 0;
        const grand = sub + vat - wht;
        const effVatPct = sub > 0 ? Math.round((vat / sub) * 1000) / 10 : 0;
        return { sub, vat, wht, grand, effVatPct };
    }, [lines, applyWithholding, whtRate]);

    // Sync amountPaid when mode is full or credit
    useEffect(() => {
        if (settlementMode === 'full') {
            setAmountPaid(totals.grand.toFixed(2));
        } else if (settlementMode === 'credit') {
            setAmountPaid('0');
        }
    }, [settlementMode, totals.grand]);

    const vendorOptions = useMemo(() => {
        return (vendors || []).map(v => ({
            value: v.id,
            label: `${v.name}${v.tin ? ` · TIN ${v.tin}` : ''}`,
            searchText: `${v.name || ''} ${v.tin || ''} ${v.phone1 || ''} ${v.id || ''}`
        }));
    }, [vendors]);

    const itemOptions = useMemo(() => {
        return (items || []).map(i => {
            const pct = getItemTaxPct(i);
            return {
                value: i.id,
                label: `${i.description}${i.sku ? ` (${i.sku})` : ''} — VAT ${pct}%`,
                searchText: `${i.description || ''} ${i.sku || ''} ${i.id || ''} ${i.codeName || ''}`
            };
        });
    }, [items, taxes]);

    const handleLineChange = (idx, field, val) => {
        setLines(prev => {
            const next = [...prev];
            const row = { ...next[idx], [field]: val };
            if (field === 'ItemId') {
                const invItem = (items || []).find(i => String(i.id) === String(val));
                if (invItem) {
                    row.Price = parseFloat(invItem.cost || invItem.price || 0);
                    row.taxPercentage = getItemTaxPct(invItem);
                }
            }
            const q = parseFloat(row.Quantity || 0);
            const p = parseFloat(row.Price || 0);
            const lSub = q * p;
            const lVat = lSub * (parseFloat(row.taxPercentage || 0) / 100);
            row.VAT = Number(lVat.toFixed(2));
            row.TotalPrice = Number((lSub + lVat).toFixed(2));
            next[idx] = row;
            return next;
        });
    };

    const addLine = () => {
        setLines(prev => [...prev, { ItemId: '', Quantity: 1, Price: 0, taxPercentage: 0, VAT: 0, TotalPrice: 0 }]);
    };

    const removeLine = (idx) => {
        setLines(prev => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev);
    };

    const handleSkuQuickAdd = (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const q = skuInput.trim().toLowerCase();
        if (!q) return;
        const found = (items || []).find(i =>
            String(i.id).toLowerCase() === q ||
            String(i.sku || '').toLowerCase() === q ||
            String(i.description || '').toLowerCase().includes(q)
        );
        if (!found) return;
        const pct = getItemTaxPct(found);
        const price = parseFloat(found.cost || found.price || 0);
        const vat = price * (pct / 100);
        setLines(prev => {
            const emptyIdx = prev.findIndex(l => !l.ItemId);
            const newRow = { ItemId: found.id, Quantity: 1, Price: price, taxPercentage: pct, VAT: Number(vat.toFixed(2)), TotalPrice: Number((price + vat).toFixed(2)) };
            if (emptyIdx >= 0) {
                const copy = [...prev];
                copy[emptyIdx] = newRow;
                return copy;
            }
            return [...prev, newRow];
        });
        setSkuInput('');
    };

    const selectedPM = (paymentMethods || []).find(pm => String(pm.id) === String(paymentMethodId));
    const isWalletPM = selectedPM && (selectedPM.name.toLowerCase().includes('wallet') || selectedPM.name.toLowerCase().includes('deposit'));
    const paidNum = settlementMode === 'credit' ? 0 : (parseFloat(amountPaid) || 0);
    const remainingAP = Math.max(0, totals.grand - paidNum);
    const overflowWallet = Math.max(0, paidNum - totals.grand);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (isProcessedLocked) return;
        const validItems = lines.filter(l => l.ItemId);
        if (validItems.length === 0) return;

        onSubmit({
            VendorId: vendorId || null,
            Date: purchaseDate,
            RefNumber: refNumber || null,
            SourceType: sourceType,
            SourceRefId: sourceRefId || null,
            FsNumber: fsNumber || null,
            MRC: mrc || null,
            SubPric: Number(totals.sub.toFixed(2)),
            VAT: Number(totals.vat.toFixed(2)),
            Withholding: Number(totals.wht.toFixed(2)),
            TotalPrice: Number(totals.grand.toFixed(2)),
            PaymentMethodId: settlementMode === 'credit' ? null : (paymentMethodId || null),
            BankReferenc: bankRef || null,
            AmountPaid: Number(paidNum.toFixed(2)),
            items: validItems.map(l => ({
                ItemId: l.ItemId,
                Quantity: parseFloat(l.Quantity || 0),
                Price: parseFloat(l.Price || 0),
                VAT: parseFloat(l.VAT || 0),
                TotalPrice: parseFloat(l.TotalPrice || 0)
            }))
        });
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
            <form
                onSubmit={handleSubmit}
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw',
                    maxWidth: 1040,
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
                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#fff' }}>
                        {isEditing ? `Edit Purchase — ${editPurchase?.ID}` : 'New Purchase Bill'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                    {isProcessedLocked && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', marginBottom: 14, borderRadius: 6, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', fontSize: 12.5, color: 'var(--erp-danger)' }}>
                            <Lock size={14} />
                            <span>This purchase has been <strong>Processed to Bincard</strong> and is read-only.</span>
                        </div>
                    )}

                    {/* Row 1: Vendor, Date, Supplier Invoice/Ref */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Vendor</label>
                            <SearchableSelect
                                options={vendorOptions}
                                value={vendorId}
                                onChange={setVendorId}
                                placeholder="Search vendor by name, TIN, phone..."
                                isDisabled={isProcessedLocked}
                            />
                            {selectedVendor && (
                                <div className="tabular-nums" style={{ fontSize: 11.5, marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                    <span style={{ color: 'var(--erp-muted)' }}>TIN: {selectedVendor.tin || '—'}</span>
                                    <span style={{ color: '#16a34a', fontWeight: 600 }}>Wallet: ETB {fmtETB(selectedVendor.wallet)}</span>
                                    <span style={{ color: selectedVendor.openAP > 0 ? 'var(--erp-warning)' : 'var(--erp-muted)', fontWeight: 600 }}>Open AP: ETB {fmtETB(selectedVendor.openAP)}</span>
                                </div>
                            )}
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Bill Date</label>
                            <input type="date" className="erp-input" style={{ width: '100%' }} value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} disabled={isProcessedLocked} required />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Supplier Invoice / Ref #</label>
                            <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="Supplier Ref / Inv #" value={refNumber} onChange={e => setRefNumber(e.target.value)} disabled={isProcessedLocked} />
                        </div>
                    </div>

                    {/* Row 2: Source Reference, FS #, MRC # */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr 1fr', gap: 12, marginBottom: 16 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Source Reference</label>
                            <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 6 }}>
                                <select className="erp-select" value={sourceType} onChange={e => setSourceType(e.target.value)} disabled={isProcessedLocked}>
                                    <option value="Direct">Direct</option>
                                    <option value="Purchase Order">Purchase Order</option>
                                    <option value="Import / LC">Import / LC</option>
                                    <option value="Proforma">Proforma</option>
                                </select>
                                <input type="text" className="erp-input" placeholder={sourceType === 'Direct' ? 'Optional source ID' : `${sourceType} #`} value={sourceRefId} onChange={e => setSourceRefId(e.target.value)} disabled={isProcessedLocked} />
                            </div>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Machine FS #</label>
                            <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="FS-000000" value={fsNumber} onChange={e => setFsNumber(e.target.value)} disabled={isProcessedLocked} />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>MRC #</label>
                            <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="MRC #" value={mrc} onChange={e => setMrc(e.target.value)} disabled={isProcessedLocked} />
                        </div>
                    </div>

                    {/* Line Items Header + Quick Scan */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12.5, fontWeight: 700 }}>Line Items ({lines.length})</span>
                        {!isProcessedLocked && (
                            <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                <input
                                    type="text"
                                    className="erp-input"
                                    style={{ width: 200 }}
                                    placeholder="Scan / type SKU + Enter..."
                                    value={skuInput}
                                    onChange={e => setSkuInput(e.target.value)}
                                    onKeyDown={handleSkuQuickAdd}
                                />
                                {onOpenScanner && (
                                    <button type="button" className="erp-btn" onClick={onOpenScanner}>
                                        <Scan size={13} /> Quick Scan
                                    </button>
                                )}
                                <button type="button" className="erp-btn active" onClick={addLine}>
                                    <Plus size={13} /> Add Line
                                </button>
                            </div>
                        )}
                    </div>

                    {/* 5-Column Line Items Grid (No Warehouse Column — Item-Based VAT %) */}
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'visible' }}>
                        <table className="table mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, textTransform: 'uppercase', color: 'var(--erp-muted)' }}>
                                <tr>
                                    <th style={{ padding: '8px 10px', width: '42%' }}>Item / SKU</th>
                                    <th style={{ padding: '8px 8px', width: '12%' }} className="text-end">Qty</th>
                                    <th style={{ padding: '8px 8px', width: '16%' }} className="text-end">Unit Cost</th>
                                    <th style={{ padding: '8px 8px', width: '12%' }} className="text-end">VAT (Item)</th>
                                    <th style={{ padding: '8px 10px', width: '14%' }} className="text-end">Line Total</th>
                                    <th style={{ padding: '8px 6px', width: '4%' }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {lines.map((row, idx) => (
                                    <tr key={idx} style={{ borderBottom: '1px solid var(--erp-border)' }}>
                                        <td style={{ padding: '8px 10px' }}>
                                            <SearchableSelect
                                                options={itemOptions}
                                                value={row.ItemId}
                                                onChange={val => handleLineChange(idx, 'ItemId', val)}
                                                placeholder="Select item..."
                                                isDisabled={isProcessedLocked}
                                            />
                                        </td>
                                        <td style={{ padding: '8px 8px' }}>
                                            <input type="number" step="any" min="0" className="erp-input text-end" style={{ width: '100%' }} value={row.Quantity} onChange={e => handleLineChange(idx, 'Quantity', e.target.value)} disabled={isProcessedLocked} />
                                        </td>
                                        <td style={{ padding: '8px 8px' }}>
                                            <input type="number" step="any" min="0" className="erp-input text-end" style={{ width: '100%' }} value={row.Price} onChange={e => handleLineChange(idx, 'Price', e.target.value)} disabled={isProcessedLocked} />
                                        </td>
                                        <td style={{ padding: '8px 8px' }} className="text-end">
                                            <div style={{ fontWeight: 600 }}>{row.taxPercentage || 0}%</div>
                                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>{fmtETB(row.VAT)}</div>
                                        </td>
                                        <td style={{ padding: '8px 10px', fontWeight: 700 }} className="text-end">
                                            ETB {fmtETB(row.TotalPrice)}
                                        </td>
                                        <td style={{ padding: '8px 6px' }} className="text-end">
                                            {!isProcessedLocked && lines.length > 1 && (
                                                <button type="button" className="erp-btn" style={{ padding: '4px 6px', color: 'var(--erp-danger)' }} onClick={() => removeLine(idx)}>
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Sticky Bottom Settlement & Totals Dock */}
                <div style={{ padding: '14px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 20, alignItems: 'start' }}>
                    {/* Left: 3-Way Settlement Mode */}
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700 }}>Settlement Mode</span>
                            <div className="erp-preset-group">
                                {[
                                    { id: 'full', label: 'Full Payment' },
                                    { id: 'partial', label: 'Partial Payment' },
                                    { id: 'credit', label: 'Credit Purchase (AP)' }
                                ].map(m => (
                                    <button key={m.id} type="button" disabled={isProcessedLocked} className={`erp-preset-btn ${settlementMode === m.id ? 'active' : ''}`} onClick={() => setSettlementMode(m.id)}>
                                        {m.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {settlementMode !== 'credit' ? (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: 8 }}>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                                            <label style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Payment Mode</label>
                                            {onOpenManagePM && (
                                                <button type="button" onClick={onOpenManagePM} style={{ background: 'none', border: 'none', padding: 0, fontSize: 11, color: 'var(--erp-accent-dk)', cursor: 'pointer', fontWeight: 600 }}>+ Manage</button>
                                            )}
                                        </div>
                                        <select className="erp-select" style={{ width: '100%' }} value={paymentMethodId} onChange={e => setPaymentMethodId(e.target.value)} disabled={isProcessedLocked} required>
                                            <option value="">Select mode...</option>
                                            {(paymentMethods || []).map(pm => (
                                                <option key={pm.id} value={pm.id}>
                                                    {pm.name}{pm.AccountNo ? ` (${pm.AccountNo})` : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: 11, color: 'var(--erp-muted)', marginBottom: 3 }}>Amount Paid (ETB)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            className="erp-input tabular-nums"
                                            style={{ width: '100%', fontWeight: 700 }}
                                            value={amountPaid}
                                            onChange={e => setAmountPaid(e.target.value)}
                                            readOnly={settlementMode === 'full' || isProcessedLocked}
                                        />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: 11, color: 'var(--erp-muted)', marginBottom: 3 }}>Bank Ref / Slip #</label>
                                        <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="FT / Check / Slip" value={bankRef} onChange={e => setBankRef(e.target.value)} disabled={isProcessedLocked} />
                                    </div>
                                </div>
                                {isWalletPM && selectedVendor && (
                                    <div className="tabular-nums" style={{ marginTop: 6, fontSize: 11.5, color: selectedVendor.wallet < paidNum ? 'var(--erp-danger)' : '#16a34a', fontWeight: 600 }}>
                                        Vendor Wallet Available: ETB {fmtETB(selectedVendor.wallet)}
                                        {selectedVendor.wallet < paidNum && ' (Insufficient — remainder will become AP Credit)'}
                                    </div>
                                )}
                                {settlementMode === 'partial' && remainingAP > 0.01 && (
                                    <div className="tabular-nums" style={{ marginTop: 6, fontSize: 11.5, color: 'var(--erp-warning)', fontWeight: 600 }}>
                                        Remaining ETB {fmtETB(remainingAP)} will be recorded as Open AP Credit.
                                    </div>
                                )}
                                {overflowWallet > 0.01 && !isWalletPM && (
                                    <div className="tabular-nums" style={{ marginTop: 6, fontSize: 11.5, color: '#0891b2', fontWeight: 600 }}>
                                        Overpayment ETB {fmtETB(overflowWallet)} will automatically be credited to Vendor Wallet.
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="tabular-nums" style={{ padding: '10px 12px', borderRadius: 6, border: '1px solid var(--erp-border)', background: 'var(--erp-card)', fontSize: 12, color: 'var(--erp-muted)' }}>
                                Full invoice total (<strong style={{ color: 'var(--erp-text)' }}>ETB {fmtETB(totals.grand)}</strong>) will be posted to Accounts Payable (Credit Purchases).
                            </div>
                        )}
                    </div>

                    {/* Right: Totals + Actions */}
                    <div className="tabular-nums" style={{ fontSize: 12.5 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ color: 'var(--erp-muted)' }}>Subtotal</span>
                            <strong>ETB {fmtETB(totals.sub)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <span style={{ color: 'var(--erp-muted)' }}>Input VAT ({totals.effVatPct}%)</span>
                            <strong>ETB {fmtETB(totals.vat)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', margin: 0 }}>
                                <input type="checkbox" checked={applyWithholding} onChange={e => setApplyWithholding(e.target.checked)} disabled={isProcessedLocked} />
                                <span>Apply {whtRate}% Withholding</span>
                            </label>
                            <span style={{ color: 'var(--erp-danger)', fontWeight: 600 }}>-ETB {fmtETB(totals.wht)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--erp-border)', fontSize: 16, fontWeight: 800, marginBottom: 10 }}>
                            <span>Grand Total</span>
                            <span style={{ color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(totals.grand)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                            {!isProcessedLocked && (
                                <button type="submit" className="erp-btn active" disabled={saving}>
                                    {saving ? 'Saving...' : isEditing ? 'Update Purchase' : settlementMode === 'credit' ? 'Save Credit Purchase' : 'Finalize & Save'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </form>
        </div>
    );
};

export default NewPurchaseModal;
