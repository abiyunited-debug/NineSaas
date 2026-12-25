import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
    FileText, Plus, Edit2, Trash2, Printer, CheckCircle, AlertTriangle, 
    Search, RefreshCw, Eye, DollarSign, CreditCard, Building2, User, 
    Calendar, Check, Zap, Droplet, Wifi, AlertCircle, ArrowUpRight,
    X, ShoppingCart, Send, Bell, Clock, MessageSquare, Phone, Copy
} from 'lucide-react';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import { printElement } from '../utils/printUtils';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../utils/authUtils';
import SearchableSelect from '../components/SearchableSelect';

const ALL_BILLING_TABS = [
    { id: 'Invoices', label: 'Rent Invoices', icon: <FileText size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'UtilityBills', label: 'Utility Bills', icon: <Zap size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> }
];

const Invoices = ({ user }) => {
    const allowedTabs = ALL_BILLING_TABS.filter(tab => hasTabPermission(user, 'invoices', tab.id));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'invoices', ALL_BILLING_TABS.map(t => t.id), 'Invoices'));

    useEffect(() => {
        if (allowedTabs.length > 0 && !allowedTabs.some(t => t.id === activeTab)) {
            setActiveTab(allowedTabs[0].id);
        }
    }, [allowedTabs, activeTab]);

    // Data lists
    const [invoices, setInvoices] = useState([]);
    const [utilityBills, setUtilityBills] = useState([]);
    const [utilityTypes, setUtilityTypes] = useState([]);
    const [contracts, setContracts] = useState([]);
    const [units, setUnits] = useState([]);
    const [tenants, setTenants] = useState([]);
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [settings, setSettings] = useState(null);

    const [loading, setLoading] = useState(true);
    const [msg, setMsg] = useState({ text: '', type: '' });
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');

    // Modals
    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const [invoiceForm, setInvoiceForm] = useState({
        id: null,
        invoiceNumber: '',
        contractId: '',
        tenantCompanyName: '',
        tenantTin: '',
        unitName: '',
        buildingName: '',
        months: 6, // default 6 months as requested
        unitPrice: 0, // contract price is exclusive of VAT
        grossRent: 0, // months * unitPrice
        subtotal: 0, // months * unitPrice
        vat: 0, // subtotal * 0.15 (15%)
        whd: 0, // subtotal * 0.03 (3% withholding)
        total: 0, // subtotal + vat - whd
        applyWithholding: true,
        month: '6 Months',
        status: '',
        paymentMethodId: '',
        reference: '',
        fsNumber: '',
        invoiceDate: new Date().toISOString().slice(0, 10),
        dueDate: ''
    });

    const [showPayModal, setShowPayModal] = useState(false);
    const [payItem, setPayItem] = useState(null); // { type: 'invoice' | 'utility', data: {} }
    const [payForm, setPayForm] = useState({ paymentMethodId: '', reference: '', fsNumber: '' });

    const [showPrintModal, setShowPrintModal] = useState(false);
    const [printInvoiceData, setPrintInvoiceData] = useState(null);

    const [showUtilityModal, setShowUtilityModal] = useState(false);
    const [showUtilityViewModal, setShowUtilityViewModal] = useState(false);
    const [viewUtilityData, setViewUtilityData] = useState(null);
    const [utilityForm, setUtilityForm] = useState({
        id: null, unitId: '', tenantId: '', utilityType: 'Electricity', amount: '', billDate: '', status: '', paymentMethodId: '', reference: ''
    });

    // Payment Methods Management State
    const [showPmModal, setShowPmModal] = useState(false);
    const [pmFormData, setPmFormData] = useState({ id: null, bankName: '', accountNo: '' });
    const [pmSearch, setPmSearch] = useState('');

    // Utility Types Table Management State
    const [showUtModal, setShowUtModal] = useState(false);
    const [utFormData, setUtFormData] = useState({ id: null, name: '', description: '' });
    const [utSearch, setUtSearch] = useState('');

    const invoicesRef = useRef(invoices);
    invoicesRef.current = invoices;
    const utilityBillsRef = useRef(utilityBills);
    utilityBillsRef.current = utilityBills;

    // DataTables Refs
    const invoiceTableRef = useRef(null);
    const dtInvoiceRef = useRef(null);
    const utilityTableRef = useRef(null);
    const dtUtilityRef = useRef(null);

    const [sendingTelegram, setSendingTelegram] = useState(false);
    const [sendingSms, setSendingSms] = useState(false);
    const [showSmsModal, setShowSmsModal] = useState(false);
    const [smsModalData, setSmsModalData] = useState({
        invoiceId: null,
        invoiceNumber: '',
        tenantName: '',
        phone: '',
        message: '',
        batchLinks: []
    });
    const [copiedSms, setCopiedSms] = useState(false);

    const showNotification = (text, type = 'success') => {
        setMsg({ text, type });
        setTimeout(() => setMsg({ text: '', type: '' }), 4000);
    };

    const buildTenantSmsPreview = (inv) => {
        const companyName = settings?.companyName || 'Building Management';
        const template = settings?.smsTemplate || 'ሰላም {tenantName}፣ የ{unitName} ({buildingName}) የ{month} የቤት ኪራይ ክፍያ ብር {total} (ደረሰኝ #{invoiceNumber}) የመክፈያ ቀን {dueDate} ({statusText}) ስለሆነ በወቅቱ እንዲከፍሉ በአክብሮት እናሳስባለን። - {companyName}';
        const days = Number(inv?.daysUntilDue ?? 0);
        let statusText = `${days} ቀን ይቀረዋል (Due in ${days}d)`;
        if (days < 0) statusText = `${Math.abs(days)} ቀን አልፎታል (Overdue by ${Math.abs(days)}d)`;
        else if (days === 0) statusText = 'ዛሬ ይከፈላል (Due Today)';
        const dueDateStr = inv?.dueDate ? new Date(inv.dueDate).toLocaleDateString() : 'N/A';

        return template
            .replace(/\{tenantName\}/g, inv?.tenantCompanyName || inv?.tenantContactName || 'ደንበኛ')
            .replace(/\{contactName\}/g, inv?.tenantContactName || inv?.tenantCompanyName || '')
            .replace(/\{unitName\}/g, inv?.unitName || 'Unit')
            .replace(/\{buildingName\}/g, inv?.buildingName || '')
            .replace(/\{invoiceNumber\}/g, inv?.invoiceNumber || '')
            .replace(/\{month\}/g, inv?.month || '')
            .replace(/\{total\}/g, Number(inv?.total || 0).toLocaleString())
            .replace(/\{dueDate\}/g, dueDateStr)
            .replace(/\{statusText\}/g, statusText)
            .replace(/\{companyName\}/g, companyName);
    };

    const normalizeSinglePhoneForSms = (raw) => {
        if (!raw) return '';
        const cleaned = String(raw).trim().replace(/[^\d+]/g, '');
        if (!cleaned) return '';
        if (cleaned.startsWith('09') && cleaned.length === 10) return '+251' + cleaned.slice(1);
        if (cleaned.startsWith('07') && cleaned.length === 10) return '+251' + cleaned.slice(1);
        if (cleaned.startsWith('9') && cleaned.length === 9) return '+251' + cleaned;
        if (cleaned.startsWith('7') && cleaned.length === 9) return '+251' + cleaned;
        if (cleaned.startsWith('251') && cleaned.length === 12) return '+' + cleaned;
        return cleaned;
    };

    const extractPhonesForSms = (...inputs) => {
        const list = [];
        const seen = new Set();
        inputs.forEach(val => {
            if (!val) return;
            String(val).split(/[\/,;\n\r]+/).forEach(part => {
                const norm = normalizeSinglePhoneForSms(part);
                if (norm && norm.replace(/\D/g, '').length >= 9 && !seen.has(norm)) {
                    seen.add(norm);
                    list.push(norm);
                }
            });
        });
        return list;
    };

    const normalizePhoneForSmsUri = (rawPhone) => {
        return extractPhonesForSms(rawPhone).join(',');
    };

    const openTenantSmsModal = (inv) => {
        const allPhones = extractPhonesForSms(inv.tenantPhone, inv.tenantSecondPhone);
        const msgText = buildTenantSmsPreview(inv);
        setSmsModalData({
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            tenantName: inv.tenantCompanyName || inv.tenantContactName || 'Tenant',
            contactName: inv.tenantContactName || '',
            primaryPhone: normalizeSinglePhoneForSms(inv.tenantPhone || ''),
            secondContactName: inv.tenantSecondContactName || '',
            secondPhone: normalizeSinglePhoneForSms(inv.tenantSecondPhone || ''),
            phone: allPhones.join(', '),
            message: msgText,
            batchLinks: []
        });
        setShowSmsModal(true);
    };

    const handleSendSmsAlert = async (invoiceId = null, customPayload = null) => {
        setSendingSms(true);
        try {
            const url = invoiceId
                ? `${API_URL}/invoices/notify-sms/${invoiceId}`
                : `${API_URL}/invoices/notify-sms`;
            const res = await axios.post(url, customPayload || {});

            if (res.data.mode === 'PHONE_LINK') {
                const links = res.data.smsLinks || [];
                if (links.length === 1 && links[0].smsUri) {
                    setSmsModalData(prev => ({
                        ...prev,
                        invoiceId: links[0].invoiceId,
                        invoiceNumber: links[0].invoiceNumber,
                        tenantName: links[0].tenantName,
                        phone: links[0].phone,
                        message: links[0].message,
                        batchLinks: []
                    }));
                    setShowSmsModal(true);
                    window.location.href = links[0].smsUri;
                } else if (links.length > 1) {
                    setSmsModalData({
                        invoiceId: null,
                        invoiceNumber: 'Multiple Due Invoices',
                        tenantName: `${links.length} Tenants Due Soon / Overdue`,
                        phone: '',
                        message: '',
                        batchLinks: links
                    });
                    setShowSmsModal(true);
                } else {
                    showNotification(res.data.message || 'No due invoices with phone numbers found.', 'warning');
                }
            } else {
                showNotification(res.data.message || 'Tenant SMS reminder sent via your phone gateway!');
                setShowSmsModal(false);
            }
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to send SMS reminder', 'danger');
        } finally {
            setSendingSms(false);
        }
    };

    const handleSendTelegramAlert = async (invoiceId = null) => {
        setSendingTelegram(true);
        try {
            const url = invoiceId 
                ? `${API_URL}/invoices/notify-telegram/${invoiceId}` 
                : `${API_URL}/invoices/notify-telegram`;
            const res = await axios.post(url);
            showNotification(res.data.message || 'Telegram payment reminder sent successfully!');
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to send Telegram reminder', 'danger');
        } finally {
            setSendingTelegram(false);
        }
    };

    const fetchAllData = async () => {
        setLoading(true);
        try {
            const [iRes, ubRes, utRes, cRes, uRes, tRes, pmRes, sRes] = await Promise.all([
                axios.get(`${API_URL}/invoices`),
                axios.get(`${API_URL}/utilities`),
                axios.get(`${API_URL}/utilities/types`).catch(() => ({ data: [] })),
                axios.get(`${API_URL}/contracts`),
                axios.get(`${API_URL}/buildings/units/all`),
                axios.get(`${API_URL}/tenants`),
                axios.get(`${API_URL}/payment-methods`),
                axios.get(`${API_URL}/settings`)
            ]);
            setInvoices(iRes.data);
            setUtilityBills(ubRes.data);
            setUtilityTypes(utRes.data || []);
            setContracts(cRes.data.filter(c => c.status === 'Active'));
            setUnits(uRes.data);
            setTenants(tRes.data);
            setPaymentMethods(pmRes.data);
            setSettings(sRes.data);
        } catch (err) {
            console.error('Failed to load billing data:', err);
            showNotification('Error loading billing records', 'danger');
        } finally {
            setLoading(false);
        }
    };

    const fetchUtilityTypesOnly = async () => {
        try {
            const res = await axios.get(`${API_URL}/utilities/types`);
            setUtilityTypes(res.data || []);
            return res.data;
        } catch (e) {
            console.error('Failed to reload utility types:', e);
        }
    };

    const handleSaveUT = async (e) => {
        e.preventDefault();
        try {
            if (utFormData.id) {
                const res = await axios.put(`${API_URL}/utilities/types/${utFormData.id}`, utFormData);
                showNotification('Utility type updated successfully');
                if (res.data?.name) {
                    setUtilityForm(prev => ({ ...prev, utilityType: res.data.name }));
                }
                fetchAllData();
            } else {
                const res = await axios.post(`${API_URL}/utilities/types`, utFormData);
                showNotification('Utility type added successfully');
                if (res.data?.name) {
                    setUtilityForm(prev => ({ ...prev, utilityType: res.data.name }));
                }
                fetchUtilityTypesOnly();
            }
            setUtFormData({ id: null, name: '', description: '' });
        } catch (err) {
            showNotification(err.response?.data?.message || 'Error saving utility type', 'danger');
        }
    };

    const handleDeleteUT = async (id) => {
        if (!window.confirm('Are you sure you want to delete this utility type?')) return;
        try {
            await axios.delete(`${API_URL}/utilities/types/${id}`);
            showNotification('Utility type deleted successfully');
            if (utFormData.id === id) setUtFormData({ id: null, name: '', description: '' });
            fetchUtilityTypesOnly();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Error deleting utility type', 'danger');
        }
    };

    const fetchPaymentMethodsOnly = async () => {
        try {
            const res = await axios.get(`${API_URL}/payment-methods`);
            setPaymentMethods(res.data);
            return res.data;
        } catch (e) {
            console.error('Failed to reload payment methods:', e);
        }
    };

    const handleSavePM = async (e) => {
        e.preventDefault();
        try {
            if (pmFormData.id) {
                await axios.put(`${API_URL}/payment-methods/${pmFormData.id}`, pmFormData);
                showNotification('Payment method updated successfully');
            } else {
                const res = await axios.post(`${API_URL}/payment-methods`, pmFormData);
                showNotification('Payment method added successfully');
                if (res.data?.id) {
                    setInvoiceForm(prev => ({ ...prev, paymentMethodId: res.data.id }));
                }
            }
            setPmFormData({ id: null, bankName: '', accountNo: '' });
            fetchPaymentMethodsOnly();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Error saving payment method', 'danger');
        }
    };

    const handleDeletePM = async (id) => {
        if (!window.confirm('Are you sure you want to delete this payment method?')) return;
        try {
            await axios.delete(`${API_URL}/payment-methods/${id}`);
            showNotification('Payment method deleted successfully');
            if (pmFormData.id === id) setPmFormData({ id: null, bankName: '', accountNo: '' });
            fetchPaymentMethodsOnly();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Error deleting payment method', 'danger');
        }
    };

    useEffect(() => {
        fetchAllData();
    }, []);

    // Helper to compute exact invoice taxes & totals
    // 1. Rent price on contract is monthly rent (excl. VAT), so subtotal = months * price
    // 2. VAT (15%) = subtotal * 0.15
    // 3. Withholding tax is 3% of subtotal
    // 4. Total = subtotal + vat - whd
    const calculateInvoiceTotals = (monthsCount, monthlyPrice, isWithholdingApplied = true) => {
        const months = Math.max(1, parseInt(monthsCount) || 1);
        const price = parseFloat(monthlyPrice) || 0;
        const subtotal = Math.round(months * price * 100) / 100;
        const gross = subtotal;
        const vat = Math.round((subtotal * 0.15) * 100) / 100;
        const whd = isWithholdingApplied ? Math.round(subtotal * 0.03 * 100) / 100 : 0;
        const total = Math.round((subtotal + vat - whd) * 100) / 100;

        return {
            months,
            unitPrice: price,
            grossRent: gross,
            subtotal,
            vat,
            whd,
            total
        };
    };

    // Helper to auto-calculate payment due date from start/invoice date and number of months (date + months - 1 day, matching lease contract end date)
    const calculateDueDate = (invDate, monthsCount) => {
        if (!invDate) return '';
        try {
            const parts = String(invDate).slice(0, 10).split('-');
            if (parts.length !== 3) return '';
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10);
            const day = parseInt(parts[2], 10);
            const m = Math.max(1, parseInt(monthsCount, 10) || 1);
            const targetDate = new Date(year, month - 1 + m, day - 1);
            const y = targetDate.getFullYear();
            const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
            const dd = String(targetDate.getDate()).padStart(2, '0');
            return `${y}-${mm}-${dd}`;
        } catch (e) {
            return '';
        }
    };

    const addOneDay = (isoDate) => {
        if (!isoDate) return '';
        const parts = String(isoDate).slice(0, 10).split('-');
        if (parts.length !== 3) return isoDate;
        const dt = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10) + 1);
        return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };

    // Calculate total contract duration and remaining months to protect against over-invoicing
    const getContractBillingStats = (cId, excludeInvoiceId = null) => {
        const c = contracts.find(item => String(item.id) === String(cId));
        if (!c) {
            return { totalMonths: 12, invoicedMonths: 0, remainingMonths: 12, contract: null };
        }

        let totalMonths = 12;
        if (c.totalMonths) {
            totalMonths = parseInt(c.totalMonths) || 12;
        } else if (c.startDate && c.endDate) {
            const s = new Date(c.startDate);
            const e = new Date(c.endDate);
            const diffDays = Math.round((e - s + 86400000) / 86400000);
            totalMonths = Math.max(1, Math.round(diffDays / 30.4375));
        }

        const relatedInvoices = invoices.filter(inv => 
            String(inv.contractId) === String(cId) &&
            inv.status !== 'Cancelled' &&
            (!excludeInvoiceId || String(inv.id) !== String(excludeInvoiceId))
        );

        const invoicedMonths = relatedInvoices.reduce((sum, inv) => {
            const num = inv.months ? parseInt(inv.months) : (parseInt(inv.month) || 1);
            return sum + (isNaN(num) ? 1 : num);
        }, 0);

        const remainingMonths = Math.max(0, totalMonths - invoicedMonths);

        return {
            totalMonths,
            invoicedMonths,
            remainingMonths,
            contract: c
        };
    };

    // Contract selection: auto-imports tenant company name, TIN, unit, building, and unitPrice
    const handleContractSelect = (cId) => {
        const selected = contracts.find(c => String(c.id) === String(cId));
        if (selected) {
            const stats = getContractBillingStats(cId, invoiceForm.id);
            let months = invoiceForm.months;
            if (stats.remainingMonths === 0) {
                months = 0;
                showNotification(`Notice: Lease contract #${selected.contractNumber} is already fully invoiced for all ${stats.totalMonths} months.`, 'warning');
            } else if (!months || months > stats.remainingMonths) {
                months = Math.min(6, stats.remainingMonths);
            }

            // If this contract already has previous non-cancelled invoice(s), start the next period from the latest invoice's dueDate
            const prevContractInvoices = invoices
                .filter(inv => String(inv.contractId) === String(cId) && inv.status !== 'Cancelled' && (!invoiceForm.id || String(inv.id) !== String(invoiceForm.id)))
                .sort((a, b) => new Date(b.dueDate || 0) - new Date(a.dueDate || 0) || Number(b.id) - Number(a.id));

            let baseInvoiceDate = invoiceForm.invoiceDate;
            if (!invoiceForm.id && prevContractInvoices.length > 0 && prevContractInvoices[0].dueDate) {
                const prevDueIso = new Date(prevContractInvoices[0].dueDate).toISOString().slice(0, 10);
                baseInvoiceDate = addOneDay(prevDueIso);
            } else if (!invoiceForm.id && selected.startDate) {
                baseInvoiceDate = String(selected.startDate).slice(0, 10);
            }

            const price = parseFloat(selected.unitPrice) || 0;
            const totals = calculateInvoiceTotals(months || 1, price, invoiceForm.applyWithholding !== false);
            const autoDue = calculateDueDate(baseInvoiceDate, months || 1);

            setInvoiceForm(prev => ({
                ...prev,
                contractId: cId,
                tenantCompanyName: selected.tenantCompanyName || '',
                tenantTin: selected.tenantTin || '',
                unitName: selected.unitName || '',
                buildingName: selected.buildingName || '',
                invoiceDate: baseInvoiceDate,
                months,
                month: months > 0 ? `${months} Month${months > 1 ? 's' : ''}` : '0 Months',
                dueDate: autoDue,
                ...totals
            }));
        } else {
            setInvoiceForm(prev => ({
                ...prev,
                contractId: '',
                tenantCompanyName: '',
                tenantTin: '',
                unitName: '',
                buildingName: '',
                unitPrice: 0,
                grossRent: 0,
                subtotal: 0,
                vat: 0,
                whd: 0,
                total: 0
            }));
        }
    };

    const handleMonthsChange = (val) => {
        const cleanVal = String(val).replace(/[^0-9]/g, '');
        let numMonths = cleanVal === '' ? '' : parseInt(cleanVal, 10);
        
        // Protection check against contract max remaining months
        if (invoiceForm.contractId && numMonths !== '') {
            const stats = getContractBillingStats(invoiceForm.contractId, invoiceForm.id);
            if (numMonths > stats.remainingMonths) {
                numMonths = stats.remainingMonths;
                showNotification(`Protected: Maximum allowed for this contract is ${stats.remainingMonths} remaining month(s) (Contract: ${stats.totalMonths} mo, already billed: ${stats.invoicedMonths} mo).`, 'warning');
            }
        }

        const monthsForCalc = numMonths === '' || numMonths <= 0 ? 1 : numMonths;
        const totals = calculateInvoiceTotals(monthsForCalc, invoiceForm.unitPrice, invoiceForm.applyWithholding !== false);
        const autoDue = calculateDueDate(invoiceForm.invoiceDate, monthsForCalc);
        setInvoiceForm(prev => ({
            ...prev,
            months: numMonths,
            month: numMonths !== '' ? `${numMonths} Month${numMonths > 1 ? 's' : ''}` : '',
            dueDate: autoDue,
            ...totals
        }));
    };

    const handlePriceChange = (val) => {
        const price = parseFloat(val) || 0;
        const totals = calculateInvoiceTotals(invoiceForm.months, price, invoiceForm.applyWithholding !== false);
        setInvoiceForm(prev => ({
            ...prev,
            unitPrice: price,
            ...totals
        }));
    };

    const handleWithholdingToggle = (checked) => {
        const totals = calculateInvoiceTotals(invoiceForm.months, invoiceForm.unitPrice, checked);
        setInvoiceForm(prev => ({
            ...prev,
            applyWithholding: checked,
            ...totals
        }));
    };

    const handleOpenNewInvoice = () => {
        const today = new Date().toISOString().slice(0, 10);
        const defaultMonths = 6;
        const autoDue = calculateDueDate(today, defaultMonths);

        setInvoiceForm({
            id: null,
            invoiceNumber: '',
            contractId: '',
            tenantCompanyName: '',
            tenantTin: '',
            unitName: '',
            buildingName: '',
            months: defaultMonths,
            month: `${defaultMonths} Months`,
            unitPrice: 0,
            grossRent: 0,
            subtotal: 0,
            vat: 0,
            whd: 0,
            total: 0,
            applyWithholding: true,
            status: '',
            paymentMethodId: '',
            reference: '',
            fsNumber: '',
            invoiceDate: today,
            dueDate: autoDue
        });
        setShowInvoiceModal(true);
    };

    const handleOpenEditInvoice = (inv) => {
        const contract = contracts.find(c => String(c.id) === String(inv.contractId));
        const match = String(inv.month).match(/(\d+)/);
        const existingMonths = inv.months ? parseInt(inv.months) : (match ? parseInt(match[1]) : 6);
        const price = parseFloat(inv.unitPrice) || 0;
        const sub = parseFloat(inv.subtotal) || 0;
        const vat = parseFloat(inv.vat) || 0;
        const whd = parseFloat(inv.whd) || 0;
        const total = parseFloat(inv.total) || 0;
        const hasWhd = whd > 0;

        setInvoiceForm({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber,
            contractId: inv.contractId,
            tenantCompanyName: inv.tenantCompanyName || contract?.tenantCompanyName || '',
            tenantTin: inv.tenantTin || contract?.tenantTin || '',
            unitName: inv.unitName || contract?.unitName || '',
            buildingName: inv.buildingName || contract?.buildingName || '',
            months: existingMonths,
            month: inv.month || `${existingMonths} Month${existingMonths > 1 ? 's' : ''}`,
            unitPrice: price,
            grossRent: Math.round(price * existingMonths * 100) / 100,
            subtotal: sub,
            vat,
            whd,
            total,
            applyWithholding: hasWhd,
            status: inv.status || '',
            paymentMethodId: inv.paymentMethodId || '',
            reference: inv.reference || '',
            fsNumber: inv.fsNumber || '',
            invoiceDate: inv.invoiceDate ? inv.invoiceDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
            dueDate: inv.dueDate ? inv.dueDate.slice(0, 10) : ''
        });
        setShowInvoiceModal(true);
    };

    // --- Save Invoice ---
    const handleSaveInvoice = async (e) => {
        e.preventDefault();
        if (!invoiceForm.contractId) {
            showNotification('Please select an active lease contract', 'danger');
            return;
        }
        if (!invoiceForm.paymentMethodId) {
            showNotification('Please select a Payment Method', 'danger');
            return;
        }
        if (!invoiceForm.status) {
            showNotification('Please select a Payment Status', 'danger');
            return;
        }

        const stats = getContractBillingStats(invoiceForm.contractId, invoiceForm.id);
        const reqMonths = parseInt(invoiceForm.months) || 0;

        if (stats.remainingMonths <= 0 && invoiceForm.status !== 'Cancelled') {
            showNotification(`Cannot invoice: Contract #${stats.contract?.contractNumber || ''} is already fully billed for all ${stats.totalMonths} months.`, 'danger');
            return;
        }

        if (reqMonths > stats.remainingMonths && invoiceForm.status !== 'Cancelled') {
            showNotification(`Protected: Cannot invoice ${reqMonths} months. Only ${stats.remainingMonths} month(s) remain for contract #${stats.contract?.contractNumber || ''} (Total: ${stats.totalMonths} mo, Already billed: ${stats.invoicedMonths} mo).`, 'danger');
            return;
        }

        if (reqMonths <= 0 && invoiceForm.status !== 'Cancelled') {
            showNotification('Please enter at least 1 month to invoice.', 'danger');
            return;
        }

        try {
            const payload = {
                contractId: invoiceForm.contractId,
                unitPrice: invoiceForm.unitPrice,
                months: reqMonths,
                month: invoiceForm.month || `${reqMonths} Month${reqMonths > 1 ? 's' : ''}`,
                subtotal: invoiceForm.subtotal,
                vat: invoiceForm.vat,
                whd: invoiceForm.whd,
                total: invoiceForm.total,
                status: invoiceForm.status || 'Unpaid',
                paymentMethodId: invoiceForm.paymentMethodId || null,
                reference: invoiceForm.reference || null,
                fsNumber: invoiceForm.fsNumber || null,
                invoiceDate: invoiceForm.invoiceDate || new Date().toISOString().slice(0, 10),
                dueDate: invoiceForm.dueDate || null
            };

            if (invoiceForm.id) {
                await axios.put(`${API_URL}/invoices/${invoiceForm.id}`, payload);
                showNotification('Invoice updated successfully');
            } else {
                await axios.post(`${API_URL}/invoices`, payload);
                showNotification('Invoice generated successfully');
            }
            setShowInvoiceModal(false);
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to save invoice', 'danger');
        }
    };

    const handleDeleteInvoice = async (id) => {
        if (!window.confirm('Are you sure you want to delete this invoice?')) return;
        try {
            await axios.delete(`${API_URL}/invoices/${id}`);
            showNotification('Invoice deleted successfully');
            fetchAllData();
        } catch (err) {
            showNotification('Failed to delete invoice', 'danger');
        }
    };

    // --- Quick Payment Recording ---
    const openPayModal = (item, type = 'invoice') => {
        setPayItem({ type, data: item });
        setPayForm({
            paymentMethodId: item.paymentMethodId || '',
            reference: item.reference || '',
            fsNumber: item.fsNumber || ''
        });
        setShowPayModal(true);
    };

    const handleExecutePayment = async (e) => {
        e.preventDefault();
        try {
            if (payItem.type === 'invoice') {
                await axios.put(`${API_URL}/invoices/${payItem.data.id}/pay`, payForm);
                showNotification(`Invoice #${payItem.data.invoiceNumber} marked as Paid!`);
            } else {
                await axios.put(`${API_URL}/utilities/${payItem.data.id}/pay`, payForm);
                showNotification(`Utility bill #${payItem.data.billNumber} marked as Paid!`);
            }
            setShowPayModal(false);
            fetchAllData();
        } catch (err) {
            showNotification('Payment recording failed', 'danger');
        }
    };

    // --- Save Utility Bill ---
    const handleSaveUtility = async (e) => {
        e.preventDefault();
        try {
            if (utilityForm.id) {
                await axios.put(`${API_URL}/utilities/${utilityForm.id}`, utilityForm);
                showNotification('Utility bill updated successfully');
            } else {
                await axios.post(`${API_URL}/utilities`, utilityForm);
                showNotification('Utility bill recorded successfully');
            }
            setShowUtilityModal(false);
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to save utility bill', 'danger');
        }
    };

    const handleDeleteUtility = async (id) => {
        if (!window.confirm('Are you sure you want to delete this utility bill?')) return;
        try {
            await axios.delete(`${API_URL}/utilities/${id}`);
            showNotification('Utility bill deleted successfully');
            fetchAllData();
        } catch (err) {
            showNotification('Failed to delete utility bill', 'danger');
        }
    };

    // Check if a Paid invoice's period has already been superseded/paid by a subsequent invoice on the same contract (e.g. INV-9 paid on INV-10)
    const getSupersedingInvoice = (inv) => {
        if (!inv || inv.status !== 'Paid') return null;
        const candidates = invoices
            .filter(other =>
                String(other.contractId) === String(inv.contractId) &&
                String(other.id) !== String(inv.id) &&
                other.status !== 'Cancelled' &&
                (
                    (other.dueDate && inv.dueDate && new Date(other.dueDate) > new Date(inv.dueDate)) ||
                    ((!other.dueDate || !inv.dueDate || new Date(other.dueDate).getTime() === new Date(inv.dueDate).getTime()) && Number(other.id) > Number(inv.id))
                )
            )
            .sort((a, b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0) || Number(a.id) - Number(b.id));
        return candidates[0] || null;
    };

    const isInvoiceSettledBySubsequent = (inv) => {
        if (!inv) return false;
        if (inv.status === 'Paid' && (getSupersedingInvoice(inv) || inv.renewedToContractId)) {
            return true;
        }
        return false;
    };

    // Filtered Invoices
    const filteredInvoices = invoices.filter(i => {
        if (statusFilter === 'ALL') return true;
        if (statusFilter === 'DueSoon') {
            return i.status !== 'Cancelled' && !isInvoiceSettledBySubsequent(i) && i.dueDate && i.daysUntilDue !== null && i.daysUntilDue !== undefined && i.daysUntilDue <= 15;
        }
        if (statusFilter === 'Overdue') {
            return i.status !== 'Cancelled' && !isInvoiceSettledBySubsequent(i) && i.dueDate && i.daysUntilDue !== null && i.daysUntilDue !== undefined && i.daysUntilDue < 0;
        }
        return i.status === statusFilter;
    });

    // Filtered Utilities
    const filteredUtilities = utilityBills.filter(ub => {
        const matchesStatus = statusFilter === 'ALL' || ub.status === statusFilter;
        return matchesStatus;
    });

    // DataTable for Rent Invoices
    useEffect(() => {
        if (loading || activeTab !== 'Invoices') return;
        const timer = setTimeout(() => {
            if (invoiceTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(invoiceTableRef.current)) {
                    try { window.$(invoiceTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtInvoiceRef.current = window.$(invoiceTableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 10,
                    order: [[0, 'desc']],
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Rent_Invoices_Report', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Rent_Invoices_Report', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Rent_Invoices_Report', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No rent invoices found.' },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function(i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    },
                    rowCallback: (row) => {
                        window.$(row).css('cursor', 'pointer').off('click').on('click', function(e) {
                            if (window.$(e.target).closest('button, a, input, select').length) return;
                            const invId = window.$(this).attr('data-id');
                            const inv = invoicesRef.current.find(item => String(item.id) === String(invId));
                            if (inv) {
                                setPrintInvoiceData(inv);
                                setShowPrintModal(true);
                            }
                        });
                        window.$(row).off('mouseenter mouseleave')
                            .on('mouseenter', function() { window.$(this).css('background', 'rgba(59, 130, 246, 0.05)'); })
                            .on('mouseleave', function() { window.$(this).css('background', 'transparent'); });
                    }
                });
            }
        }, 150);
        return () => {
            clearTimeout(timer);
            if (dtInvoiceRef.current) {
                try { dtInvoiceRef.current.destroy(false); dtInvoiceRef.current = null; } catch(e){}
            }
        };
    }, [invoices, statusFilter, activeTab, loading]);

    // DataTable for Utility Bills
    useEffect(() => {
        if (loading || activeTab !== 'UtilityBills') return;
        const timer = setTimeout(() => {
            if (utilityTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(utilityTableRef.current)) {
                    try { window.$(utilityTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtUtilityRef.current = window.$(utilityTableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 10,
                    order: [[0, 'desc']],
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Utility_Bills_Report', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Utility_Bills_Report', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Utility_Bills_Report', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No utility bills found.' },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function(i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    },
                    rowCallback: (row) => {
                        window.$(row).css('cursor', 'pointer').off('click').on('click', function(e) {
                            if (window.$(e.target).closest('button, a, input, select').length) return;
                            const ubId = window.$(this).attr('data-id');
                            const ub = utilityBillsRef.current.find(item => String(item.id) === String(ubId));
                            if (ub) {
                                setViewUtilityData(ub);
                                setShowUtilityViewModal(true);
                            }
                        });
                        window.$(row).off('mouseenter mouseleave')
                            .on('mouseenter', function() { window.$(this).css('background', 'rgba(59, 130, 246, 0.05)'); })
                            .on('mouseleave', function() { window.$(this).css('background', 'transparent'); });
                    }
                });
            }
        }, 150);
        return () => {
            clearTimeout(timer);
            if (dtUtilityRef.current) {
                try { dtUtilityRef.current.destroy(false); dtUtilityRef.current = null; } catch(e){}
            }
        };
    }, [utilityBills, statusFilter, activeTab, loading]);

    // KPI Metrics calculation
    const totalInvoiced = invoices.reduce((acc, i) => acc + (parseFloat(i.total) || 0), 0);
    const totalCollected = invoices.filter(i => i.status === 'Paid').reduce((acc, i) => acc + (parseFloat(i.total) || 0), 0);
    const totalPending = invoices.filter(i => i.status === 'Unpaid').reduce((acc, i) => acc + (parseFloat(i.total) || 0), 0);
    const totalUtilitiesDue = utilityBills.filter(ub => ub.status === 'Unpaid').reduce((acc, ub) => acc + (parseFloat(ub.amount) || 0), 0);

    const dueSoonInvoices = invoices.filter(i => i.status !== 'Cancelled' && !isInvoiceSettledBySubsequent(i) && i.dueDate && i.daysUntilDue !== null && i.daysUntilDue !== undefined && i.daysUntilDue <= 15);
    const overdueInvoices = invoices.filter(i => i.status !== 'Cancelled' && !isInvoiceSettledBySubsequent(i) && i.dueDate && i.daysUntilDue !== null && i.daysUntilDue !== undefined && i.daysUntilDue < 0);
    const dueSoonTotal = dueSoonInvoices.reduce((acc, i) => acc + (parseFloat(i.total) || 0), 0);

    return (
        <div className="container-fluid p-4" style={{ maxWidth: '1440px' }}>
            {/* Header */}
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                <div>
                    <h2 className="fw-800 mb-1 d-flex align-items-center gap-2">
                        <FileText className="text-primary" size={28} />
                        Billing & Invoicing
                    </h2>
                    <p className="text-muted small mb-0">Manage monthly rent invoices, tax deductions (VAT/WHD), utilities, and payment collections.</p>
                </div>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                    <button 
                        onClick={() => { setUtFormData({ id: null, name: '', description: '' }); setShowUtModal(true); }} 
                        className="btn-modern btn-secondary d-flex align-items-center gap-2"
                        title="Manage Utility Types Table"
                    >
                        <Zap size={15} /> Utility Types
                    </button>
                    <button 
                        onClick={() => { setPmFormData({ id: null, bankName: '', accountNo: '' }); setShowPmModal(true); }} 
                        className="btn-modern btn-secondary d-flex align-items-center gap-2"
                        title="Manage Payment Methods & Bank Accounts"
                    >
                        <CreditCard size={15} /> Payment Methods
                    </button>
                    <button onClick={fetchAllData} className="btn-modern btn-secondary">
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                    {activeTab === 'Invoices' && (
                        <button 
                            className="btn-modern btn-primary"
                            onClick={handleOpenNewInvoice}
                        >
                            <Plus size={16} /> Generate Rent Invoice
                        </button>
                    )}
                    {activeTab === 'UtilityBills' && (
                        <button 
                            className="btn-modern btn-primary"
                            onClick={() => {
                                setUtilityForm({
                                    id: null,
                                    unitId: '',
                                    tenantId: '',
                                    utilityType: '',
                                    amount: '',
                                    billDate: new Date().toISOString().slice(0, 10),
                                    status: '',
                                    paymentMethodId: '',
                                    reference: ''
                                });
                                setShowUtilityModal(true);
                            }}
                        >
                            <Plus size={16} /> Record Utility Charge
                        </button>
                    )}
                </div>
            </div>

            {/* Notification alert */}
            {msg.text && (
                <div className={`alert alert-${msg.type} border-0 shadow-sm d-flex align-items-center gap-2 mb-4`} style={{ borderRadius: '12px' }}>
                    {msg.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    <div style={{ flex: 1 }}>{msg.text}</div>
                </div>
            )}

            {/* KPI Metric Cards (Exactly like InventoryV8 Sales KPI design) */}
            <div className="row g-3 mb-4">
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #3b82f6' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Total Invoiced</div>
                                <div className="h4 fw-800 text-dark mb-0 mt-1">ETB {Number(totalInvoiced).toLocaleString()}</div>
                                <small className="text-muted">{invoices.length} invoices generated</small>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                <FileText size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #10b981' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Rent Collected (Paid)</div>
                                <div className="h4 fw-800 text-success mb-0 mt-1">ETB {Number(totalCollected).toLocaleString()}</div>
                                <small className="text-success fw-bold">
                                    {totalInvoiced > 0 ? Math.round((totalCollected / totalInvoiced) * 100) : 0}% collected
                                </small>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                <CheckCircle size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #ef4444' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Outstanding Rent (Unpaid)</div>
                                <div className="h4 fw-800 text-danger mb-0 mt-1">ETB {Number(totalPending).toLocaleString()}</div>
                                <small className="text-danger fw-bold">
                                    {invoices.filter(i => i.status === 'Unpaid').length} unpaid invoices
                                </small>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#fef2f2', color: '#ef4444' }}>
                                <AlertTriangle size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #f59e0b' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Pending Utilities</div>
                                <div className="h4 fw-800 text-warning mb-0 mt-1">ETB {Number(totalUtilitiesDue).toLocaleString()}</div>
                                <small className="text-muted">Unpaid utilities arrears</small>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#fffbeb', color: '#f59e0b' }}>
                                <Zap size={24} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Responsive Tabs Header */}
            <div className="mb-4">
                <ResponsiveTabs activeLabel={activeTab}>
                    {allowedTabs.map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                            onClick={() => { setActiveTab(tab.id); setSearch(''); }}
                        >
                            {tab.icon}
                            {tab.label}
                        </button>
                    ))}
                </ResponsiveTabs>
            </div>

            {/* Payment Due Date Warning Banner */}
            {activeTab === 'Invoices' && dueSoonInvoices.length > 0 && (
                <div 
                    className="d-flex flex-column gap-3 p-3 mb-4 rounded-3 shadow-sm"
                    style={{ 
                        background: overdueInvoices.length > 0
                            ? 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)'
                            : 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', 
                        border: `1px solid ${overdueInvoices.length > 0 ? '#fecaca' : '#fde68a'}`,
                        borderLeft: `5px solid ${overdueInvoices.length > 0 ? '#ef4444' : '#f59e0b'}`
                    }}
                >
                    <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
                        <div className="d-flex align-items-center gap-3">
                            <div className="p-2 rounded-circle" style={{ background: overdueInvoices.length > 0 ? '#fee2e2' : '#fef3c7', color: overdueInvoices.length > 0 ? '#dc2626' : '#b45309' }}>
                                <Bell size={24} />
                            </div>
                            <div>
                                <div className="fw-bold text-dark fs-6 d-flex align-items-center gap-2">
                                    <span>
                                        {overdueInvoices.length > 0 ? '🚨' : '⚠️'} Payment Due Date Alert: {dueSoonInvoices.length} Unit/Invoice{dueSoonInvoices.length > 1 ? 's' : ''} {overdueInvoices.length > 0 ? `(${overdueInvoices.length} Overdue / Past Due Date)` : 'Due Within 15 Days'}!
                                    </span>
                                </div>
                                <div className="small text-muted">
                                    Total Rent Amount for Due/Overdue Units: <strong>ETB {Number(dueSoonTotal).toLocaleString()}</strong>. Click any unit below to view or send an SMS reminder.
                                </div>
                            </div>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2">
                            {statusFilter !== 'DueSoon' ? (
                                <button 
                                    className="btn btn-sm btn-outline-dark fw-semibold"
                                    onClick={() => setStatusFilter('DueSoon')}
                                    style={{ borderRadius: '8px' }}
                                >
                                    Filter Due Units ({dueSoonInvoices.length})
                                </button>
                            ) : (
                                <button 
                                    className="btn btn-sm btn-outline-secondary fw-semibold"
                                    onClick={() => setStatusFilter('ALL')}
                                    style={{ borderRadius: '8px' }}
                                >
                                    Show All Invoices
                                </button>
                            )}
                            <button 
                                className="btn btn-sm btn-success d-flex align-items-center gap-2 fw-bold shadow-sm text-white"
                                style={{ borderRadius: '8px', padding: '7px 14px', background: '#059669', border: 'none' }}
                                disabled={sendingSms}
                                onClick={() => handleSendSmsAlert()}
                                title="Send SMS payment reminder to tenants using your phone SIM"
                            >
                                <MessageSquare size={15} className={sendingSms ? 'animate-spin' : ''} />
                                {sendingSms ? 'Sending SMS...' : 'Send Tenant SMS'}
                            </button>
                            <button 
                                className="btn btn-sm btn-warning d-flex align-items-center gap-2 fw-bold shadow-sm text-dark"
                                style={{ borderRadius: '8px', padding: '7px 15px', background: '#f59e0b', border: 'none' }}
                                disabled={sendingTelegram}
                                onClick={() => handleSendTelegramAlert()}
                                title="Send Telegram payment reminder for all upcoming due / overdue invoices"
                            >
                                <Send size={15} className={sendingTelegram ? 'animate-spin' : ''} />
                                {sendingTelegram ? 'Sending...' : 'Telegram Alert'}
                            </button>
                        </div>
                    </div>

                    {/* Explicit List of Units whose Due Date Passed or is Approaching */}
                    <div className="d-flex flex-wrap gap-2 pt-2" style={{ borderTop: `1px dashed ${overdueInvoices.length > 0 ? '#fca5a5' : '#fcd34d'}` }}>
                        {dueSoonInvoices.map(inv => {
                            const isPast = inv.daysUntilDue < 0;
                            const isToday = inv.daysUntilDue === 0;
                            return (
                                <div
                                    key={inv.id}
                                    className="d-inline-flex align-items-center gap-2 px-2.5 py-1.5 rounded-3 bg-white shadow-xs"
                                    style={{
                                        border: `1px solid ${isPast ? '#fca5a5' : '#fde68a'}`,
                                        fontSize: '0.78rem',
                                        cursor: 'pointer'
                                    }}
                                    onClick={() => { setPrintInvoiceData(inv); setShowPrintModal(true); }}
                                    title="Click to view invoice or send SMS reminder"
                                >
                                    <span className={`badge ${isPast ? 'bg-danger text-white' : 'bg-warning text-dark'} fw-bold`}>
                                        {isPast ? `⛔ ${Math.abs(inv.daysUntilDue)}d Overdue` : isToday ? '🚨 Due Today' : `⏳ ${inv.daysUntilDue}d left`}
                                    </span>
                                    <span className="fw-bold text-dark">
                                        Unit {inv.unitName} <span className="text-muted fw-normal">({inv.buildingName})</span>
                                    </span>
                                    <span className="text-secondary">• {inv.tenantCompanyName || inv.tenantContactName}</span>
                                    <span className="text-muted small">({inv.invoiceNumber}, Due: {new Date(inv.dueDate).toLocaleDateString()})</span>
                                    <button
                                        type="button"
                                        className="btn btn-xs btn-outline-success py-0.5 px-1.5 ms-1 d-inline-flex align-items-center gap-1"
                                        style={{ borderRadius: '6px', fontSize: '0.7rem' }}
                                        onClick={(e) => { e.stopPropagation(); openTenantSmsModal(inv); }}
                                        title="Send SMS Reminder to Tenant"
                                    >
                                        <MessageSquare size={11} /> SMS
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* TAB 1: RENT INVOICES */}
            {activeTab === 'Invoices' && (
                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                    <div className="card-body p-4">
                        {/* Status Filter */}
                        <div className="d-flex justify-content-end align-items-center gap-2 mb-3">
                            <span className="text-muted small fw-bold">Filter By Status:</span>
                            <select 
                                className="form-select form-select-sm" 
                                style={{ width: '200px', borderRadius: '8px' }}
                                value={statusFilter}
                                onChange={e => setStatusFilter(e.target.value)}
                            >
                                <option value="ALL">All Invoices</option>
                                <option value="DueSoon">⚠️ Due Soon (≤ 15d) / Overdue ({dueSoonInvoices.length})</option>
                                <option value="Overdue">⛔ Overdue Only ({overdueInvoices.length})</option>
                                <option value="Unpaid">Unpaid Only</option>
                                <option value="Paid">Paid Only</option>
                                <option value="Partially Paid">Partially Paid</option>
                                <option value="Cancelled">Cancelled</option>
                            </select>
                        </div>

                        <div key={`invoices-dt-${statusFilter}-${filteredInvoices.length}`} className="table-responsive">
                            <table ref={invoiceTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr className="text-muted small text-uppercase">
                                        <th>Invoice #</th>
                                        <th>FS#</th>
                                        <th>Billing Month</th>
                                        <th>Due Date</th>
                                        <th>Due Countdown</th>
                                        <th>Tenant / Company</th>
                                        <th>Unit & Building</th>
                                        <th>Subtotal</th>
                                        <th>VAT (15%)</th>
                                        <th>WHD (3%)</th>
                                        <th>Total (ETB)</th>
                                        <th>Status</th>
                                        <th>Payment & Referens</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredInvoices.map(inv => {
                                        const supersedingInv = getSupersedingInvoice(inv);
                                        const isSettledNext = isInvoiceSettledBySubsequent(inv);
                                        const isOverdue = inv.status !== 'Cancelled' && !isSettledNext && inv.dueDate && inv.daysUntilDue !== null && inv.daysUntilDue !== undefined && inv.daysUntilDue < 0;
                                        const isDueSoon = inv.status !== 'Cancelled' && !isSettledNext && inv.dueDate && inv.daysUntilDue !== null && inv.daysUntilDue !== undefined && inv.daysUntilDue <= 15 && inv.daysUntilDue >= 0;

                                        return (
                                            <tr 
                                                key={inv.id} 
                                                data-id={inv.id}
                                                style={{ 
                                                    cursor: 'pointer',
                                                    background: isOverdue ? 'rgba(239, 68, 68, 0.04)' : isDueSoon ? 'rgba(245, 158, 11, 0.04)' : undefined
                                                }}
                                                onClick={() => { setPrintInvoiceData(inv); setShowPrintModal(true); }}
                                                title={isOverdue ? "Overdue! Click to view or send alert" : isDueSoon ? "Due soon! Click to view or send alert" : "Click to view, edit, print or delete"}
                                            >
                                                <td className="fw-bold font-monospace text-primary">{inv.invoiceNumber}</td>
                                                <td className="small font-monospace">
                                                    {inv.fsNumber ? (
                                                        <span className="badge bg-light text-dark border px-2 py-1 fw-bold">
                                                            {inv.fsNumber}
                                                        </span>
                                                    ) : (
                                                        <span className="text-muted">—</span>
                                                    )}
                                                </td>
                                                <td className="fw-semibold text-dark">{inv.month}</td>
                                                <td className="small text-muted">
                                                    {inv.dueDate ? (
                                                        <span className="fw-semibold text-dark">{new Date(inv.dueDate).toLocaleDateString()}</span>
                                                    ) : (
                                                        <span className="text-muted">—</span>
                                                    )}
                                                </td>
                                                <td>
                                                    {inv.status === 'Cancelled' ? (
                                                        <span className="badge bg-secondary-subtle text-secondary border px-2 py-1">
                                                            Cancelled
                                                        </span>
                                                    ) : isSettledNext ? (
                                                        <span
                                                            className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1 fw-semibold"
                                                            title={supersedingInv ? `Next installment already billed on ${supersedingInv.invoiceNumber}` : 'Contract renewed'}
                                                        >
                                                            ✓ {supersedingInv ? `Paid on ${supersedingInv.invoiceNumber}` : 'Renewed / Settled'}
                                                        </span>
                                                    ) : inv.dueDate && inv.daysUntilDue !== null && inv.daysUntilDue !== undefined ? (
                                                        inv.daysUntilDue < 0 ? (
                                                            <div className="d-flex align-items-center gap-1">
                                                                <span className="badge bg-danger text-white px-2 py-1 fw-bold shadow-xs">
                                                                    ⛔ {Math.abs(inv.daysUntilDue)}d Overdue
                                                                </span>
                                                                <button 
                                                                    className="btn btn-xs btn-outline-success p-1" 
                                                                    title={`Send SMS reminder to tenant (${inv.tenantPhone || 'No phone'})`}
                                                                    onClick={(e) => { e.stopPropagation(); openTenantSmsModal(inv); }}
                                                                    style={{ borderRadius: '6px', lineHeight: 1 }}
                                                                >
                                                                    <MessageSquare size={11} />
                                                                </button>
                                                                <button 
                                                                    className="btn btn-xs btn-outline-danger p-1" 
                                                                    title="Send Telegram payment reminder"
                                                                    disabled={sendingTelegram}
                                                                    onClick={(e) => { e.stopPropagation(); handleSendTelegramAlert(inv.id); }}
                                                                    style={{ borderRadius: '6px', lineHeight: 1 }}
                                                                >
                                                                    <Send size={11} />
                                                                </button>
                                                            </div>
                                                        ) : inv.daysUntilDue === 0 ? (
                                                            <div className="d-flex align-items-center gap-1">
                                                                <span className="badge bg-warning text-dark px-2 py-1 fw-bold">
                                                                    🚨 Due Today
                                                                </span>
                                                                <button 
                                                                    className="btn btn-xs btn-outline-success p-1" 
                                                                    title={`Send SMS reminder to tenant (${inv.tenantPhone || 'No phone'})`}
                                                                    onClick={(e) => { e.stopPropagation(); openTenantSmsModal(inv); }}
                                                                    style={{ borderRadius: '6px', lineHeight: 1 }}
                                                                >
                                                                    <MessageSquare size={11} />
                                                                </button>
                                                                <button 
                                                                    className="btn btn-xs btn-outline-warning p-1 text-dark" 
                                                                    title="Send Telegram payment reminder"
                                                                    disabled={sendingTelegram}
                                                                    onClick={(e) => { e.stopPropagation(); handleSendTelegramAlert(inv.id); }}
                                                                    style={{ borderRadius: '6px', lineHeight: 1 }}
                                                                >
                                                                    <Send size={11} />
                                                                </button>
                                                            </div>
                                                        ) : inv.daysUntilDue <= 15 ? (
                                                            <div className="d-flex align-items-center gap-1">
                                                                <span className="badge bg-warning-subtle text-warning border border-warning-subtle px-2 py-1 fw-bold">
                                                                    ⏳ {inv.daysUntilDue} days left
                                                                </span>
                                                                <button 
                                                                    className="btn btn-xs btn-outline-success p-1" 
                                                                    title={`Send SMS reminder to tenant (${inv.tenantPhone || 'No phone'})`}
                                                                    onClick={(e) => { e.stopPropagation(); openTenantSmsModal(inv); }}
                                                                    style={{ borderRadius: '6px', lineHeight: 1 }}
                                                                >
                                                                    <MessageSquare size={11} />
                                                                </button>
                                                                <button 
                                                                    className="btn btn-xs btn-outline-warning p-1 text-dark" 
                                                                    title="Send Telegram payment reminder"
                                                                    disabled={sendingTelegram}
                                                                    onClick={(e) => { e.stopPropagation(); handleSendTelegramAlert(inv.id); }}
                                                                    style={{ borderRadius: '6px', lineHeight: 1 }}
                                                                >
                                                                    <Send size={11} />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <span className="badge bg-light text-secondary border px-2 py-1 fw-medium">
                                                                {inv.daysUntilDue} days left
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span className="text-muted small">—</span>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="fw-bold text-dark">{inv.tenantCompanyName}</div>
                                                    <small className="text-muted">{inv.tenantContactName}</small>
                                                </td>
                                                <td>
                                                    <div className="fw-semibold text-dark">{inv.unitName}</div>
                                                    <small className="text-muted">{inv.buildingName}</small>
                                                </td>
                                                <td className="text-muted small">{Number(inv.subtotal).toLocaleString()}</td>
                                                <td className="text-muted small">+{Number(inv.vat).toLocaleString()}</td>
                                                <td className="text-danger small">-{Number(inv.whd).toLocaleString()}</td>
                                                <td className="fw-bold text-dark" style={{ fontSize: '0.95rem' }}>
                                                    ETB {Number(inv.total).toLocaleString()}
                                                </td>
                                                <td>
                                                    <span className={`badge ${inv.status === 'Paid' ? 'bg-success' : 'bg-danger'} px-2.5 py-1`}>
                                                        {inv.status}
                                                    </span>
                                                </td>
                                                <td className="small">
                                                    {inv.paymentMethodName ? (
                                                        <div>
                                                            <div className="fw-semibold text-dark">{inv.paymentMethodName}</div>
                                                            {inv.paymentMethodAccount && (
                                                                <div className="text-muted font-monospace">{inv.paymentMethodAccount}</div>
                                                            )}
                                                            {inv.reference && (
                                                                <div className="text-primary font-monospace fw-semibold" style={{ fontSize: '11px' }}>
                                                                    Ref: {inv.reference}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : inv.reference ? (
                                                        <div className="text-primary font-monospace fw-semibold" style={{ fontSize: '11px' }}>
                                                            Ref: {inv.reference}
                                                        </div>
                                                    ) : <span className="text-muted">—</span>}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: UTILITY BILLS */}
            {activeTab === 'UtilityBills' && (
                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                    <div className="card-body p-4">
                        {/* Status Filter */}
                        <div className="d-flex justify-content-end align-items-center gap-2 mb-3">
                            <span className="text-muted small fw-bold">Filter By Status:</span>
                            <select 
                                className="form-select form-select-sm" 
                                style={{ width: '170px', borderRadius: '8px' }}
                                value={statusFilter}
                                onChange={e => setStatusFilter(e.target.value)}
                            >
                                <option value="ALL">All Utility Bills</option>
                                <option value="Paid">Paid Only</option>
                                <option value="Unpaid">Unpaid Only</option>
                            </select>
                        </div>

                        <div key={`utility-dt-${statusFilter}-${filteredUtilities.length}`} className="table-responsive">
                            <table ref={utilityTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr className="text-muted small text-uppercase">
                                        <th>Bill #</th>
                                        <th>Utility Type</th>
                                        <th>Tenant Name</th>
                                        <th>Space & Building</th>
                                        <th>Billing Date</th>
                                        <th>Amount (ETB)</th>
                                        <th>Status</th>
                                        <th>Payment Account</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredUtilities.map(ub => (
                                        <tr 
                                            key={ub.id} 
                                            data-id={ub.id}
                                            style={{ cursor: 'pointer' }}
                                            onClick={() => { setViewUtilityData(ub); setShowUtilityViewModal(true); }}
                                            title="Click to view, edit, print or delete"
                                        >
                                            <td className="fw-bold font-monospace text-primary">{ub.billNumber}</td>
                                            <td>
                                                <span className="badge bg-light text-dark border px-2 py-1">
                                                    {ub.utilityType === 'Electricity' && <Zap size={12} className="me-1 inline text-warning" />}
                                                    {ub.utilityType === 'Water' && <Droplet size={12} className="me-1 inline text-info" />}
                                                    {ub.utilityType === 'Internet' && <Wifi size={12} className="me-1 inline text-primary" />}
                                                    {ub.utilityType}
                                                </span>
                                            </td>
                                            <td className="fw-bold text-dark">{ub.tenantCompanyName}</td>
                                            <td>
                                                <div className="fw-semibold text-dark">{ub.unitName}</div>
                                                <small className="text-muted">{ub.buildingName}</small>
                                            </td>
                                            <td className="small text-muted">{new Date(ub.billDate).toLocaleDateString()}</td>
                                            <td className="fw-bold text-dark">ETB {Number(ub.amount).toLocaleString()}</td>
                                            <td>
                                                <span className={`badge ${ub.status === 'Paid' ? 'bg-success' : 'bg-warning text-dark'} px-2.5 py-1`}>
                                                    {ub.status}
                                                </span>
                                            </td>
                                            <td className="small">
                                                {ub.paymentMethodName ? (
                                                    <div>
                                                        <div className="fw-semibold text-dark">{ub.paymentMethodName}</div>
                                                        <div className="text-muted font-monospace">{ub.reference || ''}</div>
                                                    </div>
                                                ) : <span className="text-muted">—</span>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Generate/Edit Rent Invoice - INVENTORYV8 SALES INVOICE STYLE */}
            {showInvoiceModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowInvoiceModal(false); }}>
                    <div className="modal-content premium-modal shadow-2xl" style={{ maxWidth: '1000px', width: '95%', border: 'none' }}>
                        {/* Modal Header */}
                        <div className="modal-header border-0 pb-0 pt-4 px-4 d-flex justify-content-between align-items-center">
                            <div className="d-flex align-items-center gap-3">
                                <div style={{ background: 'var(--odoo-primary-lt)', padding: '12px', borderRadius: '14px', color: 'var(--odoo-primary)' }}>
                                    <ShoppingCart size={24} />
                                </div>
                                <div>
                                    <h3 className="modal-title mb-0" style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
                                        {invoiceForm.id ? `Edit Lease Tax Invoice (${invoiceForm.invoiceNumber})` : 'New Lease Tax Invoice'}
                                    </h3>
                                    <p className="text-muted mb-0 small">
                                        Fill in contract, billing duration (default 6 months), and payment details to generate a tax invoice
                                    </p>
                                </div>
                            </div>
                            <button 
                                type="button" 
                                className="btn-modern btn-secondary p-2" 
                                style={{ borderRadius: '50%', width: '38px', height: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center' }} 
                                onClick={() => setShowInvoiceModal(false)}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveInvoice} className="modern-form" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
                            <div className="modal-body-scroll p-4" style={{ maxHeight: '76vh', overflowY: 'auto' }}>
                                
                                {/* SECTION 1: CONTRACT & TENANT INFO */}
                                <div className="premium-section-title">
                                    <User size={18} color="var(--odoo-primary)" />
                                    <h5>Customer & Property Logistics</h5>
                                </div>

                                <div className="row g-3 mb-4">
                                    <div className="col-md-8">
                                        <label className="premium-label">Select Active Lease Contract *</label>
                                        <SearchableSelect 
                                            options={contracts.map(c => {
                                                const stats = getContractBillingStats(c.id, invoiceForm.id);
                                                const isFull = stats.remainingMonths === 0;
                                                return {
                                                    value: c.id,
                                                    label: `${c.contractNumber} — ${c.tenantCompanyName}`,
                                                    sublabel: `Unit: ${c.unitName} (${c.buildingName}) • Rate: ETB ${Number(c.unitPrice || 0).toLocaleString()}/mo`,
                                                    badge: isFull ? `Fully Invoiced (${stats.totalMonths}/${stats.totalMonths} Mo)` : `${stats.remainingMonths} of ${stats.totalMonths} Mo Available`,
                                                    badgeClass: isFull ? 'bg-secondary text-white' : 'bg-success text-white',
                                                    disabled: isFull && invoiceForm.status !== 'Cancelled' && String(invoiceForm.contractId) !== String(c.id),
                                                    searchTerms: `${c.contractNumber} ${c.tenantCompanyName} ${c.unitName} ${c.buildingName} ${c.tenantTin || ''}`
                                                };
                                            })}
                                            value={invoiceForm.contractId}
                                            onChange={val => handleContractSelect(val)}
                                            placeholder="Search contract #, tenant, unit..."
                                            required
                                        />
                                    </div>

                                    <div className="col-md-4">
                                        <label className="premium-label">Invoice Date *</label>
                                        <input 
                                            type="date" 
                                            className="modern-input" 
                                            value={invoiceForm.invoiceDate} 
                                            onChange={e => {
                                                const newDate = e.target.value;
                                                const newDueDate = calculateDueDate(newDate, invoiceForm.months || 6);
                                                setInvoiceForm({ ...invoiceForm, invoiceDate: newDate, dueDate: newDueDate });
                                            }} 
                                            required 
                                        />
                                    </div>

                                    {/* Auto-imported Tenant Details Box */}
                                    <div className="col-12">
                                        <div className="p-3 rounded-3 d-flex flex-wrap gap-4 align-items-center" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                            <div style={{ flex: 1, minWidth: '220px' }}>
                                                <span className="premium-label mb-1" style={{ fontSize: '0.65rem' }}>Tenant Company Name (Imported)</span>
                                                <div className="fw-bold text-dark fs-6 d-flex align-items-center gap-2">
                                                    <Building2 size={16} className="text-primary" />
                                                    {invoiceForm.tenantCompanyName || <span className="text-muted fw-normal italic">Select a contract above</span>}
                                                </div>
                                            </div>

                                            <div style={{ minWidth: '160px' }}>
                                                <span className="premium-label mb-1" style={{ fontSize: '0.65rem' }}>Tenant TIN (Imported)</span>
                                                <div className="font-monospace fw-bold text-secondary">
                                                    {invoiceForm.tenantTin || '—'}
                                                </div>
                                            </div>

                                            <div style={{ flex: 1, minWidth: '200px' }}>
                                                <span className="premium-label mb-1" style={{ fontSize: '0.65rem' }}>Leased Space & Building</span>
                                                <div className="fw-semibold text-dark">
                                                    {invoiceForm.unitName ? `${invoiceForm.unitName} (${invoiceForm.buildingName})` : '—'}
                                                </div>
                                            </div>

                                            <div style={{ minWidth: '180px' }}>
                                                <span className="premium-label mb-1" style={{ fontSize: '0.65rem' }}>Monthly Rent (VAT Incl.)</span>
                                                <div className="fw-bold text-primary">
                                                    ETB {Number(invoiceForm.unitPrice).toLocaleString()}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Per-Unit Relational Breakdown (contract_units -> invoice_units) */}
                                        {invoiceForm.contractId && (() => {
                                            const selContract = contracts.find(c => String(c.id) === String(invoiceForm.contractId));
                                            const leasedUnits = selContract?.leasedUnits || [];
                                            if (leasedUnits.length <= 1) return null;
                                            const totalMonthlySum = leasedUnits.reduce((acc, u) => acc + (Number(u.monthlyRent) || 0), 0);
                                            const numMos = parseInt(invoiceForm.months) || 1;
                                            return (
                                                <div className="mt-3 pt-3 border-top">
                                                    <div className="small fw-bold text-secondary mb-2">
                                                        Per-Unit Breakdown (Recorded Separately in <code>invoice_units</code> Table — {leasedUnits.length} Units):
                                                    </div>
                                                    <div className="table-responsive rounded border bg-white">
                                                        <table className="table table-sm align-middle mb-0" style={{ fontSize: '12px' }}>
                                                            <thead style={{ background: '#f1f5f9' }}>
                                                                <tr className="text-muted">
                                                                    <th className="py-1 px-2">Unit Space</th>
                                                                    <th className="py-1 px-2 text-end">Area (m²)</th>
                                                                    <th className="py-1 px-2 text-end">Monthly Rent</th>
                                                                    <th className="py-1 px-2 text-end">Subtotal ({numMos} Mo)</th>
                                                                    <th className="py-1 px-2 text-end">VAT (15%)</th>
                                                                    <th className="py-1 px-2 text-end">WHD (3%)</th>
                                                                    <th className="py-1 px-2 text-end">Net Line Total</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {leasedUnits.map(lu => {
                                                                    const share = totalMonthlySum > 0
                                                                        ? (Number(lu.monthlyRent) / totalMonthlySum)
                                                                        : (1 / leasedUnits.length);
                                                                    const uSub = (Number(invoiceForm.subtotal) || 0) * share;
                                                                    const uVat = (Number(invoiceForm.vat) || 0) * share;
                                                                    const uWhd = (Number(invoiceForm.whd) || 0) * share;
                                                                    const uTot = (Number(invoiceForm.total) || 0) * share;
                                                                    return (
                                                                        <tr key={lu.unitId}>
                                                                            <td className="py-1 px-2 fw-bold text-dark">🏢 {lu.unitName}</td>
                                                                            <td className="py-1 px-2 text-end">{lu.unitSize || '—'}</td>
                                                                            <td className="py-1 px-2 text-end">ETB {Number(lu.monthlyRent).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                                                            <td className="py-1 px-2 text-end">ETB {uSub.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                                                            <td className="py-1 px-2 text-end">ETB {uVat.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                                                            <td className="py-1 px-2 text-end text-danger">-ETB {uWhd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                                                            <td className="py-1 px-2 text-end fw-bold text-primary">ETB {uTot.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </div>

                                {/* Lease Contract Term & Monthly Allocation Breakdown */}
                                {invoiceForm.contractId && (() => {
                                    const stats = getContractBillingStats(invoiceForm.contractId, invoiceForm.id);
                                    const isFull = stats.remainingMonths === 0;
                                    const invPercent = Math.min(100, Math.round((stats.invoicedMonths / stats.totalMonths) * 100));
                                    const currentPercent = Math.min(100 - invPercent, Math.round(((parseInt(invoiceForm.months) || 0) / stats.totalMonths) * 100));

                                    return (
                                        <div 
                                            className="p-3 rounded-3 mb-4" 
                                            style={{ 
                                                background: isFull ? '#fef2f2' : '#f0f9ff', 
                                                border: `1px solid ${isFull ? '#fecaca' : '#bae6fd'}`,
                                                borderLeft: `5px solid ${isFull ? '#ef4444' : '#0284c7'}`
                                            }}
                                        >
                                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                                                <div className="d-flex align-items-center gap-2">
                                                    <Clock size={16} className={isFull ? 'text-danger' : 'text-primary'} />
                                                    <span className="fw-bold small text-uppercase" style={{ color: isFull ? '#991b1b' : '#0369a1' }}>
                                                        Lease Contract Term & Billing Allocation:
                                                    </span>
                                                </div>
                                                <span className={`badge ${isFull ? 'bg-danger' : 'bg-primary'} px-2.5 py-1 fw-bold`} style={{ fontSize: '11px' }}>
                                                    {isFull ? '✓ 100% Fully Invoiced' : `${stats.remainingMonths} of ${stats.totalMonths} Month(s) Available`}
                                                </span>
                                            </div>

                                            <div className="d-flex flex-wrap gap-4 small text-dark mb-2">
                                                <div>Total Contract Duration: <strong>{stats.totalMonths} Months</strong></div>
                                                <div>Previously Invoiced: <strong>{stats.invoicedMonths} Months</strong></div>
                                                <div>
                                                    Max Allowable for this Invoice: <strong className={`fs-6 ${isFull ? 'text-danger' : 'text-primary'}`}>{stats.remainingMonths} Month(s)</strong>
                                                </div>
                                            </div>

                                            {/* Visual allocation progress bar */}
                                            <div className="progress" style={{ height: '8px', borderRadius: '4px', background: '#e2e8f0', overflow: 'hidden' }}>
                                                <div 
                                                    className="progress-bar bg-primary" 
                                                    role="progressbar" 
                                                    style={{ width: `${invPercent}%` }} 
                                                    title={`Previously Invoiced: ${stats.invoicedMonths} Mo (${invPercent}%)`}
                                                />
                                                <div 
                                                    className="progress-bar bg-warning" 
                                                    role="progressbar" 
                                                    style={{ width: `${currentPercent}%` }} 
                                                    title={`This Invoice: ${invoiceForm.months || 0} Mo (${currentPercent}%)`}
                                                />
                                            </div>
                                            {isFull && (
                                                <div className="text-danger small fw-semibold mt-2 d-flex align-items-center gap-1">
                                                    <AlertTriangle size={14} /> This contract has reached its maximum lease duration ({stats.totalMonths} months). No additional months can be invoiced.
                                                </div>
                                            )}
                                        </div>
                                    );
                                })()}

                                {/* SECTION 2: BILLING TERM & NUMBER OF MONTHS */}
                                <div className="premium-section-title">
                                    <Calendar size={18} color="var(--odoo-primary)" />
                                    <h5>Billing Term, Months & Payment Due Date</h5>
                                </div>

                                <div className="row g-3 mb-4">
                                    <div className="col-md-3">
                                        <label className="premium-label d-flex justify-content-between align-items-center">
                                            <span>Number of Months to Pay *</span>
                                            {invoiceForm.contractId && (() => {
                                                const stats = getContractBillingStats(invoiceForm.contractId, invoiceForm.id);
                                                return (
                                                    <span className="badge bg-light text-secondary border" style={{ fontSize: '10px' }}>
                                                        Max: {stats.remainingMonths} Mo
                                                    </span>
                                                );
                                            })()}
                                        </label>
                                        <input 
                                            type="text" 
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            className="modern-input fw-bold fs-6 text-primary" 
                                            value={invoiceForm.months} 
                                            disabled={invoiceForm.contractId && getContractBillingStats(invoiceForm.contractId, invoiceForm.id).remainingMonths === 0}
                                            onKeyDown={e => {
                                                if (!/[0-9]/.test(e.key) && !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'].includes(e.key)) {
                                                    e.preventDefault();
                                                }
                                            }}
                                            onChange={e => {
                                                const onlyNums = e.target.value.replace(/[^0-9]/g, '');
                                                handleMonthsChange(onlyNums);
                                            }} 
                                            placeholder="e.g. 6"
                                            required 
                                        />
                                        <div className="text-muted small mt-1">
                                            {invoiceForm.contractId ? (
                                                <span>Protected: Max <strong>{getContractBillingStats(invoiceForm.contractId, invoiceForm.id).remainingMonths}</strong> month(s) allowed</span>
                                            ) : (
                                                <span>Tenant duration (digits only)</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="col-md-3">
                                        <label className="premium-label">Monthly Rent Rate (ETB, excl. VAT)</label>
                                        <input 
                                            type="number" 
                                            step="0.01" 
                                            className="modern-input fw-semibold" 
                                            value={invoiceForm.unitPrice} 
                                            onChange={e => handlePriceChange(e.target.value)} 
                                            required 
                                        />
                                        <div className="text-muted small mt-1">Contract monthly lease price</div>
                                    </div>

                                    <div className="col-md-3">
                                        <label className="premium-label">Billing Period Description</label>
                                        <input 
                                            type="text" 
                                            className="modern-input" 
                                            value={invoiceForm.month} 
                                            onChange={e => setInvoiceForm({ ...invoiceForm, month: e.target.value })} 
                                            placeholder="e.g. 6 Months" 
                                        />
                                        <div className="text-muted small mt-1">Documented on invoice and receipts</div>
                                    </div>

                                    <div className="col-md-3">
                                        <label className="premium-label d-flex align-items-center justify-content-between">
                                            <span>Payment Due Date *</span>
                                            <span className="badge bg-light text-primary border" style={{ fontSize: '10px' }}>Auto</span>
                                        </label>
                                        <input 
                                            type="date" 
                                            className="modern-input fw-semibold" 
                                            value={invoiceForm.dueDate || ''} 
                                            onChange={e => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })} 
                                            required
                                        />
                                        <div className="text-muted small mt-1">Auto-calculated from date & months</div>
                                    </div>
                                </div>

                                {/* SECTION 3: LINE ITEM BREAKDOWN TABLE (Like InventoryV8) */}
                                <div className="premium-section-title">
                                    <CreditCard size={18} color="var(--odoo-primary)" />
                                    <h5>Commercial Space Lease Calculation</h5>
                                </div>

                                <div className="table-responsive mb-4" style={{ borderRadius: '16px', border: '1px solid #f1f5f9', background: '#fff' }}>
                                    <table className="table table-borderless mb-0 align-middle">
                                        <thead>
                                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                                <th style={{ padding: '12px 18px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Leased Space / Facility</th>
                                                <th className="text-center" style={{ padding: '12px 10px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Months</th>
                                                <th className="text-end" style={{ padding: '12px 14px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Rate / Mo</th>
                                                <th className="text-end" style={{ padding: '12px 14px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>Subtotal</th>
                                                <th className="text-end" style={{ padding: '12px 18px', fontSize: '0.7rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800 }}>VAT (15%)</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr className="premium-item-row" style={{ borderBottom: '1px solid #f8fafc' }}>
                                                <td style={{ padding: '14px 18px' }}>
                                                    <div className="fw-bold text-dark">{invoiceForm.unitName || 'Lease Space'}</div>
                                                    <small className="text-muted">{invoiceForm.buildingName || 'Building Property'}</small>
                                                </td>
                                                <td className="text-center fw-bold fs-6" style={{ padding: '14px 10px' }}>
                                                    <span className="badge bg-primary-subtle text-primary border px-2.5 py-1">
                                                        {invoiceForm.months} Months
                                                    </span>
                                                </td>
                                                <td className="text-end fw-semibold text-secondary" style={{ padding: '14px 14px' }}>
                                                    ETB {Number(invoiceForm.unitPrice).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="text-end fw-bold text-primary" style={{ padding: '14px 14px' }}>
                                                    ETB {Number(invoiceForm.subtotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="text-end fw-bold text-success" style={{ padding: '14px 18px' }}>
                                                    +ETB {Number(invoiceForm.vat).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>

                                {/* SECTION 4: PAYMENT METHOD (Paymentmeated) & SUMMARY CARD */}
                                <div className="row g-4 mt-2">
                                    {/* Left Column: Payment Account Selection */}
                                    <div className="col-md-5">
                                        <div className="premium-summary-card h-100" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                            <label className="premium-label mb-3 d-flex align-items-center gap-2">
                                                <CreditCard size={15} className="text-primary" />
                                                Payment Method (Paymentmeated) & Settlement
                                            </label>
                                            <div className="d-flex flex-column gap-3">
                                                <div>
                                                    <div className="d-flex justify-content-between align-items-center mb-1">
                                                        <label className="form-label text-muted small fw-bold mb-0">Select Payment Method (Bank Account) *</label>
                                                        <button 
                                                            type="button" 
                                                            className="btn-link text-primary border-0 bg-transparent p-0 small fw-bold" 
                                                            style={{ fontSize: '11px', textDecoration: 'none', cursor: 'pointer' }}
                                                            onClick={() => { setPmFormData({ id: null, bankName: '', accountNo: '' }); setShowPmModal(true); }}
                                                        >
                                                            + Manage
                                                        </button>
                                                    </div>
                                                    <select 
                                                        className="modern-input" 
                                                        value={invoiceForm.paymentMethodId || ''} 
                                                        onChange={e => {
                                                            if (e.target.value === '__new__') {
                                                                setPmFormData({ id: null, bankName: '', accountNo: '' });
                                                                setShowPmModal(true);
                                                            } else {
                                                                setInvoiceForm({ ...invoiceForm, paymentMethodId: e.target.value });
                                                            }
                                                        }}
                                                        required
                                                    >
                                                        <option value="">-- Select Payment Method --</option>
                                                        {paymentMethods.map(pm => (
                                                            <option key={pm.id} value={pm.id}>
                                                                {pm.bankName} — {pm.accountNo}
                                                            </option>
                                                        ))}
                                                        <option value="__new__" style={{ color: '#2563eb', fontWeight: 600 }}>+ Add New Payment Method...</option>
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="form-label text-muted small fw-bold mb-1">Payment Status *</label>
                                                    <select 
                                                        className="modern-input" 
                                                        value={invoiceForm.status} 
                                                        onChange={e => setInvoiceForm({ ...invoiceForm, status: e.target.value })}
                                                        required
                                                    >
                                                        <option value="">-- Select Payment Status --</option>
                                                        <option value="Unpaid">Unpaid (Awaiting Payment)</option>
                                                        <option value="Paid">Paid (Settled)</option>
                                                        <option value="Partially Paid">Partially Paid</option>
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="form-label text-muted small fw-bold mb-1">FS# (Fiscal Receipt / Slip #)</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={invoiceForm.fsNumber || ''} 
                                                        onChange={e => setInvoiceForm({ ...invoiceForm, fsNumber: e.target.value })} 
                                                        placeholder="e.g. FS-004921 / 001928" 
                                                    />
                                                </div>

                                                <div>
                                                    <label className="form-label text-muted small fw-bold mb-1">Referens / Payment Reference #</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={invoiceForm.reference || ''} 
                                                        onChange={e => setInvoiceForm({ ...invoiceForm, reference: e.target.value })} 
                                                        placeholder="e.g. FT26291902 / Check #104" 
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Right Column: Financial Summary Card (InventoryV8 style) */}
                                    <div className="col-md-7">
                                        <div className="premium-summary-card shadow-sm">
                                            <div className="d-flex justify-content-between mb-2">
                                                <span className="text-muted fw-600">Rental Subtotal ({invoiceForm.months} Mo × ETB {Number(invoiceForm.unitPrice).toLocaleString()}):</span>
                                                <span className="fw-bold text-dark">ETB {Number(invoiceForm.subtotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                            </div>
                                            <div className="d-flex justify-content-between mb-2">
                                                <span className="text-muted fw-600">VAT (15%):</span>
                                                <span className="fw-bold text-success">+ETB {Number(invoiceForm.vat).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                            </div>
                                            <div className="d-flex justify-content-between align-items-center mb-3">
                                                <div className="d-flex align-items-center gap-2">
                                                    <input
                                                        type="checkbox"
                                                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                                        id="applyWH"
                                                        checked={invoiceForm.applyWithholding}
                                                        onChange={e => handleWithholdingToggle(e.target.checked)}
                                                    />
                                                    <label htmlFor="applyWH" className="m-0 fw-bold text-danger" style={{ cursor: 'pointer', fontSize: '0.85rem' }}>
                                                        Apply Withholding (3%)
                                                    </label>
                                                </div>
                                                <span className="fw-bold text-danger">
                                                    -ETB {Number(invoiceForm.whd).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                            <div className="d-flex justify-content-between pt-3 mt-2 border-top align-items-center">
                                                <span className="fw-bolder fs-5 text-dark">Grand Total Payable</span>
                                                <span className="fw-900 fs-3 text-primary" style={{ letterSpacing: '-0.03em' }}>
                                                    ETB {Number(invoiceForm.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="modal-footer-premium d-flex justify-content-end gap-2 p-3 border-top" style={{ background: '#f8fafc' }}>
                                <button type="button" className="btn-modern btn-secondary px-4" onClick={() => setShowInvoiceModal(false)}>
                                    Cancel
                                </button>
                                {(() => {
                                    const stats = invoiceForm.contractId ? getContractBillingStats(invoiceForm.contractId, invoiceForm.id) : null;
                                    const isFull = stats && stats.remainingMonths === 0 && invoiceForm.status !== 'Cancelled';
                                    return (
                                        <button 
                                            type="submit" 
                                            className="btn-modern btn-primary px-4 shadow-sm" 
                                            disabled={isFull}
                                            style={{ 
                                                background: isFull ? '#94a3b8' : 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', 
                                                border: 'none',
                                                cursor: isFull ? 'not-allowed' : 'pointer'
                                            }}
                                        >
                                            <Check size={16} /> {isFull ? 'Contract Fully Invoiced' : invoiceForm.id ? 'Update Tax Invoice' : 'Generate Tax Invoice'}
                                        </button>
                                    );
                                })()}
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Record Payment */}
            {showPayModal && payItem && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowPayModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '460px' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">Record Payment Settlement</h5>
                            <button className="close-btn-premium" onClick={() => setShowPayModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleExecutePayment} className="modern-form p-4">
                            <div className="p-3 bg-light rounded-3 mb-3">
                                <div className="small text-muted">
                                    {payItem.type === 'invoice' ? 'Rent Invoice:' : 'Utility Bill:'}
                                </div>
                                <div className="fw-bold text-dark font-monospace fs-5">
                                    {payItem.type === 'invoice' ? payItem.data.invoiceNumber : payItem.data.billNumber}
                                </div>
                                <div className="small text-primary fw-bold mt-1">
                                    Total Amount: ETB {Number(payItem.data.total || payItem.data.amount).toLocaleString()}
                                </div>
                            </div>
                            <div className="form-group mb-3">
                                <div className="d-flex justify-content-between align-items-center mb-1">
                                    <label className="form-label mb-0">Deposited To (Bank / Method) *</label>
                                    <button 
                                        type="button" 
                                        className="btn-link text-primary border-0 bg-transparent p-0 small fw-bold" 
                                        style={{ fontSize: '11px', textDecoration: 'none', cursor: 'pointer' }}
                                        onClick={() => { setPmFormData({ id: null, bankName: '', accountNo: '' }); setShowPmModal(true); }}
                                    >
                                        + Manage
                                    </button>
                                </div>
                                <select 
                                    className="modern-input" 
                                    value={payForm.paymentMethodId} 
                                    onChange={e => {
                                        if (e.target.value === '__new__') {
                                            setPmFormData({ id: null, bankName: '', accountNo: '' });
                                            setShowPmModal(true);
                                        } else {
                                            setPayForm({ ...payForm, paymentMethodId: e.target.value });
                                        }
                                    }} 
                                    required
                                >
                                    <option value="">Select Payment Method</option>
                                    {paymentMethods.map(pm => (
                                        <option key={pm.id} value={pm.id}>{pm.bankName} - {pm.accountNo}</option>
                                    ))}
                                    <option value="__new__" style={{ color: '#2563eb', fontWeight: 600 }}>+ Add New Payment Method...</option>
                                </select>
                            </div>
                            <div className="form-group mb-3">
                                <label className="form-label">FS# (Fiscal Receipt #)</label>
                                <input 
                                    className="modern-input" 
                                    value={payForm.fsNumber || ''} 
                                    onChange={e => setPayForm({ ...payForm, fsNumber: e.target.value })} 
                                    placeholder="e.g. FS-004921 / 001928" 
                                />
                            </div>
                            <div className="form-group mb-4">
                                <label className="form-label">Referens / Bank Reference # *</label>
                                <input 
                                    className="modern-input" 
                                    value={payForm.reference} 
                                    onChange={e => setPayForm({ ...payForm, reference: e.target.value })} 
                                    required 
                                    placeholder="e.g. FT262984920 or Receipt #004" 
                                />
                            </div>
                            <div className="d-flex justify-content-end gap-2">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowPayModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary">Confirm & Mark as Paid</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Add/Edit Utility Charge */}
            {showUtilityModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowUtilityModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '520px' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">{utilityForm.id ? `Edit Utility Bill #${utilityForm.billNumber}` : 'Record Utility Bill'}</h5>
                            <button className="close-btn-premium" onClick={() => setShowUtilityModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSaveUtility} className="modern-form p-4">
                            <div className="row g-3">
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Unit Space *</label>
                                        <SearchableSelect 
                                            options={units
                                                .filter(u => !u.isArchived || String(u.id) === String(utilityForm.unitId))
                                                .map(u => ({
                                                    value: u.id,
                                                    label: `${u.buildingName} - ${u.name}`,
                                                    sublabel: `${u.size ? u.size + ' m² • ' : ''}Status: ${u.status || 'Active'}`,
                                                    badge: u.isArchived ? 'Archived' : u.status || 'Active',
                                                    badgeClass: u.isArchived ? 'bg-secondary text-white' : u.status === 'Occupied' ? 'bg-success text-white' : 'bg-warning text-dark',
                                                    searchTerms: `${u.name} ${u.buildingName} ${u.unitTypeName || ''}`
                                                }))}
                                            value={utilityForm.unitId}
                                            onChange={val => setUtilityForm(prev => ({ ...prev, unitId: val }))}
                                            placeholder="Search & select unit space..."
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Responsible Tenant *</label>
                                        <SearchableSelect 
                                            options={tenants.map(t => ({
                                                value: t.id,
                                                label: t.companyName,
                                                sublabel: `${t.contactName ? t.contactName + ' • ' : ''}${t.contactPhone || ''}`,
                                                badge: t.tin ? `TIN: ${t.tin}` : undefined,
                                                badgeClass: 'bg-light text-secondary border',
                                                searchTerms: `${t.companyName} ${t.contactName || ''} ${t.contactPhone || ''} ${t.tin || ''}`
                                            }))}
                                            value={utilityForm.tenantId}
                                            onChange={val => setUtilityForm(prev => ({ ...prev, tenantId: val }))}
                                            placeholder="Search & select tenant..."
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <div className="d-flex justify-content-between align-items-center mb-1">
                                            <label className="form-label mb-0">Utility Type *</label>
                                            <button
                                                type="button"
                                                className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                                                style={{ fontSize: '12px' }}
                                                onClick={() => {
                                                    setUtFormData({ id: null, name: '', description: '' });
                                                    setShowUtModal(true);
                                                }}
                                            >
                                                + Add / Manage Types
                                            </button>
                                        </div>
                                        <select 
                                            className="modern-input" 
                                            value={utilityForm.utilityType} 
                                            onChange={e => {
                                                if (e.target.value === '__new__') {
                                                    setUtFormData({ id: null, name: '', description: '' });
                                                    setShowUtModal(true);
                                                } else {
                                                    setUtilityForm({ ...utilityForm, utilityType: e.target.value });
                                                }
                                            }}
                                            required
                                        >
                                            <option value="">-- Select Utility Type --</option>
                                            {utilityTypes.map(ut => (
                                                <option key={ut.id} value={ut.name}>
                                                    {ut.name}{ut.description ? ` — ${ut.description}` : ''}
                                                </option>
                                            ))}
                                            {utilityForm.utilityType && !utilityTypes.some(ut => ut.name === utilityForm.utilityType) && (
                                                <option value={utilityForm.utilityType}>{utilityForm.utilityType}</option>
                                            )}
                                            <option value="__new__" style={{ color: '#2563eb', fontWeight: 600 }}>+ Add New Utility Type...</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Amount (ETB) *</label>
                                        <input 
                                            type="number" 
                                            step="0.01" 
                                            className="modern-input" 
                                            value={utilityForm.amount} 
                                            onChange={e => setUtilityForm({ ...utilityForm, amount: e.target.value })} 
                                            required 
                                            placeholder="e.g. 3400.00" 
                                        />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Bill Date *</label>
                                        <input 
                                            type="date" 
                                            className="modern-input" 
                                            value={utilityForm.billDate ? utilityForm.billDate.slice(0, 10) : ''} 
                                            onChange={e => setUtilityForm({ ...utilityForm, billDate: e.target.value })} 
                                            required 
                                        />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Payment Status *</label>
                                        <select 
                                            className="modern-input" 
                                            value={utilityForm.status} 
                                            onChange={e => setUtilityForm({ ...utilityForm, status: e.target.value })}
                                            required
                                        >
                                            <option value="">-- Select Payment Status --</option>
                                            <option value="Unpaid">Unpaid</option>
                                            <option value="Paid">Paid</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                            <div className="d-flex justify-content-end gap-2 mt-4">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowUtilityModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary">Save Utility Bill</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: View, Edit, Delete, Print Commercial Lease Invoice */}
            {showPrintModal && printInvoiceData && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowPrintModal(false); }}>
                    <div className="modal-content print-area" style={{ maxWidth: '850px', background: '#fff', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        {/* Header Actions - Non-printing (InventoryV8 style) */}
                        <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2">
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowPrintModal(false); 
                                        handleOpenEditInvoice(printInvoiceData); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                </button>
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowPrintModal(false); 
                                        handleDeleteInvoice(printInvoiceData.id); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                </button>
                                {printInvoiceData.status !== 'Paid' && (
                                    <button 
                                        className="btn-modern btn-secondary" 
                                        onClick={() => { 
                                            setShowPrintModal(false); 
                                            openPayModal(printInvoiceData, 'invoice'); 
                                        }} 
                                        style={{ padding: '6px 14px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Check size={14} style={{ color: '#059669' }} /> Record Payment
                                    </button>
                                )}
                                {printInvoiceData.status !== 'Cancelled' && (
                                    <button 
                                        className="btn-modern btn-secondary" 
                                        onClick={() => openTenantSmsModal(printInvoiceData)}
                                        style={{ padding: '6px 14px', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                        title="Send SMS payment reminder to tenant's phone"
                                    >
                                        <MessageSquare size={14} style={{ color: '#1d4ed8' }} /> SMS Tenant
                                    </button>
                                )}
                                {printInvoiceData.status !== 'Cancelled' && !isInvoiceSettledBySubsequent(printInvoiceData) && printInvoiceData.dueDate && printInvoiceData.daysUntilDue !== null && printInvoiceData.daysUntilDue !== undefined && printInvoiceData.daysUntilDue <= 15 && (
                                    <button 
                                        className="btn-modern btn-secondary" 
                                        disabled={sendingTelegram}
                                        onClick={() => handleSendTelegramAlert(printInvoiceData.id)}
                                        style={{ padding: '6px 14px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                        title="Send Telegram payment reminder for this invoice"
                                    >
                                        <Send size={14} className={sendingTelegram ? 'animate-spin' : ''} style={{ color: '#b45309' }} /> 
                                        {sendingTelegram ? 'Sending...' : 'Telegram Alert'}
                                    </button>
                                )}
                                <button 
                                    className="btn-modern btn-primary" 
                                    onClick={() => printElement('invoice-print-area')} 
                                    style={{ padding: '6px 14px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Printer size={14} /> Print Invoice
                                </button>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px 8px' }} onClick={() => setShowPrintModal(false)}><X size={20} /></button>
                        </div>
                        
                        {/* Payment Due Date Warning Notice in Modal */}
                        {printInvoiceData.status !== 'Cancelled' && !isInvoiceSettledBySubsequent(printInvoiceData) && printInvoiceData.dueDate && printInvoiceData.daysUntilDue !== null && printInvoiceData.daysUntilDue !== undefined && printInvoiceData.daysUntilDue <= 15 && (
                            <div 
                                className="no-print mx-4 mt-3 p-3 rounded-3 d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2"
                                style={{ 
                                    background: printInvoiceData.daysUntilDue < 0 ? '#fef2f2' : '#fffbeb', 
                                    border: `1px solid ${printInvoiceData.daysUntilDue < 0 ? '#fecaca' : '#fde68a'}`, 
                                    borderLeft: `4px solid ${printInvoiceData.daysUntilDue < 0 ? '#ef4444' : '#f59e0b'}` 
                                }}
                            >
                                <div className={`d-flex align-items-center gap-2 fw-bold ${printInvoiceData.daysUntilDue < 0 ? 'text-danger' : 'text-dark'}`}>
                                    <AlertTriangle size={18} className={printInvoiceData.daysUntilDue < 0 ? 'text-danger' : 'text-warning'} />
                                    <span>
                                        {printInvoiceData.daysUntilDue < 0 
                                            ? `Payment Overdue: Overdue by ${Math.abs(printInvoiceData.daysUntilDue)} days (Due: ${new Date(printInvoiceData.dueDate).toLocaleDateString()})` 
                                            : printInvoiceData.daysUntilDue === 0 
                                            ? `Payment Due Today! (Due: ${new Date(printInvoiceData.dueDate).toLocaleDateString()})` 
                                            : `Payment Due Soon: Due in ${printInvoiceData.daysUntilDue} days (Due: ${new Date(printInvoiceData.dueDate).toLocaleDateString()})`}
                                    </span>
                                </div>
                                <div className="d-flex align-items-center gap-2">
                                    <button 
                                        className="btn btn-sm btn-success d-flex align-items-center gap-1.5 fw-semibold text-white"
                                        onClick={() => openTenantSmsModal(printInvoiceData)}
                                        style={{ borderRadius: '8px', fontSize: '13px', background: '#059669', border: 'none' }}
                                    >
                                        <MessageSquare size={14} />
                                        SMS Tenant
                                    </button>
                                    <button 
                                        className={`btn btn-sm d-flex align-items-center gap-2 fw-semibold ${printInvoiceData.daysUntilDue < 0 ? 'btn-danger' : 'btn-warning text-dark'}`}
                                        disabled={sendingTelegram}
                                        onClick={() => handleSendTelegramAlert(printInvoiceData.id)}
                                        style={{ borderRadius: '8px', fontSize: '13px' }}
                                    >
                                        <Send size={14} className={sendingTelegram ? 'animate-spin' : ''} />
                                        {sendingTelegram ? 'Sending...' : 'Telegram Alert'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Printable Area */}
                        <div id="invoice-print-area" className="p-5" style={{ background: '#fff', color: '#1e293b', fontFamily: 'Inter, sans-serif', overflowY: 'auto', flex: 1 }}>
                            {/* Branding Header */}
                            <div className="d-flex justify-content-between align-items-start pb-4 border-bottom">
                                <div>
                                    {settings?.document_header ? (
                                        <img src={settings.document_header} alt="Logo" style={{ maxHeight: '60px', maxWidth: '220px', objectFit: 'contain' }} className="mb-2" />
                                    ) : (
                                        <h3 className="fw-900 text-primary mb-1">{settings?.companyName || 'Building Management System'}</h3>
                                    )}
                                    <div className="small text-muted">{settings?.address || 'Property Management Division'}</div>
                                    <div className="small text-muted">TIN: {settings?.tin || '—'} | Tel: {settings?.phone || '—'}</div>
                                </div>
                                <div className="text-end">
                                    <h4 className="fw-900 text-dark mb-1">RENT INVOICE</h4>
                                    <div className="fw-bold font-monospace text-primary fs-5">{printInvoiceData.invoiceNumber}</div>
                                    <div className="d-flex flex-column align-items-end mt-1 small">
                                        <div>FS#: <strong className="font-monospace text-dark">{printInvoiceData.fsNumber || '—'}</strong></div>
                                        <div>Referens: <strong className="font-monospace text-dark">{printInvoiceData.reference || '—'}</strong></div>
                                        <div className="text-muted mt-1">Date: <strong>{new Date(printInvoiceData.invoiceDate).toLocaleDateString()}</strong></div>
                                        <div className="text-muted">Billing Period: <strong>{printInvoiceData.month}</strong></div>
                                        {printInvoiceData.dueDate && (
                                            <div className="text-muted">Due Date: <strong className={printInvoiceData.daysUntilDue < 0 ? 'text-danger' : 'text-dark'}>{new Date(printInvoiceData.dueDate).toLocaleDateString()}</strong></div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Tenant and Space Details */}
                            <div className="row g-4 my-4 p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div className="col-6">
                                    <div className="small text-muted text-uppercase fw-bold">Billed To (Tenant):</div>
                                    <h5 className="fw-bold text-dark mt-1 mb-1">{printInvoiceData.tenantCompanyName}</h5>
                                    <div className="small text-secondary">TIN: {printInvoiceData.tenantTin || 'Not Provided'}</div>
                                    <div className="small text-secondary">Attn: {printInvoiceData.tenantContactName} ({printInvoiceData.tenantPhone})</div>
                                </div>
                                <div className="col-6">
                                    <div className="small text-muted text-uppercase fw-bold">Leased Property:</div>
                                    <h5 className="fw-bold text-dark mt-1 mb-1">{printInvoiceData.buildingName}</h5>
                                    <div className="small text-secondary">Space: <strong>{printInvoiceData.unitName}</strong> {printInvoiceData.unitSize ? `(${printInvoiceData.unitSize} m²)` : ''}</div>
                                    <div className="small text-secondary">Contract Ref: <strong>{printInvoiceData.contractNumber}</strong></div>
                                    <div className="small text-secondary">FS#: <strong className="font-monospace text-dark">{printInvoiceData.fsNumber || '—'}</strong></div>
                                    <div className="small text-secondary">Referens: <strong className="font-monospace text-dark">{printInvoiceData.reference || '—'}</strong></div>
                                </div>
                            </div>

                            {/* Itemized Table (Per-Unit Rows from invoice_units table) */}
                            <div className="table-responsive my-4">
                                <table className="table table-bordered align-middle">
                                    <thead style={{ background: '#f1f5f9' }}>
                                        <tr className="small text-uppercase fw-bold text-secondary">
                                            <th style={{ width: '50%' }}>Description of Rental Space / Unit</th>
                                            <th className="text-end">Area (m²)</th>
                                            <th className="text-end">Period</th>
                                            <th className="text-end">Subtotal (ETB)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {Array.isArray(printInvoiceData.invoiceUnits) && printInvoiceData.invoiceUnits.length > 0 ? (
                                            printInvoiceData.invoiceUnits.map((iu, idx) => (
                                                <tr key={iu.id || idx}>
                                                    <td>
                                                        <strong>Commercial Space Lease — Unit: {iu.unitName}</strong>
                                                        <div className="small text-muted">
                                                            {iu.buildingName || printInvoiceData.buildingName} — Rental for {printInvoiceData.month}
                                                        </div>
                                                    </td>
                                                    <td className="text-end">{iu.unitSize ? `${iu.unitSize} m²` : '—'}</td>
                                                    <td className="text-end fw-semibold">{printInvoiceData.month}</td>
                                                    <td className="text-end fw-bold">
                                                        {Number(iu.subtotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr>
                                                <td>
                                                    <strong>Commercial Space Lease: {printInvoiceData.unitName}</strong>
                                                    <div className="small text-muted">{printInvoiceData.buildingName} — Floor area rental for {printInvoiceData.month}</div>
                                                </td>
                                                <td className="text-end">{printInvoiceData.unitSize ? `${printInvoiceData.unitSize} m²` : '—'}</td>
                                                <td className="text-end fw-semibold">{printInvoiceData.month}</td>
                                                <td className="text-end fw-bold">{Number(printInvoiceData.subtotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {/* Totals & Tax Calculation Breakdown */}
                            <div className="row justify-content-end mb-4">
                                <div className="col-md-5">
                                    <table className="table table-sm table-borderless mb-0">
                                        <tbody>
                                            <tr>
                                                <td className="text-muted">Rental Subtotal:</td>
                                                <td className="text-end fw-semibold">ETB {Number(printInvoiceData.subtotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                            <tr>
                                                <td className="text-muted">VAT (15%):</td>
                                                <td className="text-end text-dark">+ ETB {Number(printInvoiceData.vat).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                            {parseFloat(printInvoiceData.whd) > 0 && (
                                                <tr>
                                                    <td className="text-muted">Withholding Tax (3%):</td>
                                                    <td className="text-end text-danger">- ETB {Number(printInvoiceData.whd).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                                </tr>
                                            )}
                                            <tr className="border-top">
                                                <td className="fw-800 text-dark fs-6 pt-2">Net Total Payable:</td>
                                                <td className="text-end fw-900 text-primary fs-5 pt-2">ETB {Number(printInvoiceData.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Payment Notice / Bank Account */}
                            <div className="p-3 rounded-3 mb-4" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                                <div className="fw-bold text-success small text-uppercase">Payment Instructions & Settlement Details</div>
                                <div className="small text-dark mt-1">
                                    {printInvoiceData.paymentMethodName ? (
                                        <>Bank: <strong>{printInvoiceData.paymentMethodName}</strong> | Account No: <strong>{printInvoiceData.paymentMethodAccount}</strong></>
                                    ) : (
                                        <>Please deposit into company registered bank accounts.</>
                                    )}
                                </div>
                                <div className="d-flex flex-wrap gap-4 mt-2 pt-2 border-top border-success-subtle small text-dark">
                                    <div><strong>FS#:</strong> <span className="font-monospace fw-bold">{printInvoiceData.fsNumber || '—'}</span></div>
                                    <div><strong>Referens:</strong> <span className="font-monospace fw-bold">{printInvoiceData.reference || '—'}</span></div>
                                    <div><strong>Status:</strong> <span className={`badge ${printInvoiceData.status === 'Paid' ? 'bg-success' : 'bg-warning text-dark'}`}>{printInvoiceData.status.toUpperCase()}</span></div>
                                </div>
                            </div>

                            {/* Signatures */}
                            <div className="row pt-4 mt-5 text-center border-top">
                                <div className="col-4">
                                    <div className="border-bottom mx-4 mb-2" style={{ height: '30px' }}></div>
                                    <small className="text-muted fw-bold">Prepared By</small>
                                </div>
                                <div className="col-4">
                                    <div className="border-bottom mx-4 mb-2" style={{ height: '30px' }}></div>
                                    <small className="text-muted fw-bold">Building Manager</small>
                                </div>
                                <div className="col-4">
                                    <div className="border-bottom mx-4 mb-2" style={{ height: '30px' }}></div>
                                    <small className="text-muted fw-bold">Tenant Acknowledgment</small>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer (No Print) */}
                        <div className="modal-footer-premium d-flex justify-content-end p-3 no-print" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowPrintModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: View & Print Utility Bill */}
            {showUtilityViewModal && viewUtilityData && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowUtilityViewModal(false); }}>
                    <div className="modal-content print-area" style={{ maxWidth: '820px', background: '#fff', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        {/* Header Actions - Non-printing (InventoryV8 style) */}
                        <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2">
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowUtilityViewModal(false); 
                                        setUtilityForm(viewUtilityData); 
                                        setShowUtilityModal(true); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                </button>
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowUtilityViewModal(false); 
                                        handleDeleteUtility(viewUtilityData.id); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                </button>
                                {viewUtilityData.status !== 'Paid' && (
                                    <button 
                                        className="btn-modern btn-secondary" 
                                        onClick={() => { 
                                            setShowUtilityViewModal(false); 
                                            openPayModal(viewUtilityData, 'utility'); 
                                        }} 
                                        style={{ padding: '6px 14px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Check size={14} style={{ color: '#059669' }} /> Record Payment
                                    </button>
                                )}
                                <button 
                                    className="btn-modern btn-primary" 
                                    onClick={() => printElement('utility-print-area')} 
                                    style={{ padding: '6px 14px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Printer size={14} /> Print Bill
                                </button>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px 8px' }} onClick={() => setShowUtilityViewModal(false)}><X size={20} /></button>
                        </div>
                        
                        {/* Printable Area */}
                        <div id="utility-print-area" className="p-5" style={{ background: '#fff', color: '#1e293b', fontFamily: 'Inter, sans-serif', overflowY: 'auto', flex: 1 }}>
                            {/* Branding Header */}
                            <div className="d-flex justify-content-between align-items-start pb-4 border-bottom">
                                <div>
                                    {settings?.document_header ? (
                                        <img src={settings.document_header} alt="Logo" style={{ maxHeight: '60px', maxWidth: '220px', objectFit: 'contain' }} className="mb-2" />
                                    ) : (
                                        <h3 className="fw-900 text-primary mb-1">{settings?.companyName || 'Building Management System'}</h3>
                                    )}
                                    <div className="small text-muted">{settings?.address || 'Property Management Division'}</div>
                                    <div className="small text-muted">TIN: {settings?.tin || '—'} | Tel: {settings?.phone || '—'}</div>
                                </div>
                                <div className="text-end">
                                    <h4 className="fw-900 text-dark mb-1">UTILITY CHARGE BILL</h4>
                                    <div className="fw-bold font-monospace text-primary fs-5">{viewUtilityData.billNumber}</div>
                                    <div className="small text-muted mt-1">Date: {new Date(viewUtilityData.billDate).toLocaleDateString()}</div>
                                    <div className="small text-muted">Charge Type: <strong>{viewUtilityData.utilityType}</strong></div>
                                </div>
                            </div>

                            {/* Tenant and Space Details */}
                            <div className="row g-4 my-4 p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div className="col-6">
                                    <div className="small text-muted text-uppercase fw-bold">Billed To (Tenant):</div>
                                    <h5 className="fw-bold text-dark mt-1 mb-1">{viewUtilityData.tenantCompanyName}</h5>
                                    <div className="small text-secondary">TIN: {viewUtilityData.tenantTin || 'Not Provided'}</div>
                                    <div className="small text-secondary">Unit: <strong>{viewUtilityData.unitName}</strong></div>
                                </div>
                                <div className="col-6">
                                    <div className="small text-muted text-uppercase fw-bold">Property Location:</div>
                                    <h5 className="fw-bold text-dark mt-1 mb-1">{viewUtilityData.buildingName}</h5>
                                    <div className="small text-secondary">Utility Category: <strong>{viewUtilityData.utilityType}</strong></div>
                                    <div className="small text-secondary">Billing Status: <span className={`badge ${viewUtilityData.status === 'Paid' ? 'bg-success' : 'bg-warning text-dark'}`}>{viewUtilityData.status}</span></div>
                                </div>
                            </div>

                            {/* Itemized Table */}
                            <div className="table-responsive my-4">
                                <table className="table table-bordered align-middle">
                                    <thead style={{ background: '#f1f5f9' }}>
                                        <tr className="small text-uppercase fw-bold text-secondary">
                                            <th style={{ width: '60%' }}>Utility Description</th>
                                            <th className="text-end">Billing Date</th>
                                            <th className="text-end">Total Amount (ETB)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td>
                                                <strong>{viewUtilityData.utilityType} Utility Consumption</strong>
                                                <div className="small text-muted">{viewUtilityData.buildingName} — Space {viewUtilityData.unitName}</div>
                                            </td>
                                            <td className="text-end fw-semibold">{new Date(viewUtilityData.billDate).toLocaleDateString()}</td>
                                            <td className="text-end fw-bold fs-6">ETB {Number(viewUtilityData.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            {/* Totals */}
                            <div className="row justify-content-end mb-4">
                                <div className="col-md-5">
                                    <table className="table table-sm table-borderless mb-0">
                                        <tbody>
                                            <tr className="border-top">
                                                <td className="fw-800 text-dark fs-6 pt-2">Total Due:</td>
                                                <td className="text-end fw-900 text-primary fs-5 pt-2">ETB {Number(viewUtilityData.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Payment Notice / Settlement */}
                            <div className="p-3 rounded-3 mb-4" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                                <div className="fw-bold text-success small text-uppercase">Payment Instructions / Settlement Account</div>
                                <div className="small text-dark mt-1">
                                    {viewUtilityData.paymentMethodName ? (
                                        <>Bank: <strong>{viewUtilityData.paymentMethodName}</strong> {viewUtilityData.reference ? `| Ref: ${viewUtilityData.reference}` : ''}</>
                                    ) : (
                                        <>Please settle at property management office or deposit with reference: <strong>{viewUtilityData.billNumber}</strong></>
                                    )}
                                </div>
                                <div className="small text-muted mt-1">Status: <strong className={viewUtilityData.status === 'Paid' ? 'text-success' : 'text-danger'}>{viewUtilityData.status.toUpperCase()}</strong></div>
                            </div>

                            {/* Signatures */}
                            <div className="row pt-4 mt-5 text-center border-top">
                                <div className="col-4">
                                    <div className="border-bottom mx-4 mb-2" style={{ height: '30px' }}></div>
                                    <small className="text-muted fw-bold">Prepared By</small>
                                </div>
                                <div className="col-4">
                                    <div className="border-bottom mx-4 mb-2" style={{ height: '30px' }}></div>
                                    <small className="text-muted fw-bold">Property Manager</small>
                                </div>
                                <div className="col-4">
                                    <div className="border-bottom mx-4 mb-2" style={{ height: '30px' }}></div>
                                    <small className="text-muted fw-bold">Tenant Acknowledgment</small>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer (No Print) */}
                        <div className="modal-footer-premium d-flex justify-content-end p-3 no-print" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowUtilityViewModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* PAYMENT METHOD MANAGEMENT MODAL (InventoryV8 Style) */}
            {showPmModal && (
                <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowPmModal(false)}>
                    <div className="modal-content premium-modal" style={{ maxWidth: '650px', width: '92%' }}>
                        <div className="modal-header d-flex justify-content-between align-items-center p-3 border-bottom">
                            <div className="d-flex align-items-center gap-2">
                                <div style={{ backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', padding: '8px', borderRadius: '10px' }}>
                                    <CreditCard size={20} />
                                </div>
                                <div>
                                    <h4 className="modal-title mb-0" style={{ fontWeight: 800 }}>Payment Methods & Bank Accounts</h4>
                                </div>
                            </div>
                            <button className="action-btn text-muted border-0 bg-transparent" onClick={() => setShowPmModal(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        <div className="modal-body p-4">
                            {/* Form to Add/Edit */}
                            <form onSubmit={handleSavePM} className="mb-4 p-3 glass-panel" style={{ borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div className="d-flex justify-content-between align-items-center mb-2">
                                    <h6 style={{ fontWeight: 700, margin: 0 }}>
                                        {pmFormData.id ? 'Edit Payment Method' : 'Add New Payment Method / Bank'}
                                    </h6>
                                    {pmFormData.id && (
                                        <button 
                                            type="button" 
                                            className="btn-link text-muted border-0 bg-transparent p-0 small" 
                                            onClick={() => setPmFormData({ id: null, bankName: '', accountNo: '' })}
                                        >
                                            Cancel Edit
                                        </button>
                                    )}
                                </div>

                                <div className="row g-3">
                                    <div className="col-md-7">
                                        <label className="form-label text-muted small fw-bold mb-1">
                                            Method / Bank Name <span className="text-danger">*</span>
                                        </label>
                                        <input 
                                            className="modern-input" 
                                            value={pmFormData.bankName} 
                                            onChange={e => setPmFormData({ ...pmFormData, bankName: e.target.value })} 
                                            placeholder="e.g. CBE, Telebirr, Cash, Awash Bank" 
                                            required 
                                        />
                                    </div>
                                    <div className="col-md-5">
                                        <label className="form-label text-muted small fw-bold mb-1">
                                            Account No <span className="text-danger">*</span>
                                        </label>
                                        <input 
                                            className="modern-input" 
                                            value={pmFormData.accountNo || ''} 
                                            onChange={e => setPmFormData({ ...pmFormData, accountNo: e.target.value })} 
                                            placeholder="e.g. 100012345678" 
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="d-flex justify-content-end gap-2 mt-3">
                                    {pmFormData.id && (
                                        <button 
                                            type="button" 
                                            className="btn-modern btn-secondary" 
                                            onClick={() => setPmFormData({ id: null, bankName: '', accountNo: '' })}
                                        >
                                            Cancel
                                        </button>
                                    )}
                                    <button type="submit" className="btn-modern btn-primary">
                                        {pmFormData.id ? 'Update Method' : 'Add Method'}
                                    </button>
                                </div>
                            </form>

                            {/* Existing Payment Methods List */}
                            <div className="d-flex justify-content-between align-items-center mb-2">
                                <h6 style={{ fontWeight: 700, margin: 0 }}>Existing Methods ({paymentMethods.length})</h6>
                                {paymentMethods.length > 5 && (
                                    <div className="position-relative" style={{ maxWidth: '180px' }}>
                                        <Search size={12} className="position-absolute text-muted" style={{ left: '9px', top: '50%', transform: 'translateY(-50%)' }} />
                                        <input 
                                            type="text" 
                                            className="modern-input py-1" 
                                            style={{ fontSize: '12px', paddingLeft: '28px' }}
                                            placeholder="Search..."
                                            value={pmSearch}
                                            onChange={e => setPmSearch(e.target.value)}
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="table-responsive rounded-3 border" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                                <table className="table table-hover align-middle mb-0" style={{ fontSize: '13px', width: '100%' }}>
                                    <thead style={{ background: '#f8fafc', position: 'sticky', top: 0, zIndex: 1 }}>
                                        <tr>
                                            <th className="py-2 px-3 text-muted fw-bold small">Name</th>
                                            <th className="py-2 px-3 text-muted fw-bold small">Account #</th>
                                            <th className="py-2 px-3 text-end text-muted fw-bold small" style={{ width: '90px' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paymentMethods.length === 0 ? (
                                            <tr>
                                                <td colSpan="3" className="text-center py-3 text-muted">No payment methods configured.</td>
                                            </tr>
                                        ) : (
                                            paymentMethods
                                                .filter(pm => {
                                                    if (!pmSearch.trim()) return true;
                                                    const q = pmSearch.toLowerCase();
                                                    return (pm.bankName && pm.bankName.toLowerCase().includes(q)) || 
                                                           (pm.accountNo && pm.accountNo.toLowerCase().includes(q));
                                                })
                                                .map(pm => (
                                                    <tr key={pm.id} style={{ background: pmFormData.id === pm.id ? 'rgba(59, 130, 246, 0.08)' : undefined }}>
                                                        <td className="py-2 px-3 fw-bold text-dark">{pm.bankName}</td>
                                                        <td className="py-2 px-3 font-monospace text-secondary small">{pm.accountNo || '---'}</td>
                                                        <td className="py-2 px-3 text-end">
                                                            <button 
                                                                type="button"
                                                                className="btn btn-sm btn-link p-1 me-2" 
                                                                style={{ color: '#f59e0b', textDecoration: 'none' }} 
                                                                title="Edit"
                                                                onClick={() => setPmFormData({ id: pm.id, bankName: pm.bankName, accountNo: pm.accountNo || '' })}
                                                            >
                                                                <Edit2 size={15} />
                                                            </button>
                                                            <button 
                                                                type="button"
                                                                className="btn btn-sm btn-link p-1" 
                                                                style={{ color: '#ef4444', textDecoration: 'none' }} 
                                                                title="Delete"
                                                                onClick={() => handleDeletePM(pm.id)}
                                                            >
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="modal-footer-premium d-flex justify-content-end p-3" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowPmModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Manage Utility Types Table */}
            {showUtModal && (
                <div className="modal-overlay" style={{ zIndex: 1100 }} onClick={e => { if (e.target === e.currentTarget) setShowUtModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '640px', borderRadius: '16px', overflow: 'hidden' }}>
                        <div className="modal-header-premium" style={{ background: '#f8fafc', borderBottom: '1px solid #f1f5f9' }}>
                            <h5 className="modal-title-premium d-flex align-items-center gap-2">
                                <Zap size={18} className="text-primary" /> Manage Utility Types
                            </h5>
                            <button className="close-btn-premium" onClick={() => setShowUtModal(false)}>✕</button>
                        </div>

                        <div className="p-4">
                            {/* Add / Edit Utility Type Form */}
                            <form onSubmit={handleSaveUT} className="p-3 mb-4 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <h6 className="fw-bold mb-3" style={{ fontSize: '13.5px', color: '#1e293b' }}>
                                    {utFormData.id ? 'Edit Utility Type' : 'Add New Utility Type'}
                                </h6>
                                <div className="row g-2">
                                    <div className="col-md-5">
                                        <label className="form-label text-muted small fw-bold mb-1">
                                            Utility Type Name <span className="text-danger">*</span>
                                        </label>
                                        <input 
                                            className="modern-input" 
                                            value={utFormData.name || ''} 
                                            onChange={e => setUtFormData({ ...utFormData, name: e.target.value })} 
                                            placeholder="e.g. Electricity / Generator" 
                                            required 
                                        />
                                    </div>
                                    <div className="col-md-7">
                                        <label className="form-label text-muted small fw-bold mb-1">
                                            Description (Optional)
                                        </label>
                                        <input 
                                            className="modern-input" 
                                            value={utFormData.description || ''} 
                                            onChange={e => setUtFormData({ ...utFormData, description: e.target.value })} 
                                            placeholder="e.g. Monthly meter or shared service charge" 
                                        />
                                    </div>
                                </div>

                                <div className="d-flex justify-content-end gap-2 mt-3">
                                    {utFormData.id && (
                                        <button 
                                            type="button" 
                                            className="btn-modern btn-secondary" 
                                            onClick={() => setUtFormData({ id: null, name: '', description: '' })}
                                        >
                                            Cancel
                                        </button>
                                    )}
                                    <button type="submit" className="btn-modern btn-primary">
                                        {utFormData.id ? 'Update Utility Type' : '+ Add Utility Type'}
                                    </button>
                                </div>
                            </form>

                            {/* Utility Types Table */}
                            <div className="d-flex justify-content-between align-items-center mb-2">
                                <h6 style={{ fontWeight: 700, margin: 0 }}>Utility Types Table ({utilityTypes.length})</h6>
                                {utilityTypes.length > 4 && (
                                    <div className="position-relative" style={{ maxWidth: '180px' }}>
                                        <Search size={12} className="position-absolute text-muted" style={{ left: '9px', top: '50%', transform: 'translateY(-50%)' }} />
                                        <input 
                                            type="text" 
                                            className="modern-input py-1" 
                                            style={{ fontSize: '12px', paddingLeft: '28px' }}
                                            placeholder="Search types..."
                                            value={utSearch}
                                            onChange={e => setUtSearch(e.target.value)}
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="table-responsive rounded-3 border" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                                <table className="table table-hover align-middle mb-0" style={{ fontSize: '13px', width: '100%' }}>
                                    <thead style={{ background: '#f8fafc', position: 'sticky', top: 0, zIndex: 1 }}>
                                        <tr>
                                            <th className="py-2 px-3 text-muted fw-bold small">Utility Type</th>
                                            <th className="py-2 px-3 text-muted fw-bold small">Description</th>
                                            <th className="py-2 px-3 text-center text-muted fw-bold small">Bills</th>
                                            <th className="py-2 px-3 text-end text-muted fw-bold small" style={{ width: '90px' }}>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {utilityTypes.length === 0 ? (
                                            <tr>
                                                <td colSpan="4" className="text-center py-3 text-muted">No utility types found. Add one above.</td>
                                            </tr>
                                        ) : (
                                            utilityTypes
                                                .filter(ut => {
                                                    if (!utSearch.trim()) return true;
                                                    const q = utSearch.toLowerCase();
                                                    return (ut.name && ut.name.toLowerCase().includes(q)) || 
                                                           (ut.description && ut.description.toLowerCase().includes(q));
                                                })
                                                .map(ut => (
                                                    <tr key={ut.id} style={{ background: utFormData.id === ut.id ? 'rgba(59, 130, 246, 0.08)' : undefined }}>
                                                        <td className="py-2 px-3 fw-bold text-dark">{ut.name}</td>
                                                        <td className="py-2 px-3 text-secondary small">{ut.description || '—'}</td>
                                                        <td className="py-2 px-3 text-center">
                                                            <span className="badge bg-light text-secondary border">{ut.billCount || 0}</span>
                                                        </td>
                                                        <td className="py-2 px-3 text-end">
                                                            <button 
                                                                type="button"
                                                                className="btn btn-sm btn-link p-1 me-2" 
                                                                style={{ color: '#f59e0b', textDecoration: 'none' }} 
                                                                title="Edit Utility Type"
                                                                onClick={() => setUtFormData({ id: ut.id, name: ut.name, description: ut.description || '' })}
                                                            >
                                                                <Edit2 size={15} />
                                                            </button>
                                                            <button 
                                                                type="button"
                                                                className="btn btn-sm btn-link p-1" 
                                                                style={{ color: '#ef4444', textDecoration: 'none' }} 
                                                                title="Delete Utility Type"
                                                                onClick={() => handleDeleteUT(ut.id)}
                                                            >
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="modal-footer-premium d-flex justify-content-end p-3" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowUtModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Send Tenant SMS Reminder (100% Free via Phone SIM) */}
            {showSmsModal && (
                <div className="modal-overlay" style={{ zIndex: 1200 }} onClick={e => { if (e.target === e.currentTarget) setShowSmsModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '580px', borderRadius: '16px', overflow: 'hidden' }}>
                        <div className="modal-header-premium" style={{ background: '#ecfdf5', borderBottom: '1px solid #a7f3d0' }}>
                            <h5 className="modal-title-premium d-flex align-items-center gap-2 text-success fw-bold">
                                <MessageSquare size={19} /> Send Tenant SMS Reminder (Free Phone SIM)
                            </h5>
                            <button className="close-btn-premium" onClick={() => setShowSmsModal(false)}>✕</button>
                        </div>

                        <div className="p-4">
                            {smsModalData.batchLinks && smsModalData.batchLinks.length > 1 ? (
                                <div>
                                    <p className="small text-muted mb-3">
                                        Click <strong>Open SMS App</strong> next to each tenant below to launch your phone's Messages app (or Windows Phone Link) with the pre-filled payment reminder:
                                    </p>
                                    <div className="d-flex flex-column gap-2" style={{ maxHeight: '340px', overflowY: 'auto' }}>
                                        {smsModalData.batchLinks.map((item, idx) => (
                                            <div key={idx} className="p-3 border rounded-3 d-flex justify-content-between align-items-center gap-2 bg-light">
                                                <div className="overflow-hidden">
                                                    <div className="fw-bold text-dark small">{item.tenantName} — <span className="text-primary">{item.invoiceNumber}</span></div>
                                                    <div className="text-muted" style={{ fontSize: '0.76rem' }}>Phone(s): <strong>{item.phone}</strong></div>
                                                    <div className="text-secondary text-truncate mt-1" style={{ fontSize: '0.73rem', maxWidth: '340px' }}>{item.message}</div>
                                                </div>
                                                <div className="d-flex flex-column gap-1 flex-shrink-0">
                                                    <a
                                                        href={item.smsUri}
                                                        className="btn btn-sm btn-success fw-bold d-flex align-items-center justify-content-center gap-1"
                                                        style={{ borderRadius: '8px', fontSize: '0.76rem' }}
                                                    >
                                                        <Phone size={12} /> {item.perPhoneLinks?.length > 1 ? 'SMS Both' : 'Open SMS App'}
                                                    </a>
                                                    {item.perPhoneLinks && item.perPhoneLinks.length > 1 && (
                                                        <div className="d-flex gap-1">
                                                            {item.perPhoneLinks.map((pl, pIdx) => (
                                                                <a
                                                                    key={pIdx}
                                                                    href={pl.smsUri}
                                                                    className="btn btn-xs btn-outline-success py-0.5 px-1.5"
                                                                    style={{ fontSize: '0.68rem', borderRadius: '6px' }}
                                                                    title={`Send to ${pl.phone}`}
                                                                >
                                                                    #{pIdx + 1}
                                                                </a>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <div className="p-3 rounded-3 mb-3 border" style={{ background: '#f8fafc' }}>
                                        <div className="d-flex justify-content-between align-items-center">
                                            <div>
                                                <span className="text-muted small d-block">Tenant / Company</span>
                                                <strong className="text-dark">{smsModalData.tenantName}</strong>
                                            </div>
                                            <span className="badge bg-primary-subtle text-primary border px-2.5 py-1 font-monospace">
                                                {smsModalData.invoiceNumber}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="form-group mb-3">
                                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-1 mb-1">
                                            <label className="form-label small fw-bold text-secondary mb-0">
                                                Tenant Phone Number(s) — Sends to Both if Present *
                                            </label>
                                            {extractPhonesForSms(smsModalData.phone).length > 1 && (
                                                <span className="badge bg-success-subtle text-success border border-success-subtle" style={{ fontSize: '0.7rem' }}>
                                                    ✓ Both Phones Included ({extractPhonesForSms(smsModalData.phone).length} Numbers)
                                                </span>
                                            )}
                                        </div>
                                        <input
                                            type="text"
                                            className="modern-input"
                                            placeholder="e.g. +251911223344, +251922334455 (separate multiple with commas)"
                                            value={smsModalData.phone}
                                            onChange={e => setSmsModalData({ ...smsModalData, phone: e.target.value })}
                                        />
                                        {(smsModalData.primaryPhone || smsModalData.secondPhone) && (
                                            <div className="d-flex flex-wrap gap-2 mt-1.5">
                                                {smsModalData.primaryPhone && (
                                                    <span className="badge bg-light text-dark border fw-normal" style={{ fontSize: '0.73rem' }}>
                                                        📞 Primary ({smsModalData.contactName || 'Contact 1'}): <strong>{smsModalData.primaryPhone}</strong>
                                                    </span>
                                                )}
                                                {smsModalData.secondPhone && (
                                                    <span className="badge bg-light text-dark border fw-normal" style={{ fontSize: '0.73rem' }}>
                                                        📞 Secondary ({smsModalData.secondContactName || 'Contact 2'}): <strong>{smsModalData.secondPhone}</strong>
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                        {!smsModalData.phone && (
                                            <small className="text-danger d-block mt-1">
                                                ⚠️ This tenant does not have a phone number saved on their profile yet. Enter their number(s) above to send.
                                            </small>
                                        )}
                                    </div>

                                    <div className="form-group mb-3">
                                        <div className="d-flex justify-content-between align-items-center mb-1">
                                            <label className="form-label small fw-bold text-secondary mb-0">
                                                SMS Reminder Message
                                            </label>
                                            <button
                                                type="button"
                                                className="btn btn-xs btn-outline-secondary py-0.5 px-2 d-flex align-items-center gap-1"
                                                style={{ fontSize: '0.73rem', borderRadius: '6px' }}
                                                onClick={() => {
                                                    navigator.clipboard.writeText(smsModalData.message || '');
                                                    setCopiedSms(true);
                                                    setTimeout(() => setCopiedSms(false), 2000);
                                                }}
                                            >
                                                {copiedSms ? <><Check size={12} className="text-success" /> Copied!</> : <><Copy size={12} /> Copy Text</>}
                                            </button>
                                        </div>
                                        <textarea
                                            rows="4"
                                            className="modern-input"
                                            value={smsModalData.message}
                                            onChange={e => setSmsModalData({ ...smsModalData, message: e.target.value })}
                                        />
                                    </div>

                                    {/* Individual Phone App Quick Links when tenant has 2+ numbers */}
                                    {extractPhonesForSms(smsModalData.phone).length > 1 && (
                                        <div className="p-2.5 rounded-3 border bg-light mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
                                            <span className="small text-muted fw-semibold">
                                                📱 Quick Open Individual Number in SMS App:
                                            </span>
                                            <div className="d-flex flex-wrap gap-1.5">
                                                {extractPhonesForSms(smsModalData.phone).map((p, i) => (
                                                    <a
                                                        key={i}
                                                        href={`sms:${p}?body=${encodeURIComponent(smsModalData.message || '')}`}
                                                        className="btn btn-xs btn-outline-success fw-bold d-inline-flex align-items-center gap-1 py-1 px-2"
                                                        style={{ borderRadius: '6px', fontSize: '0.75rem' }}
                                                    >
                                                        <Phone size={12} /> Phone {i + 1} ({p})
                                                    </a>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="d-flex flex-wrap justify-content-end gap-2 mt-4">
                                        <button
                                            type="button"
                                            className="btn-modern btn-secondary"
                                            onClick={() => setShowSmsModal(false)}
                                        >
                                            Cancel
                                        </button>

                                        {/* Option A: Direct Phone SMS App / Windows Phone Link */}
                                        <a
                                            href={smsModalData.phone ? `sms:${normalizePhoneForSmsUri(smsModalData.phone)}?body=${encodeURIComponent(smsModalData.message || '')}` : '#'}
                                            onClick={e => {
                                                if (!smsModalData.phone) {
                                                    e.preventDefault();
                                                    alert('Please enter a valid tenant phone number first.');
                                                }
                                            }}
                                            className="btn-modern btn-primary d-flex align-items-center gap-2 text-decoration-none"
                                            style={{ background: '#059669', border: 'none', color: '#fff' }}
                                            title="Opens your phone's native SMS app or Windows Phone Link with the message pre-filled for all tenant numbers"
                                        >
                                            <Phone size={15} /> Open in Phone SMS App {extractPhonesForSms(smsModalData.phone).length > 1 ? `(Both Phones)` : ''}
                                        </a>

                                        {/* Option B: Send Automatically via Android Gateway (if configured) */}
                                        {settings?.smsGatewayMode && settings.smsGatewayMode !== 'PHONE_LINK' && smsModalData.invoiceId && (
                                            <button
                                                type="button"
                                                className="btn-modern btn-primary d-flex align-items-center gap-2"
                                                disabled={sendingSms}
                                                onClick={() => handleSendSmsAlert(smsModalData.invoiceId, {
                                                    customPhone: smsModalData.phone,
                                                    customMessage: smsModalData.message
                                                })}
                                                title="Send automatically in the background to both tenant phone numbers via your connected Android Phone Gateway"
                                            >
                                                <Send size={15} className={sendingSms ? 'animate-spin' : ''} />
                                                {sendingSms ? 'Sending...' : `Auto-Send via Phone Gateway${extractPhonesForSms(smsModalData.phone).length > 1 ? ' (Both)' : ''}`}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Invoices;
