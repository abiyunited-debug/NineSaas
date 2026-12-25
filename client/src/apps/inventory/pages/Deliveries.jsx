import React, { useState, useEffect, useRef, useMemo } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import QRScannerModal from '../components/QRScannerModal';

import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Plus, Trash2, Tag, Eye, Truck, Package, CheckCircle, Clock, AlertCircle, Search, Printer, FileDown, User, ShoppingCart, RotateCcw, Scan, X, ChevronDown, ChevronUp, TrendingUp, History, Move, Settings2, Box, Calendar, Archive } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { printElement } from '../../../utils/printUtils';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
const API_BASE = API_URL;
const API_DELIVERIES = `${API_BASE}/deliveries`;
const API_PARTNERS = `${API_BASE}/partners`;
const API_INVENTORY = `${API_BASE}/inventory`;
const API_CUSTOMERS = `${API_BASE}/partners/customers`;
const API_QUANTITIES = `${API_BASE}/inventory/quantities`;
const API_ITEMS = `${API_BASE}/inventory/items`;
const API_PURCHASES = `${API_BASE}/purchases`;
const API_PRODUCTION = `${API_BASE}/production`;
const API_SETTINGS = `${API_BASE}/settings`;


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
        ((opt.label || '') + ' ' + (opt.searchText || '')).toLowerCase().includes(searchTerm.toLowerCase())
    );

    const selectedOption = (options || []).find(opt => opt.value === value);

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
                                background: opt.value === value ? '#eff6ff' : 'transparent',
                                color: opt.value === value ? '#3b82f6' : '#334155',
                                fontWeight: opt.value === value ? '600' : '400'
                            }}
                            className="select-item-opt"
                            onClick={() => {
                                onChange(opt.value);
                                setIsOpen(false);
                                setSearchTerm('');
                            }}
                            onMouseEnter={(e) => { if (opt.value !== value) e.target.style.background = '#f1f5f9'; }}
                            onMouseLeave={(e) => { if (opt.value !== value) e.target.style.background = 'transparent'; }}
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

const getStatusColor = (status) => {
    switch (status) {
        case 'Full Delivery': return '#10b981';
        case 'Partially Delivered': return '#f59e0b';
        case 'Standalone': return '#3b82f6';
        case 'Returned': return '#ef4444';
        case 'Pending': default: return '#64748b';
    }
};

const getStatusIcon = (status) => {
    switch (status) {
        case 'Full Delivery': return <CheckCircle size={14} />;
        case 'Partially Delivered': return <AlertCircle size={14} />;
        case 'Standalone': return <Truck size={14} />;
        case 'Returned': return <RotateCcw size={14} />;
        case 'Pending': default: return <Clock size={14} />;
    }
};

const Deliveries = ({ user: propUser }) => {
    const handleScan = (decodedText) => {
        console.log('Scanned Document:', decodedText);
        setShowScanner(false);

        if (decodedText.startsWith('DELIVERY_')) {
            const id = decodedText.replace('DELIVERY_', '');
            viewDetails(id);
        } else {
            notify('Invalid Delivery QR Code', 'error');
        }
    };

    const navigate = useNavigate();
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);
    const currentUser = propUser || JSON.parse(localStorage.getItem('user') || '{}');
    const canAdd = hasPermission(currentUser, 'deliveries', 'add');
    const canEdit = hasPermission(currentUser, 'deliveries', 'edit');
    const canDelete = hasPermission(currentUser, 'deliveries', 'delete');
    const handlePrintInvoice = () => {
        printElement();
    };
    const handleExportCSV = (dtInstance, filename) => {
        if (!dtInstance) return;
        const headers = [];
        const actionIndexes = [];
        dtInstance.columns().header().each((th, idx) => {
            if (th.innerText.toLowerCase() === 'actions' || th.innerText === '') actionIndexes.push(idx);
            else headers.push(`"${th.innerText.replace(/"/g, '""')}"`);
        });
        const rows = dtInstance.rows({ search: 'applied' }).nodes();
        let csvContent = headers.join(',') + '\n';
        Array.from(rows).forEach(row => {
            const cells = [];
            Array.from(row.querySelectorAll('td')).forEach((td, idx) => {
                if (!actionIndexes.includes(idx)) {
                    let text = td.innerText.replace(/"/g, '""').replace(/\n/g, ' ').trim();
                    cells.push(`"${text}"`);
                }
            });
            csvContent += cells.join(',') + '\n';
        });
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}_Export.csv`;
        URL.revokeObjectURL(link.href);
    };
    const { t } = useLanguage();
    const [deliveries, setDeliveries] = useState([]);
    const [bincards, setBincards] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [globalWarehouseId, setGlobalWarehouseId] = useState('');
    const ALL_DELIVERY_TABS = [
        { id: 'history', label: t('History', 'History'), icon: <History size={16} /> },
        { id: 'bincards', label: t('Bincards', 'Bincards'), icon: <FileDown size={16} /> },
        { id: 'stock', label: t('Warehouse Stock', 'Warehouse Stock'), icon: <Package size={16} /> },
        { id: 'warehouses', label: t('Warehouses', 'Warehouses'), icon: <Box size={16} /> }
    ];
    const allowedDeliveryTabs = ALL_DELIVERY_TABS.filter(tab => hasTabPermission(currentUser, 'deliveries', tab.id));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(currentUser, 'deliveries', ALL_DELIVERY_TABS, 'history'));

    useEffect(() => {
        if (allowedDeliveryTabs.length > 0 && !hasTabPermission(currentUser, 'deliveries', activeTab)) {
            setActiveTab(allowedDeliveryTabs[0].id);
        }
    }, [currentUser, activeTab]);
    const [visibleColumns, setVisibleColumns] = useState({
        ID: true,
        SalesId: true,
        customerName: true,
        Date: true,
        Type: true,
        userName: true,
        Status: true
    });
    const [visibleBincardCols, setVisibleBincardCols] = useState({
        date: true,
        referenceId: true,
        itemDesc: true,
        warehouseName: true,
        quantityIn: true,
        quantityOut: true,
        userName: true
    });
    const [showColumnSelector, setShowColumnSelector] = useState(false);
    const [selectedBincardGroup, setSelectedBincardGroup] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [selectedDelivery, setSelectedDelivery] = useState(null);
    const [notification, setNotification] = useState(null);
    const [showScanner, setShowScanner] = useState(false);
    const [settings, setSettings] = useState({});
    const [showWarehouseModal, setShowWarehouseModal] = useState(false);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await axios.get(API_SETTINGS);
                setSettings(res.data);
            } catch (err) {
                console.error("Failed to load settings:", err);
            }
        };
        fetchSettings();
    }, []);

    const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
    const [adjustmentForm, setAdjustmentForm] = useState({
        itemId: '', warehouseId: '', adjustmentType: '', quantity: 1, reason: '', date: new Date().toISOString().split('T')[0]
    });
    const [showTransferModal, setShowTransferModal] = useState(false);
    const [transferForm, setTransferForm] = useState({ itemId: '', fromId: '', toId: '', quantity: 1 });
    const [warehouseStock, setWarehouseStock] = useState([]);
    const stockTableRef = useRef(null);
    const stockDtRef = useRef(null);

    // Warehouse Management
    const [warehouseForm, setWarehouseForm] = useState({ name: '', location: '' });
    const warehousesTableRef = useRef(null);
    const warehousesDtRef = useRef(null);

    // Process Transaction Modal
    const [showProcessModal, setShowProcessModal] = useState(false);
    const [processType, setProcessType] = useState('Purchase');
    const [pendingOrders, setPendingOrders] = useState([]);
    const [selectedOrderId, setSelectedOrderId] = useState('');
    const [processItems, setProcessItems] = useState([]);
    const [loadingProcess, setLoadingProcess] = useState(false);


    // New delivery form
    const [saleIdInput, setSaleIdInput] = useState('');
    const [saleStatus, setSaleStatus] = useState(null);
    const [loadingStatus, setLoadingStatus] = useState(false);
    const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().split('T')[0]);
    const [deliveryItems, setDeliveryItems] = useState([]);
    const [deliverableSales, setDeliverableSales] = useState([]);
    const [loadingDropdown, setLoadingDropdown] = useState(false);

    // Standalone Delivery additions
    const [deliveryType, setDeliveryType] = useState('Sale-linked'); // 'Sale-linked' or 'Standalone'
    const [selectedCustomerId, setSelectedCustomerId] = useState('');
    const [customers, setCustomers] = useState([]);
    const [inventoryItems, setInventoryItems] = useState([]);
    const [itemSearchTerm, setItemSearchTerm] = useState('');

    const bincardTableRef = useRef(null);
    const bincardDtRef = useRef(null);

    // Metrics calculation
    const DeliveryMetrics = () => {
        const today = new Date().toISOString().split('T')[0];
        const todayCount = deliveries?.filter(d => d.Date?.split('T')[0] === today).length || 0;
        const pendingCount = deliveries?.filter(d => d.Status?.toLowerCase() === 'pending').length || 0;
        const totalItems = inventoryItems?.length || 0;
        const totalStock = warehouseStock?.reduce((acc, s) => acc + parseFloat(s.onHand || 0), 0) || 0;

        return (
            null /* Metric Cards Removed */
        );
    };

    const tableRef = useRef(null);
    const dtRef = useRef(null);

    const formatNumber = (n, d = 2) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n || 0);
    const formatQty = (n) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(n) || 0);

    const notify = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3500);
    };

    useEffect(() => {
        fetchDeliveries();
        fetchCustomers();
        fetchInventory();
        fetchWarehouses();
        fetchBincards();
        fetchWarehouseStock();
    }, []);

    const fetchWarehouses = async () => {
        try {
            const res = await axios.get(`${API_INVENTORY}/warehouses`);
            setWarehouses(res.data || []);
        } catch (err) { console.error('Error fetching warehouses:', err); }
    };

    const fetchBincards = async () => {
        try {
            const res = await axios.get(`${API_INVENTORY}/bincards`);
            setBincards(res.data || []);
        } catch (err) { console.error('Error fetching bincards:', err); }
    };

    const handleCreateWarehouse = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (warehouseForm.id) {
                await axios.put(`${API_INVENTORY}/warehouses/${warehouseForm.id}`, warehouseForm);
                notify('Warehouse updated successfully');
            } else {
                await axios.post(`${API_INVENTORY}/warehouses`, warehouseForm);
                notify('Warehouse created successfully');
            }
            setWarehouseForm({ name: '', location: '' });
            fetchWarehouses();
        } catch (err) { notify('Error saving warehouse', 'error'); }
        finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeleteWarehouse = async (id) => {
        if (!window.confirm('Delete this warehouse? This may affect stock records.')) return;
        try {
            await axios.delete(`${API_INVENTORY}/warehouses/${id}`);
            notify('Warehouse deleted');
            fetchWarehouses();
        } catch (err) { notify('Error deleting warehouse', 'error'); }
    };

    const fetchWarehouseStock = async () => {
        try {
            const res = await axios.get(`${API_DELIVERIES}/warehouse-stock`);
            // Only use the breakdown array
            setWarehouseStock(res.data?.warehouseStock || []);
        } catch (err) { console.error('Error fetching warehouse stock:', err); }
    };

    const fetchCustomers = async () => {
        try {
            const res = await axios.get(API_CUSTOMERS);
            setCustomers(res.data || []);
        } catch (err) {
            console.error('Error fetching customers:', err);
        }
    };

    const fetchInventory = async () => {
        try {
            const [itemRes, qtyRes] = await Promise.all([
                axios.get(API_ITEMS),
                axios.get(API_QUANTITIES)
            ]);

            const qMap = {};
            (qtyRes.data || []).forEach(q => { qMap[q.itemsId] = q.available; });

            const preppedItems = (itemRes.data || [])
                .filter(i => !i.isService)
                .map(i => {
                    const id = i.id || i.ID || i.itemsId || i.ItemsId;
                    return {
                        ...i,
                        id: id,
                        available: qMap[id] || 0
                    };
                });

            setInventoryItems(preppedItems);
        } catch (err) {
            console.error('Error fetching inventory:', err);
        }
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return 'N/A';
        const d = new Date(dateStr);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
    };

    const fetchDeliverableSales = async () => {
        setLoadingDropdown(true);
        try {
            const res = await axios.get(`${API_DELIVERIES}/deliverable-sales`);
            setDeliverableSales(res.data);
        } catch {
            notify('Error loading pending sales', 'error');
        } finally {
            setLoadingDropdown(false);
        }
    };

    const fetchDeliveries = async () => {
        try {
            const res = await axios.get(API_DELIVERIES);
            setDeliveries(res.data);
        } catch {
            notify('Error loading deliveries', 'error');
        }
    };

    useEffect(() => {
        const handleDelete = (e) => handleDeleteWarehouse(e.detail);
        const handleEdit = (e) => {
            const wh = warehouses.find(w => w.id === e.detail);
            if (wh) {
                setWarehouseForm(wh);
                setShowWarehouseModal(true);
            }
        };
        window.addEventListener('deleteWarehouse', handleDelete);
        window.addEventListener('editWarehouse', handleEdit);
        return () => {
            window.removeEventListener('deleteWarehouse', handleDelete);
            window.removeEventListener('editWarehouse', handleEdit);
        };
    }, [warehouses]);

    const [dateRange, setDateRange] = useState({ from: '', to: '' });

    const filteredDeliveries = useMemo(() => {
        if (!deliveries) return null;
        return deliveries.filter(d => {
            const date = new Date(d.Date);
            if (dateRange.from && date < new Date(new Date(dateRange.from).setHours(0, 0, 0, 0))) return false;
            if (dateRange.to && date > new Date(new Date(dateRange.to).setHours(23, 59, 59, 999))) return false;
            return true;
        });
    }, [deliveries, dateRange]);

    // Unified DataTable Management
    useEffect(() => {
        // Cleanup function to safely destroy any existing table instance
        const cleanup = () => {
            if (dtRef.current) {
                dtRef.current.destroy();
                dtRef.current = null;
            }
            if (bincardDtRef.current) {
                bincardDtRef.current.destroy();
                bincardDtRef.current = null;
            }
            if (stockDtRef.current) {
                stockDtRef.current.destroy();
                stockDtRef.current = null;
            }
            if (warehousesDtRef.current) {
                warehousesDtRef.current.destroy();
                warehousesDtRef.current = null;
            }
        };

        const initHistoryTable = () => {
            if (!filteredDeliveries || activeTab !== 'history') return;
            if (tableRef.current && window.$ && window.$.fn.DataTable) {
                dtRef.current = window.$(tableRef.current).DataTable({
                    destroy: true, pageLength: 10, order: [[3, 'desc']],
                    responsive: true,
                    autoWidth: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Delivery_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Delivery_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Delivery_Report', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: filteredDeliveries,
                    columns: [
                        { data: 'ID', render: d => `<span style="font-weight:600">${d}</span>`, visible: visibleColumns.ID },
                        { data: 'SalesId', visible: visibleColumns.SalesId },
                        { data: 'customerName', render: (d, t, row) => { const phones = [row?.customerPhone, row?.customerPhone2].filter(Boolean).join(' / '); if (t === 'filter' || t === 'type') return `${d || 'Walk-in'} ${phones}`; return phones ? `<div>${d || 'Walk-in'}<span style="display:none"> ${phones}</span></div>` : (d || 'Walk-in'); }, visible: visibleColumns.customerName },
                        { data: 'Date', render: (d, t) => t === 'sort' ? d : formatDate(d), visible: visibleColumns.Date },
                        { data: 'Type', visible: visibleColumns.Type },
                        { data: 'userName', render: d => d || 'System', visible: visibleColumns.userName },
                        {
                            data: 'Status',
                            visible: visibleColumns.Status,
                            render: (data, type, row) => {
                                const color = getStatusColor(data);
                                return `<span style="display:inline-flex;align-items:center;gap:6px;background:${color}20;color:${color};padding:4px 10px;border-radius:20px;font-size:0.75rem;font-weight:600">
                                            ${data}
                                        </span>`;
                            }
                        }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').off('click').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            viewDetails(data.ID);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function (i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        };

        const initBincardTable = () => {
            if (!bincards || activeTab !== 'bincards') return;

            const grouped = {};
            bincards.forEach(b => {
                const ref = b.referenceId || 'Unknown';
                if (!grouped[ref]) {
                    grouped[ref] = {
                        referenceId: ref,
                        date: b.date,
                        userName: b.userName || 'System',
                        itemsMoved: 0,
                        entries: []
                    };
                }
                grouped[ref].itemsMoved += (parseFloat(b.quantityIn) > 0 || parseFloat(b.quantityOut) > 0) ? 1 : 0;
                grouped[ref].entries.push(b);
            });
            const groupedBincards = Object.values(grouped);

            if (bincardTableRef.current && window.$ && window.$.fn.DataTable) {
                bincardDtRef.current = window.$(bincardTableRef.current).DataTable({
                    destroy: true, pageLength: 10, order: [[0, 'desc']],
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Bincard_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Bincard_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Bincard_Report', orientation: 'landscape', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: bincards,
                    columns: [
                        { data: 'date', render: (d, t) => t === 'sort' ? d : formatDate(d), visible: visibleBincardCols.date },
                        { data: 'referenceId', render: d => `<span style="font-weight:600;color:var(--accent-color)">${d}</span>`, visible: visibleBincardCols.referenceId },
                        { data: 'itemDesc', visible: visibleBincardCols.itemDesc },
                        { data: 'warehouseName', render: d => d || 'Unassigned', visible: visibleBincardCols.warehouseName },
                        { data: 'quantityIn', render: d => parseFloat(d) > 0 ? `<span style="color:#10b981;font-weight:600">+${formatQty(d)}</span>` : '-', visible: visibleBincardCols.quantityIn },
                        { data: 'quantityOut', render: d => parseFloat(d) > 0 ? `<span style="color:#ef4444;font-weight:600">-${formatQty(d)}</span>` : '-', visible: visibleBincardCols.quantityOut },
                        { data: 'userName', render: d => d || 'System', visible: visibleBincardCols.userName }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').off('click').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            const group = grouped[data.referenceId];
                            if (group) setSelectedBincardGroup(group);
                        });
                    },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function (i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        };

        const initStockTable = () => {
            if (!warehouseStock || activeTab !== 'stock') return;
            if (stockTableRef.current && window.$ && window.$.fn.DataTable) {
                stockDtRef.current = window.$(stockTableRef.current).DataTable({
                    destroy: true, pageLength: 25, order: [[1, 'asc']],
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Warehouse_Stock' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Warehouse_Stock' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Warehouse_Stock' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: warehouseStock,
                    columns: [
                        { data: 'itemId', render: d => `<span style="font-weight:600">${d}</span>` },
                        { data: 'itemDescription' },
                        { data: 'warehouseName' },
                        { data: 'onHand', render: d => `<span style="font-weight:700;color:${parseFloat(d) > 0 ? '#10b981' : '#64748b'}">${formatQty(d)}</span>` }
                    ],
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function (i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        };

        const initWarehousesTable = () => {
            if (!warehouses || activeTab !== 'warehouses') return;
            if (warehousesTableRef.current && window.$ && window.$.fn.DataTable) {
                warehousesDtRef.current = window.$(warehousesTableRef.current).DataTable({
                    destroy: true, pageLength: 10,
                    responsive: true, autoWidth: true, dom: 'rtip',
                    data: warehouses,
                    columns: [
                        { data: 'id' },
                        { data: 'name', render: d => `<span style="font-weight:600">${d}</span>` },
                        { data: 'location' }
                    ],
                    createdRow: (row, data) => {
                        row.style.cursor = 'pointer';
                        row.onclick = () => window.dispatchEvent(new CustomEvent('editWarehouse', { detail: data.id }));
                    }
                });
            }
        };

        cleanup();
        const timer = setTimeout(() => {
            if (activeTab === 'history') initHistoryTable();
            else if (activeTab === 'bincards') initBincardTable();
            else if (activeTab === 'stock') initStockTable();
            else if (activeTab === 'warehouses') initWarehousesTable();
        }, 100);

        return () => {
            clearTimeout(timer);
            // We don't call cleanup() here to prevent the table from flickering on every small state update,
            // but the next effect run will call it.
        };
    }, [filteredDeliveries, bincards, warehouses, warehouseStock, visibleColumns, visibleBincardCols, activeTab]);

    const loadSaleStatus = async (saleId) => {
        if (!saleId) return;
        setLoadingStatus(true);
        setSaleStatus(null);
        setDeliveryItems([]);
        try {
            const res = await axios.get(`${API_DELIVERIES}/sale/${saleId}`);
            setSaleStatus(res.data);
            // Pre-fill delivery items with remaining quantities (only non-zero remaining)
            const prefilled = res.data.items
                .filter(i => i.RemainingQty > 0)
                .map(i => ({
                    ItemId: i.ItemId,
                    itemDescription: i.itemDescription,
                    Quantity: i.RemainingQty,
                    maxQty: i.RemainingQty,
                    SoldQty: i.SoldQty,
                    DeliveredQty: i.DeliveredQty,
                    isService: i.isService
                }));
            setDeliveryItems(prefilled);
        } catch (err) {
            notify(err.response?.data?.error || 'Sale not found', 'error');
        } finally {
            setLoadingStatus(false);
        }
    };

    const updateDeliveryItemField = (index, field, value) => {
        const updated = [...deliveryItems];
        updated[index][field] = value;
        setDeliveryItems(updated);
    };

    const addItemToStandalone = (itemId) => {
        console.log('DEBUG: addItemToStandalone called with:', itemId);
        const item = inventoryItems.find(i => {
            const id = i.id || i.ID || i.itemsId || i.ItemsId;
            return String(id) === String(itemId);
        });

        if (!item) {
            console.warn('DEBUG: Item NOT found in inventoryItems list. ItemId attempted:', itemId);
            console.log('DEBUG: Current inventoryItems:', inventoryItems);
            return;
        }

        const id = item.id || item.ID || item.itemsId || item.ItemsId;
        if (deliveryItems.some(di => String(di.ItemId) === String(id))) {
            return notify('Item already added.');
        }

        const newItem = {
            ItemId: id,
            description: item.description || item.Description || item.itemDesc || 'No Description',
            Quantity: 1,
            available: item.available || item.qtyAvailable || 0
        };
        console.log('DEBUG: Successfully adding item:', newItem);
        setDeliveryItems(prev => [...prev, newItem]);
    };

    const removeItemFromStandalone = (index) => {
        setDeliveryItems(deliveryItems.filter((_, i) => i !== index));
    };

    const handleReturnDelivery = async (deliveryId) => {
        if (!window.confirm('Are you sure you want to return these items to inventory? This will mark the delivery as Returned.')) return;
        try {
            await axios.post(`${API_DELIVERIES}/${deliveryId}/return`);
            notify('Items returned to inventory successfully!');
            setShowDetailsModal(false);
            fetchDeliveries();
        } catch (err) {
            notify(err.response?.data?.error || 'Error returning items', 'error');
        }
    };

    const handleConvertToSale = (delivery) => {
        // Use react-router navigate for smoother SPA transition
        navigate(`/sales?fromDelivery=${delivery.ID}`);
    };

    const handleSaveDelivery = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            const isStandalone = deliveryType === 'Standalone';
            const validItems = deliveryItems.filter(i => parseFloat(i.Quantity) > 0);
            if (validItems.length === 0) return notify('Please enter at least one delivery quantity.', 'error');

            if (isStandalone && !selectedCustomerId) return notify('Please select a customer.', 'error');
            if (!isStandalone && !saleIdInput.trim()) return notify('Please select a sale transaction.', 'error');

            await axios.post(API_DELIVERIES, {
                SalesId: isStandalone ? null : saleIdInput.trim(),
                CustomerId: isStandalone ? selectedCustomerId : null,
                Type: deliveryType,
                Date: deliveryDate,
                userId: currentUser.id, // Track who created this delivery
                items: validItems.map(i => ({
                    ItemId: i.ItemId,
                    Quantity: parseFloat(i.Quantity),
                    warehouseId: globalWarehouseId || null
                }))
            });

            notify('Delivery recorded successfully!');
            setShowModal(false);
            resetModal();
            fetchDeliveries();
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving delivery', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleSaveAdjustment = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (!adjustmentForm.itemId || !adjustmentForm.warehouseId || !adjustmentForm.adjustmentType) {
                return notify('Please fill all required fields', 'error');
            }
            await axios.post(`${API_INVENTORY}/adjustments`, {
                ...adjustmentForm,
                date: adjustmentForm.date || new Date().toISOString().split('T')[0],
                userId: currentUser.id
            });
            notify('Adjustment recorded successfully!');
            setShowAdjustmentModal(false);
            setAdjustmentForm({ itemId: '', warehouseId: '', adjustmentType: '', quantity: 1, reason: '', date: new Date().toISOString().split('T')[0] });
            fetchBincards();
            fetchWarehouseStock();
        } catch (err) {
            notify(err.response?.data?.error || 'Error recording adjustment', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleSaveTransfer = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (!transferForm.itemId || !transferForm.fromId || !transferForm.toId || !transferForm.quantity) {
                return notify('Please fill all required fields', 'error');
            }
            if (transferForm.fromId === transferForm.toId) {
                return notify('Source and destination warehouses must be different', 'error');
            }
            await axios.post(`${API_INVENTORY}/transfers`, {
                ...transferForm,
                userId: currentUser.id
            });
            notify('Transfer recorded successfully!');
            setShowTransferModal(false);
            setTransferForm({ itemId: '', fromId: '', toId: '', quantity: 1 });
            fetchBincards();
            fetchWarehouseStock();
        } catch (err) {
            notify(err.response?.data?.error || 'Error recording transfer', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const fetchPendingOrders = async () => {
        try {
            const res = await axios.get(`${API_INVENTORY}/pending-orders`);
            setPendingOrders(res.data || []);
        } catch (err) { console.error('Error fetching pending orders', err); }
    };

    const loadOrderToProcess = async (id, type) => {
        setLoadingProcess(true);
        setSelectedOrderId(id);
        setProcessItems([]);
        if (!id) {
            setLoadingProcess(false);
            return;
        }
        try {
            let res;
            if (type === 'Purchase') {
                res = await axios.get(`${API_PURCHASES}/${id}`);
                setProcessItems((res.data.items || []).map((i, idx) => ({
                    rowKey: `${i.ItemId}-${idx}-${Date.now()}`,
                    ItemId: i.ItemId,
                    itemDescription: i.itemDescription,
                    Quantity: i.Quantity,
                    processQty: i.Quantity,
                    warehouseId: warehouses[0]?.id || ''
                })));
            } else if (type === 'Production') {
                res = await axios.get(`${API_PRODUCTION}/${id}`);
                setProcessItems((res.data.items || []).map((i, idx) => ({
                    rowKey: `${i.itemId}-${idx}-${Date.now()}`,
                    ItemId: i.itemId,
                    itemDescription: i.itemDesc || i.itemId,
                    Quantity: i.requestedQty,
                    processQty: i.requestedQty,
                    warehouseId: warehouses[0]?.id || ''
                })));
            } else if (type === 'Finished Product') {
                res = await axios.get(`${API_PRODUCTION}/${id}`);
                const finalQty = parseFloat(res.data.producedQty || res.data.targetQty || 0);
                setProcessItems([{
                    rowKey: `${res.data.targetItemId}-0-${Date.now()}`,
                    ItemId: res.data.targetItemId,
                    itemDescription: res.data.targetItemDesc || res.data.targetItemId,
                    Quantity: finalQty,
                    processQty: finalQty,
                    warehouseId: warehouses[0]?.id || ''
                }]);
            } else {
                res = await axios.get(`${API_DELIVERIES}/${id}`);
                setProcessItems((res.data.items || []).map((i, idx) => ({
                    rowKey: `${i.ItemId}-${idx}-${Date.now()}`,
                    ItemId: i.ItemId,
                    itemDescription: i.itemDescription || i.description || i.ItemId,
                    Quantity: i.Quantity,
                    processQty: i.Quantity,
                    warehouseId: i.warehouseId || warehouses[0]?.id || ''
                })));
            }
        } catch (err) {
            notify('Error loading order details', 'error');
        } finally {
            setLoadingProcess(false);
        }
    };

    // Split a row: duplicate it with processQty=0 and a different (second) warehouse
    const handleSplitRow = (rowKey) => {
        setProcessItems(prev => {
            const idx = prev.findIndex(r => r.rowKey === rowKey);
            if (idx === -1) return prev;
            const original = prev[idx];
            const splitRow = {
                ...original,
                rowKey: `${original.ItemId}-split-${Date.now()}`,
                processQty: 0,
                warehouseId: warehouses[1]?.id || warehouses[0]?.id || ''
            };
            const next = [...prev];
            next.splice(idx + 1, 0, splitRow);
            return next;
        });
    };

    const handleRemoveSplitRow = (rowKey) => {
        setProcessItems(prev => prev.filter(r => r.rowKey !== rowKey));
    };

    const handleSaveProcess = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            const validItems = processItems.filter(i => parseFloat(i.processQty) > 0);
            if (validItems.length === 0) return notify('No quantities to process', 'error');
            if (validItems.some(i => !i.warehouseId)) return notify('Warehouse required for all processed items', 'error');

            // Validate: sum of split rows per item must not exceed ordered quantity
            const itemTotals = {};
            for (const item of validItems) {
                itemTotals[item.ItemId] = (itemTotals[item.ItemId] || 0) + parseFloat(item.processQty || 0);
            }
            for (const item of processItems) {
                if (itemTotals[item.ItemId] > parseFloat(item.Quantity)) {
                    return notify(`Total quantity for "${item.itemDescription}" (${itemTotals[item.ItemId]}) exceeds ordered quantity (${item.Quantity})`, 'error');
                }
            }

            await axios.post(`${API_INVENTORY}/bincards/process`, {
                type: processType,
                id: selectedOrderId,
                userId: currentUser.id,
                items: validItems.map(i => ({
                    ItemId: i.ItemId,
                    Quantity: i.processQty,
                    warehouseId: i.warehouseId
                }))
            });

            notify('Transaction processed and stock updated!');
            setShowProcessModal(false);
            setProcessItems([]);
            setSelectedOrderId('');
            fetchBincards();
            fetchInventory();
        } catch (err) {
            notify(err.response?.data?.error || 'Error processing transaction', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeleteDelivery = async (id) => {
        if (!window.confirm('Delete this delivery? Committed quantities will be restored.')) return;
        try {
            await axios.delete(`${API_DELIVERIES}/${id}`);
            notify('Delivery deleted.');
            fetchDeliveries();
        } catch {
            notify('Error deleting delivery', 'error');
        }
    };

    const viewDetails = async (id) => {
        try {
            const res = await axios.get(`${API_DELIVERIES}/${id}`);
            setSelectedDelivery(res.data);
            setShowDetailsModal(true);
        } catch {
            notify('Error loading details', 'error');
        }
    };

    const resetModal = () => {
        setSaleIdInput('');
        setSaleStatus(null);
        setDeliveryItems([]);
        setDeliveryDate(new Date().toISOString().split('T')[0]);
        setGlobalWarehouseId('');
        setDeliverableSales([]);
        setDeliveryType('Sale-linked');
        setSelectedCustomerId('');
    };

    return (
        <div className="page-relative-root">
            {/* Global Notification Banner */}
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

            {/* DASHBOARD HEADER */}
            <div className="dashboard-header no-print">
                <div className="header-content">
                    <div className="header-icon-box" style={{ background: 'var(--odoo-primary)' }}>
                        <Truck size={28} />
                    </div>
                    <div className="header-text">
                        <h2>{t('deliveries.title', 'Deliveries & Logistics')}</h2>
                        <p>{t('deliveries.subtitle', 'Track shipping history, bincards, and warehouse stock levels')}</p>
                    </div>
                </div>

                <div className="header-actions">
                    <div className="d-flex gap-2">
                        <button className="btn-modern btn-secondary" onClick={() => setShowScanner(true)}>
                            <Scan size={18} /> <span>{t('Scan', 'Scan')}</span>
                        </button>
                        <button className="btn-modern btn-secondary" onClick={() => {
                            if (activeTab === 'history') fetchDeliveries();
                            else if (activeTab === 'bincards') fetchBincards();
                            else fetchWarehouseStock();
                        }}>
                            <Clock size={18} /> <span>{t('Refresh', 'Refresh')}</span>
                        </button>
                        {activeTab === 'history' && canAdd && (
                            <button className="btn-modern btn-primary" onClick={() => { setShowModal(true); fetchDeliverableSales(); }} style={{ background: 'var(--odoo-primary)', boxShadow: 'var(--odoo-primary-shadow)' }}>
                                <Plus size={18} /> <span>{t('New Delivery', 'New Delivery')}</span>
                            </button>
                        )}
                        {activeTab === 'bincards' && canAdd && (
                            <button className="btn-modern btn-primary" onClick={() => { setShowProcessModal(true); fetchPendingOrders(); }} style={{ background: 'var(--odoo-primary)', boxShadow: 'var(--odoo-primary-shadow)' }}>
                                <Plus size={18} /> <span>{t('Process New', 'Process New')}</span>
                            </button>
                        )}
                        {activeTab === 'warehouses' && canAdd && (
                            <button className="btn-modern btn-primary" onClick={() => setShowWarehouseModal(true)} style={{ background: 'var(--odoo-primary)', boxShadow: 'var(--odoo-primary-shadow)' }}>
                                <Plus size={18} /> <span>{t('New Warehouse', 'New Warehouse')}</span>
                            </button>
                        )}
                        {activeTab === 'stock' && canAdd && (
                            <div className="d-flex gap-2">
                                <button className="btn-modern btn-primary" onClick={() => setShowTransferModal(true)} style={{ background: 'var(--odoo-primary)', boxShadow: 'var(--odoo-primary-shadow)' }}>
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="me-1"><path d="m18 16 4-4-4-4" /><path d="m6 8-4 4 4 4" /><path d="m14.5 4-5 16" /></svg>
                                    <span>Transfer Stock</span>
                                </button>
                                <button className="btn-modern btn-primary" onClick={() => setShowAdjustmentModal(true)} style={{ background: 'var(--odoo-primary)', boxShadow: 'var(--odoo-primary-shadow)' }}>
                                    <Plus size={18} /> <span>Adjustment</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* METRICS SECTION */}
            <DeliveryMetrics />

            {/* MAIN CONTENT AREA */}
            <div className="premium-table-container">
                <div className="no-print d-flex justify-content-between align-items-center mb-4 px-2">
                    <ResponsiveTabs activeLabel={activeTab}>
                        {allowedDeliveryTabs.map(tab => (
                            <button key={tab.id}
                                className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab.id)}
                            >
                                {tab.icon} {tab.label}
                            </button>
                        ))}
                    </ResponsiveTabs>

                    {activeTab !== 'stock' && (
                        <div className="d-flex gap-3 align-items-center">
                            <div className="d-flex gap-2 align-items-center">
                                <div className="position-relative">
                                    <input type="date" className="modern-input py-1 px-3" value={dateRange.from} onChange={e => setDateRange(prev => ({ ...prev, from: e.target.value }))} style={{ fontSize: '12px', width: '130px' }} />
                                    <label className="premium-label position-absolute" style={{ top: '-18px', left: '0', opacity: 0.7 }}>From</label>
                                </div>
                                <div className="position-relative">
                                    <input type="date" className="modern-input py-1 px-3" value={dateRange.to} onChange={e => setDateRange(prev => ({ ...prev, to: e.target.value }))} style={{ fontSize: '12px', width: '130px' }} />
                                    <label className="premium-label position-absolute" style={{ top: '-18px', left: '0', opacity: 0.7 }}>To</label>
                                </div>
                                {(dateRange.from || dateRange.to) && (
                                    <button className="btn-modern btn-secondary p-1 px-3" onClick={() => setDateRange({ from: '', to: '' })} style={{ fontSize: '11px' }}>✕ Clear</button>
                                )}
                            </div>
                            <div className="border-start ps-3 position-relative">
                                <button className="btn-modern btn-secondary" onClick={() => setShowColumnSelector(!showColumnSelector)}>
                                    <Tag size={16} /> {t('Columns', 'Cols')}
                                </button>
                                {showColumnSelector && (
                                    <div className="glass-panel shadow-lg" style={{ position: 'absolute', top: '100%', right: 0, zIndex: 1000, width: '220px', padding: '16px', marginTop: '8px', border: '1px solid rgba(0,0,0,0.1)' }}>
                                        <h5 className="premium-label mb-3">Adjust Visibility</h5>
                                        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                            {activeTab === 'history' && Object.keys(visibleColumns).map(col => (
                                                <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', cursor: 'pointer', fontSize: '12px' }}>
                                                    <input type="checkbox" checked={visibleColumns[col]} onChange={() => setVisibleColumns(prev => ({ ...prev, [col]: !prev[col] }))} />
                                                    {col.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                                                </label>
                                            ))}
                                            {activeTab === 'bincards' && Object.keys(visibleBincardCols).map(col => (
                                                <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', cursor: 'pointer', fontSize: '12px' }}>
                                                    <input type="checkbox" checked={visibleBincardCols[col]} onChange={() => setVisibleBincardCols(prev => ({ ...prev, [col]: !prev[col] }))} />
                                                    {col.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <div style={{ minHeight: '400px' }}>
                    {allowedDeliveryTabs.length === 0 && (
                        <div style={{ padding: '60px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0', margin: '20px 0' }}>
                            <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🔒</div>
                            <h4 style={{ fontWeight: 700, color: '#334155' }}>Access Restricted</h4>
                            <p style={{ color: '#64748b', margin: 0 }}>You do not have permission to view any tabs in the Deliveries module. Please contact your administrator.</p>
                        </div>
                    )}

                    {hasTabPermission(currentUser, 'deliveries', 'history') && (
                        <div style={{ display: activeTab === 'history' ? 'block' : 'none' }}>
                            <table ref={tableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Sale #</th>
                                        <th>Customer</th>
                                        <th>Date</th>
                                        <th>Type</th>
                                        <th>User</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    )}

                    {hasTabPermission(currentUser, 'deliveries', 'bincards') && (
                        <div style={{ display: activeTab === 'bincards' ? 'block' : 'none' }}>
                            <table ref={bincardTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Ref #</th>
                                        <th>Item</th>
                                        <th>Warehouse</th>
                                        <th>IN</th>
                                        <th>OUT</th>
                                        <th>User</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    )}

                    {hasTabPermission(currentUser, 'deliveries', 'stock') && (
                        <div style={{ display: activeTab === 'stock' ? 'block' : 'none' }}>
                            <table ref={stockTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>Item ID</th>
                                        <th>Description</th>
                                        <th>Warehouse</th>
                                        <th>On Hand</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    )}

                    {hasTabPermission(currentUser, 'deliveries', 'warehouses') && (
                        <div style={{ display: activeTab === 'warehouses' ? 'block' : 'none' }}>
                            <table ref={warehousesTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Name</th>
                                        <th>Location</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* NEW DELIVERY MODAL */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '850px' }}>
                        <div className="modal-header-premium">
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box">
                                    <Truck size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title-premium">Create New Delivery</h3>
                                    <p className="modal-subtitle-premium">Dispatch products to customers or internal teams</p>
                                </div>
                            </div>
                            <button className="close-btn-premium" onClick={() => setShowModal(false)}><X size={24} /></button>
                        </div>

                        <form onSubmit={handleSaveDelivery} style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                            <div className="modal-body-scroll" style={{ padding: '30px' }}>
                                <div className="d-flex gap-2 mb-4">
                                    <button type="button" onClick={() => { resetModal(); setDeliveryType('Sale-linked'); }} className={`btn-modern ${deliveryType === 'Sale-linked' ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '8px 16px', fontSize: '13px', borderRadius: '10px' }}>
                                        From Sales Order
                                    </button>
                                    <button type="button" onClick={() => { resetModal(); setDeliveryType('Standalone'); }} className={`btn-modern ${deliveryType === 'Standalone' ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '8px 16px', fontSize: '13px', borderRadius: '10px' }}>
                                        Standalone Delivery
                                    </button>
                                </div>

                                {deliveryType === 'Sale-linked' && (
                                    <div className="row g-3 mb-4">
                                        <div className="col-md-6">
                                            <div className="glass-panel p-3 h-100" style={{ borderRadius: '12px' }}>
                                                <label className="form-label" style={{ fontWeight: 600 }}>Select Approved Sales Order</label>
                                                <SearchableSelect
                                                    options={deliverableSales.map(s => {
                                                        const phones = [s.customerPhone, s.customerPhone2].filter(Boolean).join(' / ');
                                                        return {
                                                            value: s.ID || s.id,
                                                            label: `${s.ID || s.id} - ${s.customerName || 'Walk-in'}${phones ? ` (📞 ${phones})` : ''} (${new Date(s.Date).toLocaleDateString()})`,
                                                            searchText: `${s.ID || s.id} ${s.customerName || ''} ${phones}`
                                                        };
                                                    })}
                                                    value={saleIdInput}
                                                    onChange={val => { setSaleIdInput(val); if (val) loadSaleStatus(val); }}
                                                    placeholder="-- Select Pending Order --"
                                                />
                                            </div>
                                        </div>
                                        <div className="col-md-6">
                                            <div className="glass-panel p-3 h-100" style={{ borderRadius: '12px' }}>
                                                <label className="form-label" style={{ fontWeight: 600 }}>Delivery Date</label>
                                                <input type="date" className="modern-input" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} required />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {deliveryType === 'Standalone' && (
                                    <div className="row g-3 mb-4">
                                        <div className="col-md-4">
                                            <div className="glass-panel p-3 h-100" style={{ borderRadius: '12px' }}>
                                                <label className="form-label" style={{ fontWeight: 600 }}>Select Customer</label>
                                                <SearchableSelect
                                                    options={customers.map(c => {
                                                        const phones = [c.phone1, c.phone2].filter(Boolean).join(' / ');
                                                        return {
                                                            value: c.id,
                                                            label: `${c.name}${phones ? ` - 📞 ${phones}` : ''}${c.tin ? ` (TIN: ${c.tin})` : ''}`,
                                                            searchText: `${c.name || ''} ${c.phone1 || ''} ${c.phone2 || ''} ${c.tin || ''} ${c.id || ''}`
                                                        };
                                                    })}
                                                    value={selectedCustomerId}
                                                    onChange={val => setSelectedCustomerId(val)}
                                                    placeholder="-- Walk-in / Select Customer --"
                                                />
                                            </div>
                                        </div>
                                        <div className="col-md-4">
                                            <div className="glass-panel p-3 h-100" style={{ borderRadius: '12px' }}>
                                                <label className="form-label" style={{ fontWeight: 600 }}>Delivery Date</label>
                                                <input type="date" className="modern-input" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} required />
                                            </div>
                                        </div>
                                        <div className="col-md-4">
                                            <div className="glass-panel p-3 h-100" style={{ borderRadius: '12px' }}>
                                                <label className="form-label" style={{ fontWeight: 600 }}>Default Warehouse</label>
                                                <select className="modern-input" value={globalWarehouseId} onChange={e => setGlobalWarehouseId(e.target.value)}>
                                                    <option value="">-- Optional --</option>
                                                    {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {deliveryType === 'Standalone' && (
                                    <div className="col-12 mt-4 glass-panel p-3" style={{ borderRadius: '16px', background: 'rgba(59,130,246,0.03)', border: '1px solid rgba(59,130,246,0.1)' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                            <h4 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>
                                                <Package size={16} style={{ marginRight: '6px' }} /> Items to Deliver
                                            </h4>
                                            <div style={{ width: '60%' }}>
                                                <SearchableSelect
                                                    options={inventoryItems.map(i => ({
                                                        value: (i.id || i.ID || i.itemsId || i.ItemsId),
                                                        label: `${i.description || i.Description || i.itemDesc || 'No Desc'} (Available: ${i.available || i.qtyAvailable || 0})`
                                                    }))}
                                                    onChange={addItemToStandalone}
                                                    placeholder="Search and add items..."
                                                />
                                            </div>
                                        </div>
                                        <div className="table-responsive">
                                            <table className="table table-sm" style={{ fontSize: '13px' }}>
                                                <thead>
                                                    <tr>
                                                        <th style={{ width: '40%' }}>Item</th>
                                                        <th style={{ width: '20%' }}>In Stock</th>
                                                        <th style={{ width: '25%' }}>Qty to Deliver</th>
                                                        <th style={{ width: '15%' }}>Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {deliveryItems.length > 0 ? deliveryItems.map((item, idx) => (
                                                        <tr key={idx}>
                                                            <td style={{ fontWeight: 600 }}>
                                                                {item.description}
                                                                <div className="mt-2 d-flex flex-wrap gap-1">
                                                                    {warehouseStock.filter(ws => ws.itemId === item.ItemId && parseFloat(ws.onHand) > 0).length > 0 ? (
                                                                        warehouseStock.filter(ws => ws.itemId === item.ItemId && parseFloat(ws.onHand) > 0).map(ws => (
                                                                            <span key={ws.warehouseName} style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#f0fdf4', color: '#16a34a' }}>
                                                                                {ws.warehouseName}: {formatQty(ws.onHand)}
                                                                            </span>
                                                                        ))
                                                                    ) : (
                                                                        <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#fff1f2', color: '#e11d48' }}>
                                                                            Out of Stock
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td style={{ color: '#64748b' }}>{formatQty(item.available || 0)}</td>
                                                            <td>
                                                                <input
                                                                    type="number"
                                                                    className="modern-input py-1"
                                                                    min="0.01"
                                                                    max={item.available}
                                                                    step="any"
                                                                    value={item.Quantity}
                                                                    onChange={e => updateDeliveryItemField(idx, 'Quantity', e.target.value)}
                                                                />
                                                            </td>
                                                            <td>
                                                                <button type="button" className="action-btn text-danger" onClick={() => removeItemFromStandalone(idx)} style={{ background: 'rgba(239,68,68,0.1)', border: 'none', width: '32px', height: '32px', borderRadius: '8px' }}>
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    )) : (
                                                        <tr><td colSpan="4" className="text-center py-4 color-muted">No items added yet. Search above to add items.</td></tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                {deliveryType === 'Sale-linked' && saleStatus && (
                                    <>
                                        {/* Previous Deliveries Panel */}
                                        {saleStatus.previousDeliveries.length > 0 && (
                                            <div className="glass-panel p-3 mb-4" style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: '12px' }}>
                                                <h5 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#b45309', marginBottom: '10px' }}>
                                                    <AlertCircle size={16} style={{ marginRight: '6px' }} />
                                                    Previous Deliveries for {saleIdInput}
                                                </h5>
                                                <div className="table-responsive rounded-3 p-3 glass-panel" style={{ background: 'rgba(255,255,255,0.4)', marginTop: '10px' }}>
                                                    <table className="table table-custom table-sm" style={{ fontSize: '13px' }}>
                                                        <thead>
                                                            <tr><th>Delivery ID</th><th>Date</th><th>Status</th></tr>
                                                        </thead>
                                                        <tbody>
                                                            {saleStatus.previousDeliveries.map(pd => (
                                                                <tr key={pd.ID}>
                                                                    <td style={{ fontWeight: 600 }}>{pd.ID}</td>
                                                                    <td>{new Date(pd.Date).toLocaleDateString()}</td>
                                                                    <td>
                                                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: getStatusColor(pd.Status), fontWeight: 600, fontSize: '12px' }}>
                                                                            {getStatusIcon(pd.Status)} {pd.Status}
                                                                        </span>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        )}

                                        {/* Item Delivery Table */}
                                        <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '12px' }}>
                                            <Package size={16} style={{ marginRight: '6px' }} />
                                            Items to Deliver
                                        </h4>
                                        <div className="table-responsive rounded-3 p-3 glass-panel" style={{ background: 'rgba(255,255,255,0.4)', marginTop: '10px' }}>
                                            <table className="table table-custom table-sm" style={{ fontSize: '13px' }}>
                                                <thead>
                                                    <tr>
                                                        <th>Item</th>
                                                        <th>Sold</th>
                                                        <th>Delivered</th>
                                                        <th>Remaining</th>
                                                        <th>Deliver Now</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {saleStatus.items.map((item, idx) => {
                                                        const di = deliveryItems.find(d => d.ItemId === item.ItemId);
                                                        const isFullyDelivered = item.RemainingQty <= 0;
                                                        return (
                                                            <tr key={idx} style={{ opacity: isFullyDelivered ? 0.5 : 1 }}>
                                                                <td style={{ fontWeight: 600 }}>
                                                                    {item.ItemId} - {item.itemDescription}
                                                                    {!!item.isService && <span style={{ marginLeft: '6px', fontSize: '10px', background: 'rgba(59,130,246,0.15)', color: '#3b82f6', padding: '2px 6px', borderRadius: '4px' }}>Service</span>}
                                                                    {!item.isService && (
                                                                        <div className="mt-2 d-flex flex-wrap gap-1">
                                                                            {warehouseStock.filter(ws => ws.itemId === item.ItemId && parseFloat(ws.onHand) > 0).length > 0 ? (
                                                                                warehouseStock.filter(ws => ws.itemId === item.ItemId && parseFloat(ws.onHand) > 0).map(ws => (
                                                                                    <span key={ws.warehouseName} style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#f0fdf4', color: '#16a34a' }}>
                                                                                        {ws.warehouseName}: {formatQty(ws.onHand)}
                                                                                    </span>
                                                                                ))
                                                                            ) : (
                                                                                <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#fff1f2', color: '#e11d48' }}>
                                                                                    Out of Stock
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td style={{ color: '#64748b' }}>{formatQty(item.SoldQty)}</td>
                                                                <td style={{ color: '#10b981', fontWeight: 600 }}>{formatQty(item.DeliveredQty)}</td>
                                                                <td style={{ color: item.RemainingQty > 0 ? '#ef4444' : '#10b981', fontWeight: 700 }}>
                                                                    {formatQty(item.RemainingQty)}
                                                                </td>
                                                                <td>
                                                                    {isFullyDelivered ? (
                                                                        <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 600 }}>✓ Complete</span>
                                                                    ) : (
                                                                        <input
                                                                            type="number"
                                                                            className="modern-input py-1"
                                                                            min="0"
                                                                            max={item.RemainingQty}
                                                                            step="any"
                                                                            value={di ? di.Quantity : 0}
                                                                            onChange={e => {
                                                                                const diIdx = deliveryItems.findIndex(d => d.ItemId === item.ItemId);
                                                                                if (diIdx >= 0) updateDeliveryItemField(diIdx, 'Quantity', e.target.value);
                                                                            }}
                                                                        />
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </>
                                )}

                                {(!saleStatus && deliveryType !== 'Standalone') && (
                                    <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8', fontSize: '14px' }}>
                                        <Truck size={40} style={{ opacity: 0.3, marginBottom: '10px', display: 'block', margin: '0 auto 10px' }} />
                                        Select a sale from the dropdown above to see its items and delivery history.
                                    </div>
                                )}
                            </div>

                            <div className="modal-footer-premium mt-auto">
                                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', width: '100%' }}>
                                    <button type="button" className="btn-modern btn-secondary" onClick={() => { setShowModal(false); resetModal(); }}>Discard</button>
                                    {(saleStatus || (deliveryType === 'Standalone' && deliveryItems.length > 0)) && (
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary">
                                            <Truck size={16} /> {isSaving ? 'Saving...' : 'Save Delivery'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}


            {showDetailsModal && selectedDelivery && (
                <div className="modal-overlay">
                    <div className="modal-content print-area" style={{ maxWidth: '850px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        {/* Header Actions - Non-printing */}
                        <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2">
                                {canDelete && (
                                    <button className="btn-modern btn-secondary" onClick={() => handleDeleteDelivery(selectedDelivery.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                        <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                    </button>
                                )}
                                <button className="btn-modern btn-primary" onClick={handlePrintInvoice} style={{ padding: '6px 14px' }}>
                                    <Printer size={14} /> Print Delivery Note
                                </button>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowDetailsModal(false)}><X size={20} /></button>
                        </div>

                        {/* Scrollable Container */}
                        <div className="modal-body-scroll" style={{ flex: 1, overflowY: 'auto', background: 'white', padding: '40px' }}>
                            {/* Business Branding */}
                            <div style={{ marginBottom: '30px', textAlign: 'center' }}>
                                {settings.document_header ? (
                                    <img src={settings.document_header} alt="Business Header" style={{ maxWidth: '100%', height: 'auto', maxHeight: '80px', objectFit: 'contain' }} />
                                ) : (
                                    <h2 style={{ fontWeight: 800, letterSpacing: '-1px', color: '#1e293b' }}>{settings.deliveryHeader || 'DELIVERY NOTE'}</h2>
                                )}
                            </div>

                            <div className="row mb-4">
                                <div className="col-7">
                                    <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>Recipient</h6>
                                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>{selectedDelivery.customerName || 'Walk-in'}</div>
                                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                        Registered User: {selectedDelivery.userName || 'System'}
                                    </div>
                                </div>
                                <div className="col-5 text-end">
                                    <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Delivery ID</div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-color)', marginBottom: '8px' }}>#{selectedDelivery.ID}</div>

                                        <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                            <span style={{ color: '#64748b' }}>Date:</span>
                                            <span style={{ fontWeight: 600 }}>{new Date(selectedDelivery.Date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                                        </div>
                                        <div className="d-flex justify-content-between" style={{ fontSize: '0.8rem' }}>
                                            <span style={{ color: '#64748b' }}>Status:</span>
                                            <span style={{ fontWeight: 700, color: getStatusColor(selectedDelivery.Status) }}>{selectedDelivery.Status}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="row mb-3">
                                <div className="col-md-6">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                        <Package size={12} color="#3b82f6" />
                                        <span style={{ fontSize: '0.8rem' }}><strong>Shipment Type:</strong> {selectedDelivery.Type === 'Standalone' ? 'Inventory Transfer' : 'Sales Transaction'}</span>
                                    </div>
                                    {selectedDelivery.SalesId && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                            <ShoppingCart size={12} color="#10b981" />
                                            <span style={{ fontSize: '0.8rem' }}><strong>Related Sale ID:</strong> {selectedDelivery.SalesId}</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="table-responsive">
                                <table className="table" style={{ borderCollapse: 'separate', borderSpacing: '0 4px', fontSize: '0.9rem' }}>
                                    <thead>
                                        <tr style={{ background: '#f8fafc' }}>
                                            <th style={{ border: 'none', borderRadius: '6px 0 0 6px', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Item Description</th>
                                            <th className="text-end" style={{ border: 'none', borderRadius: '0 6px 6px 0', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Quantity Shipped</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedDelivery.items.map((item, idx) => (
                                            <tr key={idx} style={{ background: '#ffffff' }}>
                                                <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
                                                    <div style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.85rem' }}>{item.itemDescription || item.description || 'Unknown Item'}</div>
                                                    {!!item.isService && <span style={{ fontSize: '0.6rem', background: '#eff6ff', color: '#3b82f6', padding: '1px 5px', borderRadius: '3px', fontWeight: 700, textTransform: 'uppercase', marginTop: '2px', display: 'inline-block' }}>Service</span>}
                                                </td>
                                                <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#1e293b' }}>{formatQty(item.Quantity)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="row mt-4">
                                <div className="col-6">
                                    <div style={{ display: 'inline-block', background: 'white', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                        <QRCodeCanvas value={`DELIVERY_${selectedDelivery.ID}`} size={60} level="H" />
                                        <div style={{ fontSize: '0.55rem', textAlign: 'center', marginTop: '6px', color: '#94a3b8', fontWeight: 600 }}>DELIVERY SCAN</div>
                                    </div>
                                </div>
                                <div className="col-6 text-end align-self-end">
                                    <div style={{ borderTop: '2px solid #e2e8f0', padding: '10px', textAlign: 'center', width: '180px', marginLeft: 'auto' }}>
                                        <div style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '16px' }}>Receiver's Signature</div>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-4 pt-3 border-top no-print d-flex gap-2">
                                {selectedDelivery.Status !== 'Returned' && selectedDelivery.Status !== 'Sold' && canEdit && (
                                    <button className="btn-modern" onClick={() => handleReturnDelivery(selectedDelivery.ID)} style={{ flex: 1, padding: '8px', background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', fontSize: '13px' }}>
                                        <RotateCcw size={14} /> Return to Inventory
                                    </button>
                                )}
                                {selectedDelivery.Type === 'Standalone' && selectedDelivery.Status === 'Standalone' && hasPermission(currentUser, 'sales', 'add') && (
                                    <button className="btn-modern btn-primary" onClick={() => handleConvertToSale(selectedDelivery)} style={{ flex: 1, padding: '8px', fontSize: '13px' }}>
                                        <ShoppingCart size={14} /> Convert to Sale
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* ADJUSTMENT MODAL */}
            {showAdjustmentModal && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '500px' }}>
                        <div className="modal-header">
                            <div>
                                <h3 className="modal-title">New Bincard Entry</h3>
                                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Manual Stock Adjustment</div>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowAdjustmentModal(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSaveAdjustment} className="p-4">
                            <div className="mb-3">
                                <label className="form-label">Adjustment Date</label>
                                <input 
                                    type="date" 
                                    className="modern-input" 
                                    value={adjustmentForm.date || new Date().toISOString().split('T')[0]} 
                                    onChange={e => setAdjustmentForm({ ...adjustmentForm, date: e.target.value })} 
                                    required 
                                />
                            </div>
                            <div className="mb-3">
                                <label className="form-label">Item</label>
                                <SearchableSelect
                                    options={inventoryItems.map(i => ({
                                        value: i.id,
                                        label: i.code ? `${i.description} (${i.code})` : i.description,
                                        searchText: `${i.description} ${i.code || ''}`
                                    }))}
                                    value={adjustmentForm.itemId}
                                    onChange={val => setAdjustmentForm({ ...adjustmentForm, itemId: val })}
                                    placeholder="Select Item"
                                />
                                {adjustmentForm.itemId && (
                                    <div className="mt-2 d-flex flex-wrap gap-1">
                                        {warehouseStock.filter(ws => ws.itemId === adjustmentForm.itemId && parseFloat(ws.onHand) > 0).length > 0 ? (
                                            warehouseStock.filter(ws => ws.itemId === adjustmentForm.itemId && parseFloat(ws.onHand) > 0).map(ws => (
                                                <span key={ws.warehouseName} style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#f0fdf4', color: '#16a34a' }}>
                                                    {ws.warehouseName}: {formatQty(ws.onHand)}
                                                </span>
                                            ))
                                        ) : (
                                            <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#fff1f2', color: '#e11d48' }}>
                                                Out of Stock
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div className="mb-3">
                                <label className="form-label">Warehouse</label>
                                <SearchableSelect
                                    options={warehouses.map(w => ({ value: w.id, label: w.name }))}
                                    value={adjustmentForm.warehouseId}
                                    onChange={val => setAdjustmentForm({ ...adjustmentForm, warehouseId: val })}
                                    placeholder="Select Warehouse"
                                />
                            </div>
                            <div className="row mb-3">
                                <div className="col-6">
                                    <label className="form-label">Type</label>
                                    <select className="modern-input" value={adjustmentForm.adjustmentType} onChange={e => setAdjustmentForm({ ...adjustmentForm, adjustmentType: e.target.value })} required>
                                        <option value="">Select Type</option>
                                        <option value="Increase">Increase (+)</option>
                                        <option value="Decrease">Decrease (-)</option>
                                    </select>
                                </div>
                                <div className="col-6">
                                    <label className="form-label">Quantity</label>
                                    <input type="number" className="modern-input" value={adjustmentForm.quantity} onChange={e => setAdjustmentForm({ ...adjustmentForm, quantity: e.target.value })} min="0.01" step="any" required />
                                </div>
                            </div>
                            <div className="mb-4">
                                <label className="form-label">Reason / Reference</label>
                                <textarea className="modern-input" value={adjustmentForm.reason} onChange={e => setAdjustmentForm({ ...adjustmentForm, reason: e.target.value })} placeholder="Reason for adjustment" style={{ minHeight: '80px' }} required />
                            </div>
                            <div className="text-end">
                                <button type="button" className="btn-modern btn-secondary me-2" onClick={() => setShowAdjustmentModal(false)}>Cancel</button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary">{isSaving ? 'Saving...' : 'Save Adjustment'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* TRANSFER MODAL */}
            {showTransferModal && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '500px' }}>
                        <div className="modal-header">
                            <div>
                                <h3 className="modal-title">New Bincard Entry</h3>
                                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Manual Warehouse Transfer</div>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowTransferModal(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSaveTransfer} className="p-4">
                            <div className="mb-3">
                                <label className="form-label">Item</label>
                                <SearchableSelect
                                    options={inventoryItems.map(i => ({ value: i.id, label: `${i.id} - ${i.description}` }))}
                                    value={transferForm.itemId}
                                    onChange={val => setTransferForm({ ...transferForm, itemId: val })}
                                    placeholder="Select Item"
                                />
                                {transferForm.itemId && (
                                    <div className="mt-2 d-flex flex-wrap gap-1">
                                        {warehouseStock.filter(ws => ws.itemId === transferForm.itemId && parseFloat(ws.onHand) > 0).length > 0 ? (
                                            warehouseStock.filter(ws => ws.itemId === transferForm.itemId && parseFloat(ws.onHand) > 0).map(ws => (
                                                <span key={ws.warehouseName} style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#f0fdf4', color: '#16a34a' }}>
                                                    {ws.warehouseName}: {formatQty(ws.onHand)}
                                                </span>
                                            ))
                                        ) : (
                                            <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#fff1f2', color: '#e11d48' }}>
                                                Out of Stock
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div className="row mb-3">
                                <div className="col-6">
                                    <label className="form-label">From Warehouse</label>
                                    <SearchableSelect
                                        options={warehouses.map(w => ({ value: w.id, label: w.name }))}
                                        value={transferForm.fromId}
                                        onChange={val => setTransferForm({ ...transferForm, fromId: val })}
                                        placeholder="Source"
                                    />
                                </div>
                                <div className="col-6">
                                    <label className="form-label">To Warehouse</label>
                                    <SearchableSelect
                                        options={warehouses.map(w => ({ value: w.id, label: w.name }))}
                                        value={transferForm.toId}
                                        onChange={val => setTransferForm({ ...transferForm, toId: val })}
                                        placeholder="Destination"
                                    />
                                </div>
                            </div>
                            <div className="mb-4">
                                <label className="form-label">Quantity</label>
                                <input type="number" className="modern-input" value={transferForm.quantity} onChange={e => setTransferForm({ ...transferForm, quantity: e.target.value })} min="0.01" step="any" required />
                            </div>
                            <div className="text-end">
                                <button type="button" className="btn-modern btn-secondary me-2" onClick={() => setShowTransferModal(false)}>Cancel</button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary">{isSaving ? 'Saving...' : 'Save Transfer'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* PROCESS TRANSACTION MODAL */}
            {showProcessModal && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '800px' }}>
                        <div className="modal-header">
                            <h3 className="modal-title">Process Pending Transaction</h3>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowProcessModal(false)}><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSaveProcess} className="modern-form p-4">
                            <div className="row g-3 mb-4">
                                <div className="col-md-6">
                                    <div className="glass-panel p-3 h-100" style={{ borderRadius: '12px' }}>
                                        <label className="form-label" style={{ fontWeight: 600 }}>Transaction Type</label>
                                        <select className="modern-input" value={processType} onChange={e => { setProcessType(e.target.value); setSelectedOrderId(''); setProcessItems([]); }} required>
                                            <option value="Purchase">Purchase Order (Goods Receipt)</option>
                                            <option value="Delivery">Delivery (Sales Goods)</option>
                                            <option value="Production">Production (Raw Material Issue)</option>
                                            <option value="Finished Product">Production (Finished Goods Receipt)</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="glass-panel p-3 h-100" style={{ borderRadius: '12px' }}>
                                        <label className="form-label" style={{ fontWeight: 600 }}>Select Pending Transaction</label>
                                        <select className="modern-input" value={selectedOrderId} onChange={e => loadOrderToProcess(e.target.value, processType)} required>
                                            <option value="">-- Select {processType} --</option>
                                            {pendingOrders.filter(o => o.type === processType).map(o => (
                                                <option key={o.id} value={o.id}>{o.id} ({new Date(o.date).toLocaleDateString()})</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {processItems.length > 0 && (() => {
                                // Count rows per ItemId to know which rows are splits
                                const itemRowCounts = {};
                                processItems.forEach(r => { itemRowCounts[r.ItemId] = (itemRowCounts[r.ItemId] || 0) + 1; });

                                // Current split totals per ItemId for validation display
                                const splitTotals = {};
                                processItems.forEach(r => { splitTotals[r.ItemId] = (splitTotals[r.ItemId] || 0) + parseFloat(r.processQty || 0); });

                                return (
                                    <div className="mt-4 p-3 glass-panel" style={{ background: processType === 'Purchase' ? 'rgba(16,185,129,0.05)' : 'rgba(59,130,246,0.05)', borderRadius: '12px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                            <h4 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Assign Warehouses</h4>
                                            <span style={{ fontSize: '12px', color: '#64748b' }}>Use ⊕ Split to send one item to multiple warehouses</span>
                                        </div>
                                        <div className="table-responsive">
                                            <table className="table table-sm">
                                                <thead>
                                                    <tr>
                                                        <th>Item</th>
                                                        <th>Ordered Qty</th>
                                                        <th>Process Qty</th>
                                                        <th>Warehouse</th>
                                                        <th>Actions</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {processItems.map((item) => {
                                                        const splitCount = itemRowCounts[item.ItemId];
                                                        const total = splitTotals[item.ItemId];
                                                        const overLimit = total > parseFloat(item.Quantity) + 0.0001;
                                                        return (
                                                            <tr key={item.rowKey} style={{ background: overLimit ? 'rgba(239,68,68,0.05)' : 'transparent' }}>
                                                                <td style={{ fontWeight: 600, fontSize: '13px' }}>
                                                                    {item.ItemId} - {item.itemDescription}
                                                                    {splitCount > 1 && <span style={{ marginLeft: '6px', fontSize: '10px', background: 'rgba(59,130,246,0.15)', color: '#3b82f6', padding: '2px 6px', borderRadius: '4px' }}>Split</span>}
                                                                    {overLimit && <div style={{ fontSize: '10px', color: '#ef4444', fontWeight: 400 }}>⚠ Total {formatQty(total)} exceeds ordered {formatQty(item.Quantity)}</div>}
                                                                </td>
                                                                <td style={{ color: '#64748b' }}>{formatQty(item.Quantity)}</td>
                                                                <td>
                                                                    <input
                                                                        type="number"
                                                                        className="modern-input py-1"
                                                                        min="0"
                                                                        step="any"
                                                                        value={item.processQty}
                                                                        style={{ borderColor: overLimit ? '#ef4444' : undefined }}
                                                                        onChange={e => setProcessItems(prev => prev.map(r => r.rowKey === item.rowKey ? { ...r, processQty: e.target.value } : r))}
                                                                    />
                                                                </td>
                                                                <td>
                                                                    <select
                                                                        className="modern-input py-1"
                                                                        value={item.warehouseId}
                                                                        onChange={e => setProcessItems(prev => prev.map(r => r.rowKey === item.rowKey ? { ...r, warehouseId: e.target.value } : r))}
                                                                    >
                                                                        <option value="">Select Warehouse</option>
                                                                        {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                                                    </select>
                                                                </td>
                                                                <td style={{ whiteSpace: 'nowrap' }}>
                                                                    <button
                                                                        type="button"
                                                                        title="Split to another warehouse"
                                                                        onClick={() => handleSplitRow(item.rowKey)}
                                                                        style={{ background: 'rgba(59,130,246,0.1)', color: '#3b82f6', border: 'none', borderRadius: '6px', padding: '4px 8px', fontSize: '13px', cursor: 'pointer', marginRight: '4px' }}
                                                                    >⊕ Split</button>
                                                                    {splitCount > 1 && (
                                                                        <button
                                                                            type="button"
                                                                            title="Remove this split row"
                                                                            onClick={() => handleRemoveSplitRow(item.rowKey)}
                                                                            style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: 'none', borderRadius: '6px', padding: '4px 8px', fontSize: '13px', cursor: 'pointer' }}
                                                                        >✕</button>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                );
                            })()}

                            <div className="form-actions mt-4 pt-3 border-top text-end">
                                <button type="button" className="btn-modern btn-secondary me-2" onClick={() => setShowProcessModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary" disabled={processItems.length === 0 || isSaving}>
                                    {isSaving ? 'Processing...' : 'Confirm Processing'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showWarehouseModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '500px' }}>
                        <div className="modal-header-premium">
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box">
                                    <Box size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title-premium">{warehouseForm.id ? 'Edit Warehouse' : 'Add Warehouse'}</h3>
                                    <p className="modal-subtitle-premium">{warehouseForm.id ? 'Update location details' : 'Register a new storage location'}</p>
                                </div>
                            </div>
                            <button className="close-btn-premium" onClick={() => setShowWarehouseModal(false)}><X size={24} /></button>
                        </div>
                        <form onSubmit={async (e) => {
                            await handleCreateWarehouse(e);
                            setShowWarehouseModal(false);
                        }} className="p-4">
                            <div className="mb-4">
                                <label className="form-label">Warehouse Name</label>
                                <input type="text" className="modern-input py-2" placeholder="e.g. Main Warehouse A" value={warehouseForm.name} onChange={e => setWarehouseForm({ ...warehouseForm, name: e.target.value })} required />
                            </div>
                            <div className="mb-4">
                                <label className="form-label">Location / Address</label>
                                <input type="text" className="modern-input py-2" placeholder="e.g. Addis Ababa, Bole" value={warehouseForm.location} onChange={e => setWarehouseForm({ ...warehouseForm, location: e.target.value })} />
                            </div>
                            <div className="d-flex justify-content-between pt-3">
                                <div>
                                    {warehouseForm.id && canDelete && (
                                        <button type="button" className="btn-modern btn-danger px-4" onClick={async () => {
                                            await handleDeleteWarehouse(warehouseForm.id);
                                            setShowWarehouseModal(false);
                                        }}>
                                            <Trash2 size={18} /> <span>Delete</span>
                                        </button>
                                    )}
                                </div>
                                <div className="d-flex gap-2">
                                    <button type="button" className="btn-modern btn-secondary" onClick={() => setShowWarehouseModal(false)}>Cancel</button>
                                    {(warehouseForm.id ? canEdit : canAdd) && (
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-4">{isSaving ? 'Saving...' : (warehouseForm.id ? 'Save Changes' : 'Create Warehouse')}</button>
                                    )}
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <QRScannerModal
                isOpen={showScanner}
                onClose={() => setShowScanner(false)}
                onScan={handleScan}
            />

            {selectedBincardGroup && (
                <div className="modal-overlay">
                    <div className="modal-content print-area animate-slide-up" style={{ maxWidth: '850px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        {/* Header Actions - Non-printing */}
                        <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2">
                                <button className="btn-modern btn-primary" onClick={() => window.print()} style={{ padding: '6px 14px' }}>
                                    <Printer size={14} /> Print Document
                                </button>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setSelectedBincardGroup(null)}><X size={20} /></button>
                        </div>

                        {/* Scrollable Container */}
                        <div className="modal-body-scroll" style={{ flex: 1, overflowY: 'auto', background: 'white', padding: '40px' }}>
                            {/* Business Branding */}
                            <div style={{ marginBottom: '30px', textAlign: 'center' }}>
                                {settings.document_header ? (
                                    <img src={settings.document_header} alt="Business Header" style={{ maxWidth: '100%', height: 'auto', maxHeight: '80px', objectFit: 'contain' }} />
                                ) : (
                                    <h2 style={{ fontWeight: 800, letterSpacing: '-1px', color: '#1e293b' }}>TRANSACTION DETAILS</h2>
                                )}
                            </div>

                            <div className="row mb-4">
                                <div className="col-7">
                                    <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>Processed By</h6>
                                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>{selectedBincardGroup.userName || 'System'}</div>
                                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                        Movements: {selectedBincardGroup.itemsMoved} item(s)
                                    </div>
                                </div>
                                <div className="col-5 text-end">
                                    <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Transaction ID</div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-color)', marginBottom: '8px' }}>{selectedBincardGroup.referenceId}</div>

                                        <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                            <span style={{ color: '#64748b' }}>Date:</span>
                                            <span style={{ fontWeight: 600 }}>{formatDate(selectedBincardGroup.date)}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                                <table className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead style={{ background: '#f8fafc' }}>
                                        <tr>
                                            <th style={{ fontSize: '0.75rem', padding: '12px 16px', color: '#64748b' }}>ITEM</th>
                                            <th style={{ fontSize: '0.75rem', padding: '12px 16px', color: '#64748b' }}>WAREHOUSE</th>
                                            <th style={{ fontSize: '0.75rem', padding: '12px 16px', color: '#64748b', textAlign: 'right' }}>IN</th>
                                            <th style={{ fontSize: '0.75rem', padding: '12px 16px', color: '#64748b', textAlign: 'right' }}>OUT</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedBincardGroup.entries.map((b, idx) => (
                                            <tr key={idx} style={{ borderBottom: idx !== selectedBincardGroup.entries.length - 1 ? '1px solid #e2e8f0' : 'none' }}>
                                                <td style={{ padding: '12px 16px', fontWeight: 600, color: '#334155' }}>
                                                    {b.itemDesc}
                                                </td>
                                                <td style={{ padding: '12px 16px', color: '#64748b' }}>{b.warehouseName || 'Unassigned'}</td>
                                                <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                                    {parseFloat(b.quantityIn) > 0 ? <span style={{ color: '#10b981', fontWeight: 600 }}>+{formatQty(b.quantityIn)}</span> : '-'}
                                                </td>
                                                <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                                    {parseFloat(b.quantityOut) > 0 ? <span style={{ color: '#ef4444', fontWeight: 600 }}>-{formatQty(b.quantityOut)}</span> : '-'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};



export default Deliveries;
