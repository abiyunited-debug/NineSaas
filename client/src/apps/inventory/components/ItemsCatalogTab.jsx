import React, { useState, useMemo, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { Plus, Columns, Scan, TrendingUp, Upload, Download, X, RotateCcw } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import ZoomableItemImage from './ZoomableItemImage';

const API_INVENTORY = `${API_URL}/inventory`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ItemsCatalogTab = ({
    items = [],
    categories = [],
    stockFilter = 'all',
    setStockFilter,
    onRowClick,
    onNewItem,
    onOpenScanner,
    onRefreshAll,
    canAdd = false,
    canEdit = false,
    notify
}) => {
    const [catFilter, setCatFilter] = useState('');
    const [typeFilter, setTypeFilter] = useState('all'); // all | products | services
    const [showCostMargin, setShowCostMargin] = useState(false);
    const [showModelSize, setShowModelSize] = useState(false);

    // Bulk Price Update Modal
    const [showBulkPrice, setShowBulkPrice] = useState(false);
    const [bulkCatId, setBulkCatId] = useState('');
    const [bulkMode, setBulkMode] = useState('pct_inc'); // pct_inc | pct_dec | fixed_add
    const [bulkValue, setBulkValue] = useState('');
    const [bulkSaving, setBulkSaving] = useState(false);

    const fileImportRef = useRef(null);

    const filtered = useMemo(() => {
        return (items || []).filter(i => {
            if (catFilter && String(i.categoryId || '') !== String(catFilter)) return false;
            if (typeFilter === 'products' && i.isService) return false;
            if (typeFilter === 'services' && !i.isService) return false;

            if (stockFilter !== 'all') {
                if (i.isService) return false;
                const onHand = parseFloat(i.qtyOnHand || 0);
                const alertQty = parseFloat(i.lowStockAlertQuantity || 0);
                if (stockFilter === 'out' && onHand > 0) return false;
                if (stockFilter === 'low' && !(onHand > 0 && alertQty > 0 && onHand <= alertQty)) return false;
                if (stockFilter === 'healthy' && !(onHand > 0 && (alertQty <= 0 || onHand > alertQty))) return false;
            }
            return true;
        });
    }, [items, catFilter, typeFilter, stockFilter]);

    // Bulk price preview
    const bulkPreview = useMemo(() => {
        const val = parseFloat(bulkValue);
        if (isNaN(val) || val <= 0) return [];
        const scope = (items || []).filter(i => !bulkCatId || String(i.categoryId) === String(bulkCatId));
        return scope.map(i => {
            const oldP = parseFloat(i.price || 0);
            let newP = oldP;
            if (bulkMode === 'pct_inc') newP = oldP * (1 + val / 100);
            else if (bulkMode === 'pct_dec') newP = Math.max(0, oldP * (1 - val / 100));
            else if (bulkMode === 'fixed_add') newP = oldP + val;
            return { id: i.id, description: i.description, oldPrice: oldP, newPrice: Number(newP.toFixed(2)) };
        });
    }, [items, bulkCatId, bulkMode, bulkValue]);

    const handleBulkPriceApply = async () => {
        if (bulkPreview.length === 0) return;
        setBulkSaving(true);
        try {
            const payload = bulkPreview.map(p => ({ id: p.id, price: p.newPrice }));
            const res = await axios.put(`${API_INVENTORY}/items/prices/bulk`, payload);
            notify && notify(res.data?.message || `Updated ${bulkPreview.length} prices`, 'success');
            setShowBulkPrice(false);
            setBulkValue('');
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Bulk price update failed', 'error');
        } finally {
            setBulkSaving(false);
        }
    };

    const handleExportExcel = () => {
        const rows = filtered.map(i => ({
            ID: i.id,
            SKU: i.codeName || '',
            Description: i.description,
            Category: i.categoryName || '',
            Model: i.modelName || '',
            Size: i.sizeName || '',
            Unit: i.unitName || '',
            Type: i.isService ? 'Service' : 'Product',
            OnHand: i.isService ? '' : Number(i.qtyOnHand || 0),
            Available: i.isService ? '' : Number(i.qtyAvailable || 0),
            UnitCost: Number(i.effectiveCost || i.cost || 0),
            BasePrice: Number(i.price || 0),
            TaxPct: Number(i.taxAmount || 0)
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Items');
        XLSX.writeFile(wb, 'NineInventory_Items_Catalog.xlsx');
    };

    const handleImportFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const data = await file.arrayBuffer();
            const wb = XLSX.read(data);
            const ws = wb.Sheets[wb.SheetNames[0]];
            const json = XLSX.utils.sheet_to_json(ws);
            if (!json.length) {
                notify && notify('No rows found in uploaded file', 'error');
                return;
            }
            const payload = json.map(r => ({
                description: r.Description || r.description || r.Name || r.name || 'Imported Item',
                price: parseFloat(r.BasePrice ?? r.Price ?? r.price ?? 0) || 0,
                isService: String(r.Type || r.isService || '').toLowerCase() === 'service' || r.isService === true
            }));
            await axios.post(`${API_INVENTORY}/items/bulk`, payload);
            notify && notify(`Imported ${payload.length} items`, 'success');
            onRefreshAll && onRefreshAll();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Import failed', 'error');
        } finally {
            e.target.value = '';
        }
    };

    return (
        <div>
            {/* Toolbar */}
            <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                <select className="erp-select" value={catFilter} onChange={e => setCatFilter(e.target.value)}>
                    <option value="">All Categories</option>
                    {(categories || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>

                <div className="erp-preset-group">
                    {[
                        { id: 'all', label: 'All' },
                        { id: 'products', label: 'Products' },
                        { id: 'services', label: 'Services' }
                    ].map(tp => (
                        <button key={tp.id} type="button" className={`erp-preset-btn ${typeFilter === tp.id ? 'active' : ''}`} onClick={() => setTypeFilter(tp.id)}>
                            {tp.label}
                        </button>
                    ))}
                </div>

                <div className="erp-preset-group">
                    {[
                        { id: 'all', label: 'All Stock' },
                        { id: 'healthy', label: 'Healthy' },
                        { id: 'low', label: 'Low' },
                        { id: 'out', label: 'Out' }
                    ].map(sf => (
                        <button key={sf.id} type="button" className={`erp-preset-btn ${stockFilter === sf.id ? 'active' : ''}`} onClick={() => setStockFilter && setStockFilter(sf.id)}>
                            {sf.label}
                        </button>
                    ))}
                </div>

                <button type="button" className={`erp-btn ${showCostMargin ? 'active' : ''}`} onClick={() => setShowCostMargin(v => !v)}>
                    <Columns size={13} /> Cost &amp; Margin
                </button>
                <button type="button" className={`erp-btn ${showModelSize ? 'active' : ''}`} onClick={() => setShowModelSize(v => !v)}>
                    <Columns size={13} /> Model &amp; Size
                </button>

                {(catFilter || typeFilter !== 'all' || stockFilter !== 'all') && (
                    <button type="button" className="erp-btn" onClick={() => { setCatFilter(''); setTypeFilter('all'); setStockFilter && setStockFilter('all'); }}>
                        <RotateCcw size={13} /> Reset
                    </button>
                )}

                <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                    {onOpenScanner && (
                        <button type="button" className="erp-btn" onClick={onOpenScanner}><Scan size={13} /> Scan QR</button>
                    )}
                    {canEdit && (
                        <button type="button" className="erp-btn" onClick={() => setShowBulkPrice(true)}><TrendingUp size={13} /> Bulk Price</button>
                    )}
                    {canAdd && (
                        <>
                            <input ref={fileImportRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleImportFile} />
                            <button type="button" className="erp-btn" onClick={() => fileImportRef.current?.click()}><Upload size={13} /> Import</button>
                        </>
                    )}
                    <button type="button" className="erp-btn" onClick={handleExportExcel}><Download size={13} /> Excel</button>
                    {canAdd && onNewItem && (
                        <button type="button" className="erp-btn active" onClick={onNewItem}><Plus size={13} /> New Item</button>
                    )}
                </div>
            </div>

            {/* DataTable (No Actions Column — Click Row for Item Detail View) */}
            <DataTableWrapper
                id="inv-items-catalog-dt"
                dataKey={`inv-items-${catFilter}-${typeFilter}-${stockFilter}-${showCostMargin ? 1 : 0}-${showModelSize ? 1 : 0}-${filtered.length}`}
                pageLength={15}
                order={[[0, 'desc']]}
                exportTitle="Inventory_Items_Catalog"
            >
                <thead>
                    <tr>
                        <th>SKU · ID</th>
                        <th>Description · Category</th>
                        {showModelSize && <th>Model · Size</th>}
                        <th>Unit · Type</th>
                        <th className="text-end">Available / On Hand</th>
                        {showCostMargin && <th className="text-end">Cost · Margin</th>}
                        <th className="text-end">Price (Incl. Tax)</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(item => {
                        const basePrice = parseFloat(item.price || 0);
                        const taxPct = parseFloat(item.taxAmount || 0);
                        const inclPrice = basePrice * (1 + taxPct / 100);
                        const unitCost = parseFloat(item.effectiveCost ?? item.cost ?? 0);
                        const marginPct = basePrice > 0 && unitCost > 0 ? ((basePrice - unitCost) / basePrice) * 100 : null;
                        const onHand = parseFloat(item.qtyOnHand || 0);
                        const avail = parseFloat(item.qtyAvailable || 0);
                        const alertQty = parseFloat(item.lowStockAlertQuantity || 0);
                        const stockColor = item.isService
                            ? 'var(--erp-muted)'
                            : onHand <= 0
                                ? 'var(--erp-danger)'
                                : (alertQty > 0 && onHand <= alertQty ? 'var(--erp-warning)' : '#16a34a');
                        const numId = parseInt(String(item.id || '').replace(/\D/g, ''), 10) || 0;

                        return (
                            <tr key={item.id} style={{ cursor: 'pointer' }} onClick={() => onRowClick && onRowClick(item)}>
                                <td data-order={numId}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                        <ZoomableItemImage src={item.image} alt={item.description} caption={`${item.codeName || item.id} — ${item.description}`} size={36} radius={6} />
                                        <div>
                                            <div className="erp-id-accent">{item.codeName || item.id}</div>
                                            <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{item.id}</div>
                                        </div>
                                    </div>
                                </td>
                                <td>
                                    <div style={{ fontWeight: 600 }}>{item.description}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{item.categoryName || 'Uncategorized'}</div>
                                </td>
                                {showModelSize && (
                                    <td>
                                        <div>{item.modelName || '—'}</div>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{item.sizeName || '—'}</div>
                                    </td>
                                )}
                                <td>
                                    <div>{item.unitName || '—'}</div>
                                    <div style={{ fontSize: 11, color: item.isService ? '#0891b2' : 'var(--erp-muted)', fontWeight: item.isService ? 600 : 400 }}>
                                        {item.isService ? 'Service' : (item.itemType || 'Product')}
                                    </div>
                                </td>
                                <td className="text-end" data-order={item.isService ? -1 : avail}>
                                    {item.isService ? (
                                        <span style={{ color: 'var(--erp-muted)', fontSize: 12 }}>Service</span>
                                    ) : (
                                        <>
                                            <div style={{ fontWeight: 700, color: stockColor }}>{avail} / {onHand}</div>
                                            {parseFloat(item.qtyCommitted || 0) > 0 && (
                                                <div style={{ fontSize: 10.5, color: 'var(--erp-warning)' }}>Committed: {item.qtyCommitted}</div>
                                            )}
                                        </>
                                    )}
                                </td>
                                {showCostMargin && (
                                    <td className="text-end" data-order={unitCost}>
                                        <div>ETB {fmtETB(unitCost)}</div>
                                        <div style={{ fontSize: 11, color: marginPct !== null && marginPct < 0 ? 'var(--erp-danger)' : '#16a34a', fontWeight: 600 }}>
                                            {marginPct !== null ? `${marginPct.toFixed(1)}%` : '—'}
                                        </div>
                                    </td>
                                )}
                                <td className="text-end" data-order={inclPrice}>
                                    <div style={{ fontWeight: 700 }}>ETB {fmtETB(inclPrice)}</div>
                                    <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>Base {fmtETB(basePrice)} · {taxPct}%</div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>

            {/* Bulk Price Update Modal */}
            {showBulkPrice && (
                <div className="modal-overlay" style={{ zIndex: 1240 }}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 620, maxHeight: '88vh', background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>Bulk Price Update</h3>
                            <button type="button" onClick={() => setShowBulkPrice(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 14 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Category Scope</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={bulkCatId} onChange={e => setBulkCatId(e.target.value)}>
                                        <option value="">All Categories</option>
                                        {(categories || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Adjustment Mode</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={bulkMode} onChange={e => setBulkMode(e.target.value)}>
                                        <option value="pct_inc">% Increase</option>
                                        <option value="pct_dec">% Decrease</option>
                                        <option value="fixed_add">+ Fixed ETB</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Value ({bulkMode === 'fixed_add' ? 'ETB' : '%'})</label>
                                    <input type="number" step="0.01" min="0" className="erp-input tabular-nums" style={{ width: '100%' }} value={bulkValue} onChange={e => setBulkValue(e.target.value)} placeholder="e.g. 10" />
                                </div>
                            </div>

                            {bulkPreview.length > 0 && (
                                <div style={{ border: '1px solid var(--erp-border)', borderRadius: 6, maxHeight: 280, overflowY: 'auto' }}>
                                    <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                                        <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)' }}>
                                            <tr><th>Item</th><th className="text-end">Current Base</th><th className="text-end">New Base</th></tr>
                                        </thead>
                                        <tbody>
                                            {bulkPreview.slice(0, 50).map(r => (
                                                <tr key={r.id}>
                                                    <td>{r.description}</td>
                                                    <td className="text-end">ETB {fmtETB(r.oldPrice)}</td>
                                                    <td className="text-end" style={{ fontWeight: 700, color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(r.newPrice)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 12, color: 'var(--erp-muted)' }}>{bulkPreview.length} item(s) affected</span>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                                <button type="button" className="erp-btn" onClick={() => setShowBulkPrice(false)}>Cancel</button>
                                <button type="button" className="erp-btn active" disabled={bulkSaving || bulkPreview.length === 0} onClick={handleBulkPriceApply}>
                                    {bulkSaving ? 'Applying...' : 'Apply Price Update'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ItemsCatalogTab;
