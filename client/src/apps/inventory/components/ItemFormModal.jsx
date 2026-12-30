import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { X, Plus, Upload, Trash2, RotateCcw } from 'lucide-react';
import API_URL from '../config';
import ZoomableItemImage from './ZoomableItemImage';

const API_INVENTORY = `${API_URL}/inventory`;
const MAX_IMAGE_BYTES = 500 * 1024; // 500 KB strict limit
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ItemFormModal = ({
    isOpen,
    onClose,
    onSubmit,
    isEditing = false,
    editItem = null,
    categories = [],
    models = [],
    sizes = [],
    codes = [],
    units = [],
    itemTypes = [],
    taxes = [],
    onRefreshLookups,
    saving = false,
    notify
}) => {
    const [isService, setIsService] = useState(false);
    const [categoryId, setCategoryId] = useState('');
    const [modelId, setModelId] = useState('');
    const [sizeId, setSizeId] = useState('');
    const [codeId, setCodeId] = useState('');
    const [unitId, setUnitId] = useState('');
    const [itemTypeId, setItemTypeId] = useState('');
    const [taxId, setTaxId] = useState('');
    const [description, setDescription] = useState('');
    const [manualDesc, setManualDesc] = useState(false);
    const [lowStockAlertQuantity, setLowStockAlertQuantity] = useState('0');

    // Pricing & Tax
    const [cost, setCost] = useState('');
    const [priceInputMode, setPriceInputMode] = useState('excl'); // 'excl' | 'incl'
    const [priceInput, setPriceInput] = useState('');

    // Image Upload
    const [imageData, setImageData] = useState(null);
    const [imageMeta, setImageMeta] = useState(null); // { name, kb }
    const [imageError, setImageError] = useState('');
    const fileInputRef = useRef(null);

    // Inline Quick-Add Lookup State
    const [quickAdd, setQuickAdd] = useState({ type: null, value: '', extra: '' });
    const [quickSaving, setQuickSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setImageError('');
        setQuickAdd({ type: null, value: '', extra: '' });

        if (isEditing && editItem) {
            const svc = Boolean(editItem.isService);
            setIsService(svc);
            setCategoryId(editItem.categoryId ? String(editItem.categoryId) : '');
            setModelId(editItem.modelId ? String(editItem.modelId) : '');
            setSizeId(editItem.sizeId ? String(editItem.sizeId) : '');
            setCodeId(editItem.codeId ? String(editItem.codeId) : '');
            setUnitId(editItem.unitId ? String(editItem.unitId) : '');
            setItemTypeId(editItem.itemTypeId ? String(editItem.itemTypeId) : '');
            setTaxId(editItem.taxId ? String(editItem.taxId) : '');
            setDescription(editItem.description || '');
            setManualDesc(true);
            setLowStockAlertQuantity(String(editItem.lowStockAlertQuantity || 0));
            setCost(String(editItem.cost || 0));
            setPriceInputMode('excl');
            setPriceInput(String(editItem.price || 0));
            setImageData(editItem.image || null);
            setImageMeta(editItem.image ? { name: 'Current Image', kb: (editItem.image.length * 0.75 / 1024).toFixed(1) } : null);
        } else {
            setIsService(false);
            setCategoryId('');
            setModelId('');
            setSizeId('');
            setCodeId('');
            setUnitId(units?.[0]?.unitId ? String(units[0].unitId) : '');
            setItemTypeId(itemTypes?.[0]?.id ? String(itemTypes[0].id) : '');
            setTaxId(taxes?.[0]?.id ? String(taxes[0].id) : '');
            setDescription('');
            setManualDesc(false);
            setLowStockAlertQuantity('5');
            setCost('0');
            setPriceInputMode('excl');
            setPriceInput('');
            setImageData(null);
            setImageMeta(null);
        }
    }, [isOpen, isEditing, editItem]);

    // Auto-compose description from Category - Model - Size for stockable products
    const autoComposedDesc = useMemo(() => {
        const cat = (categories || []).find(c => String(c.id) === String(categoryId))?.name;
        const mod = (models || []).find(m => String(m.id) === String(modelId))?.name;
        const sz = (sizes || []).find(s => String(s.id) === String(sizeId))?.name;
        return [cat, mod, sz].filter(Boolean).join(' - ');
    }, [categories, models, sizes, categoryId, modelId, sizeId]);

    useEffect(() => {
        if (!isService && !manualDesc && autoComposedDesc) {
            setDescription(autoComposedDesc);
        }
    }, [isService, manualDesc, autoComposedDesc]);

    // Live Pricing Calculations
    const selectedTax = (taxes || []).find(t => String(t.id) === String(taxId));
    const taxPct = parseFloat(selectedTax?.amount || 0);
    const numPriceIn = parseFloat(priceInput) || 0;
    const basePrice = priceInputMode === 'incl' && taxPct > 0
        ? numPriceIn / (1 + taxPct / 100)
        : numPriceIn;
    const taxAmt = basePrice * (taxPct / 100);
    const customerPrice = basePrice + taxAmt;
    const numCost = parseFloat(cost) || 0;
    const marginPct = basePrice > 0 && numCost > 0 ? ((basePrice - numCost) / basePrice) * 100 : null;

    const handleFileSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImageError('');

        if (!ALLOWED_TYPES.includes(file.type)) {
            setImageError(`Unsupported file type (${file.type || 'unknown'}). Allowed: PNG, JPEG, WebP.`);
            e.target.value = '';
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            setImageError(`File is too large (${(file.size / 1024).toFixed(1)} KB). Maximum allowed is 500 KB.`);
            e.target.value = '';
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            setImageData(reader.result);
            setImageMeta({ name: file.name, kb: (file.size / 1024).toFixed(1) });
        };
        reader.readAsDataURL(file);
    };

    const handleQuickAddSave = async () => {
        const val = quickAdd.value.trim();
        if (!val || !quickAdd.type) return;
        setQuickSaving(true);
        try {
            const endpointMap = {
                category: { url: `${API_INVENTORY}/categories`, body: { name: val }, setId: setCategoryId },
                model: { url: `${API_INVENTORY}/models`, body: { name: val }, setId: setModelId },
                size: { url: `${API_INVENTORY}/sizes`, body: { name: val }, setId: setSizeId },
                code: { url: `${API_INVENTORY}/codes`, body: { name: val }, setId: setCodeId },
                unit: { url: `${API_INVENTORY}/units`, body: { name: val, unitCode: quickAdd.extra.trim() || val.slice(0, 4).toUpperCase() }, setId: setUnitId },
                itemType: { url: `${API_INVENTORY}/itemtypes`, body: { name: val }, setId: setItemTypeId }
            };
            const cfg = endpointMap[quickAdd.type];
            const res = await axios.post(cfg.url, cfg.body);
            await (onRefreshLookups && onRefreshLookups());
            if (res.data?.id) cfg.setId(String(res.data.id));
            notify && notify(`Added "${val}"`, 'success');
            setQuickAdd({ type: null, value: '', extra: '' });
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to add lookup item', 'error');
        } finally {
            setQuickSaving(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (imageError) return;
        onSubmit({
            description: description.trim(),
            isService,
            categoryId: categoryId || null,
            modelId: isService ? null : (modelId || null),
            sizeId: isService ? null : (sizeId || null),
            codeId: codeId || null,
            unitId: unitId || null,
            itemTypeId: itemTypeId || null,
            taxId: taxId || null,
            cost: Number(numCost.toFixed(2)),
            price: Number(basePrice.toFixed(2)),
            lowStockAlertQuantity: isService ? 0 : (parseFloat(lowStockAlertQuantity) || 0),
            image: imageData
        });
    };

    if (!isOpen) return null;

    const renderQuickAddTrigger = (type, label) => (
        <button
            type="button"
            onClick={() => setQuickAdd(quickAdd.type === type ? { type: null, value: '', extra: '' } : { type, value: '', extra: '' })}
            style={{ background: 'none', border: 'none', padding: 0, fontSize: 11, color: 'var(--erp-accent-dk)', cursor: 'pointer', fontWeight: 700 }}
        >
            + Add {label}
        </button>
    );

    return (
        <div className="modal-overlay" style={{ zIndex: 1210 }}>
            <form
                onSubmit={handleSubmit}
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw',
                    maxWidth: 880,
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
                        {isEditing ? `Edit Item — ${editItem?.id}` : 'New Catalog Item'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                    {/* Product vs Service Switch */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                        <div className="erp-preset-group">
                            <button type="button" className={`erp-preset-btn ${!isService ? 'active' : ''}`} onClick={() => setIsService(false)}>
                                Stockable Product
                            </button>
                            <button type="button" className={`erp-preset-btn ${isService ? 'active' : ''}`} onClick={() => setIsService(true)}>
                                Service Item
                            </button>
                        </div>
                        <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>
                            {isService ? 'Services skip Model, Size, Code & stock alerts.' : 'Description auto-generates from Category - Model - Size.'}
                        </span>
                    </div>

                    {/* Inline Quick-Add Bar (when active) */}
                    {quickAdd.type && (
                        <div style={{ padding: '10px 12px', marginBottom: 12, borderRadius: 6, background: 'var(--erp-accent-tint)', border: '1px solid var(--erp-accent)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12, fontWeight: 700 }}>Quick Add {quickAdd.type}:</span>
                            <input
                                type="text"
                                className="erp-input"
                                style={{ flex: 1, minWidth: 160 }}
                                placeholder="Enter name..."
                                value={quickAdd.value}
                                onChange={e => setQuickAdd(p => ({ ...p, value: e.target.value }))}
                                autoFocus
                            />
                            {quickAdd.type === 'unit' && (
                                <input
                                    type="text"
                                    className="erp-input"
                                    style={{ width: 90 }}
                                    placeholder="Code (PCS)"
                                    value={quickAdd.extra}
                                    onChange={e => setQuickAdd(p => ({ ...p, extra: e.target.value }))}
                                />
                            )}
                            <button type="button" className="erp-btn active" disabled={quickSaving} onClick={handleQuickAddSave}>
                                {quickSaving ? 'Saving...' : 'Save'}
                            </button>
                            <button type="button" className="erp-btn" onClick={() => setQuickAdd({ type: null, value: '', extra: '' })}>Cancel</button>
                        </div>
                    )}

                    {/* Classification Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 12 }}>
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Category *</label>
                                {renderQuickAddTrigger('category', '')}
                            </div>
                            <select className="erp-select" style={{ width: '100%' }} value={categoryId} onChange={e => setCategoryId(e.target.value)} required>
                                <option value="">Select category...</option>
                                {(categories || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>

                        {!isService && (
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                    <label style={{ fontSize: 11.5, fontWeight: 700 }}>Model *</label>
                                    {renderQuickAddTrigger('model', '')}
                                </div>
                                <select className="erp-select" style={{ width: '100%' }} value={modelId} onChange={e => setModelId(e.target.value)} required={!isService}>
                                    <option value="">Select model...</option>
                                    {(models || []).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                                </select>
                            </div>
                        )}

                        {!isService && (
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                    <label style={{ fontSize: 11.5, fontWeight: 700 }}>Size</label>
                                    {renderQuickAddTrigger('size', '')}
                                </div>
                                <select className="erp-select" style={{ width: '100%' }} value={sizeId} onChange={e => setSizeId(e.target.value)}>
                                    <option value="">Optional size...</option>
                                    {(sizes || []).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                </select>
                            </div>
                        )}

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <label style={{ fontSize: 11.5, fontWeight: 700 }}>SKU / Code {!isService && '*'}</label>
                                {renderQuickAddTrigger('code', '')}
                            </div>
                            <select className="erp-select" style={{ width: '100%' }} value={codeId} onChange={e => setCodeId(e.target.value)} required={!isService}>
                                <option value="">{isService ? 'Optional code...' : 'Select code...'}</option>
                                {(codes || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Unit *</label>
                                {renderQuickAddTrigger('unit', '')}
                            </div>
                            <select className="erp-select" style={{ width: '100%' }} value={unitId} onChange={e => setUnitId(e.target.value)} required>
                                <option value="">Select unit...</option>
                                {(units || []).map(u => <option key={u.unitId} value={u.unitId}>{u.name}{u.unitCode ? ` (${u.unitCode})` : ''}</option>)}
                            </select>
                        </div>

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Item Type</label>
                                {renderQuickAddTrigger('itemType', '')}
                            </div>
                            <select className="erp-select" style={{ width: '100%' }} value={itemTypeId} onChange={e => setItemTypeId(e.target.value)}>
                                <option value="">Optional type...</option>
                                {(itemTypes || []).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                        </div>
                    </div>

                    {/* Auto-Generated Editable Description + Alert Qty */}
                    <div style={{ display: 'grid', gridTemplateColumns: isService ? '1fr' : '2.2fr 1fr', gap: 12, marginBottom: 14 }}>
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Description *</label>
                                {!isService && manualDesc && autoComposedDesc && (
                                    <button
                                        type="button"
                                        className="erp-btn"
                                        style={{ fontSize: 10.5, padding: '2px 7px' }}
                                        onClick={() => { setManualDesc(false); setDescription(autoComposedDesc); }}
                                    >
                                        <RotateCcw size={11} /> Reset to Auto
                                    </button>
                                )}
                            </div>
                            <input
                                type="text"
                                className="erp-input"
                                style={{ width: '100%', fontWeight: 600 }}
                                placeholder={isService ? 'Enter service name / description...' : 'Auto-composed from Category - Model - Size'}
                                value={description}
                                onChange={e => { setManualDesc(true); setDescription(e.target.value); }}
                                required
                            />
                        </div>
                        {!isService && (
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Low Stock Alert Qty</label>
                                <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    className="erp-input tabular-nums"
                                    style={{ width: '100%' }}
                                    value={lowStockAlertQuantity}
                                    onChange={e => setLowStockAlertQuantity(e.target.value)}
                                />
                            </div>
                        )}
                    </div>

                    {/* Pricing & Tax Panel */}
                    <div className="erp-card" style={{ padding: 12, marginBottom: 14 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                            <span style={{ fontSize: 12, fontWeight: 700 }}>Pricing &amp; Tax</span>
                            <div className="erp-preset-group">
                                <button type="button" className={`erp-preset-btn ${priceInputMode === 'excl' ? 'active' : ''}`} onClick={() => setPriceInputMode('excl')}>Excl. Tax (Base)</button>
                                <button type="button" className={`erp-preset-btn ${priceInputMode === 'incl' ? 'active' : ''}`} onClick={() => setPriceInputMode('incl')}>Incl. Tax</button>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: 10 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11, color: 'var(--erp-muted)', marginBottom: 3 }}>Unit Cost (ETB)</label>
                                <input type="number" step="0.01" min="0" className="erp-input tabular-nums" style={{ width: '100%' }} value={cost} onChange={e => setCost(e.target.value)} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11, color: 'var(--erp-muted)', marginBottom: 3 }}>Tax Class *</label>
                                <select className="erp-select" style={{ width: '100%' }} value={taxId} onChange={e => setTaxId(e.target.value)} required>
                                    <option value="">Select tax...</option>
                                    {(taxes || []).map(t => <option key={t.id} value={t.id}>{t.name} ({t.amount}%)</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11, color: 'var(--erp-muted)', marginBottom: 3 }}>
                                    Selling Price ({priceInputMode === 'incl' ? 'Incl. Tax' : 'Base Excl. Tax'}) *
                                </label>
                                <input type="number" step="0.01" min="0" className="erp-input tabular-nums" style={{ width: '100%', fontWeight: 700 }} value={priceInput} onChange={e => setPriceInput(e.target.value)} required />
                            </div>
                        </div>

                        <div className="tabular-nums" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12, paddingTop: 8, borderTop: '1px solid var(--erp-border)' }}>
                            <span>Base: <strong>ETB {fmtETB(basePrice)}</strong></span>
                            <span>Tax ({taxPct}%): <strong>ETB {fmtETB(taxAmt)}</strong></span>
                            <span>Customer Price: <strong style={{ color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(customerPrice)}</strong></span>
                            {marginPct !== null && (
                                <span style={{ marginLeft: 'auto', fontWeight: 700, color: marginPct < 0 ? 'var(--erp-danger)' : '#16a34a' }}>
                                    Gross Margin: {marginPct.toFixed(1)}%
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Item Image Upload (Strict 500 KB Limit) */}
                    <div className="erp-card" style={{ padding: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                            <ZoomableItemImage src={imageData} alt={description || 'Preview'} caption={imageMeta?.name || description} size={58} radius={8} />
                            <div style={{ flex: 1, minWidth: 200 }}>
                                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 2 }}>Item Image (PNG, JPEG, WebP · Max 500 KB)</div>
                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                    {imageMeta ? `${imageMeta.name} (${imageMeta.kb} KB)` : 'No image uploaded.'}
                                </div>
                                {imageError && (
                                    <div style={{ fontSize: 11.5, color: 'var(--erp-danger)', fontWeight: 600, marginTop: 4 }}>{imageError}</div>
                                )}
                            </div>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleFileSelect} />
                                <button type="button" className="erp-btn" onClick={() => fileInputRef.current?.click()}>
                                    <Upload size={13} /> {imageData ? 'Change Image' : 'Upload Image'}
                                </button>
                                {imageData && (
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => { setImageData(null); setImageMeta(null); setImageError(''); }}>
                                        <Trash2 size={13} /> Remove
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="erp-btn active" disabled={saving || Boolean(imageError)}>
                        {saving ? 'Saving...' : isEditing ? 'Update Item' : 'Create Item'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ItemFormModal;
