import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import QRScannerModal from '../components/QRScannerModal';

import { createPortal } from 'react-dom';
import axios from 'axios';
import { Plus, Edit2, Trash2, ShoppingCart, CreditCard, User, Calendar, Tag, Trash, Eye, CheckCircle, AlertTriangle, FileText, Printer, FileDown, Clock, XCircle, Truck, Scan, X, TrendingUp, ChevronDown, ChevronUp, ClipboardList, Settings2, Box, Wallet, Building2, BadgeCheck, AlertCircle, Banknote, Sparkles, Search } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { printElement, saveElementAsPdf } from '../../../utils/printUtils';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';
import { numberToWords } from '../../../utils/numberToWords';
import { useCalendarMode } from '../../../utils/calendarMode';

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import SalesListTable from '../components/SalesListTable';
import OrdersListTable from '../components/OrdersListTable';
import ProformasListTable from '../components/ProformasListTable';
import NewSaleModal from '../components/NewSaleModal';
import NewOrderModal from '../components/NewOrderModal';
import NewProformaModal from '../components/NewProformaModal';
import SaleDetailsModal from '../components/SaleDetailsModal';
import OrderDetailsModal from '../components/OrderDetailsModal';
import ProformaDetailsModal from '../components/ProformaDetailsModal';
import CreditBalancesSection from '../components/CreditBalancesSection';
import CustomerRequestsTab from '../components/requests/CustomerRequestsTab';

const API_DELIVERIES = `${API_URL}/deliveries`;
const API_SALES = `${API_URL}/sales`;
const API_ORDERS = `${API_URL}/orders`;
const API_INVENTORY = `${API_URL}/inventory`;
const API_PARTNERS = `${API_URL}/partners`;
const API_PROFORMAS = `${API_URL}/proformas`;
const API_SETTINGS = `${API_URL}/settings`;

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

    const filteredOptions = options.filter(opt =>
        ((opt.label || '') + ' ' + (opt.searchText || '')).toLowerCase().includes(searchTerm.toLowerCase())
    );

    const selectedOption = options.find(opt => opt.value === value);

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
                animation: 'fadeIn 0.1s ease-out'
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
                    placeholder="Search by name, phone, or TIN..."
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
            <style>{`
                @keyframes fadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }
            `}</style>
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

const Sales = ({ user: propUser }) => {
    const user = propUser || JSON.parse(localStorage.getItem('user') || '{}');
    const canAdd = hasPermission(user, 'sales', 'add');
    const canEdit = hasPermission(user, 'sales', 'edit');
    const canDelete = hasPermission(user, 'sales', 'delete');
    const location = useLocation();


    const handleScan = (decodedText) => {
        console.log('Scanned Document:', decodedText);
        setShowScanner(false);

        if (decodedText.startsWith('SALE_')) {
            const id = decodedText.replace('SALE_', '');
            viewSaleDetails(id);
        } else if (decodedText.startsWith('ORDER_')) {
            const id = decodedText.replace('ORDER_', '');
            viewOrderDetails(id);
        } else if (decodedText.startsWith('PROFORMA_')) {
            const id = decodedText.replace('PROFORMA_', '');
            viewProformaDetails(id);
        } else {
            notify('Invalid Transaction QR Code', 'error');
        }
    };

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
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
    };
    const { t } = useLanguage();
    const canViewSalesTab = useCallback((tab) => {
        if (tab === 'Credit & Balances') {
            return (
                hasTabPermission(user, 'sales', 'Credit & Balances') ||
                hasTabPermission(user, 'sales', 'Credit Sales') ||
                hasTabPermission(user, 'sales', 'Customer Balances')
            );
        }
        return hasTabPermission(user, 'sales', tab);
    }, [user]);
    const ALL_SALES_TABS = ['Sales', 'Sales Orders', 'Proformas', 'Credit & Balances', 'Customer Requests'];
    const allowedSalesTabs = ALL_SALES_TABS.filter(canViewSalesTab);
    const [activeTab, setActiveTab] = useState(() => allowedSalesTabs[0] || 'Sales');

    useEffect(() => {
        if (allowedSalesTabs.length > 0 && !canViewSalesTab(activeTab)) {
            setActiveTab(allowedSalesTabs[0]);
        }
    }, [user, activeTab, allowedSalesTabs, canViewSalesTab]);

    const [sales, setSales] = useState(null);
    const [orders, setOrders] = useState(null);
    const [proformas, setProformas] = useState(null);
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [items, setItems] = useState([]);
    const [taxes, setTaxes] = useState([]);
    const [onHandQuantities, setOnHandQuantities] = useState({});

    const formatCustomerOption = useCallback((c) => {
        const pType = c.partnerType || (c.tin && c.tin !== '0000000000' ? 'Company' : 'Personal');
        const phones = [c.phone1, c.phone2].filter(Boolean).join(' / ');
        const contactInfo = pType === 'Company' && c.contactName
            ? ` (${c.contactName}${c.contactPosition ? ` - ${c.contactPosition}` : ''})`
            : '';
        const parts = [`[${pType}] ${c.name}${contactInfo}`];
        if (pType === 'Company' && c.tin && c.tin !== '0000000000') parts.push(`TIN: ${c.tin}`);
        if (phones) parts.push(`📞 ${phones}`);
        return {
            value: c.id,
            label: parts.join(' - '),
            searchText: `${pType} ${c.name || ''} ${c.contactName || ''} ${c.contactPosition || ''} ${c.phone1 || ''} ${c.phone2 || ''} ${c.tin || ''} ${c.id || ''}`
        };
    }, []);

    const getRowCustomerPhones = useCallback((row) => {
        const p1 = row?.customerPhone || row?.phone1 || '';
        const p2 = row?.customerPhone2 || row?.phone2 || '';
        if (p1 || p2) return [p1, p2].filter(Boolean).join(' / ');
        const cid = row?.CustomerId || row?.customerId || row?.id;
        if (cid && customers?.length) {
            const found = customers.find(c => String(c.id) === String(cid));
            if (found) return [found.phone1, found.phone2].filter(Boolean).join(' / ');
        }
        if (row?.customerName && customers?.length) {
            const foundByName = customers.find(c => c.name === row.customerName);
            if (foundByName) return [foundByName.phone1, foundByName.phone2].filter(Boolean).join(' / ');
        }
        return '';
    }, [customers]);

    const renderCustomerCell = useCallback((d, t, row, fallback = 'Walk-in') => {
        const name = d || fallback;
        const phones = getRowCustomerPhones(row);
        if (t === 'filter' || t === 'type') return `${name} ${phones}`;
        if (t === 'sort') return name;
        return phones
            ? `<div>${name}<span style="display:none"> ${phones}</span></div>`
            : name;
    }, [getRowCustomerPhones]);

    // UI state
    const [showSaleModal, setShowSaleModal] = useState(false);
    const [showOrderModal, setShowOrderModal] = useState(false);
    const [showProformaModal, setShowProformaModal] = useState(false);
    const [showPMModal, setShowPMModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editId, setEditId] = useState(null);
    const [originalEditQtys, setOriginalEditQtys] = useState({});

    const buildQtyMap = (lineItems = []) => {
        const map = {};
        for (const li of lineItems) {
            if (!li?.ItemId || li.isService) continue;
            const key = String(li.ItemId);
            map[key] = (map[key] || 0) + (parseFloat(li.Quantity) || 0);
        }
        return map;
    };

    const getEffectiveAvailable = (itemId) => {
        const currentAvail = parseFloat(onHandQuantities[itemId] || 0);
        if (!isEditing) return currentAvail;
        const alreadyHeld = parseFloat(originalEditQtys[String(itemId)] || 0);
        return currentAvail + alreadyHeld;
    };
    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [settings, setSettings] = useState({});
    const [showOrderDetailsModal, setShowOrderDetailsModal] = useState(false);
    const [showProformaDetailsModal, setShowProformaDetailsModal] = useState(false);
    const [savingProformaPdf, setSavingProformaPdf] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);
    const proformaPrintRef = useRef(null);
    const [selectedSale, setSelectedSale] = useState(null);
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [selectedProforma, setSelectedProforma] = useState(null);
    const [notification, setNotification] = useState(null);
    const [showScanner, setShowScanner] = useState(false);

    const [dateRange, setDateRange] = useState({ from: '', to: '' });
    const [loading, setLoading] = useState(false);
    const [calendarMode] = useCalendarMode();
    const [pendingRequestCount, setPendingRequestCount] = useState(0);
    const [requestCreateTrigger, setRequestCreateTrigger] = useState(0);

    // ── Credit Sales State ────────────────────────────────────
    const [creditSales, setCreditSales] = useState([]);
    const [creditSummary, setCreditSummary] = useState({ unsettledCount: 0, totalOutstanding: 0, totalWalletAvailable: 0, totalSaleDeposits: 0 });
    const [allSaleDeposits, setAllSaleDeposits] = useState([]);
    const [walletDeposits, setWalletDeposits] = useState([]);
    const [creditInnerTab, setCreditInnerTab] = useState('Credits');
    const [creditSearchTerm, setCreditSearchTerm] = useState('');
    const [selectedLedgerCustomer, setSelectedLedgerCustomer] = useState('');
    const [customerLedgerData, setCustomerLedgerData] = useState({ summary: { totalPurchased: 0, totalDeposited: 0, creditBalance: 0, walletBalance: 0 }, ledger: [] });

    // Credit detail modal
    const [showCreditDetailModal, setShowCreditDetailModal] = useState(false);
    const [selectedCredit, setSelectedCredit] = useState(null);

    // Add payment modal
    const [showAddPaymentModal, setShowAddPaymentModal] = useState(false);
    const [paymentForm, setPaymentForm] = useState({ AmountPaid: '', PaymentDate: new Date().toISOString().split('T')[0], PaymentMethodId: '', Notes: '' });

    // Add sale deposit modal
    const [showAddSaleDepositModal, setShowAddSaleDepositModal] = useState(false);
    const [isEditingSaleDeposit, setIsEditingSaleDeposit] = useState(false);
    const [editingSaleDepositId, setEditingSaleDepositId] = useState(null);
    const [saleDepositForm, setSaleDepositForm] = useState({ SalesId: '', CustomerId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });

    // Add wallet deposit modal
    const [showAddWalletModal, setShowAddWalletModal] = useState(false);
    const [isEditingWalletDeposit, setIsEditingWalletDeposit] = useState(false);
    const [editingWalletDepositId, setEditingWalletDepositId] = useState(null);
    const [walletForm, setWalletForm] = useState({ CustomerId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });

    // Deposit Detail modals
    const [showSaleDepositDetailModal, setShowSaleDepositDetailModal] = useState(false);
    const [selectedSaleDeposit, setSelectedSaleDeposit] = useState(null);
    const [showWalletDepositDetailModal, setShowWalletDepositDetailModal] = useState(false);
    const [selectedWalletDeposit, setSelectedWalletDeposit] = useState(null);

    // Overview Details State
    const [showOverviewDetailModal, setShowOverviewDetailModal] = useState(false);
    const [selectedOverviewCustomer, setSelectedOverviewCustomer] = useState(null);

    // Apply wallet modal
    const [showApplyWalletModal, setShowApplyWalletModal] = useState(false);
    const [applyWalletForm, setApplyWalletForm] = useState({ WalletId: '', AmountToApply: '' });
    const [customerWalletEntries, setCustomerWalletEntries] = useState([]);

    // Customer Balances State
    const [customerBalances, setCustomerBalances] = useState([]);
    const [balanceInnerTab, setBalanceInnerTab] = useState('Overview');
    const balanceTableRef = useRef(null);
    const dtBalanceInstanceRef = useRef(null);

    // Credit toggle in new sale
    const [markAsCredit, setMarkAsCredit] = useState(false);

    // Sale deposits for details modal
    const [saleDepositsForSelected, setSaleDepositsForSelected] = useState([]);
    const [showSaleDepositInDetails, setShowSaleDepositInDetails] = useState(false);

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


    const filteredSales = useMemo(() => {
        if (!sales) return null;
        return sales.filter(s => {
            const date = new Date(s.Date);
            if (dateRange.from && date < new Date(new Date(dateRange.from).setHours(0, 0, 0, 0))) return false;
            if (dateRange.to && date > new Date(new Date(dateRange.to).setHours(23, 59, 59, 999))) return false;
            return true;
        });
    }, [sales, dateRange]);

    const filteredOrders = useMemo(() => {
        if (!orders) return null;
        return orders.filter(o => {
            const date = new Date(o.Date);
            if (dateRange.from && date < new Date(new Date(dateRange.from).setHours(0, 0, 0, 0))) return false;
            if (dateRange.to && date > new Date(new Date(dateRange.to).setHours(23, 59, 59, 999))) return false;
            return true;
        });
    }, [orders, dateRange]);

    const filteredProformas = useMemo(() => {
        if (!proformas) return null;
        return proformas.filter(p => {
            const date = new Date(p.Date);
            if (dateRange.from && date < new Date(new Date(dateRange.from).setHours(0, 0, 0, 0))) return false;
            if (dateRange.to && date > new Date(new Date(dateRange.to).setHours(23, 59, 59, 999))) return false;
            return true;
        });
    }, [proformas, dateRange]);


    const formatNumber = (num, decimals = 2) => {
        return new Intl.NumberFormat('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        }).format(num || 0);
    };

    const formatQty = (num) => {
        return new Intl.NumberFormat('en-US', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(Number(num) || 0);
    };
    const [pmFormData, setPmFormData] = useState({ id: null, name: '', AccountNo: '' });

    // Withholding Tax Selection
    // Withholding apply toggle
    const [applyWithholding, setApplyWithholding] = useState(false);

    // New Sale form state
    const [saleFormData, setSaleFormData] = useState({
        TranId: '', CustomerId: '', Date: new Date().toISOString().split('T')[0],
        SubPric: 0, VAT: 0, TotalPrice: 0, Withholding: 0,
        FsNumber: '', RefNumber: '', PaymentMethodId: '', BankReferenc: '', items: [],
        AmountPaid: 0
    });


    const processedRef = useRef(null);

    useEffect(() => {
        if (location.state && location.state.resRef) {
            const { resRef, items: resItems, customerId } = location.state;

            if (items.length > 0) {
                // Prevent re-processing the same reference on component re-renders
                if (processedRef.current === resRef) return;
                processedRef.current = resRef;
                const mappedItems = resItems.map(ri => {
                    const stockItem = items.find(i => i.id === ri.itemId);
                    if (!stockItem) {
                        return {
                            ItemId: '', // Will force user to pick one in Sales UI
                            description: ri.taskDescription || 'Service Task',
                            Quantity: parseFloat(ri.quantity) || 1,
                            Price: 0,
                            Discount: 0,
                            VAT: 0,
                            TotalPrice: 0,
                            isService: true,
                            taxPercentage: 15
                        };
                    }
                    const priceVal = parseFloat(stockItem.price) || 0;
                    const qtyVal = parseFloat(ri.quantity) || 1;
                    const taxRate = stockItem.taxRate || 15;
                    const itemVAT = priceVal * (taxRate / 100);
                    const itemTotal = (priceVal + itemVAT) * qtyVal;
                    return {
                        ItemId: stockItem.id,
                        description: stockItem.description,
                        Quantity: qtyVal,
                        Price: priceVal,
                        Discount: 0,
                        VAT: itemVAT,
                        TotalPrice: itemTotal,
                        isService: !!stockItem.isService,
                        taxPercentage: taxRate
                    };
                });

                const subtotal = mappedItems.reduce((acc, item) => acc + item.TotalPrice, 0);
                const totalVAT = mappedItems.reduce((acc, item) => acc + (item.VAT * item.Quantity), 0);

                setSaleFormData({
                    TranId: `SO-${resRef}`,
                    CustomerId: customerId || '',
                    Date: new Date().toISOString().split('T')[0],
                    SubPric: subtotal.toFixed(2),
                    VAT: totalVAT.toFixed(2),
                    TotalPrice: (subtotal + totalVAT).toFixed(2),
                    Withholding: '0.00',
                    FsNumber: '',
                    RefNumber: '', // Moved resRef to TranId
                    PaymentMethodId: '',
                    BankReferenc: '',
                    items: mappedItems
                });

                setActiveTab('Sales');
                setShowSaleModal(true);
                setFromServiceOrderId(resRef);

                // Also try to clear history to be safe
                window.history.replaceState({}, document.title);
            }
        }
    }, [location.state, items]);

    const [fromDeliveryId, setFromDeliveryId] = useState(null);
    const [isFromStandaloneDelivery, setIsFromStandaloneDelivery] = useState(false);
    const [fromServiceOrderId, setFromServiceOrderId] = useState(null);

    // Sales Order form state
    const [orderFormData, setOrderFormData] = useState({
        CustomerId: '', Date: new Date().toISOString().split('T')[0],
        SubPric: 0, VAT: 0, TotalPrice: 0, items: []
    });

    const [proformaFormData, setProformaFormData] = useState({
        CustomerId: '', Date: new Date().toISOString().split('T')[0],
        ExpirationDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        Type: 'Proforma',
        SubPric: 0, VAT: 0, TotalPrice: 0, items: []
    });

    const tableRef = useRef(null);
    const orderTableRef = useRef(null);
    const proformaTableRef = useRef(null);
    const creditTableRef = useRef(null);
    const depositTableRef = useRef(null);
    const walletTableRef = useRef(null);

    const dtInstanceRef = useRef(null);
    const dtOrderInstanceRef = useRef(null);
    const dtProformaInstanceRef = useRef(null);
    const dtCreditInstanceRef = useRef(null);
    const dtDepositInstanceRef = useRef(null);
    const dtWalletInstanceRef = useRef(null);
    const ledgerTableRef = useRef(null);
    const dtLedgerInstanceRef = useRef(null);

    const [visibleSalesCols, setVisibleSalesCols] = useState({ ID: true, TranId: true, customerName: true, orderCreator: true, userName: true, customerTin: true, FsNumber: true, RefNumber: true, SubPric: true, VAT: true, Withholding: true, TotalPrice: true, Date: true });
    const [visibleOrderCols, setVisibleOrderCols] = useState({ ID: true, QR: true, Date: true, customerName: true, userName: true, TotalPrice: true, Status: true });
    const [visibleProformaCols, setVisibleProformaCols] = useState({ ID: true, QR: true, Type: true, Date: true, customerName: true, userName: true, TotalPrice: true, ExpirationDate: true, Status: true });
    const [showColSelector, setShowColSelector] = useState(null); // 'sales', 'orders', or 'proforma'

    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

    const notify = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    const resetSaleForm = () => {
        setIsEditing(false);
        setEditId(null);
        setSaleFormData({
            TranId: '', CustomerId: '', Date: new Date().toISOString().split('T')[0],
            SubPric: 0, VAT: 0, TotalPrice: 0, Withholding: 0,
            FsNumber: '', RefNumber: '', PaymentMethodId: '', BankReferenc: '',
            items: [{ ItemId: '', Quantity: 1, Price: 0, Discount: 0, VAT: 0, TotalPrice: 0, taxPercentage: 15 }],
            AmountPaid: 0
        });
        setFromDeliveryId(null);
        setIsFromStandaloneDelivery(false);
        setFromServiceOrderId(null);
        setApplyWithholding(false);
    };

    const resetOrderForm = () => {
        setIsEditing(false);
        setEditId(null);
        setOrderFormData({
            CustomerId: '', Date: new Date().toISOString().split('T')[0],
            SubPric: 0, VAT: 0, TotalPrice: 0,
            items: [{ ItemId: '', Quantity: 1, Price: 0, Discount: 0, VAT: 0, TotalPrice: 0, taxPercentage: 15 }]
        });
    };

    const resetProformaForm = () => {
        setIsEditing(false);
        setEditId(null);
        setProformaFormData({
            CustomerId: '', Date: new Date().toISOString().split('T')[0],
            ExpirationDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            Type: 'Proforma',
            SubPric: 0, VAT: 0, TotalPrice: 0,
            items: [{ ItemId: '', Quantity: 1, Price: 0, Discount: 0, VAT: 0, TotalPrice: 0, taxPercentage: 15 }]
        });
    };

    const fetchInventory = () => fetchInitialData();

    const fetchInitialDataOnly = async () => {
        try {
            const [custRes, itemRes, taxRes, qtyRes] = await Promise.all([
                axios.get(`${API_PARTNERS}/customers`),
                axios.get(`${API_INVENTORY}/items`),
                axios.get(`${API_INVENTORY}/taxes`),
                axios.get(`${API_INVENTORY}/quantities`)
            ]);
            setCustomers(custRes.data);
            setItems(itemRes.data);
            setTaxes(taxRes.data);

            const qMap = {};
            qtyRes.data.forEach(q => { qMap[q.itemsId] = q.available; });
            setOnHandQuantities(qMap);

            fetchPaymentMethods();
        } catch (err) {
            notify('Error loading dependencies', 'error');
        }
    };

    const fetchInitialData = async () => {
        setLoading(true);
        try {
            await Promise.all([
                fetchSales(),
                fetchInitialDataOnly()
            ]);
        } catch (error) {
            notify('Error loading initial data', 'error');
        } finally {
            setLoading(false);
        }
    };

    // Lazy load data for tabs only when clicked
    useEffect(() => {
        if (activeTab === 'Sales Orders') {
            fetchOrders();
        } else if (activeTab === 'Proformas') {
            fetchProformas();
        } else if (activeTab === 'Credit & Balances') {
            fetchCreditSales();
            fetchCustomerBalances();
        }
    }, [activeTab]);

    // ── Credit Sales Fetch Functions ──────────────────────────
    const fetchCreditSales = useCallback(async () => {
        try {
            const [credRes, sumRes, depRes, walRes] = await Promise.all([
                axios.get(`${API_SALES}/credit`),
                axios.get(`${API_SALES}/credit/summary`),
                axios.get(`${API_SALES}/deposits/sale`),
                axios.get(`${API_SALES}/wallet`)
            ]);
            setCreditSales(credRes.data);
            setCreditSummary(sumRes.data);
            setAllSaleDeposits(depRes.data);
            setWalletDeposits(walRes.data);
        } catch (err) {
            notify('Error loading credit data', 'error');
        }
    }, []);

    const fetchCustomerBalances = async () => {
        try {
            const res = await axios.get(`${API_SALES}/customer-balances`);
            setCustomerBalances(res.data);
        } catch (err) {
            notify('Error loading customer balances', 'error');
        }
    };


    const fetchCustomerLedger = async (customerId) => {
        if (!customerId) return;
        try {
            const res = await axios.get(`${API_SALES}/customer-ledger/${customerId}`);
            setCustomerLedgerData(res.data);
        } catch (err) {
            notify('Error loading customer ledger statement', 'error');
        }
    };

    const openCreditDetail = async (creditId) => {
        try {
            const res = await axios.get(`${API_SALES}/credit/${creditId}`);
            setSelectedCredit(res.data);
            setShowCreditDetailModal(true);
        } catch (err) {
            notify('Error loading credit details', 'error');
        }
    };

    const handleAddPayment = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            await axios.post(`${API_SALES}/credit/${selectedCredit.id}/payment`, paymentForm);
            notify('Payment recorded successfully');
            setShowAddPaymentModal(false);
            setPaymentForm({ AmountPaid: '', PaymentDate: new Date().toISOString().split('T')[0], PaymentMethodId: '', Notes: '' });
            await openCreditDetail(selectedCredit.id);
            fetchCreditSales();
        } catch (err) {
            notify(err.response?.data?.error || 'Error adding payment', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeletePayment = async (payId) => {
        if (!window.confirm('Delete this payment? This will reverse the balance.')) return;
        try {
            await axios.delete(`${API_SALES}/credit/${selectedCredit.id}/payment/${payId}`);
            notify('Payment deleted and balance reversed');
            await openCreditDetail(selectedCredit.id);
            fetchCreditSales();
        } catch (err) {
            notify(err.response?.data?.error || 'Error deleting payment', 'error');
        }
    };

    const handleAddSaleDeposit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (isEditingSaleDeposit) {
                await axios.put(`${API_SALES}/deposits/sale/${editingSaleDepositId}`, saleDepositForm);
                notify('Sale deposit updated successfully');
            } else {
                await axios.post(`${API_SALES}/deposits/sale`, saleDepositForm);
                notify('Sale deposit recorded');
            }
            setShowAddSaleDepositModal(false);
            setIsEditingSaleDeposit(false);
            setEditingSaleDepositId(null);
            setSaleDepositForm({ SalesId: '', CustomerId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });
            if (selectedCredit) await openCreditDetail(selectedCredit.id);
            fetchCreditSales();
        } catch (err) {
            notify(err.response?.data?.error || 'Error processing deposit', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeleteSaleDeposit = async (depId, creditId) => {
        if (!window.confirm('Delete this deposit? This will reverse the balance.')) return;
        try {
            await axios.delete(`${API_SALES}/deposits/sale/${depId}`);
            notify('Deposit deleted and balance reversed');
            if (creditId && selectedCredit) await openCreditDetail(selectedCredit.id);
            fetchCreditSales();
            // Also refresh sale deposits for details if open
            if (showSaleDepositInDetails && selectedSale) {
                const res = await axios.get(`${API_SALES}/deposits/sale/${selectedSale.ID}`);
                setSaleDepositsForSelected(res.data);
            }
        } catch (err) {
            notify(err.response?.data?.error || 'Error deleting deposit', 'error');
        }
    };

    const handleAddWalletDeposit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (isEditingWalletDeposit) {
                await axios.put(`${API_SALES}/wallet/${editingWalletDepositId}`, walletForm);
                notify('Wallet deposit updated successfully');
            } else {
                await axios.post(`${API_SALES}/wallet`, walletForm);
                notify('Wallet deposit recorded');
            }
            setShowAddWalletModal(false);
            setIsEditingWalletDeposit(false);
            setEditingWalletDepositId(null);
            setWalletForm({ CustomerId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });
            fetchCreditSales();
        } catch (err) {
            notify(err.response?.data?.error || 'Error processing wallet deposit', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeleteWalletDeposit = async (walId) => {
        if (!window.confirm('Delete this wallet deposit?')) return;
        try {
            await axios.delete(`${API_SALES}/wallet/${walId}`);
            notify('Wallet deposit deleted');
            fetchCreditSales();
        } catch (err) {
            notify(err.response?.data?.error || 'Error deleting wallet deposit', 'error');
        }
    };

    const openApplyWalletModal = async () => {
        try {
            const res = await axios.get(`${API_SALES}/customer-balances`);
            setCustomerBalances(res.data);
            setApplyWalletForm({ CustomerId: selectedCredit.CustomerId, CreditSaleId: selectedCredit.id, AmountToApply: '' });
            setShowApplyWalletModal(true);
        } catch (err) {
            notify('Error fetching customer balances for wallet application', 'error');
        }
    };

    const handleApplyWallet = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        const amountToApply = parseFloat(applyWalletForm.AmountToApply || 0);
        const availableBalance = parseFloat(customerBalances.find(c => String(c.id) === String(applyWalletForm.CustomerId))?.walletBalance || 0);

        if (availableBalance <= 0) {
            notify('Wallet balance is 0. Please add a deposit first.', 'error');
            return;
        }
        if (amountToApply > availableBalance) {
            notify('Amount to apply exceeds available wallet balance. Please input correct amount.', 'error');
            return;
        }

        savingRef.current = true;
        setIsSaving(true);
        try {
            await axios.post(`${API_SALES}/wallet/apply-balance`, applyWalletForm);
            notify('Wallet applied to credit sale');
            setShowApplyWalletModal(false);
            fetchCustomerBalances();
            fetchCreditSales();

            if (showCreditDetailModal && selectedCredit) {
                await openCreditDetail(selectedCredit.id);
            }

            if (selectedLedgerCustomer && selectedLedgerCustomer.id === applyWalletForm.CustomerId) {
                fetchCustomerLedger(applyWalletForm.CustomerId);
            }
        } catch (err) {
            notify(err.response?.data?.error || 'Error applying wallet', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const openSaleDepositsForSale = async (saleId) => {
        try {
            const res = await axios.get(`${API_SALES}/deposits/sale/${saleId}`);
            setSaleDepositsForSelected(res.data);
            setShowSaleDepositInDetails(true);
        } catch (err) {
            notify('Error loading deposits', 'error');
        }
    };

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const delId = params.get('fromDelivery');
        if (delId && items.length > 0) {
            loadFromDelivery(delId);
        }
    }, [items]);

    const loadFromDelivery = async (delId) => {
        try {
            const res = await axios.get(`${API_DELIVERIES}/${delId}`);
            const delivery = res.data;
            if (delivery.Type !== 'Standalone') return;

            setFromDeliveryId(delId);
            setIsFromStandaloneDelivery(true);

            let subtotal = 0;
            let totalVAT = 0;

            const preppedItems = delivery.items.map(di => {
                const masterItem = items.find(mi => String(mi.id || mi.ID) === String(di.ItemId));
                const price = masterItem ? (masterItem.price || masterItem.Price || 0) : 0;

                // Logic should match handleItemChange calculations elsewhere in the component
                const itemSub = price * parseFloat(di.Quantity || 0);
                const vatAmount = itemSub * 0.15; // Assuming fixed 15% as per project's current standard
                const itemTotal = itemSub + vatAmount;

                subtotal += itemSub;
                totalVAT += vatAmount;

                return {
                    ItemId: di.ItemId,
                    Quantity: di.Quantity,
                    Price: price,
                    Discount: 0,
                    VAT: vatAmount.toFixed(2),
                    TotalPrice: itemTotal.toFixed(2),
                    isService: !!(masterItem?.isService)
                };
            });

            setSaleFormData(prev => ({
                ...prev,
                CustomerId: delivery.CustomerId,
                TranId: delId, // Link the delivery ID here
                items: preppedItems,
                SubPric: subtotal.toFixed(2),
                VAT: totalVAT.toFixed(2),
                TotalPrice: (subtotal + totalVAT).toFixed(2)
            }));

            setShowSaleModal(true);
            // Clean URL
            window.history.replaceState({}, document.title, window.location.pathname);
        } catch (err) {
            console.error('Error loading delivery:', err);
        }
    };

    useEffect(() => {
        fetchInitialData();
    }, []);

    useEffect(() => {
        if (activeTab === 'Sales') {
            fetchSales();
        } else if (activeTab === 'Sales Orders') {
            fetchOrders();
        } else if (activeTab === 'Proformas') {
            fetchProformas();
        } else if (activeTab === 'Credit & Balances') {
            fetchCustomerBalances();
            fetchCreditSales();
        }
    }, [activeTab]);

    const formatDate = (dateStr) => {
        if (!dateStr) return 'N/A';
        const d = new Date(dateStr);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
    };

    const fetchSales = async () => {
        try {
            const res = await axios.get(API_SALES);
            setSales(res.data);
        } catch (err) {
            notify('Error loading sales', 'error');
        }
    };

    const getStatusColor = (status) => {
        switch (status?.toLowerCase()) {
            case 'confirmed': return '#10b981';
            case 'pending': return '#f59e0b';
            case 'cancelled': return '#ef4444';
            case 'completed': return '#3b82f6';
            default: return '#64748b';
        }
    };

    const fetchOrders = async () => {
        try {
            const res = await axios.get(API_ORDERS);
            setOrders(res.data);
        } catch (err) {
            notify('Error loading orders', 'error');
        }
    };

    const fetchProformas = async () => {
        try {
            const res = await axios.get(API_PROFORMAS);
            setProformas(res.data);
        } catch (err) {
            notify('Error loading proformas', 'error');
        }
    };

    const fetchPaymentMethods = async () => {
        try {
            const res = await axios.get(`${API_SALES}/payment-methods`);
            setPaymentMethods(res.data);
        } catch (err) {
            notify('Error loading payment methods', 'error');
        }
    };

    // DataTable initialization
    useEffect(() => {
        if (filteredSales === null || activeTab !== 'Sales') return;
        const timer = setTimeout(() => {
            if (tableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(tableRef.current)) {
                    window.$(tableRef.current).DataTable().clear().destroy();
                }
                dtInstanceRef.current = window.$(tableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[12, 'desc']], destroy: true,
                    responsive: true,
                    autoWidth: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Sales_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Sales_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Sales_Report', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: filteredSales,
                    columns: [
                        { data: 'ID', render: (d, t) => t === 'sort' ? d : `<span style="font-weight:600">${d || 'N/A'}</span>`, visible: visibleSalesCols.ID },
                        { data: 'TranId', render: (d, t) => t === 'sort' ? d : `<span class="badge" style="background:rgba(59, 130, 246, 0.1); color:#3b82f6; font-weight:700">${d || 'N/A'}</span>`, visible: visibleSalesCols.TranId },
                        { data: 'customerName', render: (d, t, row) => renderCustomerCell(d, t, row, 'Walk-in'), visible: visibleSalesCols.customerName },
                        { data: 'orderCreatorUserName', render: (d, t, row) => (row.orderCreatorUserName || row.orderCreatorFullName) ? `<span title="${row.orderCreatorFullName || row.orderCreatorUserName}">${row.orderCreatorUserName || row.orderCreatorFullName}</span>` : '<span style="color:#94a3b8">—</span>', visible: visibleSalesCols.orderCreator },
                        { data: 'userName', render: (d, t, row) => row.userName || row.userFullName || '<span style="color:#94a3b8">—</span>', visible: visibleSalesCols.userName },
                        { data: 'customerTin', render: d => d || 'N/A', visible: visibleSalesCols.customerTin },
                        { data: 'FsNumber', render: d => d || 'N/A', visible: visibleSalesCols.FsNumber },
                        { data: 'RefNumber', render: d => d || 'N/A', visible: visibleSalesCols.RefNumber },
                        { data: 'SubPric', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}`, visible: visibleSalesCols.SubPric },
                        { data: 'VAT', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}`, visible: visibleSalesCols.VAT },
                        { data: 'Withholding', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}`, visible: visibleSalesCols.Withholding },
                        { data: 'TotalPrice', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="font-weight:700;color:var(--accent-color)">${formatNumber(d)} ETB</span>`, visible: visibleSalesCols.TotalPrice },
                        { data: 'Date', render: (d, t) => t === 'sort' ? d : formatDate(d), visible: visibleSalesCols.Date }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            viewSaleDetails(data.ID);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No sales found.' },
                    createdRow: (row, data) => {
                        const labels = ['ID', 'Tran ID', 'Customer', 'Order Creator', 'Invoiced By', 'TIN', 'FS #', 'Ref #', 'Subtotal', 'VAT', 'WHT', 'Total', 'Date'];
                        window.$(row).find('td').each((i, td) => {
                            window.$(td).attr('data-label', labels[i] || '');
                        });
                    }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [filteredSales, visibleSalesCols, activeTab]);

    // DataTable initialization for Orders
    useEffect(() => {
        if (filteredOrders === null || activeTab !== 'Sales Orders') return;
        const timer = setTimeout(() => {
            if (orderTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(orderTableRef.current)) {
                    window.$(orderTableRef.current).DataTable().clear().destroy();
                }
                dtOrderInstanceRef.current = window.$(orderTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[1, 'desc']], destroy: true,
                    responsive: true,
                    autoWidth: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Orders_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Orders_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Orders_Report', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: filteredOrders,
                    columns: [
                        { data: 'ID', render: (d, t) => t === 'sort' ? d : `<span style="font-weight:600">${d}</span>`, visible: visibleOrderCols.ID },
                        { data: 'Date', render: (d, t) => t === 'sort' ? d : formatDate(d), visible: visibleOrderCols.Date },
                        { data: 'customerName', render: (d, t, row) => renderCustomerCell(d, t, row, 'Walk-in'), visible: visibleOrderCols.customerName },
                        { data: 'userName', render: (d, t, row) => row.userName || row.userFullName || '<span style="color:#94a3b8">—</span>', visible: visibleOrderCols.userName },
                        { data: 'TotalPrice', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="font-weight:700;color:var(--accent-color)">${formatNumber(d)} ETB</span>`, visible: visibleOrderCols.TotalPrice },
                        { data: 'Status', render: d => `<span class="badge" style="background:${getStatusColor(d)};padding:6px 12px;border-radius:20px">${d}</span>`, visible: visibleOrderCols.Status }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            viewOrderDetails(data.ID);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No orders found.' },
                    createdRow: (row, data) => {
                        const labels = ['Order ID', 'Date', 'Customer', 'User', 'Total Amount', 'Status'];
                        window.$(row).find('td').each((i, td) => {
                            window.$(td).attr('data-label', labels[i] || '');
                        });
                    }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [filteredOrders, visibleOrderCols, activeTab]);

    // DataTable initialization for Proformas
    useEffect(() => {
        if (filteredProformas === null || activeTab !== 'Proformas') return;
        const timer = setTimeout(() => {
            if (proformaTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(proformaTableRef.current)) {
                    window.$(proformaTableRef.current).DataTable().clear().destroy();
                }
                dtProformaInstanceRef.current = window.$(proformaTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[2, 'desc']], destroy: true,
                    responsive: true,
                    autoWidth: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Proforma_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Proforma_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Proforma_Report', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: filteredProformas,
                    columns: [
                        { data: 'ID', render: (d, t) => t === 'sort' ? d : `<span style="font-weight:600">${d}</span>`, visible: visibleProformaCols.ID },
                        { data: 'Type', visible: visibleProformaCols.Type },
                        { data: 'Date', render: (d, t) => t === 'sort' ? d : formatDate(d), visible: visibleProformaCols.Date },
                        { data: 'customerName', render: (d, t, row) => renderCustomerCell(d, t, row, 'Walk-in'), visible: visibleProformaCols.customerName },
                        { data: 'userName', render: (d, t, row) => row.userName || row.userFullName || '<span style="color:#94a3b8">—</span>', visible: visibleProformaCols.userName },
                        { data: 'TotalPrice', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="font-weight:700;color:var(--accent-color)">${formatNumber(d)} ETB</span>`, visible: visibleProformaCols.TotalPrice },
                        { data: 'ExpirationDate', render: (d, t) => t === 'sort' ? d : (d ? formatDate(d) : 'N/A'), visible: visibleProformaCols.ExpirationDate },
                        { data: 'Status', render: d => `<span class="badge" style="background:${getStatusColor(d)};padding:6px 12px;border-radius:20px">${d}</span>`, visible: visibleProformaCols.Status }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            viewProformaDetails(data.ID);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No proformas / reservations found.' },
                    createdRow: (row, data) => {
                        const labels = ['ID', 'Type', 'Date', 'Customer', 'User', 'Total Price', 'Expires', 'Status'];
                        window.$(row).find('td').each((i, td) => {
                            window.$(td).attr('data-label', labels[i] || '');
                        });
                    }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [filteredProformas, visibleProformaCols, activeTab]);

    // Sale Form Logic
    const addItemToSale = () => {
        const newItems = [...saleFormData.items, { ItemId: '', Quantity: 1, Price: 0, Discount: 0, VAT: 0, TotalPrice: 0 }];
        setSaleFormData({ ...saleFormData, items: newItems });
    };

    const removeItemFromSale = (index) => {
        const newItems = saleFormData.items.filter((_, i) => i !== index);
        updateTotals(newItems);
    };

    const handleItemChange = (index, field, value) => {
        const newItems = [...saleFormData.items];
        newItems[index][field] = value;

        if (field === 'ItemId') {
            const selectedItem = items.find(i => String(i.id) === String(value));
            if (selectedItem) {
                newItems[index].Price = selectedItem.price;
                newItems[index].availableQty = onHandQuantities[value] || 0;
                newItems[index].isService = !!selectedItem.isService;
                newItems[index].taxPercentage = selectedItem.taxAmount || 0;
            }
        }

        // Calculations per item
        const qty = parseFloat(newItems[index].Quantity) || 0;
        const priceInput = parseFloat(newItems[index].Price) || 0;
        const discountPercent = parseFloat(newItems[index].Discount) || 0;

        // "discount its a number it holde discount persentag... subtruct from price"
        const discountedPrice = priceInput - (priceInput * (discountPercent / 100));

        // "VAT its price multiplied with items tax amount"
        const itemVAT = discountedPrice * ((newItems[index].taxPercentage || 0) / 100);

        // "Total price is price * Quantity" - interpreting as discounted price * qty
        const itemTotal = discountedPrice * qty;

        newItems[index].VAT = itemVAT;
        newItems[index].TotalPrice = itemTotal;

        updateTotals(newItems);
    };

    const updateTotals = (newItems, forceWH = null) => {
        const subtotal = newItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        let totalVAT = newItems.reduce((acc, item) => {
            let itemVat = parseFloat(item.VAT);
            if (isNaN(itemVat) || itemVat === 0) {
                const masterItem = items.find(it => String(it.id) === String(item.ItemId));
                const taxPct = parseFloat(item.taxPercentage ?? masterItem?.taxAmount) || 0;
                if (taxPct > 0) {
                    const priceInput = parseFloat(item.Price) || 0;
                    const discountPercent = parseFloat(item.Discount) || 0;
                    const discountedPrice = priceInput - (priceInput * (discountPercent / 100));
                    itemVat = discountedPrice * (taxPct / 100);
                } else {
                    itemVat = 0;
                }
            }
            return acc + (itemVat * (parseFloat(item.Quantity) || 0));
        }, 0);

        // Fallback: If totalVAT is 0, but saleFormData already has a valid VAT (e.g. from converted source document)
        if (totalVAT === 0 && parseFloat(saleFormData.VAT) > 0) {
            totalVAT = parseFloat(saleFormData.VAT);
        }

        const shouldApplyWH = forceWH !== null ? forceWH : applyWithholding;

        // Withholding calculation:
        // "calculated if the subpric is greater than 20,000 multiply with selected tax ID"
        // "if there is service items and the sum of this item is greater than 10,000 multiply with selected tax ID"
        // "when selected it will calculet the amount form tax table that name only is witholding"
        let withholding = 0;
        const serviceItemsSum = newItems.filter(i => {
            if (i.isService !== undefined) return !!i.isService;
            const masterItem = items.find(it => String(it.id) === String(i.ItemId));
            return !!masterItem?.isService;
        }).reduce((acc, i) => acc + (parseFloat(i.TotalPrice) || 0), 0);

        if (shouldApplyWH) {
            const whTax = taxes.find(t => {
                const name = (t.name || '').toLowerCase();
                return name.includes('withholding') || name.includes('witholding');
            });
            const whRate = whTax ? (parseFloat(whTax.amount) / 100) : 0;

            console.log(`DEBUG: WH Applied. Tax Found: ${whTax?.name}, Rate: ${whRate}, Subtotal: ${subtotal}, ServiceSum: ${serviceItemsSum}`);

            if (subtotal >= 20000 || serviceItemsSum >= 10000) {
                withholding = subtotal * whRate;
            }
        }

        const totalPrice = subtotal + totalVAT - withholding;

        setSaleFormData(prev => ({
            ...prev,
            items: newItems,
            SubPric: subtotal.toFixed(2),
            VAT: totalVAT.toFixed(2),
            Withholding: withholding.toFixed(2),
            TotalPrice: totalPrice.toFixed(2)
        }));
    };


    const handleSaveSale = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (saleFormData.items.length === 0) {
                return notify('Please add at least one item', 'error');
            }
            if (saleFormData.items.some(i => !i.ItemId)) return notify('Please select an item for all lines', 'error');
            const amtPaid = parseFloat(saleFormData.AmountPaid) || 0;
            if (amtPaid > 0 && !saleFormData.PaymentMethodId) {
                return notify('Please select a payment mode for the amount paid', 'error');
            }

            // Validation: Quantity must not be greater than item quantity (SKIP for services, standalone conversion, and orders/proformas/reservations)
            const isFromOrderOrProformaOrReservation = isFromStandaloneDelivery ||
                Boolean(fromServiceOrderId) ||
                Boolean(saleFormData.TranId && (
                    saleFormData.TranId.startsWith('ORD-') ||
                    saleFormData.TranId.startsWith('PRF-') ||
                    saleFormData.TranId.startsWith('RSV-') ||
                    saleFormData.TranId.startsWith('SO-') ||
                    saleFormData.TranId.startsWith('DEL-')
                ));

            if (!isFromOrderOrProformaOrReservation) {
                const requestedByItem = buildQtyMap(saleFormData.items);
                for (const [itemId, totalReq] of Object.entries(requestedByItem)) {
                    const effAvail = getEffectiveAvailable(itemId);
                    if (totalReq > effAvail + 1e-6) {
                        return notify(`Quantity for item ${itemId} (${formatQty(totalReq)}) exceeds available stock (${formatQty(effAvail)})`, 'error');
                    }
                }
            }

            if (isEditing) {
                await axios.put(`${API_SALES}/${editId}`, { ...saleFormData, userId: currentUser.id });
                notify('Sale updated successfully');
            } else {
                const res = await axios.post(API_SALES, {
                    ...saleFormData,
                    AmountPaid: parseFloat(saleFormData.AmountPaid) || 0,
                    userId: currentUser.id,
                    isFromStandaloneDelivery
                });
                const saleId = res.data.saleId;

                if (isFromStandaloneDelivery && fromDeliveryId) {
                    await axios.put(`${API_SALES.replace('/sales', '/deliveries')}/${fromDeliveryId}/sold`, { SalesId: saleId });
                }

                if (fromServiceOrderId) {
                    await axios.put(`${API_SALES.replace('/sales', '/tickets/resolutions')}/${fromServiceOrderId}/sold`, { SalesId: saleId });
                }

                notify('Sale recorded successfully');
            }
            setShowSaleModal(false);
            setIsEditing(false);
            setMarkAsCredit(false);
            fetchSales();
            fetchInventory();
            fetchCreditSales();
            fetchCustomerBalances();
            resetSaleForm();
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving sale', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleEditSale = async (id) => {
        try {
            const res = await axios.get(`${API_SALES}/${id}`);
            const sale = res.data;
            const mappedSaleItems = sale.items.map(i => {
                const masterItem = items.find(it => String(it.id) === String(i.ItemId));
                return {
                    ItemId: i.ItemId,
                    Quantity: i.Quantity,
                    Price: i.Price,
                    Discount: i.Discount,
                    VAT: parseFloat(i.VAT) || 0,
                    TotalPrice: i.TotalPrice,
                    isService: i.isService !== undefined ? !!i.isService : !!masterItem?.isService,
                    taxPercentage: parseFloat(masterItem?.taxAmount) || 0
                };
            });
            setSaleFormData({
                TranId: sale.TranId,
                CustomerId: sale.CustomerId,
                Date: new Date(sale.Date).toISOString().split('T')[0],
                SubPric: sale.SubPric,
                VAT: sale.VAT,
                TotalPrice: sale.TotalPrice,
                Withholding: sale.Withholding,
                FsNumber: sale.FsNumber,
                RefNumber: sale.RefNumber,
                PaymentMethodId: sale.PaymentMethodId,
                BankReferenc: sale.BankReferenc,
                items: mappedSaleItems
            });
            const wasFromCommit = Boolean(sale.TranId && (sale.TranId.startsWith('ORD-') || sale.TranId.startsWith('PRF-')));
            setOriginalEditQtys(wasFromCommit ? {} : buildQtyMap(mappedSaleItems));
            setApplyWithholding(parseFloat(sale.Withholding) > 0);
            setEditId(id);
            setIsEditing(true);
            setShowDetailsModal(false);
            setShowSaleModal(true);
        } catch (err) {
            notify('Error loading sale data', 'error');
        }
    };

    const handleDeleteSale = async (id) => {
        if (!window.confirm('Are you sure you want to delete this sale? This will restore item quantities.')) return;
        try {
            await axios.delete(`${API_SALES}/${id}`);
            notify('Sale deleted and quantities restored');
            fetchSales();
            fetchInitialData();
        } catch (err) {
            notify('Error deleting sale', 'error');
        }
    };

    const viewSaleDetails = async (id) => {
        try {
            const res = await axios.get(`${API_SALES}/${id}`);
            setSelectedSale(res.data);
            setShowDetailsModal(true);
        } catch (err) {
            notify('Error loading details', 'error');
        }
    };

    // Payment Method Logic
    const handleSavePM = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (pmFormData.id) {
                await axios.put(`${API_SALES}/payment-methods/${pmFormData.id}`, pmFormData);
                notify('Payment method updated');
            } else {
                await axios.post(`${API_SALES}/payment-methods`, pmFormData);
                notify('Payment method created');
            }
            setPmFormData({ id: null, name: '', AccountNo: '' });
            fetchPaymentMethods();
        } catch (err) {
            notify('Error saving payment method', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeletePM = async (id) => {
        if (!window.confirm('Delete payment method?')) return;
        try {
            await axios.delete(`${API_SALES}/payment-methods/${id}`);
            notify('Payment method deleted');
            if (pmFormData.id === id) setPmFormData({ id: null, name: '', AccountNo: '' });
            fetchPaymentMethods();
        } catch (err) {
            notify('Error deleting payment method', 'error');
        }
    };
    // --- Sales Order Form Logic ---
    const addItemToOrder = () => {
        setOrderFormData({
            ...orderFormData,
            items: [...orderFormData.items, { ItemId: '', Quantity: 1, Price: 0, Discount: 0, VAT: 0, TotalPrice: 0, taxPercentage: 15 }]
        });
    };

    const removeItemFromOrder = (index) => {
        const newItems = orderFormData.items.filter((_, i) => i !== index);
        updateOrderTotals(newItems);
    };

    const handleOrderItemChange = (index, field, value) => {
        const newItems = [...orderFormData.items];
        newItems[index][field] = value;

        if (field === 'ItemId') {
            const selectedItem = items.find(i => String(i.id) === String(value));
            if (selectedItem) {
                newItems[index].Price = selectedItem.price;
                newItems[index].availableQty = onHandQuantities[value] || 0;
                newItems[index].isService = !!selectedItem.isService;
                newItems[index].taxPercentage = parseFloat(selectedItem.taxAmount) || 15;
            }
        }

        const qty = parseFloat(newItems[index].Quantity) || 0;
        const price = parseFloat(newItems[index].Price) || 0;
        const disc = parseFloat(newItems[index].Discount) || 0;
        const taxRate = (parseFloat(newItems[index].taxPercentage) || 0) / 100;

        const discountedPrice = price - (price * (disc / 100));
        const itemVAT = discountedPrice * taxRate;

        newItems[index].VAT = itemVAT.toFixed(2);
        newItems[index].TotalPrice = (discountedPrice * qty).toFixed(2);

        updateOrderTotals(newItems);
    };

    const updateOrderTotals = (newItems) => {
        const subtotal = newItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        const totalVAT = newItems.reduce((acc, item) => acc + ((parseFloat(item.VAT) || 0) * (parseFloat(item.Quantity) || 0)), 0);
        setOrderFormData({
            ...orderFormData,
            items: newItems,
            SubPric: subtotal.toFixed(2),
            VAT: totalVAT.toFixed(2),
            TotalPrice: (subtotal + totalVAT).toFixed(2)
        });
    };

    const handleSaveOrder = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (orderFormData.items.length === 0) return notify('Please add at least one item', 'error');
            if (orderFormData.items.some(i => !i.ItemId)) return notify('Please select an item for all lines', 'error');

            // Stock validation (accounts for qty already committed by this order when editing)
            const requestedByItem = buildQtyMap(orderFormData.items);
            for (const [itemId, totalReq] of Object.entries(requestedByItem)) {
                const effAvail = getEffectiveAvailable(itemId);
                if (totalReq > effAvail + 1e-6) {
                    return notify(`Quantity for item ${itemId} (${formatQty(totalReq)}) exceeds available stock (${formatQty(effAvail)})`, 'error');
                }
            }

            let createdOrderId = null;
            if (isEditing) {
                await axios.put(`${API_ORDERS}/${editId}`, { ...orderFormData, userId: currentUser.id });
                notify('Order updated successfully');
            } else {
                const orderRes = await axios.post(API_ORDERS, { ...orderFormData, userId: currentUser.id });
                createdOrderId = orderRes.data?.id;
                notify('Sales Order created successfully');
            }

            setShowOrderModal(false);
            setIsEditing(false);
            fetchOrders();
            fetchInventory();
            resetOrderForm();
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving order', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleEditOrder = async (id) => {
        try {
            const res = await axios.get(`${API_ORDERS}/${id}`);
            const order = res.data;
            const mappedOrderItems = order.items.map(i => ({
                ItemId: i.ItemId,
                Quantity: i.Quantity,
                Price: i.Price,
                Discount: i.Discount,
                VAT: i.VAT,
                TotalPrice: i.TotalPrice,
                isService: !!i.isService,
                taxPercentage: i.taxAmount || 15
            }));
            setOrderFormData({
                CustomerId: order.CustomerId,
                Date: new Date(order.Date).toISOString().split('T')[0],
                SubPric: order.SubPric,
                VAT: order.VAT,
                TotalPrice: order.TotalPrice,
                items: mappedOrderItems
            });
            setOriginalEditQtys(order.Status !== 'Cancelled' ? buildQtyMap(mappedOrderItems) : {});
            setEditId(id);
            setIsEditing(true);
            setShowOrderDetailsModal(false);
            setShowOrderModal(true);
        } catch (err) {
            notify('Error loading order data', 'error');
        }
    };

    // --- Proforma / Reservation Form Logic ---
    const addItemToProforma = () => {
        setProformaFormData({
            ...proformaFormData,
            items: [...proformaFormData.items, { ItemId: '', Quantity: 1, Price: 0, Discount: 0, VAT: 0, TotalPrice: 0, taxPercentage: 15 }]
        });
    };

    const removeItemFromProforma = (index) => {
        const newItems = proformaFormData.items.filter((_, i) => i !== index);
        updateProformaTotals(newItems);
    };

    const handleProformaItemChange = (index, field, value) => {
        const newItems = [...proformaFormData.items];
        newItems[index][field] = value;

        if (field === 'ItemId') {
            const selectedItem = items.find(i => String(i.id) === String(value));
            if (selectedItem) {
                newItems[index].Price = selectedItem.price;
                newItems[index].availableQty = onHandQuantities[value] || 0;
                newItems[index].isService = !!selectedItem.isService;
                newItems[index].taxPercentage = parseFloat(selectedItem.taxAmount) || 15;
            }
        }

        const qty = parseFloat(newItems[index].Quantity) || 0;
        const price = parseFloat(newItems[index].Price) || 0;
        const disc = parseFloat(newItems[index].Discount) || 0;
        const taxRate = (parseFloat(newItems[index].taxPercentage) || 0) / 100;

        const discountedPrice = price - (price * (disc / 100));
        const itemVAT = discountedPrice * taxRate;

        newItems[index].VAT = itemVAT.toFixed(2);
        newItems[index].TotalPrice = (discountedPrice * qty).toFixed(2);

        updateProformaTotals(newItems);
    };

    const updateProformaTotals = (newItems) => {
        const subtotal = newItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        const totalVAT = newItems.reduce((acc, item) => acc + ((parseFloat(item.VAT) || 0) * (parseFloat(item.Quantity) || 0)), 0);
        setProformaFormData({
            ...proformaFormData,
            items: newItems,
            SubPric: subtotal.toFixed(2),
            VAT: totalVAT.toFixed(2),
            TotalPrice: (subtotal + totalVAT).toFixed(2)
        });
    };

    const handleSaveProforma = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (proformaFormData.items.length === 0) return notify('Please add at least one item', 'error');
            if (proformaFormData.items.some(i => !i.ItemId)) return notify('Please select an item for all lines', 'error');

            // Stock validation (Reservations reserve stock; plain Proforma quotes do not)
            if (proformaFormData.Type === 'Reservation') {
                const requestedByItem = buildQtyMap(proformaFormData.items);
                for (const [itemId, totalReq] of Object.entries(requestedByItem)) {
                    const effAvail = getEffectiveAvailable(itemId);
                    if (totalReq > effAvail + 1e-6) {
                        return notify(`Quantity for item ${itemId} (${formatQty(totalReq)}) exceeds available stock (${formatQty(effAvail)})`, 'error');
                    }
                }
            }

            if (isEditing) {
                await axios.put(`${API_PROFORMAS}/${editId}`, { ...proformaFormData, userId: currentUser.id });
                notify('Proforma updated successfully');
            } else {
                await axios.post(API_PROFORMAS, { ...proformaFormData, userId: currentUser.id });
                notify('Proforma created successfully');
            }
            setShowProformaModal(false);
            setIsEditing(false);
            fetchProformas();
            fetchInventory();
            resetProformaForm();
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving proforma', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleEditProforma = async (id) => {
        try {
            const res = await axios.get(`${API_PROFORMAS}/${id}`);
            const p = res.data;
            const mappedProfItems = p.items.map(i => ({
                ItemId: i.ItemId,
                Quantity: i.Quantity,
                Price: i.Price,
                Discount: i.Discount,
                VAT: i.VAT,
                TotalPrice: i.TotalPrice,
                isService: !!i.isService,
                taxPercentage: i.taxAmount || 15
            }));
            setProformaFormData({
                CustomerId: p.CustomerId,
                Date: new Date(p.Date).toISOString().split('T')[0],
                ExpirationDate: p.ExpirationDate ? new Date(p.ExpirationDate).toISOString().split('T')[0] : '',
                Type: p.Type || 'Proforma',
                SubPric: p.SubPric,
                VAT: p.VAT,
                TotalPrice: p.TotalPrice,
                items: mappedProfItems
            });
            setOriginalEditQtys(p.Type === 'Reservation' && p.Status !== 'Cancelled' ? buildQtyMap(mappedProfItems) : {});
            setEditId(id);
            setIsEditing(true);
            setShowProformaDetailsModal(false);
            setShowProformaModal(true);
        } catch (err) {
            notify('Error loading proforma data', 'error');
        }
    };

    const handleDeleteOrder = async (id) => {
        if (!window.confirm('Are you sure?')) return;
        try {
            await axios.delete(`${API_ORDERS}/${id}`);
            notify('Order deleted');
            fetchOrders();
        } catch (err) {
            notify('Error deleting order', 'error');
        }
    };

    const viewOrderDetails = async (id) => {
        try {
            const res = await axios.get(`${API_ORDERS}/${id}`);
            setSelectedOrder(res.data);
            setShowOrderDetailsModal(true);
        } catch (err) {
            notify('Error loading details', 'error');
        }
    };

    const handleStatusUpdate = async (id, newStatus) => {
        try {
            await axios.put(`${API_ORDERS}/${id}/status`, { Status: newStatus });
            notify(`Order status updated to ${newStatus}`);
            fetchOrders();
            // Refresh detail modal if open
            const res = await axios.get(`${API_ORDERS}/${id}`);
            setSelectedOrder(res.data);
        } catch (err) {
            notify('Error updating status', 'error');
        }
    };

    const handleDeleteProforma = async (id) => {
        if (!window.confirm('Are you sure?')) return;
        try {
            await axios.delete(`${API_PROFORMAS}/${id}`);
            notify('Proforma deleted');
            fetchProformas();
        } catch (err) {
            notify('Error deleting proforma', 'error');
        }
    };

    const viewProformaDetails = async (id) => {
        try {
            const res = await axios.get(`${API_PROFORMAS}/${id}`);
            setSelectedProforma(res.data);
            setShowProformaDetailsModal(true);
        } catch (err) {
            notify('Error loading details', 'error');
        }
    };

    const handleSaveProformaPdf = async () => {
        const el = proformaPrintRef.current;
        if (!el || !selectedProforma) return;
        setSavingProformaPdf(true);
        const hiddenNodes = Array.from(el.querySelectorAll('.no-print'));
        const prevDisplays = hiddenNodes.map(n => n.style.display);
        const prevOverflow = el.style.overflowY;
        const prevMaxHeight = el.style.maxHeight;
        try {
            hiddenNodes.forEach(n => { n.style.display = 'none'; });
            el.style.overflowY = 'visible';
            el.style.maxHeight = 'none';

            const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
                import('html2canvas'),
                import('jspdf')
            ]);
            const canvas = await html2canvas(el, {
                scale: 2,
                useCORS: true,
                allowTaint: true,
                backgroundColor: '#ffffff',
                windowWidth: el.scrollWidth
            });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 8;
            const usableWidth = pageWidth - margin * 2;
            const imgHeight = (canvas.height * usableWidth) / canvas.width;

            let heightLeft = imgHeight;
            let position = margin;
            pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
            heightLeft -= (pageHeight - margin * 2);

            while (heightLeft > 0) {
                pdf.addPage();
                position = margin - (imgHeight - heightLeft);
                pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
                heightLeft -= (pageHeight - margin * 2);
            }

            const docPrefix = (selectedProforma.Type || 'Proforma').replace(/\s+/g, '_');
            pdf.save(`${docPrefix}_${selectedProforma.ID}.pdf`);
        } catch (err) {
            console.error('Save Proforma PDF failed:', err);
            notify('Failed to generate PDF', 'error');
        } finally {
            hiddenNodes.forEach((n, idx) => { n.style.display = prevDisplays[idx]; });
            el.style.overflowY = prevOverflow;
            el.style.maxHeight = prevMaxHeight;
            setSavingProformaPdf(false);
        }
    };

    const handleProformaStatusUpdate = async (id, newStatus) => {
        try {
            await axios.put(`${API_PROFORMAS}/${id}/status`, { Status: newStatus });
            notify(`Status updated to ${newStatus}`);
            fetchProformas();
            const res = await axios.get(`${API_PROFORMAS}/${id}`);
            setSelectedProforma(res.data);
        } catch (err) {
            notify('Error updating status', 'error');
        }
    };

    const convertOrderToSale = (order) => {
        const mappedItems = (order.items || []).map(i => {
            const masterItem = items.find(it => String(it.id) === String(i.ItemId));
            const price = parseFloat(i.Price) || 0;
            const disc = parseFloat(i.Discount) || 0;
            const discountedPrice = price - (price * (disc / 100));
            const taxPct = parseFloat(i.taxAmount ?? i.taxPercentage ?? masterItem?.taxAmount) || 0;
            const taxRate = taxPct / 100;

            let unitVAT = parseFloat(i.VAT);
            if (isNaN(unitVAT) || (unitVAT === 0 && taxRate > 0)) {
                unitVAT = discountedPrice * taxRate;
            }

            return {
                ItemId: i.ItemId,
                Quantity: i.Quantity,
                Price: i.Price,
                Discount: i.Discount || 0,
                VAT: unitVAT,
                TotalPrice: (discountedPrice * (parseFloat(i.Quantity) || 0)).toFixed(2),
                isService: i.isService !== undefined ? !!i.isService : !!masterItem?.isService,
                taxPercentage: taxPct
            };
        });

        const subtotal = mappedItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        const totalVAT = mappedItems.reduce((acc, item) => acc + ((parseFloat(item.VAT) || 0) * (parseFloat(item.Quantity) || 0)), 0);

        setSaleFormData({
            TranId: order.ID,
            CustomerId: order.CustomerId,
            Date: new Date().toISOString().split('T')[0],
            SubPric: (parseFloat(order.SubPric) || subtotal).toFixed(2),
            VAT: (parseFloat(order.VAT) || totalVAT).toFixed(2),
            TotalPrice: (parseFloat(order.TotalPrice) || (subtotal + totalVAT)).toFixed(2),
            Withholding: 0,
            FsNumber: '',
            RefNumber: '',
            PaymentMethodId: '',
            BankReferenc: '',
            items: mappedItems
        });
        setApplyWithholding(false);
        setShowOrderDetailsModal(false);
        setShowSaleModal(true);
    };

    const convertProformaToSale = (pro) => {
        const mappedItems = (pro.items || []).map(i => {
            const masterItem = items.find(it => String(it.id) === String(i.ItemId));
            const price = parseFloat(i.Price) || 0;
            const disc = parseFloat(i.Discount) || 0;
            const discountedPrice = price - (price * (disc / 100));
            const taxPct = parseFloat(i.taxAmount ?? i.taxPercentage ?? masterItem?.taxAmount) || 0;
            const taxRate = taxPct / 100;

            let unitVAT = parseFloat(i.VAT);
            if (isNaN(unitVAT) || (unitVAT === 0 && taxRate > 0)) {
                unitVAT = discountedPrice * taxRate;
            }

            return {
                ItemId: i.ItemId,
                Quantity: i.Quantity,
                Price: i.Price,
                Discount: i.Discount || 0,
                VAT: unitVAT,
                TotalPrice: (discountedPrice * (parseFloat(i.Quantity) || 0)).toFixed(2),
                isService: i.isService !== undefined ? !!i.isService : !!masterItem?.isService,
                taxPercentage: taxPct
            };
        });

        const subtotal = mappedItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        const totalVAT = mappedItems.reduce((acc, item) => acc + ((parseFloat(item.VAT) || 0) * (parseFloat(item.Quantity) || 0)), 0);

        setSaleFormData({
            TranId: pro.ID,
            CustomerId: pro.CustomerId,
            Date: new Date().toISOString().split('T')[0],
            SubPric: (parseFloat(pro.SubPric) || subtotal).toFixed(2),
            VAT: (parseFloat(pro.VAT) || totalVAT).toFixed(2),
            TotalPrice: (parseFloat(pro.TotalPrice) || (subtotal + totalVAT)).toFixed(2),
            Withholding: 0,
            FsNumber: '',
            RefNumber: '',
            PaymentMethodId: '',
            BankReferenc: '',
            items: mappedItems
        });
        setApplyWithholding(false);
        setShowProformaDetailsModal(false);
        setShowSaleModal(true);
    };

    const SalesMetrics = () => {
        const today = new Date().toISOString().split('T')[0];
        const todaySales = Array.isArray(sales) ? sales.filter(s => s.Date && s.Date.split('T')[0] === today) : [];
        const todayAmount = todaySales.reduce((acc, s) => acc + parseFloat(s.TotalPrice || 0), 0);
        const pendingOrders = Array.isArray(orders) ? orders.filter(o => o.Status?.toLowerCase().includes('pending')) : [];
        const activeProformas = Array.isArray(proformas) ? proformas.filter(p => !p.IsExpired) : [];

        return (
            null /* Metric Cards Removed */
        );
    };

    return (
        <div className="page-relative-root">
            {notification && (
                <div style={{
                    position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
                    background: notification.type === 'success' ? '#10b981' : '#ef4444', color: 'white',
                    padding: '12px 24px', borderRadius: '30px', fontWeight: 600,
                    display: 'flex', alignItems: 'center', gap: '8px',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.2)', animation: 'slideUp 0.3s ease-out'
                }}>
                    {notification.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    {notification.message}
                </div>
            )}

            <div className="p-4">
                {/* DASHBOARD HEADER */}
                <div className="d-flex justify-content-between align-items-center mb-4 no-print">
                    <div className="d-flex align-items-center gap-3">
                        <div style={{ background: 'var(--odoo-primary)', color: 'white', width: '50px', height: '50px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 20px -5px var(--odoo-primary-shadow)' }}>
                            <ShoppingCart size={26} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>{t('sales.title', 'Sales Hub')}</h2>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>{t('sales.subtitle', 'Manage transactions, orders and proforma invoices')}</p>
                        </div>
                    </div>

                    <div className="d-flex gap-2">
                        <button className="btn-modern btn-secondary shadow-sm" onClick={() => setShowScanner(true)}>
                            <Scan size={18} /> {t('Scanner', 'Scanner')}
                        </button>
                        <button className="btn-modern btn-secondary shadow-sm" onClick={() => { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }} title="Payment Methods & Bank Accounts">
                            <CreditCard size={18} /> {t('Payment Methods', 'Payment Methods')}
                        </button>
                        {allowedSalesTabs.length > 0 && canAdd && canViewSalesTab(activeTab) && activeTab !== 'Credit & Balances' && (
                            <button className="btn-modern btn-primary px-4 py-2 shadow-sm" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} onClick={async () => {
                                await fetchInitialData();
                                if (activeTab === 'Sales') { resetSaleForm(); setShowSaleModal(true); }
                                else if (activeTab === 'Sales Orders') { resetOrderForm(); setShowOrderModal(true); }
                                else if (activeTab === 'Proformas') { resetProformaForm(); setShowProformaModal(true); }
                                else if (activeTab === 'Customer Requests') {
                                    setRequestCreateTrigger(c => c + 1);
                                }
                            }}>
                                <Plus size={18} /> {
                                    activeTab === 'Sales' ? t('New Transaction', 'New Transaction') :
                                        activeTab === 'Sales Orders' ? t('Create Order', 'Create Order') :
                                            activeTab === 'Proformas' ? t('Create Proforma', 'Create Proforma') :
                                                t('New Request', 'New Request')
                                }
                            </button>
                        )}
                    </div>
                </div>

                {/* METRICS SECTION */}
                <SalesMetrics />

                {/* MAIN CONTENT AREA */}
                <div className="premium-table-container">
                    <div className="no-print d-flex justify-content-between align-items-center mb-4 px-2">
                        <ResponsiveTabs activeLabel={activeTab}>

                            {allowedSalesTabs.map(tab => (
                                <button key={tab}
                                    className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                    onClick={() => setActiveTab(tab)}
                                    style={{ position: 'relative' }}
                                >
                                    {tab === 'Credit & Balances' && <CreditCard size={14} style={{ marginRight: '4px', verticalAlign: 'middle' }} />}
                                    {tab === 'Customer Requests' && <Sparkles size={14} style={{ marginRight: '4px', verticalAlign: 'middle', color: '#f59e0b' }} />}
                                    {t(tab, tab)}
                                    {tab === 'Credit & Balances' && creditSummary.unsettledCount > 0 && (
                                        <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: 'white', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {creditSummary.unsettledCount}
                                        </span>
                                    )}
                                    {tab === 'Customer Requests' && pendingRequestCount > 0 && (
                                        <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#f59e0b', color: 'white', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {pendingRequestCount}
                                        </span>
                                    )}
                                </button>
                            ))}
                        
</ResponsiveTabs>


                        {!['Credit & Balances', 'Sales', 'Sales Orders', 'Proformas', 'Customer Requests'].includes(activeTab) && (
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
                                    {(dateRange.from || dateRange.to) && <button className="btn-modern btn-secondary p-1 px-3" onClick={() => setDateRange({ from: '', to: '' })} style={{ fontSize: '11px' }}>✕ Clear</button>}
                                </div>
                                <div className="border-start ps-3">
                                    <button className="btn-modern btn-secondary" onClick={() => setShowColSelector(showColSelector ? null : (activeTab === 'Sales' ? 'sales' : activeTab === 'Sales Orders' ? 'orders' : 'proforma'))}>
                                        <Tag size={16} /> Cols
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {showColSelector && (
                        <div className="glass-panel shadow-lg p-3 mb-4 mx-2" style={{ border: '1px solid #f1f5f9' }}>
                            <h6 className="premium-label mb-3">Adjust Column Visibility</h6>
                            <div className="d-flex flex-wrap gap-3">
                                {Object.keys(showColSelector === 'sales' ? visibleSalesCols : showColSelector === 'orders' ? visibleOrderCols : visibleProformaCols).map(col => (
                                    <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}>
                                        <input type="checkbox" checked={(showColSelector === 'sales' ? visibleSalesCols : showColSelector === 'orders' ? visibleOrderCols : visibleProformaCols)[col]}
                                            onChange={() => {
                                                const setter = showColSelector === 'sales' ? setVisibleSalesCols : showColSelector === 'orders' ? setVisibleOrderCols : setVisibleProformaCols;
                                                setter(prev => ({ ...prev, [col]: !prev[col] }));
                                            }} style={{ width: '15px', height: '15px' }} />
                                        {col === 'userName' && showColSelector === 'sales' ? 'Invoiced By' : col.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}

                    <div style={{ minHeight: '400px' }}>
                        {allowedSalesTabs.length === 0 && (
                            <div style={{ padding: '60px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0', margin: '20px 0' }}>
                                <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🔒</div>
                                <h4 style={{ fontWeight: 700, color: '#334155' }}>Access Restricted</h4>
                                <p style={{ color: '#64748b', margin: 0 }}>You do not have permission to view any tabs in the Sales module. Please contact your administrator.</p>
                            </div>
                        )}

                        {hasTabPermission(user, 'sales', 'Sales') && activeTab === 'Sales' && (
                            <SalesListTable
                                sales={sales}
                                creditSales={creditSales}
                                paymentMethods={paymentMethods}
                                dateRange={dateRange}
                                setDateRange={setDateRange}
                                onRowClick={viewSaleDetails}
                                onNewSale={() => { resetSaleForm(); setShowSaleModal(true); }}
                                canAdd={canAdd}
                            />
                        )}

                        {hasTabPermission(user, 'sales', 'Sales Orders') && activeTab === 'Sales Orders' && (
                            <OrdersListTable
                                orders={orders}
                                dateRange={dateRange}
                                setDateRange={setDateRange}
                                onRowClick={viewOrderDetails}
                                onNewOrder={() => { resetOrderForm(); setShowOrderModal(true); }}
                                canAdd={canAdd}
                            />
                        )}

                        {hasTabPermission(user, 'sales', 'Proformas') && activeTab === 'Proformas' && (
                            <ProformasListTable
                                proformas={proformas}
                                dateRange={dateRange}
                                setDateRange={setDateRange}
                                onRowClick={viewProformaDetails}
                                onNewProforma={() => { resetProformaForm(); setShowProformaModal(true); }}
                                canAdd={canAdd}
                            />
                        )}

                        {canViewSalesTab('Credit & Balances') && activeTab === 'Credit & Balances' && (
                            <CreditBalancesSection
                                customers={customers}
                                customerBalances={customerBalances}
                                creditSales={creditSales}
                                saleDeposits={allSaleDeposits}
                                walletDeposits={walletDeposits}
                                paymentMethods={paymentMethods}
                                canAdd={canAdd}
                                canEdit={canEdit}
                                canDelete={canDelete}
                                isAdmin={user?.role?.toLowerCase() === 'admin'}
                                onRefreshAll={async () => {
                                    await Promise.all([fetchCreditSales(), fetchCustomerBalances(), fetchSales()]);
                                }}
                                notify={notify}
                            />
                        )}

                        {/* ─── CUSTOMER REQUESTS / DEMAND INQUIRIES TAB (ZERO STOCK IMPACT) ─── */}
                        {hasTabPermission(user, 'sales', 'Customer Requests') && activeTab === 'Customer Requests' && (
                            <CustomerRequestsTab
                                customers={customers}
                                items={items}
                                calendarMode={calendarMode}
                                canAdd={canAdd}
                                canEdit={canEdit}
                                canDelete={canDelete}
                                openCreateTrigger={requestCreateTrigger}
                                onPendingCountChange={setPendingRequestCount}
                                onDocumentCreated={(type) => {
                                    if (type === 'proforma') fetchProformas();
                                    else if (type === 'order') { fetchOrders(); fetchInventory(); }
                                    else if (type === 'sale') { fetchSales(); fetchCreditSales(); fetchInventory(); }
                                }}
                            />
                        )}
                    </div>


                    {/* NEW SALE MODAL - PREMIUM RE-ALIGNMENT */}
                    <NewSaleModal
                        isOpen={showSaleModal}
                        onClose={() => { setShowSaleModal(false); setIsEditing(false); resetSaleForm(); setMarkAsCredit(false); }}
                        isEditing={isEditing}
                        isSaving={isSaving}
                        saleFormData={saleFormData}
                        setSaleFormData={setSaleFormData}
                        customers={customers}
                        customerBalances={customerBalances}
                        items={items}
                        paymentMethods={paymentMethods}
                        getEffectiveAvailable={getEffectiveAvailable}
                        isSourced={Boolean(isFromStandaloneDelivery || fromServiceOrderId || (saleFormData.TranId && /^(ORD-|PRF-|RSV-|SO-|DEL-)/i.test(saleFormData.TranId)))}
                        applyWithholding={applyWithholding}
                        setApplyWithholding={setApplyWithholding}
                        taxes={taxes}
                        markAsCredit={markAsCredit}
                        setMarkAsCredit={setMarkAsCredit}
                        onItemChange={handleItemChange}
                        onAddItem={addItemToSale}
                        onRemoveItem={removeItemFromSale}
                        onUpdateTotals={updateTotals}
                        onSubmit={handleSaveSale}
                        onOpenPMModal={() => setShowPMModal(true)}
                        onOpenScanner={() => setShowScanner(true)}
                    />

                    <SaleDetailsModal
                        isOpen={showDetailsModal}
                        onClose={() => setShowDetailsModal(false)}
                        sale={selectedSale}
                        settings={settings}
                        paymentMethods={paymentMethods}
                        creditSales={creditSales}
                        taxes={taxes}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        onEdit={handleEditSale}
                        onDelete={handleDeleteSale}
                        onPrint={handlePrintInvoice}
                        onSavePdf={() => saveElementAsPdf(`Sales_Invoice_${selectedSale?.ID || 'doc'}.pdf`)}
                    />

                    {/* PAYMENT METHOD MANAGEMENT MODAL */}
                    {showPMModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '650px', width: '90%' }}>
                                <div className="modal-header d-flex justify-content-between align-items-center">
                                    <div className="d-flex align-items-center gap-2">
                                        <div style={{ backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', padding: '8px', borderRadius: '10px' }}>
                                            <CreditCard size={20} />
                                        </div>
                                        <h3 className="modal-title" style={{ fontWeight: 800 }}>Payment Methods & Bank Accounts</h3>
                                    </div>
                                    <button className="action-btn text-muted" onClick={() => setShowPMModal(false)}><X size={20} /></button>
                                </div>
                                <div className="modal-body p-4">
                                    {/* Form to Add/Edit */}
                                    <form onSubmit={handleSavePM} className="mb-4 p-3 glass-panel" style={{ borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div className="d-flex justify-content-between align-items-center mb-2">
                                            <h6 style={{ fontWeight: 700, margin: 0 }}>
                                                {pmFormData.id ? 'Edit Payment Method' : 'Add New Payment Method / Bank'}
                                            </h6>
                                            {pmFormData.id && (
                                                <button type="button" className="btn-link text-muted border-0 bg-transparent p-0 small" onClick={() => setPmFormData({ id: null, name: '', AccountNo: '' })}>
                                                    Cancel Edit
                                                </button>
                                            )}
                                        </div>
                                        <div className="row g-3">
                                            <div className="col-md-7">
                                                <label className="premium-label">Method / Bank Name</label>
                                                <input 
                                                    className="modern-input" 
                                                    value={pmFormData.name} 
                                                    onChange={e => setPmFormData({ ...pmFormData, name: e.target.value })} 
                                                    placeholder="e.g. CBE, Telebirr, Cash, Awash Bank" 
                                                    required 
                                                />
                                            </div>
                                            <div className="col-md-5">
                                                <label className="premium-label">Account No (Optional)</label>
                                                <input 
                                                    className="modern-input" 
                                                    value={pmFormData.AccountNo || ''} 
                                                    onChange={e => setPmFormData({ ...pmFormData, AccountNo: e.target.value })} 
                                                    placeholder="e.g. 100012345678" 
                                                />
                                            </div>
                                        </div>
                                        <div className="d-flex justify-content-end gap-2 mt-3">
                                            {pmFormData.id && (
                                                <button type="button" className="btn-modern btn-secondary" onClick={() => setPmFormData({ id: null, name: '', AccountNo: '' })}>
                                                    Cancel
                                                </button>
                                            )}
                                            {(pmFormData.id ? canEdit : canAdd) && (
                                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary">
                                                    {isSaving ? 'Saving...' : (pmFormData.id ? 'Update Method' : 'Add Method')}
                                                </button>
                                            )}
                                        </div>
                                    </form>

                                    {/* Existing Payment Methods List */}
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <h6 style={{ fontWeight: 700, margin: 0 }}>Existing Methods ({paymentMethods.length})</h6>
                                    </div>
                                    <div className="table-responsive" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                                        <table className="premium-table w-100">
                                            <thead>
                                                <tr>
                                                    <th>Name</th>
                                                    <th>Account #</th>
                                                    <th className="text-end">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {paymentMethods.length === 0 ? (
                                                    <tr>
                                                        <td colSpan="3" className="text-center py-3 text-muted">No payment methods configured.</td>
                                                    </tr>
                                                ) : (
                                                    paymentMethods.map(pm => (
                                                        <tr key={pm.id} style={{ background: pmFormData.id === pm.id ? 'rgba(59, 130, 246, 0.05)' : undefined }}>
                                                            <td style={{ fontWeight: 600 }}>{pm.name}</td>
                                                            <td>{pm.AccountNo || '---'}</td>
                                                            <td className="text-end">
                                                                {canEdit && (
                                                                    <button 
                                                                        type="button"
                                                                        className="action-btn me-2" 
                                                                        style={{ color: '#f59e0b' }} 
                                                                        title="Edit"
                                                                        onClick={() => setPmFormData({ id: pm.id, name: pm.name, AccountNo: pm.AccountNo || '' })}
                                                                    >
                                                                        <Edit2 size={15} />
                                                                    </button>
                                                                )}
                                                                {canDelete && (
                                                                    <button 
                                                                        type="button"
                                                                        className="action-btn" 
                                                                        style={{ color: '#ef4444' }} 
                                                                        title="Delete"
                                                                        onClick={() => handleDeletePM(pm.id)}
                                                                    >
                                                                        <Trash2 size={15} />
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    {/* NEW ORDER MODAL */}
                    <NewOrderModal
                        isOpen={showOrderModal}
                        onClose={() => { setShowOrderModal(false); setIsEditing(false); resetOrderForm(); }}
                        isEditing={isEditing}
                        isSaving={isSaving}
                        orderFormData={orderFormData}
                        setOrderFormData={setOrderFormData}
                        customers={customers}
                        items={items}
                        getEffectiveAvailable={getEffectiveAvailable}
                        onItemChange={handleOrderItemChange}
                        onAddItem={addItemToOrder}
                        onRemoveItem={removeItemFromOrder}
                        onSubmit={handleSaveOrder}
                        onOpenScanner={() => setShowScanner(true)}
                    />

                    {/* ORDER DETAILS MODAL */}
                    <OrderDetailsModal
                        isOpen={showOrderDetailsModal}
                        onClose={() => setShowOrderDetailsModal(false)}
                        order={selectedOrder}
                        settings={settings}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        canAdd={canAdd}
                        onEdit={handleEditOrder}
                        onDelete={handleDeleteOrder}
                        onPrint={handlePrintInvoice}
                        onStatusUpdate={handleStatusUpdate}
                        onConvertToSale={convertOrderToSale}
                    />

                    {/* NEW PROFORMA MODAL */}
                    <NewProformaModal
                        isOpen={showProformaModal}
                        onClose={() => { setShowProformaModal(false); setIsEditing(false); resetProformaForm(); }}
                        isEditing={isEditing}
                        isSaving={isSaving}
                        proformaFormData={proformaFormData}
                        setProformaFormData={setProformaFormData}
                        customers={customers}
                        items={items}
                        getEffectiveAvailable={getEffectiveAvailable}
                        onItemChange={handleProformaItemChange}
                        onAddItem={addItemToProforma}
                        onRemoveItem={removeItemFromProforma}
                        onSubmit={handleSaveProforma}
                        onOpenScanner={() => setShowScanner(true)}
                    />

                    {/* PROFORMA DETAILS MODAL */}
                    <ProformaDetailsModal
                        isOpen={showProformaDetailsModal}
                        onClose={() => setShowProformaDetailsModal(false)}
                        proforma={selectedProforma}
                        printRef={proformaPrintRef}
                        settings={settings}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        canAdd={canAdd}
                        savingPdf={savingProformaPdf}
                        onEdit={handleEditProforma}
                        onDelete={handleDeleteProforma}
                        onPrint={handlePrintInvoice}
                        onSavePdf={handleSaveProformaPdf}
                        onStatusUpdate={handleProformaStatusUpdate}
                        onConvertToSale={convertProformaToSale}
                    />

                    <QRScannerModal
                        isOpen={showScanner}
                        onClose={() => setShowScanner(false)}
                        onScan={handleScan}
                    />

                </div>
            </div>
        </div>
    );
};

export default Sales;
