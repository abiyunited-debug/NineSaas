import React, { useState, useEffect, useRef, useMemo } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import QRScannerModal from '../components/QRScannerModal';

import { createPortal } from 'react-dom';
import axios from 'axios';
import { Plus, Edit2, Trash2, ShoppingBag, CreditCard, User, Calendar, Tag, Trash, Eye, CheckCircle, AlertTriangle, AlertCircle, FileText, Printer, FileDown, Scan, X, Truck, Package, TrendingUp, ChevronDown, ChevronUp, Building2, ClipboardList, Wallet, Banknote } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { printElement, saveElementAsPdf } from '../../../utils/printUtils';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';
import { numberToWords } from '../../../utils/numberToWords';

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';

const API_PURCHASES = `${API_URL}/purchases`;
const API_INVENTORY = `${API_URL}/inventory`;
const API_PARTNERS = `${API_URL}/partners`;
const API_SALES = `${API_URL}/sales`; // For payment methods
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
                            onMouseEnter={(e) => { if(opt.value !== value) e.target.style.background = '#f1f5f9'; }}
                            onMouseLeave={(e) => { if(opt.value !== value) e.target.style.background = 'transparent'; }}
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

const Purchases = ({ user: propUser }) => {
    const user = propUser || JSON.parse(localStorage.getItem('user') || '{}');
    const canAdd = hasPermission(user, 'purchases', 'add');
    const canEdit = hasPermission(user, 'purchases', 'edit');
    const canDelete = hasPermission(user, 'purchases', 'delete');
    const handleScan = (decodedText) => {
        console.log('Scanned Document:', decodedText);
        setShowScanner(false);

        if (decodedText.startsWith('PURCHASE_')) {
            const id = decodedText.replace('PURCHASE_', '');
            viewPurchaseDetails(id);
        } else {
            notify('Invalid Purchase QR Code', 'error');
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
        link.click();
    };
    const ALL_PURCHASE_TABS = [
        { id: 'history', label: 'Purchase History' },
        { id: 'balances', label: 'Vendor Balances' },
        { id: 'credits', label: 'Credit Purchases' }
    ];
    const allowedPurchaseTabs = ALL_PURCHASE_TABS.filter(tab => hasTabPermission(user, 'purchases', tab.id));
    const [purchases, setPurchases] = useState(null);
    const [activeMainTab, setActiveMainTab] = useState(() => getFirstAllowedTab(user, 'purchases', ALL_PURCHASE_TABS, 'history'));

    useEffect(() => {
        if (allowedPurchaseTabs.length > 0 && !hasTabPermission(user, 'purchases', activeMainTab)) {
            setActiveMainTab(allowedPurchaseTabs[0].id);
        }
    }, [user, activeMainTab]);
    const [balancesInnerTab, setBalancesInnerTab] = useState('Overview');
    const [vendorBalances, setVendorBalances] = useState([]);
    const [vendorWallets, setVendorWallets] = useState([]);
    const [purchaseDeposits, setPurchaseDeposits] = useState([]);
    const [selectedLedgerVendor, setSelectedLedgerVendor] = useState(null);
    const [vendorLedgerData, setVendorLedgerData] = useState({ summary: {}, ledger: [] });

    // Modals
    const [showDepositModal, setShowDepositModal] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);
    const [showWalletModal, setShowWalletModal] = useState(false);
    
    // Deposit Details & Edit State
    const [showPurchaseDepositDetailModal, setShowPurchaseDepositDetailModal] = useState(false);
    const [selectedPurchaseDeposit, setSelectedPurchaseDeposit] = useState(null);
    const [isEditingPurchaseDeposit, setIsEditingPurchaseDeposit] = useState(false);
    const [editingPurchaseDepositId, setEditingPurchaseDepositId] = useState(null);

    // Wallet Details & Edit State
    const [showWalletDepositDetailModal, setShowWalletDepositDetailModal] = useState(false);
    const [selectedWalletDeposit, setSelectedWalletDeposit] = useState(null);
    const [isEditingWalletDeposit, setIsEditingWalletDeposit] = useState(false);

    // Overview Details State
    const [showOverviewDetailModal, setShowOverviewDetailModal] = useState(false);
    const [selectedOverviewVendor, setSelectedOverviewVendor] = useState(null);
    const [editingWalletDepositId, setEditingWalletDepositId] = useState(null);
    const [showApplyWalletModal, setShowApplyWalletModal] = useState(false);

    // Form states
    const [depositForm, setDepositForm] = useState({ PurchaseId: '', VendorId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });
    const [walletForm, setWalletForm] = useState({ VendorId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });
    const [applyWalletForm, setApplyWalletForm] = useState({ VendorId: '', CreditPurchaseId: '', AmountToApply: '' });

    const [paymentMethods, setPaymentMethods] = useState([]);
    const [showPMModal, setShowPMModal] = useState(false);
    const [pmFormData, setPmFormData] = useState({ id: null, name: '', AccountNo: '' });

    const { t } = useLanguage();
    // Credit Purchases State
    const [creditInnerTab, setCreditInnerTab] = useState('Credits');
    const [vendorCredits, setVendorCredits] = useState([]);
    const [creditSummary, setCreditSummary] = useState({ unsettledCount: 0, totalCreditBalance: 0, totalOutstanding: 0, totalWalletAvailable: 0, totalPurchaseDeposits: 0 });
    const [selectedCredit, setSelectedCredit] = useState(null);
    const [showCreditDetailModal, setShowCreditDetailModal] = useState(false);
    const dtCreditsInstanceRef = useRef(null);
    const creditsTableRef = useRef(null);

    const [vendors, setVendors] = useState([]);
    const [items, setItems] = useState([]);
    const [taxes, setTaxes] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [onHandQuantities, setOnHandQuantities] = useState({});
    const [visibleColumns, setVisibleColumns] = useState({
        ID: true, Date: true, vendorName: true, vendorTin: true,
        FsNumber: true, RefNumber: true, MRC: true,
        SubPric: true, VAT: true, Withholding: true,
        TotalPrice: true, userName: true
    });
    const [showColSelector, setShowColSelector] = useState(false);
    
    // Date Range Filter State
    const [dateRange, setDateRange] = useState({ from: '', to: '' });

    // Filter computation
    const filteredPurchases = useMemo(() => {
        if (!purchases) return null;
        return purchases.filter(p => {
            const d = new Date(p.Date);
            if (dateRange.from) {
                const f = new Date(dateRange.from); f.setHours(0,0,0,0);
                if (d < f) return false;
            }
            if (dateRange.to) {
                const t = new Date(dateRange.to); t.setHours(23,59,59,999);
                if (d > t) return false;
            }
            return true;
        });
    }, [purchases, dateRange]);


    // UI state
    const [showPurchaseModal, setShowPurchaseModal] = useState(false);
    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [selectedPurchase, setSelectedPurchase] = useState(null);
    const [notification, setNotification] = useState(null);
    const [showScanner, setShowScanner] = useState(false);
    const [settings, setSettings] = useState({});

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
    const [isEditing, setIsEditing] = useState(false);
    const [editId, setEditId] = useState(null);

    const formatDate = (dateStr) => {
        if (!dateStr) return 'N/A';
        const d = new Date(dateStr);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
    };

    const formatNumber = (num, decimals = 2) => {
        return new Intl.NumberFormat('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        }).format(num || 0);
    };

    const [applyWithholding, setApplyWithholding] = useState(false);

    // New Purchase form state
    const [purchaseFormData, setPurchaseFormData] = useState({
        VendorId: '', Date: new Date().toISOString().split('T')[0],
        SubPric: 0, VAT: 0, TotalPrice: 0, Withholding: 0,
        FsNumber: '', RefNumber: '', MRC: '', PaymentMethodId: '', BankReferenc: '', AmountPaid: '', items: []
    });

    const historyTableRef = useRef(null);
    const historyDtInstanceRef = useRef(null);

    const balancesTableRef = useRef(null);
    const balancesDtInstanceRef = useRef(null);

    const depositsTableRef = useRef(null);
    const depositsDtInstanceRef = useRef(null);

    const walletTableRef = useRef(null);
    const walletDtInstanceRef = useRef(null);

    const ledgerTableRef = useRef(null);
    const ledgerDtInstanceRef = useRef(null);

    // DataTable initialization hook based on filtered purchases
    useEffect(() => {
        if (filteredPurchases === null) return;
        if (historyDtInstanceRef.current) {
            historyDtInstanceRef.current.clear().destroy();
            historyDtInstanceRef.current = null;
        }
        const timer = setTimeout(() => {
            if (historyTableRef.current && window.$ && window.$.fn.DataTable) {
                historyDtInstanceRef.current = window.$(historyTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[10, 'desc']], destroy: true,
                    responsive: true,
                    autoWidth: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Purchase_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Purchase_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Purchase_Report', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    data: filteredPurchases,
                    columns: [
                        { data: 'ID', render: d => `<span style="font-weight:600">${d}</span>`, visible: visibleColumns.ID },
                        { data: 'vendorName', render: d => d || 'N/A', visible: visibleColumns.vendorName },
                        { data: 'vendorTin', render: d => d || 'N/A', visible: visibleColumns.vendorTin },
                        { data: 'FsNumber', render: d => d || 'N/A', visible: visibleColumns.FsNumber },
                        { data: 'RefNumber', render: d => d || 'N/A', visible: visibleColumns.RefNumber },
                        { data: 'MRC', render: d => d || '-', visible: visibleColumns.MRC },
                        { data: 'SubPric', render: d => `${formatNumber(d)}`, visible: visibleColumns.SubPric },
                        { data: 'VAT', render: d => `${formatNumber(d)}`, visible: visibleColumns.VAT },
                        { data: 'Withholding', render: d => `${formatNumber(d)}`, visible: visibleColumns.Withholding },
                        { data: 'TotalPrice', render: d => `<span style="font-weight:700;color:var(--accent-color)">${formatNumber(d)} ETB</span>`, visible: visibleColumns.TotalPrice },
                        { data: 'Date', render: (d, t) => t === 'sort' ? d : formatDate(d), visible: visibleColumns.Date },
                        { data: 'userName', visible: visibleColumns.userName, render: d => `<span style="font-size:11px;color:#64748b">${d}</span>` }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).hasClass('dtr-control') || window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            viewPurchaseDetails(data.ID);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                                     .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    createdRow: (row, data) => {
                        const labels = ['ID', 'Vendor', 'TIN', 'FS #', 'Ref #', 'MRC', 'Subtotal', 'VAT', 'WHT', 'Total', 'Date', 'User'];
                        window.$(row).find('td').each((i, td) => {
                            window.$(td).attr('data-label', labels[i] || '');
                        });
                    }
                });
            }
        }, 150);
        return () => clearTimeout(timer);
    }, [filteredPurchases, visibleColumns, activeMainTab]);

    // DataTable for Vendor Balances Overview
    useEffect(() => {
        if (activeMainTab !== 'balances' || balancesInnerTab !== 'Overview' || !vendorBalances) return;
        if (balancesDtInstanceRef.current) {
            balancesDtInstanceRef.current.clear().destroy();
            balancesDtInstanceRef.current = null;
        }
        const timer = setTimeout(() => {
            if (balancesTableRef.current && window.$ && window.$.fn.DataTable) {
                balancesDtInstanceRef.current = window.$(balancesTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Vendor_Balances_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Vendor_Balances_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Vendor_Balances_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: vendorBalances,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:var(--odoo-primary)">${d}</span>` },
                        { data: 'name', render: d => `<span style="font-weight:600">${d}</span>` },
                        { data: 'tin', render: d => d || 'N/A' },
                        { data: 'totalPurchased', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'creditBalance', render: (d, t) => t === 'sort' ? parseFloat(d) : (parseFloat(d) > 0 ? `<span style="color:#ef4444;font-weight:700">${formatNumber(d)}</span>` : `${formatNumber(d)}`) },
                        { data: 'totalPurchaseDeposits', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'walletBalance', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#10b981;font-weight:700">${formatNumber(d)}</span>` },
                        { data: 'totalDeposits', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#3b82f6;font-weight:700">${formatNumber(d)}</span>` }
                    ],
                    createdRow: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', () => {
                            setSelectedOverviewVendor(data);
                            setShowOverviewDetailModal(true);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No vendor balance records found.' }
                });
            }
        }, 150);
        return () => clearTimeout(timer);
    }, [vendorBalances, activeMainTab, balancesInnerTab]);

    // DataTable for Credit Purchases
    useEffect(() => {
        if (activeMainTab !== 'credits' || creditInnerTab !== 'Credits' || !vendorCredits) return;
        if (dtCreditsInstanceRef.current) {
            dtCreditsInstanceRef.current.clear().destroy();
            dtCreditsInstanceRef.current = null;
        }
        const timer = setTimeout(() => {
            if (creditsTableRef.current && window.$ && window.$.fn.DataTable) {
                dtCreditsInstanceRef.current = window.$(creditsTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[7, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Credit_Purchases_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Credit_Purchases_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Credit_Purchases_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: vendorCredits,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:var(--odoo-primary)">${d}</span>` },
                        { data: 'PurchaseId', render: d => `<span style="font-weight:600">${d}</span>` },
                        { data: 'vendorName', render: d => d || 'Unknown Vendor' },
                        { data: 'TotalAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'AmountPaid', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#10b981;font-weight:600">${formatNumber(d)}</span>` },
                        { data: 'RemainingAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#ef4444;font-weight:700">${formatNumber(d)}</span>` },
                        {
                            data: 'Status', render: d => {
                                const sc = d === 'Settled' ? { bg: 'rgba(16,185,129,0.1)', color: '#10b981', icon: '✅' } : d === 'Partial' ? { bg: 'rgba(245,158,11,0.1)', color: '#f59e0b', icon: '🟡' } : { bg: 'rgba(239,68,68,0.1)', color: '#ef4444', icon: '🔴' };
                                return `<span style="padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;background:${sc.bg};color:${sc.color}">${sc.icon} ${d}</span>`;
                            }
                        },
                        { data: 'purchaseDate', render: (d, t) => t === 'sort' ? d : formatDate(d) }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', (e) => {
                            if (window.$(e.target).closest('td').hasClass('dtr-control')) return;
                            openCreditDetail(data.id);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No credit purchases found.' }
                });
            }
        }, 150);
        return () => clearTimeout(timer);
    }, [vendorCredits, creditInnerTab, activeMainTab]);

    // DataTable for Purchase Deposits
    useEffect(() => {
        if (activeMainTab !== 'credits' || creditInnerTab !== 'Deposits' || !purchaseDeposits) return;
        if (depositsDtInstanceRef.current) {
            depositsDtInstanceRef.current.clear().destroy();
            depositsDtInstanceRef.current = null;
        }
        const timer = setTimeout(() => {
            if (depositsTableRef.current && window.$ && window.$.fn.DataTable) {
                depositsDtInstanceRef.current = window.$(depositsTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[6, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Purchase_Deposits_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Purchase_Deposits_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Purchase_Deposits_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: purchaseDeposits,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:#3b82f6">${d}</span>` },
                        { data: 'PurchaseId', render: d => `<span style="font-weight:600">${d}</span>` },
                        { data: 'vendorName', render: d => d || 'N/A' },
                        { data: 'DepositAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { 
                            data: 'PaymentMethodIds', 
                            render: d => {
                                try {
                                    const ids = typeof d === 'string' ? JSON.parse(d) : d;
                                    if (Array.isArray(ids) && ids.length > 0) {
                                        const names = ids.map(id => {
                                            const pm = paymentMethods.find(p => String(p.id) === String(id));
                                            return pm ? pm.name : id;
                                        });
                                        return names.join(', ');
                                    }
                                    return '---';
                                } catch {
                                    return '---';
                                }
                            }
                        },
                        { data: 'ReferenceNo', render: d => d || '---' },
                        { data: 'DepositDate', render: (d, t) => t === 'sort' ? d : formatDate(d) },
                        { data: 'AppliedToCreditId', render: d => d ? `<span style="font-size:11px;background:rgba(16,185,129,0.1);color:#10b981;padding:2px 8px;border-radius:10px;font-weight:700">${d}</span>` : `<span style="color:#94a3b8;font-size:12px">Unlinked</span>` }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').on('click', () => {
                            setSelectedPurchaseDeposit(data);
                            setShowPurchaseDepositDetailModal(true);
                        });
                        window.$(row).on('mouseenter', () => window.$(row).css('background', 'rgba(var(--accent-rgb), 0.05)'))
                            .on('mouseleave', () => window.$(row).css('background', 'transparent'));
                    },
                    language: { emptyTable: 'No purchase deposits found.' }
                });
            }
        }, 150);
        return () => clearTimeout(timer);
    }, [purchaseDeposits, creditInnerTab, activeMainTab]);

    // DataTable for Vendor Wallet
    useEffect(() => {
        if (activeMainTab !== 'balances' || balancesInnerTab !== 'Wallet' || !vendorWallets) return;
        if (walletDtInstanceRef.current) {
            walletDtInstanceRef.current.clear().destroy();
            walletDtInstanceRef.current = null;
        }
        const timer = setTimeout(() => {
            if (walletTableRef.current && window.$ && window.$.fn.DataTable) {
                walletDtInstanceRef.current = window.$(walletTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [[7, 'desc']], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Vendor_Wallet_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Vendor_Wallet_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Vendor_Wallet_Report' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: vendorWallets,
                    columns: [
                        { data: 'id', render: d => `<span style="font-weight:700;color:#10b981">${d}</span>` },
                        { data: 'vendorName', render: d => d || 'N/A' },
                        { data: 'DepositAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `${formatNumber(d)}` },
                        { data: 'UsedAmount', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#f59e0b;font-weight:600">${formatNumber(d)}</span>` },
                        { data: 'AvailableBalance', render: (d, t) => t === 'sort' ? parseFloat(d) : `<span style="color:#10b981;font-weight:800">${formatNumber(d)}</span>` },
                        { 
                            data: 'PaymentMethodIds', 
                            render: d => {
                                try {
                                    const ids = typeof d === 'string' ? JSON.parse(d) : d;
                                    if (Array.isArray(ids) && ids.length > 0) {
                                        const names = ids.map(id => {
                                            const pm = paymentMethods.find(p => String(p.id) === String(id));
                                            return pm ? pm.name : id;
                                        });
                                        return names.join(', ');
                                    }
                                    return '---';
                                } catch {
                                    return '---';
                                }
                            }
                        },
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
                    language: { emptyTable: 'No vendor wallet deposits found.' }
                });
            }
        }, 150);
        return () => clearTimeout(timer);
    }, [vendorWallets, activeMainTab, balancesInnerTab]);

    // DataTable for Vendor Ledger
    useEffect(() => {
        if (activeMainTab !== 'balances' || balancesInnerTab !== 'Ledger' || !vendorLedgerData.ledger) return;
        if (ledgerDtInstanceRef.current) {
            ledgerDtInstanceRef.current.clear().destroy();
            ledgerDtInstanceRef.current = null;
        }
        const timer = setTimeout(() => {
            if (ledgerTableRef.current && window.$ && window.$.fn.DataTable) {
                ledgerDtInstanceRef.current = window.$(ledgerTableRef.current).DataTable({
                    paging: true, searching: true, pageLength: 10, order: [], destroy: true,
                    responsive: true, autoWidth: true, dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Vendor_Ledger_Statement' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Vendor_Ledger_Statement' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Vendor_Ledger_Statement' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: vendorLedgerData.ledger,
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
                    language: { emptyTable: 'No ledger history found for this vendor.' }
                });
            }
        }, 150);
        return () => clearTimeout(timer);
    }, [vendorLedgerData.ledger, activeMainTab, balancesInnerTab]);

    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

    const notify = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    const resetPurchaseForm = () => {
        setIsEditing(false);
        setEditId(null);
        setPurchaseFormData({
            VendorId: '', Date: new Date().toISOString().split('T')[0],
            SubPric: 0, VAT: 0, TotalPrice: 0, Withholding: 0,
            FsNumber: '', RefNumber: '', MRC: '', PaymentMethodId: '', BankReferenc: '', AmountPaid: '',
            items: [{ ItemId: '', Quantity: 1, Price: 0, VAT: 0, TotalPrice: 0, warehouseId: warehouses[0]?.id || '' }]
        });
        setApplyWithholding(false);
    };

    useEffect(() => {
        fetchInitialData();
        fetchPurchases();
    }, []);

    useEffect(() => {
        if (activeMainTab === 'credits') {
            fetchVendorCredits();
            fetchVendorBalances();
        } else if (activeMainTab === 'balances') {
            fetchVendorBalances();
        }
    }, [activeMainTab]);

    const fetchVendorCredits = async () => {
        try {
            const [credRes, sumRes] = await Promise.all([
                axios.get(`${API_PURCHASES}/credits`),
                axios.get(`${API_PURCHASES}/credits/summary`)
            ]);
            setVendorCredits(credRes.data);
            setCreditSummary(sumRes.data || { unsettledCount: 0, totalCreditBalance: 0 });
        } catch (err) {
            notify('Error loading credit purchases', 'error');
        }
    };

    const fetchInitialData = async () => {
        try {
            const [venRes, itemRes, taxRes, qtyRes, pmRes, whRes] = await Promise.all([
                axios.get(`${API_PARTNERS}/vendors`),
                axios.get(`${API_INVENTORY}/items`),
                axios.get(`${API_INVENTORY}/taxes`),
                axios.get(`${API_INVENTORY}/quantities`),
                axios.get(`${API_SALES}/payment-methods`),
                axios.get(`${API_INVENTORY}/warehouses`)
            ]);
            setVendors(venRes.data);
            setItems(itemRes.data);
            setTaxes(taxRes.data);
            setPaymentMethods(pmRes.data);
            setWarehouses(whRes.data);
            
            const qMap = {};
            qtyRes.data.forEach(q => { qMap[q.itemsId] = q.available; });
            setOnHandQuantities(qMap);
        } catch (err) {
            notify('Error loading dependencies', 'error');
        }
    };

    const fetchPurchases = async () => {
        try {
            const res = await axios.get(API_PURCHASES);
            setPurchases(res.data);
        } catch (err) {
            notify('Error loading purchases', 'error');
        }
    };

    const fetchVendorBalances = async () => {
        try {
            const [balRes, walRes, depRes] = await Promise.all([
                axios.get(`${API_PURCHASES}/vendor-balances/overview`),
                axios.get(`${API_PURCHASES}/wallet/vendor`),
                axios.get(`${API_PURCHASES}/deposits/purchase`)
            ]);
            setVendorBalances(balRes.data);
            setVendorWallets(walRes.data);
            setPurchaseDeposits(depRes.data);
        } catch (err) {
            notify('Error loading vendor balances', 'error');
        }
    };

    const fetchVendorLedger = async (vendorId) => {
        try {
            const res = await axios.get(`${API_PURCHASES}/vendor-ledger/${vendorId}`);
            setVendorLedgerData(res.data);
        } catch (err) {
            notify('Error loading vendor ledger', 'error');
        }
    };

    const openCreditDetail = async (creditId) => {
        try {
            const res = await axios.get(`${API_PURCHASES}/credit/${creditId}`);
            setSelectedCredit(res.data);
            setShowCreditDetailModal(true);
        } catch (err) {
            notify('Error loading credit details', 'error');
        }
    };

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
            const pmRes = await axios.get(`${API_SALES}/payment-methods`);
            setPaymentMethods(pmRes.data);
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
            const pmRes = await axios.get(`${API_SALES}/payment-methods`);
            setPaymentMethods(pmRes.data);
        } catch (err) {
            notify('Error deleting payment method', 'error');
        }
    };

    const addItemToPurchase = () => {
        const newItems = [...purchaseFormData.items, { ItemId: '', Quantity: 1, Price: 0, VAT: 0, TotalPrice: 0 }];
        setPurchaseFormData({ ...purchaseFormData, items: newItems });
    };

    const removeItemFromPurchase = (index) => {
        const newItems = purchaseFormData.items.filter((_, i) => i !== index);
        updateTotals(newItems);
    };

    const handleItemChange = (index, field, value) => {
        const newItems = [...purchaseFormData.items];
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

        if (field === 'Quantity' || field === 'Price' || field === 'ItemId') {
            const qty = parseFloat(newItems[index].Quantity) || 0;
            const price = parseFloat(newItems[index].Price) || 0;
            
            const itemVAT = (price * qty) * ((newItems[index].taxPercentage || 0) / 100);
            const itemTotal = price * qty;

            newItems[index].VAT = itemVAT;
            newItems[index].TotalPrice = itemTotal;
        }

        updateTotals(newItems);
    };

    const updateTotals = (newItems, forceWH = null) => {
        const subtotal = newItems.reduce((acc, item) => acc + (parseFloat(item.TotalPrice) || 0), 0);
        const totalVAT = newItems.reduce((acc, item) => acc + (parseFloat(item.VAT) || 0), 0);
        
        const shouldApplyWH = forceWH !== null ? forceWH : applyWithholding;
        let withholding = 0;
        const serviceItemsSum = newItems.filter(i => !!i.isService).reduce((acc, i) => acc + (parseFloat(i.TotalPrice) || 0), 0);
        
        if (shouldApplyWH) {
            const whTax = taxes.find(t => {
                const name = t.name.toLowerCase();
                return name.includes('withholding') || name.includes('witholding');
            });
            const whRate = whTax ? (parseFloat(whTax.amount) / 100) : 0;

            if (subtotal >= 20000 || serviceItemsSum >= 10000) {
                withholding = subtotal * whRate;
            }
        }

        const totalPrice = subtotal + totalVAT - withholding;

        setPurchaseFormData({
            ...purchaseFormData,
            items: newItems,
            SubPric: subtotal.toFixed(2),
            VAT: totalVAT.toFixed(2),
            Withholding: withholding.toFixed(2),
            TotalPrice: totalPrice.toFixed(2)
        });
    };

    const handleSavePurchase = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (!purchaseFormData.VendorId) {
                return notify('Vendor is required', 'error');
            }
            if (purchaseFormData.items.length === 0) {
                return notify('Please add at least one item', 'error');
            }
            const amtPaid = parseFloat(purchaseFormData.AmountPaid) || 0;
            if (amtPaid > 0 && !purchaseFormData.PaymentMethodId) {
                return notify('Please select a payment mode for the amount paid', 'error');
            }

            if (isEditing) {
                await axios.put(`${API_PURCHASES}/${editId}`, { ...purchaseFormData, userId: currentUser.id });
                notify('Purchase updated successfully');
            } else {
                await axios.post(API_PURCHASES, { ...purchaseFormData, userId: currentUser.id });
                notify('Purchase recorded successfully');
            }
            
            setShowPurchaseModal(false);
            fetchPurchases();
            fetchInitialData(); // Refresh on-hand
            resetPurchaseForm();
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving purchase', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const [vendorSearch, setVendorSearch] = useState('');

    const handleSaveDeposit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (isEditingPurchaseDeposit && editingPurchaseDepositId) {
                await axios.put(`${API_PURCHASES}/deposits/purchase/${editingPurchaseDepositId}`, depositForm);
                notify('Purchase deposit updated successfully');
            } else {
                await axios.post(`${API_PURCHASES}/deposits/purchase`, depositForm);
                notify('Purchase deposit recorded successfully');
            }
            setShowDepositModal(false);
            fetchVendorBalances();
            fetchVendorCredits();
            
            // Re-fetch the specific credit if the modal is open
            if (showCreditDetailModal && selectedCredit) {
                const credRes = await axios.get(`${API_PURCHASES}/credits`);
                const updatedCredit = credRes.data.find(c => c.id === selectedCredit.id);
                if (updatedCredit) setSelectedCredit(updatedCredit);
            }

            if (selectedLedgerVendor && selectedLedgerVendor.id === depositForm.VendorId) {
                fetchVendorLedger(depositForm.VendorId);
            }
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving deposit', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeletePurchaseDeposit = async (depId) => {
        try {
            await axios.delete(`${API_PURCHASES}/deposits/purchase/${depId}`);
            notify('Purchase deposit deleted successfully');
            setShowPurchaseDepositDetailModal(false);
            fetchVendorBalances();
        } catch (err) {
            notify(err.response?.data?.error || 'Error deleting purchase deposit', 'error');
        }
    };

    const handleSaveWallet = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (isEditingWalletDeposit && editingWalletDepositId) {
                await axios.put(`${API_PURCHASES}/wallet/vendor/${editingWalletDepositId}`, walletForm);
                notify('Wallet deposit updated successfully');
            } else {
                await axios.post(`${API_PURCHASES}/wallet/vendor`, walletForm);
                notify('Wallet deposit recorded successfully');
            }
            setShowWalletModal(false);
            fetchVendorBalances();
            if (selectedLedgerVendor && selectedLedgerVendor.id === walletForm.VendorId) {
                fetchVendorLedger(walletForm.VendorId);
            }
        } catch (err) {
            notify(err.response?.data?.error || 'Error saving wallet deposit', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeleteWalletDeposit = async (walId) => {
        try {
            await axios.delete(`${API_PURCHASES}/wallet/vendor/${walId}`);
            notify('Wallet deposit deleted successfully');
            setShowWalletDepositDetailModal(false);
            fetchVendorBalances();
        } catch (err) {
            notify(err.response?.data?.error || 'Error deleting wallet deposit', 'error');
        }
    };

    const handleApplyWallet = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        const amountToApply = parseFloat(applyWalletForm.AmountToApply || 0);
        const availableBalance = parseFloat(vendorBalances.find(v => v.id === applyWalletForm.VendorId)?.walletBalance || 0);
        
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
            await axios.post(`${API_PURCHASES}/wallet/apply-balance`, applyWalletForm);
            notify('Wallet balance applied successfully');
            setShowApplyWalletModal(false);
            fetchVendorBalances();
            fetchVendorCredits();
            
            // Re-fetch the specific credit if the modal is open
            if (showCreditDetailModal && selectedCredit) {
                const credRes = await axios.get(`${API_PURCHASES}/credits`);
                const updatedCredit = credRes.data.find(c => c.id === selectedCredit.id);
                if (updatedCredit) setSelectedCredit(updatedCredit);
            }

            if (selectedLedgerVendor && selectedLedgerVendor.id === applyWalletForm.VendorId) {
                fetchVendorLedger(applyWalletForm.VendorId);
            }
        } catch (err) {
            notify(err.response?.data?.error || 'Error applying wallet balance', 'error');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleViewLedger = (vendor) => {
        setSelectedLedgerVendor(vendor);
        fetchVendorLedger(vendor.id);
        setActiveMainTab('balances');
        setBalancesInnerTab('Ledger');
    };

    const handleEditPurchase = async (id) => {
        try {
            const res = await axios.get(`${API_PURCHASES}/${id}`);
            const purchase = res.data;
            setPurchaseFormData({
                VendorId: purchase.VendorId,
                Date: new Date(purchase.Date).toISOString().split('T')[0],
                SubPric: purchase.SubPric,
                VAT: purchase.VAT,
                TotalPrice: purchase.TotalPrice,
                Withholding: purchase.Withholding,
                FsNumber: purchase.FsNumber,
                RefNumber: purchase.RefNumber,
                MRC: purchase.MRC,
                PaymentMethodId: purchase.PaymentMethodId,
                BankReferenc: purchase.BankReferenc,
                AmountPaid: purchase.AmountPaid,
                items: purchase.items.map(i => ({
                    ItemId: i.ItemId,
                    Quantity: i.Quantity,
                    Price: i.Price,
                    VAT: i.VAT,
                    TotalPrice: i.TotalPrice,
                    isService: !!i.isService,
                    taxPercentage: i.taxAmount || 0
                }))
            });
            setApplyWithholding(parseFloat(purchase.Withholding) > 0);
            setEditId(id);
            setIsEditing(true);
            setShowDetailsModal(false);
            setShowPurchaseModal(true);
        } catch (err) {
            notify('Error loading purchase data', 'error');
        }
    };

    const handleDeletePurchase = async (id) => {
        if (!window.confirm('Are you sure you want to delete this purchase?')) return;
        try {
            await axios.delete(`${API_PURCHASES}/${id}`);
            notify('Purchase deleted successfully');
            fetchPurchases();
            fetchInitialData();
        } catch (err) {
            notify('Error deleting purchase', 'error');
        }
    };

    const viewPurchaseDetails = async (id) => {
        try {
            const res = await axios.get(`${API_PURCHASES}/${id}`);
            setSelectedPurchase(res.data);
            setShowDetailsModal(true);
        } catch (err) {
            notify('Error loading details', 'error');
        }
    };

    const PurchaseMetrics = () => {
        const today = new Date().toISOString().split('T')[0];
        const todayPurchases = purchases?.filter(p => p.Date.split('T')[0] === today) || [];
        const todaySpend = todayPurchases.reduce((acc, p) => acc + p.TotalPrice, 0);
        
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
                            <ShoppingBag size={26} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>{t('purchases.title', 'Purchases Hub')}</h2>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>{t('purchases.subtitle', 'Track procurement, vendor bills and restock history')}</p>
                        </div>
                    </div>
                    
                    <div className="d-flex gap-2">
                        <button className="btn-modern btn-secondary shadow-sm" onClick={() => setShowScanner(true)}>
                            <Scan size={18} /> {t('Scanner', 'Scanner')}
                        </button>
                        <button className="btn-modern btn-secondary shadow-sm" onClick={() => { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }} title="Payment Methods & Bank Accounts">
                            <CreditCard size={18} /> {t('Payment Methods', 'Payment Methods')}
                        </button>
                        {canAdd && (
                            <button className="btn-modern btn-primary px-4 py-2 shadow-sm" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} onClick={() => { resetPurchaseForm(); setShowPurchaseModal(true); }}>
                                 <Plus size={18} /> {t('New Purchase', 'New Purchase')}
                            </button>
                        )}
                    </div>
                </div>

                {/* METRICS SECTION */}
                <PurchaseMetrics />

                {/* MAIN CONTENT AREA */}
                {/* MAIN CONTENT AREA */}
                <div className="premium-table-container">
                    <div className="no-print d-flex justify-content-between align-items-center mb-4 px-2">
                        <ResponsiveTabs activeLabel={activeMainTab}>
                            {allowedPurchaseTabs.map(tab => (
                                <button key={tab.id}
                                    className={`premium-tab-btn ${activeMainTab === tab.id ? 'active' : ''}`}
                                    onClick={() => {
                                        setActiveMainTab(tab.id);
                                        if (tab.id === 'balances') fetchVendorBalances();
                                        if (tab.id === 'credits') fetchVendorCredits();
                                    }}
                                    style={{ position: 'relative' }}
                                >
                                    {tab.id === 'credits' && <CreditCard size={14} style={{ marginRight: '4px', verticalAlign: 'middle' }} />}
                                    {t(tab.label, tab.label)}
                                    {tab.id === 'credits' && creditSummary.unsettledCount > 0 && (
                                        <span style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: 'white', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {creditSummary.unsettledCount}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </ResponsiveTabs>

                        {activeMainTab === 'history' && (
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
                                    <button className="btn-modern btn-secondary" onClick={() => setShowColSelector(!showColSelector)}>
                                        <Tag size={16} /> {t('Columns', 'Columns')}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {showColSelector && activeMainTab === 'history' && (
                        <div className="glass-panel shadow-lg p-3 mb-4 mx-2" style={{ border: '1px solid #f1f5f9' }}>
                            <h6 className="premium-label mb-3">Adjust Column Visibility</h6>
                            <div className="d-flex flex-wrap gap-3">
                                {Object.keys(visibleColumns).map(col => (
                                    <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}>
                                        <input type="checkbox" checked={visibleColumns[col]} 
                                            onChange={() => setVisibleColumns(prev => ({ ...prev, [col]: !prev[col] }))} style={{ width: '15px', height: '15px' }} />
                                        {col.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}

                    {allowedPurchaseTabs.length === 0 && (
                        <div style={{ padding: '60px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0', margin: '20px 0' }}>
                            <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🔒</div>
                            <h4 style={{ fontWeight: 700, color: '#334155' }}>Access Restricted</h4>
                            <p style={{ color: '#64748b', margin: 0 }}>You do not have permission to view any tabs in the Purchases module. Please contact your administrator.</p>
                        </div>
                    )}

                    {hasTabPermission(user, 'purchases', 'history') && activeMainTab === 'history' && (
                        <div style={{ minHeight: '400px' }}>
                            <table ref={historyTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Vendor</th>
                                        <th>TIN</th>
                                        <th>FS #</th>
                                        <th>Ref #</th>
                                        <th>MRC</th>
                                        <th className="text-end">Subtotal</th>
                                        <th className="text-end">VAT</th>
                                        <th className="text-end">WHT</th>
                                        <th className="text-end">Total Price</th>
                                        <th>Date</th>
                                        <th>User</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    )}

                    {hasTabPermission(user, 'purchases', 'balances') && activeMainTab === 'balances' && (
                        <div>
                            {/* Inner Tabs */}
                            <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', background: 'rgba(0,0,0,0.04)', borderRadius: '10px', padding: '4px', width: 'fit-content' }}>
                                {['Overview', 'Wallet', 'Ledger'].map(subTab => (
                                    <button 
                                        key={subTab} 
                                        onClick={() => setBalancesInnerTab(subTab)} 
                                        style={{ 
                                            padding: '7px 20px', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '13px', cursor: 'pointer', 
                                            background: balancesInnerTab === subTab ? 'white' : 'transparent', 
                                            color: balancesInnerTab === subTab ? 'var(--odoo-primary)' : '#64748b', 
                                            boxShadow: balancesInnerTab === subTab ? '0 2px 8px rgba(0,0,0,0.08)' : 'none', 
                                            transition: 'all 0.2s' 
                                        }}
                                    >
                                        {subTab === 'Overview' && <Building2 size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                        {subTab === 'Wallet' && <Wallet size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                        {subTab === 'Ledger' && <ClipboardList size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                        {t(subTab, subTab)}
                                    </button>
                                ))}
                            </div>

                            {/* Overview Inner Tab */}
                            <div style={{ display: balancesInnerTab === 'Overview' ? 'block' : 'none' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                    <h5 style={{ margin: 0, fontWeight: 800 }}>Vendor Balances & Deposits Overview</h5>
                                    <button className="btn-modern btn-secondary" style={{ fontSize: '12px' }} onClick={() => { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }}>
                                        ⚙️ {t('Manage Payment Methods', 'Manage Payment Methods')}
                                    </button>
                                </div>
                                <table ref={balancesTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Vendor Name</th>
                                            <th>TIN</th>
                                            <th>Total Purchased</th>
                                            <th>Credit Balance</th>
                                            <th>Purchase Deposits</th>
                                            <th>Wallet Balance</th>
                                            <th>Total Deposits</th>
                                        </tr>
                                    </thead>
                                    <tbody></tbody>
                                </table>
                            </div>

                            {/* Wallet Inner Tab */}
                            <div style={{ display: balancesInnerTab === 'Wallet' ? 'block' : 'none' }}>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
                                    <button className="btn-modern btn-primary" style={{ fontSize: '13px' }} onClick={() => {
                                        setWalletForm({ VendorId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });
                                        setShowWalletModal(true);
                                    }}>
                                        <Plus size={14} /> {t('Add Wallet Deposit', 'Add Wallet Deposit')}
                                    </button>
                                </div>
                                <table ref={walletTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>WAL ID</th>
                                            <th>Vendor</th>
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
                            <div style={{ display: balancesInnerTab === 'Ledger' ? 'block' : 'none' }}>
                                <div className="glass-panel p-4 mb-4" style={{ borderRadius: '14px', border: '1px solid #f1f5f9' }}>
                                    <div className="row align-items-center g-3">
                                        <div className="col-md-5">
                                            <label className="premium-label mb-2">Select Vendor to View Ledger</label>
                                            <SearchableSelect
                                                options={vendors.map(v => {
                                                const pType = v.partnerType || (v.tin && v.tin !== '0000000000' ? 'Company' : 'Personal');
                                                const phones = [v.phone1, v.phone2].filter(Boolean).join(' / ');
                                                const contactInfo = pType === 'Company' && v.contactName ? ` (${v.contactName}${v.contactPosition ? ` - ${v.contactPosition}` : ''})` : '';
                                                const parts = [`[${pType}] ${v.name}${contactInfo}`];
                                                if (pType === 'Company' && v.tin && v.tin !== '0000000000') parts.push(`TIN: ${v.tin}`);
                                                if (phones) parts.push(`📞 ${phones}`);
                                                return {
                                                    value: v.id,
                                                    label: parts.join(' - '),
                                                    searchText: `${pType} ${v.name || ''} ${v.contactName || ''} ${v.contactPosition || ''} ${v.phone1 || ''} ${v.phone2 || ''} ${v.tin || ''} ${v.id || ''}`
                                                };
                                            })}
                                                value={selectedLedgerVendor?.id || selectedLedgerVendor}
                                                onChange={val => {
                                                    const v = vendors.find(vend => vend.id === val);
                                                    setSelectedLedgerVendor(v || val);
                                                    if (val) fetchVendorLedger(val);
                                                    else setVendorLedgerData({ summary: {}, ledger: [] });
                                                }}
                                                placeholder="Choose Vendor..."
                                            />
                                        </div>
                                        <div className="col-md-7">
                                            {selectedLedgerVendor && (
                                                <div className="row g-2 text-center">
                                                    {[
                                                        { label: 'Total Purchased', val: `${parseFloat(vendorLedgerData.summary.totalPurchased || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#64748b' },
                                                        { label: 'Total Deposited', val: `${parseFloat(vendorLedgerData.summary.totalDeposited || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#3b82f6' },
                                                        { 
                                                            label: 'Net Balance', 
                                                            val: (() => {
                                                                const net = parseFloat(vendorLedgerData.summary.netBalance !== undefined ? vendorLedgerData.summary.netBalance : (parseFloat(vendorLedgerData.summary.totalPurchased || 0) - parseFloat(vendorLedgerData.summary.totalDeposited || 0)));
                                                                return net < 0 
                                                                    ? `${Math.abs(net).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB (Prepaid)`
                                                                    : `${net.toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`;
                                                            })(),
                                                            color: '#f59e0b' 
                                                        },
                                                        { label: 'Credit Balance', val: `${parseFloat(vendorLedgerData.summary.creditBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#ef4444' },
                                                        { label: 'Wallet Balance', val: `${parseFloat(vendorLedgerData.summary.walletBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`, color: '#10b981' }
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
                                {selectedLedgerVendor ? (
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
                                        <p style={{ fontWeight: 600 }}>Select a vendor from the dropdown above to generate their account ledger statement</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ─── CREDIT PURCHASES TAB ─── */}
                    {hasTabPermission(user, 'purchases', 'credits') && activeMainTab === 'credits' && (
                        <div>
                            {/* Summary Cards */}
                            {/* Cards Removed */}

                            {/* Inner Tabs */}
                            <div style={{ display: 'flex', gap: '4px', marginBottom: '20px', background: 'rgba(0,0,0,0.04)', borderRadius: '10px', padding: '4px', width: 'fit-content' }}>
                                {['Credits', 'Deposits'].map(subTab => (
                                    <button 
                                        key={subTab} 
                                        onClick={() => setCreditInnerTab(subTab)} 
                                        style={{ 
                                            padding: '7px 20px', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '13px', cursor: 'pointer', 
                                            background: creditInnerTab === subTab ? 'white' : 'transparent', 
                                            color: creditInnerTab === subTab ? 'var(--odoo-primary)' : '#64748b', 
                                            boxShadow: creditInnerTab === subTab ? '0 2px 8px rgba(0,0,0,0.08)' : 'none', 
                                            transition: 'all 0.2s' 
                                        }}
                                    >
                                        {subTab === 'Credits' && <CreditCard size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                        {subTab === 'Deposits' && <Building2 size={13} style={{ marginRight: '5px', verticalAlign: 'middle' }} />}
                                        {t(subTab, subTab)}
                                    </button>
                                ))}
                            </div>

                            {/* Credits Inner Tab */}
                            <div style={{ display: creditInnerTab === 'Credits' ? 'block' : 'none' }}>
                                <table ref={creditsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>CRP ID</th>
                                            <th>Purchase ID</th>
                                            <th>Vendor</th>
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
                                        <button className="btn-modern btn-primary" style={{ fontSize: '13px' }} onClick={() => {
                                            setDepositForm({ PurchaseId: '', VendorId: '', DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '' });
                                            setShowDepositModal(true);
                                        }}>
                                            <Plus size={14} /> Add Purchase Deposit
                                        </button>
                                    )}
                                </div>
                                <table ref={depositsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th>PUD ID</th>
                                            <th>Purchase ID</th>
                                            <th>Vendor</th>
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
                </div>
            </div>

            {/* CREDIT DETAIL MODAL */}
            {showCreditDetailModal && selectedCredit && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal" style={{ maxWidth: '750px', width: '95%', border: 'none', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        <div className="modal-header border-0 pb-0 pt-4 px-4">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div style={{ background: 'rgba(239,68,68,0.1)', padding: '12px', borderRadius: '14px', color: '#ef4444' }}><CreditCard size={24} /></div>
                                <div>
                                    <h3 style={{ fontWeight: 800, margin: 0 }}>{selectedCredit.id} — {selectedCredit.PurchaseId}</h3>
                                    <p style={{ color: '#64748b', margin: 0, fontSize: '13px' }}>{selectedCredit.vendorName || 'Unknown Vendor'}</p>
                                </div>
                            </div>
                            <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowCreditDetailModal(false)}><X size={20} /></button>
                        </div>
                        <div className="modal-body-scroll p-4" style={{ flex: 1, overflowY: 'auto' }}>
                            {selectedCredit.Status === 'Settled' ? (
                                <div style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', borderRadius: '14px', padding: '20px', textAlign: 'center', marginBottom: '20px' }}>
                                    <div style={{ fontWeight: 800, fontSize: '1.3rem' }}>✅ FULLY PAID</div>
                                    <div style={{ opacity: 0.85, fontSize: '13px' }}>This credit purchase has been fully settled.</div>
                                </div>
                            ) : (
                                <div className="d-flex justify-content-between align-items-center p-3 mb-3 rounded-3" style={{ background: '#fef2f2', border: '1px solid #fecaca', fontSize: '0.88rem' }}>
                                    <div>
                                        <span className="text-muted">Total: </span><strong>{formatNumber(selectedCredit.TotalAmount)} ETB</strong>
                                        <span className="mx-2 text-muted">|</span>
                                        <span className="text-muted">Paid: </span><strong style={{ color: '#059669' }}>{formatNumber(selectedCredit.AmountPaid)} ETB</strong>
                                    </div>
                                    <div style={{ color: '#dc2626', fontWeight: 800 }}>
                                        Remaining: {formatNumber(selectedCredit.RemainingAmount)} ETB
                                    </div>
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
                                        setDepositForm({ PurchaseId: selectedCredit.PurchaseId, VendorId: selectedCredit.VendorId, DepositAmount: '', PaymentMethodIds: [], ReferenceNo: '', DepositDate: new Date().toISOString().split('T')[0], Notes: '', CreditPurchaseId: selectedCredit.id });
                                        setShowDepositModal(true);
                                    }}>
                                        <Plus size={16} /> Add Deposit
                                    </button>
                                )}
                                {canAdd && (
                                    <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ background: '#10b981', color: 'white', border: 'none' }} onClick={() => {
                                        setApplyWalletForm({ VendorId: selectedCredit.VendorId, CreditPurchaseId: selectedCredit.PurchaseId, AmountToApply: '' });
                                        setShowApplyWalletModal(true);
                                    }}>
                                        <Wallet size={16} /> Apply Wallet
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* NEW PURCHASE MODAL - PREMIUM RE-ALIGNMENT */}
            {showPurchaseModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal" style={{ maxWidth: '1000px', width: '95%', border: 'none' }}>
                        <div className="modal-header border-0 pb-0 pt-4 px-4">
                            <div className="d-flex align-items-center gap-3">
                                <div style={{ background: 'var(--odoo-primary-lt)', padding: '12px', borderRadius: '14px', color: 'var(--odoo-primary)' }}>
                                    <ShoppingBag size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditing ? 'Edit Purchase' : 'New Purchase Transaction'}</h3>
                                    <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Record incoming inventory and vendor details</p>
                                </div>
                            </div>
                            <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowPurchaseModal(false)}><X size={20} /></button>
                        </div>
                        
                        <form onSubmit={handleSavePurchase} className="modern-form" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
                            <div className="modal-body-scroll p-4">
                                {/* SECTION 1: VENDOR & HEADER */}
                                <div className="premium-section-title">
                                    <Truck size={18} color="var(--odoo-primary)" />
                                    <h5>Vendor & Logistics</h5>
                                </div>

                                <div className="row g-4 mb-5">
                                    <div className="col-md-5">
                                        <label className="premium-label">Vendor Name</label>
                                        <SearchableSelect 
                                            options={vendors.map(v => {
                                                const pType = v.partnerType || (v.tin && v.tin !== '0000000000' ? 'Company' : 'Personal');
                                                const phones = [v.phone1, v.phone2].filter(Boolean).join(' / ');
                                                const contactInfo = pType === 'Company' && v.contactName ? ` (${v.contactName}${v.contactPosition ? ` - ${v.contactPosition}` : ''})` : '';
                                                const parts = [`[${pType}] ${v.name}${contactInfo}`];
                                                if (pType === 'Company' && v.tin && v.tin !== '0000000000') parts.push(`TIN: ${v.tin}`);
                                                if (phones) parts.push(`📞 ${phones}`);
                                                return {
                                                    value: v.id,
                                                    label: parts.join(' - '),
                                                    searchText: `${pType} ${v.name || ''} ${v.contactName || ''} ${v.contactPosition || ''} ${v.phone1 || ''} ${v.phone2 || ''} ${v.tin || ''} ${v.id || ''}`
                                                };
                                            })}
                                            value={purchaseFormData.VendorId}
                                            onChange={val => setPurchaseFormData({ ...purchaseFormData, VendorId: val })}
                                            placeholder="Select Vendor..."
                                        />
                                    </div>
                                    <div className="col-md-3">
                                        <label className="premium-label">Purchase Date</label>
                                        <input type="date" className="modern-input" value={purchaseFormData.Date} onChange={e => setPurchaseFormData({ ...purchaseFormData, Date: e.target.value })} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="premium-label">Reference Number</label>
                                        <input className="modern-input" value={purchaseFormData.RefNumber || ''} onChange={e => setPurchaseFormData({ ...purchaseFormData, RefNumber: e.target.value })} placeholder="Vendor Invoice #" />
                                    </div>
                                    
                                    <div className="col-md-6">
                                        <label className="premium-label">Fisc. Machine #</label>
                                        <input className="modern-input" value={purchaseFormData.FsNumber || ''} onChange={e => setPurchaseFormData({ ...purchaseFormData, FsNumber: e.target.value })} placeholder="Enter FS #" />
                                    </div>

                                    <div className="col-md-6">
                                        <label className="premium-label">MRC Number</label>
                                        <input className="modern-input" value={purchaseFormData.MRC || ''} onChange={e => setPurchaseFormData({ ...purchaseFormData, MRC: e.target.value })} placeholder="Enter MRC" />
                                    </div>
                                </div>

                                {/* SECTION 2: PURCHASE ITEMS */}
                                <div className="premium-section-title">
                                    <Package size={18} color="var(--odoo-primary)" />
                                    <h5>Restocking Items</h5>
                                </div>

                                <div className="table-responsive mb-4" style={{ borderRadius: '16px', border: '1px solid #f1f5f9', background: '#fff' }}>
                                    <table className="table table-borderless mb-0">
                                        <thead>
                                            <tr style={{ background: '#f8fafc' }}>
                                                <th style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Item Description</th>
                                                <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Qty</th>
                                                <th className="text-center" style={{ padding: '15px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Vendor Price</th>
                                                <th className="text-end" style={{ padding: '15px 20px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Subtotal</th>
                                                <th style={{ width: '50px' }}></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {purchaseFormData.items.map((item, index) => (
                                                <tr key={index} className="premium-item-row align-middle" style={{ borderBottom: '1px solid #f8fafc' }}>
                                                    <td style={{ padding: '12px 20px' }}>
                                                        <SearchableSelect 
                                                            options={items.map(i => ({ value: i.id, label: `${i.description} ${i.modelName ? `[${i.modelName}]` : ''} ${i.isService ? '(Service)' : ''}` }))}
                                                            value={item.ItemId}
                                                            onChange={val => handleItemChange(index, 'ItemId', val)}
                                                            placeholder="Select Item"
                                                        />
                                                        {item.ItemId && (
                                                             <div className="mt-2 text-muted fw-bold" style={{ fontSize: '10px' }}>
                                                                COD: <span className="text-primary">{items.find(i => i.id === item.ItemId)?.code || '---'}</span>
                                                             </div>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '12px 10px' }}>
                                                        <input type="number" className="modern-input text-center fw-bold" value={item.Quantity === null ? '' : item.Quantity} onChange={e => handleItemChange(index, 'Quantity', e.target.value)} required />
                                                    </td>
                                                    <td style={{ padding: '12px 10px' }}>
                                                        <input type="number" className="modern-input text-center" value={item.Price === null ? '' : item.Price} onChange={e => handleItemChange(index, 'Price', e.target.value)} required />
                                                    </td>
                                                    <td className="text-end fw-bold" style={{ padding: '12px 20px', color: '#1e293b', fontSize: '1rem' }}>
                                                        {formatNumber(item.TotalPrice)}
                                                        <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 600 }}>VAT: {formatNumber(item.VAT)}</div>
                                                    </td>
                                                    <td className="text-center" style={{ padding: '12px 10px' }}>
                                                        <button type="button" onClick={() => removeItemFromPurchase(index)} className="btn p-1 text-danger shadow-none hover-scale"><Trash size={16}/></button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr>
                                                <td colSpan="6" className="p-0">
                                                    <button type="button" className="btn w-100 border-0 py-3 text-muted fw-bold d-flex align-items-center justify-content-center gap-2" onClick={addItemToPurchase} style={{ background: '#fcfcfd', borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
                                                        <Plus size={18} /> Add New Row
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
                                                            Payment Mode {parseFloat(purchaseFormData.AmountPaid || 0) > 0 ? '*' : '(Optional for Credit)'}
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
                                                        value={purchaseFormData.PaymentMethodId || ''} 
                                                        onChange={e => setPurchaseFormData({ ...purchaseFormData, PaymentMethodId: e.target.value })}
                                                        required={parseFloat(purchaseFormData.AmountPaid || 0) > 0}
                                                    >
                                                        <option value="">{parseFloat(purchaseFormData.AmountPaid || 0) <= 0 ? '-- No Payment Mode (Credit Purchase) --' : '-- Choose Payment Mode --'}</option>
                                                        {paymentMethods.map(pm => (
                                                            <option key={pm.id} value={pm.id}>
                                                                {pm.name}{pm.AccountNo ? ` (${pm.AccountNo})` : ''}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="form-label text-muted small fw-bold mb-1">Bank Ref / Internal Note</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={purchaseFormData.BankReferenc || ''} 
                                                        onChange={e => setPurchaseFormData({ ...purchaseFormData, BankReferenc: e.target.value })} 
                                                        placeholder="Check No / Bank Ref / Notes" 
                                                    />
                                                </div>

                                                <div>
                                                    <label className="form-label text-muted small fw-bold mb-1">
                                                        Amount Paid (ETB)
                                                        {(() => {
                                                            const pm = paymentMethods.find(x => String(x.id) === String(purchaseFormData.PaymentMethodId));
                                                            if (pm && (pm.name.toLowerCase().includes('deposit') || pm.name.toLowerCase().includes('wallet')) && purchaseFormData.VendorId) {
                                                                const vendorBal = vendorBalances.find(v => String(v.id) === String(purchaseFormData.VendorId));
                                                                return ` (Wallet Bal: ${parseFloat(vendorBal?.walletBalance || 0).toLocaleString()} ETB)`;
                                                            }
                                                            return '';
                                                        })()}
                                                    </label>
                                                    <input 
                                                        type="number" 
                                                        step="0.01" 
                                                        min="0" 
                                                        className="modern-input" 
                                                        value={purchaseFormData.AmountPaid === undefined ? '' : purchaseFormData.AmountPaid} 
                                                        onChange={e => setPurchaseFormData({ ...purchaseFormData, AmountPaid: e.target.value === '' ? '' : parseFloat(e.target.value) })} 
                                                        placeholder="0" 
                                                    />
                                                    <div style={{ fontSize: '11px', marginTop: '6px', fontWeight: 'bold' }}>
                                                        {(() => {
                                                            const total = parseFloat(purchaseFormData.TotalPrice) || 0;
                                                            const paid = parseFloat(purchaseFormData.AmountPaid) || 0;
                                                            if (paid < total) {
                                                                return <span style={{ color: '#ef4444' }}>⚠️ Remaining {(total - paid).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB will be recorded as Credit.</span>;
                                                            } else if (paid > total) {
                                                                return <span style={{ color: '#10b981' }}>🌱 Excess {(paid - total).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB will be added to Vendor Wallet.</span>;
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
                                                <span className="text-muted fw-600">Net Value</span>
                                                <span className="fw-bold">{formatNumber(purchaseFormData.SubPric)} ETB</span>
                                            </div>
                                            <div className="d-flex justify-content-between mb-2">
                                                <span className="text-muted fw-600">Total VAT</span>
                                                <span className="fw-bold">{formatNumber(purchaseFormData.VAT)} ETB</span>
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
                                                            updateTotals(purchaseFormData.items, newVal);
                                                        }} 
                                                    />
                                                    <label htmlFor="applyWH" className="m-0 fw-bold text-danger" style={{ cursor: 'pointer', fontSize: '0.85rem' }}>Apply Withholding</label>
                                                </div>
                                                <span className="fw-bold text-danger">-{formatNumber(purchaseFormData.Withholding)} ETB</span>
                                            </div>
                                            <div className="d-flex justify-content-between pt-3 mt-2 border-top align-items-center">
                                                <span className="fw-bolder fs-5 text-dark">Investment Total</span>
                                                <span className="fw-900 fs-3 text-primary" style={{ letterSpacing: '-0.03em' }}>{formatNumber(purchaseFormData.TotalPrice)} ETB</span>
                                            </div>
                                            {parseFloat(purchaseFormData.TotalPrice) > 0 && (
                                                <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.82rem', color: '#64748b', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                                    <span className="fw-bold text-dark" style={{ fontStyle: 'normal' }}>In Words: </span>
                                                    {numberToWords(purchaseFormData.TotalPrice, 'ETB')}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => setShowPurchaseModal(false)}>Cancel</button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none', boxShadow: '0 8px 20px var(--odoo-primary-shadow)', opacity: isSaving ? 0.65 : 1 }}>
                                    {isSaving ? 'Saving...' : (isEditing ? 'Commit Changes' : 'Record Purchase')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showDetailsModal && selectedPurchase && (
                <div className="modal-overlay">
                    <div className="modal-content print-area" style={{ maxWidth: '850px', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        {/* Header Actions - Non-printing */}
                        <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2">
                                {canEdit && (
                                    <button className="btn-modern btn-secondary" onClick={() => handleEditPurchase(selectedPurchase.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                        <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                    </button>
                                )}
                                {canDelete && (
                                    <button className="btn-modern btn-secondary" onClick={() => handleDeletePurchase(selectedPurchase.ID)} style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0' }}>
                                        <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                    </button>
                                )}
                                <button className="btn-modern btn-primary" onClick={handlePrintInvoice} style={{ padding: '6px 14px' }}>
                                    <Printer size={14} /> Print Document
                                </button>
                                <button
                                    className="btn-modern btn-secondary"
                                    onClick={() => saveElementAsPdf(`Purchase_${selectedPurchase?.ID || 'doc'}.pdf`)}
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
                                    <img src={settings.document_header} alt="Business Header" style={{ maxWidth: '100%', height: 'auto', maxHeight: '80px', objectFit: 'contain' }} />
                                ) : (
                                    <h2 style={{ fontWeight: 800, letterSpacing: '-1px', color: '#1e293b' }}>{settings.purchaseHeader || 'PURCHASE RECEIPT'}</h2>
                                )}
                            </div>

                            <div className="row mb-4">
                                <div className="col-7">
                                    <h6 style={{ textTransform: 'uppercase', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px' }}>Vendor Information</h6>
                                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', marginBottom: '2px' }}>{selectedPurchase.vendorName}</div>
                                    {selectedPurchase.vendorTin && <div style={{ fontSize: '0.85rem', color: '#64748b' }}>TIN: {selectedPurchase.vendorTin}</div>}
                                    <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                        Registered User: {selectedPurchase.userName}
                                    </div>
                                </div>
                                <div className="col-5 text-end">
                                    <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '2px' }}>Purchase ID</div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-color)', marginBottom: '8px' }}>#{selectedPurchase.ID}</div>
                                        
                                        <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.8rem' }}>
                                            <span style={{ color: '#64748b' }}>Date:</span>
                                            <span style={{ fontWeight: 600 }}>{new Date(selectedPurchase.Date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                                        </div>
                                        <div className="d-flex justify-content-between" style={{ fontSize: '0.8rem' }}>
                                            <span style={{ color: '#64748b' }}>Payment:</span>
                                            <span style={{ fontWeight: 600 }}>{selectedPurchase.paymentMethodName}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="row mb-3">
                                <div className="col-md-4">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                        <Tag size={12} color="#10b981" />
                                        <span style={{ fontSize: '0.8rem' }}><strong>FS Number:</strong> {selectedPurchase.FsNumber || 'N/A'}</span>
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                        <FileText size={12} color="#3b82f6" />
                                        <span style={{ fontSize: '0.8rem' }}><strong>Ref Number:</strong> {selectedPurchase.RefNumber || 'N/A'}</span>
                                    </div>
                                </div>
                                {selectedPurchase.BankReferenc && (
                                    <div className="col-md-4 text-end">
                                        <div style={{ fontSize: '0.8rem' }}><strong>Bank Ref:</strong> {selectedPurchase.BankReferenc}</div>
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
                                        {selectedPurchase.items.map((item, idx) => (
                                            <tr key={idx} style={{ background: '#ffffff' }}>
                                                <td style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>
                                                    <div style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.85rem' }}>{item.itemDescription} {items.find(i => i.id === item.ItemId)?.modelName ? `[${items.find(i => i.id === item.ItemId).modelName}]` : ''}</div>
                                                    {item.isService && <span style={{ fontSize: '0.6rem', background: '#eff6ff', color: '#3b82f6', padding: '1px 5px', borderRadius: '3px', fontWeight: 700, textTransform: 'uppercase', marginTop: '2px', display: 'inline-block' }}>Service</span>}
                                                </td>
                                                <td className="text-center" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 500 }}>{formatNumber(item.Quantity, 0)}</td>
                                                <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9' }}>{formatNumber(item.Price)}</td>
                                                <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>{formatNumber(item.VAT)}</td>
                                                <td className="text-end" style={{ border: 'none', padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#1e293b' }}>{formatNumber(item.TotalPrice)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="row mt-4">
                                <div className="col-7">
                                    <div style={{ display: 'inline-block', background: 'white', padding: '10px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                                        <QRCodeCanvas value={`PURCHASE_${selectedPurchase.ID}`} size={60} level="H" />
                                        <div style={{ fontSize: '0.55rem', textAlign: 'center', marginTop: '6px', color: '#94a3b8', fontWeight: 600 }}>PURCHASE SCAN</div>
                                    </div>
                                    <div style={{ marginTop: '16px', fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                        This document confirms a stock acquisition from the vendor listed above.
                                    </div>
                                </div>
                                <div className="col-5">
                                    <div style={{ borderTop: '2px solid #f1f5f9', paddingTop: '12px' }}>
                                        <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                            <span style={{ color: '#64748b', fontWeight: 500 }}>Subtotal</span>
                                            <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedPurchase.SubPric)} ETB</span>
                                        </div>
                                        <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                            <span style={{ color: '#64748b', fontWeight: 500 }}>VAT (15%)</span>
                                            <span style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(selectedPurchase.VAT)} ETB</span>
                                        </div>
                                        {parseFloat(selectedPurchase.Withholding) > 0 && (
                                            <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.85rem' }}>
                                                <span style={{ color: '#ef4444', fontWeight: 500 }}>Withholding</span>
                                                <span style={{ fontWeight: 600, color: '#ef4444' }}>- {formatNumber(selectedPurchase.Withholding)} ETB</span>
                                            </div>
                                        )}
                                        <div className="d-flex justify-content-between mt-2 pt-2 border-top" style={{ color: 'var(--accent-color)', fontSize: '1.25rem' }}>
                                            <span style={{ fontWeight: 800 }}>GRAND TOTAL</span>
                                            <span style={{ fontWeight: 800 }}>{formatNumber(selectedPurchase.TotalPrice)} ETB</span>
                                        </div>
                                        <div className="mt-2 pt-1 text-end" style={{ fontSize: '0.8rem', color: '#475569', fontStyle: 'italic', wordBreak: 'break-word', lineHeight: 1.35 }}>
                                            <span style={{ fontWeight: 700, fontStyle: 'normal', color: '#1e293b' }}>In Words: </span>
                                            {numberToWords(selectedPurchase.TotalPrice, 'ETB')}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showDepositModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal" style={{ maxWidth: '600px', width: '90%' }}>
                        <div className="modal-header border-0 pb-0 pt-4 px-4">
                            <div className="d-flex align-items-center gap-3">
                                <div style={{ background: 'var(--odoo-primary-lt)', padding: '12px', borderRadius: '14px', color: 'var(--odoo-primary)' }}>
                                    <Banknote size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditingPurchaseDeposit ? 'Edit Vendor Deposit' : 'Add Vendor Deposit'}</h3>
                                    <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Record a deposit towards a vendor credit purchase</p>
                                </div>
                            </div>
                            <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowDepositModal(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSaveDeposit} className="modern-form p-4">
                            <div className="mb-3">
                                <label className="premium-label">Select Vendor</label>
                                <select 
                                    className="modern-input" 
                                    value={depositForm.VendorId} 
                                    onChange={e => setDepositForm({ ...depositForm, VendorId: e.target.value, PurchaseId: '' })}
                                    required
                                >
                                    <option value="">-- Choose Vendor --</option>
                                    {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                                </select>
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Select Credit Purchase ID</label>
                                <select 
                                    className="modern-input" 
                                    value={depositForm.PurchaseId} 
                                    onChange={e => setDepositForm({ ...depositForm, PurchaseId: e.target.value })}
                                    required
                                >
                                    <option value="">-- Select Credit Purchase --</option>
                                    {vendorCredits?.filter(c => {
                                        const rem = parseFloat(c.RemainingAmount || 0);
                                        const isCurrentEdit = isEditingPurchaseDeposit && String(c.PurchaseId) === String(depositForm.PurchaseId);
                                        return String(c.VendorId) === String(depositForm.VendorId) && (isCurrentEdit || (c.Status !== 'Settled' && rem > 0.009));
                                    }).map(c => (
                                        <option key={c.PurchaseId} value={c.PurchaseId}>
                                            {c.PurchaseId} — Rem: {formatNumber(c.RemainingAmount)} ETB (Total: {formatNumber(c.TotalAmount)} ETB)
                                        </option>
                                    ))}
                                </select>
                                {(() => {
                                    if (!depositForm.PurchaseId) return null;
                                    const c = vendorCredits?.find(x => String(x.PurchaseId) === String(depositForm.PurchaseId));
                                    if (!c) return null;
                                    return (
                                        <div className="mt-2 p-2 px-3 rounded d-flex justify-content-between align-items-center flex-wrap gap-2" style={{ background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: '0.8rem' }}>
                                            <div>
                                                <span className="text-muted">Total: </span><strong>{formatNumber(c.TotalAmount)} ETB</strong>
                                                <span className="mx-2 text-muted">|</span>
                                                <span className="text-muted">Paid: </span><strong style={{ color: '#059669' }}>{formatNumber(c.AmountPaid)} ETB</strong>
                                            </div>
                                            <div style={{ color: '#dc2626', fontWeight: 800 }}>
                                                Remaining: {formatNumber(c.RemainingAmount)} ETB
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Deposit Amount (ETB)</label>
                                <input 
                                    type="number" 
                                    className="modern-input" 
                                    value={depositForm.DepositAmount} 
                                    onChange={e => setDepositForm({ ...depositForm, DepositAmount: e.target.value })} 
                                    placeholder="Enter Amount" 
                                    required
                                />
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Payment Method</label>
                                <select 
                                    className="modern-input" 
                                    value={depositForm.PaymentMethodIds[0] || ''} 
                                    onChange={e => setDepositForm({ ...depositForm, PaymentMethodIds: e.target.value ? [e.target.value] : [] })}
                                    required
                                >
                                    <option value="">-- Select Method --</option>
                                    {paymentMethods.map(pm => <option key={pm.id} value={pm.id}>{pm.name}</option>)}
                                </select>
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Reference No / Tx ID</label>
                                <input 
                                    className="modern-input" 
                                    value={depositForm.ReferenceNo} 
                                    onChange={e => setDepositForm({ ...depositForm, ReferenceNo: e.target.value })} 
                                    placeholder="Reference No..." 
                                />
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Payment Date</label>
                                <input 
                                    type="date" 
                                    className="modern-input" 
                                    value={depositForm.DepositDate} 
                                    onChange={e => setDepositForm({ ...depositForm, DepositDate: e.target.value })} 
                                    required
                                />
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Notes</label>
                                <textarea 
                                    className="modern-input" 
                                    value={depositForm.Notes} 
                                    onChange={e => setDepositForm({ ...depositForm, Notes: e.target.value })} 
                                    placeholder="Enter notes..."
                                />
                            </div>
                            <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => setShowDepositModal(false)}>Cancel</button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none', boxShadow: '0 8px 20px var(--odoo-primary-shadow)', opacity: isSaving ? 0.65 : 1 }}>
                                    {isSaving ? 'Saving...' : (isEditingPurchaseDeposit ? 'Update Payment' : 'Save Payment')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showWalletModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal" style={{ maxWidth: '600px', width: '90%' }}>
                        <div className="modal-header border-0 pb-0 pt-4 px-4">
                            <div className="d-flex align-items-center gap-3">
                                <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '12px', borderRadius: '14px', color: '#10b981' }}>
                                    <Wallet size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>{isEditingWalletDeposit ? 'Edit Vendor Pre-deposit (Wallet)' : 'Record Vendor Pre-deposit (Wallet)'}</h3>
                                    <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Add funds to a vendor wallet for future purchases</p>
                                </div>
                            </div>
                            <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowWalletModal(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSaveWallet} className="modern-form p-4">
                            <div className="mb-3">
                                <label className="premium-label">Select Vendor</label>
                                <select 
                                    className="modern-input" 
                                    value={walletForm.VendorId} 
                                    onChange={e => setWalletForm({ ...walletForm, VendorId: e.target.value })}
                                    required
                                >
                                    <option value="">-- Choose Vendor --</option>
                                    {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                                </select>
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Deposit Amount (ETB)</label>
                                <input 
                                    type="number" 
                                    className="modern-input" 
                                    value={walletForm.DepositAmount} 
                                    onChange={e => setWalletForm({ ...walletForm, DepositAmount: e.target.value })} 
                                    placeholder="Enter Amount" 
                                    required
                                />
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Payment Method</label>
                                <select 
                                    className="modern-input" 
                                    value={walletForm.PaymentMethodIds[0] || ''} 
                                    onChange={e => setWalletForm({ ...walletForm, PaymentMethodIds: e.target.value ? [e.target.value] : [] })}
                                    required
                                >
                                    <option value="">-- Select Method --</option>
                                    {paymentMethods.map(pm => <option key={pm.id} value={pm.id}>{pm.name}</option>)}
                                </select>
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Reference No / Tx ID</label>
                                <input 
                                    className="modern-input" 
                                    value={walletForm.ReferenceNo} 
                                    onChange={e => setWalletForm({ ...walletForm, ReferenceNo: e.target.value })} 
                                    placeholder="Reference No..." 
                                />
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Deposit Date</label>
                                <input 
                                    type="date" 
                                    className="modern-input" 
                                    value={walletForm.DepositDate} 
                                    onChange={e => setWalletForm({ ...walletForm, DepositDate: e.target.value })} 
                                    required
                                />
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Notes</label>
                                <textarea 
                                    className="modern-input" 
                                    value={walletForm.Notes} 
                                    onChange={e => setWalletForm({ ...walletForm, Notes: e.target.value })} 
                                    placeholder="Enter notes..."
                                />
                            </div>
                            <div className="form-actions p-4 border-0 d-flex justify-content-end gap-3" style={{ background: '#fff' }}>
                                <button type="button" className="btn-modern btn-secondary px-5" style={{ borderRadius: '12px' }} onClick={() => setShowWalletModal(false)}>Cancel</button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-primary px-5 py-3" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', boxShadow: '0 8px 20px rgba(16,185,129,0.3)', opacity: isSaving ? 0.65 : 1 }}>
                                    {isSaving ? 'Saving...' : (isEditingWalletDeposit ? 'Update Deposit' : 'Save Deposit')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showApplyWalletModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal" style={{ maxWidth: '600px', width: '90%' }}>
                        <div className="modal-header">
                            <h3 className="modal-title" style={{ fontWeight: 800 }}>Apply Vendor Wallet Balance</h3>
                            <button className="action-btn text-muted" onClick={() => setShowApplyWalletModal(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleApplyWallet} className="modern-form p-4">
                            <div className="mb-3">
                                <div className="alert alert-info">
                                    Apply pre-deposited wallet balance to settle outstanding credit purchases.
                                    <br />
                                    <strong>Available Wallet Balance: </strong>
                                    {formatNumber(parseFloat(vendorBalances.find(v => v.id === applyWalletForm.VendorId)?.walletBalance || 0))} ETB
                                </div>
                            </div>
                            <div className="mb-3">
                                <label className="premium-label">Select Credit Purchase ID</label>
                                <select 
                                    className="modern-input" 
                                    value={applyWalletForm.CreditPurchaseId} 
                                    onChange={e => setApplyWalletForm({ ...applyWalletForm, CreditPurchaseId: e.target.value })}
                                    required
                                >
                                    <option value="">-- Choose Credit Purchase --</option>
                                    {vendorCredits?.filter(c => c.VendorId === applyWalletForm.VendorId && c.Status !== 'Settled').map(c => (
                                        <option key={c.PurchaseId} value={c.PurchaseId}>{c.PurchaseId} (Rem: {formatNumber(c.RemainingAmount)} ETB)</option>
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
                            <div className="d-flex justify-content-end gap-2 mt-4">
                                <button type="button" className="btn-modern btn-secondary px-4 py-2" onClick={() => setShowApplyWalletModal(false)}>Cancel</button>
                                <button type="submit" disabled={isSaving} className="btn-modern btn-success px-4 py-2">{isSaving ? 'Applying...' : 'Apply Balance'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* PURCHASE DEPOSIT DETAIL MODAL */}
            {/* ─── VENDOR OVERVIEW DETAILS MODAL ─── */}
            {showOverviewDetailModal && selectedOverviewVendor && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '600px', padding: 0 }}>
                        <div className="modal-header border-0 pb-0 pt-4 px-4">
                            <div className="d-flex align-items-center gap-3">
                                <div style={{ background: 'var(--odoo-primary-lt)', padding: '12px', borderRadius: '14px', color: 'var(--odoo-primary)' }}>
                                    <Building2 size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title" style={{ fontWeight: 800, letterSpacing: '-0.02em', margin: 0 }}>{selectedOverviewVendor.name}</h3>
                                    <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>{selectedOverviewVendor.tin ? 'TIN: ' + selectedOverviewVendor.tin : 'No TIN'} • Vendor Overview</p>
                                </div>
                            </div>
                            <button className="btn-modern btn-secondary p-2" style={{ borderRadius: '50%', width: '40px', height: '40px' }} onClick={() => setShowOverviewDetailModal(false)}><X size={20} /></button>
                        </div>
                        
                        <div className="modal-body px-4 py-4">
                            {/* Cards Removed */}
                        </div>
                        
                        <div className="modal-footer d-flex gap-3 justify-content-end p-4 border-top" style={{ background: '#f8fafc', borderRadius: '0 0 16px 16px' }}>
                            <button className="btn-modern btn-secondary px-4 py-2" onClick={() => setShowOverviewDetailModal(false)}>Close</button>
                            
                            <button className="btn-modern btn-primary px-4 py-2 d-flex align-items-center gap-2" onClick={() => {
                                handleViewLedger(selectedOverviewVendor);
                                setShowOverviewDetailModal(false);
                            }}>
                                <ClipboardList size={18} /> View Ledger
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showPurchaseDepositDetailModal && selectedPurchaseDeposit && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '600px', width: '90%', padding: '24px' }}>
                        <div className="d-flex justify-content-between align-items-start mb-4">
                            <div>
                                <h3 className="modal-title" style={{ fontWeight: 800, margin: 0 }}>Deposit Details</h3>
                                <p className="text-muted m-0" style={{ fontSize: '0.9rem' }}>ID: {selectedPurchaseDeposit.id}</p>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowPurchaseDepositDetailModal(false)}><X size={18} /></button>
                        </div>
                        <div className="mb-4">
                            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#3b82f6', marginTop: '4px' }}>{parseFloat(selectedPurchaseDeposit.DepositAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</div>
                            <div className="text-muted mt-2" style={{ fontSize: '0.9rem' }}>Deposit for Vendor: {selectedPurchaseDeposit.vendorName || selectedPurchaseDeposit.VendorId}</div>
                        </div>
                        <div className="premium-summary-card mb-4">
                            <div className="row g-3">
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Purchase ID</span>
                                        <span className="value fw-bold">{selectedPurchaseDeposit.PurchaseId}</span>
                                    </div>
                                </div>
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Applied To Credit ID</span>
                                        <span className="value">{selectedPurchaseDeposit.AppliedToCreditId || 'N/A'}</span>
                                    </div>
                                </div>
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Reference #</span>
                                        <span className="value">{selectedPurchaseDeposit.ReferenceNo || 'N/A'}</span>
                                    </div>
                                </div>
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Deposit Date</span>
                                        <span className="value">{formatDate(selectedPurchaseDeposit.DepositDate)}</span>
                                    </div>
                                </div>
                                <div className="col-12">
                                    <div className="summary-item">
                                        <span className="label">Notes</span>
                                        <span className="value" style={{ whiteSpace: 'pre-wrap' }}>{selectedPurchaseDeposit.Notes || 'No notes provided'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="form-actions d-flex justify-content-end gap-3 mt-4 pt-3 border-top">
                            {canEdit && (
                                <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} onClick={() => {
                                    setIsEditingPurchaseDeposit(true);
                                    setEditingPurchaseDepositId(selectedPurchaseDeposit.id);
                                    setDepositForm({
                                        PurchaseId: selectedPurchaseDeposit.PurchaseId,
                                        VendorId: selectedPurchaseDeposit.VendorId,
                                        DepositAmount: selectedPurchaseDeposit.DepositAmount,
                                        PaymentMethodIds: typeof selectedPurchaseDeposit.PaymentMethodIds === 'string' ? JSON.parse(selectedPurchaseDeposit.PaymentMethodIds) : selectedPurchaseDeposit.PaymentMethodIds || [],
                                        ReferenceNo: selectedPurchaseDeposit.ReferenceNo || '',
                                        DepositDate: new Date(selectedPurchaseDeposit.DepositDate).toISOString().split('T')[0],
                                        Notes: selectedPurchaseDeposit.Notes || ''
                                    });
                                    setShowPurchaseDepositDetailModal(false);
                                    setShowDepositModal(true);
                                }}>
                                    <Edit2 size={16} style={{ color: '#f59e0b' }} /> Edit
                                </button>
                            )}
                            {canDelete && (
                                <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} onClick={() => {
                                    if (window.confirm('Delete this deposit?')) {
                                        handleDeletePurchaseDeposit(selectedPurchaseDeposit.id);
                                    }
                                }}>
                                    <Trash2 size={16} style={{ color: '#ef4444' }} /> Delete
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* WALLET DEPOSIT DETAIL MODAL */}
            {showWalletDepositDetailModal && selectedWalletDeposit && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '600px', width: '90%', padding: '24px' }}>
                        <div className="d-flex justify-content-between align-items-start mb-4">
                            <div>
                                <h3 className="modal-title" style={{ fontWeight: 800, margin: 0 }}>Wallet Deposit Details</h3>
                                <p className="text-muted m-0" style={{ fontSize: '0.9rem' }}>ID: {selectedWalletDeposit.id}</p>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b' }} onClick={() => setShowWalletDepositDetailModal(false)}><X size={18} /></button>
                        </div>
                        <div className="mb-4">
                            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>{parseFloat(selectedWalletDeposit.AvailableBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</div>
                            <div className="text-muted mt-2" style={{ fontSize: '0.9rem' }}>Available Balance out of {parseFloat(selectedWalletDeposit.DepositAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB Deposited</div>
                        </div>
                        <div className="premium-summary-card mb-4">
                            <div className="row g-3">
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Vendor</span>
                                        <span className="value fw-bold">{selectedWalletDeposit.vendorName || selectedWalletDeposit.VendorId}</span>
                                    </div>
                                </div>
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Used Amount</span>
                                        <span className="value fw-bold text-warning">{parseFloat(selectedWalletDeposit.UsedAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB</span>
                                    </div>
                                </div>
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Reference #</span>
                                        <span className="value">{selectedWalletDeposit.ReferenceNo || 'N/A'}</span>
                                    </div>
                                </div>
                                <div className="col-sm-6">
                                    <div className="summary-item">
                                        <span className="label">Deposit Date</span>
                                        <span className="value">{formatDate(selectedWalletDeposit.DepositDate)}</span>
                                    </div>
                                </div>
                                <div className="col-12">
                                    <div className="summary-item">
                                        <span className="label">Notes</span>
                                        <span className="value" style={{ whiteSpace: 'pre-wrap' }}>{selectedWalletDeposit.Notes || 'No notes provided'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="form-actions d-flex justify-content-end gap-3 mt-4 pt-3 border-top">
                            {canEdit && (
                                <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} onClick={() => {
                                    setIsEditingWalletDeposit(true);
                                    setEditingWalletDepositId(selectedWalletDeposit.id);
                                    setWalletForm({
                                        VendorId: selectedWalletDeposit.VendorId,
                                        DepositAmount: selectedWalletDeposit.DepositAmount,
                                        PaymentMethodIds: typeof selectedWalletDeposit.PaymentMethodIds === 'string' ? JSON.parse(selectedWalletDeposit.PaymentMethodIds) : selectedWalletDeposit.PaymentMethodIds || [],
                                        ReferenceNo: selectedWalletDeposit.ReferenceNo || '',
                                        DepositDate: new Date(selectedWalletDeposit.DepositDate).toISOString().split('T')[0],
                                        Notes: selectedWalletDeposit.Notes || ''
                                    });
                                    setShowWalletDepositDetailModal(false);
                                    setShowWalletModal(true);
                                }}>
                                    <Edit2 size={16} style={{ color: '#f59e0b' }} /> Edit
                                </button>
                            )}
                            {canDelete && (
                                <button className="btn-modern btn-secondary d-flex align-items-center gap-2" style={{ padding: '8px 16px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px' }} onClick={() => {
                                    if (window.confirm('Delete this wallet deposit?')) {
                                        handleDeleteWalletDeposit(selectedWalletDeposit.id);
                                    }
                                }}>
                                    <Trash2 size={16} style={{ color: '#ef4444' }} /> Delete
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* PAYMENT METHODS MANAGEMENT MODAL */}
            {showPMModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal" style={{ maxWidth: '600px', width: '90%' }}>
                        <div className="modal-header d-flex justify-content-between align-items-center">
                            <h3 className="modal-title" style={{ fontWeight: 800 }}>Payment Methods & Bank Accounts</h3>
                            <button className="action-btn text-muted" onClick={() => setShowPMModal(false)}><X size={20} /></button>
                        </div>
                        <div className="modal-body p-4">
                            {/* Form to Add/Edit */}
                            <form onSubmit={handleSavePM} className="mb-4 p-3 glass-panel" style={{ borderRadius: '12px' }}>
                                <h6 style={{ fontWeight: 700, marginBottom: '12px' }}>{pmFormData.id ? 'Edit Payment Method' : 'Add New Payment Method / Bank'}</h6>
                                <div className="row g-3">
                                    <div className="col-md-7">
                                        <label className="premium-label">Method / Bank Name</label>
                                        <input 
                                            className="modern-input" 
                                            value={pmFormData.name} 
                                            onChange={e => setPmFormData({ ...pmFormData, name: e.target.value })} 
                                            placeholder="e.g. CBE, Telebirr, Cash" 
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
                                            Cancel Edit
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
                            <h6 style={{ fontWeight: 700, marginBottom: '12px' }}>Existing Methods</h6>
                            <div className="table-responsive">
                                <table className="premium-table w-100">
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Account #</th>
                                            <th className="text-end">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paymentMethods.map(pm => (
                                            <tr key={pm.id}>
                                                <td style={{ fontWeight: 600 }}>{pm.name}</td>
                                                <td>{pm.AccountNo || '---'}</td>
                                                <td className="text-end">
                                                    {canEdit && (
                                                        <button 
                                                            className="action-btn me-2" 
                                                            style={{ color: '#f59e0b' }} 
                                                            onClick={() => setPmFormData({ id: pm.id, name: pm.name, AccountNo: pm.AccountNo || '' })}
                                                        >
                                                            <Edit2 size={15} />
                                                        </button>
                                                    )}
                                                    {canDelete && (
                                                        <button 
                                                            className="action-btn" 
                                                            style={{ color: '#ef4444' }} 
                                                            onClick={() => handleDeletePM(pm.id)}
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    )}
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

            <QRScannerModal 
                isOpen={showScanner} 
                onClose={() => setShowScanner(false)} 
                onScan={handleScan} 
            />
        </div>
);
};

export default Purchases;
