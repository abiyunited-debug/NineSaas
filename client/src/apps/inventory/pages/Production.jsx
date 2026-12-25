import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { 
    Factory, Plus, Play, CheckCircle, Clock, AlertCircle, 
    Search, FileDown, Eye, X, Calendar, Tag, Trash2, Edit, Edit3,
    ArrowRight, Box, Layers, ShieldCheck, RefreshCw, Warehouse, ChevronRight, Save, Send, Printer, FileText, ChevronDown, ChevronUp
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { useLanguage } from '../../../context/LanguageContext';
import { printElement } from '../../../utils/printUtils';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';

const SearchableSelect = ({ options, value, onChange, placeholder, isDisabled, className }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
    const wrapperRef = useRef(null);

    useEffect(() => {
        function handleClickOutside(event) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target) && !event.target.closest('.searchable-select-dropdown')) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [wrapperRef]);

    const handleToggle = () => {
        if (!isDisabled) {
            if (!isOpen && wrapperRef.current) {
                const rect = wrapperRef.current.getBoundingClientRect();
                setCoords({
                    top: rect.bottom + window.scrollY,
                    left: rect.left + window.scrollX,
                    width: rect.width
                });
            }
            setIsOpen(!isOpen);
        }
    };

    const filteredOptions = (options || []).filter(opt => 
        (opt.label || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const selectedOption = (options || []).find(opt => String(opt.value) === String(value));

    const dropdown = isOpen && createPortal(
        <div 
            className="searchable-select-dropdown shadow-lg"
            style={{
                position: 'absolute',
                top: coords.top + 4,
                left: coords.left,
                width: Math.max(coords.width, 220),
                zIndex: 99999,
                background: 'white',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                overflow: 'hidden',
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
            }}
            onClick={e => e.stopPropagation()}
        >
            <div style={{ padding: '8px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                <input 
                    type="text" 
                    style={{
                        width: '100%',
                        padding: '8px 12px',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        outline: 'none',
                        fontSize: '13px',
                        color: '#334155'
                    }}
                    placeholder="Search..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    autoFocus
                />
            </div>
            <div className="searchable-select-options" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                {filteredOptions.length > 0 ? (
                    filteredOptions.map(opt => (
                        <div 
                            key={opt.value} 
                            style={{
                                padding: '10px 12px',
                                cursor: 'pointer',
                                fontSize: '13px',
                                transition: 'all 0.2s',
                                background: String(opt.value) === String(value) ? '#eff6ff' : 'transparent',
                                color: String(opt.value) === String(value) ? '#3b82f6' : '#334155',
                                fontWeight: String(opt.value) === String(value) ? '600' : '400'
                            }}
                            className="select-item-opt"
                            onClick={() => {
                                onChange(opt.value);
                                setIsOpen(false);
                                setSearchTerm('');
                            }}
                            onMouseEnter={(e) => { if(String(opt.value) !== String(value)) e.target.style.background = '#f1f5f9'; }}
                            onMouseLeave={(e) => { if(String(opt.value) !== String(value)) e.target.style.background = 'transparent'; }}
                        >
                            {opt.label}
                        </div>
                    ))
                ) : (
                    <div style={{ padding: '15px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>No results found</div>
                )}
            </div>
        </div>,
        document.body
    );

    return (
        <div ref={wrapperRef} className={`searchable-select-container ${className || ''}`} style={{ position: 'relative', width: '100%' }}>
            <div 
                className={`searchable-select-trigger ${isDisabled ? 'disabled' : ''}`}
                onClick={handleToggle}
                style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between', 
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                    minHeight: '38px',
                    padding: '6px 12px',
                    background: isDisabled ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(0,0,0,0.15)',
                    borderRadius: '8px',
                    transition: 'all 0.2s',
                    color: 'inherit'
                }}
            >
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '13px' }}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <span style={{ fontSize: '10px', color: '#94a3b8', display: 'flex', alignItems: 'center' }}>
                    {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </span>
            </div>
            {dropdown}
        </div>
    );
};

const API_PRODUCTION = `${API_URL}/production`;
const API_INVENTORY = `${API_URL}/inventory`;
const API_SETTINGS = `${API_URL}/settings`;

const Production = ({ user: propUser }) => {
    const { t } = useLanguage();
    const currentUser = propUser || JSON.parse(localStorage.getItem('user') || '{}');
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);

    const ALL_PRODUCTION_TABS = [
        { id: 'requests', label: 'Raw Material Requests' },
        { id: 'in_progress', label: 'In-Progress Manufacturing' },
        { id: 'history', label: 'Production History' }
    ];
    const allowedProductionTabs = ALL_PRODUCTION_TABS.filter(tab => hasTabPermission(currentUser, 'production', tab.id));

    // UI state
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(currentUser, 'production', ALL_PRODUCTION_TABS, 'requests'));

    useEffect(() => {
        if (allowedProductionTabs.length > 0 && !hasTabPermission(currentUser, 'production', activeTab)) {
            setActiveTab(allowedProductionTabs[0].id);
        }
    }, [currentUser, activeTab]);
    const [loading, setLoading] = useState(false);
    const [notification, setNotification] = useState(null);
    const [settings, setSettings] = useState({});

    // Data lists
    const [orders, setOrders] = useState([]);
    const [metrics, setMetrics] = useState({ totalOrders: 0, pendingRawMaterials: 0, inProgressCount: 0, completedCount: 0, totalProducedUnits: 0 });
    const [itemsList, setItemsList] = useState([]);
    const [warehousesList, setWarehousesList] = useState([]);
    const [warehouseStock, setWarehouseStock] = useState([]);

    // Filters
    const [dateRange, setDateRange] = useState({ from: '', to: '' });

    // Table Refs & DataTable Instances
    const requestsTableRef = useRef(null);
    const inProgressTableRef = useRef(null);
    const historyTableRef = useRef(null);
    const dtRequestsRef = useRef(null);
    const dtInProgressRef = useRef(null);
    const dtHistoryRef = useRef(null);

    // Modals & Edit state
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState(null);

    // Create Form state
    const [formData, setFormData] = useState({
        date: new Date().toISOString().split('T')[0],
        targetItemId: '',
        targetQty: '',
        notes: '',
        rawMaterials: [
            { itemId: '', requestedQty: '' }
        ]
    });

    // Edit Form state
    const [editFormData, setEditFormData] = useState({
        date: '',
        targetItemId: '',
        targetQty: '',
        notes: '',
        rawMaterials: []
    });

    // Finish Production state (Only asks for produced quantity and QC notes)
    const [finishData, setFinishData] = useState({
        producedQty: '',
        notes: ''
    });

    const notify = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 4000);
    };
    
    const formatNumber = (n) => parseFloat(n || 0).toLocaleString();

    // Print Document Handler (matches Sales, Purchases, Deliveries)
    const handlePrintDocument = () => {
        printElement();
    };

    // Filter Raw Materials (itemType === 'RAW') vs Finished Goods (itemType !== 'RAW')
    const rawItems = useMemo(() => {
        return itemsList.filter(i => !i.isService && (i.itemType === 'RAW' || i.itemType === 'Raw'));
    }, [itemsList]);

    const finishedGoodsItems = useMemo(() => {
        return itemsList.filter(i => !i.isService && (i.itemType === 'PRODUCT' || !i.itemType || i.itemType === 'Product'));
    }, [itemsList]);

    // Filtered lists for each tab
    const requestedOrders = useMemo(() => orders.filter(o => o.status === 'Requested'), [orders]);
    const inProgressOrders = useMemo(() => orders.filter(o => o.status === 'In Progress' || o.status === 'Issued' || o.status === 'Finished'), [orders]);
    const historyOrders = useMemo(() => orders.filter(o => o.status === 'Completed' || o.status === 'Cancelled'), [orders]);

    // Fetch initial dependencies
    useEffect(() => {
        fetchDependencies();
        fetchSettings();
        fetchMetrics();
        fetchOrders();
    }, []);

    // Refresh when date filter changes
    useEffect(() => {
        fetchOrders();
    }, [dateRange]);

    const fetchSettings = async () => {
        try {
            const res = await axios.get(API_SETTINGS);
            setSettings(res.data || {});
        } catch (err) {
            console.error('Failed to load settings:', err);
        }
    };

    const fetchDependencies = async () => {
        try {
            const [itemsRes, whRes, stockRes] = await Promise.all([
                axios.get(`${API_INVENTORY}/items`),
                axios.get(`${API_INVENTORY}/warehouses`),
                axios.get(`${API_URL}/deliveries/warehouse-stock`)
            ]);
            setItemsList(itemsRes.data || []);
            setWarehousesList(whRes.data || []);
            setWarehouseStock(stockRes.data?.warehouseStock || []);
        } catch (err) {
            console.error('Error fetching dependencies:', err);
        }
    };

    const fetchMetrics = async () => {
        try {
            const res = await axios.get(`${API_PRODUCTION}/metrics`);
            setMetrics(res.data);
        } catch (err) {
            console.error('Error fetching metrics:', err);
        }
    };

    const fetchOrders = async () => {
        setLoading(true);
        try {
            let url = `${API_PRODUCTION}?`;
            if (dateRange.from) url += `from=${dateRange.from}&`;
            if (dateRange.to) url += `to=${dateRange.to}&`;

            const res = await axios.get(url);
            setOrders(res.data || []);
        } catch (err) {
            console.error('Error fetching production orders:', err);
            notify('Failed to load production orders', 'error');
        } finally {
            setLoading(false);
        }
    };

    // ─── DATATABLE INITIALIZATIONS (Row-click to view/edit without action column) ───
    useEffect(() => {
        const timer = setTimeout(() => {
            // 1. Requests Table
            if (activeTab === 'requests' && requestsTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(requestsTableRef.current)) {
                    window.$(requestsTableRef.current).DataTable().clear().destroy();
                }
                dtRequestsRef.current = window.$(requestsTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[0, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip', lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Raw_Material_Requests', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Raw_Material_Requests', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Raw_Material_Requests', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: requestedOrders,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:var(--odoo-primary,#0ea5e9)">${d}</span>` },
                        { data: 'date', render: d => d ? d.split('T')[0] : '' },
                        { data: 'targetItemDesc', render: (d, t, r) => `<span style="font-weight:600">${d || r.targetItemId}</span>` },
                        { data: 'targetQty', render: (d, t, r) => `<span style="font-weight:700">${parseFloat(d || 0).toLocaleString()} ${r.unitName || ''}</span>` },
                        { data: 'rawMaterialCount', render: d => `<span class="badge bg-light text-dark border px-2 py-1" style="border-radius:6px">${d || 0} Raw Items</span>` },
                        { data: 'status', render: () => `<span class="badge bg-warning text-dark px-2 py-1" style="border-radius:6px;font-weight:600">Awaiting Store RAW Issue</span>` },
                        { data: 'userName', render: d => d || 'System' }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            handleViewDetails(data.id);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(14, 165, 233, 0.05)'))
                                     .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No pending raw material requests.' }
                });
            }

            // 2. In-Progress Table
            if (activeTab === 'in_progress' && inProgressTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(inProgressTableRef.current)) {
                    window.$(inProgressTableRef.current).DataTable().clear().destroy();
                }
                dtInProgressRef.current = window.$(inProgressTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[0, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip', lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'In_Progress_Production', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'In_Progress_Production', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'In_Progress_Production', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: inProgressOrders,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:var(--odoo-primary,#0ea5e9)">${d}</span>` },
                        { data: 'date', render: d => d ? d.split('T')[0] : '' },
                        { data: 'targetItemDesc', render: (d, t, r) => `<span style="font-weight:600">${d || r.targetItemId}</span>` },
                        { data: 'targetQty', render: (d, t, r) => `<span style="font-weight:700">${parseFloat(d || 0).toLocaleString()} ${r.unitName || ''}</span>` },
                        { data: 'producedQty', render: (d, t, r) => r.status === 'Finished' ? `<span style="font-weight:700;color:#0ea5e9">${parseFloat(d || 0).toLocaleString()} ${r.unitName || ''}</span>` : '<span class="text-muted">In Manufacturing</span>' },
                        { data: 'status', render: d => d === 'Finished' ? `<span class="badge bg-warning text-dark px-2 py-1" style="border-radius:6px;font-weight:700">Finished (Awaiting Bincard Store Receipt)</span>` : `<span class="badge bg-primary text-white px-2 py-1" style="border-radius:6px;font-weight:600">Manufacturing In Progress</span>` },
                        { data: 'userName', render: d => d || 'System' }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            handleViewDetails(data.id);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(59, 130, 246, 0.05)'))
                                     .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No active production runs currently in progress.' }
                });
            }

            // 3. History Table
            if (activeTab === 'history' && historyTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(historyTableRef.current)) {
                    window.$(historyTableRef.current).DataTable().clear().destroy();
                }
                dtHistoryRef.current = window.$(historyTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[0, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip', lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Production_History', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Production_History', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Production_History', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: historyOrders,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:var(--odoo-primary,#0ea5e9)">${d}</span>` },
                        { data: 'date', render: d => d ? d.split('T')[0] : '' },
                        { data: 'targetItemDesc', render: (d, t, r) => `<span style="font-weight:600">${d || r.targetItemId}</span>` },
                        { data: 'targetQty', render: (d, t, r) => `${parseFloat(d || 0).toLocaleString()} ${r.unitName || ''}` },
                        { data: 'producedQty', render: (d, t, r) => `<span style="font-weight:700;color:#10b981">${parseFloat(d || 0).toLocaleString()} ${r.unitName || ''}</span>` },
                        { data: 'targetWarehouseName', render: d => d || 'Default Warehouse' },
                        { data: 'status', render: d => `<span class="badge ${d === 'Completed' ? 'bg-success text-white' : 'bg-danger text-white'} px-2 py-1" style="border-radius:6px;font-weight:600">${d}</span>` }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            handleViewDetails(data.id);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(16, 185, 129, 0.05)'))
                                     .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No completed production history.' }
                });
            }
        }, 150);

        return () => clearTimeout(timer);
    }, [activeTab, requestedOrders, inProgressOrders, historyOrders]);

    // Open Detail Modal (Row click handler)
    const handleViewDetails = async (orderId) => {
        try {
            const res = await axios.get(`${API_PRODUCTION}/${orderId}`);
            setSelectedOrder(res.data);
            setIsEditing(false);
            setEditFormData({
                date: res.data.date ? res.data.date.split('T')[0] : '',
                targetItemId: res.data.targetItemId || '',
                targetQty: res.data.targetQty || '',
                notes: res.data.notes || '',
                rawMaterials: (res.data.items || []).map(it => ({
                    itemId: it.itemId,
                    requestedQty: it.requestedQty
                }))
            });
            setShowDetailsModal(true);
        } catch (err) {
            notify('Failed to load order details', 'error');
        }
    };

    // Toggle Edit Mode in Details Modal
    const handleStartEdit = () => {
        setIsEditing(true);
    };

    const handleCancelEdit = () => {
        if (!selectedOrder) return;
        setIsEditing(false);
        setEditFormData({
            date: selectedOrder.date ? selectedOrder.date.split('T')[0] : '',
            targetItemId: selectedOrder.targetItemId || '',
            targetQty: selectedOrder.targetQty || '',
            notes: selectedOrder.notes || '',
            rawMaterials: (selectedOrder.items || []).map(it => ({
                itemId: it.itemId,
                requestedQty: it.requestedQty
            }))
        });
    };

    // Add Raw Material row in Edit mode
    const addEditRawRow = () => {
        setEditFormData(prev => ({
            ...prev,
            rawMaterials: [...prev.rawMaterials, { itemId: '', requestedQty: '' }]
        }));
    };

    const removeEditRawRow = (idx) => {
        setEditFormData(prev => ({
            ...prev,
            rawMaterials: prev.rawMaterials.filter((_, i) => i !== idx)
        }));
    };

    const updateEditRawRow = (idx, field, value) => {
        setEditFormData(prev => {
            const copy = [...prev.rawMaterials];
            copy[idx][field] = value;
            return { ...prev, rawMaterials: copy };
        });
    };

    // Save Edited Order
    const handleSaveEditSubmit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (!editFormData.targetItemId) return notify('Please select target finished product', 'error');
            if (!editFormData.targetQty || parseFloat(editFormData.targetQty) <= 0) return notify('Please enter positive target quantity', 'error');

            const validRaw = editFormData.rawMaterials.filter(r => r.itemId && parseFloat(r.requestedQty) > 0);
            if (validRaw.length === 0) return notify('At least one raw material with quantity is required', 'error');

            await axios.put(`${API_PRODUCTION}/${selectedOrder.id}`, {
                ...editFormData,
                items: validRaw
            });

            notify(`Production Order ${selectedOrder.id} updated successfully!`);
            setIsEditing(false);
            
            // Refresh single order and lists
            const refreshed = await axios.get(`${API_PRODUCTION}/${selectedOrder.id}`);
            setSelectedOrder(refreshed.data);
            fetchOrders();
            fetchMetrics();
        } catch (err) {
            notify(err.response?.data?.error || err.message, 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    // Open Finish Production Modal from inside Detail Modal
    const handleOpenFinishModal = () => {
        if (!selectedOrder) return;
        setFinishData({
            producedQty: selectedOrder.producedQty > 0 ? selectedOrder.producedQty : selectedOrder.targetQty,
            notes: ''
        });
        setShowDetailsModal(false);
        setShowFinishModal(true);
    };

    // Submit Finish Production (Asks only for produced quantity)
    const handleFinishSubmit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (!selectedOrder) return;
            const finalQty = parseFloat(finishData.producedQty);
            if (!finalQty || finalQty <= 0) return notify('Please enter a valid finished quantity', 'error');

            await axios.post(`${API_PRODUCTION}/${selectedOrder.id}/finish`, {
                producedQty: finalQty,
                notes: finishData.notes
            });

            notify(`Production ${selectedOrder.id} declared Finished (${finalQty} units)! Awaiting storekeeper receipt in Bincards.`);
            setShowFinishModal(false);
            fetchOrders();
            fetchMetrics();
        } catch (err) {
            notify(err.response?.data?.error || err.message, 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    // Handle Create Order Submit
    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (!formData.targetItemId) return notify('Please select target finished product', 'error');
            if (!formData.targetQty || parseFloat(formData.targetQty) <= 0) return notify('Please enter target quantity', 'error');
            
            const validRaw = formData.rawMaterials.filter(r => r.itemId && parseFloat(r.requestedQty) > 0);
            if (validRaw.length === 0) return notify('Please add at least one raw material with quantity', 'error');

            await axios.post(API_PRODUCTION, {
                ...formData,
                items: validRaw,
                userId: currentUser.id || null
            });

            notify(`Production request created successfully!`);
            setShowCreateModal(false);
            setFormData({
                date: new Date().toISOString().split('T')[0],
                targetItemId: '',
                targetQty: '',
                notes: '',
                rawMaterials: [{ itemId: '', requestedQty: '' }]
            });
            fetchOrders();
            fetchMetrics();
        } catch (err) {
            notify(err.response?.data?.error || err.message, 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    // Handle Cancel Order
    const handleCancelOrder = async (orderId) => {
        if (!window.confirm(`Are you sure you want to cancel Production Order ${orderId}?`)) return;
        try {
            await axios.delete(`${API_PRODUCTION}/${orderId}`);
            notify(`Production order ${orderId} cancelled`);
            setShowDetailsModal(false);
            fetchOrders();
            fetchMetrics();
        } catch (err) {
            notify(err.response?.data?.error || err.message, 'error');
        }
    };

    // Add Raw Material Row in Create Modal
    const addRawMaterialRow = () => {
        setFormData(prev => ({
            ...prev,
            rawMaterials: [...prev.rawMaterials, { itemId: '', requestedQty: '' }]
        }));
    };

    const removeRawMaterialRow = (index) => {
        setFormData(prev => ({
            ...prev,
            rawMaterials: prev.rawMaterials.filter((_, i) => i !== index)
        }));
    };

    const updateRawMaterialRow = (index, field, value) => {
        setFormData(prev => {
            const updated = [...prev.rawMaterials];
            updated[index][field] = value;
            return { ...prev, rawMaterials: updated };
        });
    };

    return (
        <div className="page-relative-root">
            {/* Notification Toast */}
            {notification && (
                <div style={{
                    position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
                    background: notification.type === 'success' ? '#10b981' : '#ef4444', color: 'white',
                    padding: '12px 24px', borderRadius: '30px', fontWeight: 600,
                    display: 'flex', alignItems: 'center', gap: '8px',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.2)', animation: 'slideDown 0.3s ease-out'
                }}>
                    {notification.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
                    {notification.message}
                </div>
            )}

            <div className="p-4">
                {/* DASHBOARD HEADER */}
                <div className="d-flex justify-content-between align-items-center mb-4 no-print">
                    <div className="d-flex align-items-center gap-3">
                        <div style={{ 
                            background: 'linear-gradient(135deg, #0ea5e9, #0284c7)', 
                            color: 'white', width: '50px', height: '50px', 
                            borderRadius: '14px', display: 'flex', 
                            alignItems: 'center', justifyContent: 'center', 
                            boxShadow: '0 10px 20px -5px rgba(14, 165, 233, 0.4)' 
                        }}>
                            <Factory size={26} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>
                                {t('production.title', 'Production Hub')}
                            </h2>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                                {t('production.subtitle', 'Manage raw material requisitions, manufacturing runs and finished stock receipt')}
                            </p>
                        </div>
                    </div>

                    <div className="d-flex gap-2">
                        <button className="btn-modern btn-secondary shadow-sm" onClick={() => { fetchOrders(); fetchMetrics(); }}>
                            <RefreshCw size={16} /> {t('Refresh', 'Refresh')}
                        </button>
                        <button 
                            className="btn-modern btn-primary px-4 py-2 shadow-sm" 
                            style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #0ea5e9, #0284c7)', border: 'none' }}
                            onClick={() => setShowCreateModal(true)}
                        >
                            <Plus size={18} /> {t('production.newOrder', 'New Production Request')}
                        </button>
                    </div>
                </div>

                {/* METRICS SECTION */}
                {/* Cards Removed */}

                {/* MAIN TABS & FILTERS */}
                <div className="premium-table-container">
                    <div className="no-print d-flex justify-content-between align-items-center mb-4 px-2">
                        <ResponsiveTabs activeLabel={activeTab}>
                            {allowedProductionTabs.map(tab => (
                                <button 
                                    key={tab.id}
                                    className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                    onClick={() => setActiveTab(tab.id)}
                                    style={{ position: 'relative' }}
                                >
                                    {tab.id === 'requests' && <Clock size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />}
                                    {tab.id === 'in_progress' && <Play size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />}
                                    {tab.id === 'history' && <CheckCircle size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />}
                                    {tab.id === 'requests' ? t('production.tabRequests', 'Raw Material Requests') :
                                     tab.id === 'in_progress' ? t('production.tabInProgress', 'In-Progress Manufacturing') :
                                     t('production.tabHistory', 'Production History')}
                                    {tab.id === 'requests' && requestedOrders.length > 0 && (
                                        <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#f59e0b', color: 'white', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {requestedOrders.length}
                                        </span>
                                    )}
                                    {tab.id === 'in_progress' && inProgressOrders.length > 0 && (
                                        <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#0ea5e9', color: 'white', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {inProgressOrders.length}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </ResponsiveTabs>

                        <div className="d-flex gap-3 align-items-center">
                            <div className="d-flex gap-2 align-items-center">
                                <div className="position-relative">
                                    <input type="date" className="modern-input py-1 px-3" value={dateRange.from} onChange={e => setDateRange(prev => ({ ...prev, from: e.target.value }))} style={{ fontSize: '12px', width: '130px' }} />
                                    <label className="premium-label position-absolute" style={{ top: '-18px', left: '0', opacity: 0.7 }}>{t('common.from', 'From')}</label>
                                </div>
                                <div className="position-relative">
                                    <input type="date" className="modern-input py-1 px-3" value={dateRange.to} onChange={e => setDateRange(prev => ({ ...prev, to: e.target.value }))} style={{ fontSize: '12px', width: '130px' }} />
                                    <label className="premium-label position-absolute" style={{ top: '-18px', left: '0', opacity: 0.7 }}>{t('common.to', 'To')}</label>
                                </div>
                                {(dateRange.from || dateRange.to) && (
                                    <button className="btn-modern btn-secondary p-1 px-3" onClick={() => setDateRange({ from: '', to: '' })} style={{ fontSize: '11px' }}>✕ {t('common.clear', 'Clear')}</button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* DATATABLES SECTION (CLICK ROW TO VIEW/EDIT) */}
                    <div style={{ minHeight: '400px' }}>
                        {allowedProductionTabs.length === 0 && (
                            <div style={{ padding: '60px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0', margin: '20px 0' }}>
                                <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🔒</div>
                                <h4 style={{ fontWeight: 700, color: '#334155' }}>Access Restricted</h4>
                                <p style={{ color: '#64748b', margin: 0 }}>You do not have permission to view any tabs in the Production module. Please contact your administrator.</p>
                            </div>
                        )}

                        {/* TAB 1: RAW MATERIAL REQUESTS */}
                        {hasTabPermission(currentUser, 'production', 'requests') && (
                            <div style={{ display: activeTab === 'requests' ? 'block' : 'none' }}>
                                <table ref={requestsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Date</th>
                                            <th>Target Finished Product</th>
                                            <th>Planned Qty</th>
                                            <th>Raw Materials</th>
                                            <th>Status</th>
                                            <th>Requested By</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>
                        )}

                        {/* TAB 2: IN-PROGRESS MANUFACTURING */}
                        {hasTabPermission(currentUser, 'production', 'in_progress') && (
                            <div style={{ display: activeTab === 'in_progress' ? 'block' : 'none' }}>
                                <table ref={inProgressTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Date</th>
                                            <th>Target Finished Product</th>
                                            <th>Planned Qty</th>
                                            <th>Finished Qty</th>
                                            <th>Status</th>
                                            <th>Operator</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>
                        )}

                        {/* TAB 3: PRODUCTION HISTORY */}
                        {hasTabPermission(currentUser, 'production', 'history') && (
                            <div style={{ display: activeTab === 'history' ? 'block' : 'none' }}>
                                <table ref={historyTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Date</th>
                                        <th>Finished Product</th>
                                        <th>Planned Qty</th>
                                        <th>Actual Received</th>
                                        <th>Destination Warehouse</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                        )}
                    </div>
                </div>
            </div>

            {/* ─── MODAL 1: CREATE PRODUCTION REQUEST ─── */}
            {showCreateModal && (
                <div className="premium-modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
                    <div className="premium-modal shadow-2xl animate-scale-up" style={{ width: '700px', maxWidth: '95vw', maxHeight: '90vh', overflowY: 'auto', background: 'white', borderRadius: '20px', padding: '28px' }}>
                        <div className="d-flex justify-content-between align-items-center mb-4 border-bottom pb-3">
                            <div className="d-flex align-items-center gap-3">
                                <div style={{ background: 'rgba(14, 165, 233, 0.1)', color: '#0ea5e9', padding: '10px', borderRadius: '12px' }}>
                                    <Factory size={22} />
                                </div>
                                <div>
                                    <h4 className="m-0 fw-800">{t('production.newOrder', 'New Production Request')}</h4>
                                    <p className="m-0 text-muted small">Specify target finished good and required raw materials</p>
                                </div>
                            </div>
                            <button className="btn-close" onClick={() => setShowCreateModal(false)}></button>
                        </div>

                        <form onSubmit={handleCreateSubmit}>
                            {/* Cards Removed */}

                            {/* Raw Materials Section */}
                            <div className="mb-4">
                                <div className="d-flex justify-content-between align-items-center mb-2">
                                    <h6 className="m-0 fw-700" style={{ color: '#334155' }}>
                                        {t('production.rawMaterials', 'Raw Materials Required')}
                                    </h6>
                                    <button 
                                        type="button" 
                                        className="btn-modern btn-secondary py-1 px-3" 
                                        onClick={addRawMaterialRow} 
                                        style={{ fontSize: '12px' }}
                                    >
                                        <Plus size={14} /> Add Raw Material
                                    </button>
                                </div>

                                <div className="p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                    {formData.rawMaterials.map((row, idx) => (
                                        <div key={idx} className="row g-2 align-items-center mb-2">
                                            <div className="col-md-8">
                                                {row.itemId && (
                                                    <div className="mb-2 d-flex flex-wrap gap-1">
                                                        {warehouseStock.filter(ws => ws.itemId === row.itemId && parseFloat(ws.onHand) > 0).length > 0 ? (
                                                            warehouseStock.filter(ws => ws.itemId === row.itemId && parseFloat(ws.onHand) > 0).map(ws => (
                                                                <span key={ws.warehouseName} style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#f0fdf4', color: '#16a34a' }}>
                                                                    {ws.warehouseName}: {Number(ws.onHand).toLocaleString()}
                                                                </span>
                                                            ))
                                                        ) : (
                                                            <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#fef2f2', color: '#dc2626' }}>
                                                                No Stock in Warehouses
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                                <SearchableSelect 
                                                    options={rawItems.map(item => ({ value: item.id, label: `${item.description} - ${formatNumber(item.price)} ETB` }))}
                                                    value={row.itemId} 
                                                    onChange={val => updateRawMaterialRow(idx, 'itemId', val)}
                                                    placeholder="Select Raw Material"
                                                />
                                            </div>
                                            <div className="col-md-3">
                                                <input 
                                                    type="number" 
                                                    step="any" 
                                                    min="0.01" 
                                                    className="modern-input w-100" 
                                                    placeholder="Required Qty" 
                                                    value={row.requestedQty} 
                                                    onChange={e => updateRawMaterialRow(idx, 'requestedQty', e.target.value)}
                                                    required 
                                                />
                                            </div>
                                            <div className="col-md-1 text-center">
                                                {formData.rawMaterials.length > 1 && (
                                                    <button 
                                                        type="button" 
                                                        className="btn btn-link text-danger p-0" 
                                                        onClick={() => removeRawMaterialRow(idx)}
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="mb-4">
                                <label className="premium-label">{t('common.notes', 'Notes / Instructions')}</label>
                                <textarea 
                                    className="modern-input w-100" 
                                    rows="2" 
                                    placeholder="Optional notes on batch recipe or machine setup..."
                                    value={formData.notes} 
                                    onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                                ></textarea>
                            </div>

                            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowCreateModal(false)}>
                                    {t('common.cancel', 'Cancel')}
                                </button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-4" style={{ background: '#0ea5e9', opacity: isSaving ? 0.65 : 1 }}>
                                    {isSaving ? t('Saving...', 'Saving...') : t('common.confirm', 'Submit Request')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ─── MODAL 2: FINISH PRODUCTION (DECLARE OUTPUT QUANTITY) ─── */}
            {showFinishModal && selectedOrder && (
                <div className="premium-modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
                    <div className="premium-modal shadow-2xl animate-scale-up" style={{ width: '520px', maxWidth: '95vw', background: 'white', borderRadius: '20px', padding: '28px' }}>
                        <div className="d-flex justify-content-between align-items-center mb-4 border-bottom pb-3">
                            <div>
                                <h4 className="m-0 fw-800">Finish Production {selectedOrder.id}</h4>
                                <p className="m-0 text-muted small">Submit manufactured output yield for Store Bincard receipt</p>
                            </div>
                            <button className="btn-close" onClick={() => setShowFinishModal(false)}></button>
                        </div>

                        <div className="alert alert-info py-2 px-3 mb-4 rounded-3 small">
                            <strong>Flow:</strong> Submitting will mark this order as <strong>Finished</strong>. The storekeeper will then select this order in <strong>Deliveries &gt; Bincards (Finished Goods)</strong> to assign the destination warehouse and officially receive it into stock.
                        </div>

                        <form onSubmit={handleFinishSubmit}>
                            <div className="mb-3">
                                <label className="premium-label">Finished Product</label>
                                <input 
                                    type="text" 
                                    className="modern-input w-100 bg-light" 
                                    value={selectedOrder.targetItemDesc || selectedOrder.targetItemId} 
                                    disabled 
                                />
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-md-6">
                                    <label className="premium-label">Planned Target Qty</label>
                                    <input 
                                        type="text" 
                                        className="modern-input w-100 bg-light" 
                                        value={`${selectedOrder.targetQty} ${selectedOrder.unitName || ''}`} 
                                        disabled 
                                    />
                                </div>
                                <div className="col-md-6">
                                    <label className="premium-label">Actual Produced / Finished Qty *</label>
                                    <input 
                                        type="number" 
                                        step="any" 
                                        min="0.01" 
                                        className="modern-input w-100" 
                                        placeholder="Enter output qty"
                                        value={finishData.producedQty} 
                                        onChange={e => setFinishData(prev => ({ ...prev, producedQty: e.target.value }))}
                                        required 
                                        autoFocus
                                    />
                                </div>
                            </div>

                            <div className="mb-4">
                                <label className="premium-label">{t('common.notes', 'Production / QC Notes')}</label>
                                <textarea 
                                    className="modern-input w-100" 
                                    rows="2" 
                                    placeholder="Optional notes on yield, batch results, inspection..."
                                    value={finishData.notes} 
                                    onChange={e => setFinishData(prev => ({ ...prev, notes: e.target.value }))}
                                ></textarea>
                            </div>

                            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowFinishModal(false)}>
                                    {t('common.cancel', 'Cancel')}
                                </button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-4" style={{ background: '#0ea5e9', opacity: isSaving ? 0.65 : 1 }}>
                                    <Send size={16} /> {isSaving ? 'Submitting...' : 'Submit Finished Output'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ─── MODAL 3: PRODUCTION DETAILS & VIEW/EDIT & PRINT ─── */}
            {showDetailsModal && selectedOrder && (
                <div className="modal-overlay">
                    <div className="modal-content print-area" style={{ maxWidth: '850px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', background: 'white' }}>
                        
                        {/* Header Actions - Non-printing (Matches Sales & Purchases) */}
                        <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2 align-items-center">
                                {!isEditing && selectedOrder.status === 'Requested' && (
                                    <>
                                        <button className="btn-modern btn-secondary" onClick={handleStartEdit} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                            <Edit3 size={14} style={{ color: '#f59e0b' }} /> Edit
                                        </button>
                                        <button className="btn-modern btn-secondary" onClick={() => handleCancelOrder(selectedOrder.id)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                            <Trash2 size={14} style={{ color: '#ef4444' }} /> Cancel Order
                                        </button>
                                    </>
                                )}
                                {!isEditing && (selectedOrder.status === 'In Progress' || selectedOrder.status === 'Issued') && (
                                    <button className="btn-modern btn-primary" onClick={handleOpenFinishModal} style={{ padding: '6px 14px', background: '#0ea5e9' }}>
                                        <CheckCircle size={14} /> Finish Production
                                    </button>
                                )}
                                {!isEditing && (
                                    <button className="btn-modern btn-primary" onClick={handlePrintDocument} style={{ padding: '6px 14px' }}>
                                        <Printer size={14} /> Print Document
                                    </button>
                                )}
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowDetailsModal(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        {/* EDITABLE FORM (When isEditing === true and status === 'Requested') */}
                        {isEditing ? (
                            <div className="p-4" style={{ overflowY: 'auto' }}>
                                <form onSubmit={handleSaveEditSubmit}>
                                    {/* Cards Removed */}

                                    {/* Raw Materials Editable Rows */}
                                    <div className="mb-4">
                                        <div className="d-flex justify-content-between align-items-center mb-2">
                                            <h6 className="m-0 fw-700" style={{ color: '#334155' }}>
                                                {t('production.rawMaterials', 'Raw Materials Required')}
                                            </h6>
                                            <button 
                                                type="button" 
                                                className="btn-modern btn-secondary py-1 px-3" 
                                                onClick={addEditRawRow} 
                                                style={{ fontSize: '12px' }}
                                            >
                                                <Plus size={14} /> Add Raw Material
                                            </button>
                                        </div>

                                        <div className="p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                            {editFormData.rawMaterials.map((row, idx) => (
                                                <div key={idx} className="row g-2 align-items-center mb-2">
                                                    <div className="col-md-8">
                                                        {row.itemId && (
                                                            <div className="mb-2 d-flex flex-wrap gap-1">
                                                                {warehouseStock.filter(ws => ws.itemId === row.itemId && parseFloat(ws.onHand) > 0).length > 0 ? (
                                                                    warehouseStock.filter(ws => ws.itemId === row.itemId && parseFloat(ws.onHand) > 0).map(ws => (
                                                                        <span key={ws.warehouseName} style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#f0fdf4', color: '#16a34a' }}>
                                                                            {ws.warehouseName}: {Number(ws.onHand).toLocaleString()}
                                                                        </span>
                                                                    ))
                                                                ) : (
                                                                    <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#fef2f2', color: '#dc2626' }}>
                                                                        No Stock in Warehouses
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                        <SearchableSelect 
                                                            options={rawItems.map(item => ({ value: item.id, label: `${item.description} - ${formatNumber(item.price)} ETB` }))}
                                                            value={row.itemId} 
                                                            onChange={val => updateEditRawRow(idx, 'itemId', val)}
                                                            placeholder="Select Raw Material"
                                                        />
                                                    </div>
                                                    <div className="col-md-3">
                                                        <input 
                                                            type="number" 
                                                            step="any" 
                                                            min="0.01" 
                                                            className="modern-input w-100" 
                                                            placeholder="Required Qty" 
                                                            value={row.requestedQty} 
                                                            onChange={e => updateEditRawRow(idx, 'requestedQty', e.target.value)}
                                                            required 
                                                        />
                                                    </div>
                                                    <div className="col-md-1 text-center">
                                                        {editFormData.rawMaterials.length > 1 && (
                                                            <button 
                                                                type="button" 
                                                                className="btn btn-link text-danger p-0" 
                                                                onClick={() => removeEditRawRow(idx)}
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="mb-4">
                                        <label className="premium-label">{t('common.notes', 'Notes / Instructions')}</label>
                                        <textarea 
                                            className="modern-input w-100" 
                                            rows="2" 
                                            value={editFormData.notes} 
                                            onChange={e => setEditFormData(prev => ({ ...prev, notes: e.target.value }))}
                                        ></textarea>
                                    </div>

                                    <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                                        <button type="button" className="btn-modern btn-secondary" onClick={handleCancelEdit}>
                                            {t('common.cancel', 'Cancel Edit')}
                                        </button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-4" style={{ background: '#0ea5e9', opacity: isSaving ? 0.65 : 1 }}>
                                            <Save size={16} /> {isSaving ? t('Saving...', 'Saving...') : t('common.save', 'Save Changes')}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        ) : (
                            /* READ-ONLY & PRINTABLE CONTAINER */
                            <div className="modal-body-scroll" style={{ flex: 1, overflowY: 'auto', background: 'white', padding: '40px' }}>
                                
                                {/* Company Branding Header */}
                                <div style={{ marginBottom: '30px', textAlign: 'center' }}>
                                    {settings.document_header ? (
                                        <img src={settings.document_header} alt="Company Header" style={{ maxWidth: '400px', maxHeight: '100px', objectFit: 'contain' }} />
                                    ) : (
                                        <h2 style={{ fontWeight: 800, color: 'var(--odoo-primary, #0ea5e9)', margin: 0, letterSpacing: '-0.5px' }}>
                                            {settings.productionHeader || 'PRODUCTION ORDER & RECIPE'}
                                        </h2>
                                    )}
                                </div>

                                {/* Order & Product Summary Section */}
                                <div className="row mb-4">
                                    <div className="col-7">
                                        <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>
                                            Target Finished Good
                                        </h6>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1e293b', marginBottom: '4px' }}>
                                            {selectedOrder.targetItemDesc || selectedOrder.targetItemId}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '2px' }}>
                                            <strong>Planned Target Qty:</strong> {parseFloat(selectedOrder.targetQty || 0).toLocaleString()} {selectedOrder.unitName || 'Units'}
                                        </div>
                                        {selectedOrder.producedQty > 0 && (
                                            <div style={{ fontSize: '0.85rem', color: '#10b981', fontWeight: 700 }}>
                                                <strong>Actual Output Yield:</strong> {parseFloat(selectedOrder.producedQty).toLocaleString()} {selectedOrder.unitName || 'Units'}
                                            </div>
                                        )}
                                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                            Operator / Registered By: <strong>{selectedOrder.userName || 'System'}</strong>
                                        </div>
                                    </div>
                                    <div className="col-5 text-end">
                                        <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Production ID</div>
                                            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-color, #0ea5e9)', marginBottom: '6px' }}>
                                                #{selectedOrder.id}
                                            </div>
                                            
                                            <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                                <span style={{ color: '#64748b' }}>Date:</span>
                                                <span style={{ fontWeight: 600 }}>
                                                    {selectedOrder.date ? new Date(selectedOrder.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '-'}
                                                </span>
                                            </div>
                                            <div className="d-flex justify-content-between" style={{ fontSize: '0.8rem' }}>
                                                <span style={{ color: '#64748b' }}>Status:</span>
                                                <span style={{ 
                                                    fontWeight: 700, 
                                                    color: selectedOrder.status === 'Completed' ? '#10b981' : selectedOrder.status === 'Finished' ? '#f59e0b' : selectedOrder.status === 'In Progress' ? '#0ea5e9' : '#eab308' 
                                                }}>
                                                    {selectedOrder.status === 'Requested' ? 'Pending RAW Issue' : selectedOrder.status === 'Finished' ? 'Finished (Pending Receipt)' : selectedOrder.status}
                                                </span>
                                            </div>
                                            {selectedOrder.targetWarehouseName && (
                                                <div className="d-flex justify-content-between mt-1" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Destination:</span>
                                                    <span style={{ fontWeight: 600 }}>{selectedOrder.targetWarehouseName}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Raw Materials Bill of Materials (BOM) Table */}
                                <h6 style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 800, color: '#475569', marginBottom: '10px' }}>
                                    Raw Material Bill of Materials (BOM) / Consumed
                                </h6>
                                <div className="table-responsive mb-4">
                                    <table className="table" style={{ borderCollapse: 'separate', borderSpacing: '0 4px', fontSize: '0.9rem' }}>
                                        <thead>
                                            <tr style={{ background: '#f8fafc' }}>
                                                <th style={{ border: 'none', borderRadius: '6px 0 0 6px', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Raw Material Item</th>
                                                <th className="text-center" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Requested Qty</th>
                                                <th className="text-center" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Issued Qty</th>
                                                <th className="text-end" style={{ border: 'none', borderRadius: '0 6px 6px 0', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Source Warehouse</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(selectedOrder.items || []).map((it, idx) => (
                                                <tr key={idx} style={{ background: '#ffffff' }}>
                                                    <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
                                                        <div style={{ fontWeight: 600, color: '#1e293b' }}>{it.itemDesc || it.itemId}</div>
                                                    </td>
                                                    <td className="text-center" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 600 }}>
                                                        {parseFloat(it.requestedQty || 0).toLocaleString()} {it.unitName || ''}
                                                    </td>
                                                    <td className="text-center" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#0ea5e9' }}>
                                                        {parseFloat(it.issuedQty || 0).toLocaleString()} {it.unitName || ''}
                                                    </td>
                                                    <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
                                                        {it.warehouseName ? (
                                                            <span style={{ fontWeight: 600, color: '#334155' }}>{it.warehouseName}</span>
                                                        ) : (
                                                            <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Pending Store Issue</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Notes Box */}
                                {selectedOrder.notes && (
                                    <div style={{ background: '#f8fafc', padding: '12px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '24px' }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Notes & Instructions:</div>
                                        <div style={{ fontSize: '0.85rem', color: '#334155' }}>{selectedOrder.notes}</div>
                                    </div>
                                )}

                                {/* QR Code & Signatures */}
                                <div className="row mt-4 pt-3 border-top align-items-center">
                                    <div className="col-4">
                                        <div style={{ display: 'inline-block', background: 'white', padding: '8px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                            <QRCodeCanvas value={`PRODUCTION_${selectedOrder.id}`} size={60} level="H" />
                                            <div style={{ fontSize: '0.55rem', textAlign: 'center', marginTop: '4px', color: '#94a3b8', fontWeight: 600 }}>PRODUCTION QR</div>
                                        </div>
                                    </div>
                                    <div className="col-4 text-center">
                                        <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '6px', fontSize: '0.75rem', color: '#64748b', marginTop: '30px' }}>
                                            Storekeeper Signature
                                        </div>
                                    </div>
                                    <div className="col-4 text-end">
                                        <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '6px', fontSize: '0.75rem', color: '#64748b', marginTop: '30px' }}>
                                            Production Supervisor
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Production;
