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

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';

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
    const ALL_SALES_TABS = ['Sales', 'Sales Orders', 'Proformas', 'Credit Sales', 'Customer Balances', 'Customer Requests'];
    const allowedSalesTabs = ALL_SALES_TABS.filter(tab => hasTabPermission(user, 'sales', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'sales', ALL_SALES_TABS, 'Sales'));

    useEffect(() => {
        if (allowedSalesTabs.length > 0 && !hasTabPermission(user, 'sales', activeTab)) {
            setActiveTab(allowedSalesTabs[0]);
        }
    }, [user, activeTab]);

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
    // ── Customer Requests / Inquiries State (Zero Stock Impact) ──
    const [customerRequests, setCustomerRequests] = useState([]);
    const [showRequestModal, setShowRequestModal] = useState(false);
    const [isEditingRequest, setIsEditingRequest] = useState(false);
    const [editingRequestId, setEditingRequestId] = useState(null);
    const [showRequestDetailModal, setShowRequestDetailModal] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [convertingRequestId, setConvertingRequestId] = useState(null);

    const initialRequestItem = () => ({
        ItemId: '',
        itemDescription: '',
        Quantity: 1,
        Price: '',
        Discount: 0,
        VAT: '0.00',
        TotalPrice: '0.00',
        isService: false,
        taxPercentage: 15,
        notes: ''
    });

    const initialRequestFormData = () => ({
        customerId: '',
        customerName: '',
        customerPhone: '',
        Date: new Date().toISOString().split('T')[0],
        SubPric: '0.00',
        VAT: '0.00',
        TotalPrice: '0.00',
        priority: 'Normal',
        status: 'Pending',
        remark: '',
        items: [initialRequestItem()]
    });

    const [requestFormData, setRequestFormData] = useState(initialRequestFormData);
    const [requestFollowUpRemark, setRequestFollowUpRemark] = useState('');
    const requestTableRef = useRef(null);
    const dtRequestInstanceRef = useRef(null);

    const fetchCustomerRequests = async () => {
        try {
            const res = await axios.get(`${API_SALES}/inquiries`);
            setCustomerRequests(res.data || []);
        } catch (err) {
            console.error('Failed to load customer requests:', err);
        }
    };

    const handleRequestItemChange = (index, field, value) => {
        const newItems = [...requestFormData.items];
        newItems[index][field] = value;

        if (field === 'ItemId') {
            const selectedItem = items.find(i => String(i.id) === String(value));
            if (selectedItem) {
                newItems[index].itemDescription = selectedItem.description;
                newItems[index].Price = selectedItem.price;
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

        updateRequestTotals(newItems);
    };

    const updateRequestTotals = (newItems) => {
        const subtotal = newItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        const totalVAT = newItems.reduce((acc, item) => acc + ((parseFloat(item.VAT) || 0) * (parseFloat(item.Quantity) || 0)), 0);
        setRequestFormData(prev => ({
            ...prev,
            items: newItems,
            SubPric: subtotal.toFixed(2),
            VAT: totalVAT.toFixed(2),
            TotalPrice: (subtotal + totalVAT).toFixed(2)
        }));
    };

    const addRequestItem = () => {
        setRequestFormData(prev => ({
            ...prev,
            items: [...prev.items, initialRequestItem()]
        }));
    };

    const removeRequestItem = (index) => {
        if (requestFormData.items.length <= 1) {
            notify('Customer request must have at least one line item', 'warning');
            return;
        }
        const newItems = requestFormData.items.filter((_, i) => i !== index);
        updateRequestTotals(newItems);
    };

    const resetRequestForm = () => {
        setRequestFormData(initialRequestFormData());
        setIsEditingRequest(false);
        setEditingRequestId(null);
    };

    const handleSaveCustomerRequest = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        if (!requestFormData.items || requestFormData.items.length === 0) {
            notify('Please add at least one item', 'error');
            return;
        }

        const hasInvalid = requestFormData.items.some(i => !i.ItemId && !i.itemDescription?.trim());
        if (hasInvalid) {
            notify('Please select an item or enter a description for all lines', 'error');
            return;
        }

        savingRef.current = true;
        setIsSaving(true);
        try {
            const payload = {
                ...requestFormData,
                items: requestFormData.items.map(i => {
                    let desc = i.itemDescription;
                    if (i.ItemId && !desc) {
                        const matched = items.find(it => String(it.id) === String(i.ItemId));
                        if (matched) desc = matched.description;
                    }
                    return {
                        ...i,
                        itemDescription: desc || 'Item'
                    };
                })
            };

            if (isEditingRequest && editingRequestId) {
                await axios.put(`${API_SALES}/inquiries/${editingRequestId}`, payload);
                notify('Customer request updated successfully!', 'success');
            } else {
                await axios.post(`${API_SALES}/inquiries`, payload);
                notify('Customer request created successfully!', 'success');
            }
            setShowRequestModal(false);
            resetRequestForm();
            fetchCustomerRequests();
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving customer request', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeleteCustomerRequest = async (id) => {
        if (!window.confirm('Delete this customer request?')) return;
        try {
            await axios.delete(`${API_SALES}/inquiries/${id}`);
            notify('Customer request removed', 'success');
            if (showRequestDetailModal) setShowRequestDetailModal(false);
            fetchCustomerRequests();
        } catch (err) {
            notify('Error deleting request', 'error');
        }
    };

    const handleRequestStatusUpdate = async (id, newStatus, newRemark) => {
        try {
            const payload = { status: newStatus };
            if (newRemark !== undefined) payload.remark = newRemark;
            await axios.put(`${API_SALES}/inquiries/${id}/status`, payload);
            notify(`Request status updated to ${newStatus}`, 'success');
            fetchCustomerRequests();
            setSelectedRequest(prev => ({
                ...prev,
                status: newStatus,
                remark: newRemark !== undefined ? newRemark : prev.remark
            }));
        } catch (err) {
            notify('Error updating status', 'error');
        }
    };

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
        setConvertingRequestId(null);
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

    // DataTable initialization for Customer Inquiries / Requests (Zero Stock Impact)
    useEffect(() => {
        if (!customerRequests || activeTab !== 'Customer Requests') return;
        const timer = setTimeout(() => {
            if (requestTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(requestTableRef.current)) {
                    window.$(requestTableRef.current).DataTable().clear().destroy();
                }
                dtRequestInstanceRef.current = window.$(requestTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[0, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Customer_Requests_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Customer_Requests_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Customer_Requests_Report', orientation: 'landscape' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: customerRequests,
                    columns: [
                        { 
                            data: 'id', 
                            render: (d, t, row) => `<span style="font-weight:700;color:var(--odoo-primary)">${row.requestId || `#REQ-${d}`}</span>` 
                        },
                        {
                            data: 'resolvedCustomerName',
                            render: (d, t, row) => `<div><div style="font-weight:700">${d}</div>${row.resolvedCustomerPhone ? `<div style="font-size:11px;color:#64748b">📞 ${row.resolvedCustomerPhone}</div>` : ''}</div>`
                        },
                        {
                            data: 'items',
                            render: (d, t, row) => {
                                const itemCount = Array.isArray(d) ? d.length : 1;
                                const firstDesc = (Array.isArray(d) && d.length > 0) ? (d[0].itemDescription || d[0].catalogDescription) : (row.itemDescription || 'Multiple Items');
                                return `<div><span style="font-weight:700;color:#0f172a">${firstDesc || 'Customer Request'}</span>${itemCount > 1 ? ` <span class="badge" style="background:#e0e7ff;color:#4338ca;font-size:10px;font-weight:700;margin-left:4px">+${itemCount - 1} more</span>` : ''}</div>`;
                            }
                        },
                        { 
                            data: 'TotalPrice', 
                            render: (d, t, row) => {
                                const val = parseFloat(d || row.targetPrice || 0);
                                return val > 0 ? `<span style="font-weight:700;color:#10b981">${formatNumber(val)} ETB</span>` : '<span style="color:#94a3b8">Flexible</span>';
                            }
                        },
                        {
                            data: 'priority',
                            render: d => {
                                const pc = d === 'High' ? { bg: '#fee2e2', color: '#ef4444' } : d === 'Urgent' ? { bg: '#ffedd5', color: '#ea580c' } : { bg: '#f1f5f9', color: '#64748b' };
                                return `<span class="badge" style="background:${pc.bg};color:${pc.color};font-weight:700;padding:4px 8px;border-radius:6px">${d || 'Normal'}</span>`;
                            }
                        },
                        {
                            data: 'status',
                            render: (d, t, row) => {
                                const sc = (d === 'Converted to Sale' || d === 'Fulfilled')
                                    ? { bg: '#dcfce7', color: '#16a34a' } 
                                    : (d === 'Converted to Order' || d === 'Sourced')
                                    ? { bg: '#e0f2fe', color: '#0284c7' }
                                    : d === 'Followed Up'
                                    ? { bg: '#ede9fe', color: '#6d28d9' }
                                    : d === 'Cancelled'
                                    ? { bg: '#fee2e2', color: '#dc2626' }
                                    : { bg: '#fef3c7', color: '#d97706' };
                                let html = `<span class="badge" style="background:${sc.bg};color:${sc.color};font-weight:700;padding:4px 10px;border-radius:20px">${d || 'Pending'}</span>`;
                                if (row && row.salesOrderId) {
                                    html += `<div style="margin-top:4px"><span class="badge" style="background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;font-size:11px;font-weight:700;padding:2px 6px">Order: #${row.salesOrderId}</span></div>`;
                                }
                                return html;
                            }
                        },
                        {
                            data: 'remark',
                            render: (d, t, row) => {
                                const r = d || row.notes || '';
                                return r ? `<span style="font-size:12px;color:#475569;max-width:180px;display:inline-block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${r}">${r}</span>` : '<span style="color:#cbd5e1">—</span>';
                            }
                        },
                        { 
                            data: 'Date', 
                            render: (d, t, row) => {
                                const dateVal = d || row.createdAt;
                                return t === 'sort' ? dateVal : formatDate(dateVal);
                            } 
                        },
                        { data: 'userName', render: d => d ? `<span style="font-size:12px;color:#64748b">@${d}</span>` : '<span style="color:#94a3b8">System</span>' }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            setSelectedRequest(data);
                            setRequestFollowUpRemark(data.remark || data.notes || '');
                            setShowRequestDetailModal(true);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No customer requests recorded yet.' }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [customerRequests, activeTab]);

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
        } else if (activeTab === 'Credit Sales') {
            fetchCreditSales();
        } else if (activeTab === 'Customer Balances') {
            fetchCustomerBalances();
        } else if (activeTab === 'Customer Requests') {
            fetchCustomerRequests();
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
        } else if (activeTab === 'Credit Sales') {
            fetchCreditSales();
        } else {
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

    // DataTable initialization for Customer Balances
    useEffect(() => {
        if (!customerBalances || activeTab !== 'Customer Balances') return;
        const timer = setTimeout(() => {
            if (balanceTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(balanceTableRef.current)) {
                    window.$(balanceTableRef.current).DataTable().clear().destroy();
                }
                dtBalanceInstanceRef.current = window.$(balanceTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[1, 'asc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Customer_Balances_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Customer_Balances_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Customer_Balances_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: customerBalances,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:var(--odoo-primary)">${d}</span>` },
                        { data: 'name', render: (d, t, row) => { const phones = getRowCustomerPhones(row); if (t === 'filter') return `${d || ''} ${phones}`; return `<span style="font-weight:700">${d}<span style="display:none"> ${phones}</span></span>`; } },
                        { data: 'tin', render: d => d || 'N/A' },
                        { data: 'totalPurchased', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'creditBalance', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#ef4444;font-weight:700">${formatNumber(d)}</span>` },
                        { data: 'totalSaleDeposits', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'walletBalance', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#10b981;font-weight:700">${formatNumber(d)}</span>` },
                        { data: 'totalDeposits', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="font-weight:800;color:var(--accent-color)">${formatNumber(d)}</span>` }
                    ],
                    createdRow: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', () => {
                            setSelectedOverviewCustomer(data);
                            setShowOverviewDetailModal(true);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No customer data found.' }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [customerBalances, activeTab]);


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

    // DataTable initialization for Credits
    useEffect(() => {
        if (!creditSales || activeTab !== 'Credit Sales' || creditInnerTab !== 'Credits') return;
        const timer = setTimeout(() => {
            if (creditTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(creditTableRef.current)) {
                    window.$(creditTableRef.current).DataTable().clear().destroy();
                }
                dtCreditInstanceRef.current = window.$(creditTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[7, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Credit_Sales_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Credit_Sales_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Credit_Sales_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: creditSales,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:var(--odoo-primary)">${d}</span>` },
                        { data: 'SalesId', render: d => `<span style="font-weight:600">${d}</span>` },
                        { data: 'customerName', render: (d, t, row) => renderCustomerCell(d, t, row, 'Walk-in') },
                        { data: 'TotalAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'AmountPaid', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#10b981;font-weight:600">${formatNumber(d)}</span>` },
                        { data: 'RemainingAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#ef4444;font-weight:700">${formatNumber(d)}</span>` },
                        {
                            data: 'Status', render: d => {
                                const sc = d === 'Settled' ? { bg: 'rgba(16,185,129,0.1)', color: '#10b981', icon: '✅' } : d === 'Partial' ? { bg: 'rgba(245,158,11,0.1)', color: '#f59e0b', icon: '🟡' } : { bg: 'rgba(239,68,68,0.1)', color: '#ef4444', icon: '🔴' };
                                return `<span style="padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;background:${sc.bg};color:${sc.color}">${sc.icon} ${d}</span>`;
                            }
                        },
                        { data: 'SaleDate', render: (d, t) => t === 'sort' ? d : formatDate(d) }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            openCreditDetail(data.id);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No credit sales found.' }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [creditSales, creditInnerTab, activeTab]);

    // DataTable initialization for Deposits
    useEffect(() => {
        if (!allSaleDeposits || activeTab !== 'Credit Sales' || creditInnerTab !== 'Deposits') return;
        const timer = setTimeout(() => {
            if (depositTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(depositTableRef.current)) {
                    window.$(depositTableRef.current).DataTable().clear().destroy();
                }
                dtDepositInstanceRef.current = window.$(depositTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[6, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Deposits_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Deposits_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Deposits_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: allSaleDeposits,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:#3b82f6">${d}</span>` },
                        { data: 'SalesId', render: d => `<span style="font-weight:600">${d}</span>` },
                        { data: 'customerName', render: (d, t, row) => renderCustomerCell(d, t, row, 'N/A') },
                        { data: 'DepositAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'PaymentMethodNames', render: d => d || '---' },
                        { data: 'ReferenceNo', render: d => d || '---' },
                        { data: 'DepositDate', render: (d, t) => t === 'sort' ? d : formatDate(d) },
                        { data: 'AppliedToCreditId', render: d => d ? `<span style="font-size:11px;background:rgba(16,185,129,0.1);color:#10b981;padding:2px 8px;borderRadius:10px;font-weight:700">${d}</span>` : `<span style="color:#94a3b8;font-size:12px">Unlinked</span>` }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', () => {
                            setSelectedSaleDeposit(data);
                            setShowSaleDepositDetailModal(true);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No deposits found.' }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [allSaleDeposits, creditInnerTab, activeTab]);

    // DataTable initialization for Wallet
    useEffect(() => {
        if (!walletDeposits || activeTab !== 'Customer Balances' || balanceInnerTab !== 'Wallet') return;
        const timer = setTimeout(() => {
            if (walletTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(walletTableRef.current)) {
                    window.$(walletTableRef.current).DataTable().clear().destroy();
                }
                dtWalletInstanceRef.current = window.$(walletTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[7, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Wallet_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Wallet_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Wallet_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: walletDeposits,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:#10b981">${d}</span>` },
                        { data: 'customerName', render: (d, t, row) => renderCustomerCell(d, t, row, 'N/A') },
                        { data: 'DepositAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'UsedAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#f59e0b;font-weight:600">${formatNumber(d)}</span>` },
                        { data: 'AvailableBalance', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#10b981;font-weight:800">${formatNumber(d)}</span>` },
                        { data: 'PaymentMethodNames', render: d => d || '---' },
                        { data: 'ReferenceNo', render: d => d || '---' },
                        { data: 'DepositDate', render: (d, t) => t === 'sort' ? d : formatDate(d) }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', () => {
                            setSelectedWalletDeposit(data);
                            setShowWalletDepositDetailModal(true);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No wallet deposits found.' }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [walletDeposits, balanceInnerTab, activeTab]);

    // DataTable initialization for Customer Ledger
    useEffect(() => {
        if (!customerLedgerData.ledger || activeTab !== 'Customer Balances' || balanceInnerTab !== 'Ledger') return;
        const timer = setTimeout(() => {
            if (ledgerTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(ledgerTableRef.current)) {
                    window.$(ledgerTableRef.current).DataTable().clear().destroy();
                }
                dtLedgerInstanceRef.current = window.$(ledgerTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Customer_Ledger_Statement' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Customer_Ledger_Statement' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Customer_Ledger_Statement' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: customerLedgerData.ledger,
                    columns: [
                        { data: 'type', render: d => `<span style="font-weight:700">${d}</span>` },
                        { data: 'refId', render: d => `<span style="font-family:monospace;font-weight:600">${d || '---'}</span>` },
                        { data: 'detail', render: d => d || '---' },
                        { data: 'date', render: (d, t, row) => (t === 'sort' || t === 'type') ? (row.rawDate || row.dateTime || d) : formatDate(d) },
                        {
                            data: 'flow', render: (d, t, row) => {
                                if (d === 'Debit') {
                                    return `<span style="color:#ef4444;font-weight:700">-${formatNumber(row.amount)} ETB</span>`;
                                } else if (d === 'Credit') {
                                    return `<span style="color:#10b981;font-weight:700">+${formatNumber(row.amount)} ETB</span>`;
                                } else {
                                    return `<span style="color:#64748b;font-weight:600">Info</span>`;
                                }
                            }
                        },
                        {
                            data: 'runningBalance', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="font-weight:800;color:#0f172a">${formatNumber(d)} ETB</span>`
                        }
                    ],
                    language: { emptyTable: 'No ledger history found for this customer.' }
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [customerLedgerData.ledger, balanceInnerTab, activeTab]);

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
            const selectedItem = items.find(i => i.id === value);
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
            const masterItem = items.find(it => String(it.id) === String(item.ItemId));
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
            const selectedItem = items.find(i => i.id === value);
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

            if (convertingRequestId && createdOrderId) {
                try {
                    await axios.put(`${API_SALES}/inquiries/${convertingRequestId}/status`, {
                        status: 'Converted to Order',
                        salesOrderId: createdOrderId,
                        remark: `Transferred to Sales Order #${createdOrderId}`
                    });
                    fetchCustomerRequests();
                } catch (linkErr) {
                    console.error('Failed to link Sales Order to customer request', linkErr);
                }
            }

            setShowOrderModal(false);
            setIsEditing(false);
            setConvertingRequestId(null);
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
            const selectedItem = items.find(i => i.id === value);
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

    const convertRequestToOrder = (req) => {
        const mappedItems = (req.items || []).map(i => {
            const masterItem = items.find(it => String(it.id) === String(i.ItemId));
            const price = parseFloat(i.Price) || 0;
            const disc = parseFloat(i.Discount) || 0;
            const discountedPrice = price - (price * (disc / 100));
            const taxPct = parseFloat(i.taxAmount ?? i.taxPercentage ?? masterItem?.taxAmount) || 15;
            const taxRate = taxPct / 100;

            let unitVAT = parseFloat(i.VAT);
            if (isNaN(unitVAT) || (unitVAT === 0 && taxRate > 0)) {
                unitVAT = discountedPrice * taxRate;
            }

            return {
                ItemId: i.ItemId || (masterItem?.id ?? ''),
                Quantity: parseFloat(i.Quantity) || 1,
                Price: price,
                Discount: disc,
                VAT: unitVAT.toFixed(2),
                TotalPrice: (discountedPrice * (parseFloat(i.Quantity) || 1)).toFixed(2),
                isService: i.isService !== undefined ? !!i.isService : !!masterItem?.isService,
                taxPercentage: taxPct
            };
        });

        const subtotal = mappedItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        const totalVAT = mappedItems.reduce((acc, item) => acc + ((parseFloat(item.VAT) || 0) * (parseFloat(item.Quantity) || 0)), 0);

        setOrderFormData({
            CustomerId: req.customerId || '',
            Date: new Date().toISOString().split('T')[0],
            SubPric: (parseFloat(req.SubPric) || subtotal).toFixed(2),
            VAT: (parseFloat(req.VAT) || totalVAT).toFixed(2),
            TotalPrice: (parseFloat(req.TotalPrice) || (subtotal + totalVAT)).toFixed(2),
            items: mappedItems
        });

        setConvertingRequestId(req.id);
        setShowRequestDetailModal(false);
        setShowOrderModal(true);
        notify('Customer request loaded into Sales Order form!', 'success');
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
                        {allowedSalesTabs.length > 0 && canAdd && hasTabPermission(user, 'sales', activeTab) && (
                            <button className="btn-modern btn-primary px-4 py-2 shadow-sm" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} onClick={async () => {
                                await fetchInitialData();
                                if (activeTab === 'Sales') { resetSaleForm(); setShowSaleModal(true); }
                                else if (activeTab === 'Sales Orders') { resetOrderForm(); setShowOrderModal(true); }
                                else if (activeTab === 'Proformas') { resetProformaForm(); setShowProformaModal(true); }
                                else if (activeTab === 'Credit Sales') {
                                    if (creditInnerTab === 'Deposits') setShowAddSaleDepositModal(true);
                                    else notify('Open a sale and mark it as credit to add a credit record', 'error');
                                }
                                else if (activeTab === 'Customer Balances') {
                                    if (balanceInnerTab === 'Wallet') setShowAddWalletModal(true);
                                    else { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }
                                }
                                else if (activeTab === 'Customer Requests') {
                                    resetRequestForm();
                                    setShowRequestModal(true);
                                }
                            }}>
                                <Plus size={18} /> {
                                    activeTab === 'Sales' ? t('New Transaction', 'New Transaction') :
                                        activeTab === 'Sales Orders' ? t('Create Order', 'Create Order') :
                                            activeTab === 'Proformas' ? t('Create Proforma', 'Create Proforma') :
                                                activeTab === 'Credit Sales' ? (creditInnerTab === 'Deposits' ? t('Add Deposit', 'Add Deposit') : t('Add Credit', 'Add Credit')) :
                                                    activeTab === 'Customer Balances' ? (balanceInnerTab === 'Wallet' ? t('Add Wallet Deposit', 'Add Wallet Deposit') : t('Add Payment Method', 'Add Payment Method')) :
                                                        activeTab === 'Customer Requests' ? t('New Request', 'New Request') :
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
                                    {tab === 'Credit Sales' && <CreditCard size={14} style={{ marginRight: '4px', verticalAlign: 'middle' }} />}
                                    {tab === 'Customer Requests' && <Sparkles size={14} style={{ marginRight: '4px', verticalAlign: 'middle', color: '#f59e0b' }} />}
                                    {t(tab, tab)}
                                    {tab === 'Credit Sales' && creditSummary.unsettledCount > 0 && (
                                        <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: 'white', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {creditSummary.unsettledCount}
                                        </span>
                                    )}
                                    {tab === 'Customer Requests' && customerRequests.filter(r => r.status === 'Pending').length > 0 && (
                                        <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#f59e0b', color: 'white', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {customerRequests.filter(r => r.status === 'Pending').length}
                                        </span>
                                    )}
                                </button>
                            ))}
                        
</ResponsiveTabs>


                        {activeTab !== 'Customer Balances' && (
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

                        {hasTabPermission(user, 'sales', 'Sales') && (
                            <div style={{ display: activeTab === 'Sales' ? 'block' : 'none' }}>
                                <table ref={tableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Tran ID</th>
                                            <th>Customer</th>
                                            <th>Order Creator</th>
                                            <th>Invoiced By</th>
                                            <th>TIN</th>
                                            <th>FS #</th>
                                            <th>Ref #</th>
                                            <th>Subtotal</th>
                                            <th>VAT</th>
                                            <th>WHT</th>
                                            <th>Total Price</th>
                                            <th>Date</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>
                        )}

                        {hasTabPermission(user, 'sales', 'Sales Orders') && (
                            <div style={{ display: activeTab === 'Sales Orders' ? 'block' : 'none' }}>
                                <table ref={orderTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>Order ID</th>
                                            <th>Date</th>
                                            <th>Customer</th>
                                            <th>User</th>
                                            <th className="text-end">Total Amount</th>
                                            <th className="text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>
                        )}

                        {hasTabPermission(user, 'sales', 'Proformas') && (
                            <div style={{ display: activeTab === 'Proformas' ? 'block' : 'none' }}>
                                <table ref={proformaTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Type</th>
                                            <th>Date</th>
                                            <th>Customer</th>
                                            <th>User</th>
                                            <th className="text-end">Total Price</th>
                                            <th>Expires</th>
                                            <th className="text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>
                        )}

                        {hasTabPermission(user, 'sales', 'Customer Balances') && activeTab === 'Customer Balances' && (
                            <div>
                                {/* Inner Tabs */}
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', background: 'rgba(0,0,0,0.04)', borderRadius: '10px', padding: '4px', width: 'fit-content' }}>
                                    {['Overview', 'Wallet', 'Ledger'].map(subTab => (
                                        <button key={subTab} onClick={() => setBalanceInnerTab(subTab)} style={{ padding: '7px 20px', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '13px', cursor: 'pointer', background: balanceInnerTab === subTab ? 'white' : 'transparent', color: balanceInnerTab === subTab ? 'var(--odoo-primary)' : '#64748b', boxShadow: balanceInnerTab === subTab ? '0 2px 8px rgba(0,0,0,0.08)' : 'none', transition: 'all 0.2s' }}>
                                            {subTab === 'Overview' && <Building2 size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                            {subTab === 'Wallet' && <Wallet size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                            {subTab === 'Ledger' && <ClipboardList size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                            {t(subTab, subTab)}
                                        </button>
                                    ))}
                                </div>

                                {/* Overview Inner Tab */}
                                <div style={{ display: balanceInnerTab === 'Overview' ? 'block' : 'none' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                        <h5 style={{ margin: 0, fontWeight: 800 }}>Customer Balances & Deposits Overview</h5>
                                        <button className="btn-modern btn-secondary" style={{ fontSize: '12px' }} onClick={() => { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }}>
                                            ⚙️ {t('Manage Payment Methods', 'Manage Payment Methods')}
                                        </button>
                                    </div>
                                    <table ref={balanceTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                        <thead>
                                            <tr>
                                                <th>ID</th>
                                                <th>Customer Name</th>
                                                <th>TIN</th>
                                                <th>Total Purchased</th>
                                                <th>Credit Balance</th>
                                                <th>Sale Deposits</th>
                                                <th>Wallet Balance</th>
                                                <th>Total Deposits</th>
                                            </tr>
                                        </thead>
                                        <tbody></tbody>
                                    </table>
                                </div>

                                {/* Wallet Inner Tab */}
                                <div style={{ display: balanceInnerTab === 'Wallet' ? 'block' : 'none' }}>
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
                                        {canAdd && (
                                            <button className="btn-modern btn-primary" style={{ fontSize: '13px' }} onClick={() => setShowAddWalletModal(true)}>
                                                <Plus size={14} /> {t('Add Wallet Deposit', 'Add Wallet Deposit')}
                                            </button>
                                        )}
                                    </div>
                                    <table ref={walletTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                        <thead>
                                            <tr>
                                                <th>WAL ID</th>
                                                <th>Customer</th>
                                                <th>Deposited</th>
                                                <th>Used</th>
                                                <th>Available</th>
                                                <th>Method</th>
                                                <th>Ref #</th>
                                                <th>Date</th>
                                            </tr>
                                        </thead>
                                        <tbody></tbody>
                                    </table>
                                </div>

                                {/* Ledger (Statement) Inner Tab */}
                                <div style={{ display: balanceInnerTab === 'Ledger' ? 'block' : 'none' }}>
                                    <div className="glass-panel p-4 mb-4" style={{ borderRadius: '14px', border: '1px solid #f1f5f9' }}>
                                        <div className="row align-items-center g-3">
                                            <div className="col-md-5">
                                                <label className="premium-label mb-2">Select Customer to View Ledger</label>
                                                <SearchableSelect
                                                    options={customers.map(formatCustomerOption)}
                                                    value={selectedLedgerCustomer}
                                                    onChange={val => {
                                                        setSelectedLedgerCustomer(val);
                                                        fetchCustomerLedger(val);
                                                    }}
                                                    placeholder="Choose Customer..."
                                                />
                                            </div>
                                            <div className="col-md-7">
                                                {selectedLedgerCustomer && (
                                                    <div className="row g-2 text-center">
                                                        {[
                                                            { label: 'Total Purchased', val: `${parseFloat(customerLedgerData.summary.totalPurchased || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#64748b' },
                                                            { label: 'Total Deposited', val: `${parseFloat(customerLedgerData.summary.totalDeposited || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#3b82f6' },
                                                            {
                                                                label: 'Net Balance',
                                                                val: (() => {
                                                                    const net = parseFloat(customerLedgerData.summary.netBalance !== undefined ? customerLedgerData.summary.netBalance : (parseFloat(customerLedgerData.summary.totalPurchased || 0) - parseFloat(customerLedgerData.summary.totalDeposited || 0)));
                                                                    return net < 0
                                                                        ? `${Math.abs(net).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB (Prepaid)`
                                                                        : `${net.toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`;
                                                                })(),
                                                                color: '#f59e0b'
                                                            },
                                                            { label: 'Credit Balance', val: `${parseFloat(customerLedgerData.summary.creditBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#ef4444' },
                                                            { label: 'Wallet Balance', val: `${parseFloat(customerLedgerData.summary.walletBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#10b981' }
                                                        ].map((s, idx) => (
                                                            <div key={idx} className="col" style={{ background: '#f8fafc', padding: '10px 4px', borderRadius: '8px', minWidth: '100px' }}>
                                                                <div style={{ fontSize: '10px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>{s.label}</div>
                                                                <div style={{ fontSize: '12px', fontWeight: 800, color: s.color, marginTop: '2px' }}>{s.val}</div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    {selectedLedgerCustomer ? (
                                        <table ref={ledgerTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                            <thead>
                                                <tr>
                                                    <th>Type</th>
                                                    <th>Ref ID</th>
                                                    <th>Details / Method</th>
                                                    <th>Date</th>
                                                    <th>Amount Impact</th>
                                                    <th>Running Balance</th>
                                                </tr>
                                            </thead>
                                            <tbody></tbody>
                                        </table>
                                    ) : (
                                        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
                                            <ClipboardList size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
                                            <p style={{ fontWeight: 600 }}>Select a customer from the dropdown above to generate their account ledger statement</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}


                        {/* ─── CREDIT SALES TAB ─── */}
                        {hasTabPermission(user, 'sales', 'Credit Sales') && activeTab === 'Credit Sales' && (
                            <div>
                                {/* Summary Cards */}
                                <div className="row g-3 mb-4">
                                    {[
                                        { label: t('sales.outstandingBalance', 'Outstanding Balance'), value: `${parseFloat(creditSummary.totalOutstanding || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, icon: <AlertCircle size={22} />, color: '#ef4444', bg: 'rgba(239,68,68,0.08)' },
                                        { label: t('sales.unsettledCredits', 'Unsettled Credits'), value: creditSummary.unsettledCount || 0, icon: <CreditCard size={22} />, color: '#f59e0b', bg: 'rgba(245,158,11,0.08)' },
                                        { label: t('sales.walletAvailable', 'Wallet Available'), value: `${parseFloat(creditSummary.totalWalletAvailable || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, icon: <Wallet size={22} />, color: '#10b981', bg: 'rgba(16,185,129,0.08)' },
                                        { label: t('sales.saleDeposits', 'Sale Deposits'), value: `${parseFloat(creditSummary.totalSaleDeposits || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, icon: <Building2 size={22} />, color: '#3b82f6', bg: 'rgba(59,130,246,0.08)' }
                                    ].map((card, i) => (
                                        <div key={i} className="col-md-3 col-6">
                                            <div style={{ background: card.bg, borderRadius: '14px', padding: '16px', display: 'flex', alignItems: 'center', gap: '12px', border: `1px solid ${card.color}22` }}>
                                                <div style={{ color: card.color, background: 'white', borderRadius: '10px', padding: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>{card.icon}</div>
                                                <div>
                                                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{card.label}</div>
                                                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: card.color }}>{card.value}</div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Inner Tabs */}
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', background: 'rgba(0,0,0,0.04)', borderRadius: '10px', padding: '4px', width: 'fit-content' }}>
                                    {['Credits', 'Deposits'].map(subTab => (
                                        <button key={subTab} onClick={() => setCreditInnerTab(subTab)} style={{ padding: '7px 20px', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '13px', cursor: 'pointer', background: creditInnerTab === subTab ? 'white' : 'transparent', color: creditInnerTab === subTab ? 'var(--odoo-primary)' : '#64748b', boxShadow: creditInnerTab === subTab ? '0 2px 8px rgba(0,0,0,0.08)' : 'none', transition: 'all 0.2s' }}>
                                            {subTab === 'Credits' && <CreditCard size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                            {subTab === 'Deposits' && <Building2 size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                            {t(subTab, subTab)}
                                        </button>
                                    ))}
                                </div>

                                {/* Credits Inner Tab */}
                                <div style={{ display: creditInnerTab === 'Credits' ? 'block' : 'none' }}>
                                    <table ref={creditTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                        <thead>
                                            <tr>
                                                <th>CRD ID</th>
                                                <th>Sale ID</th>
                                                <th>Customer</th>
                                                <th>Total</th>
                                                <th>Paid</th>
                                                <th>Remaining</th>
                                                <th>Status</th>
                                                <th>Date</th>
                                            </tr>
                                        </thead>
                                        <tbody></tbody>
                                    </table>
                                </div>

                                {/* Deposits Inner Tab */}
                                <div style={{ display: creditInnerTab === 'Deposits' ? 'block' : 'none' }}>
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
                                        {canAdd && (
                                            <button className="btn-modern btn-primary" style={{ fontSize: '13px' }} onClick={() => setShowAddSaleDepositModal(true)}>
                                                <Plus size={14} /> Add Sale Deposit
                                            </button>
                                        )}
                                    </div>
                                    <table ref={depositTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                        <thead>
                                            <tr>
                                                <th>SDP ID</th>
                                                <th>Sale ID</th>
                                                <th>Customer</th>
                                                <th>Amount</th>
                                                <th>Method/Bank</th>
                                                <th>Ref #</th>
                                                <th>Date</th>
                                                <th>Applied To</th>
                                            </tr>
                                        </thead>
                                        <tbody></tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* ─── CUSTOMER REQUESTS / DEMAND INQUIRIES TAB (ZERO STOCK IMPACT) ─── */}
                        {hasTabPermission(user, 'sales', 'Customer Requests') && activeTab === 'Customer Requests' && (
                            <div>
                                <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                                    <div>
                                        <h4 style={{ margin: 0, fontWeight: 800, fontSize: '1.1rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <Sparkles size={18} color="#f59e0b" />
                                            {t('Customer Requests', 'Customer Requests & Out-of-Stock Demand')}
                                        </h4>
                                        <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                                            {t('requests.subtitle', 'Log customer item inquiries and unfulfilled demand with zero impact on bin cards or inventory stock.')}
                                        </p>
                                    </div>
                                    <button
                                        className="btn-modern btn-primary"
                                        onClick={() => {
                                            resetRequestForm();
                                            setShowRequestModal(true);
                                        }}
                                        style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Plus size={15} /> {t('Record Request', 'New Customer Request')}
                                    </button>
                                </div>

                                <table ref={requestTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>{t('requests.reqId', 'Req ID')}</th>
                                            <th>{t('requests.customerContact', 'Customer / Contact')}</th>
                                            <th>{t('requests.itemsSummary', 'Items Summary')}</th>
                                            <th>{t('requests.totalValue', 'Total Value')}</th>
                                            <th>{t('requests.priority', 'Priority')}</th>
                                            <th>{t('requests.status', 'Status')}</th>
                                            <th>{t('requests.remarkNotes', 'Remark / Notes')}</th>
                                            <th>{t('requests.date', 'Date')}</th>
                                            <th>{t('requests.loggedBy', 'Logged By')}</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>
                        )}
                    </div>


                    {/* NEW SALE MODAL - PREMIUM RE-ALIGNMENT */}
                    {showSaleModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '1000px', width: '95%', border: 'none' }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ background: 'var(--odoo-primary-lt)', padding: '12px', borderRadius: '14px', color: 'var(--odoo-primary)' }}>
                                            <ShoppingCart size={24} />
                                        </div>
                                        <div>
                                            <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditing ? 'Edit Sale' : 'New Sale Transaction'}</h3>
                                            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Fill in the details below to generate a tax invoice</p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => { setShowSaleModal(false); setIsEditing(false); resetSaleForm(); }}><X size={20} /></button>
                                </div>

                                <form onSubmit={handleSaveSale} className="modern-form" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
                                    <div className="modal-body-scroll p-4">
                                        {/* SECTION 1: TRANSACTION HEADER */}
                                        <div className="premium-section-title">
                                            <User size={18} color="var(--odoo-primary)" />
                                            <h5>Customer & Logistics</h5>
                                        </div>

                                        <div className="row g-4 mb-5">
                                            <div className="col-md-3">
                                                <label className="premium-label">Reference / ID</label>
                                                <input className="modern-input" value={saleFormData.TranId} onChange={e => setSaleFormData({ ...saleFormData, TranId: e.target.value })} placeholder="SO-001 / DEL-001" disabled={isFromStandaloneDelivery} />
                                                {isFromStandaloneDelivery && (
                                                    <div style={{ fontSize: '10px', color: '#3b82f6', marginTop: '6px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                        <Truck size={10} /> Linked to Delivery
                                                    </div>
                                                )}
                                            </div>
                                            <div className="col-md-5">
                                                <label className="premium-label">Customer Name</label>
                                                <SearchableSelect
                                                    options={customers.map(formatCustomerOption)}
                                                    value={saleFormData.CustomerId}
                                                    onChange={val => setSaleFormData({ ...saleFormData, CustomerId: val })}
                                                    placeholder="Choose Customer..."
                                                />
                                            </div>
                                            <div className="col-md-4">
                                                <label className="premium-label">Billing Date</label>
                                                <input type="date" className="modern-input" value={saleFormData.Date} onChange={e => setSaleFormData({ ...saleFormData, Date: e.target.value })} />
                                            </div>

                                            <div className="col-md-6">
                                                <label className="premium-label">Machine FS Number</label>
                                                <input className="modern-input" value={saleFormData.FsNumber} onChange={e => setSaleFormData({ ...saleFormData, FsNumber: e.target.value })} placeholder="Enter FS #" />
                                            </div>
                                            <div className="col-md-6">
                                                <label className="premium-label">Internal Reference</label>
                                                <input className="modern-input" value={saleFormData.RefNumber} onChange={e => setSaleFormData({ ...saleFormData, RefNumber: e.target.value })} placeholder="PO # / Dept" />
                                            </div>
                                        </div>


                                        {/* SECTION 2: LINE ITEMS */}
                                        <div className="premium-section-title">
                                            <CreditCard size={18} color="var(--odoo-primary)" />
                                            <h5>Line Items</h5>
                                        </div>

                                        <div className="table-responsive mb-4" style={{ borderRadius: '16px', border: '1px solid #f1f5f9', background: '#fff' }}>
                                            <table className="table table-borderless mb-0">
                                                <thead>
                                                    <tr style={{ background: '#f8fafc' }}>
                                                        <th style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Item Description</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Qty</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Disc %</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Orig Price</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Net Price</th>
                                                        <th className="text-end" style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Subtotal</th>
                                                        <th style={{ width: '50px' }}></th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {saleFormData.items.map((item, index) => (
                                                        <tr key={index} className="premium-item-row align-middle" style={{ borderBottom: '1px solid #f8fafc' }}>
                                                            <td style={{ padding: '12px 20px' }}>
                                                                <SearchableSelect
                                                                    options={items.map(i => ({ value: i.id, label: `${i.description}${i.isService ? ' (Service)' : ''}` }))}
                                                                    value={item.ItemId}
                                                                    onChange={val => handleItemChange(index, 'ItemId', val)}
                                                                    placeholder="Select Item"
                                                                />
                                                                {item.ItemId && (() => {
                                                                    const isSourced = isFromStandaloneDelivery || Boolean(fromServiceOrderId) || Boolean(saleFormData.TranId && (saleFormData.TranId.startsWith('ORD-') || saleFormData.TranId.startsWith('PRF-') || saleFormData.TranId.startsWith('SO-') || saleFormData.TranId.startsWith('DEL-')));
                                                                    const effAvail = getEffectiveAvailable(item.ItemId);
                                                                    const isOverStock = !isSourced && !item.isService && parseFloat(item.Quantity || 0) > effAvail + 1e-6;
                                                                    return (
                                                                        <div className="mt-2 d-flex gap-2">
                                                                            <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: isOverStock ? '#fff1f2' : '#f0fdf4', color: isOverStock ? '#e11d48' : '#16a34a' }}>
                                                                                Avail: {formatQty(effAvail)}{isSourced ? ' (Allocated)' : (isEditing && originalEditQtys[String(item.ItemId)] ? ` (incl. ${formatQty(originalEditQtys[String(item.ItemId)])} on this sale)` : '')}
                                                                            </span>
                                                                            {item.isService && <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: '#f5f3ff', color: '#7c3aed' }}>SERVICE</span>}
                                                                        </div>
                                                                    );
                                                                })()}
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input type="number" step="any" min="0.01" className="modern-input text-center fw-bold" value={item.Quantity} onChange={e => handleItemChange(index, 'Quantity', e.target.value)} required />
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input type="number" step="any" min="0" className="modern-input text-center" value={item.Discount} onChange={e => handleItemChange(index, 'Discount', e.target.value)} />
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input type="number" step="any" min="0" className="modern-input text-center" value={item.Price} onChange={e => handleItemChange(index, 'Price', e.target.value)} required />
                                                            </td>
                                                            <td className="text-center fw-bold" style={{ padding: '12px 10px', color: 'var(--odoo-primary)', fontSize: '0.9rem' }}>
                                                                {formatNumber(item.Price - (item.Price * ((item.Discount || 0) / 100)))}
                                                            </td>
                                                            <td className="text-end fw-bold" style={{ padding: '12px 20px', color: '#1e293b', fontSize: '1rem' }}>
                                                                {formatNumber(item.TotalPrice)}
                                                                <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 600 }}>VAT: {formatNumber(item.VAT)}</div>
                                                            </td>
                                                            <td className="text-center" style={{ padding: '12px 10px' }}>
                                                                <button type="button" onClick={() => removeItemFromSale(index)} className="btn p-1 text-danger shadow-none hover-scale"><Trash size={16} /></button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                                <tfoot>
                                                    <tr>
                                                        <td colSpan="7" className="p-0">
                                                            <button type="button" className="btn w-100 border-0 py-3 text-muted fw-bold d-flex align-items-center justify-content-center gap-2" onClick={addItemToSale} style={{ background: '#fcfcfd', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
                                                                <Plus size={18} /> Add New Line
                                                            </button>
                                                        </td>
                                                    </tr>
                                                </tfoot>
                                            </table>
                                        </div>

                                        <div className="row g-4 mt-2">
                                            {/* Payment Method & Settlement Card */}
                                            <div className="col-md-5">
                                                <div className="premium-summary-card h-100" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                                    <label className="premium-label mb-3 d-flex align-items-center gap-2">
                                                        <CreditCard size={15} className="text-primary" />
                                                        Payment Method & Settlement
                                                    </label>
                                                    <div className="d-flex flex-column gap-3">
                                                        <div>
                                                            <div className="d-flex justify-content-between align-items-center mb-1">
                                                                <label className="form-label text-muted small fw-bold mb-0">
                                                                    Payment Mode {parseFloat(saleFormData.AmountPaid || 0) > 0 ? '*' : '(Optional for Credit)'}
                                                                </label>
                                                                <button 
                                                                    type="button" 
                                                                    className="btn-link text-primary border-0 bg-transparent p-0 small fw-bold" 
                                                                    style={{ fontSize: '11px', textDecoration: 'none', cursor: 'pointer' }}
                                                                    onClick={() => { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }}
                                                                >
                                                                    + Manage
                                                                </button>
                                                            </div>
                                                            <select 
                                                                className="modern-input" 
                                                                value={saleFormData.PaymentMethodId || ''} 
                                                                onChange={e => setSaleFormData({ ...saleFormData, PaymentMethodId: e.target.value })} 
                                                                required={parseFloat(saleFormData.AmountPaid || 0) > 0}
                                                            >
                                                                <option value="">{parseFloat(saleFormData.AmountPaid || 0) <= 0 ? '-- No Payment Mode (Credit Sale) --' : '-- Choose Payment Mode --'}</option>
                                                                {paymentMethods.map(pm => (
                                                                    <option key={pm.id} value={pm.id}>
                                                                        {pm.name}{pm.AccountNo ? ` (${pm.AccountNo})` : ''}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>

                                                        <div>
                                                            <label className="form-label text-muted small fw-bold mb-1">Bank Reference / Remarks</label>
                                                            <input 
                                                                className="modern-input" 
                                                                value={saleFormData.BankReferenc || ''} 
                                                                onChange={e => setSaleFormData({ ...saleFormData, BankReferenc: e.target.value })} 
                                                                placeholder="Check No / Bank Ref / Notes" 
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="form-label text-muted small fw-bold mb-1">
                                                                Amount Paid (ETB)
                                                                {(() => {
                                                                    const pm = paymentMethods.find(x => String(x.id) === String(saleFormData.PaymentMethodId));
                                                                    if (pm && (pm.name.toLowerCase().includes('deposit') || pm.name.toLowerCase().includes('wallet')) && saleFormData.CustomerId) {
                                                                        const customerBal = customerBalances.find(c => String(c.id) === String(saleFormData.CustomerId));
                                                                        return ` (Wallet Bal: ${parseFloat(customerBal?.walletBalance || 0).toLocaleString()} ETB)`;
                                                                    }
                                                                    return '';
                                                                })()}
                                                            </label>
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                min="0"
                                                                className="modern-input"
                                                                value={saleFormData.AmountPaid}
                                                                onChange={e => setSaleFormData({ ...saleFormData, AmountPaid: e.target.value === '' ? 0 : parseFloat(e.target.value) })}
                                                                placeholder="0"
                                                            />
                                                            <div style={{ fontSize: '11px', marginTop: '6px', fontWeight: 'bold' }}>
                                                                {(() => {
                                                                    const total = parseFloat(saleFormData.TotalPrice) || 0;
                                                                    const paid = parseFloat(saleFormData.AmountPaid) || 0;
                                                                    if (paid < total) {
                                                                        return <span style={{ color: '#ef4444' }}>⚠️ Remaining {(total - paid).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB will be recorded as Credit.</span>;
                                                                    } else if (paid > total) {
                                                                        return <span style={{ color: '#10b981' }}>🌱 Excess {(paid - total).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB will be added to Customer Wallet.</span>;
                                                                    } else {
                                                                        return <span style={{ color: '#64748b' }}>✅ Paid in full.</span>;
                                                                    }
                                                                })()}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="col-md-7">
                                                <div className="premium-summary-card">
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">Subtotal</span>
                                                        <span className="fw-bold">{formatNumber(saleFormData.SubPric)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">VAT (Excised)</span>
                                                        <span className="fw-bold">{formatNumber(saleFormData.VAT)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between align-items-center mb-3">
                                                        <div className="d-flex align-items-center gap-2">
                                                            <input
                                                                type="checkbox"
                                                                style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                                                id="applyWH"
                                                                checked={applyWithholding}
                                                                onChange={e => {
                                                                    const newVal = e.target.checked;
                                                                    setApplyWithholding(newVal);
                                                                    updateTotals(saleFormData.items, newVal);
                                                                }}
                                                            />
                                                            <label htmlFor="applyWH" className="m-0 fw-bold text-danger" style={{ cursor: 'pointer', fontSize: '0.85rem' }}>Apply Withholding </label>
                                                        </div>
                                                        <span className="fw-bold text-danger">-{formatNumber(saleFormData.Withholding)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between pt-3 mt-2 border-top align-items-center">
                                                        <span className="fw-bolder fs-5 text-dark">Grand Total</span>
                                                        <span className="fw-900 fs-3 text-primary" style={{ letterSpacing: '-0.03em' }}>{formatNumber(saleFormData.TotalPrice)} ETB</span>
                                                    </div>
                                                    {parseFloat(saleFormData.TotalPrice) > 0 && (
                                                        <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.82rem', color: '#64748b', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                            <span className="fw-bold text-dark" style={{ fontStyle: 'normal' }}>In Words: </span>
                                                            {numberToWords(saleFormData.TotalPrice, 'ETB')}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Credit Sale Toggle */}
                                    {!isEditing && (
                                        <div style={{ margin: '0 0 4px 0', padding: '16px 20px', background: 'rgba(239,68,68,0.04)', borderRadius: '12px', border: '1px solid rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <CreditCard size={20} color="#ef4444" />
                                                <div>
                                                    <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b' }}>Mark as Credit Sale</div>
                                                    <div style={{ fontSize: '12px', color: '#64748b' }}>Customer will pay later — tracks balance and payments</div>
                                                </div>
                                            </div>
                                            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '8px' }}>
                                                <input type="checkbox" checked={markAsCredit} onChange={e => setMarkAsCredit(e.target.checked)} style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#ef4444' }} />
                                                <span style={{ fontWeight: 700, color: markAsCredit ? '#ef4444' : '#94a3b8', fontSize: '13px' }}>{markAsCredit ? 'Credit' : 'Not Credit'}</span>
                                            </label>
                                        </div>
                                    )}

                                    <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                        <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => { setShowSaleModal(false); setIsEditing(false); resetSaleForm(); setMarkAsCredit(false); }}>Cancel</button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: markAsCredit ? 'linear-gradient(135deg, #ef4444, #dc2626)' : 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none', boxShadow: '0 8px 20px var(--odoo-primary-shadow)', opacity: isSaving ? 0.65 : 1 }}>
                                            {isSaving ? 'Saving...' : isEditing ? 'Update Sale Record' : markAsCredit ? '💳 Save as Credit Sale' : 'Finalize & Save'}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {showDetailsModal && selectedSale && (
                        <div className="modal-overlay">
                            <div className="modal-content print-area" style={{ maxWidth: '850px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                                {/* Header Actions - Non-printing */}
                                <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                                    <div className="d-flex gap-2">
                                        {canEdit && (
                                            <button className="btn-modern btn-secondary" onClick={() => handleEditSale(selectedSale.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                                <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                            </button>
                                        )}
                                        {canDelete && (
                                            <button className="btn-modern btn-secondary" onClick={() => handleDeleteSale(selectedSale.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                                <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                            </button>
                                        )}
                                        <button className="btn-modern btn-primary" onClick={handlePrintInvoice} style={{ padding: '6px 14px' }}>
                                            <Printer size={14} /> Print Invoice
                                        </button>
                                        <button
                                            className="btn-modern btn-secondary"
                                            onClick={() => saveElementAsPdf(`Sales_Invoice_${selectedSale?.ID || 'doc'}.pdf`)}
                                            style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', color: '#0f172a' }}
                                        >
                                            <FileDown size={14} style={{ color: '#0ea5e9' }} /> Save as PDF
                                        </button>
                                    </div>
                                    <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowDetailsModal(false)}><X size={20} /></button>
                                </div>

                                {/* Scrollable Container */}
                                <div className="modal-body-scroll" style={{ flex: 1, overflowY: 'auto', background: 'white', padding: '40px' }}>
                                    {/* Business Branding */}
                                    <div style={{ marginBottom: '30px', textAlign: 'center' }}>
                                        {settings.document_header ? (
                                            <img src={settings.document_header} alt="Company Header" style={{ maxWidth: '400px', maxHeight: '100px', objectFit: 'contain' }} />
                                        ) : (
                                            <h2 style={{ fontWeight: 800, color: 'var(--odoo-primary)', margin: 0 }}>{settings.salesHeader || 'TAX INVOICE'}</h2>
                                        )}
                                    </div>

                                    <div className="row mb-4">
                                        <div className="col-7">
                                            <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>Bill To</h6>
                                            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>{selectedSale.customerName || 'Walk-in Customer'}</div>
                                            {selectedSale.customerTin && <div style={{ fontSize: '0.85rem', color: '#64748b' }}>TIN: {selectedSale.customerTin}</div>}
                                            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                                Invoiced By: <strong style={{ color: '#1e293b' }}>{selectedSale.userName || selectedSale.userFullName || '—'}</strong>
                                            </div>
                                            {(selectedSale.orderCreatorUserName || selectedSale.orderCreatorFullName) && (
                                                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px' }}>
                                                    Order / PRF Creator: <strong style={{ color: '#1e293b' }}>{selectedSale.orderCreatorUserName || selectedSale.orderCreatorFullName}</strong>
                                                    {selectedSale.orderCreatorFullName && selectedSale.orderCreatorUserName && selectedSale.orderCreatorFullName !== selectedSale.orderCreatorUserName && (
                                                        <span style={{ color: '#64748b' }}> ({selectedSale.orderCreatorFullName})</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <div className="col-5 text-end">
                                            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Sale Invoice #</div>
                                                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-color)', marginBottom: '4px' }}>#{selectedSale.ID}</div>

                                                {selectedSale.TranId && (
                                                    <div style={{ marginBottom: '8px' }}>
                                                        <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', fontSize: '0.65rem', fontWeight: 800, padding: '3px 8px', borderRadius: '4px' }}>Trans ID: {selectedSale.TranId}</span>
                                                    </div>
                                                )}

                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Date:</span>
                                                    <span style={{ fontWeight: 600 }}>{new Date(selectedSale.Date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                                                </div>
                                                <div className="d-flex justify-content-between" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Method:</span>
                                                    <span style={{ fontWeight: 600 }}>
                                                        {(() => {
                                                            const accNo = selectedSale.paymentMethodAccountNo || paymentMethods.find(pm => String(pm.id) === String(selectedSale.PaymentMethodId))?.AccountNo;
                                                            const pmName = selectedSale.paymentMethodName || 'N/A';
                                                            return accNo ? `${pmName} (${accNo})` : pmName;
                                                        })()}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="row mb-3">
                                        <div className="col-md-4">
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                                <Tag size={12} color="#10b981" />
                                                <span style={{ fontSize: '0.8rem' }}><strong>FS Number:</strong> {selectedSale.FsNumber || 'N/A'}</span>
                                            </div>
                                        </div>
                                        <div className="col-md-4">
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                                <FileText size={12} color="#3b82f6" />
                                                <span style={{ fontSize: '0.8rem' }}><strong>Ref Number:</strong> {selectedSale.RefNumber || 'N/A'}</span>
                                            </div>
                                        </div>
                                        {selectedSale.BankReferenc && (
                                            <div className="col-md-4 text-end">
                                                <div style={{ fontSize: '0.8rem' }}><strong>Bank Ref:</strong> {selectedSale.BankReferenc}</div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="table-responsive">
                                        <table className="table" style={{ borderCollapse: 'separate', borderSpacing: '0 4px', fontSize: '0.9rem' }}>
                                            <thead>
                                                <tr style={{ background: '#f8fafc' }}>
                                                    <th style={{ border: 'none', borderRadius: '6px 0 0 6px', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Item Description</th>
                                                    <th className="text-center" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Qty</th>
                                                    <th className="text-end" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Unit Price</th>
                                                    <th className="text-end" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>VAT</th>
                                                    <th className="text-end" style={{ border: 'none', borderRadius: '0 6px 6px 0', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Total</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {selectedSale.items.map((item, idx) => (
                                                    <tr key={idx} style={{ background: '#ffffff' }}>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
                                                            <div style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.85rem' }}>{item.itemDescription}</div>
                                                            {!!item.isService && <span style={{ fontSize: '0.6rem', background: '#eff6ff', color: '#3b82f6', padding: '1px 5px', borderRadius: '3px', fontWeight: 700, textTransform: 'uppercase', marginTop: '2px', display: 'inline-block' }}>Service</span>}
                                                        </td>
                                                        <td className="text-center" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 500 }}>{item.Quantity}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>{formatNumber(item.Price - (item.Price * ((item.Discount || 0) / 100)))}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>{formatNumber(item.VAT)}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#1e293b' }}>{formatNumber(item.TotalPrice)}</td>
                                                    </tr>
                                                ))}
                                                {/* Pad table to minimum 4 rows */}
                                                {selectedSale.items && selectedSale.items.length < 4 && Array.from({ length: 4 - selectedSale.items.length }).map((_, idx) => (
                                                    <tr key={`empty-${idx}`} style={{ background: '#ffffff' }}>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className="row mt-4">
                                        <div className="col-7">
                                            <div style={{ display: 'inline-block', background: 'white', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                                <QRCodeCanvas value={`SALE_${selectedSale.ID}`} size={60} level="H" />
                                                <div style={{ fontSize: '0.55rem', textAlign: 'center', marginTop: '6px', color: '#94a3b8', fontWeight: 600 }}>VERIFY</div>
                                            </div>
                                            <div style={{ marginTop: '16px', fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                                Thank you for your business!
                                            </div>
                                        </div>
                                        <div className="col-5">
                                            <div style={{ borderTop: '2px solid #f1f5f9', paddingTop: '12px' }}>
                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b', fontWeight: 500 }}>Subtotal</span>
                                                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedSale.SubPric)} ETB</span>
                                                </div>
                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b', fontWeight: 500 }}>VAT (15%)</span>
                                                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedSale.VAT)} ETB</span>
                                                </div>
                                                {parseFloat(selectedSale.Withholding) > 0 && (
                                                    <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                        <span style={{ color: '#ef4444', fontWeight: 500 }}>Withholding</span>
                                                        <span style={{ fontWeight: 600, color: '#ef4444' }}>- {formatNumber(selectedSale.Withholding)} ETB</span>
                                                    </div>
                                                )}
                                                <div className="d-flex justify-content-between mt-2 pt-2 border-top" style={{ color: 'var(--accent-color)', fontSize: '1.25rem' }}>
                                                    <span style={{ fontWeight: 800 }}>TOTAL</span>
                                                    <span style={{ fontWeight: 800 }}>{formatNumber(selectedSale.TotalPrice)} ETB</span>
                                                </div>
                                                <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.8rem', color: '#475569', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                    <span style={{ fontWeight: 700, fontStyle: 'normal', color: '#1e293b' }}>In Words: </span>
                                                    {numberToWords(selectedSale.TotalPrice, 'ETB')}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                        </div>
                    )}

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
                    {showOrderModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '1000px', width: '95%', border: 'none' }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ background: 'rgba(59, 130, 246, 0.1)', padding: '12px', borderRadius: '14px', color: '#3b82f6' }}>
                                            <ClipboardList size={24} />
                                        </div>
                                        <div>
                                            <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditing ? 'Edit Sales Order' : 'New Sales Order'}</h3>
                                            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Create a formal order for customer fulfillment</p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => { setShowOrderModal(false); setIsEditing(false); resetOrderForm(); }}><X size={20} /></button>
                                </div>

                                <form onSubmit={handleSaveOrder} className="modern-form" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
                                    <div className="modal-body-scroll p-4">
                                        <div className="premium-section-title">
                                            <User size={18} color="#3b82f6" />
                                            <h5>Order Information</h5>
                                        </div>

                                        <div className="row g-4 mb-5">
                                            <div className="col-md-6">
                                                <label className="premium-label">Select Customer</label>
                                                <SearchableSelect
                                                    options={customers.map(formatCustomerOption)}
                                                    value={orderFormData.CustomerId}
                                                    onChange={val => setOrderFormData({ ...orderFormData, CustomerId: val })}
                                                    placeholder="Choose Customer..."
                                                />
                                            </div>
                                            <div className="col-md-6">
                                                <label className="premium-label">Order Date</label>
                                                <input type="date" className="modern-input" value={orderFormData.Date} onChange={e => setOrderFormData({ ...orderFormData, Date: e.target.value })} />
                                            </div>
                                        </div>

                                        <div className="premium-section-title">
                                            <CreditCard size={18} color="#3b82f6" />
                                            <h5>Line Items</h5>
                                        </div>

                                        <div className="table-responsive mb-4" style={{ borderRadius: '16px', border: '1px solid #f1f5f9', background: '#fff' }}>
                                            <table className="table table-borderless mb-0">
                                                <thead>
                                                    <tr style={{ background: '#f8fafc' }}>
                                                        <th style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Item Description</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Qty</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Disc %</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Orig Price</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Net Price</th>
                                                        <th className="text-end" style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Line Total</th>
                                                        <th style={{ width: '50px' }}></th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {orderFormData.items.map((item, index) => (
                                                        <tr key={index} className="premium-item-row align-middle" style={{ borderBottom: '1px solid #f8fafc' }}>
                                                            <td style={{ padding: '12px 20px' }}>
                                                                <SearchableSelect
                                                                    options={items.map(i => ({ value: i.id, label: `${i.description}${i.isService ? ' (Service)' : ''}` }))}
                                                                    value={item.ItemId}
                                                                    onChange={val => handleOrderItemChange(index, 'ItemId', val)}
                                                                    placeholder="Select Item"
                                                                />
                                                                {item.ItemId && (
                                                                    <div className="mt-2 d-flex gap-2">
                                                                        <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: item.Quantity > (onHandQuantities[item.ItemId] || 0) && !item.isService ? '#fff1f2' : '#f0fdf4', color: item.Quantity > (onHandQuantities[item.ItemId] || 0) && !item.isService ? '#e11d48' : '#16a34a' }}>
                                                                            Avail: {formatQty(onHandQuantities[item.ItemId] || 0)}
                                                                        </span>
                                                                        {item.isService && <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: '#f5f3ff', color: '#7c3aed' }}>SERVICE</span>}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input type="number" step="any" min="0.01" className="modern-input text-center fw-bold" value={item.Quantity} onChange={e => handleOrderItemChange(index, 'Quantity', e.target.value)} required />
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input type="number" step="any" min="0" className="modern-input text-center" value={item.Discount} onChange={e => handleOrderItemChange(index, 'Discount', e.target.value)} />
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input type="number" step="any" min="0" className="modern-input text-center" value={item.Price} onChange={e => handleOrderItemChange(index, 'Price', e.target.value)} required />
                                                            </td>
                                                            <td className="text-center fw-bold" style={{ padding: '12px 10px', color: 'var(--odoo-primary)', fontSize: '0.9rem' }}>
                                                                {formatNumber(item.Price - (item.Price * ((item.Discount || 0) / 100)))}
                                                            </td>
                                                            <td className="text-end fw-bold" style={{ padding: '12px 20px', color: '#1e293b', fontSize: '1rem' }}>
                                                                {formatNumber(item.TotalPrice)}
                                                                <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 600 }}>VAT: {formatNumber(item.VAT)}</div>
                                                            </td>
                                                            <td className="text-center" style={{ padding: '12px 10px' }}>
                                                                <button type="button" onClick={() => removeItemFromOrder(index)} className="btn p-1 text-danger shadow-none hover-scale"><Trash size={16} /></button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                                <tfoot>
                                                    <tr>
                                                        <td colSpan="7" className="p-0">
                                                            <button type="button" className="btn w-100 border-0 py-3 text-muted fw-bold d-flex align-items-center justify-content-center gap-2" onClick={addItemToOrder} style={{ background: '#fcfcfd', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
                                                                <Plus size={18} /> Add New Line
                                                            </button>
                                                        </td>
                                                    </tr>
                                                </tfoot>
                                            </table>
                                        </div>

                                        <div className="row g-4 mt-2">
                                            <div className="col-md-6 offset-md-6">
                                                <div className="premium-summary-card">
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">Subtotal</span>
                                                        <span className="fw-bold">{formatNumber(orderFormData.SubPric)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">VAT (Excised)</span>
                                                        <span className="fw-bold">{formatNumber(orderFormData.VAT)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between pt-3 mt-2 border-top align-items-center">
                                                        <span className="fw-bolder fs-5 text-dark">Grand Total</span>
                                                        <span className="fw-900 fs-3 text-primary" style={{ letterSpacing: '-0.03em' }}>{formatNumber(orderFormData.TotalPrice)} ETB</span>
                                                    </div>
                                                    {parseFloat(orderFormData.TotalPrice) > 0 && (
                                                        <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.82rem', color: '#64748b', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                            <span className="fw-bold text-dark" style={{ fontStyle: 'normal' }}>In Words: </span>
                                                            {numberToWords(orderFormData.TotalPrice, 'ETB')}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                        <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => { setShowOrderModal(false); setIsEditing(false); resetOrderForm(); }}>Cancel</button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none', boxShadow: '0 8px 20px var(--odoo-primary-shadow)', opacity: isSaving ? 0.65 : 1 }}>
                                            {isSaving ? 'Saving...' : (isEditing ? 'Update Order' : 'Create Sales Order')}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* ORDER DETAILS MODAL */}
                    {showOrderDetailsModal && selectedOrder && (
                        <div className="modal-overlay">
                            <div className="modal-content print-area" style={{ maxWidth: '850px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                                {/* Header Actions - Non-printing */}
                                <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                                    <div className="d-flex gap-2">
                                        {canEdit && (
                                            <button className="btn-modern btn-secondary" onClick={() => handleEditOrder(selectedOrder.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                                <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                            </button>
                                        )}
                                        {canDelete && (
                                            <button className="btn-modern btn-secondary" onClick={() => handleDeleteOrder(selectedOrder.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                                <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                            </button>
                                        )}
                                        <button className="btn-modern btn-primary" onClick={handlePrintInvoice} style={{ padding: '6px 14px' }}>
                                            <Printer size={14} /> Print Order
                                        </button>
                                    </div>
                                    <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowOrderDetailsModal(false)}><X size={20} /></button>
                                </div>

                                {/* Scrollable Container */}
                                <div className="modal-body-scroll" style={{ flex: 1, overflowY: 'auto', background: 'white', padding: '40px' }}>
                                    {/* Business Branding */}
                                    <div style={{ marginBottom: '30px', textAlign: 'center' }}>
                                        {settings.document_header ? (
                                            <img src={settings.document_header} alt="Company Header" style={{ maxWidth: '400px', maxHeight: '100px', objectFit: 'contain' }} />
                                        ) : (
                                            <h2 style={{ fontWeight: 800, color: 'var(--odoo-primary)', margin: 0 }}>{settings.orderHeader || 'SALES ORDER'}</h2>
                                        )}
                                    </div>

                                    <div className="row mb-4">
                                        <div className="col-7">
                                            <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>Customer Details</h6>
                                            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>{selectedOrder.customerName || 'Standard Customer'}</div>
                                            {selectedOrder.customerTin && <div style={{ fontSize: '0.85rem', color: '#64748b' }}>TIN: {selectedOrder.customerTin}</div>}
                                            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                                Registered User: {selectedOrder.userName || 'System'}
                                            </div>
                                        </div>
                                        <div className="col-5 text-end">
                                            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Sales Order #</div>
                                                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-color)', marginBottom: '4px' }}>#{selectedOrder.ID}</div>

                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Date:</span>
                                                    <span style={{ fontWeight: 600 }}>{new Date(selectedOrder.Date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                                                </div>
                                                <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Status:</span>
                                                    <span className="badge" style={{ background: getStatusColor(selectedOrder.Status) + '20', color: getStatusColor(selectedOrder.Status), padding: '4px 10px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 800 }}>
                                                        {selectedOrder.Status || 'Pending'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Line Items Table */}
                                    <div className="table-responsive">
                                        <table className="table" style={{ borderCollapse: 'separate', borderSpacing: '0 4px', fontSize: '0.9rem' }}>
                                            <thead>
                                                <tr style={{ background: '#f8fafc' }}>
                                                    <th style={{ border: 'none', borderRadius: '6px 0 0 6px', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Item Description</th>
                                                    <th className="text-center" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Qty</th>
                                                    <th className="text-end" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Unit Price</th>
                                                    <th className="text-end" style={{ border: 'none', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>VAT</th>
                                                    <th className="text-end" style={{ border: 'none', borderRadius: '0 6px 6px 0', padding: '8px 12px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Total</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {selectedOrder.items && selectedOrder.items.map((item, idx) => (
                                                    <tr key={idx} style={{ background: '#ffffff' }}>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
                                                            <div style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.85rem' }}>{item.itemDescription}</div>
                                                            {!!item.isService && <span style={{ fontSize: '0.6rem', background: '#eff6ff', color: '#3b82f6', padding: '1px 5px', borderRadius: '3px', fontWeight: 700, textTransform: 'uppercase', marginTop: '2px', display: 'inline-block' }}>Service</span>}
                                                        </td>
                                                        <td className="text-center" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 500 }}>{item.Quantity}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>{formatNumber(item.Price - (item.Price * ((item.Discount || 0) / 100)))}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>{formatNumber(item.VAT)}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#1e293b' }}>{formatNumber(item.TotalPrice)}</td>
                                                    </tr>
                                                ))}
                                                {/* Pad table to minimum 4 rows */}
                                                {selectedOrder.items && selectedOrder.items.length < 4 && Array.from({ length: 4 - selectedOrder.items.length }).map((_, idx) => (
                                                    <tr key={`empty-order-${idx}`} style={{ background: '#ffffff' }}>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Workflow Controls (No-Print) */}
                                    <div className="no-print my-4 p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                                            <div>
                                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Update Order Status</span>
                                                <div className="status-btn-group mt-1">
                                                    {[
                                                        { label: 'Pending', icon: <Clock size={14} />, status: 'Pending', class: 'pending' },
                                                        { label: 'Confirmed', icon: <CheckCircle size={14} />, status: 'Confirmed', class: 'confirmed' },
                                                        { label: 'Cancelled', icon: <XCircle size={14} />, status: 'Cancelled', class: 'cancelled' }
                                                    ].map(st => {
                                                        const isCurrent = (selectedOrder.Status || 'Pending') === st.status;
                                                        const isConfirmed = selectedOrder.Status === 'Confirmed';
                                                        const isCancelled = selectedOrder.Status === 'Cancelled';
                                                        const isCompleted = selectedOrder.Status === 'Completed';
                                                        let isDisabled = (isCancelled || isCompleted) || (isConfirmed && (st.status === 'Cancelled' || st.status === 'Pending')) || (isConfirmed && st.status === 'Confirmed');

                                                        return (
                                                            <button
                                                                key={st.status}
                                                                className={`status-toggle-btn ${isCurrent ? `active ${st.class}` : ''}`}
                                                                disabled={(isDisabled && !isCurrent) || !canEdit}
                                                                onClick={() => !isDisabled && canEdit && handleStatusUpdate(selectedOrder.ID, st.status)}
                                                            >
                                                                {st.icon} {st.label}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                            {selectedOrder.Status?.toLowerCase() === 'confirmed' && canAdd && (
                                                <button className="btn-modern btn-primary py-2 px-4 shadow-sm" onClick={() => convertOrderToSale(selectedOrder)}>
                                                    Finalize as Sale
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Footer Section */}
                                    <div className="row mt-4">
                                        <div className="col-7">
                                            <div style={{ display: 'inline-block', background: 'white', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                                <QRCodeCanvas value={`ORDER_${selectedOrder.ID}`} size={60} level="H" />
                                                <div style={{ fontSize: '0.55rem', textAlign: 'center', marginTop: '6px', color: '#94a3b8', fontWeight: 600 }}>VERIFY</div>
                                            </div>
                                            <div style={{ marginTop: '16px', fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                                Thank you for your business!
                                            </div>
                                        </div>
                                        <div className="col-5">
                                            <div style={{ borderTop: '2px solid #f1f5f9', paddingTop: '12px' }}>
                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b', fontWeight: 500 }}>Subtotal</span>
                                                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedOrder.SubPric)} ETB</span>
                                                </div>
                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b', fontWeight: 500 }}>VAT (15%)</span>
                                                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedOrder.VAT)} ETB</span>
                                                </div>
                                                <div className="d-flex justify-content-between mt-2 pt-2 border-top" style={{ color: 'var(--accent-color)', fontSize: '1.25rem' }}>
                                                    <span style={{ fontWeight: 800 }}>TOTAL</span>
                                                    <span style={{ fontWeight: 800 }}>{formatNumber(selectedOrder.TotalPrice)} ETB</span>
                                                </div>
                                                <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.8rem', color: '#475569', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                    <span style={{ fontWeight: 700, fontStyle: 'normal', color: '#1e293b' }}>In Words: </span>
                                                    {numberToWords(selectedOrder.TotalPrice, 'ETB')}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* NEW PROFORMA MODAL */}
                    {showProformaModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '1000px', width: '95%', border: 'none' }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '12px', borderRadius: '14px', color: '#10b981' }}>
                                            <FileText size={24} />
                                        </div>
                                        <div>
                                            <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditing ? 'Edit Proforma / Reservation' : 'New Proforma / Reservation'}</h3>
                                            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Generate quotes or secure inventory for future purchase</p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => { setShowProformaModal(false); setIsEditing(false); resetProformaForm(); }}><X size={20} /></button>
                                </div>

                                <form onSubmit={handleSaveProforma} className="modern-form" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
                                    <div className="modal-body-scroll p-4">
                                        <div className="premium-section-title">
                                            <Settings2 size={18} color="#10b981" />
                                            <h5>Document Configuration</h5>
                                        </div>

                                        <div className="row g-4 mb-5">
                                            <div className="col-md-3">
                                                <label className="premium-label">Document Type</label>
                                                <select className="modern-input" value={proformaFormData.Type} onChange={e => setProformaFormData({ ...proformaFormData, Type: e.target.value })} required>
                                                    <option value="Proforma">Proforma</option>
                                                    <option value="Reservation">Reservation</option>
                                                </select>
                                            </div>
                                            <div className="col-md-5">
                                                <label className="premium-label">Select Customer</label>
                                                <SearchableSelect
                                                    options={customers.map(formatCustomerOption)}
                                                    value={proformaFormData.CustomerId}
                                                    onChange={val => setProformaFormData({ ...proformaFormData, CustomerId: val })}
                                                    placeholder="Choose Customer..."
                                                />
                                            </div>
                                            <div className="col-md-2">
                                                <label className="premium-label">Issue Date</label>
                                                <input type="date" className="modern-input" value={proformaFormData.Date} onChange={e => setProformaFormData({ ...proformaFormData, Date: e.target.value })} />
                                            </div>
                                            <div className="col-md-2">
                                                <label className="premium-label">Expiry Date</label>
                                                <input type="date" className="modern-input" value={proformaFormData.ExpirationDate} onChange={e => setProformaFormData({ ...proformaFormData, ExpirationDate: e.target.value })} required />
                                            </div>
                                        </div>

                                        <div className="premium-section-title">
                                            <Box size={18} color="#10b981" />
                                            <h5>Line Items</h5>
                                        </div>

                                        <div className="table-responsive mb-4" style={{ borderRadius: '16px', border: '1px solid #f1f5f9', background: '#fff' }}>
                                            <table className="table table-borderless mb-0">
                                                <thead>
                                                    <tr style={{ background: '#f8fafc' }}>
                                                        <th style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Item Description</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Qty</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Disc %</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Orig Price</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Net Price</th>
                                                        <th className="text-end" style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Line Total</th>
                                                        <th style={{ width: '50px' }}></th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {proformaFormData.items.map((item, index) => {
                                                        const selectedItemObj = items.find(i => i.id === item.ItemId);
                                                        return (
                                                            <tr key={index} className="premium-item-row align-middle" style={{ borderBottom: '1px solid #f8fafc' }}>
                                                                <td style={{ padding: '12px 20px' }}>
                                                                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                                                        {selectedItemObj && selectedItemObj.image && (
                                                                            <img src={selectedItemObj.image} alt="Thumb" style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#fff', flexShrink: 0 }} />
                                                                        )}
                                                                        <div style={{ flex: 1 }}>
                                                                            <SearchableSelect
                                                                                options={items.map(i => ({ value: i.id, label: `${i.description}${i.isService ? ' (Service)' : ''}` }))}
                                                                                value={item.ItemId}
                                                                                onChange={val => handleProformaItemChange(index, 'ItemId', val)}
                                                                                placeholder="Select Item"
                                                                            />
                                                                            {item.ItemId && (
                                                                                <div className="mt-2 d-flex gap-2">
                                                                                    <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: item.Quantity > (onHandQuantities[item.ItemId] || 0) ? '#fff1f2' : '#f0fdf4', color: item.Quantity > (onHandQuantities[item.ItemId] || 0) ? '#e11d48' : '#16a34a' }}>
                                                                                        Avail: {formatQty(onHandQuantities[item.ItemId] || 0)}
                                                                                    </span>
                                                                                    {item.isService && <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: '#f5f3ff', color: '#7c3aed' }}>SERVICE</span>}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                <td style={{ padding: '12px 10px' }}>
                                                                    <input type="number" step="any" min="0.01" className="modern-input text-center fw-bold" value={item.Quantity} onChange={e => handleProformaItemChange(index, 'Quantity', e.target.value)} required />
                                                                </td>
                                                                <td style={{ padding: '12px 10px' }}>
                                                                    <input type="number" step="any" min="0" className="modern-input text-center" value={item.Discount} onChange={e => handleProformaItemChange(index, 'Discount', e.target.value)} />
                                                                </td>
                                                                <td style={{ padding: '12px 10px' }}>
                                                                    <input type="number" step="any" min="0" className="modern-input text-center" value={item.Price} onChange={e => handleProformaItemChange(index, 'Price', e.target.value)} required />
                                                                </td>
                                                                <td className="text-center fw-bold" style={{ padding: '12px 10px', color: 'var(--odoo-primary)', fontSize: '0.9rem' }}>
                                                                    {formatNumber(item.Price - (item.Price * ((item.Discount || 0) / 100)))}
                                                                </td>
                                                                <td className="text-end fw-bold" style={{ padding: '12px 20px', color: '#1e293b', fontSize: '1rem' }}>
                                                                    {formatNumber(item.TotalPrice)}
                                                                    <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 600 }}>VAT: {formatNumber(item.VAT)}</div>
                                                                </td>
                                                                <td className="text-center" style={{ padding: '12px 10px' }}>
                                                                    <button type="button" onClick={() => removeItemFromProforma(index)} className="btn p-1 text-danger shadow-none hover-scale"><Trash size={16} /></button>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                                <tfoot>
                                                    <tr>
                                                        <td colSpan="7" className="p-0">
                                                            <button type="button" className="btn w-100 border-0 py-3 text-muted fw-bold d-flex align-items-center justify-content-center gap-2" onClick={addItemToProforma} style={{ background: '#fcfcfd', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
                                                                <Plus size={18} /> Add New Line
                                                            </button>
                                                        </td>
                                                    </tr>
                                                </tfoot>
                                            </table>
                                        </div>

                                        <div className="row g-4 mt-2">
                                            <div className="col-md-6 offset-md-6">
                                                <div className="premium-summary-card" style={{ borderColor: '#10b98120' }}>
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">Subtotal</span>
                                                        <span className="fw-bold">{formatNumber(proformaFormData.SubPric)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">VAT (Excised)</span>
                                                        <span className="fw-bold">{formatNumber(proformaFormData.VAT)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between pt-3 mt-2 border-top align-items-center">
                                                        <span className="fw-bolder fs-5 text-dark">Estimation Total</span>
                                                        <span className="fw-900 fs-3 text-success" style={{ letterSpacing: '-0.03em' }}>{formatNumber(proformaFormData.TotalPrice)} ETB</span>
                                                    </div>
                                                    {parseFloat(proformaFormData.TotalPrice) > 0 && (
                                                        <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.82rem', color: '#64748b', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                            <span className="fw-bold text-dark" style={{ fontStyle: 'normal' }}>In Words: </span>
                                                            {numberToWords(proformaFormData.TotalPrice, 'ETB')}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                        <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => { setShowProformaModal(false); setIsEditing(false); resetProformaForm(); }}>Cancel</button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', boxShadow: '0 8px 20px rgba(16, 185, 129, 0.2)', opacity: isSaving ? 0.65 : 1 }}>
                                            {isSaving ? 'Saving...' : (isEditing ? 'Update Proforma' : 'Save Proforma')}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* PROFORMA DETAILS MODAL */}
                    {showProformaDetailsModal && selectedProforma && (
                        <div className="modal-overlay">
                            <div className="modal-content print-area" style={{ maxWidth: '850px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                                {/* Header Actions - Non-printing */}
                                <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                                    <div className="d-flex gap-2">
                                        {canEdit && (
                                            <button className="btn-modern btn-secondary" onClick={() => handleEditProforma(selectedProforma.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                                <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                            </button>
                                        )}
                                        {canDelete && (
                                            <button className="btn-modern btn-secondary" onClick={() => handleDeleteProforma(selectedProforma.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                                <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                            </button>
                                        )}
                                        <button className="btn-modern btn-primary" onClick={handlePrintInvoice} style={{ padding: '6px 14px' }}>
                                            <Printer size={14} /> Print Proforma
                                        </button>
                                        <button
                                            className="btn-modern btn-secondary"
                                            onClick={handleSaveProformaPdf}
                                            disabled={savingProformaPdf}
                                            style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', color: '#0f172a' }}
                                        >
                                            <FileDown size={14} style={{ color: '#0ea5e9' }} /> {savingProformaPdf ? 'Saving PDF...' : 'Save as PDF'}
                                        </button>
                                    </div>
                                    <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowProformaDetailsModal(false)}><X size={20} /></button>
                                </div>

                                {/* Scrollable Container */}
                                <div ref={proformaPrintRef} className="modal-body-scroll" style={{ flex: 1, overflowY: 'auto', background: 'white', padding: '40px' }}>
                                    {/* Business Branding */}
                                    <div style={{ marginBottom: '30px', textAlign: 'center' }}>
                                        {settings.document_header ? (
                                            <img src={settings.document_header} alt="Company Header" style={{ maxWidth: '400px', maxHeight: '100px', objectFit: 'contain' }} />
                                        ) : (
                                            <h2 style={{ fontWeight: 800, color: 'var(--odoo-primary)', margin: 0 }}>{(settings.proformaHeader || selectedProforma.Type).toUpperCase()}</h2>
                                        )}
                                    </div>

                                    <div className="row mb-4">
                                        <div className="col-7">
                                            <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>Proforma To</h6>
                                            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>{selectedProforma.customerName || 'Standard Customer'}</div>
                                            {selectedProforma.customerTin && <div style={{ fontSize: '0.85rem', color: '#64748b' }}>TIN: {selectedProforma.customerTin}</div>}
                                            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                                Registered User: {selectedProforma.userName || 'System'}
                                            </div>
                                        </div>
                                        <div className="col-5 text-end">
                                            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>{selectedProforma.Type || 'Proforma'} #</div>
                                                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-color)', marginBottom: '4px' }}>#{selectedProforma.ID}</div>

                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Date:</span>
                                                    <span style={{ fontWeight: 600 }}>{new Date(selectedProforma.Date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                                                </div>
                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Valid Till:</span>
                                                    <span style={{ fontWeight: 600 }}>{selectedProforma.ExpirationDate ? new Date(selectedProforma.ExpirationDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A'}</span>
                                                </div>
                                                <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Status:</span>
                                                    <span className="badge" style={{ background: getStatusColor(selectedProforma.Status) + '20', color: getStatusColor(selectedProforma.Status), padding: '4px 10px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 800 }}>
                                                        {selectedProforma.Status || 'Pending'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Line Items Table */}
                                    <div className="table-responsive">
                                        <table className="table" style={{ borderCollapse: 'separate', borderSpacing: '0 4px', fontSize: '0.9rem' }}>
                                            <thead>
                                                <tr style={{ background: '#f8fafc' }}>
                                                    <th style={{ border: 'none', borderRadius: '6px 0 0 6px', padding: '7px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', width: '86px', textAlign: 'center' }}>Image</th>
                                                    <th style={{ border: 'none', padding: '7px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Category</th>
                                                    <th style={{ border: 'none', padding: '7px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Item Description</th>
                                                    <th className="text-center" style={{ border: 'none', padding: '7px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Qty</th>
                                                    <th className="text-end" style={{ border: 'none', padding: '7px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Unit Price</th>
                                                    <th className="text-end" style={{ border: 'none', padding: '7px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>VAT</th>
                                                    <th className="text-end" style={{ border: 'none', borderRadius: '0 6px 6px 0', padding: '7px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b' }}>Total</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {selectedProforma.items && selectedProforma.items.map((item, idx) => {
                                                    const catName = item.categoryName || items.find(x => String(x.id) === String(item.ItemId))?.categoryName || '-';
                                                    return (
                                                    <tr key={idx} style={{ background: '#ffffff' }}>
                                                        <td style={{ border: 'none', padding: '6px 8px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle', textAlign: 'center' }}>
                                                            {item.itemImage ? (
                                                                <img
                                                                    src={item.itemImage}
                                                                    alt={item.itemDescription || 'Item'}
                                                                    style={{
                                                                        width: '72px',
                                                                        height: '72px',
                                                                        objectFit: 'contain',
                                                                        borderRadius: '6px',
                                                                        border: '1px solid #e2e8f0',
                                                                        background: '#ffffff',
                                                                        padding: '2px',
                                                                        display: 'block',
                                                                        margin: '0 auto'
                                                                    }}
                                                                />
                                                            ) : (
                                                                <div style={{ width: '72px', height: '72px', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0', margin: '0 auto' }}></div>
                                                            )}
                                                        </td>
                                                        <td style={{ border: 'none', padding: '6px 10px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle', color: '#475569', fontWeight: 600, fontSize: '0.82rem' }}>
                                                            {catName}
                                                        </td>
                                                        <td style={{ border: 'none', padding: '6px 10px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' }}>
                                                            <div style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.88rem' }}>{item.itemDescription}</div>
                                                            {!!item.isService && <span style={{ fontSize: '0.6rem', background: '#eff6ff', color: '#3b82f6', padding: '1px 5px', borderRadius: '3px', fontWeight: 700, textTransform: 'uppercase', marginTop: '2px', display: 'inline-block' }}>Service</span>}
                                                        </td>
                                                        <td className="text-center" style={{ border: 'none', padding: '6px 10px', borderBottom: '1px solid #f1f5f9', fontWeight: 600, verticalAlign: 'middle' }}>{item.Quantity}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '6px 10px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' }}>{formatNumber(item.Price - (item.Price * ((item.Discount || 0) / 100)))}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '6px 10px', borderBottom: '1px solid #f1f5f9', color: '#64748b', verticalAlign: 'middle' }}>{formatNumber(item.VAT)}</td>
                                                        <td className="text-end" style={{ border: 'none', padding: '6px 10px', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#1e293b', verticalAlign: 'middle' }}>{formatNumber(item.TotalPrice)}</td>
                                                    </tr>
                                                    );
                                                })}
                                                {/* Pad table with clean blank space when only a few items */}
                                                {selectedProforma.items && selectedProforma.items.length < 6 && Array.from({ length: 6 - selectedProforma.items.length }).map((_, idx) => (
                                                    <tr key={`empty-proforma-${idx}`} style={{ background: '#ffffff', height: '52px' }}>
                                                        <td style={{ border: 'none', padding: '14px 10px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '14px 10px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '14px 10px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '14px 10px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '14px 10px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '14px 10px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                        <td style={{ border: 'none', padding: '14px 10px', borderBottom: '1px solid #f1f5f9' }}>&nbsp;</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Workflow Controls (No-Print) */}
                                    <div className="no-print my-4 p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                                            <div>
                                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Workflow Authority</span>
                                                <div className="status-btn-group mt-1">
                                                    {[
                                                        { label: 'Pending', icon: <Clock size={14} />, status: 'Pending', class: 'pending' },
                                                        { label: 'Confirmed', icon: <CheckCircle size={14} />, status: 'Confirmed', class: 'confirmed' },
                                                        { label: 'Cancelled', icon: <XCircle size={14} />, status: 'Cancelled', class: 'cancelled' }
                                                    ].map(st => {
                                                        const isCurrent = (selectedProforma.Status || 'Pending') === st.status;
                                                        const isConfirmed = selectedProforma.Status === 'Confirmed';
                                                        const isCancelled = selectedProforma.Status === 'Cancelled';
                                                        const isCompleted = selectedProforma.Status === 'Completed';
                                                        let isDisabled = (isCancelled || isCompleted) || (isConfirmed && (st.status === 'Cancelled' || st.status === 'Pending')) || (isConfirmed && st.status === 'Confirmed');

                                                        return (
                                                            <button
                                                                key={st.status}
                                                                className={`status-toggle-btn ${isCurrent ? `active ${st.class}` : ''}`}
                                                                disabled={(isDisabled && !isCurrent) || !canEdit}
                                                                onClick={() => !isDisabled && canEdit && handleProformaStatusUpdate(selectedProforma.ID, st.status)}
                                                            >
                                                                {st.icon} {st.label}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                            {selectedProforma.Status?.toLowerCase() === 'confirmed' && canAdd && (
                                                <button className="btn-modern btn-primary py-2 px-4 shadow-sm" onClick={() => convertProformaToSale(selectedProforma)}>
                                                    Finalize as Sale
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Footer Section */}
                                    <div className="row mt-4">
                                        <div className="col-7">
                                            <div style={{ display: 'inline-block', background: 'white', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                                <QRCodeCanvas value={`PROFORMA_${selectedProforma.ID}`} size={60} level="H" />
                                                <div style={{ fontSize: '0.55rem', textAlign: 'center', marginTop: '6px', color: '#94a3b8', fontWeight: 600 }}>VERIFY</div>
                                            </div>
                                            <div style={{ marginTop: '16px', fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                                This estimation is valid until {selectedProforma.ExpirationDate ? new Date(selectedProforma.ExpirationDate).toLocaleDateString() : 'the specified date'}.
                                            </div>
                                        </div>
                                        <div className="col-5">
                                            <div style={{ borderTop: '2px solid #f1f5f9', paddingTop: '12px' }}>
                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b', fontWeight: 500 }}>Subtotal</span>
                                                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedProforma.SubPric)} ETB</span>
                                                </div>
                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b', fontWeight: 500 }}>VAT (15%)</span>
                                                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedProforma.VAT)} ETB</span>
                                                </div>
                                                <div className="d-flex justify-content-between mt-2 pt-2 border-top" style={{ color: 'var(--accent-color)', fontSize: '1.25rem' }}>
                                                    <span style={{ fontWeight: 800 }}>TOTAL</span>
                                                    <span style={{ fontWeight: 800 }}>{formatNumber(selectedProforma.TotalPrice)} ETB</span>
                                                </div>
                                                <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.8rem', color: '#475569', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                    <span style={{ fontWeight: 700, fontStyle: 'normal', color: '#1e293b' }}>In Words: </span>
                                                    {numberToWords(selectedProforma.TotalPrice, 'ETB')}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <QRScannerModal
                        isOpen={showScanner}
                        onClose={() => setShowScanner(false)}
                        onScan={handleScan}
                    />

                    {/* ─── CREDIT DETAIL MODAL ─── */}
                    {showCreditDetailModal && selectedCredit && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '750px', width: '95%', border: 'none', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <div style={{ background: 'rgba(239,68,68,0.1)', padding: '12px', borderRadius: '14px', color: '#ef4444' }}><CreditCard size={24} /></div>
                                        <div>
                                            <h3 style={{ fontWeight: 800, margin: 0 }}>{selectedCredit.id} — {selectedCredit.SalesId}</h3>
                                            <p style={{ color: '#64748b', margin: 0, fontSize: '13px' }}>{selectedCredit.customerName || 'Walk-in Customer'}</p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowCreditDetailModal(false)}><X size={20} /></button>
                                </div>
                                <div className="modal-body-scroll p-4" style={{ flex: 1, overflowY: 'auto' }}>
                                    {selectedCredit.Status === 'Settled' ? (
                                        <div style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', borderRadius: '14px', padding: '20px', textAlign: 'center', marginBottom: '20px' }}>
                                            <div style={{ fontWeight: 800, fontSize: '1.3rem' }}>✅ FULLY PAID</div>
                                            <div style={{ opacity: 0.85, fontSize: '13px' }}>This credit sale has been fully settled.</div>
                                        </div>
                                    ) : (
                                        <div className="row g-3 mb-4">
                                            {[
                                                { label: 'Total Amount', value: parseFloat(selectedCredit.TotalAmount).toLocaleString('en-US', { minimumFractionDigits: 2 }), color: '#1e293b' },
                                                { label: 'Amount Paid', value: parseFloat(selectedCredit.AmountPaid).toLocaleString('en-US', { minimumFractionDigits: 2 }), color: '#10b981' },
                                                { label: 'Remaining', value: parseFloat(selectedCredit.RemainingAmount).toLocaleString('en-US', { minimumFractionDigits: 2 }), color: '#ef4444' }
                                            ].map((item, i) => (
                                                <div key={i} className="col-4">
                                                    <div style={{ background: '#f8fafc', borderRadius: '12px', padding: '14px', textAlign: 'center', border: '1px solid #e2e8f0' }}>
                                                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>{item.label}</div>
                                                        <div style={{ fontSize: '1.1rem', fontWeight: 800, color: item.color }}>{item.value} ETB</div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {selectedCredit.deposits && selectedCredit.deposits.length > 0 && (
                                        <div className="mb-4">
                                            <h6 style={{ fontWeight: 700, marginBottom: '12px', color: '#1e293b' }}>Payment History (Deposits)</h6>
                                            <table className="premium-table w-100">
                                                <thead>
                                                    <tr>
                                                        <th>Ref ID</th>
                                                        <th>Date</th>
                                                        <th>Amount</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {selectedCredit.deposits.map(d => (
                                                        <tr key={d.id}>
                                                            <td>{d.id}</td>
                                                            <td>{formatDate(d.DepositDate)}</td>
                                                            <td style={{ color: '#10b981', fontWeight: 700 }}>{parseFloat(d.DepositAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {selectedCredit.walletApplications && selectedCredit.walletApplications.length > 0 && (
                                        <div>
                                            <h6 style={{ fontWeight: 700, marginBottom: '12px', color: '#1e293b' }}>Wallet Applications</h6>
                                            <table className="premium-table w-100">
                                                <thead>
                                                    <tr>
                                                        <th>Wallet ID</th>
                                                        <th>Date</th>
                                                        <th>Amount Applied</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {selectedCredit.walletApplications.map(wa => (
                                                        <tr key={wa.id}>
                                                            <td>{wa.WalletId}</td>
                                                            <td>{formatDate(wa.AppliedAt)}</td>
                                                            <td style={{ color: '#10b981', fontWeight: 700 }}>{parseFloat(wa.AmountApplied).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>

                                {selectedCredit.Status !== 'Settled' && (
                                    <div className="modal-footer d-flex gap-2 justify-content-end p-3 border-top">
                                        {canAdd && (
                                            <button className="btn-modern btn-primary d-flex align-items-center gap-2" onClick={() => {
                                                setSaleDepositForm(prev => ({ ...prev, SalesId: selectedCredit.SalesId, CustomerId: selectedCredit.CustomerId || '', PaymentMethodIds: [] }));
                                                setShowAddSaleDepositModal(true);
                                            }}>
                                                <Plus size={16} /> Add Deposit
                                            </button>
                                        )}
                                        {canAdd && (
                                            <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ background: '#10b981', color: 'white', border: 'none' }} onClick={openApplyWalletModal}>
                                                <Wallet size={16} /> Apply Wallet
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}



                    {/* ─── ADD SALE DEPOSIT MODAL ─── */}
                    {showAddSaleDepositModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '500px' }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ background: 'rgba(59, 130, 246, 0.1)', padding: '12px', borderRadius: '14px', color: '#3b82f6' }}>
                                            <Banknote size={24} />
                                        </div>
                                        <div>
                                            <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditingSaleDeposit ? 'Edit Sale Deposit' : 'Add Sale Deposit'}</h3>
                                            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Record a payment against a customer's credit sale</p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowAddSaleDepositModal(false)}><X size={20} /></button>
                                </div>
                                <form onSubmit={handleAddSaleDeposit} className="modern-form p-4">
                                    <div className="form-group">
                                        <label className="form-label">Sale ID</label>
                                        <SearchableSelect
                                            options={(() => {
                                                const unsettledCredits = (creditSales || []).filter(c => {
                                                    const rem = parseFloat(c.RemainingAmount || 0);
                                                    const isCurrentEdit = isEditingSaleDeposit && String(c.SalesId) === String(saleDepositForm.SalesId);
                                                    return isCurrentEdit || (c.Status !== 'Settled' && rem > 0.009);
                                                });
                                                return unsettledCredits.map(c => {
                                                    const saleMatch = sales?.find(x => String(x.ID) === String(c.SalesId));
                                                    const phones = saleMatch ? getRowCustomerPhones(saleMatch) : '';
                                                    const custName = c.customerName || saleMatch?.customerName || 'Walk-in';
                                                    const rem = parseFloat(c.RemainingAmount || 0);
                                                    return {
                                                        value: c.SalesId,
                                                        label: `${c.SalesId} — ${custName}${phones ? ` (📞 ${phones})` : ''} — Rem: ${formatNumber(rem)} ETB`,
                                                        searchText: `${c.SalesId} ${custName} ${phones} ${rem}`
                                                    };
                                                });
                                            })()}
                                            value={saleDepositForm.SalesId}
                                            onChange={val => {
                                                const c = creditSales?.find(x => String(x.SalesId) === String(val));
                                                const s = sales?.find(x => String(x.ID) === String(val));
                                                setSaleDepositForm(prev => ({ ...prev, SalesId: val, CustomerId: c?.CustomerId || s?.CustomerId || '' }));
                                            }}
                                            placeholder="Select Unsettled Sale..."
                                        />
                                        {(() => {
                                            if (!saleDepositForm.SalesId) return null;
                                            const c = creditSales?.find(x => String(x.SalesId) === String(saleDepositForm.SalesId));
                                            if (!c) return null;
                                            const rem = parseFloat(c.RemainingAmount || 0);
                                            return (
                                                <div className="mt-2 p-2 px-3 rounded d-flex justify-content-between align-items-center flex-wrap gap-2" style={{ background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: '0.8rem' }}>
                                                    <div>
                                                        <span className="text-muted">Total: </span><strong>{formatNumber(c.TotalAmount)} ETB</strong>
                                                        <span className="mx-2 text-muted">|</span>
                                                        <span className="text-muted">Paid: </span><strong style={{ color: '#059669' }}>{formatNumber(c.AmountPaid)} ETB</strong>
                                                    </div>
                                                    <div style={{ color: '#dc2626', fontWeight: 800 }}>
                                                        Remaining: {formatNumber(rem)} ETB
                                                    </div>
                                                </div>
                                            );
                                        })()}
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Customer (auto-filled)</label>
                                        <SearchableSelect
                                            options={customers.map(formatCustomerOption)}
                                            value={saleDepositForm.CustomerId}
                                            onChange={val => setSaleDepositForm(prev => ({ ...prev, CustomerId: val }))}
                                            placeholder="Customer..."
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Deposit Amount (ETB)</label>
                                        <input type="number" step="0.01" min="0.01" className="modern-input" value={saleDepositForm.DepositAmount} onChange={e => setSaleDepositForm({ ...saleDepositForm, DepositAmount: e.target.value })} required />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Payment Method / Bank</label>
                                        <select
                                            className="modern-input"
                                            value={saleDepositForm.PaymentMethodIds[0] || ''}
                                            onChange={async (e) => {
                                                const val = e.target.value;
                                                if (val === '__new__') {
                                                    setShowAddSaleDepositModal(false);
                                                    setActiveTab('Payment Methods');
                                                    setPmFormData({ id: null, name: '', AccountNo: '' });
                                                    setShowPMModal(true);
                                                    notify('Redirected to Payment Methods to add a new bank/payment method.');
                                                } else {
                                                    setSaleDepositForm(prev => ({ ...prev, PaymentMethodIds: val ? [val] : [] }));
                                                }
                                            }}
                                            required
                                        >
                                            <option value="">-- Select Payment Method / Bank --</option>
                                            {paymentMethods.map(pm => (
                                                <option key={pm.id} value={pm.id}>{pm.name} {pm.AccountNo ? `(${pm.AccountNo})` : ''}</option>
                                            ))}
                                            <option value="__new__" style={{ color: '#3b82f6', fontWeight: 'bold' }}>+ Add New Bank / Payment Method...</option>
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Reference #</label>
                                        <input className="modern-input" value={saleDepositForm.ReferenceNo} onChange={e => setSaleDepositForm({ ...saleDepositForm, ReferenceNo: e.target.value })} placeholder="Bank TXN ref" />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Deposit Date</label>
                                        <input type="date" className="modern-input" value={saleDepositForm.DepositDate} onChange={e => setSaleDepositForm({ ...saleDepositForm, DepositDate: e.target.value })} required />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Notes</label>
                                        <input className="modern-input" value={saleDepositForm.Notes} onChange={e => setSaleDepositForm({ ...saleDepositForm, Notes: e.target.value })} placeholder="Optional" />
                                    </div>
                                    <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                        <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => setShowAddSaleDepositModal(false)}>Cancel</button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #3b82f6, #2563eb)', border: 'none', boxShadow: '0 8px 20px rgba(59,130,246,0.3)', opacity: isSaving ? 0.65 : 1 }}>
                                            {isSaving ? 'Saving...' : (isEditingSaleDeposit ? 'Update Deposit' : 'Save Deposit')}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* ─── ADD WALLET DEPOSIT MODAL ─── */}
                    {showAddWalletModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '500px' }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '12px', borderRadius: '14px', color: '#10b981' }}>
                                            <Wallet size={24} />
                                        </div>
                                        <div>
                                            <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditingWalletDeposit ? 'Edit Customer Wallet Deposit' : 'Add Customer Wallet Deposit'}</h3>
                                            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Add funds to a customer's wallet for future purchases</p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowAddWalletModal(false)}><X size={20} /></button>
                                </div>
                                <form onSubmit={handleAddWalletDeposit} className="modern-form p-4">
                                    <div className="form-group">
                                        <label className="form-label">Customer</label>
                                        <SearchableSelect
                                            options={customers.map(formatCustomerOption)}
                                            value={walletForm.CustomerId}
                                            onChange={val => setWalletForm(prev => ({ ...prev, CustomerId: val }))}
                                            placeholder="Select Customer..."
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Deposit Amount (ETB)</label>
                                        <input type="number" step="0.01" min="0.01" className="modern-input" value={walletForm.DepositAmount} onChange={e => setWalletForm({ ...walletForm, DepositAmount: e.target.value })} required />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Payment Method / Bank</label>
                                        <select
                                            className="modern-input"
                                            value={walletForm.PaymentMethodIds[0] || ''}
                                            onChange={async (e) => {
                                                const val = e.target.value;
                                                if (val === '__new__') {
                                                    setShowAddWalletModal(false);
                                                    setActiveTab('Payment Methods');
                                                    setPmFormData({ id: null, name: '', AccountNo: '' });
                                                    setShowPMModal(true);
                                                    notify('Redirected to Payment Methods to add a new bank/payment method.');
                                                } else {
                                                    setWalletForm(prev => ({ ...prev, PaymentMethodIds: val ? [val] : [] }));
                                                }
                                            }}
                                            required
                                        >
                                            <option value="">-- Select Payment Method / Bank --</option>
                                            {paymentMethods.map(pm => (
                                                <option key={pm.id} value={pm.id}>{pm.name} {pm.AccountNo ? `(${pm.AccountNo})` : ''}</option>
                                            ))}
                                            <option value="__new__" style={{ color: '#10b981', fontWeight: 'bold' }}>+ Add New Bank / Payment Method...</option>
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Reference #</label>
                                        <input className="modern-input" value={walletForm.ReferenceNo} onChange={e => setWalletForm({ ...walletForm, ReferenceNo: e.target.value })} placeholder="Bank TXN ref" />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Deposit Date</label>
                                        <input type="date" className="modern-input" value={walletForm.DepositDate} onChange={e => setWalletForm({ ...walletForm, DepositDate: e.target.value })} required />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Notes</label>
                                        <input className="modern-input" value={walletForm.Notes} onChange={e => setWalletForm({ ...walletForm, Notes: e.target.value })} placeholder="Optional" />
                                    </div>
                                    <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                        <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => setShowAddWalletModal(false)}>Cancel</button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', boxShadow: '0 8px 20px rgba(16,185,129,0.3)', opacity: isSaving ? 0.65 : 1 }}>
                                            {isSaving ? 'Saving...' : (isEditingWalletDeposit ? 'Update Deposit' : 'Save Deposit')}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* ─── APPLY WALLET MODAL ─── */}
                    {showApplyWalletModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '600px', width: '90%' }}>
                                <div className="modal-header">
                                    <h3 className="modal-title" style={{ fontWeight: 800 }}>Apply Customer Wallet Balance</h3>
                                    <button className="action-btn text-muted" onClick={() => setShowApplyWalletModal(false)}><X size={20} /></button>
                                </div>
                                <form onSubmit={handleApplyWallet} className="modern-form p-4">
                                    <div className="mb-3">
                                        <div className="alert alert-info">
                                            Apply pre-deposited wallet balance to settle outstanding credit sales.
                                            <br />
                                            <strong>Available Wallet Balance: </strong>
                                            {formatNumber(parseFloat(customerBalances.find(c => String(c.id) === String(applyWalletForm.CustomerId))?.walletBalance || 0))} ETB
                                        </div>
                                    </div>
                                    <div className="mb-3">
                                        <label className="premium-label">Select Credit Sale ID</label>
                                        <select
                                            className="modern-input"
                                            value={applyWalletForm.CreditSaleId}
                                            onChange={e => setApplyWalletForm({ ...applyWalletForm, CreditSaleId: e.target.value })}
                                            required
                                        >
                                            <option value="">-- Choose Credit Sale --</option>
                                            {creditSales?.filter(c => String(c.CustomerId) === String(applyWalletForm.CustomerId) && c.Status !== 'Settled').map(c => (
                                                <option key={c.id} value={c.id}>{c.SalesId} (Rem: {formatNumber(c.RemainingAmount)} ETB)</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="mb-3">
                                        <label className="premium-label">Amount to Apply (ETB)</label>
                                        <input
                                            type="number"
                                            className="modern-input"
                                            value={applyWalletForm.AmountToApply}
                                            onChange={e => setApplyWalletForm({ ...applyWalletForm, AmountToApply: e.target.value })}
                                            placeholder="Enter Amount"
                                            required
                                        />
                                    </div>
                                    <div className="modal-footer p-0 pt-4 border-0 d-flex gap-2 justify-content-end">
                                        <button type="button" className="btn-modern btn-secondary px-4 py-2" onClick={() => setShowApplyWalletModal(false)}>Cancel</button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-4 py-2 d-flex align-items-center gap-2">
                                            <Wallet size={16} /> {isSaving ? 'Applying...' : 'Apply Wallet'}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* ─── CUSTOMER OVERVIEW DETAILS MODAL ─── */}
                    {showOverviewDetailModal && selectedOverviewCustomer && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '600px', padding: 0 }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ background: 'var(--odoo-primary-lt)', padding: '12px', borderRadius: '14px', color: 'var(--odoo-primary)' }}>
                                            <User size={24} />
                                        </div>
                                        <div>
                                            <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em', margin: 0 }}>{selectedOverviewCustomer.name}</h3>
                                            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>{selectedOverviewCustomer.tin ? 'TIN: ' + selectedOverviewCustomer.tin : 'No TIN'} • Customer Overview</p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowOverviewDetailModal(false)}><X size={20} /></button>
                                </div>

                                <div className="modal-body px-4 py-4">
                                    <div className="row g-3 mb-4">
                                        <div className="col-6">
                                            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px' }}>
                                                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', marginBottom: '4px' }}>Total Purchased</div>
                                                <div style={{ fontSize: '18px', fontWeight: 800, color: '#1e293b' }}>{formatNumber(selectedOverviewCustomer.totalPurchased)} ETB</div>
                                            </div>
                                        </div>
                                        <div className="col-6">
                                            <div style={{ background: 'rgba(239, 68, 68, 0.05)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(239, 68, 68, 0.1)' }}>
                                                <div style={{ fontSize: '12px', color: '#ef4444', fontWeight: 600, textTransform: 'uppercase', marginBottom: '4px' }}>Credit Balance</div>
                                                <div style={{ fontSize: '18px', fontWeight: 800, color: '#ef4444' }}>{formatNumber(selectedOverviewCustomer.creditBalance)} ETB</div>
                                            </div>
                                        </div>
                                        <div className="col-6">
                                            <div style={{ background: 'rgba(16, 185, 129, 0.05)', padding: '16px', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.1)' }}>
                                                <div style={{ fontSize: '12px', color: '#10b981', fontWeight: 600, textTransform: 'uppercase', marginBottom: '4px' }}>Wallet Balance</div>
                                                <div style={{ fontSize: '18px', fontWeight: 800, color: '#10b981' }}>{formatNumber(selectedOverviewCustomer.walletBalance)} ETB</div>
                                            </div>
                                        </div>
                                        <div className="col-6">
                                            <div style={{ background: 'var(--odoo-primary-lt)', padding: '16px', borderRadius: '12px' }}>
                                                <div style={{ fontSize: '12px', color: 'var(--odoo-primary)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '4px' }}>Total Deposits</div>
                                                <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--odoo-primary)' }}>{formatNumber(selectedOverviewCustomer.totalDeposits)} ETB</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="modal-footer d-flex gap-3 justify-content-end p-4 border-top" style={{ background: '#f8fafc', borderRadius: '0 0 16px 16px' }}>
                                    <button className="btn-modern btn-secondary px-4 py-2" onClick={() => setShowOverviewDetailModal(false)}>Close</button>
                                    <button className="btn-modern btn-primary px-4 py-2 d-flex align-items-center gap-2" onClick={() => {
                                        setSelectedLedgerCustomer(String(selectedOverviewCustomer.id));
                                        fetchCustomerLedger(selectedOverviewCustomer.id);
                                        setBalanceInnerTab('Ledger');
                                        setActiveTab('Customer Balances');
                                        setShowOverviewDetailModal(false);
                                    }}>
                                        <ClipboardList size={18} /> View Ledger
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ─── SALE DEPOSIT DETAIL MODAL ─── */}
                    {showSaleDepositDetailModal && selectedSaleDeposit && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '500px' }}>
                                <div className="modal-header">
                                    <h3 className="modal-title" style={{ fontWeight: 800 }}>Sale Deposit Details</h3>
                                    <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowSaleDepositDetailModal(false)}><X size={18} /></button>
                                </div>
                                <div className="modal-body p-4">
                                    <div className="glass-panel p-3 mb-3 text-center" style={{ background: 'rgba(59,130,246,0.06)', borderRadius: '12px' }}>
                                        <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Deposit Amount</div>
                                        <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#3b82f6', marginTop: '4px' }}>{parseFloat(selectedSaleDeposit.DepositAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</div>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Deposit ID</span>
                                            <span style={{ fontWeight: 700, color: 'var(--odoo-primary)' }}>{selectedSaleDeposit.id}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Sale ID</span>
                                            <span style={{ fontWeight: 700 }}>{selectedSaleDeposit.SalesId}</span>
                                        </div>
                                        <div style={{ gridColumn: 'span 2' }}>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Customer</span>
                                            <span style={{ fontWeight: 600 }}>{selectedSaleDeposit.customerName || 'N/A'}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Payment Method / Bank</span>
                                            <span>{selectedSaleDeposit.PaymentMethodNames || '---'}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Reference #</span>
                                            <span>{selectedSaleDeposit.ReferenceNo || '---'}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Deposit Date</span>
                                            <span>{formatDate(selectedSaleDeposit.DepositDate)}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Linked Credit ID</span>
                                            <span>{selectedSaleDeposit.AppliedToCreditId ? <span style={{ fontSize: '11px', background: 'rgba(16,185,129,0.1)', color: '#10b981', padding: '2px 8px', borderRadius: '10px', fontWeight: 700 }}>{selectedSaleDeposit.AppliedToCreditId}</span> : <span style={{ color: '#94a3b8' }}>Unlinked</span>}</span>
                                        </div>
                                        <div style={{ gridColumn: 'span 2' }}>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Notes</span>
                                            <span className="text-muted">{selectedSaleDeposit.Notes || '---'}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="modal-footer d-flex gap-2 justify-content-end p-3 border-top">
                                    <button className="btn-modern btn-secondary px-3" onClick={() => setShowSaleDepositDetailModal(false)}>Close</button>
                                    {canEdit && (
                                    <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} onClick={() => {
                                        setIsEditingSaleDeposit(true);
                                        setEditingSaleDepositId(selectedSaleDeposit.id);
                                        setSaleDepositForm({
                                            SalesId: selectedSaleDeposit.SalesId,
                                            CustomerId: selectedSaleDeposit.CustomerId,
                                            DepositAmount: selectedSaleDeposit.DepositAmount,
                                            PaymentMethodIds: typeof selectedSaleDeposit.PaymentMethodIds === 'string' ? JSON.parse(selectedSaleDeposit.PaymentMethodIds) : selectedSaleDeposit.PaymentMethodIds || [],
                                            ReferenceNo: selectedSaleDeposit.ReferenceNo || '',
                                            DepositDate: new Date(selectedSaleDeposit.DepositDate).toISOString().split('T')[0],
                                            Notes: selectedSaleDeposit.Notes || ''
                                        });
                                        setShowSaleDepositDetailModal(false);
                                        setShowAddSaleDepositModal(true);
                                    }}>
                                        <Edit2 size={16} style={{ color: '#f59e0b' }} /> Edit
                                    </button>
                                    )}
                                    {canDelete && (
                                    <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} onClick={() => {
                                        if (window.confirm('Delete this deposit?')) {
                                            handleDeleteSaleDeposit(selectedSaleDeposit.id, selectedSaleDeposit.AppliedToCreditId);
                                            setShowSaleDepositDetailModal(false);
                                        }
                                    }}>
                                        <Trash2 size={16} style={{ color: '#ef4444' }} /> Delete
                                    </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ─── WALLET DEPOSIT DETAIL MODAL ─── */}
                    {showWalletDepositDetailModal && selectedWalletDeposit && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '500px' }}>
                                <div className="modal-header">
                                    <h3 className="modal-title" style={{ fontWeight: 800 }}>Wallet Deposit Details</h3>
                                    <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowWalletDepositDetailModal(false)}><X size={18} /></button>
                                </div>
                                <div className="modal-body p-4">
                                    <div className="glass-panel p-3 mb-3 text-center" style={{ background: 'rgba(16,185,129,0.06)', borderRadius: '12px' }}>
                                        <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Available balance</div>
                                        <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>{parseFloat(selectedWalletDeposit.AvailableBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</div>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Wallet ID</span>
                                            <span style={{ fontWeight: 700, color: '#10b981' }}>{selectedWalletDeposit.id}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Total Deposited</span>
                                            <span>{parseFloat(selectedWalletDeposit.DepositAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Total Used / Applied</span>
                                            <span style={{ color: '#f59e0b', fontWeight: 600 }}>{parseFloat(selectedWalletDeposit.UsedAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Deposit Date</span>
                                            <span>{formatDate(selectedWalletDeposit.DepositDate)}</span>
                                        </div>
                                        <div style={{ gridColumn: 'span 2' }}>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Customer</span>
                                            <span style={{ fontWeight: 600 }}>{selectedWalletDeposit.customerName || 'N/A'}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Payment Method / Bank</span>
                                            <span>{selectedWalletDeposit.PaymentMethodNames || '---'}</span>
                                        </div>
                                        <div>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Reference #</span>
                                            <span>{selectedWalletDeposit.ReferenceNo || '---'}</span>
                                        </div>
                                        <div style={{ gridColumn: 'span 2' }}>
                                            <span style={{ fontWeight: 700, color: '#64748b', display: 'block' }}>Notes</span>
                                            <span className="text-muted">{selectedWalletDeposit.Notes || '---'}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="modal-footer d-flex gap-2 justify-content-end p-3 border-top">
                                    <button className="btn-modern btn-secondary px-3" onClick={() => setShowWalletDepositDetailModal(false)}>Close</button>
                                    {canEdit && (
                                    <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} disabled={parseFloat(selectedWalletDeposit.UsedAmount) > 0} onClick={() => {
                                        setIsEditingWalletDeposit(true);
                                        setEditingWalletDepositId(selectedWalletDeposit.id);
                                        setWalletForm({
                                            CustomerId: selectedWalletDeposit.CustomerId,
                                            DepositAmount: selectedWalletDeposit.DepositAmount,
                                            PaymentMethodIds: typeof selectedWalletDeposit.PaymentMethodIds === 'string' ? JSON.parse(selectedWalletDeposit.PaymentMethodIds) : selectedWalletDeposit.PaymentMethodIds || [],
                                            ReferenceNo: selectedWalletDeposit.ReferenceNo || '',
                                            DepositDate: new Date(selectedWalletDeposit.DepositDate).toISOString().split('T')[0],
                                            Notes: selectedWalletDeposit.Notes || ''
                                        });
                                        setShowWalletDepositDetailModal(false);
                                        setShowAddWalletModal(true);
                                    }}>
                                        <Edit2 size={16} style={{ color: '#f59e0b' }} /> Edit
                                    </button>
                                    )}
                                    {canDelete && (
                                    <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} onClick={() => {
                                        if (window.confirm('Delete this wallet deposit?')) {
                                            handleDeleteWalletDeposit(selectedWalletDeposit.id);
                                            setShowWalletDepositDetailModal(false);
                                        }
                                    }}>
                                        🗑️ Delete
                                    </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ─── RECORD / EDIT CUSTOMER REQUEST MODAL ─── */}
                    {showRequestModal && (
                        <div className="modal-overlay">
                            <div className="modal-content premium-modal" style={{ maxWidth: '1000px', width: '95%', border: 'none' }}>
                                <div className="modal-header border-0 pb-0 pt-4 px-4">
                                    <div className="d-flex align-items-center gap-3">
                                        <div style={{ background: 'rgba(245, 158, 11, 0.12)', padding: '12px', borderRadius: '14px', color: '#f59e0b' }}>
                                            <Sparkles size={24} />
                                        </div>
                                        <div>
                                            <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em', margin: 0 }}>
                                                {isEditingRequest ? t('requests.editTitle', 'Edit Customer Request') : t('requests.newTitle', 'New Customer Request')}
                                            </h3>
                                            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>
                                                {t('requests.modalSubtitle', 'Record customer demand and item inquiries with zero inventory stock impact.')}
                                            </p>
                                        </div>
                                    </div>
                                    <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => { setShowRequestModal(false); resetRequestForm(); }}>
                                        <X size={20} />
                                    </button>
                                </div>

                                <form onSubmit={handleSaveCustomerRequest} className="modern-form" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
                                    <div className="modal-body-scroll p-4">
                                        <div className="premium-section-title">
                                            <User size={18} color="#f59e0b" />
                                            <h5>{t('requests.sectionDetails', 'Customer & Request Details')}</h5>
                                        </div>

                                        <div className="row g-3 mb-4">
                                            <div className="col-md-4">
                                                <label className="premium-label">{t('requests.selectCustomer', 'Select Customer (Optional)')}</label>
                                                <SearchableSelect
                                                    options={[{ value: '', label: 'None (Walk-in Customer)' }, ...customers.map(formatCustomerOption)]}
                                                    value={requestFormData.customerId}
                                                    onChange={val => {
                                                        const cust = customers.find(c => String(c.id) === String(val));
                                                        setRequestFormData(prev => ({
                                                            ...prev,
                                                            customerId: val,
                                                            customerName: cust ? cust.name : prev.customerName,
                                                            customerPhone: cust ? (cust.phone1 || '') : prev.customerPhone
                                                        }));
                                                    }}
                                                    placeholder="Choose Customer..."
                                                />
                                            </div>
                                            <div className="col-md-4">
                                                <label className="premium-label">{t('requests.contactName', 'Customer / Contact Name')}</label>
                                                <input
                                                    type="text"
                                                    className="modern-input"
                                                    placeholder="e.g. John Doe / Walk-in Buyer"
                                                    value={requestFormData.customerName}
                                                    onChange={e => setRequestFormData({ ...requestFormData, customerName: e.target.value })}
                                                />
                                            </div>
                                            <div className="col-md-4">
                                                <label className="premium-label">{t('requests.phone', 'Customer Phone')}</label>
                                                <input
                                                    type="text"
                                                    className="modern-input"
                                                    placeholder="e.g. 0911223344"
                                                    value={requestFormData.customerPhone}
                                                    onChange={e => setRequestFormData({ ...requestFormData, customerPhone: e.target.value })}
                                                />
                                            </div>
                                            <div className="col-md-4">
                                                <label className="premium-label">{t('requests.reqDate', 'Request Date')}</label>
                                                <input
                                                    type="date"
                                                    className="modern-input"
                                                    value={requestFormData.Date}
                                                    onChange={e => setRequestFormData({ ...requestFormData, Date: e.target.value })}
                                                />
                                            </div>
                                            <div className="col-md-4">
                                                <label className="premium-label">{t('requests.priorityUrgency', 'Priority / Urgency')}</label>
                                                <select
                                                    className="modern-input"
                                                    value={requestFormData.priority}
                                                    onChange={e => setRequestFormData({ ...requestFormData, priority: e.target.value })}
                                                >
                                                    <option value="Normal">{t('Normal', 'Normal')}</option>
                                                    <option value="High">{t('High', 'High')}</option>
                                                    <option value="Urgent">{t('Urgent', 'Urgent')} 🔥</option>
                                                </select>
                                            </div>
                                            <div className="col-md-4">
                                                <label className="premium-label">{t('requests.status', 'Status')}</label>
                                                <select
                                                    className="modern-input"
                                                    value={requestFormData.status}
                                                    onChange={e => setRequestFormData({ ...requestFormData, status: e.target.value })}
                                                >
                                                    <option value="Pending">{t('Pending', 'Pending')}</option>
                                                    <option value="Followed Up">{t('Followed Up', 'Followed Up')}</option>
                                                    <option value="Converted to Order">{t('Converted to Order', 'Converted to Order')}</option>
                                                    <option value="Cancelled">{t('status.cancelled', 'Cancelled')}</option>
                                                </select>
                                            </div>
                                        </div>

                                        <div className="premium-section-title">
                                            <CreditCard size={18} color="#f59e0b" />
                                            <h5>{t('requests.lineItems', 'Requested Line Items')}</h5>
                                        </div>

                                        <div className="table-responsive mb-4" style={{ borderRadius: '16px', border: '1px solid #f1f5f9', background: '#fff' }}>
                                            <table className="table table-borderless mb-0">
                                                <thead>
                                                    <tr style={{ background: '#f8fafc' }}>
                                                        <th style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Item Description</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Qty</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Disc %</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Unit Price</th>
                                                        <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Net Price</th>
                                                        <th className="text-end" style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Line Total</th>
                                                        <th style={{ width: '50px' }}></th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {requestFormData.items.map((item, index) => (
                                                        <tr key={index} className="premium-item-row align-middle" style={{ borderBottom: '1px solid #f8fafc' }}>
                                                            <td style={{ padding: '12px 20px' }}>
                                                                <SearchableSelect
                                                                    options={items.map(i => ({ value: i.id, label: `${i.description}${i.isService ? ' (Service)' : ''}` }))}
                                                                    value={item.ItemId}
                                                                    onChange={val => handleRequestItemChange(index, 'ItemId', val)}
                                                                    placeholder="Pick from Catalog or Type Description"
                                                                />
                                                                <input
                                                                    type="text"
                                                                    className="modern-input mt-2"
                                                                    placeholder="Custom item name / specs / model..."
                                                                    style={{ fontSize: '0.8rem', height: '32px' }}
                                                                    value={item.itemDescription}
                                                                    onChange={e => handleRequestItemChange(index, 'itemDescription', e.target.value)}
                                                                />
                                                                {item.ItemId && (
                                                                    <div className="mt-1 d-flex gap-2">
                                                                        <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: (onHandQuantities[item.ItemId] || 0) > 0 ? '#f0fdf4' : '#fff1f2', color: (onHandQuantities[item.ItemId] || 0) > 0 ? '#16a34a' : '#e11d48' }}>
                                                                            Avail: {formatQty(onHandQuantities[item.ItemId] || 0)}
                                                                        </span>
                                                                        {item.isService && <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: '#f5f3ff', color: '#7c3aed' }}>SERVICE</span>}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input
                                                                    type="number"
                                                                    className="modern-input text-center fw-bold"
                                                                    value={item.Quantity}
                                                                    min="0.01"
                                                                    step="any"
                                                                    onChange={e => handleRequestItemChange(index, 'Quantity', e.target.value)}
                                                                    required
                                                                />
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input
                                                                    type="number"
                                                                    step="any"
                                                                    className="modern-input text-center"
                                                                    value={item.Discount}
                                                                    onChange={e => handleRequestItemChange(index, 'Discount', e.target.value)}
                                                                />
                                                            </td>
                                                            <td style={{ padding: '12px 10px' }}>
                                                                <input
                                                                    type="number"
                                                                    className="modern-input text-center"
                                                                    value={item.Price}
                                                                    step="any"
                                                                    placeholder="0.00"
                                                                    onChange={e => handleRequestItemChange(index, 'Price', e.target.value)}
                                                                />
                                                            </td>
                                                            <td className="text-center fw-bold" style={{ padding: '12px 10px', color: 'var(--odoo-primary)', fontSize: '0.9rem' }}>
                                                                {formatNumber((parseFloat(item.Price) || 0) - ((parseFloat(item.Price) || 0) * ((parseFloat(item.Discount) || 0) / 100)))}
                                                            </td>
                                                            <td className="text-end fw-bold" style={{ padding: '12px 20px', color: '#1e293b', fontSize: '1rem' }}>
                                                                {formatNumber(item.TotalPrice)}
                                                                <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 600 }}>VAT: {formatNumber(item.VAT)}</div>
                                                            </td>
                                                            <td className="text-center" style={{ padding: '12px 10px' }}>
                                                                <button type="button" onClick={() => removeRequestItem(index)} className="btn p-1 text-danger shadow-none hover-scale"><Trash size={16} /></button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                                <tfoot>
                                                    <tr>
                                                        <td colSpan="7" className="p-0">
                                                            <button type="button" className="btn w-100 border-0 py-3 text-muted fw-bold d-flex align-items-center justify-content-center gap-2" onClick={addRequestItem} style={{ background: '#fcfcfd', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
                                                                <Plus size={18} /> Add New Line
                                                            </button>
                                                        </td>
                                                    </tr>
                                                </tfoot>
                                            </table>
                                        </div>

                                        <div className="row g-4 mt-2">
                                            <div className="col-md-6">
                                                <label className="premium-label">{t('requests.followUpRemarks', 'Follow-up Remarks / Customer Notes')}</label>
                                                <textarea
                                                    className="modern-input"
                                                    rows="4"
                                                    placeholder="Enter follow-up comments, customer budget details, expected purchase date, etc..."
                                                    value={requestFormData.remark}
                                                    onChange={e => setRequestFormData({ ...requestFormData, remark: e.target.value })}
                                                />
                                            </div>
                                            <div className="col-md-6">
                                                <div className="premium-summary-card">
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">{t('common.subtotal', 'Subtotal')}</span>
                                                        <span className="fw-bold">{formatNumber(requestFormData.SubPric)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between mb-2">
                                                        <span className="text-muted fw-600">{t('common.vat', 'VAT (Excised)')}</span>
                                                        <span className="fw-bold">{formatNumber(requestFormData.VAT)} ETB</span>
                                                    </div>
                                                    <div className="d-flex justify-content-between pt-3 mt-2 border-top align-items-center">
                                                        <span className="fw-bolder fs-5 text-dark">{t('requests.totalEstimated', 'Total Estimated Value')}</span>
                                                        <span className="fw-900 fs-3 text-primary" style={{ letterSpacing: '-0.03em' }}>{formatNumber(requestFormData.TotalPrice)} ETB</span>
                                                    </div>
                                                    {parseFloat(requestFormData.TotalPrice) > 0 && (
                                                        <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.82rem', color: '#64748b', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                            <span className="fw-bold text-dark" style={{ fontStyle: 'normal' }}>In Words: </span>
                                                            {numberToWords(requestFormData.TotalPrice, 'ETB')}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                        <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => { setShowRequestModal(false); resetRequestForm(); }}>{t('Cancel', 'Cancel')}</button>
                                        <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #f59e0b, #d97706)', border: 'none', boxShadow: '0 8px 20px rgba(245, 158, 11, 0.25)', opacity: isSaving ? 0.65 : 1 }}>
                                            <Sparkles size={16} /> {isSaving ? t('Saving...', 'Saving...') : (isEditingRequest ? t('requests.updateBtn', 'Update Customer Request') : t('requests.saveBtn', 'Save Customer Request'))}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* ─── CUSTOMER REQUEST DETAILS MODAL ─── */}
                    {showRequestDetailModal && selectedRequest && (
                        <div className="modal-overlay">
                            <div className="modal-content print-area" style={{ maxWidth: '950px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                                {/* Header Actions - Non-printing */}
                                <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                                    <div className="d-flex gap-2">
                                        {canEdit && (
                                        <button
                                            className="btn-modern btn-secondary"
                                            style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}
                                            onClick={() => {
                                                setIsEditingRequest(true);
                                                setEditingRequestId(selectedRequest.id);
                                                setRequestFormData({
                                                    customerId: selectedRequest.customerId || '',
                                                    customerName: selectedRequest.customerName || '',
                                                    customerPhone: selectedRequest.customerPhone || '',
                                                    Date: selectedRequest.Date ? selectedRequest.Date.split('T')[0] : new Date().toISOString().split('T')[0],
                                                    SubPric: selectedRequest.SubPric || '0.00',
                                                    VAT: selectedRequest.VAT || '0.00',
                                                    TotalPrice: selectedRequest.TotalPrice || '0.00',
                                                    priority: selectedRequest.priority || 'Normal',
                                                    status: selectedRequest.status || 'Pending',
                                                    remark: selectedRequest.remark || selectedRequest.notes || '',
                                                    items: (selectedRequest.items && selectedRequest.items.length > 0) ? selectedRequest.items.map(it => ({
                                                        ItemId: it.ItemId || '',
                                                        itemDescription: it.itemDescription || it.catalogDescription || '',
                                                        Quantity: it.Quantity || it.quantity || 1,
                                                        Price: it.Price || it.targetPrice || 0,
                                                        Discount: it.Discount || 0,
                                                        VAT: it.VAT || '0.00',
                                                        TotalPrice: it.TotalPrice || '0.00',
                                                        isService: !!it.isService,
                                                        taxPercentage: it.taxPercentage || 15,
                                                        notes: it.notes || ''
                                                    })) : [initialRequestItem()]
                                                });
                                                setShowRequestDetailModal(false);
                                                setShowRequestModal(true);
                                            }}
                                        >
                                            <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                        </button>
                                        )}
                                        {canDelete && (
                                        <button
                                            className="btn-modern btn-secondary"
                                            onClick={() => handleDeleteCustomerRequest(selectedRequest.id)}
                                            style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}
                                        >
                                            <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                        </button>
                                        )}
                                        <button className="btn-modern btn-primary" onClick={handlePrintInvoice} style={{ padding: '6px 14px' }}>
                                            <Printer size={14} /> {t('requests.printBtn', 'Print Request')}
                                        </button>
                                    </div>
                                    <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowRequestDetailModal(false)}><X size={20} /></button>
                                </div>

                                {/* Scrollable Container */}
                                <div className="modal-body-scroll" style={{ flex: 1, overflowY: 'auto', background: 'white', padding: '40px' }}>
                                    {/* Business Branding */}
                                    <div style={{ marginBottom: '30px', textAlign: 'center' }}>
                                        {settings.document_header ? (
                                            <img src={settings.document_header} alt="Company Header" style={{ maxWidth: '400px', maxHeight: '100px', objectFit: 'contain' }} />
                                        ) : (
                                            <h2 style={{ fontWeight: 800, color: 'var(--odoo-primary)', margin: 0 }}>CUSTOMER REQUEST / INQUIRY</h2>
                                        )}
                                    </div>

                                    <div className="row mb-4">
                                        <div className="col-7">
                                            <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>Customer Contact</h6>
                                            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>{selectedRequest.resolvedCustomerName || 'Walk-in Customer'}</div>
                                            <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Phone: {selectedRequest.resolvedCustomerPhone || 'Not Provided'}</div>
                                            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                                Logged By: @{selectedRequest.userName || 'System'}
                                            </div>
                                        </div>
                                        <div className="col-5 text-end">
                                            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Request #</div>
                                                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-color)', marginBottom: '8px' }}>{selectedRequest.requestId || `REQ-${selectedRequest.id}`}</div>

                                                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Date:</span>
                                                    <span style={{ fontWeight: 600 }}>{formatDate(selectedRequest.Date || selectedRequest.createdAt)}</span>
                                                </div>
                                                <div className="d-flex justify-content-between" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Priority:</span>
                                                    <span style={{ fontWeight: 600 }}>{selectedRequest.priority || 'Normal'}</span>
                                                </div>
                                                <div className="d-flex justify-content-between mt-1" style={{ fontSize: '0.8rem' }}>
                                                    <span style={{ color: '#64748b' }}>Status:</span>
                                                    <span style={{ fontWeight: 700, color: 'var(--odoo-primary)' }}>{selectedRequest.status || 'Pending'}</span>
                                                </div>
                                                {selectedRequest.salesOrderId && (
                                                    <div className="d-flex justify-content-between mt-1" style={{ fontSize: '0.8rem' }}>
                                                        <span style={{ color: '#64748b' }}>Sales Order:</span>
                                                        <span style={{ fontWeight: 800, color: '#0284c7' }}>#{selectedRequest.salesOrderId}</span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Workflow Controls: Follow-up Status and Remark (No-Print) */}
                                    <div className="no-print my-4 p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div className="mb-2">
                                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{t('requests.updateStatus', 'Update Follow-up Status')}</span>
                                            <div className="status-btn-group mt-1">
                                                {[
                                                    { label: t('Pending', 'Pending'), icon: <Clock size={14} />, status: 'Pending', class: 'pending' },
                                                    { label: t('Followed Up', 'Followed Up'), icon: <Search size={14} />, status: 'Followed Up', class: 'pending' },
                                                    { label: t('Converted to Order', 'Converted to Order'), icon: <ClipboardList size={14} />, status: 'Converted to Order', class: 'confirmed' },
                                                    { label: t('status.cancelled', 'Cancelled'), icon: <XCircle size={14} />, status: 'Cancelled', class: 'cancelled' }
                                                ].map(st => {
                                                    const isCurrent = (selectedRequest.status || 'Pending') === st.status;
                                                    return (
                                                        <button
                                                            key={st.status}
                                                            type="button"
                                                            className={`status-toggle-btn ${isCurrent ? `active ${st.class}` : ''}`}
                                                            disabled={!canEdit}
                                                            onClick={() => canEdit && handleRequestStatusUpdate(selectedRequest.id, st.status, requestFollowUpRemark)}
                                                        >
                                                            {st.icon} {st.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                        <div className="mt-3">
                                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{t('requests.remarkNotes', 'Follow-up Remark / Notes')}</span>
                                            <div className="d-flex gap-2 mt-1">
                                                <input
                                                    type="text"
                                                    className="modern-input"
                                                    placeholder="Add follow-up notes (e.g. called customer, agreed on 5% disc, delivery Friday)..."
                                                    value={requestFollowUpRemark}
                                                    onChange={e => setRequestFollowUpRemark(e.target.value)}
                                                />
                                                <button
                                                    type="button"
                                                    className="btn-modern btn-secondary px-3"
                                                    style={{ whiteSpace: 'nowrap' }}
                                                    onClick={() => handleRequestStatusUpdate(selectedRequest.id, selectedRequest.status || 'Pending', requestFollowUpRemark)}
                                                >
                                                    {t('requests.saveRemark', 'Save Remark')}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Line Items Table */}
                                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                            <thead style={{ background: '#f1f5f9' }}>
                                                <tr>
                                                    <th style={{ padding: '12px 16px', fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>Item Description</th>
                                                    <th style={{ padding: '12px 16px', fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'center', borderBottom: '1px solid #e2e8f0', width: '100px' }}>Quantity</th>
                                                    <th style={{ padding: '12px 16px', fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'right', borderBottom: '1px solid #e2e8f0', width: '130px' }}>Price (ETB)</th>
                                                    <th style={{ padding: '12px 16px', fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'center', borderBottom: '1px solid #e2e8f0', width: '90px' }}>Disc %</th>
                                                    <th style={{ padding: '12px 16px', fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'right', borderBottom: '1px solid #e2e8f0', width: '150px' }}>Line Total</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {(selectedRequest.items && selectedRequest.items.length > 0) ? (
                                                    selectedRequest.items.map((it, idx) => (
                                                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                            <td style={{ padding: '12px 16px' }}>
                                                                <div style={{ fontWeight: 700, color: '#1e293b' }}>{it.itemDescription || it.catalogDescription || 'Item'}</div>
                                                                {it.notes && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Notes: {it.notes}</div>}
                                                            </td>
                                                            <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700 }}>
                                                                {formatQty(it.Quantity || it.quantity || 1)}
                                                            </td>
                                                            <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                                                {formatNumber(it.Price || it.targetPrice || 0)}
                                                            </td>
                                                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                                                {it.Discount ? `${it.Discount}%` : '—'}
                                                            </td>
                                                            <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>
                                                                {formatNumber(it.TotalPrice || ((parseFloat(it.Quantity || 1) * (parseFloat(it.Price || 0)))))}
                                                            </td>
                                                        </tr>
                                                    ))
                                                ) : (
                                                    <tr>
                                                        <td style={{ padding: '16px', borderBottom: '1px solid #e2e8f0', verticalAlign: 'top' }}>
                                                            <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem' }}>{selectedRequest.itemDescription}</div>
                                                            {selectedRequest.notes && (
                                                                <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '6px' }}>Notes: {selectedRequest.notes}</div>
                                                            )}
                                                        </td>
                                                        <td style={{ padding: '16px', borderBottom: '1px solid #e2e8f0', fontWeight: 700, color: '#1e293b', textAlign: 'center' }}>
                                                            {formatQty(selectedRequest.quantity || 1)}
                                                        </td>
                                                        <td style={{ padding: '16px', borderBottom: '1px solid #e2e8f0', textAlign: 'right' }}>
                                                            {formatNumber(selectedRequest.targetPrice || 0)}
                                                        </td>
                                                        <td style={{ padding: '16px', borderBottom: '1px solid #e2e8f0', textAlign: 'center' }}>—</td>
                                                        <td style={{ padding: '16px', borderBottom: '1px solid #e2e8f0', fontWeight: 700, color: '#10b981', textAlign: 'right' }}>
                                                            {parseFloat(selectedRequest.targetPrice) > 0 ? formatNumber(selectedRequest.targetPrice) : 'Flexible'}
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Financial Totals */}
                                    <div className="row mt-4 justify-content-end">
                                        <div className="col-md-5">
                                            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                <div className="d-flex justify-content-between mb-2" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b' }}>Subtotal:</span>
                                                    <span style={{ fontWeight: 600 }}>{formatNumber(selectedRequest.SubPric || selectedRequest.targetPrice || 0)} ETB</span>
                                                </div>
                                                <div className="d-flex justify-content-between mb-2" style={{ fontSize: '0.85rem' }}>
                                                    <span style={{ color: '#64748b' }}>VAT:</span>
                                                    <span style={{ fontWeight: 600 }}>{formatNumber(selectedRequest.VAT || 0)} ETB</span>
                                                </div>
                                                <div className="d-flex justify-content-between pt-2 border-top align-items-center">
                                                    <span style={{ fontWeight: 800, color: '#1e293b' }}>Grand Total:</span>
                                                    <span style={{ fontWeight: 800, color: 'var(--odoo-primary)', fontSize: '1.15rem' }}>
                                                        {formatNumber(selectedRequest.TotalPrice || selectedRequest.targetPrice || 0)} ETB
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Remarks on printed document if present */}
                                    {(selectedRequest.remark || selectedRequest.notes) && (
                                        <div className="mt-3 p-3 rounded-2" style={{ background: '#fffbeb', border: '1px solid #fef3c7', fontSize: '0.85rem', color: '#92400e' }}>
                                            <strong>Remark:</strong> {selectedRequest.remark || selectedRequest.notes}
                                        </div>
                                    )}

                                    {/* Non-stock footer note */}
                                    <div style={{ marginTop: '30px', textAlign: 'center', fontSize: '0.75rem', color: '#94a3b8' }}>
                                        This document is a formal customer inquiry record and does not affect inventory stock levels.
                                    </div>
                                </div>

                                {/* Modal Bottom Non-printing Action Bar */}
                                <div className="no-print p-3 border-top d-flex justify-content-between align-items-center" style={{ background: '#f8fafc' }}>
                                    <div>
                                        {selectedRequest.salesOrderId ? (
                                            <span className="badge p-2 d-inline-flex align-items-center gap-2" style={{ background: '#e0f2fe', color: '#0369a1', fontSize: '0.85rem', fontWeight: 700, borderRadius: '8px', border: '1px solid #bae6fd' }}>
                                                <CheckCircle size={16} /> {t('requests.convertedBadge', 'Converted to Sales Order')}: #{selectedRequest.salesOrderId}
                                            </span>
                                        ) : selectedRequest.status === 'Converted to Order' ? (
                                            <span className="badge p-2 d-inline-flex align-items-center gap-2" style={{ background: '#e0f2fe', color: '#0369a1', fontSize: '0.85rem', fontWeight: 700, borderRadius: '8px', border: '1px solid #bae6fd' }}>
                                                <CheckCircle size={16} /> {t('requests.convertedBadge', 'Converted to Sales Order')}
                                            </span>
                                        ) : null}
                                    </div>
                                    <div className="d-flex align-items-center gap-3">
                                        <button
                                            type="button"
                                            className="btn-modern btn-warning py-2 px-4 shadow-sm d-flex align-items-center gap-2"
                                            style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: 'white', border: 'none' }}
                                            onClick={() => convertRequestToOrder(selectedRequest)}
                                        >
                                            <ClipboardList size={16} /> {selectedRequest.salesOrderId ? t('requests.reopenInOrder', 'Re-open in Sales Order Form') : t('requests.transferToOrder', 'Transfer to Sales Order')}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </div>
    );
};

export default Sales;
