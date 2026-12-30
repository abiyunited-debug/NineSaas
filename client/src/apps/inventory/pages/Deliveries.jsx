import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { Truck, Plus } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission } from '../../../utils/authUtils';
import { calendarModeLabel, useCalendarMode } from '../../../utils/calendarMode';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import DeliveriesTab from '../components/DeliveriesTab';
import NewDeliveryModal from '../components/NewDeliveryModal';
import DeliveryDetailModal from '../components/DeliveryDetailModal';
import BincardQueueTab from '../components/BincardQueueTab';
import ProcessBincardModal from '../components/ProcessBincardModal';
import BincardHistoryTab from '../components/BincardHistoryTab';
import WarehousesStockTab from '../components/WarehousesStockTab';

const API_DELIVERIES = `${API_URL}/deliveries`;
const API_INVENTORY = `${API_URL}/inventory`;
const API_PARTNERS = `${API_URL}/partners`;

const Deliveries = ({ user }) => {
    const { t } = useLanguage();
    const canAdd = hasPermission(user, 'deliveries', 'add');
    const canEdit = hasPermission(user, 'deliveries', 'edit');
    const canDelete = hasPermission(user, 'deliveries', 'delete');

    const canViewTab = useCallback((tabId) => {
        if (tabId === 'queue') {
            return hasTabPermission(user, 'deliveries', 'queue') || hasTabPermission(user, 'deliveries', 'bincards');
        }
        if (tabId === 'stock') {
            return hasTabPermission(user, 'deliveries', 'stock') || hasTabPermission(user, 'deliveries', 'warehouses');
        }
        return hasTabPermission(user, 'deliveries', tabId);
    }, [user]);

    const ALL_TABS = useMemo(() => [
        { id: 'history', label: t('Deliveries', 'Deliveries') },
        { id: 'queue', label: t('Pending Bincard Queue', 'Pending Bincard Queue') },
        { id: 'bincards', label: t('Bincard History', 'Bincard History') },
        { id: 'stock', label: t('Warehouses & Stock', 'Warehouses & Stock') }
    ], [t]);

    const allowedTabs = ALL_TABS.filter(tab => canViewTab(tab.id));
    const [activeTab, setActiveTab] = useState(() => allowedTabs[0]?.id || 'history');

    useEffect(() => {
        if (allowedTabs.length > 0 && !canViewTab(activeTab)) {
            setActiveTab(allowedTabs[0].id);
        }
    }, [user, activeTab, allowedTabs, canViewTab]);

    // Data state
    const [deliveries, setDeliveries] = useState([]);
    const [deliverableSales, setDeliverableSales] = useState([]);
    const [bincardQueue, setBincardQueue] = useState([]);
    const [bincardHistory, setBincardHistory] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [warehouseStockRows, setWarehouseStockRows] = useState([]);
    const [items, setItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [customers, setCustomers] = useState([]);

    // Filters & Overlays
    const [typeFilter, setTypeFilter] = useState('All');
    const [statusFilter, setStatusFilter] = useState('All');
    const [showNewDelivery, setShowNewDelivery] = useState(false);
    const [selectedDelivery, setSelectedDelivery] = useState(null);
    const [processingQueueItem, setProcessingQueueItem] = useState(null);
    const [notification, setNotification] = useState(null);
    const [calendarMode, , toggleCalendar] = useCalendarMode();

    const notify = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3800);
    }, []);

    const fetchAllData = useCallback(async () => {
        try {
            const [delRes, dsRes, qRes, histRes, whRes, wsRes, itmRes, catRes, cusRes] = await Promise.all([
                axios.get(API_DELIVERIES),
                axios.get(`${API_DELIVERIES}/deliverable-sales`),
                axios.get(`${API_DELIVERIES}/bincard/queue`),
                axios.get(`${API_DELIVERIES}/bincard/history`),
                axios.get(`${API_INVENTORY}/warehouses`),
                axios.get(`${API_DELIVERIES}/warehouse-stock`),
                axios.get(`${API_INVENTORY}/items`),
                axios.get(`${API_INVENTORY}/categories`),
                axios.get(`${API_PARTNERS}/customers`)
            ]);
            setDeliveries(delRes.data || []);
            setDeliverableSales(dsRes.data || []);
            setBincardQueue(qRes.data || []);
            setBincardHistory(histRes.data || []);
            setWarehouses(whRes.data || []);
            setWarehouseStockRows(wsRes.data?.warehouseStock || []);
            setItems(itmRes.data || []);
            setCategories(catRes.data || []);
            setCustomers(cusRes.data || []);
        } catch (err) {
            notify('Error loading deliveries and warehouse data', 'error');
        }
    }, [notify]);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    // 4 Clickable KPIs
    const kpis = useMemo(() => {
        const pendingQueue = (bincardQueue || []).length;
        const processedDeliveries = (deliveries || []).filter(d => d.bincardProcessed).length;
        const standaloneOut = (deliveries || []).filter(d => d.Type === 'Standalone' && d.Status !== 'Returned' && d.Status !== 'Sold').length;
        const totalUnits = (warehouses || []).reduce((s, w) => s + parseFloat(w.totalUnits || 0), 0);
        return { pendingQueue, processedDeliveries, standaloneOut, warehouseCount: (warehouses || []).length, totalUnits };
    }, [bincardQueue, deliveries, warehouses]);

    const openDeliveryDetail = async (deliveryId) => {
        try {
            const res = await axios.get(`${API_DELIVERIES}/${deliveryId}`);
            setSelectedDelivery(res.data);
        } catch (err) {
            notify('Failed to load delivery details', 'error');
        }
    };

    const handleProcessFromDelivery = (delivery) => {
        setSelectedDelivery(null);
        // Find matching entry in queue or construct directly
        const existing = (bincardQueue || []).find(q => q.kind === 'Delivery' && q.referenceId === delivery.ID);
        if (existing) {
            setProcessingQueueItem(existing);
            return;
        }
        setProcessingQueueItem({
            kind: 'Delivery',
            direction: 'OUT',
            referenceId: delivery.ID,
            batchId: delivery.SalesId || (delivery.Type === 'Standalone' ? 'Consignment' : null),
            party: delivery.customerName || 'Walk-in',
            date: delivery.Date,
            lines: (delivery.items || []).filter(it => !it.isService).map(it => ({
                itemId: it.ItemId,
                itemDescription: it.itemDescription || it.ItemId,
                sku: it.codeName || it.ItemId,
                qty: parseFloat(it.Quantity || 0)
            }))
        });
    };

    const handleReturnStandalone = async (deliveryId) => {
        try {
            const res = await axios.post(`${API_DELIVERIES}/${deliveryId}/return`);
            notify(res.data?.message || 'Consignment returned to inventory', 'success');
            setSelectedDelivery(null);
            await fetchAllData();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to return delivery', 'error');
        }
    };

    const handleConvertToSale = async (deliveryId) => {
        try {
            const res = await axios.post(`${API_DELIVERIES}/${deliveryId}/convert-to-sale`, { markAsCredit: true });
            notify(res.data?.message || 'Converted to Sale invoice', 'success');
            setSelectedDelivery(null);
            await fetchAllData();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to convert delivery to sale', 'error');
        }
    };

    const handleDeleteDelivery = async (deliveryId) => {
        try {
            await axios.delete(`${API_DELIVERIES}/${deliveryId}`);
            notify('Delivery deleted successfully', 'success');
            setSelectedDelivery(null);
            await fetchAllData();
        } catch (err) {
            notify(err.response?.data?.error || 'Cannot delete delivery', 'error');
        }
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
                        <Truck size={20} />
                    </div>
                    <div>
                        <h1 className="erp-page-title">{t('deliveries.title', 'Deliveries, Bincard & Warehouses')}</h1>
                        <p className="erp-page-sub">{t('deliveries.subtitle', 'Dispatch waybills, unified 4-type Bincard fulfillment, immutable ledger, and bin stock')}</p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="erp-btn" onClick={toggleCalendar}>
                        {calendarModeLabel(calendarMode)}
                    </button>
                    {canAdd && (
                        <button type="button" className="erp-btn active" onClick={() => setShowNewDelivery(true)}>
                            <Plus size={14} /> New Delivery
                        </button>
                    )}
                </div>
            </div>

            {/* 4 Clickable KPI Strip */}
            <div className="erp-kpi-strip tabular-nums no-print">
                <div
                    className="erp-kpi-strip-cell erp-strip-card"
                    onClick={() => setActiveTab('queue')}
                    title="Jump to Pending Bincard Queue"
                >
                    <div className="erp-kpi-strip-label">Pending Bincard Queue</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.pendingQueue > 0 ? 'var(--erp-warning)' : '#16a34a' }}>{kpis.pendingQueue}</div>
                </div>
                <div
                    className="erp-kpi-strip-cell erp-strip-card"
                    onClick={() => { setActiveTab('history'); setTypeFilter('All'); setStatusFilter('Processed'); }}
                >
                    <div className="erp-kpi-strip-label">Processed Deliveries</div>
                    <div className="erp-kpi-strip-val" style={{ color: '#16a34a' }}>{kpis.processedDeliveries}</div>
                </div>
                <div
                    className="erp-kpi-strip-cell erp-strip-card"
                    onClick={() => { setActiveTab('history'); setTypeFilter('Standalone'); setStatusFilter('All'); }}
                >
                    <div className="erp-kpi-strip-label">Standalone Consignments Out</div>
                    <div className="erp-kpi-strip-val" style={{ color: '#0891b2' }}>{kpis.standaloneOut}</div>
                </div>
                <div
                    className="erp-kpi-strip-cell erp-strip-card"
                    onClick={() => setActiveTab('stock')}
                >
                    <div className="erp-kpi-strip-label">Active Warehouses · Total Units</div>
                    <div className="erp-kpi-strip-val">{kpis.warehouseCount} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--erp-muted)' }}>({kpis.totalUnits} units)</span></div>
                </div>
            </div>

            {/* 4 Unified Tabs */}
            <div className="premium-table-container">
                <div className="no-print mb-3">
                    <ResponsiveTabs activeLabel={ALL_TABS.find(t => t.id === activeTab)?.label || 'Deliveries'}>
                        {allowedTabs.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab.id)}
                            >
                                {tab.label}
                                {tab.id === 'queue' && kpis.pendingQueue > 0 && (
                                    <span style={{ marginLeft: 6, background: '#f59e0b', color: '#0b1120', borderRadius: 10, padding: '1px 6px', fontSize: 10, fontWeight: 800 }}>
                                        {kpis.pendingQueue}
                                    </span>
                                )}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>

                {activeTab === 'history' && canViewTab('history') && (
                    <DeliveriesTab
                        deliveries={deliveries}
                        typeFilter={typeFilter}
                        setTypeFilter={setTypeFilter}
                        statusFilter={statusFilter}
                        setStatusFilter={setStatusFilter}
                        onRowClick={openDeliveryDetail}
                        onNewDelivery={() => setShowNewDelivery(true)}
                        canAdd={canAdd}
                        calendarMode={calendarMode}
                    />
                )}

                {activeTab === 'queue' && canViewTab('queue') && (
                    <BincardQueueTab
                        queue={bincardQueue}
                        items={items}
                        onSelectQueueItem={setProcessingQueueItem}
                        onRefreshAll={fetchAllData}
                        canAdd={canAdd}
                        notify={notify}
                        calendarMode={calendarMode}
                    />
                )}

                {activeTab === 'bincards' && canViewTab('bincards') && (
                    <BincardHistoryTab
                        history={bincardHistory}
                        warehouses={warehouses}
                        onOpenDelivery={openDeliveryDetail}
                        calendarMode={calendarMode}
                    />
                )}

                {activeTab === 'stock' && canViewTab('stock') && (
                    <WarehousesStockTab
                        warehouses={warehouses}
                        items={items}
                        categories={categories}
                        warehouseStockRows={warehouseStockRows}
                        canAdd={canAdd}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        onRefreshAll={fetchAllData}
                        notify={notify}
                    />
                )}
            </div>

            {/* Overlays (All require clicking Close/Cancel — no outside-click dismissal) */}
            <NewDeliveryModal
                isOpen={showNewDelivery}
                onClose={() => setShowNewDelivery(false)}
                deliverableSales={deliverableSales}
                customers={customers}
                items={items}
                user={user}
                onSuccess={fetchAllData}
                notify={notify}
            />

            <DeliveryDetailModal
                delivery={selectedDelivery}
                onClose={() => setSelectedDelivery(null)}
                onProcessBincard={handleProcessFromDelivery}
                onReturnStandalone={handleReturnStandalone}
                onConvertToSale={handleConvertToSale}
                onDelete={handleDeleteDelivery}
                canAdd={canAdd}
                canEdit={canEdit}
                canDelete={canDelete}
                calendarMode={calendarMode}
            />

            <ProcessBincardModal
                item={processingQueueItem}
                warehouses={warehouses}
                warehouseStockRows={warehouseStockRows}
                onClose={() => setProcessingQueueItem(null)}
                onSuccess={fetchAllData}
                notify={notify}
            />
        </div>
    );
};

export default Deliveries;
