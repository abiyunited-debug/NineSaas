import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { Package, Plus, Scan } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission } from '../../../utils/authUtils';
import { calendarModeLabel, useCalendarMode } from '../../../utils/calendarMode';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import QRScannerModal from '../components/QRScannerModal';
import ItemsCatalogTab from '../components/ItemsCatalogTab';
import StockMatrixTab from '../components/StockMatrixTab';
import AdjustmentsStockTab from '../components/AdjustmentsStockTab';
import CatalogSetupTab from '../components/CatalogSetupTab';
import ItemDetailModal from '../components/ItemDetailModal';
import ItemFormModal from '../components/ItemFormModal';

const API_INVENTORY = `${API_URL}/inventory`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Inventory = ({ user }) => {
    const { t } = useLanguage();
    const canAdd = hasPermission(user, 'inventory', 'add');
    const canEdit = hasPermission(user, 'inventory', 'edit');
    const canDelete = hasPermission(user, 'inventory', 'delete');

    const canViewTab = useCallback((tabId) => {
        if (tabId === 'Adjustments') {
            return hasTabPermission(user, 'inventory', 'Adjustments') || hasTabPermission(user, 'inventory', 'BeginBalances');
        }
        if (tabId === 'CatalogSetup') {
            return (
                hasTabPermission(user, 'inventory', 'CatalogSetup') ||
                ['Categories', 'Models', 'Sizes', 'Codes', 'Units', 'Item Types', 'Taxes'].some(old => hasTabPermission(user, 'inventory', old))
            );
        }
        return hasTabPermission(user, 'inventory', tabId);
    }, [user]);

    const ALL_TABS = useMemo(() => [
        { id: 'Items', label: t('Items Catalog', 'Items Catalog') },
        { id: 'Quantities', label: t('Stock & Quantities', 'Stock & Quantities') },
        { id: 'Adjustments', label: t('Adjustments & Opening Stock', 'Adjustments & Opening Stock') },
        { id: 'CatalogSetup', label: t('Catalog Setup', 'Catalog Setup') }
    ], [t]);

    const allowedTabs = ALL_TABS.filter(tab => canViewTab(tab.id));
    const [activeTab, setActiveTab] = useState(() => allowedTabs[0]?.id || 'Items');

    useEffect(() => {
        if (allowedTabs.length > 0 && !canViewTab(activeTab)) {
            setActiveTab(allowedTabs[0].id);
        }
    }, [user, activeTab, allowedTabs, canViewTab]);

    // Data state
    const [items, setItems] = useState([]);
    const [quantities, setQuantities] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [categories, setCategories] = useState([]);
    const [models, setModels] = useState([]);
    const [sizes, setSizes] = useState([]);
    const [codes, setCodes] = useState([]);
    const [units, setUnits] = useState([]);
    const [itemTypes, setItemTypes] = useState([]);
    const [taxes, setTaxes] = useState([]);
    const [adjustments, setAdjustments] = useState([]);
    const [beginBalances, setBeginBalances] = useState([]);
    const [transfers, setTransfers] = useState([]);
    const [bincards, setBincards] = useState([]);

    // UI state
    const [notification, setNotification] = useState(null);
    const [stockFilter, setStockFilter] = useState('all');
    const [selectedItem, setSelectedItem] = useState(null);
    const [showItemForm, setShowItemForm] = useState(false);
    const [isEditingItem, setIsEditingItem] = useState(false);
    const [editItem, setEditItem] = useState(null);
    const [savingItem, setSavingItem] = useState(false);
    const [showScanner, setShowScanner] = useState(false);
    const [externalModalTrigger, setExternalModalTrigger] = useState(null);
    const [calendarMode, , toggleCalendar] = useCalendarMode();

    const notify = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3500);
    }, []);

    const fetchLookups = useCallback(async () => {
        try {
            const [catRes, modRes, szRes, cdRes, unRes, itRes, txRes, whRes] = await Promise.all([
                axios.get(`${API_INVENTORY}/categories`),
                axios.get(`${API_INVENTORY}/models`),
                axios.get(`${API_INVENTORY}/sizes`),
                axios.get(`${API_INVENTORY}/codes`),
                axios.get(`${API_INVENTORY}/units`),
                axios.get(`${API_INVENTORY}/itemtypes`),
                axios.get(`${API_INVENTORY}/taxes`),
                axios.get(`${API_INVENTORY}/warehouses`)
            ]);
            setCategories(catRes.data || []);
            setModels(modRes.data || []);
            setSizes(szRes.data || []);
            setCodes(cdRes.data || []);
            setUnits(unRes.data || []);
            setItemTypes(itRes.data || []);
            setTaxes(txRes.data || []);
            setWarehouses(whRes.data || []);
        } catch (err) {
            notify('Error loading catalog setup tables', 'error');
        }
    }, [notify]);

    const fetchAllData = useCallback(async () => {
        try {
            const [, itmRes, qtyRes, adjRes, begRes, trRes] = await Promise.all([
                fetchLookups(),
                axios.get(`${API_INVENTORY}/items`),
                axios.get(`${API_INVENTORY}/quantities`),
                axios.get(`${API_INVENTORY}/adjustments`),
                axios.get(`${API_INVENTORY}/beginbalances`),
                axios.get(`${API_INVENTORY}/transfers`)
            ]);
            setItems(itmRes.data || []);
            setQuantities(qtyRes.data || []);
            setAdjustments(adjRes.data || []);
            setBeginBalances(begRes.data || []);
            setTransfers(trRes.data || []);
        } catch (err) {
            notify('Error loading inventory data', 'error');
        }
    }, [fetchLookups, notify]);

    // Lazy-load bincards only when an item detail modal is opened
    const bincardsLoadedRef = React.useRef(false);
    useEffect(() => {
        if (!selectedItem || bincardsLoadedRef.current) return;
        bincardsLoadedRef.current = true;
        axios.get(`${API_INVENTORY}/bincards`)
            .then(res => setBincards(res.data || []))
            .catch(() => { bincardsLoadedRef.current = false; });
    }, [selectedItem]);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    const quantityByItemId = useMemo(() => {
        const m = new Map();
        for (const q of quantities || []) m.set(String(q.itemsId), q);
        return m;
    }, [quantities]);

    // 4-KPI Summary Strip
    const kpis = useMemo(() => {
        let productsCount = 0;
        let servicesCount = 0;
        let costValuation = 0;
        let lowCount = 0;
        let outCount = 0;
        let committedTotal = 0;

        for (const i of items || []) {
            if (i.isService) {
                servicesCount += 1;
                continue;
            }
            productsCount += 1;
            const onHand = parseFloat(i.qtyOnHand || 0);
            const committed = parseFloat(i.qtyCommitted || 0);
            const alertQty = parseFloat(i.lowStockAlertQuantity || 0);
            const cost = parseFloat(i.effectiveCost ?? i.cost ?? 0);

            costValuation += Math.max(0, onHand) * cost;
            committedTotal += Math.max(0, committed);
            if (onHand <= 0) outCount += 1;
            else if (alertQty > 0 && onHand <= alertQty) lowCount += 1;
        }
        return {
            totalItems: productsCount + servicesCount,
            productsCount,
            servicesCount,
            costValuation,
            lowCount,
            outCount,
            committedTotal
        };
    }, [items]);

    const handleSaveItem = async (payload) => {
        setSavingItem(true);
        try {
            if (isEditingItem && editItem?.id) {
                await axios.put(`${API_INVENTORY}/items/${editItem.id}`, payload);
                notify('Item updated successfully', 'success');
            } else {
                await axios.post(`${API_INVENTORY}/items`, payload);
                notify('Item created successfully', 'success');
            }
            setShowItemForm(false);
            setIsEditingItem(false);
            setEditItem(null);
            await fetchAllData();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to save item', 'error');
        } finally {
            setSavingItem(false);
        }
    };

    const handleDeleteItem = async (itemId) => {
        try {
            await axios.delete(`${API_INVENTORY}/items/${itemId}`);
            notify('Item deleted successfully', 'success');
            setSelectedItem(null);
            await fetchAllData();
        } catch (err) {
            notify(err.response?.data?.error || 'Cannot delete item', 'error');
        }
    };

    const handleTriggerStockAction = (type, item) => {
        setSelectedItem(null);
        setActiveTab('Adjustments');
        setExternalModalTrigger({ type, itemId: item?.id || '' });
    };

    // Calendar mode synced globally via useCalendarMode()

    return (
        <div className="erp-analytics-page" style={{ paddingTop: 12 }}>
            {notification && (
                <div style={{
                    position: 'fixed', top: 64, right: 20, zIndex: 99999, padding: '10px 16px',
                    borderRadius: 8, fontWeight: 600, fontSize: 13, color: '#fff',
                    background: notification.type === 'error' ? '#dc3545' : '#16a34a',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.22)'
                }}>
                    {notification.message}
                </div>
            )}

            {/* Header */}
            <div className="erp-header-bar no-print">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ background: 'var(--erp-accent-tint)', color: 'var(--erp-accent-dk)', padding: 9, borderRadius: 8, border: '1px solid var(--erp-border)' }}>
                        <Package size={20} />
                    </div>
                    <div>
                        <h1 className="erp-page-title">{t('inventory.title', 'Inventory & Catalog')}</h1>
                        <p className="erp-page-sub">{t('inventory.subtitle', 'Items catalog, multi-warehouse stock matrix, adjustments, transfers, and setup')}</p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="erp-btn" onClick={toggleCalendar}>
                        {calendarModeLabel(calendarMode)}
                    </button>
                    <button type="button" className="erp-btn" onClick={() => setShowScanner(true)}>
                        <Scan size={14} /> Scan QR
                    </button>
                    {canAdd && (
                        <button type="button" className="erp-btn active" onClick={() => { setIsEditingItem(false); setEditItem(null); setShowItemForm(true); }}>
                            <Plus size={14} /> New Item
                        </button>
                    )}
                </div>
            </div>

            {/* 4-KPI Strip (Clicking Low / Out cards filters Catalog) */}
            <div className="erp-kpi-strip tabular-nums no-print">
                <div
                    className="erp-kpi-strip-cell erp-strip-card"
                    onClick={() => { setActiveTab('Items'); setStockFilter('all'); }}
                >
                    <div className="erp-kpi-strip-label">Catalog Items ({kpis.productsCount} prod · {kpis.servicesCount} svc)</div>
                    <div className="erp-kpi-strip-val">{kpis.totalItems}</div>
                </div>
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">On-Hand Cost Valuation</div>
                    <div className="erp-kpi-strip-val">ETB {fmtETB(kpis.costValuation)}</div>
                </div>
                <div
                    className="erp-kpi-strip-cell erp-strip-card"
                    onClick={() => { setActiveTab('Items'); setStockFilter('low'); }}
                    title="Click to filter Low Stock items"
                >
                    <div className="erp-kpi-strip-label">Low Stock Alerts (Click to filter)</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.lowCount > 0 ? 'var(--erp-warning)' : 'var(--erp-muted)' }}>{kpis.lowCount}</div>
                </div>
                <div
                    className="erp-kpi-strip-cell erp-strip-card"
                    onClick={() => { setActiveTab('Items'); setStockFilter('out'); }}
                    title="Click to filter Out of Stock items"
                >
                    <div className="erp-kpi-strip-label">Out of Stock · {kpis.committedTotal} Committed</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.outCount > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>{kpis.outCount}</div>
                </div>
            </div>

            {/* Main Card Container + 4 Clean Tabs */}
            <div className="premium-table-container">
                <div className="no-print mb-3">
                    <ResponsiveTabs activeLabel={ALL_TABS.find(t => t.id === activeTab)?.label || 'Items Catalog'}>
                        {allowedTabs.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab.id)}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>

                {activeTab === 'Items' && canViewTab('Items') && (
                    <ItemsCatalogTab
                        items={items}
                        categories={categories}
                        stockFilter={stockFilter}
                        setStockFilter={setStockFilter}
                        onRowClick={setSelectedItem}
                        onNewItem={() => { setIsEditingItem(false); setEditItem(null); setShowItemForm(true); }}
                        onOpenScanner={() => setShowScanner(true)}
                        onRefreshAll={fetchAllData}
                        canAdd={canAdd}
                        canEdit={canEdit}
                        notify={notify}
                    />
                )}

                {activeTab === 'Quantities' && canViewTab('Quantities') && (
                    <StockMatrixTab
                        quantities={quantities}
                        warehouses={warehouses}
                        items={items}
                        onRowClick={setSelectedItem}
                        onOpenAdjust={(item) => handleTriggerStockAction('adjust', item)}
                        onOpenTransfer={(item) => handleTriggerStockAction('transfer', item)}
                        canAdd={canAdd}
                    />
                )}

                {activeTab === 'Adjustments' && canViewTab('Adjustments') && (
                    <AdjustmentsStockTab
                        adjustments={adjustments}
                        beginBalances={beginBalances}
                        transfers={transfers}
                        items={items}
                        quantities={quantities}
                        warehouses={warehouses}
                        user={user}
                        canAdd={canAdd}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        onRefreshAll={fetchAllData}
                        notify={notify}
                        calendarMode={calendarMode}
                        externalModalTrigger={externalModalTrigger}
                        onClearExternalTrigger={() => setExternalModalTrigger(null)}
                    />
                )}

                {activeTab === 'CatalogSetup' && canViewTab('CatalogSetup') && (
                    <CatalogSetupTab
                        categories={categories}
                        models={models}
                        sizes={sizes}
                        codes={codes}
                        units={units}
                        itemTypes={itemTypes}
                        taxes={taxes}
                        items={items}
                        canAdd={canAdd}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        onRefreshAll={fetchAllData}
                        notify={notify}
                    />
                )}
            </div>

            {/* Item Detail View Modal */}
            <ItemDetailModal
                item={selectedItem}
                warehouses={warehouses}
                quantityRow={selectedItem ? quantityByItemId.get(String(selectedItem.id)) : null}
                bincards={bincards}
                onClose={() => setSelectedItem(null)}
                onEdit={(it) => { setSelectedItem(null); setEditItem(it); setIsEditingItem(true); setShowItemForm(true); }}
                onDelete={handleDeleteItem}
                onAdjust={(it) => handleTriggerStockAction('adjust', it)}
                onTransfer={(it) => handleTriggerStockAction('transfer', it)}
                canEdit={canEdit}
                canDelete={canDelete}
                canAdd={canAdd}
                calendarMode={calendarMode}
            />

            {/* Create / Edit Item Modal */}
            <ItemFormModal
                isOpen={showItemForm}
                onClose={() => { setShowItemForm(false); setIsEditingItem(false); setEditItem(null); }}
                onSubmit={handleSaveItem}
                isEditing={isEditingItem}
                editItem={editItem}
                categories={categories}
                models={models}
                sizes={sizes}
                codes={codes}
                units={units}
                itemTypes={itemTypes}
                taxes={taxes}
                onRefreshLookups={fetchLookups}
                saving={savingItem}
                notify={notify}
            />

            {/* QR Scanner Lookup */}
            <QRScannerModal
                isOpen={showScanner}
                onClose={() => setShowScanner(false)}
                onScan={(code) => {
                    setShowScanner(false);
                    const q = String(code || '').trim().toLowerCase();
                    const found = (items || []).find(i =>
                        String(i.id || '').toLowerCase() === q ||
                        String(i.codeName || '').toLowerCase() === q
                    );
                    if (found) {
                        setSelectedItem(found);
                    } else {
                        notify(`No item found for code "${code}"`, 'error');
                    }
                }}
            />
        </div>
    );
};

export default Inventory;
