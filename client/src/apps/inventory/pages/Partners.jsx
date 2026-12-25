import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { 
    Plus, Edit2, Trash2, Users, Tag, Upload, Download, FileSpreadsheet, 
    AlertTriangle, CheckCircle2, X, Phone, User, Building2, MessageSquare,
    ShieldCheck, Settings2
} from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';

const API = `${API_URL}/partners`;

const ALL_PARTNER_TABS = ['Customers', 'Vendors', 'Vendor Types'];

const emptyCustomer = { id: null, partnerType: 'Company', name: '', contactName: '', contactPosition: '', tin: '', phone1: '', phone2: '', address: '', telegramChatId: '', salesPersonId: '', salesPersonName: '' };
const emptyVendor   = { id: null, partnerType: 'Company', name: '', contactName: '', contactPosition: '', tin: '', phone1: '', phone2: '', address: '', vendorTypeId: '' };

const Partners = ({ user: propUser }) => {
    const { t } = useLanguage();

    const user = propUser || (() => {
        try {
            return JSON.parse(localStorage.getItem('user'));
        } catch (e) {
            return null;
        }
    })();

    const canAdd = hasPermission(user, 'partners', 'add');
    const canEdit = hasPermission(user, 'partners', 'edit');
    const canDelete = hasPermission(user, 'partners', 'delete');

    const tabs = ALL_PARTNER_TABS.filter(tab => hasTabPermission(user, 'partners', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'partners', ALL_PARTNER_TABS, 'Customers'));

    useEffect(() => {
        if (tabs.length > 0 && !tabs.includes(activeTab)) {
            setActiveTab(tabs[0]);
        }
    }, [tabs, activeTab]);
    const [customers, setCustomers] = useState(null);
    const [vendors, setVendors] = useState(null);
    const [vendorTypes, setVendorTypes] = useState([]);
    const [usersList, setUsersList] = useState([]);

    const [showModal, setShowModal] = useState(false);
    const [showVTModal, setShowVTModal] = useState(false);
    const [editingVT, setEditingVT] = useState(null);
    const [vtName, setVtName] = useState('');
    const [visiblePartnersCols, setVisiblePartnersCols] = useState({ 
        ID: true, 
        Name: true, 
        TIN: true, 
        SalesPerson: true, 
        VendorType: true,
        Phone1: true, 
        Phone2: true, 
        Address: true, 
        TelegramID: true,
        Actions: true
    });
    const [showColSelector, setShowColSelector] = useState(false);
    const [formData, setFormData] = useState({});
    const [notification, setNotification] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);

    const cusTableRef  = useRef(null);
    const venTableRef  = useRef(null);
    const vtTableRef   = useRef(null);
    const dtCusRef     = useRef(null);
    const dtVenRef     = useRef(null);
    const dtVtRef      = useRef(null);

    // Import/Export States
    const [showImportModal, setShowImportModal] = useState(false);
    const [importFile, setImportFile] = useState(null);
    const [importData, setImportData] = useState([]);
    const [importLoading, setImportLoading] = useState(false);
    const [importError, setImportError] = useState(null);
    const fileInputRef = useRef(null);

    // ── Excel Export Handler ──────────────────────────────────────
    const handleExportExcel = () => {
        const isCustomer = activeTab === 'Customers';
        const rawList = isCustomer ? (customers || []) : (vendors || []);
        if (!rawList.length) {
            handleDownloadTemplate();
            notify(`No ${activeTab.toLowerCase()} found in directory yet. Downloaded sample template with example records instead!`);
            return;
        }

        let exportRows = [];
        if (isCustomer) {
            exportRows = rawList.map(c => ({
                'ID': c.id,
                'Type': c.partnerType || (c.tin && c.tin !== '0000000000' ? 'Company' : 'Personal'),
                'Customer Name': c.name || '',
                'Contact Name': c.contactName || '',
                'Contact Position': c.contactPosition || '',
                'TIN': c.tin || '',
                'Phone 1': c.phone1 || '',
                'Phone 2': c.phone2 || '',
                'Address': c.address || '',
                'Assigned Sales Rep': c.salesPersonName || c.salesPersonFirstName || c.salesPersonUsername || '',
                'Telegram ID': c.telegramChatId || ''
            }));
        } else {
            exportRows = rawList.map(v => ({
                'ID': v.id,
                'Type': v.partnerType || (v.tin && v.tin !== '0000000000' ? 'Company' : 'Personal'),
                'Vendor Name': v.name || '',
                'Contact Name': v.contactName || '',
                'Contact Position': v.contactPosition || '',
                'TIN': v.tin || '',
                'Vendor Type': v.vendorTypeName || '',
                'Phone 1': v.phone1 || '',
                'Phone 2': v.phone2 || '',
                'Address': v.address || ''
            }));
        }

        const ws = XLSX.utils.json_to_sheet(exportRows);
        const colWidths = Object.keys(exportRows[0] || {}).map(key => {
            const maxLen = Math.max(
                key.length,
                ...exportRows.map(r => String(r[key] || '').length)
            );
            return { wch: Math.min(Math.max(maxLen + 3, 12), 40) };
        });
        ws['!cols'] = colWidths;

        const wb = XLSX.utils.book_new();
        const sheetTitle = isCustomer ? 'Customers' : 'Vendors';
        XLSX.utils.book_append_sheet(wb, ws, sheetTitle);

        const dateStr = new Date().toISOString().slice(0, 10);
        const fileName = `${sheetTitle}_Directory_${dateStr}.xlsx`;
        XLSX.writeFile(wb, fileName);
        notify(`${sheetTitle} exported to Excel!`);
    };

    // ── Download Sample Template Handler ──────────────────────────
    const handleDownloadTemplate = () => {
        const isCustomer = activeTab === 'Customers';
        let sampleData = [];
        if (isCustomer) {
            sampleData = [
                {
                    'Type': 'Company',
                    'Customer Name': 'ABC General Trading PLC',
                    'Contact Name': 'Abebe Kebede',
                    'Contact Position': 'General Manager',
                    'TIN': '0012345678',
                    'Phone 1': '0911223344',
                    'Phone 2': '0922334455',
                    'Address': 'Addis Ababa, Bole Subcity',
                    'Assigned Sales Rep': usersList[0]?.username || 'admin',
                    'Telegram ID': '@abctrading'
                },
                {
                    'Type': 'Company',
                    'Customer Name': 'Blue Nile Construction PLC',
                    'Contact Name': 'Abebe Kebede',
                    'Contact Position': 'Owner',
                    'TIN': '0087654321',
                    'Phone 1': '0911223344',
                    'Phone 2': '',
                    'Address': 'Merkato, Addis Ababa',
                    'Assigned Sales Rep': '',
                    'Telegram ID': ''
                },
                {
                    'Type': 'Personal',
                    'Customer Name': 'Abebe Kebede',
                    'Contact Name': '',
                    'Contact Position': '',
                    'TIN': '',
                    'Phone 1': '0911223344',
                    'Phone 2': '',
                    'Address': 'Addis Ababa',
                    'Assigned Sales Rep': '',
                    'Telegram ID': ''
                }
            ];
        } else {
            sampleData = [
                {
                    'Type': 'Company',
                    'Vendor Name': 'Global Pipes & Fittings Industry',
                    'Contact Name': 'Dawit Tadesse',
                    'Contact Position': 'Sales Director',
                    'TIN': '0055443322',
                    'Vendor Type': vendorTypes[0]?.name || 'Manufacturer',
                    'Phone 1': '0944556677',
                    'Phone 2': '0955667788',
                    'Address': 'Bishoftu Industrial Park'
                },
                {
                    'Type': 'Personal',
                    'Vendor Name': 'Kebede Alemu',
                    'Contact Name': '',
                    'Contact Position': '',
                    'TIN': '',
                    'Vendor Type': 'Freelance Supplier',
                    'Phone 1': '0911002233',
                    'Phone 2': '',
                    'Address': 'Addis Ababa, Kaliti'
                }
            ];
        }

        const ws = XLSX.utils.json_to_sheet(sampleData);
        const colWidths = Object.keys(sampleData[0] || {}).map(key => ({
            wch: Math.max(key.length + 4, 16)
        }));
        ws['!cols'] = colWidths;

        const wb = XLSX.utils.book_new();
        const sheetTitle = isCustomer ? 'Customer_Template' : 'Vendor_Template';
        XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
        XLSX.writeFile(wb, `${sheetTitle}.xlsx`);
        notify(`Sample ${sheetTitle.replace('_', ' ')} downloaded!`);
    };

    // ── File Selection & Parsing Handler ──────────────────────────
    const handleFileSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setImportFile(file);
        setImportError(null);

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const data = new Uint8Array(evt.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const rows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

                if (!rows || rows.length === 0) {
                    setImportError('Uploaded file contains no data rows.');
                    setImportData([]);
                    return;
                }

                const isCustomer = activeTab === 'Customers';
                const existingList = isCustomer ? (customers || []) : (vendors || []);
                const seenTinsInFile = new Set();
                const seenPersonalPhonesInFile = new Set();
                const validated = rows.map((r, idx) => {
                    const rowNum = idx + 2;
                    const name = (r['Customer Name'] ?? r['customer name'] ?? r['Company Name'] ?? r['Customer'] ?? r['Vendor Name'] ?? r['vendor name'] ?? r['Vendor'] ?? r['Name'] ?? r['name'] ?? '').toString().trim();
                    let rawTin = (r['TIN'] ?? r['tin'] ?? r['Tin'] ?? r['Tax ID'] ?? r['tax id'] ?? '').toString().trim();
                    if (!rawTin) {
                        rawTin = '0000000000';
                    } else if (/^\d{9,10}$/.test(rawTin)) {
                        rawTin = rawTin.padStart(10, '0');
                    }

                    const rawType = (r['Type'] ?? r['Partner Type'] ?? r['Customer Type'] ?? r['type'] ?? '').toString().trim().toLowerCase();
                    const partnerType = (rawType === 'personal' || rawType === 'individual')
                        ? 'Personal'
                        : (rawType === 'company' || rawType === 'business')
                            ? 'Company'
                            : (rawTin !== '0000000000' ? 'Company' : 'Personal');

                    const contactName = partnerType === 'Company' ? (r['Contact Name'] ?? r['Contact Person'] ?? r['contactName'] ?? '').toString().trim() : '';
                    const contactPosition = partnerType === 'Company' ? (r['Contact Position'] ?? r['Position'] ?? r['contactPosition'] ?? '').toString().trim() : '';

                    let phone1 = (r['Phone 1'] ?? r['phone 1'] ?? r['Phone1'] ?? r['Phone'] ?? r['phone'] ?? '').toString().trim().replace(/\D/g, '');
                    let phone2 = (r['Phone 2'] ?? r['phone 2'] ?? r['Phone2'] ?? '').toString().trim().replace(/\D/g, '');
                    let address = (r['Address'] ?? r['address'] ?? '').toString().trim();

                    let typeOrRep = isCustomer
                        ? (r['Assigned Sales Rep'] ?? r['Sales Rep'] ?? r['sales rep'] ?? r['Salesperson'] ?? '').toString().trim()
                        : (r['Vendor Type'] ?? r['vendor type'] ?? r['Category'] ?? '').toString().trim();

                    let telegram = (r['Telegram ID'] ?? r['Telegram'] ?? r['telegram'] ?? '').toString().trim();

                    const errors = [];
                    if (!name) errors.push('Name missing');
                    if (!/^\d{10}$/.test(rawTin)) {
                        errors.push('TIN must be 10 digits');
                    } else if (partnerType === 'Company' && rawTin === '0000000000') {
                        errors.push('Company requires non-zero TIN');
                    }

                    if (rawTin !== '0000000000' && /^\d{10}$/.test(rawTin)) {
                        if (seenTinsInFile.has(rawTin)) {
                            errors.push(`Duplicate TIN in file (${rawTin})`);
                        } else {
                            seenTinsInFile.add(rawTin);
                        }
                        const existing = existingList.find(c => c.tin === rawTin);
                        if (existing) {
                            errors.push(`TIN already used by ${existing.name}`);
                        }
                    }

                    if (partnerType === 'Personal') {
                        if (!phone1) {
                            errors.push('Personal requires Primary Phone');
                        } else {
                            if (seenPersonalPhonesInFile.has(phone1)) {
                                errors.push(`Duplicate Personal phone in file (${phone1})`);
                            } else {
                                seenPersonalPhonesInFile.add(phone1);
                            }
                            const existingP = existingList.find(c => (c.partnerType || 'Company') === 'Personal' && c.phone1 === phone1);
                            if (existingP) {
                                errors.push(`Personal phone already used by ${existingP.name}`);
                            }
                        }
                    }

                    return {
                        rowNum,
                        partnerType,
                        name,
                        contactName,
                        contactPosition,
                        tin: rawTin,
                        phone1,
                        phone2,
                        address,
                        typeOrRep,
                        telegram,
                        isValid: errors.length === 0,
                        error: errors.join(', ')
                    };
                });

                setImportData(validated);
            } catch (err) {
                console.error('File parsing error:', err);
                setImportError('Failed to parse file. Please ensure it is a valid Excel (.xlsx, .xls) or CSV file.');
                setImportData([]);
            }
        };
        reader.readAsArrayBuffer(file);
    };

    // ── Import Submission Handler ─────────────────────────────────
    const handleSubmitImport = async () => {
        const validRows = importData.filter(r => r.isValid);
        if (validRows.length === 0) {
            notify('No valid rows to import.', 'error');
            return;
        }

        setImportLoading(true);
        setImportError(null);
        const isCustomer = activeTab === 'Customers';
        const url = isCustomer ? `${API}/customers/import` : `${API}/vendors/import`;

        const payload = isCustomer ? {
            customers: validRows.map(r => ({
                partnerType: r.partnerType,
                name: r.name,
                contactName: r.contactName,
                contactPosition: r.contactPosition,
                tin: r.tin,
                phone1: r.phone1,
                phone2: r.phone2,
                address: r.address,
                salesPersonName: r.typeOrRep,
                telegramChatId: r.telegram
            }))
        } : {
            vendors: validRows.map(r => ({
                partnerType: r.partnerType,
                name: r.name,
                contactName: r.contactName,
                contactPosition: r.contactPosition,
                tin: r.tin,
                phone1: r.phone1,
                phone2: r.phone2,
                address: r.address,
                vendorTypeName: r.typeOrRep
            }))
        };

        try {
            const res = await axios.post(url, payload);
            notify(res.data.message || `${validRows.length} ${activeTab.toLowerCase()} imported successfully!`);
            setShowImportModal(false);
            setImportData([]);
            setImportFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            isCustomer ? fetchCustomers() : fetchVendors();
        } catch (err) {
            console.error('Import submission error:', err);
            setImportError(err.response?.data?.message || err.response?.data?.error || 'Failed to import data');
        } finally {
            setImportLoading(false);
        }
    };

    const notify = (msg, type = 'success') => {
        setNotification({ msg, type });
        setTimeout(() => setNotification(null), 3000);
    };

    useEffect(() => { fetchAll(); }, []);

    const fetchAll = () => { fetchCustomers(); fetchVendors(); fetchVendorTypes(); fetchUsers(); };
    const fetchUsers = async () => {
        try {
            const res = await axios.get(`${API_URL}/users`);
            setUsersList(res.data || []);
        } catch (e) {
            console.error('Error fetching users:', e);
        }
    };
    const fetchCustomers = async () => {
        if (dtCusRef.current) { try { dtCusRef.current.destroy(); } catch(e){} dtCusRef.current = null; }
        setCustomers(null);
        try {
            const res = await axios.get(`${API}/customers`);
            setCustomers(res.data);
        } catch (e) {
            notify('Failed to load customers', 'error');
        }
    };
    const fetchVendors = async () => {
        if (dtVenRef.current) { try { dtVenRef.current.destroy(); } catch(e){} dtVenRef.current = null; }
        setVendors(null);
        try {
            const res = await axios.get(`${API}/vendors`);
            setVendors(res.data);
        } catch (e) {
            notify('Failed to load vendors', 'error');
        }
    };
    const fetchVendorTypes = async () => {
        try {
            const res = await axios.get(`${API}/vendortypes`);
            setVendorTypes(res.data);
        } catch (e) {
            console.error('Error loading vendor types:', e);
        }
    };

    // DataTable: Customers
    useEffect(() => {
        if (customers === null || activeTab !== 'Customers') return;
        const timer = setTimeout(() => {
            if (cusTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(cusTableRef.current)) {
                    try { window.$(cusTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtCusRef.current = window.$(cusTableRef.current).DataTable({ 
                    paging: true, 
                    searching: true, 
                    pageLength: 10, 
                    order: [[0, 'desc']], 
                    destroy: true,
                    responsive: true, 
                    dom: 'Blfrtip',
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Customers_Directory', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Customers_Directory', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Customers_Directory', orientation: 'landscape', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No customers found.' },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function(i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        }, 200);
        return () => {
            clearTimeout(timer);
            if (dtCusRef.current) {
                try { dtCusRef.current.destroy(false); dtCusRef.current = null; } catch(e){}
            }
        };
    }, [customers, activeTab, visiblePartnersCols]);

    // DataTable: Vendors
    useEffect(() => {
        if (vendors === null || activeTab !== 'Vendors') return;
        const timer = setTimeout(() => {
            if (venTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(venTableRef.current)) {
                    try { window.$(venTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtVenRef.current = window.$(venTableRef.current).DataTable({ 
                    paging: true, 
                    searching: true, 
                    pageLength: 10, 
                    order: [[0, 'desc']], 
                    destroy: true,
                    responsive: true, 
                    dom: 'Blfrtip',
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Vendors_Directory', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Vendors_Directory', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Vendors_Directory', orientation: 'landscape', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No vendors found.' },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function(i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        }, 200);
        return () => {
            clearTimeout(timer);
            if (dtVenRef.current) {
                try { dtVenRef.current.destroy(false); dtVenRef.current = null; } catch(e){}
            }
        };
    }, [vendors, activeTab, visiblePartnersCols]);

    // DataTable: Vendor Types
    useEffect(() => {
        if (vendorTypes === null || activeTab !== 'Vendor Types') return;
        const timer = setTimeout(() => {
            if (vtTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(vtTableRef.current)) {
                    try { window.$(vtTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtVtRef.current = window.$(vtTableRef.current).DataTable({ 
                    paging: true, 
                    searching: true, 
                    pageLength: 10, 
                    order: [[0, 'asc']], 
                    destroy: true,
                    responsive: true, 
                    dom: 'Blfrtip',
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Vendor_Types', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Vendor_Types', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No vendor types found.' },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function(i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        }, 200);
        return () => {
            clearTimeout(timer);
            if (dtVtRef.current) {
                try { dtVtRef.current.destroy(false); dtVtRef.current = null; } catch(e){}
            }
        };
    }, [vendorTypes, activeTab]);

    const handleTabChange = (tab) => {
        if (tab !== 'Customers' && dtCusRef.current) { try { dtCusRef.current.destroy(); } catch(e){} dtCusRef.current = null; }
        if (tab !== 'Vendors'   && dtVenRef.current) { try { dtVenRef.current.destroy(); } catch(e){} dtVenRef.current = null; }
        if (tab !== 'Vendor Types' && dtVtRef.current) { try { dtVtRef.current.destroy(); } catch(e){} dtVtRef.current = null; }
        setActiveTab(tab);
    };

    const openCreate = () => {
        setFormData(activeTab === 'Customers' ? { ...emptyCustomer } : { ...emptyVendor });
        setShowModal(true);
    };
    const openEdit = (row) => {
        const inferredType = row.partnerType || (row.tin && row.tin !== '0000000000' ? 'Company' : 'Personal');
        setFormData({ ...row, partnerType: inferredType, contactName: row.contactName || '', contactPosition: row.contactPosition || '' });
        setShowModal(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        const isCustomer = activeTab === 'Customers';
        const existingList = isCustomer ? (customers || []) : (vendors || []);
        const label = isCustomer ? 'Customer' : 'Vendor';
        let partnerData = { ...formData };
        const pType = partnerData.partnerType === 'Personal' ? 'Personal' : 'Company';
        partnerData.partnerType = pType;

        let tinVal = (partnerData.tin || '').toString().trim();
        if (!tinVal) {
            tinVal = '0000000000';
        } else if (/^\d{9,10}$/.test(tinVal)) {
            tinVal = tinVal.padStart(10, '0');
        }
        partnerData.tin = tinVal;
        partnerData.phone1 = (partnerData.phone1 || '').toString().trim();
        partnerData.phone2 = (partnerData.phone2 || '').toString().trim();

        if (pType === 'Company') {
            if (!/^\d{10}$/.test(tinVal) || tinVal === '0000000000') {
                notify(`Company ${label.toLowerCase()} requires a valid unique 10-digit TIN (cannot be 0000000000)`, 'error');
                return;
            }
            const dupTin = existingList.find(c => c.tin === tinVal && String(c.id) !== String(partnerData.id));
            if (dupTin) {
                notify(`${label} TIN '${tinVal}' is already registered to ${dupTin.name} (#${dupTin.id}). Duplicate TIN is not allowed.`, 'error');
                return;
            }
        } else {
            if (!partnerData.phone1 || !/^\d+$/.test(partnerData.phone1)) {
                notify(`Personal ${label.toLowerCase()} requires a valid Primary Phone number (digits only)`, 'error');
                return;
            }
            const dupPhone = existingList.find(c => (c.partnerType || 'Company') === 'Personal' && c.phone1 === partnerData.phone1 && String(c.id) !== String(partnerData.id));
            if (dupPhone) {
                notify(`Phone '${partnerData.phone1}' is already registered to Personal ${label.toLowerCase()} ${dupPhone.name} (#${dupPhone.id}).`, 'error');
                return;
            }
            if (!/^\d{10}$/.test(tinVal)) {
                notify('TIN must be 10 digits (or leave blank for 0000000000)', 'error');
                return;
            }
            if (tinVal !== '0000000000') {
                const dupTin = existingList.find(c => c.tin === tinVal && String(c.id) !== String(partnerData.id));
                if (dupTin) {
                    notify(`${label} TIN '${tinVal}' is already registered to ${dupTin.name} (#${dupTin.id}). Duplicate TIN is not allowed.`, 'error');
                    return;
                }
            }
            partnerData.contactName = '';
            partnerData.contactPosition = '';
        }

        const url = isCustomer ? `${API}/customers` : `${API}/vendors`;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (partnerData.id) {
                await axios.put(`${url}/${partnerData.id}`, partnerData);
                notify(`${activeTab.slice(0,-1)} updated successfully!`);
            } else {
                await axios.post(url, partnerData);
                notify(`${activeTab.slice(0,-1)} created successfully!`);
            }
            setShowModal(false);
            isCustomer ? fetchCustomers() : fetchVendors();
        } catch (err) { 
            notify(err.response?.data?.message || err.response?.data?.error || 'Error saving record', 'error'); 
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this partner record?')) return;
        const url = activeTab === 'Customers' ? `${API}/customers/${id}` : `${API}/vendors/${id}`;
        try {
            await axios.delete(url);
            notify('Deleted successfully');
            activeTab === 'Customers' ? fetchCustomers() : fetchVendors();
        } catch (err) {
            notify(err.response?.data?.message || err.response?.data?.error || 'Error deleting record', 'error');
        }
    };

    const handleSaveVT = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            if (editingVT) { 
                await axios.put(`${API}/vendortypes/${editingVT.id}`, { name: vtName }); 
            } else { 
                await axios.post(`${API}/vendortypes`, { name: vtName }); 
            }
            setShowVTModal(false); 
            setEditingVT(null); 
            setVtName('');
            fetchVendorTypes(); 
            notify('Vendor type saved!');
        } catch (err) { 
            notify(err.response?.data?.message || err.response?.data?.error || 'Error saving type', 'error'); 
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDeleteVT = async (id) => {
        if (!window.confirm('Delete this vendor type?')) return;
        try {
            await axios.delete(`${API}/vendortypes/${id}`);
            fetchVendorTypes(); 
            notify('Vendor type deleted');
        } catch (err) {
            notify(err.response?.data?.message || err.response?.data?.error || 'Error deleting vendor type', 'error');
        }
    };

    const inputField = (label, field, opts = {}) => (
        <div className="form-group mb-3">
            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                {label}{opts.required && <span style={{ color: '#ef4444' }}> *</span>}
            </label>
            <input
                className="modern-input"
                value={formData[field] || ''}
                onChange={e => setFormData({ ...formData, [field]: e.target.value })}
                placeholder={opts.placeholder || ''}
                required={opts.required}
                maxLength={opts.maxLength}
                pattern={opts.pattern}
                title={opts.title}
                style={{ borderRadius: '10px' }}
            />
        </div>
    );

    return (
        <div className="page-relative-root">
            {/* Global Notification Banner */}
            {notification && (
                <div style={{ 
                    position: 'fixed', 
                    top: '20px', 
                    left: '50%', 
                    transform: 'translateX(-50%)', 
                    zIndex: 9999,
                    background: notification.type === 'success' ? '#10b981' : '#ef4444', 
                    color: 'white',
                    padding: '12px 26px', 
                    borderRadius: '30px', 
                    fontWeight: 600, 
                    boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                }}>
                    {notification.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                    <span>{notification.msg}</span>
                </div>
            )}

            <div className="p-4">
                {/* DASHBOARD HEADER */}
                <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
                    <div className="d-flex align-items-center gap-3">
                        <div style={{ 
                            background: 'var(--odoo-primary)', 
                            color: 'white', 
                            width: '50px', 
                            height: '50px', 
                            borderRadius: '14px', 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            boxShadow: '0 10px 20px -5px var(--odoo-primary-shadow)' 
                        }}>
                            <Users size={26} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: '#0f172a' }}>
                                {t('partners.title', 'Partners & Directory')}
                            </h2>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>
                                {t('partners.subtitle', 'Manage customer profiles, vendor directories and business categories')}
                            </p>
                        </div>
                    </div>

                    <div className="d-flex align-items-center gap-2 flex-wrap">
                        {activeTab !== 'Vendor Types' && (
                            <div style={{ position: 'relative' }}>
                                <button 
                                    className="btn-modern btn-secondary shadow-sm" 
                                    onClick={() => setShowColSelector(!showColSelector)}
                                    style={{ borderRadius: '10px', height: '40px' }}
                                >
                                    <Tag size={16} /> {t('Columns', 'Columns')}
                                </button>
                                {showColSelector && (
                                    <div 
                                        className="glass-panel shadow-lg animate-slide-up" 
                                        style={{ 
                                            position: 'absolute', 
                                            top: '100%', 
                                            right: 0, 
                                            zIndex: 1000, 
                                            width: '240px', 
                                            padding: '16px', 
                                            marginTop: '8px', 
                                            border: '1px solid #e2e8f0', 
                                            background: '#fff', 
                                            borderRadius: '14px',
                                            boxShadow: '0 12px 30px rgba(0,0,0,0.1)'
                                        }}
                                    >
                                        <div className="d-flex align-items-center gap-2 mb-3 pb-2" style={{ borderBottom: '1px solid #f1f5f9' }}>
                                            <Tag size={16} style={{ color: 'var(--odoo-primary)' }} />
                                            <h5 className="premium-label m-0" style={{ fontSize: '13px', fontWeight: 700 }}>Display Fields</h5>
                                        </div>
                                        <div className="custom-scrollbar" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                                            {(activeTab === 'Customers' 
                                                ? ['ID', 'Name', 'TIN', 'SalesPerson', 'Phone1', 'Phone2', 'Address', 'TelegramID', 'Actions']
                                                : ['ID', 'Name', 'TIN', 'VendorType', 'Phone1', 'Phone2', 'Address', 'Actions']
                                            ).map(col => {
                                                const labels = {
                                                    ID: 'ID',
                                                    Name: activeTab === 'Customers' ? 'Customer Name' : 'Vendor Name',
                                                    TIN: 'TIN',
                                                    SalesPerson: 'Assigned Sales Rep',
                                                    VendorType: 'Vendor Type',
                                                    Phone1: 'Phone 1',
                                                    Phone2: 'Phone 2',
                                                    Address: 'Address',
                                                    TelegramID: 'Telegram ID',
                                                    Actions: 'Actions Column'
                                                };
                                                return (
                                                    <label key={col} className="d-flex align-items-center gap-2 py-1 px-1 rounded-2" style={{ cursor: 'pointer', fontSize: '13px', transition: '0.2s', color: '#475569' }}>
                                                        <input 
                                                            type="checkbox" 
                                                            className="form-check-input m-0"
                                                            checked={visiblePartnersCols[col] !== false} 
                                                            onChange={() => setVisiblePartnersCols(prev => ({ ...prev, [col]: !prev[col] }))}
                                                            style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                                        />
                                                        <span style={{ fontWeight: 500 }}>{labels[col] || col}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                        <button className="btn-modern btn-primary w-100 mt-3" onClick={() => setShowColSelector(false)} style={{ fontSize: '12px', padding: '7px', borderRadius: '8px' }}>
                                            {t('Close', 'Done')}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                        {tabs.length > 0 && activeTab !== 'Vendor Types' && (
                            <>
                                <button 
                                    className="btn-modern btn-secondary shadow-sm" 
                                    onClick={handleDownloadTemplate} 
                                    title={`Download Sample ${activeTab.slice(0, -1)} Excel Template with Example Data`}
                                    style={{ borderRadius: '10px', height: '40px' }}
                                >
                                    <FileSpreadsheet size={16} /> {t('Sample Template', 'Sample Template')}
                                </button>
                                <button 
                                    className="btn-modern btn-secondary shadow-sm" 
                                    onClick={handleExportExcel} 
                                    title="Export to Excel"
                                    style={{ borderRadius: '10px', height: '40px' }}
                                >
                                    <Download size={16} /> {t('Export', 'Export')}
                                </button>
                                {canAdd && (
                                    <button 
                                        className="btn-modern btn-secondary shadow-sm" 
                                        onClick={() => { setShowImportModal(true); setImportData([]); setImportFile(null); setImportError(null); }} 
                                        title="Import from Excel or CSV"
                                        style={{ borderRadius: '10px', height: '40px' }}
                                    >
                                        <Upload size={16} /> {t('Import', 'Import')}
                                    </button>
                                )}
                            </>
                        )}
                        {canAdd && activeTab === 'Customers' && hasTabPermission(user, 'partners', 'Customers') && (
                            <button 
                                className="btn-modern btn-primary px-4 py-2 shadow-sm" 
                                style={{ borderRadius: '10px', height: '40px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} 
                                onClick={openCreate}
                            >
                                <Plus size={16} /> {t('New Customer', 'New Customer')}
                            </button>
                        )}
                        {canAdd && activeTab === 'Vendors' && hasTabPermission(user, 'partners', 'Vendors') && (
                            <button 
                                className="btn-modern btn-primary px-4 py-2 shadow-sm" 
                                style={{ borderRadius: '10px', height: '40px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} 
                                onClick={openCreate}
                            >
                                <Plus size={16} /> {t('New Vendor', 'New Vendor')}
                            </button>
                        )}
                        {canAdd && activeTab === 'Vendor Types' && hasTabPermission(user, 'partners', 'Vendor Types') && (
                            <button 
                                className="btn-modern btn-primary px-4 py-2 shadow-sm" 
                                style={{ borderRadius: '10px', height: '40px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} 
                                onClick={() => { setEditingVT(null); setVtName(''); setShowVTModal(true); }}
                            >
                                <Plus size={16} /> {t('New Type', 'New Type')}
                            </button>
                        )}
                    </div>
                </div>

                {/* MAIN CONTENT AREA */}
                <div className="premium-table-container">
                    {tabs.length > 0 ? (
                        <>
                            <div className="no-print d-flex justify-content-between align-items-center mb-4 px-2">
                                <ResponsiveTabs activeLabel={activeTab}>
                                    {tabs.map(tab => {
                                        const count = tab === 'Customers' ? (customers?.length || 0) : tab === 'Vendors' ? (vendors?.length || 0) : (vendorTypes?.length || 0);
                                        return (
                                            <button 
                                                key={tab}
                                                className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                                onClick={() => handleTabChange(tab)}
                                            >
                                                {t(tab, tab)}
                                                <span style={{ 
                                                    marginLeft: '6px', 
                                                    fontSize: '11px', 
                                                    opacity: 0.8, 
                                                    background: activeTab === tab ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)', 
                                                    padding: '2px 8px', 
                                                    borderRadius: '10px',
                                                    fontWeight: 700 
                                                }}>
                                                    {count}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </ResponsiveTabs>
                            </div>

                            <div style={{ minHeight: '400px' }}>
                                {/* Customers Tab */}
                                {activeTab === 'Customers' && hasTabPermission(user, 'partners', 'Customers') && (
                            <div key={`customers-${JSON.stringify(visiblePartnersCols)}`} className="table-responsive">
                                <table ref={cusTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            {visiblePartnersCols.ID && <th style={{ width: '80px' }}>ID</th>}
                                            {visiblePartnersCols.Name && <th>Customer Name</th>}
                                            {visiblePartnersCols.TIN && <th>TIN</th>}
                                            {visiblePartnersCols.SalesPerson && <th>Assigned Sales Rep</th>}
                                            {visiblePartnersCols.Phone1 && <th>Phone 1</th>}
                                            {visiblePartnersCols.Phone2 && <th>Phone 2</th>}
                                            {visiblePartnersCols.Address && <th>Address</th>}
                                            {visiblePartnersCols.TelegramID && <th>Telegram ID</th>}
                                            {visiblePartnersCols.Actions && <th className="no-export text-end" style={{ width: '100px' }}>Actions</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {customers && customers.map(c => {
                                            const initial = (c.name || 'C').trim().charAt(0).toUpperCase();
                                            return (
                                                <tr 
                                                    key={c.id} 
                                                    onClick={(e) => { 
                                                        if (e.target.closest('.dtr-control') || e.target.closest('a') || e.target.closest('button')) return;
                                                        openEdit(c); 
                                                    }} 
                                                    style={{ cursor: 'pointer' }}
                                                >
                                                    {visiblePartnersCols.ID && (
                                                        <td data-label="ID">
                                                            <span style={{ 
                                                                fontWeight: 700, 
                                                                color: 'var(--odoo-primary)', 
                                                                background: 'rgba(113, 75, 103, 0.08)', 
                                                                padding: '4px 10px', 
                                                                borderRadius: '8px', 
                                                                fontSize: '0.8rem', 
                                                                fontFamily: 'monospace' 
                                                            }}>
                                                                #{c.id}
                                                            </span>
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Name && (
                                                        <td data-label="Customer Name">
                                                            <div className="d-flex align-items-center gap-3">
                                                                <div style={{
                                                                    width: '36px',
                                                                    height: '36px',
                                                                    borderRadius: '10px',
                                                                    background: 'linear-gradient(135deg, rgba(113, 75, 103, 0.12), rgba(113, 75, 103, 0.25))',
                                                                    color: 'var(--odoo-primary)',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    fontWeight: 800,
                                                                    fontSize: '0.9rem',
                                                                    flexShrink: 0,
                                                                    boxShadow: '0 2px 6px rgba(113, 75, 103, 0.1)'
                                                                }}>
                                                                    {initial}
                                                                </div>
                                                                <div>
                                                                    <div className="d-flex align-items-center gap-2 flex-wrap">
                                                                        <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>{c.name}</span>
                                                                        <span style={{
                                                                            fontSize: '10px',
                                                                            fontWeight: 700,
                                                                            padding: '2px 7px',
                                                                            borderRadius: '6px',
                                                                            background: (c.partnerType || 'Company') === 'Personal' ? '#ecfdf5' : '#eff6ff',
                                                                            color: (c.partnerType || 'Company') === 'Personal' ? '#059669' : '#2563eb',
                                                                            border: `1px solid ${(c.partnerType || 'Company') === 'Personal' ? '#a7f3d0' : '#bfdbfe'}`
                                                                        }}>
                                                                            {(c.partnerType || 'Company') === 'Personal' ? 'Personal' : 'Company'}
                                                                        </span>
                                                                    </div>
                                                                    {(c.partnerType || 'Company') === 'Company' && c.contactName && (
                                                                        <div style={{ fontSize: '11.5px', color: '#334155', marginTop: '2px', fontWeight: 500 }}>
                                                                            👤 {c.contactName}{c.contactPosition ? ` (${c.contactPosition})` : ''}
                                                                        </div>
                                                                    )}
                                                                    {c.address && (
                                                                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                                            <span>📍</span> <span>{c.address}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.TIN && (
                                                        <td data-label="TIN">
                                                            {c.tin ? (
                                                                c.tin === '0000000000' ? (
                                                                    <span style={{ 
                                                                        fontFamily: 'monospace', 
                                                                        fontWeight: 500, 
                                                                        background: '#f8fafc', 
                                                                        color: '#64748b', 
                                                                        border: '1px dashed #cbd5e1',
                                                                        padding: '3px 8px', 
                                                                        borderRadius: '6px', 
                                                                        fontSize: '0.8rem',
                                                                        letterSpacing: '0.04em'
                                                                    }} title="Customer has no TIN (0000000000)">
                                                                        0000000000 <span style={{ fontSize: '10px', color: '#94a3b8' }}>(No TIN)</span>
                                                                    </span>
                                                                ) : (
                                                                    <span style={{ 
                                                                        fontFamily: 'monospace', 
                                                                        fontWeight: 600, 
                                                                        background: '#f1f5f9', 
                                                                        color: '#334155', 
                                                                        padding: '4px 8px', 
                                                                        borderRadius: '6px', 
                                                                        fontSize: '0.82rem',
                                                                        letterSpacing: '0.04em'
                                                                    }}>
                                                                        {c.tin}
                                                                    </span>
                                                                )
                                                            ) : (
                                                                <span style={{ color: '#94a3b8' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.SalesPerson && (
                                                        <td data-label="Assigned Sales Rep">
                                                            {c.salesPersonUsername || c.salesPersonName ? (
                                                                <span className="badge" style={{ 
                                                                    background: '#eff6ff', 
                                                                    color: '#2563eb', 
                                                                    border: '1px solid #dbeafe',
                                                                    padding: '5px 10px', 
                                                                    borderRadius: '8px', 
                                                                    fontWeight: 600, 
                                                                    fontSize: '0.8rem',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '6px'
                                                                }}>
                                                                    <User size={13} />
                                                                    <span>{c.salesPersonUsername || c.salesPersonName}</span>
                                                                    {c.salesPersonRole && <span style={{ opacity: 0.7, fontSize: '10px' }}>({c.salesPersonRole})</span>}
                                                                </span>
                                                            ) : (
                                                                <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Phone1 && (
                                                        <td data-label="Phone 1">
                                                            {c.phone1 ? (
                                                                <a href={`tel:${c.phone1}`} onClick={e => e.stopPropagation()} style={{ color: '#0f172a', textDecoration: 'none', fontWeight: 600, fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                                    <Phone size={13} style={{ color: '#10b981' }} />
                                                                    <span>{c.phone1}</span>
                                                                </a>
                                                            ) : (
                                                                <span style={{ color: '#94a3b8' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Phone2 && (
                                                        <td data-label="Phone 2">
                                                            {c.phone2 ? (
                                                                <a href={`tel:${c.phone2}`} onClick={e => e.stopPropagation()} style={{ color: '#475569', textDecoration: 'none', fontWeight: 500, fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                                    <Phone size={13} style={{ color: '#94a3b8' }} />
                                                                    <span>{c.phone2}</span>
                                                                </a>
                                                            ) : (
                                                                <span style={{ color: '#94a3b8' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Address && (
                                                        <td data-label="Address">
                                                            <span style={{ color: '#475569', fontSize: '0.85rem' }}>{c.address || '—'}</span>
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.TelegramID && (
                                                        <td data-label="Telegram ID">
                                                            {c.telegramChatId ? (
                                                                <span className="badge" style={{ 
                                                                    background: '#f0f9ff', 
                                                                    color: '#0284c7', 
                                                                    border: '1px solid #bae6fd', 
                                                                    padding: '4px 9px', 
                                                                    borderRadius: '6px', 
                                                                    fontSize: '11px', 
                                                                    fontFamily: 'monospace',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '4px'
                                                                }}>
                                                                    <MessageSquare size={12} />
                                                                    <span>{c.telegramChatId}</span>
                                                                </span>
                                                            ) : (
                                                                <span style={{ color: '#94a3b8' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Actions && (canEdit || canDelete) && (
                                                        <td data-label="Actions" className="no-export text-end">
                                                            <div className="d-flex align-items-center justify-content-end gap-1">
                                                                {canEdit && (
                                                                    <button 
                                                                        className="action-btn" 
                                                                        title="Edit Customer" 
                                                                        onClick={(e) => { e.stopPropagation(); openEdit(c); }}
                                                                        style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#fff', color: 'var(--odoo-primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                                                                    >
                                                                        <Edit2 size={14} />
                                                                    </button>
                                                                )}
                                                                {canDelete && (
                                                                    <button 
                                                                        className="action-btn" 
                                                                        title="Delete Customer" 
                                                                        onClick={(e) => { e.stopPropagation(); handleDelete(c.id); }}
                                                                        style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fee2e2', background: '#fff', color: '#ef4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                                                                    >
                                                                        <Trash2 size={14} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* Vendors Tab */}
                        {activeTab === 'Vendors' && hasTabPermission(user, 'partners', 'Vendors') && (
                            <div key={`vendors-${JSON.stringify(visiblePartnersCols)}`} className="table-responsive">
                                <table ref={venTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            {visiblePartnersCols.ID && <th style={{ width: '80px' }}>ID</th>}
                                            {visiblePartnersCols.Name && <th>Vendor Name</th>}
                                            {visiblePartnersCols.TIN && <th>TIN</th>}
                                            {visiblePartnersCols.VendorType && <th>Vendor Type</th>}
                                            {visiblePartnersCols.Phone1 && <th>Phone 1</th>}
                                            {visiblePartnersCols.Phone2 && <th>Phone 2</th>}
                                            {visiblePartnersCols.Address && <th>Address</th>}
                                            {visiblePartnersCols.Actions && <th className="no-export text-end" style={{ width: '100px' }}>Actions</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {vendors && vendors.map(v => {
                                            const initial = (v.name || 'V').trim().charAt(0).toUpperCase();
                                            return (
                                                <tr 
                                                    key={v.id} 
                                                    onClick={(e) => { 
                                                        if (e.target.closest('.dtr-control') || e.target.closest('a') || e.target.closest('button')) return;
                                                        openEdit(v); 
                                                    }} 
                                                    style={{ cursor: 'pointer' }}
                                                >
                                                    {visiblePartnersCols.ID && (
                                                        <td data-label="ID">
                                                            <span style={{ 
                                                                fontWeight: 700, 
                                                                color: '#059669', 
                                                                background: 'rgba(16, 185, 129, 0.08)', 
                                                                padding: '4px 10px', 
                                                                borderRadius: '8px', 
                                                                fontSize: '0.8rem', 
                                                                fontFamily: 'monospace' 
                                                            }}>
                                                                #{v.id}
                                                            </span>
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Name && (
                                                        <td data-label="Vendor Name">
                                                            <div className="d-flex align-items-center gap-3">
                                                                <div style={{
                                                                    width: '36px',
                                                                    height: '36px',
                                                                    borderRadius: '10px',
                                                                    background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(16, 185, 129, 0.25))',
                                                                    color: '#059669',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    fontWeight: 800,
                                                                    fontSize: '0.9rem',
                                                                    flexShrink: 0,
                                                                    boxShadow: '0 2px 6px rgba(16, 185, 129, 0.1)'
                                                                }}>
                                                                    {initial}
                                                                </div>
                                                                <div>
                                                                    <div className="d-flex align-items-center gap-2 flex-wrap">
                                                                        <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>{v.name}</span>
                                                                        <span style={{
                                                                            fontSize: '10px',
                                                                            fontWeight: 700,
                                                                            padding: '2px 7px',
                                                                            borderRadius: '6px',
                                                                            background: (v.partnerType || 'Company') === 'Personal' ? '#ecfdf5' : '#eff6ff',
                                                                            color: (v.partnerType || 'Company') === 'Personal' ? '#059669' : '#2563eb',
                                                                            border: `1px solid ${(v.partnerType || 'Company') === 'Personal' ? '#a7f3d0' : '#bfdbfe'}`
                                                                        }}>
                                                                            {(v.partnerType || 'Company') === 'Personal' ? 'Personal' : 'Company'}
                                                                        </span>
                                                                    </div>
                                                                    {(v.partnerType || 'Company') === 'Company' && v.contactName && (
                                                                        <div style={{ fontSize: '11.5px', color: '#334155', marginTop: '2px', fontWeight: 500 }}>
                                                                            👤 {v.contactName}{v.contactPosition ? ` (${v.contactPosition})` : ''}
                                                                        </div>
                                                                    )}
                                                                    {v.address && (
                                                                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                                            <span>📍</span> <span>{v.address}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.TIN && (
                                                        <td data-label="TIN">
                                                            {v.tin ? (
                                                                <span style={{ 
                                                                    fontFamily: 'monospace', 
                                                                    fontWeight: 600, 
                                                                    background: '#f1f5f9', 
                                                                    color: '#334155', 
                                                                    padding: '4px 8px', 
                                                                    borderRadius: '6px', 
                                                                    fontSize: '0.82rem',
                                                                    letterSpacing: '0.04em'
                                                                }}>
                                                                    {v.tin}
                                                                </span>
                                                            ) : (
                                                                <span style={{ color: '#94a3b8' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.VendorType && (
                                                        <td data-label="Vendor Type">
                                                            <span className="badge" style={{ 
                                                                background: '#f5f3ff', 
                                                                color: '#7c3aed', 
                                                                border: '1px solid #ddd6fe',
                                                                padding: '5px 12px', 
                                                                borderRadius: '12px', 
                                                                fontSize: '0.8rem', 
                                                                fontWeight: 600,
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '5px'
                                                            }}>
                                                                <Building2 size={13} />
                                                                <span>{v.vendorTypeName || 'General Supplier'}</span>
                                                            </span>
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Phone1 && (
                                                        <td data-label="Phone 1">
                                                            {v.phone1 ? (
                                                                <a href={`tel:${v.phone1}`} onClick={e => e.stopPropagation()} style={{ color: '#0f172a', textDecoration: 'none', fontWeight: 600, fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                                    <Phone size={13} style={{ color: '#10b981' }} />
                                                                    <span>{v.phone1}</span>
                                                                </a>
                                                            ) : (
                                                                <span style={{ color: '#94a3b8' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Phone2 && (
                                                        <td data-label="Phone 2">
                                                            {v.phone2 ? (
                                                                <a href={`tel:${v.phone2}`} onClick={e => e.stopPropagation()} style={{ color: '#475569', textDecoration: 'none', fontWeight: 500, fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                                    <Phone size={13} style={{ color: '#94a3b8' }} />
                                                                    <span>{v.phone2}</span>
                                                                </a>
                                                            ) : (
                                                                <span style={{ color: '#94a3b8' }}>—</span>
                                                            )}
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Address && (
                                                        <td data-label="Address">
                                                            <span style={{ color: '#475569', fontSize: '0.85rem' }}>{v.address || '—'}</span>
                                                        </td>
                                                    )}
                                                    {visiblePartnersCols.Actions && (canEdit || canDelete) && (
                                                        <td data-label="Actions" className="no-export text-end">
                                                            <div className="d-flex align-items-center justify-content-end gap-1">
                                                                {canEdit && (
                                                                    <button 
                                                                        className="action-btn" 
                                                                        title="Edit Vendor" 
                                                                        onClick={(e) => { e.stopPropagation(); openEdit(v); }}
                                                                        style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#fff', color: '#059669', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                                                                    >
                                                                        <Edit2 size={14} />
                                                                    </button>
                                                                )}
                                                                {canDelete && (
                                                                    <button 
                                                                        className="action-btn" 
                                                                        title="Delete Vendor" 
                                                                        onClick={(e) => { e.stopPropagation(); handleDelete(v.id); }}
                                                                        style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fee2e2', background: '#fff', color: '#ef4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
                                                                    >
                                                                        <Trash2 size={14} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* Vendor Types Tab */}
                        {activeTab === 'Vendor Types' && hasTabPermission(user, 'partners', 'Vendor Types') && (
                            <div className="table-responsive">
                                <table ref={vtTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr>
                                            <th style={{ width: '80px' }}>ID</th>
                                            <th>Vendor Type Name</th>
                                            <th className="no-export text-end" style={{ width: '100px' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {vendorTypes.map(vt => (
                                            <tr 
                                                key={vt.id} 
                                                onClick={(e) => {
                                                    if (e.target.closest('button')) return;
                                                    setEditingVT(vt); 
                                                    setVtName(vt.name); 
                                                    setShowVTModal(true); 
                                                }} 
                                                style={{ cursor: 'pointer' }}
                                            >
                                                <td data-label="ID">
                                                    <span style={{ 
                                                        fontWeight: 700, 
                                                        color: '#7c3aed', 
                                                        background: 'rgba(124, 58, 237, 0.08)', 
                                                        padding: '4px 10px', 
                                                        borderRadius: '8px', 
                                                        fontSize: '0.8rem', 
                                                        fontFamily: 'monospace' 
                                                    }}>
                                                        #{vt.id}
                                                    </span>
                                                </td>
                                                <td data-label="Vendor Type Name">
                                                    <div className="d-flex align-items-center gap-2">
                                                        <span style={{ fontSize: '1rem' }}>🏷️</span>
                                                        <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>{vt.name}</span>
                                                    </div>
                                                </td>
                                                <td data-label="Actions" className="no-export text-end">
                                                    <div className="d-flex align-items-center justify-content-end gap-1">
                                                        {canEdit && (
                                                            <button 
                                                                className="action-btn" 
                                                                title="Edit Type" 
                                                                onClick={(e) => { e.stopPropagation(); setEditingVT(vt); setVtName(vt.name); setShowVTModal(true); }}
                                                                style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#fff', color: '#7c3aed', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                                                            >
                                                                <Edit2 size={14} />
                                                            </button>
                                                        )}
                                                        {canDelete && (
                                                            <button 
                                                                className="action-btn" 
                                                                title="Delete Type" 
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteVT(vt.id); }}
                                                                style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fee2e2', background: '#fff', color: '#ef4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            ) : (
                <div className="alert alert-warning text-center p-5 m-3" style={{ borderRadius: '12px' }}>
                    <AlertTriangle className="mb-2 text-warning" size={36} />
                    <h5 className="fw-bold">Access Restricted</h5>
                    <p className="text-muted mb-0">You do not have permission to view any tabs in the Partners module.</p>
                </div>
            )}
        </div>

                {/* Customer / Vendor Modal */}
                {showModal && (
                    <div className="modal-overlay">
                        <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '580px', width: '95%' }}>
                            <div className="modal-header-premium">
                                <div className="d-flex align-items-center gap-3">
                                    <div className="modal-icon-box">
                                        <Users size={24} />
                                    </div>
                                    <div>
                                        <h3 className="modal-title-premium">{formData.id ? 'Update' : 'Create New'} {activeTab.slice(0, -1)}</h3>
                                        <p className="modal-subtitle-premium">Fill in the partner directory and contact details</p>
                                    </div>
                                </div>
                                <button className="close-btn-premium" onClick={() => setShowModal(false)}>
                                    <X size={20} />
                                </button>
                            </div>

                            <form onSubmit={handleSave} className="p-4">
                                {/* Partner Type Toggle: Company vs Personal */}
                                <div className="form-group mb-3">
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                                        Account Type
                                    </label>
                                    <div className="d-flex gap-2">
                                        {['Company', 'Personal'].map(type => {
                                            const active = (formData.partnerType || 'Company') === type;
                                            return (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, partnerType: type })}
                                                    style={{
                                                        flex: 1,
                                                        padding: '10px 14px',
                                                        borderRadius: '10px',
                                                        border: `2px solid ${active ? (type === 'Company' ? '#2563eb' : '#059669') : '#e2e8f0'}`,
                                                        background: active ? (type === 'Company' ? '#eff6ff' : '#ecfdf5') : '#fff',
                                                        color: active ? (type === 'Company' ? '#1d4ed8' : '#047857') : '#64748b',
                                                        fontWeight: 700,
                                                        fontSize: '0.88rem',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        gap: '8px',
                                                        cursor: 'pointer',
                                                        transition: 'all 0.15s'
                                                    }}
                                                >
                                                    {type === 'Company' ? <Building2 size={16} /> : <User size={16} />}
                                                    <span>{type}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {inputField(
                                    (formData.partnerType || 'Company') === 'Company' ? 'Company Name' : 'Full Name',
                                    'name',
                                    {
                                        required: true,
                                        placeholder: (formData.partnerType || 'Company') === 'Company' ? 'e.g. ABC Trading PLC' : 'e.g. Abebe Kebede'
                                    }
                                )}

                                {(formData.partnerType || 'Company') === 'Company' && (
                                    <div className="row g-3">
                                        <div className="col-md-6">
                                            {inputField('Contact Person Name', 'contactName', { placeholder: 'e.g. Abebe Kebede' })}
                                        </div>
                                        <div className="col-md-6">
                                            {inputField('Position / Title', 'contactPosition', { placeholder: 'e.g. General Manager, Purchaser' })}
                                        </div>
                                    </div>
                                )}

                                <div className="form-group mb-3">
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                                        Tax Identification Number (TIN)
                                        {(formData.partnerType || 'Company') === 'Company' ? (
                                            <span style={{ color: '#ef4444', marginLeft: '4px' }}>*</span>
                                        ) : (
                                            <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: '6px', fontWeight: 400 }}>
                                                (Optional: Defaults to 0000000000)
                                            </span>
                                        )}
                                    </label>
                                    <input
                                        className="modern-input"
                                        value={formData.tin || ''}
                                        onChange={e => setFormData({ ...formData, tin: e.target.value })}
                                        placeholder={(formData.partnerType || 'Company') === 'Company' ? 'Enter 10-digit company TIN' : '0000000000'}
                                        maxLength={10}
                                        required={(formData.partnerType || 'Company') === 'Company'}
                                        style={{ borderRadius: '10px' }}
                                    />
                                    <small style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                                        {(formData.partnerType || 'Company') === 'Company'
                                            ? '* Required: Unique 10-digit TIN (cannot be 0000000000). Same phone can be shared across companies.'
                                            : '* Optional for Personal accounts. Uniqueness is enforced on Primary Phone below.'}
                                    </small>
                                </div>
                                
                                {/* Assigned Sales Person Dropdown (Users with Sales / Cashier / Admin role) */}
                                {activeTab === 'Customers' && (
                                    <div className="form-group mb-3">
                                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                                            Assigned Sales Representative
                                            <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: '6px' }}>(Optional)</span>
                                        </label>
                                        <select
                                            className="modern-input"
                                            value={formData.salesPersonId || ''}
                                            onChange={e => {
                                                const selectedId = e.target.value;
                                                const selectedUser = usersList.find(u => String(u.id) === String(selectedId));
                                                setFormData({
                                                    ...formData,
                                                    salesPersonId: selectedId || null,
                                                    salesPersonName: selectedUser ? selectedUser.username : ''
                                                });
                                            }}
                                            style={{ borderRadius: '10px' }}
                                        >
                                            <option value="">-- Select Sales Representative --</option>
                                            {usersList.map(u => (
                                                <option key={u.id} value={u.id}>
                                                    {u.firstName ? `${u.firstName} ${u.lastName || ''} (@${u.username})` : u.username} {u.role ? `— ${u.role}` : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {activeTab === 'Vendors' && (
                                    <div className="form-group mb-3">
                                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                                            Vendor Classification / Type
                                        </label>
                                        <select 
                                            className="modern-input" 
                                            value={formData.vendorTypeId || ''} 
                                            onChange={e => setFormData({ ...formData, vendorTypeId: e.target.value })}
                                            style={{ borderRadius: '10px' }}
                                        >
                                            <option value="">-- Select Type --</option>
                                            {vendorTypes.map(vt => <option key={vt.id} value={vt.id}>{vt.name}</option>)}
                                        </select>
                                    </div>
                                )}

                                <div className="row g-3">
                                    <div className="col-md-6">
                                        {inputField(
                                            (formData.partnerType || 'Company') === 'Personal' ? 'Primary Phone (Unique)' : 'Primary Phone',
                                            'phone1',
                                            {
                                                required: (formData.partnerType || 'Company') === 'Personal',
                                                placeholder: 'e.g. 0911000000',
                                                pattern: '\\d+',
                                                title: 'Numbers only'
                                            }
                                        )}
                                    </div>
                                    <div className="col-md-6">
                                        {inputField('Secondary Phone', 'phone2', { placeholder: 'e.g. 0922000000', pattern: '\\d+', title: 'Numbers only' })}
                                    </div>
                                </div>
                                {(() => {
                                    const p1 = (formData.phone1 || '').trim();
                                    if (!p1) return null;
                                    const list = activeTab === 'Customers' ? (customers || []) : (vendors || []);
                                    const shared = list.filter(x => x.phone1 === p1 && String(x.id) !== String(formData.id));
                                    if (shared.length === 0) return null;
                                    const hasPersonalDup = (formData.partnerType || 'Company') === 'Personal' && shared.some(x => (x.partnerType || 'Company') === 'Personal');
                                    return (
                                        <div style={{
                                            fontSize: '11.5px',
                                            padding: '8px 12px',
                                            borderRadius: '8px',
                                            marginBottom: '12px',
                                            background: hasPersonalDup ? '#fef2f2' : '#eff6ff',
                                            color: hasPersonalDup ? '#b91c1c' : '#1d4ed8',
                                            border: `1px solid ${hasPersonalDup ? '#fecaca' : '#bfdbfe'}`
                                        }}>
                                            {hasPersonalDup ? '⚠️ ' : 'ℹ️ '}
                                            Phone <strong>{p1}</strong> is also linked to:{' '}
                                            {shared.map(x => `${x.name} (${x.partnerType || 'Company'})`).join(', ')}
                                            {hasPersonalDup && ' — Personal accounts require a unique phone.'}
                                        </div>
                                    );
                                })()}

                                {inputField('Physical Address / Location', 'address', { placeholder: 'Subcity, Street, Building, Office No...' })}
                                {activeTab === 'Customers' && inputField('Telegram Chat ID / Username', 'telegramChatId', { placeholder: 'e.g. @abctrading or numeric Chat ID' })}

                                <div className="d-flex justify-content-between align-items-center mt-4 pt-3" style={{ borderTop: '1px solid #f1f5f9' }}>
                                    <div>
                                        {formData.id && (
                                            <button 
                                                type="button" 
                                                className="btn-modern px-3" 
                                                style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5', borderRadius: '10px' }} 
                                                onClick={() => { setShowModal(false); handleDelete(formData.id); }}
                                            >
                                                <Trash2 size={16} /> Delete Record
                                            </button>
                                        )}
                                    </div>
                                    <div className="d-flex gap-2">
                                        <button 
                                            type="button" 
                                            className="btn-modern btn-secondary px-4" 
                                            onClick={() => setShowModal(false)}
                                            style={{ borderRadius: '10px' }}
                                        >
                                            Discard
                                        </button>
                                        <button 
                                            type="submit" 
                                            disabled={isSaving}
                                            className="btn-modern btn-primary px-4" 
                                            style={{ background: 'var(--odoo-primary)', borderRadius: '10px', boxShadow: '0 4px 12px var(--odoo-primary-shadow)', opacity: isSaving ? 0.65 : 1 }}
                                        >
                                            {isSaving ? 'Saving...' : (formData.id ? 'Save Changes' : `Create ${activeTab.slice(0, -1)}`)}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* Import Modal */}
                {showImportModal && (
                    <div className="modal-overlay">
                        <div className="modal-content premium-modal animate-slide-up shadow-lg" style={{ maxWidth: '850px', width: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                            <div className="modal-header-premium">
                                <div className="d-flex align-items-center gap-3">
                                    <div className="modal-icon-box">
                                        <FileSpreadsheet size={24} />
                                    </div>
                                    <div>
                                        <h3 className="modal-title-premium">Import {activeTab}</h3>
                                        <p className="modal-subtitle-premium">Bulk import directory from Excel (.xlsx, .xls) or CSV spreadsheet</p>
                                    </div>
                                </div>
                                <button className="close-btn-premium" onClick={() => !importLoading && setShowImportModal(false)}>
                                    <X size={20} />
                                </button>
                            </div>

                            <div style={{ overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                {/* Instructions & Template Download Card */}
                                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: '13px', color: '#1e293b', marginBottom: '3px' }}>Spreadsheet Guidelines</div>
                                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                                            {activeTab === 'Customers' 
                                            ? <span>Mandatory: <strong>Customer Name</strong>. <strong>TIN</strong> (10 numeric digits, unique. If customer has no TIN, leave blank or enter <code>0000000000</code>). Optional: Phone 1, Phone 2, Address, Assigned Sales Rep, Telegram ID.</span>
                                            : <span>Mandatory: <strong>Vendor Name</strong>, <strong>TIN</strong> (10 numeric digits). Optional: Phone 1, Phone 2, Address, Vendor Type.</span>}
                                        </div>
                                    </div>
                                    <button 
                                        type="button" 
                                        onClick={handleDownloadTemplate} 
                                        className="btn-modern btn-secondary" 
                                        style={{ fontSize: '12px', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', borderRadius: '10px' }}
                                    >
                                        <Download size={14} /> Download Sample Template
                                    </button>
                                </div>

                                {/* File Upload Box */}
                                <div 
                                    onClick={() => fileInputRef.current?.click()}
                                    style={{
                                        border: '2px dashed #cbd5e1',
                                        borderRadius: '14px',
                                        padding: '28px 16px',
                                        textAlign: 'center',
                                        cursor: 'pointer',
                                        background: importFile ? '#f0fdf4' : '#fafafa',
                                        borderColor: importFile ? '#22c55e' : '#cbd5e1',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    <input 
                                        ref={fileInputRef} 
                                        type="file" 
                                        accept=".xlsx, .xls, .csv" 
                                        style={{ display: 'none' }} 
                                        onChange={handleFileSelect} 
                                    />
                                    <Upload size={34} style={{ color: importFile ? '#16a34a' : '#64748b', marginBottom: '8px' }} />
                                    <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b' }}>
                                        {importFile ? importFile.name : 'Click to select Excel (.xlsx, .xls) or CSV file'}
                                    </div>
                                    <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>
                                        {importFile ? `${(importFile.size / 1024).toFixed(1)} KB — Click to change file` : 'Ensure file matches the template column format'}
                                    </div>
                                </div>

                                {/* Error Alert */}
                                {importError && (
                                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '10px', color: '#b91c1c', fontSize: '13px' }}>
                                        <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                                        <div>{importError}</div>
                                    </div>
                                )}

                                {/* Data Preview Table */}
                                {importData.length > 0 && (
                                    <div>
                                        <div className="d-flex justify-content-between align-items-center mb-2">
                                            <div style={{ fontWeight: 700, fontSize: '13px', color: '#1e293b' }}>
                                                Preview ({importData.length} total rows)
                                            </div>
                                            <div className="d-flex gap-2" style={{ fontSize: '11px' }}>
                                                <span style={{ background: '#dcfce7', color: '#15803d', padding: '4px 10px', borderRadius: '8px', fontWeight: 700 }}>
                                                    ✓ {importData.filter(r => r.isValid).length} Valid Rows
                                                </span>
                                                {importData.filter(r => !r.isValid).length > 0 && (
                                                    <span style={{ background: '#fee2e2', color: '#b91c1c', padding: '4px 10px', borderRadius: '8px', fontWeight: 700 }}>
                                                        ✕ {importData.filter(r => !r.isValid).length} Invalid Rows (skipped)
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div style={{ maxHeight: '240px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                                            <table className="table table-sm table-bordered mb-0" style={{ fontSize: '12px', width: '100%' }}>
                                                <thead style={{ background: '#f8fafc', position: 'sticky', top: 0, zIndex: 1 }}>
                                                    <tr>
                                                        <th style={{ width: '45px' }}>#</th>
                                                        <th>Status</th>
                                                        <th>Name</th>
                                                        <th>TIN</th>
                                                        <th>Phone 1</th>
                                                        <th>Address</th>
                                                        <th>{activeTab === 'Customers' ? 'Sales Rep' : 'Vendor Type'}</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {importData.map((row, idx) => (
                                                        <tr key={idx} style={{ background: row.isValid ? 'transparent' : '#fff5f5' }}>
                                                            <td style={{ color: '#94a3b8' }}>{row.rowNum}</td>
                                                            <td>
                                                                {row.isValid ? (
                                                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#16a34a', fontWeight: 700, fontSize: '11px' }}>
                                                                        <CheckCircle2 size={12} /> Valid
                                                                    </span>
                                                                ) : (
                                                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#ef4444', fontWeight: 700, fontSize: '11px' }} title={row.error}>
                                                                        <AlertTriangle size={12} /> {row.error}
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td style={{ fontWeight: 600 }}>{row.name || '—'}</td>
                                                            <td><code>{row.tin || '—'}</code></td>
                                                            <td>{row.phone1 || '—'}</td>
                                                            <td style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.address || '—'}</td>
                                                            <td>{row.typeOrRep || '—'}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="d-flex justify-content-between align-items-center p-3" style={{ borderTop: '1px solid #e2e8f0' }}>
                                <button 
                                    type="button" 
                                    className="btn-modern btn-secondary px-4" 
                                    disabled={importLoading} 
                                    onClick={() => { setShowImportModal(false); setImportData([]); setImportFile(null); }}
                                    style={{ borderRadius: '10px' }}
                                >
                                    Cancel
                                </button>
                                <button 
                                    type="button" 
                                    className="btn-modern btn-primary px-4 py-2" 
                                    disabled={importLoading || importData.filter(r => r.isValid).length === 0}
                                    onClick={handleSubmitImport}
                                    style={{ background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none', borderRadius: '10px' }}
                                >
                                    {importLoading ? 'Importing…' : `Confirm & Import ${importData.filter(r => r.isValid).length} ${activeTab}`}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Vendor Type Modal */}
                {showVTModal && (
                    <div className="modal-overlay">
                        <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '480px', width: '95%' }}>
                            <div className="modal-header-premium">
                                <div className="d-flex align-items-center gap-3">
                                    <div className="modal-icon-box">
                                        <Building2 size={24} />
                                    </div>
                                    <div>
                                        <h3 className="modal-title-premium">{editingVT ? 'Edit' : 'Create'} Vendor Type</h3>
                                        <p className="modal-subtitle-premium">Categorize your supplier and partner network</p>
                                    </div>
                                </div>
                                <button className="close-btn-premium" onClick={() => { setShowVTModal(false); setEditingVT(null); }}>
                                    <X size={20} />
                                </button>
                            </div>

                            <form onSubmit={handleSaveVT} className="p-4">
                                <div className="form-group mb-4">
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                                        Type / Classification Name <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <input 
                                        className="modern-input" 
                                        value={vtName} 
                                        onChange={e => setVtName(e.target.value)} 
                                        required 
                                        placeholder="e.g. Raw Material Supplier, Wholesaler..." 
                                        style={{ borderRadius: '10px' }}
                                    />
                                </div>
                                <div className="d-flex justify-content-between align-items-center pt-3" style={{ borderTop: '1px solid #f1f5f9' }}>
                                    <div>
                                        {editingVT && (
                                            <button 
                                                type="button" 
                                                className="btn-modern px-3" 
                                                style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5', borderRadius: '10px' }} 
                                                onClick={() => { setShowVTModal(false); handleDeleteVT(editingVT.id); }}
                                            >
                                                <Trash2 size={16} /> Delete
                                            </button>
                                        )}
                                    </div>
                                    <div className="d-flex gap-2">
                                        <button 
                                            type="button" 
                                            className="btn-modern btn-secondary px-4" 
                                            onClick={() => { setShowVTModal(false); setEditingVT(null); }}
                                            style={{ borderRadius: '10px' }}
                                        >
                                            Cancel
                                        </button>
                                        <button 
                                            type="submit" 
                                            disabled={isSaving}
                                            className="btn-modern btn-primary px-4"
                                            style={{ background: 'var(--odoo-primary)', borderRadius: '10px', boxShadow: '0 4px 12px var(--odoo-primary-shadow)', opacity: isSaving ? 0.65 : 1 }}
                                        >
                                            {isSaving ? 'Saving...' : (editingVT ? 'Update Type' : 'Save Type')}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Partners;
