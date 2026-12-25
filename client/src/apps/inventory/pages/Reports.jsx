import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
    BarChart3, TrendingUp, ShoppingBag, ShoppingCart, Package, DollarSign,
    FileText, Calendar, Filter, Download, Printer, RefreshCw, ArrowUpRight,
    ArrowDownRight, CheckCircle2, Clock, XCircle, AlertTriangle, ShieldCheck,
    Search, Layers, Sparkles, Building2, Users, UserCheck, ChevronDown, ChevronUp
} from 'lucide-react';
import API_URL from '../config';
import { useLanguage } from '../../../context/LanguageContext';
import ResponsiveTabs from '../components/ResponsiveTabs';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';

const API_REPORTS = `${API_URL}/reports`;

const ALL_REPORT_TABS = [
    { id: 'sales', key: 'reports.salesRevenue', label: 'Sales & Revenue', icon: <DollarSign size={15} /> },
    { id: 'top_selling', key: 'reports.topSelling', label: 'Top Selling Items', icon: <TrendingUp size={15} /> },
    { id: 'conversion', key: 'reports.proformaConversion', label: 'Proforma Conversion', icon: <Sparkles size={15} /> },
    { id: 'purchases', key: 'reports.purchasesProcurement', label: 'Purchases & Procurement', icon: <ShoppingBag size={15} /> },
    { id: 'valuation', key: 'reports.inventoryValuation', label: 'Inventory Stock Valuation', icon: <Package size={15} /> },
    { id: 'item_ledger', key: 'reports.itemLedger', label: 'Item Ledger Warehouse', icon: <Layers size={15} /> },
    { id: 'item_sp_ledger', key: 'reports.itemSpLedger', label: 'Item Ledger', icon: <ShoppingBag size={15} /> },
    { id: 'tax', key: 'reports.taxCompliance', label: 'VAT & Tax Compliance', icon: <ShieldCheck size={15} /> }
];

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
        (opt.label || '').toLowerCase().includes(searchTerm.toLowerCase())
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

const Reports = ({ user: propUser }) => {
    const { t } = useLanguage();

    const user = propUser || (() => {
        try {
            return JSON.parse(localStorage.getItem('user'));
        } catch (e) {
            return null;
        }
    })();

    const allowedReportTabs = useMemo(() => {
        return ALL_REPORT_TABS.filter(tab => hasTabPermission(user, 'reports', tab.id));
    }, [user]);

    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'reports', ALL_REPORT_TABS.map(t => t.id), 'sales'));

    useEffect(() => {
        if (allowedReportTabs.length > 0 && !allowedReportTabs.some(t => t.id === activeTab)) {
            setActiveTab(allowedReportTabs[0].id);
        }
    }, [allowedReportTabs, activeTab]);

    const [loading, setLoading] = useState(false);
    
    // Global Date Filter
    const [datePreset, setDatePreset] = useState('30days'); // 'today', '7days', '30days', 'month', 'year', 'custom'
    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        return d.toISOString().split('T')[0];
    });
    const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);

    // Data States
    const [salesData, setSalesData] = useState({ summary: {}, sales: [], dailyTrends: [] });
    const [topSellingData, setTopSellingData] = useState({ items: [] });
    const [conversionData, setConversionData] = useState({ metrics: {}, proformas: [] });
    const [purchasesData, setPurchasesData] = useState({ summary: {}, purchases: [], topPurchasedItems: [] });
    const [valuationData, setValuationData] = useState({ summary: {}, items: [] });
    const [taxData, setTaxData] = useState({ salesTax: {}, purchasesTax: {}, netVATPayable: 0 });

    // Item Ledger State
    const [inventoryItems, setInventoryItems] = useState([]);
    const [bincardsData, setBincardsData] = useState([]);
    const [selectedItemLedgerId, setSelectedItemLedgerId] = useState('');

    // Filter term for table searching
    const [searchTerm, setSearchTerm] = useState('');

    // Sales Sub-Tab State: 'ledger' | 'agents' | 'buyers'
    const [salesSubTab, setSalesSubTab] = useState('ledger');
    const [selectedSalesAgentId, setSelectedSalesAgentId] = useState('ALL');
    const [selectedBuyerId, setSelectedBuyerId] = useState('ALL');

    // DataTable Refs
    const salesTableRef = useRef(null);
    const agentInvoicesTableRef = useRef(null);
    const buyerInvoicesTableRef = useRef(null);
    const topSellingTableRef = useRef(null);
    const conversionTableRef = useRef(null);
    const purchasesTableRef = useRef(null);
    const topPurchasedTableRef = useRef(null);
    const valuationTableRef = useRef(null);

    const dtSalesRef = useRef(null);
    const dtAgentInvoicesRef = useRef(null);
    const dtBuyerInvoicesRef = useRef(null);
    const dtTopSellingRef = useRef(null);
    const dtConversionRef = useRef(null);
    const dtPurchasesRef = useRef(null);
    const dtTopPurchasedRef = useRef(null);
    const dtValuationRef = useRef(null);

    const itemLedgerTableRef = useRef(null);
    const dtItemLedgerRef = useRef(null);
    const itemSpTableRef = useRef(null);
    const dtItemSpRef = useRef(null);

    // Initialize DataTable on data / tab change
    useEffect(() => {
        if (!window.$ || !window.$.fn.DataTable) return;
        
        if (window.$.fn.dataTable) {
            window.$.fn.dataTable.ext.errMode = 'none';
        }

        const timer = setTimeout(() => {
            if (!window.$ || !window.$.fn.DataTable) return;

            const initDT = (tableRef, instanceRef, defaultOrder = [[0, 'desc']]) => {
                if (tableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                    if (instanceRef.current) {
                        try { instanceRef.current.destroy(); } catch (e) {}
                        instanceRef.current = null;
                    }
                    instanceRef.current = window.$(tableRef.current).DataTable({
                        paging: true,
                        searching: true,
                        pageLength: 10,
                        order: defaultOrder,
                        responsive: true,
                        autoWidth: false,
                        destroy: true,
                        dom: 'Blfrtip',
                        lengthMenu: [10, 25, 50, 100],
                        buttons: [
                            { extend: 'copy', className: 'custom-dt-button' },
                            { extend: 'csv', className: 'custom-dt-button', title: `${activeTab}_Report` },
                            { extend: 'excel', className: 'custom-dt-button', title: `${activeTab}_Report` },
                            { extend: 'pdf', className: 'custom-dt-button', title: `${activeTab}_Report`, orientation: 'landscape' },
                            { extend: 'print', className: 'custom-dt-button' }
                        ],
                        language: { emptyTable: 'No records found' }
                    });
                }
            };

            if (activeTab === 'sales') {
                if (salesSubTab === 'ledger' && salesData.sales?.length) {
                    initDT(salesTableRef, dtSalesRef, [[1, 'desc']]);
                } else if (salesSubTab === 'agents') {
                    initDT(agentInvoicesTableRef, dtAgentInvoicesRef, [[1, 'desc']]);
                } else if (salesSubTab === 'buyers') {
                    initDT(buyerInvoicesTableRef, dtBuyerInvoicesRef, [[1, 'desc']]);
                }
            } else if (activeTab === 'top_selling' && topSellingData.items?.length) {
                initDT(topSellingTableRef, dtTopSellingRef, [[0, 'asc']]);
            } else if (activeTab === 'conversion' && conversionData.proformas?.length) {
                initDT(conversionTableRef, dtConversionRef, [[1, 'desc']]);
            } else if (activeTab === 'purchases') {
                if (purchasesData.purchases?.length) initDT(purchasesTableRef, dtPurchasesRef, [[1, 'desc']]);
                if (purchasesData.topPurchasedItems?.length) initDT(topPurchasedTableRef, dtTopPurchasedRef, [[4, 'desc']]);
            } else if (activeTab === 'valuation' && valuationData.items?.length) {
                initDT(valuationTableRef, dtValuationRef, [[6, 'desc']]);
            } else if (activeTab === 'item_ledger') {
                initDT(itemLedgerTableRef, dtItemLedgerRef, [[0, 'desc']]);
            } else if (activeTab === 'item_sp_ledger') {
                initDT(itemSpTableRef, dtItemSpRef, [[0, 'desc']]);
            }
        }, 150);

        return () => {
            clearTimeout(t);
        };
    }, [activeTab, salesSubTab, selectedSalesAgentId, selectedBuyerId, salesData, topSellingData, conversionData, purchasesData, valuationData, bincardsData, selectedItemLedgerId]);

    // Handle Preset Date changes
    const applyDatePreset = (preset) => {
        setDatePreset(preset);
        const today = new Date();
        const end = today.toISOString().split('T')[0];
        let start = new Date();

        if (preset === 'today') {
            start = today;
        } else if (preset === '7days') {
            start.setDate(today.getDate() - 7);
        } else if (preset === '30days') {
            start.setDate(today.getDate() - 30);
        } else if (preset === 'month') {
            start = new Date(today.getFullYear(), today.getMonth(), 1);
        } else if (preset === 'year') {
            start = new Date(today.getFullYear(), 0, 1);
        }

        if (preset !== 'custom') {
            setStartDate(start.toISOString().split('T')[0]);
            setEndDate(end);
        }
    };

    // Load Data based on active tab & date range
    const fetchReportData = async () => {
        setLoading(true);
        try {
            const params = { startDate, endDate };
            if (activeTab === 'sales') {
                const res = await axios.get(`${API_REPORTS}/sales`, { params });
                setSalesData(res.data);
            } else if (activeTab === 'top_selling') {
                const res = await axios.get(`${API_REPORTS}/top-selling`, { params });
                setTopSellingData(res.data);
            } else if (activeTab === 'conversion') {
                const res = await axios.get(`${API_REPORTS}/proforma-conversion`, { params });
                setConversionData(res.data);
            } else if (activeTab === 'purchases') {
                const res = await axios.get(`${API_REPORTS}/purchases`, { params });
                setPurchasesData(res.data);
            } else if (activeTab === 'valuation') {
                const res = await axios.get(`${API_REPORTS}/inventory-valuation`);
                setValuationData(res.data);
            } else if (activeTab === 'tax') {
                const res = await axios.get(`${API_REPORTS}/tax-compliance`, { params });
                setTaxData(res.data);
            } else if (activeTab === 'item_ledger' || activeTab === 'item_sp_ledger') {
                const [invRes, binRes] = await Promise.all([
                    axios.get(`${API_URL}/inventory/items`),
                    axios.get(`${API_URL}/inventory/bincards`)
                ]);
                setInventoryItems(invRes.data);
                setBincardsData(binRes.data);
            }
        } catch (err) {
            console.error('Error fetching report:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReportData();
    }, [activeTab, startDate, endDate]);

    // Formatters
    const fmt = (num, decimals = 2) => {
        if (num === null || num === undefined || isNaN(num)) return '0.00';
        return Number(num).toLocaleString('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
    };

    // PDF Export Engine
    const exportToPDF = () => {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
        const titleMap = {
            sales: 'Sales & Revenue Statement',
            top_selling: 'Top Selling Products & Performance Ranking',
            conversion: 'Proforma to Sales Conversion Pipeline',
            purchases: 'Procurement & Vendor Spend Analysis',
            valuation: 'Inventory Valuation & Asset Report',
            tax: 'VAT & Tax Compliance Statement'
        };

        const reportTitle = titleMap[activeTab] || 'Business Report';

        // Header Branding
        doc.setFillColor(15, 23, 42); // slate-900
        doc.rect(0, 0, doc.internal.pageSize.getWidth(), 55, 'F');
        
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text('INVENTORY V8 ENTERPRISE SUITE', 40, 26);
        
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(reportTitle.toUpperCase(), 40, 44);

        doc.setFontSize(8.5);
        doc.text(`Period: ${startDate} to ${endDate} | Generated: ${new Date().toLocaleString()}`, doc.internal.pageSize.getWidth() - 40, 44, { align: 'right' });

        let headers = [];
        let body = [];

        if (activeTab === 'sales') {
            headers = [['Invoice #', 'Date', 'Customer (Buyer)', 'Sales Agent', 'Pay Mode', 'FS / Ref #', 'Subtotal (ETB)', 'VAT 15%', 'Total (ETB)']];
            body = (salesData.sales || []).map(s => [
                `#${s.ID}`,
                s.Date ? s.Date.split('T')[0] : '',
                `${s.customerName || 'Walk-in'}\n(ID: ${s.CustomerId || 'WALK-IN'})`,
                `${s.cashierName || 'System'}\n(User #${s.userId || '—'})`,
                s.paymentMethodName || 'Direct',
                s.FsNumber || s.RefNumber || '---',
                fmt(s.SubPric),
                fmt(s.VAT),
                `${fmt(s.TotalPrice)} ETB`
            ]);
        } else if (activeTab === 'top_selling') {
            headers = [['Rank', 'Product Description', 'Category & Model', 'Units Sold', 'Avg Unit Price (ETB)', 'Total Revenue (ETB)', 'Current Stock']];
            body = (topSellingData.items || []).map((i, idx) => [
                `#${idx + 1}`,
                i.description,
                `${i.categoryName || 'General'} ${i.modelName ? `• ${i.modelName}` : ''}`,
                `${fmt(i.totalQuantitySold, 0)} ${i.unitName || ''}`,
                fmt(i.avgUnitPrice),
                `${fmt(i.totalRevenue)} ETB`,
                `${fmt(i.currentStock, 0)} units`
            ]);
        } else if (activeTab === 'conversion') {
            headers = [['Proforma #', 'Issue Date', 'Customer', 'Status', 'Quoted Amount (ETB)', 'Finalized Sale', 'Sale Revenue (ETB)']];
            body = (conversionData.proformas || []).map(p => [
                `#${p.ID}`,
                p.Date ? p.Date.split('T')[0] : '',
                p.customerName || 'Standard Customer',
                p.Status || 'Pending',
                `${fmt(p.TotalPrice)} ETB`,
                p.convertedSaleId ? `Invoice #${p.convertedSaleId}` : 'Not Converted',
                p.saleTotal ? `${fmt(p.saleTotal)} ETB` : '—'
            ]);
        } else if (activeTab === 'purchases') {
            headers = [['PO #', 'Date', 'Vendor', 'FS Number', 'Payment Mode', 'Subtotal (ETB)', 'VAT (ETB)', 'Total Spend (ETB)']];
            body = (purchasesData.purchases || []).map(p => [
                `#${p.ID}`,
                p.Date ? p.Date.split('T')[0] : '',
                p.vendorName || '',
                p.FsNumber || '---',
                p.paymentMethodName || '',
                fmt(p.SubPric),
                fmt(p.VAT),
                `${fmt(p.TotalPrice)} ETB`
            ]);
        } else if (activeTab === 'valuation') {
            headers = [['Description', 'Category & Model', 'On Hand', 'Available', 'Unit Price (ETB)', 'Retail Valuation (ETB)']];
            body = (valuationData.items || []).map(i => [
                i.description,
                `${i.categoryName || 'General'} ${i.modelName ? `• ${i.modelName}` : ''}`,
                `${fmt(i.onHand, 0)} ${i.unitName || ''}`,
                `${fmt(i.available, 0)} ${i.unitName || ''}`,
                fmt(i.unitPrice),
                `${fmt(i.totalRetailValuation)} ETB`
            ]);
        } else if (activeTab === 'tax') {
            headers = [['Tax Component', 'Taxable Base Amount (ETB)', 'Calculated Tax (ETB)']];
            body = [
                ['Output VAT (15% Collected on Sales)', fmt(taxData.salesTax?.taxableSalesSubtotal), `${fmt(taxData.salesTax?.outputVAT)} ETB`],
                ['Input VAT (15% Paid on Purchases)', fmt(taxData.purchasesTax?.taxablePurchaseSubtotal), `${fmt(taxData.purchasesTax?.inputVAT)} ETB`],
                ['Net VAT Payable / (Refundable)', '—', `${fmt(taxData.netVATPayable)} ETB`],
                ['Withholding Tax Withheld (2%)', '—', `${fmt(taxData.salesTax?.totalWithholdingCollected)} ETB`]
            ];
        }

        autoTable(doc, {
            head: headers,
            body: body,
            startY: 70,
            theme: 'striped',
            headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 8.5 },
            styles: { fontSize: 8, cellPadding: 5, overflow: 'linebreak' },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            margin: { left: 30, right: 30 },
            didDrawPage: (data) => {
                const pageCount = doc.internal.getNumberOfPages();
                doc.setFontSize(8);
                doc.setTextColor(148, 163, 184);
                doc.text(
                    `Page ${data.pageNumber} of ${pageCount} — Confidential Business Record`,
                    doc.internal.pageSize.getWidth() / 2,
                    doc.internal.pageSize.getHeight() - 15,
                    { align: 'center' }
                );
            }
        });

        const fileName = `${reportTitle.replace(/\s+/g, '_')}_${startDate}_to_${endDate}.pdf`;
        doc.save(fileName);
    };

    // Export to Excel Engine
    const exportToExcel = () => {
        let sheetData = [];
        let fileName = `Report_${activeTab}_${startDate}_to_${endDate}.xlsx`;

        if (activeTab === 'sales') {
            sheetData = (salesData.sales || []).map(s => ({
                'Invoice #': `#${s.ID}`,
                'Date': s.Date ? s.Date.split('T')[0] : '',
                'Customer ID': s.CustomerId || 'WALK-IN',
                'Customer': s.customerName || 'Walk-in Customer',
                'TIN': s.customerTin || '',
                'Sales Agent / Cashier': s.cashierName ? `${s.cashierName} (User #${s.userId || '—'})` : 'System',
                'Payment Method': s.paymentMethodName || '',
                'FS Number': s.FsNumber || '',
                'Ref Number': s.RefNumber || '',
                'Units Sold': s.totalQuantity || 0,
                'Subtotal (ETB)': parseFloat(s.SubPric) || 0,
                'VAT 15% (ETB)': parseFloat(s.VAT) || 0,
                'Withholding (ETB)': parseFloat(s.Withholding) || 0,
                'Total Revenue (ETB)': parseFloat(s.TotalPrice) || 0
            }));
        } else if (activeTab === 'top_selling') {
            sheetData = (topSellingData.items || []).map((i, idx) => ({
                'Rank': idx + 1,
                'Item Code': i.itemCode || '',
                'Description': i.description || '',
                'Category': i.categoryName || '',
                'Model': i.modelName || '',
                'Unit': i.unitName || '',
                'Qty Sold': parseFloat(i.totalQuantitySold) || 0,
                'Avg Unit Price': parseFloat(i.avgUnitPrice) || 0,
                'Total VAT (ETB)': parseFloat(i.totalVAT) || 0,
                'Total Revenue (ETB)': parseFloat(i.totalRevenue) || 0,
                'Current Stock': parseFloat(i.currentStock) || 0
            }));
        } else if (activeTab === 'conversion') {
            sheetData = (conversionData.proformas || []).map(p => ({
                'Proforma #': `#${p.ID}`,
                'Issue Date': p.Date ? p.Date.split('T')[0] : '',
                'Valid Till': p.ExpirationDate ? p.ExpirationDate.split('T')[0] : '',
                'Customer': p.customerName || '',
                'Status': p.Status || 'Pending',
                'Quoted Total (ETB)': parseFloat(p.TotalPrice) || 0,
                'Converted to Sale': p.convertedSaleId ? `Invoice #${p.convertedSaleId}` : 'No',
                'Sale Revenue (ETB)': p.saleTotal ? parseFloat(p.saleTotal) : 0
            }));
        } else if (activeTab === 'purchases') {
            sheetData = (purchasesData.purchases || []).map(p => ({
                'PO #': `#${p.ID}`,
                'Date': p.Date ? p.Date.split('T')[0] : '',
                'Vendor': p.vendorName || '',
                'Invoice #': p.InvoiceNo || '',
                'FS Number': p.FsNumber || '',
                'Payment Mode': p.paymentMethodName || '',
                'Total Spend (ETB)': parseFloat(p.TotalPrice) || 0,
                'Subtotal (ETB)': parseFloat(p.SubPric) || 0,
                'VAT (ETB)': parseFloat(p.VAT) || 0
            }));
        } else if (activeTab === 'valuation') {
            sheetData = (valuationData.items || []).map(i => ({
                'Item Code': i.itemCode || '',
                'Description': i.description || '',
                'Category': i.categoryName || '',
                'Unit Cost (ETB)': parseFloat(i.unitCost) || 0,
                'Retail Price (ETB)': parseFloat(i.unitPrice) || 0,
                'On Hand Qty': parseFloat(i.onHand) || 0,
                'Available Qty': parseFloat(i.available) || 0,
                'Cost Valuation (ETB)': parseFloat(i.totalCostValuation) || 0,
                'Retail Valuation (ETB)': parseFloat(i.totalRetailValuation) || 0
            }));
        } else if (activeTab === 'tax') {
            sheetData = [
                { 'Category': 'Output VAT (Collected on Sales)', 'Taxable Base': taxData.salesTax?.taxableSalesSubtotal || 0, 'Tax Amount (ETB)': taxData.salesTax?.outputVAT || 0 },
                { 'Category': 'Input VAT (Paid on Purchases)', 'Taxable Base': taxData.purchasesTax?.taxablePurchaseSubtotal || 0, 'Tax Amount (ETB)': taxData.purchasesTax?.inputVAT || 0 },
                { 'Category': 'Net VAT Payable / (Refundable)', 'Taxable Base': '-', 'Tax Amount (ETB)': taxData.netVATPayable || 0 },
                { 'Category': 'Withholding Tax Withheld', 'Taxable Base': '-', 'Tax Amount (ETB)': taxData.salesTax?.totalWithholdingCollected || 0 }
            ];
        }

        const ws = XLSX.utils.json_to_sheet(sheetData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Report Data');
        XLSX.writeFile(wb, fileName);
    };

    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="page-container" style={{ padding: '24px 30px', maxWidth: '1400px', margin: '0 auto' }}>
            {/* Header Title & Actions */}
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4 no-print">
                <div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.03em', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <BarChart3 size={28} color="#3b82f6" />
                        {t('reports.title', 'Reports & Enterprise Analytics')}
                    </h1>
                    <p style={{ color: '#64748b', fontSize: '0.9rem', margin: '4px 0 0' }}>
                        {t('reports.subtitle', 'Comprehensive insights across revenue, product performance, conversion pipelines, inventory valuation, and tax compliance.')}
                    </p>
                </div>

                {allowedReportTabs.length > 0 && (
                    <div className="d-flex gap-2">
                        <button className="btn-modern btn-secondary" onClick={handlePrint} style={{ background: '#fff', border: '1px solid #e2e8f0' }}>
                            <Printer size={15} /> {t('Print', 'Print')}
                        </button>
                        <button className="btn-modern btn-secondary" onClick={exportToPDF} style={{ background: '#fff', border: '1px solid #e2e8f0', color: '#ef4444' }}>
                            <FileText size={15} color="#ef4444" /> {t('reports.exportPDF', 'Export PDF')}
                        </button>
                        <button className="btn-modern btn-primary" onClick={exportToExcel} style={{ background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none' }}>
                            <Download size={15} /> {t('reports.exportExcel', 'Export Excel (.xlsx)')}
                        </button>
                    </div>
                )}
            </div>

            {/* Filter Toolbar (Presets & Date Pickers) */}
            {allowedReportTabs.length > 0 && (
                <div className="no-print mb-4" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '16px 20px', boxShadow: '0 2px 10px rgba(0,0,0,0.02)' }}>
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
                        {/* Preset Pills */}
                        <div className="d-flex align-items-center gap-1 flex-wrap">
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginRight: '6px' }}>{t('reports.dateRange', 'Date Range')}:</span>
                            {[
                                { id: 'today', key: 'reports.today', label: 'Today' },
                                { id: '7days', key: 'reports.last7Days', label: 'Last 7 Days' },
                                { id: '30days', key: 'reports.last30Days', label: 'Last 30 Days' },
                                { id: 'month', key: 'reports.thisMonth', label: 'This Month' },
                                { id: 'year', key: 'reports.thisYear', label: 'This Year' },
                                { id: 'custom', key: 'reports.custom', label: 'Custom' }
                            ].map(p => (
                                <button
                                    key={p.id}
                                    onClick={() => applyDatePreset(p.id)}
                                    style={{
                                        border: 'none',
                                        borderRadius: '20px',
                                        padding: '5px 14px',
                                        fontSize: '0.8rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        background: datePreset === p.id ? '#3b82f6' : '#f1f5f9',
                                        color: datePreset === p.id ? '#fff' : '#475569',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    {t(p.key, p.label)}
                                </button>
                            ))}
                        </div>

                        {/* Start & End Date Inputs */}
                        <div className="d-flex align-items-center gap-2">
                            <div className="d-flex align-items-center gap-1" style={{ background: '#f8fafc', padding: '4px 10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                <Calendar size={14} color="#64748b" />
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={e => { setStartDate(e.target.value); setDatePreset('custom'); }}
                                    style={{ border: 'none', background: 'transparent', fontSize: '0.85rem', fontWeight: 600, color: '#1e293b', outline: 'none' }}
                                />
                            </div>
                            <span style={{ color: '#94a3b8', fontWeight: 600 }}>to</span>
                            <div className="d-flex align-items-center gap-1" style={{ background: '#f8fafc', padding: '4px 10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                                <Calendar size={14} color="#64748b" />
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={e => { setEndDate(e.target.value); setDatePreset('custom'); }}
                                    style={{ border: 'none', background: 'transparent', fontSize: '0.85rem', fontWeight: 600, color: '#1e293b', outline: 'none' }}
                                />
                            </div>
                            <button className="btn-modern btn-secondary p-2" onClick={fetchReportData} title="Refresh data">
                                <RefreshCw size={15} className={loading ? 'spinning' : ''} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Navigation Tabs (Sales-Style Segmented Pill Bar) */}
            {allowedReportTabs.length > 0 && (
                <div className="no-print mb-4">
                    <ResponsiveTabs activeLabel={activeTab}>
                        {allowedReportTabs.map(tab => (
                            <button
                                key={tab.id}
                                className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab.id)}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                            >
                                {tab.icon}
                                {t(tab.key, tab.label)}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>
            )}

            {/* Loading Indicator */}
            {loading && (
                <div style={{ padding: '60px 0', textAlign: 'center' }}>
                    <div className="spinner-border text-primary" role="status" style={{ width: '2.5rem', height: '2.5rem' }}></div>
                    <div style={{ marginTop: '12px', color: '#64748b', fontWeight: 600 }}>Compiling report data...</div>
                </div>
            )}

            {!loading && allowedReportTabs.length === 0 && (
                <div className="alert alert-warning text-center p-5 my-4" style={{ borderRadius: '12px' }}>
                    <AlertTriangle className="mb-2 text-warning" size={36} />
                    <h5 className="fw-bold">Access Restricted</h5>
                    <p className="text-muted mb-0">You do not have permission to view any reports.</p>
                </div>
            )}

            {!loading && allowedReportTabs.length > 0 && (
                <div>
                    {/* ═══════════════════ TAB: ITEM LEDGER ═══════════════════ */}
                    {activeTab === 'item_ledger' && hasTabPermission(user, 'reports', 'item_ledger') && (
                        <div>
                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }} className="mb-4">
                                <div className="d-flex justify-content-between align-items-center flex-wrap mb-3">
                                    <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Item Ledger Warehouse</span>
                                    <div style={{ width: '300px' }}>
                                        <SearchableSelect 
                                            options={inventoryItems.map(item => ({
                                                value: item.id.toString(),
                                                label: `${item.description} (Code: ${item.id})`
                                            }))}
                                            value={selectedItemLedgerId} 
                                            onChange={(val) => setSelectedItemLedgerId(val)}
                                            placeholder="-- Select an Item --"
                                        />
                                    </div>
                                </div>
                                <div className="table-responsive" key={selectedItemLedgerId || 'empty'}>
                                            <table ref={itemLedgerTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                                <thead style={{ background: '#f8fafc' }}>
                                                    <tr>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Date</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Transaction Ref</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Warehouse</th>
                                                        <th className="text-center" style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Stock IN (+)</th>
                                                        <th className="text-center" style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Stock OUT (-)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Processed By</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {bincardsData.filter(b => b.itemId === selectedItemLedgerId).map((bin, i) => (
                                                        <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                            <td style={{ padding: '12px 16px' }}>{new Date(bin.date).toLocaleDateString()}</td>
                                                            <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }}>{bin.referenceId || 'N/A'}</td>
                                                            <td style={{ padding: '12px 16px' }}><span className="badge" style={{ background: '#f1f5f9', color: '#475569', fontSize: '0.75rem' }}>{bin.warehouseName || 'Unknown'}</span></td>
                                                            <td className="text-center" style={{ padding: '12px 16px', color: '#10b981', fontWeight: 700 }}>{parseFloat(bin.quantityIn) > 0 ? `+${parseFloat(bin.quantityIn)}` : '-'}</td>
                                                            <td className="text-center" style={{ padding: '12px 16px', color: '#ef4444', fontWeight: 700 }}>{parseFloat(bin.quantityOut) > 0 ? `-${parseFloat(bin.quantityOut)}` : '-'}</td>
                                                            <td style={{ padding: '12px 16px' }}>{bin.userName || 'System'}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════ TAB: ITEM SALES & PURCHASES ═══════════════════ */}
                    {activeTab === 'item_sp_ledger' && hasTabPermission(user, 'reports', 'item_sp_ledger') && (
                        <div>
                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }} className="mb-4">
                                <div className="d-flex justify-content-between align-items-center flex-wrap mb-3">
                                    <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Item Ledger</span>
                                    <div style={{ width: '300px' }}>
                                        <SearchableSelect 
                                            options={inventoryItems.map(item => ({
                                                value: item.id.toString(),
                                                label: `${item.description} (Code: ${item.id})`
                                            }))}
                                            value={selectedItemLedgerId} 
                                            onChange={(val) => setSelectedItemLedgerId(val)}
                                            placeholder="-- Select an Item --"
                                        />
                                    </div>
                                </div>
                                <div className="table-responsive" key={selectedItemLedgerId || 'empty_sp'}>
                                    <table ref={itemSpTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                        <thead style={{ background: '#f8fafc' }}>
                                            <tr>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Date</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Reference</th>
                                                <th className="text-center" style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Stock IN (+)</th>
                                                <th className="text-center" style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Stock OUT (-)</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Processed By</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {bincardsData.filter(b => {
                                                if (b.itemId !== selectedItemLedgerId) return false;
                                                const ref = b.referenceId || '';
                                                if (ref.startsWith('ADJ-') || ref.startsWith('TRA-') || ref.startsWith('PROD-') || ref.startsWith('WTR-') || ref.startsWith('BEG-')) return false;
                                                if (ref.startsWith('DEL-') && !b.LinkedSalesId) return false;
                                                return true;
                                            }).map((bin, i) => {
                                                const isSale = parseFloat(bin.quantityOut) > 0;
                                                const qty = isSale ? bin.quantityOut : bin.quantityIn;
                                                let displayRef = bin.referenceId || 'N/A';
                                                if (bin.LinkedSalesId) {
                                                    displayRef = `SALE_${bin.LinkedSalesId}`;
                                                } else if (!isNaN(displayRef) && displayRef !== '') {
                                                    displayRef = isSale ? `SALE_${displayRef}` : `PUR_${displayRef}`;
                                                }
                                                return (
                                                <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '12px 16px' }}>{new Date(bin.date).toLocaleDateString()}</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }}>{displayRef}</td>
                                                    <td className="text-center" style={{ padding: '12px 16px', color: '#10b981', fontWeight: 700 }}>{parseFloat(bin.quantityIn) > 0 ? `+${parseFloat(bin.quantityIn)}` : '-'}</td>
                                                    <td className="text-center" style={{ padding: '12px 16px', color: '#ef4444', fontWeight: 700 }}>{parseFloat(bin.quantityOut) > 0 ? `-${parseFloat(bin.quantityOut)}` : '-'}</td>
                                                    <td style={{ padding: '12px 16px' }}>{bin.userName || 'System'}</td>
                                                </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════ TAB 1: SALES & REVENUE ═══════════════════ */}
                    {activeTab === 'sales' && hasTabPermission(user, 'reports', 'sales') && (
                        <div>
                            {/* Summary KPI Cards */}
                            {/* Cards Removed */}

                            {/* Sales Sub-Navigation Bar */}
                            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-4 p-2 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div className="d-flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setSalesSubTab('ledger')}
                                        className={`btn-modern ${salesSubTab === 'ledger' ? 'btn-primary' : 'btn-secondary'}`}
                                        style={{ fontSize: '0.85rem', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <FileText size={15} /> {t('reports.salesLedger', 'All Sales Ledger')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSalesSubTab('agents')}
                                        className={`btn-modern ${salesSubTab === 'agents' ? 'btn-primary' : 'btn-secondary'}`}
                                        style={{ fontSize: '0.85rem', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <UserCheck size={15} /> {t('reports.salesAgents', 'Top Sales Agents & Drill-down')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSalesSubTab('buyers')}
                                        className={`btn-modern ${salesSubTab === 'buyers' ? 'btn-primary' : 'btn-secondary'}`}
                                        style={{ fontSize: '0.85rem', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Users size={15} /> {t('reports.topBuyers', 'Top Buyers & Purchase History')}
                                    </button>
                                </div>
                                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
                                    {salesSubTab === 'ledger' && `Showing all ${salesData.sales?.length || 0} invoices`}
                                    {salesSubTab === 'agents' && `Ranked by closed revenue`}
                                    {salesSubTab === 'buyers' && `Ranked by total purchases`}
                                </div>
                            </div>

                            {/* ─────────────── SUB-TAB 1: ALL SALES LEDGER ─────────────── */}
                            {salesSubTab === 'ledger' && (
                                <div>
                                    {/* Top Customers (Best Buyers) & Top Sales Agents Quick Overview */}
                                    <div className="row g-4 mb-4">
                                        <div className="col-md-6">
                                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px', height: '100%', display: 'flex', flexDirection: 'column' }}>
                                                <div className="d-flex justify-content-between align-items-center mb-3">
                                                    <div className="d-flex align-items-center gap-2">
                                                        <Users size={18} color="#3b82f6" />
                                                        <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1rem' }}>Top Buyers (Quick View)</span>
                                                    </div>
                                                    <button onClick={() => setSalesSubTab('buyers')} className="btn-modern btn-secondary p-1 px-2" style={{ fontSize: '0.75rem' }}>
                                                        View All & Drill-down →
                                                    </button>
                                                </div>
                                                <div className="table-responsive" style={{ flex: 1 }}>
                                                    <table className="table mb-0" style={{ fontSize: '0.85rem' }}>
                                                        <thead style={{ background: '#f8fafc' }}>
                                                            <tr>
                                                                <th style={{ padding: '8px 12px', color: '#64748b' }}>Customer</th>
                                                                <th style={{ padding: '8px 12px', color: '#64748b' }} className="text-center">Deals</th>
                                                                <th style={{ padding: '8px 12px', color: '#64748b' }} className="text-end">Total Spend</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {(salesData.topCustomers || []).slice(0, 4).map((c, idx) => (
                                                                <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }} onClick={() => { setSelectedBuyerId(String(c.customerId)); setSalesSubTab('buyers'); }}>
                                                                    <td style={{ padding: '10px 12px' }}>
                                                                        <div style={{ fontWeight: 700, color: '#1e293b' }}>{c.customerName}</div>
                                                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>ID: {c.customerId}</div>
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px', fontWeight: 600 }} className="text-center">{c.invoiceCount} inv</td>
                                                                    <td style={{ padding: '10px 12px', fontWeight: 800, color: '#10b981' }} className="text-end">{fmt(c.totalSpend)} ETB</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="col-md-6">
                                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px', height: '100%', display: 'flex', flexDirection: 'column' }}>
                                                <div className="d-flex justify-content-between align-items-center mb-3">
                                                    <div className="d-flex align-items-center gap-2">
                                                        <ShieldCheck size={18} color="#8b5cf6" />
                                                        <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1rem' }}>Top Sales Agents (Quick View)</span>
                                                    </div>
                                                    <button onClick={() => setSalesSubTab('agents')} className="btn-modern btn-secondary p-1 px-2" style={{ fontSize: '0.75rem' }}>
                                                        View All & Drill-down →
                                                    </button>
                                                </div>
                                                <div className="table-responsive" style={{ flex: 1 }}>
                                                    <table className="table mb-0" style={{ fontSize: '0.85rem' }}>
                                                        <thead style={{ background: '#f8fafc' }}>
                                                            <tr>
                                                                <th style={{ padding: '8px 12px', color: '#64748b' }}>Sales Representative</th>
                                                                <th style={{ padding: '8px 12px', color: '#64748b' }} className="text-center">Deals</th>
                                                                <th style={{ padding: '8px 12px', color: '#64748b' }} className="text-end">Revenue</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {(salesData.topSalesAgents || []).slice(0, 4).map((u, idx) => (
                                                                <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }} onClick={() => { setSelectedSalesAgentId(String(u.userId)); setSalesSubTab('agents'); }}>
                                                                    <td style={{ padding: '10px 12px' }}>
                                                                        <div style={{ fontWeight: 700, color: '#1e293b' }}>{u.firstName ? `${u.firstName} ${u.lastName || ''}` : u.cashierName}</div>
                                                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>@{u.cashierName} ({u.role || 'Sales'})</div>
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px', fontWeight: 600 }} className="text-center">{u.dealsCount} sales</td>
                                                                    <td style={{ padding: '10px 12px', fontWeight: 800, color: '#3b82f6' }} className="text-end">{fmt(u.totalRevenueGenerated)} ETB</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Detailed Sales Invoices Table */}
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                        <div className="mb-3">
                                            <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Complete Sales Invoices Ledger</span>
                                        </div>
                                        <div className="table-responsive">
                                            <table ref={salesTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                                <thead style={{ background: '#f8fafc' }}>
                                                    <tr>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Invoice #</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Date</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Customer (Buyer)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Sales Agent (User)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Payment Mode</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>FS / Ref #</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Subtotal</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">VAT (15%)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Total Revenue</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(salesData.sales || []).map(s => (
                                                        <tr key={s.ID} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                            <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }}>#{s.ID}</td>
                                                            <td style={{ padding: '12px 16px', color: '#64748b' }}>{new Date(s.Date).toLocaleDateString()}</td>
                                                            <td style={{ padding: '12px 16px' }}>
                                                                <div style={{ fontWeight: 700, color: '#1e293b' }}>{s.customerName || 'Walk-in Customer'}</div>
                                                                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                                                                    ID: {s.CustomerId || 'WALK-IN'} {s.customerTin ? `• TIN: ${s.customerTin}` : ''}
                                                                </div>
                                                            </td>
                                                            <td style={{ padding: '12px 16px' }}>
                                                                <span style={{ fontWeight: 600, color: '#475569' }}>
                                                                    {s.cashierName || 'System'}
                                                                </span>
                                                                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>User #{s.userId || '—'}</div>
                                                            </td>
                                                            <td style={{ padding: '12px 16px' }}>
                                                                <span className="badge" style={{ background: '#eff6ff', color: '#3b82f6', padding: '4px 8px', borderRadius: '6px' }}>
                                                                    {s.paymentMethodName || 'Direct'}
                                                                </span>
                                                            </td>
                                                            <td style={{ padding: '12px 16px', color: '#64748b' }}>
                                                                {s.FsNumber || s.RefNumber || '---'}
                                                            </td>
                                                            <td style={{ padding: '12px 16px' }} className="text-end">{fmt(s.SubPric)}</td>
                                                            <td style={{ padding: '12px 16px' }} className="text-end">{fmt(s.VAT)}</td>
                                                            <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }} className="text-end">{fmt(s.TotalPrice)} ETB</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ─────────────── SUB-TAB 2: TOP SALES AGENTS & DRILL-DOWN ─────────────── */}
                            {salesSubTab === 'agents' && (
                                <div>
                                    {/* Agent Selector Card */}
                                    <div className="mb-4" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px' }}>
                                        <div className="row align-items-center g-3">
                                            <div className="col-md-6">
                                                <label className="form-label" style={{ fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <UserCheck size={16} color="#3b82f6" /> Select Sales Agent / Cashier to Analyze
                                                </label>
                                                <select
                                                    className="modern-input"
                                                    value={selectedSalesAgentId}
                                                    onChange={e => setSelectedSalesAgentId(e.target.value)}
                                                    style={{ fontSize: '0.95rem', fontWeight: 600 }}
                                                >
                                                    <option value="ALL">-- All Sales Agents / Overview --</option>
                                                    {(salesData.topSalesAgents || []).map(u => (
                                                        <option key={u.userId || u.cashierName} value={String(u.userId)}>
                                                            {u.firstName ? `${u.firstName} ${u.lastName || ''} (@${u.cashierName})` : u.cashierName} — {u.dealsCount} sales ({fmt(u.totalRevenueGenerated)} ETB)
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="col-md-6">
                                                {(() => {
                                                    const filteredSales = selectedSalesAgentId === 'ALL'
                                                        ? (salesData.sales || [])
                                                        : (salesData.sales || []).filter(s => String(s.userId) === String(selectedSalesAgentId));
                                                    const totalRev = filteredSales.reduce((acc, s) => acc + (parseFloat(s.TotalPrice) || 0), 0);
                                                    const totalSub = filteredSales.reduce((acc, s) => acc + (parseFloat(s.SubPric) || 0), 0);
                                                    const totalVat = filteredSales.reduce((acc, s) => acc + (parseFloat(s.VAT) || 0), 0);
                                                    return (
                                                        <div className="d-flex gap-3 justify-content-md-end flex-wrap">
                                                            <div style={{ background: '#f8fafc', padding: '10px 16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                                <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>INVOICES CLOSED</div>
                                                                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#3b82f6' }}>{filteredSales.length} Deals</div>
                                                            </div>
                                                            <div style={{ background: '#f0fdf4', padding: '10px 16px', borderRadius: '12px', border: '1px solid #bbf7d0' }}>
                                                                <div style={{ fontSize: '0.7rem', color: '#16a34a', fontWeight: 700 }}>AGENT TOTAL REVENUE</div>
                                                                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#15803d' }}>{fmt(totalRev)} ETB</div>
                                                            </div>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Agent Ranking Table if ALL, or Agent Invoices Ledger */}
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                        <div className="mb-3 d-flex justify-content-between align-items-center">
                                            <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>
                                                {selectedSalesAgentId === 'ALL' ? 'Sales Agents Performance Leaderboard' : `Invoices Generated by Selected Sales Agent`}
                                            </span>
                                            {selectedSalesAgentId !== 'ALL' && (
                                                <button onClick={() => setSelectedSalesAgentId('ALL')} className="btn-modern btn-secondary p-1 px-3" style={{ fontSize: '0.8rem' }}>
                                                    Show All Agents
                                                </button>
                                            )}
                                        </div>

                                        <div className="table-responsive">
                                            <table ref={agentInvoicesTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                                <thead style={{ background: '#f8fafc' }}>
                                                    <tr>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Invoice #</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Date</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Sales Agent (User)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Customer (Buyer)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Payment Mode</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>FS / Ref #</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Subtotal</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">VAT (15%)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Total Revenue</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(salesData.sales || [])
                                                        .filter(s => selectedSalesAgentId === 'ALL' || String(s.userId) === String(selectedSalesAgentId))
                                                        .map(s => (
                                                            <tr key={s.ID} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                                <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }}>#{s.ID}</td>
                                                                <td style={{ padding: '12px 16px', color: '#64748b' }}>{new Date(s.Date).toLocaleDateString()}</td>
                                                                <td style={{ padding: '12px 16px' }}>
                                                                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{s.cashierName || 'System'}</span>
                                                                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>User ID: {s.userId || '—'}</div>
                                                                </td>
                                                                <td style={{ padding: '12px 16px' }}>
                                                                    <div style={{ fontWeight: 600, color: '#1e293b' }}>{s.customerName || 'Walk-in Customer'}</div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>ID: {s.CustomerId || 'WALK-IN'}</div>
                                                                </td>
                                                                <td style={{ padding: '12px 16px' }}>
                                                                    <span className="badge" style={{ background: '#eff6ff', color: '#3b82f6', padding: '4px 8px', borderRadius: '6px' }}>
                                                                        {s.paymentMethodName || 'Direct'}
                                                                    </span>
                                                                </td>
                                                                <td style={{ padding: '12px 16px', color: '#64748b' }}>{s.FsNumber || s.RefNumber || '---'}</td>
                                                                <td style={{ padding: '12px 16px' }} className="text-end">{fmt(s.SubPric)}</td>
                                                                <td style={{ padding: '12px 16px' }} className="text-end">{fmt(s.VAT)}</td>
                                                                <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }} className="text-end">{fmt(s.TotalPrice)} ETB</td>
                                                            </tr>
                                                        ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ─────────────── SUB-TAB 3: TOP BUYERS & DRILL-DOWN ─────────────── */}
                            {salesSubTab === 'buyers' && (
                                <div>
                                    {/* Buyer Selector Card */}
                                    <div className="mb-4" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px' }}>
                                        <div className="row align-items-center g-3">
                                            <div className="col-md-6">
                                                <label className="form-label" style={{ fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <Users size={16} color="#3b82f6" /> Select Customer / Buyer to View Statement & Revenue
                                                </label>
                                                <select
                                                    className="modern-input"
                                                    value={selectedBuyerId}
                                                    onChange={e => setSelectedBuyerId(e.target.value)}
                                                    style={{ fontSize: '0.95rem', fontWeight: 600 }}
                                                >
                                                    <option value="ALL">-- All Customers / Overview --</option>
                                                    {(salesData.topCustomers || []).map(c => (
                                                        <option key={c.customerId || c.customerName} value={String(c.customerId)}>
                                                            {c.customerName} (ID: {c.customerId}) — {c.invoiceCount} invoices ({fmt(c.totalSpend)} ETB)
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="col-md-6">
                                                {(() => {
                                                    const filteredSales = selectedBuyerId === 'ALL'
                                                        ? (salesData.sales || [])
                                                        : (salesData.sales || []).filter(s => String(s.CustomerId) === String(selectedBuyerId));
                                                    const totalSpend = filteredSales.reduce((acc, s) => acc + (parseFloat(s.TotalPrice) || 0), 0);
                                                    return (
                                                        <div className="d-flex gap-3 justify-content-md-end flex-wrap">
                                                            <div style={{ background: '#f8fafc', padding: '10px 16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                                                <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>PURCHASE DEALS</div>
                                                                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#3b82f6' }}>{filteredSales.length} Invoices</div>
                                                            </div>
                                                            <div style={{ background: '#ecfdf5', padding: '10px 16px', borderRadius: '12px', border: '1px solid #a7f3d0' }}>
                                                                <div style={{ fontSize: '0.7rem', color: '#059669', fontWeight: 700 }}>CUSTOMER TOTAL SPEND</div>
                                                                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#047857' }}>{fmt(totalSpend)} ETB</div>
                                                            </div>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Buyer Invoices Ledger Table */}
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                        <div className="mb-3 d-flex justify-content-between align-items-center">
                                            <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>
                                                {selectedBuyerId === 'ALL' ? 'All Customer Purchase Ledger' : `Invoices & Spend Statement for Selected Buyer`}
                                            </span>
                                            {selectedBuyerId !== 'ALL' && (
                                                <button onClick={() => setSelectedBuyerId('ALL')} className="btn-modern btn-secondary p-1 px-3" style={{ fontSize: '0.8rem' }}>
                                                    Show All Buyers
                                                </button>
                                            )}
                                        </div>

                                        <div className="table-responsive">
                                            <table ref={buyerInvoicesTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                                <thead style={{ background: '#f8fafc' }}>
                                                    <tr>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Invoice #</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Date</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Customer (Buyer)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Sales Agent (User)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Payment Mode</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>FS / Ref #</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Subtotal</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">VAT (15%)</th>
                                                        <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Total Revenue</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(salesData.sales || [])
                                                        .filter(s => selectedBuyerId === 'ALL' || String(s.CustomerId) === String(selectedBuyerId))
                                                        .map(s => (
                                                            <tr key={s.ID} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                                <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }}>#{s.ID}</td>
                                                                <td style={{ padding: '12px 16px', color: '#64748b' }}>{new Date(s.Date).toLocaleDateString()}</td>
                                                                <td style={{ padding: '12px 16px' }}>
                                                                    <div style={{ fontWeight: 700, color: '#1e293b' }}>{s.customerName || 'Walk-in Customer'}</div>
                                                                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                                                                        ID: {s.CustomerId || 'WALK-IN'} {s.customerTin ? `• TIN: ${s.customerTin}` : ''}
                                                                    </div>
                                                                </td>
                                                                <td style={{ padding: '12px 16px' }}>
                                                                    <span style={{ fontWeight: 600, color: '#475569' }}>{s.cashierName || 'System'}</span>
                                                                    <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>User #{s.userId || '—'}</div>
                                                                </td>
                                                                <td style={{ padding: '12px 16px' }}>
                                                                    <span className="badge" style={{ background: '#eff6ff', color: '#3b82f6', padding: '4px 8px', borderRadius: '6px' }}>
                                                                        {s.paymentMethodName || 'Direct'}
                                                                    </span>
                                                                </td>
                                                                <td style={{ padding: '12px 16px', color: '#64748b' }}>{s.FsNumber || s.RefNumber || '---'}</td>
                                                                <td style={{ padding: '12px 16px' }} className="text-end">{fmt(s.SubPric)}</td>
                                                                <td style={{ padding: '12px 16px' }} className="text-end">{fmt(s.VAT)}</td>
                                                                <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }} className="text-end">{fmt(s.TotalPrice)} ETB</td>
                                                            </tr>
                                                        ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ═══════════════════ TAB 2: TOP SELLING ITEMS ═══════════════════ */}
                    {activeTab === 'top_selling' && hasTabPermission(user, 'reports', 'top_selling') && (
                        <div>
                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                <div className="mb-3">
                                    <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Best Selling Items Ranking</span>
                                </div>
                                <div className="table-responsive">
                                    <table ref={topSellingTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                        <thead style={{ background: '#f8fafc' }}>
                                            <tr>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Rank</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Item Description</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Category & Model</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-center">Units Sold</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Avg Unit Price</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Total Revenue</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-center">Current Stock</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(topSellingData.items || []).map((item, idx) => (
                                                <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: idx < 3 ? '#f59e0b' : '#64748b' }}>
                                                        #{idx + 1}
                                                    </td>
                                                    <td style={{ padding: '12px 16px' }}>
                                                        <div style={{ fontWeight: 700, color: '#1e293b' }}>{item.description}</div>
                                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>ID: {item.id}</div>
                                                    </td>
                                                    <td style={{ padding: '12px 16px' }}>
                                                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569' }}>
                                                            {item.categoryName || 'General'} {item.modelName ? `• ${item.modelName}` : ''}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: '#3b82f6' }} className="text-center">
                                                        {fmt(item.totalQuantitySold, 0)} {item.unitName || ''}
                                                    </td>
                                                    <td style={{ padding: '12px 16px' }} className="text-end">{fmt(item.avgUnitPrice)} ETB</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: '#10b981' }} className="text-end">
                                                        {fmt(item.totalRevenue)} ETB
                                                    </td>
                                                    <td style={{ padding: '12px 16px' }} className="text-center">
                                                        <span className="badge" style={{
                                                            background: item.currentStock > 5 ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                                                            color: item.currentStock > 5 ? '#10b981' : '#ef4444',
                                                            padding: '4px 8px', borderRadius: '6px', fontWeight: 700
                                                        }}>
                                                            {fmt(item.currentStock, 0)} in stock
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════ TAB 3: PROFORMA TO SALES CONVERSION ═══════════════════ */}
                    {activeTab === 'conversion' && hasTabPermission(user, 'reports', 'conversion') && (
                        <div>
                            {/* Conversion KPIs */}
                            {/* Cards Removed */}

                            {/* Conversion Tracking Table */}
                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                <div className="mb-3">
                                    <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Proforma to Sales Conversion Pipeline</span>
                                </div>
                                <div className="table-responsive">
                                    <table ref={conversionTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                        <thead style={{ background: '#f8fafc' }}>
                                            <tr>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Proforma #</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Issue Date</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Customer</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Status</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Quoted Total</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-center">Finalized into Sale?</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Sale Revenue</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(conversionData.proformas || []).map(p => (
                                                <tr key={p.ID} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }}>#{p.ID}</td>
                                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{new Date(p.Date).toLocaleDateString()}</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>{p.customerName || 'Standard Customer'}</td>
                                                    <td style={{ padding: '12px 16px' }}>
                                                        <span className="badge" style={{
                                                            background: p.Status === 'Confirmed' ? 'rgba(16,185,129,0.1)' : (p.Status === 'Cancelled' ? 'rgba(239,68,68,0.1)' : 'rgba(59,130,246,0.1)'),
                                                            color: p.Status === 'Confirmed' ? '#10b981' : (p.Status === 'Cancelled' ? '#ef4444' : '#3b82f6'),
                                                            padding: '4px 8px', borderRadius: '6px', fontWeight: 700
                                                        }}>
                                                            {p.Status || 'Pending'}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '12px 16px' }} className="text-end">{fmt(p.TotalPrice)} ETB</td>
                                                    <td style={{ padding: '12px 16px' }} className="text-center">
                                                        {p.convertedSaleId ? (
                                                            <span style={{ color: '#10b981', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                <CheckCircle2 size={14} /> Invoice #{p.convertedSaleId}
                                                            </span>
                                                        ) : (
                                                            <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Not Converted</span>
                                                        )}
                                                    </td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: p.saleTotal ? '#10b981' : '#94a3b8' }} className="text-end">
                                                        {p.saleTotal ? `${fmt(p.saleTotal)} ETB` : '—'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════ TAB 4: PURCHASES & TOP PROCUREMENT ═══════════════════ */}
                    {activeTab === 'purchases' && hasTabPermission(user, 'reports', 'purchases') && (
                        <div>
                            {/* Purchases KPI cards */}
                            <div className="row g-3 mb-4">
                                <div className="col-md-4">
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px' }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Purchases Spend</div>
                                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', margin: '6px 0 2px' }}>{fmt(purchasesData.summary?.totalSpend)} ETB</div>
                                        <div style={{ fontSize: '0.8rem', color: '#3b82f6', fontWeight: 700 }}>{purchasesData.summary?.totalPurchaseCount || 0} Purchase Orders</div>
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px' }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Input VAT Paid</div>
                                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#3b82f6', margin: '6px 0 2px' }}>{fmt(purchasesData.summary?.totalVAT)} ETB</div>
                                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>Deductible Input VAT on Purchases</div>
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px' }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Inflow Quantity</div>
                                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981', margin: '6px 0 2px' }}>{fmt(purchasesData.summary?.totalQuantityPurchased, 0)} Units</div>
                                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>Restocked into warehouses</div>
                                    </div>
                                </div>
                            </div>

                            {/* Top Purchased Items */}
                            <div className="mb-4" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                <div className="mb-3">
                                    <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Top Items by Procurement Spend (Cost Analysis)</span>
                                </div>
                                <div className="table-responsive">
                                    <table ref={topPurchasedTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                        <thead style={{ background: '#f8fafc' }}>
                                            <tr>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Item Description</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Category</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-center">Total Qty Purchased</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Avg Cost Per Unit</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Total Spend</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(purchasesData.topPurchasedItems || []).map(i => (
                                                <tr key={i.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#1e293b' }}>{i.description}</td>
                                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{i.categoryName || 'General'}</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }} className="text-center">{fmt(i.totalQuantityPurchased, 0)}</td>
                                                    <td style={{ padding: '12px 16px' }} className="text-end">{fmt(i.avgCost)} ETB</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }} className="text-end">{fmt(i.totalSpend)} ETB</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Detailed Purchases History */}
                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                <div className="mb-3">
                                    <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Purchases Bills Ledger</span>
                                </div>
                                <div className="table-responsive">
                                    <table ref={purchasesTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                        <thead style={{ background: '#f8fafc' }}>
                                            <tr>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>PO #</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Date</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Vendor</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>FS Number</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Payment Mode</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Subtotal</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">VAT (15%)</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Total Spend</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(purchasesData.purchases || []).map(p => (
                                                <tr key={p.ID} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#3b82f6' }}>#{p.ID}</td>
                                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{new Date(p.Date).toLocaleDateString()}</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#1e293b' }}>{p.vendorName || 'General Vendor'}</td>
                                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{p.FsNumber || '---'}</td>
                                                    <td style={{ padding: '12px 16px' }}>
                                                        <span className="badge" style={{ background: '#eff6ff', color: '#3b82f6', padding: '4px 8px', borderRadius: '6px' }}>
                                                            {p.paymentMethodName || 'Direct'}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '12px 16px' }} className="text-end">{fmt(p.SubPric)}</td>
                                                    <td style={{ padding: '12px 16px' }} className="text-end">{fmt(p.VAT)}</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: '#0f172a' }} className="text-end">{fmt(p.TotalPrice)} ETB</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════ TAB 5: INVENTORY VALUATION ═══════════════════ */}
                    {activeTab === 'valuation' && hasTabPermission(user, 'reports', 'valuation') && (
                        <div>
                            {/* Inventory KPIs */}
                            {/* Cards Removed */}

                            {/* Inventory Valuation Breakdown */}
                            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', padding: '16px' }}>
                                <div className="mb-3">
                                    <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1.1rem' }}>Stock Valuation Asset Breakdown</span>
                                </div>
                                <div className="table-responsive">
                                    <table ref={valuationTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                        <thead style={{ background: '#f8fafc' }}>
                                            <tr>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Item Description</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>Category & Model</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-center">On Hand Qty</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Unit Price</th>
                                                <th style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }} className="text-end">Retail Valuation</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(valuationData.items || []).map(i => (
                                                <tr key={i.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <td style={{ padding: '12px 16px' }}>
                                                        <div style={{ fontWeight: 700, color: '#1e293b' }}>{i.description}</div>
                                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>ID: {i.id}</div>
                                                    </td>
                                                    <td style={{ padding: '12px 16px', color: '#475569' }}>
                                                        {i.categoryName || 'General'} {i.modelName ? `• ${i.modelName}` : ''}
                                                    </td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: i.onHand > 0 ? '#3b82f6' : '#ef4444' }} className="text-center">
                                                        {fmt(i.onHand, 0)} {i.unitName || ''}
                                                    </td>
                                                    <td style={{ padding: '12px 16px' }} className="text-end">{fmt(i.unitPrice)}</td>
                                                    <td style={{ padding: '12px 16px', fontWeight: 800, color: '#10b981' }} className="text-end">{fmt(i.totalRetailValuation)} ETB</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ═══════════════════ TAB 6: TAX & COMPLIANCE ═══════════════════ */}
                    {activeTab === 'tax' && hasTabPermission(user, 'reports', 'tax') && (
                        <div>
                            <div className="row g-4 mb-4">
                                <div className="col-md-6">
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                                            <TrendingUp size={20} color="#10b981" />
                                            <h6 style={{ fontWeight: 800, color: '#1e293b', margin: 0 }}>Output VAT (Collected on Sales)</h6>
                                        </div>
                                        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                                            <div className="d-flex justify-content-between mb-2">
                                                <span style={{ color: '#64748b' }}>Taxable Sales Base (Subtotal)</span>
                                                <span style={{ fontWeight: 700 }}>{fmt(taxData.salesTax?.taxableSalesSubtotal)} ETB</span>
                                            </div>
                                            <div className="d-flex justify-content-between mb-2">
                                                <span style={{ color: '#64748b' }}>Total Invoices Issued</span>
                                                <span style={{ fontWeight: 700 }}>{taxData.salesTax?.invoiceCount || 0}</span>
                                            </div>
                                            <div className="d-flex justify-content-between pt-2 border-top" style={{ color: '#3b82f6', fontSize: '1.2rem', fontWeight: 800 }}>
                                                <span>Output VAT (15%)</span>
                                                <span>{fmt(taxData.salesTax?.outputVAT)} ETB</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="col-md-6">
                                    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                                            <ShoppingBag size={20} color="#3b82f6" />
                                            <h6 style={{ fontWeight: 800, color: '#1e293b', margin: 0 }}>Input VAT (Paid on Purchases)</h6>
                                        </div>
                                        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                                            <div className="d-flex justify-content-between mb-2">
                                                <span style={{ color: '#64748b' }}>Taxable Purchase Base</span>
                                                <span style={{ fontWeight: 700 }}>{fmt(taxData.purchasesTax?.taxablePurchaseSubtotal)} ETB</span>
                                            </div>
                                            <div className="d-flex justify-content-between mb-2">
                                                <span style={{ color: '#64748b' }}>Purchase Bills Recorded</span>
                                                <span style={{ fontWeight: 700 }}>{taxData.purchasesTax?.billCount || 0}</span>
                                            </div>
                                            <div className="d-flex justify-content-between pt-2 border-top" style={{ color: '#10b981', fontSize: '1.2rem', fontWeight: 800 }}>
                                                <span>Deductible Input VAT</span>
                                                <span>{fmt(taxData.purchasesTax?.inputVAT)} ETB</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Net Tax Position */}
                            <div style={{ background: '#0f172a', color: '#fff', borderRadius: '16px', padding: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'gap', gap: '20px' }}>
                                <div>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Net Tax Position for Period</div>
                                    <h3 style={{ margin: '4px 0 0', fontWeight: 800, color: '#f8fafc' }}>
                                        {taxData.netVATPayable >= 0 ? 'Net VAT Payable to Revenue Authority' : 'Net VAT Credit / Refundable'}
                                    </h3>
                                    <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '4px 0 0' }}>Calculated as (Output VAT Collected - Deductible Input VAT)</p>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '2.2rem', fontWeight: 900, color: taxData.netVATPayable >= 0 ? '#38bdf8' : '#4ade80' }}>
                                        {fmt(Math.abs(taxData.netVATPayable))} ETB
                                    </div>
                                    {parseFloat(taxData.salesTax?.totalWithholdingCollected) > 0 && (
                                        <div style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>
                                            + Withholding Tax Withheld: <strong>{fmt(taxData.salesTax?.totalWithholdingCollected)} ETB</strong>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default Reports;
