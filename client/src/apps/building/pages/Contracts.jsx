import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
    FileText, Plus, Edit2, Trash2, CheckCircle, AlertTriangle, 
    Search, RefreshCw, Calendar, Building2, User, Clock, AlertCircle, Ban, ArrowUpRight,
    Printer, X, Send, Bell, Download, Repeat, CheckSquare, Globe, Check, ChevronLeft, ChevronRight, Eye
} from 'lucide-react';
import API_URL from '../config';
import { printElement } from '../utils/printUtils';
import SearchableSelect from '../components/SearchableSelect';

// ============================================================================
// HELPER: NUMBER TO ENGLISH WORDS (FOR ARTICLE TWO RENT CLAUSE)
// ============================================================================
const numberToWords = (num) => {
    if (num === null || num === undefined || isNaN(num)) return 'Zero';
    const n = Math.floor(Math.abs(Number(num)));
    if (n === 0) return 'Zero';

    const ones = [
        '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
        'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
        'Seventeen', 'Eighteen', 'Nineteen'
    ];
    const tens = [
        '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
    ];
    const scales = ['', 'Thousand', 'Million', 'Billion'];

    const convertChunk = (val) => {
        let str = '';
        if (val >= 100) {
            str += ones[Math.floor(val / 100)] + ' Hundred ';
            val %= 100;
        }
        if (val >= 20) {
            str += tens[Math.floor(val / 10)] + ' ';
            val %= 10;
        }
        if (val > 0) {
            str += ones[val] + ' ';
        }
        return str.trim();
    };

    const wordParts = [];
    let scaleIdx = 0;
    let temp = n;

    while (temp > 0) {
        const chunk = temp % 1000;
        if (chunk > 0) {
            const chunkStr = convertChunk(chunk);
            wordParts.unshift(scales[scaleIdx] ? `${chunkStr} ${scales[scaleIdx]}` : chunkStr);
        }
        temp = Math.floor(temp / 1000);
        scaleIdx++;
    }

    const cents = Math.round((Math.abs(Number(num)) - n) * 100);
    let result = wordParts.join(' ').trim();
    if (cents > 0) {
        result += ` and ${cents}/100`;
    }
    return result;
};

// ============================================================================
// HELPER: NUMBER TO AMHARIC WORDS (FOR አንቀጽ ሁለት RENT IN WORDS)
// ============================================================================
const numberToAmharicWords = (num) => {
    if (num === null || num === undefined || isNaN(num)) return 'ዜሮ';
    const n = Math.floor(Math.abs(Number(num)));
    if (n === 0) return 'ዜሮ';

    const ones = [
        '', 'አንድ', 'ሁለት', 'ሶስት', 'አራት', 'አምስት', 'ስድስት', 'ሰባት', 'ስምንት', 'ዘጠኝ',
        'አስር', 'አስራ አንድ', 'አስራ ሁለት', 'አስራ ሶስት', 'አስራ አራት', 'አስራ አምስት',
        'አስራ ስድስት', 'አስራ ሰባት', 'አስራ ስምንት', 'አስራ ዘጠኝ'
    ];
    const tens = [
        '', '', 'ሃያ', 'ሰላሳ', 'አርባ', 'ሃምሳ', 'ስልሳ', 'ሰባ', 'ሰማኒያ', 'ዘጠና'
    ];
    const scales = ['', 'ሺ', 'ሚሊዮን', 'ቢሊዮን'];

    const convertChunk = (val) => {
        let str = '';
        if (val >= 100) {
            str += ones[Math.floor(val / 100)] + ' መቶ ';
            val %= 100;
        }
        if (val >= 20) {
            str += tens[Math.floor(val / 10)] + ' ';
            val %= 10;
        }
        if (val > 0) {
            str += ones[val] + ' ';
        }
        return str.trim();
    };

    const wordParts = [];
    let scaleIdx = 0;
    let temp = n;

    while (temp > 0) {
        const chunk = temp % 1000;
        if (chunk > 0) {
            const chunkStr = convertChunk(chunk);
            wordParts.unshift(scales[scaleIdx] ? `${chunkStr} ${scales[scaleIdx]}` : chunkStr);
        }
        temp = Math.floor(temp / 1000);
        scaleIdx++;
    }

    const cents = Math.round((Math.abs(Number(num)) - n) * 100);
    let result = wordParts.join(' ').trim();
    if (cents > 0) {
        result += ` ከ${cents}/100 ሳንቲም`;
    }
    return result;
};

// ============================================================================
// HELPER: GREGORIAN TO ETHIOPIAN DATE & AMHARIC GREGORIAN FORMATTER
// ============================================================================
const ETH_MONTHS = [
    'መስከረም', 'ጥቅምት', 'ህዳር', 'ታህሳስ', 'ጥር', 'የካቲት',
    'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜ'
];

const GREG_MONTHS_AM = [
    'ጃንዋሪ', 'ፌብሩዋሪ', 'ማርች', 'ኤፕሪል', 'ሜይ', 'ጁን',
    'ጁላይ', 'ኦገስት', 'ሰፕቴምበር', 'ኦክቶበር', 'ኖቬምበር', 'ዲሴምበር'
];

const toEthiopianDateString = (dateStr) => {
    if (!dateStr) return '________';
    const clean = String(dateStr).slice(0, 10);
    const d = new Date(clean + 'T00:00:00');
    if (isNaN(d)) return dateStr;

    const gYear = d.getFullYear();
    const gMonth = d.getMonth() + 1;
    const gDay = d.getDate();

    // Calculate Julian Day Number (JDN)
    const a = Math.floor((14 - gMonth) / 12);
    const y = gYear + 4800 - a;
    const m = gMonth + 12 * a - 3;
    const jdn = gDay + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;

    // Convert JDN to Ethiopian Calendar (JDN offset 1723856)
    const r = (jdn - 1723856) % 1461;
    const n = (r % 365) + 365 * Math.floor(r / 1460);
    const ethYear = 4 * Math.floor((jdn - 1723856) / 1461) + Math.floor(r / 365) - (r === 1460 ? 1 : 0);
    const ethMonth = Math.floor(n / 30) + 1;
    const ethDay = (n % 30) + 1;

    const monthName = ETH_MONTHS[ethMonth - 1] || '';
    return `${monthName} ${ethDay} ቀን ${ethYear} ዓ.ም.`;
};

const formatGregorianInAmharic = (dateStr) => {
    if (!dateStr) return '________';
    const clean = String(dateStr).slice(0, 10);
    const d = new Date(clean + 'T00:00:00');
    if (isNaN(d)) return dateStr;
    return `${GREG_MONTHS_AM[d.getMonth()]} ${d.getDate()} ቀን ${d.getFullYear()}`;
};

const formatDateLong = (dateStr) => {
    if (!dateStr) return '________';
    const clean = String(dateStr).slice(0, 10);
    const d = new Date(clean + 'T00:00:00');
    if (isNaN(d)) return dateStr;
    const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const day = d.getDate();
    const suffix = (day % 10 === 1 && day !== 11) ? 'st'
        : (day % 10 === 2 && day !== 12) ? 'nd'
        : (day % 10 === 3 && day !== 13) ? 'rd' : 'th';
    return `${months[d.getMonth()]} ${day}${suffix}, ${d.getFullYear()}`;
};

const formatHeaderDate = (dateStr) => {
    if (!dateStr) return new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const clean = String(dateStr).slice(0, 10);
    const d = new Date(clean + 'T00:00:00');
    if (isNaN(d)) return dateStr;
    const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

const DEFAULT_AGREEMENT_DETAILS = {
    contractDate: new Date().toISOString().slice(0, 10),
    signingDateDisplay: new Date().toLocaleDateString('en-GB').replace(/\//g, ' / '),
    // Neutral Lessor defaults (configured per SaaS tenant under Settings -> Lease Contract Template)
    lessorCompany: '',
    lessorGM: '',
    lessorGMNationality: 'Ethiopian',
    lessorAddress: '',
    lessorTel: '',
    lessorRep: '',
    lessorRepNationality: 'Ethiopian',
    lessorPoaNo: '',
    lessorPoaDate: '',
    lessorRepAddress: '',
    lessorRepTel: '',
    // Lessee details
    lesseeName: '',
    lesseeGM: '',
    lesseeNationality: 'Ethiopian',
    lesseeAddress: '',
    lesseeTel: '',
    lesseeMobile: '',
    lesseeEmail: '',
    lesseeWorkingPlace: 'Addis Ababa, Ethiopia',
    lesseeNatureOfWork: 'Commercial / Office Operations',
    // Article 1 & 3 Property details
    propertyCity: 'Addis Ababa',
    formerWoredaKebele: '',
    currentSubCityWoreda: '',
    upiNumber: '',
    plotArea: '',
    titleDeedDate: '',
    buildingHouseNo: '',
    floorNumber: '',
    roomNumbers: '',
    purposeOfUse: 'office purpose only',
    // Article 2 & 13 terms
    vatPercent: 15,
    advanceMonths: 6,
    paymentGraceDays: 5,
    durationText: 'One year',
    noticePeriodMonths: 3,
    witness1: '',
    witness2: '',
    // Amharic Version Defaults (የቤት ኪራይ ውል)
    amContractDateText: '', // Auto-computed from contractDate if blank
    amLessorCompany: '',
    amLessorGM: '',
    amLessorGMNationality: 'ኢትዮጵያዊ',
    amLessorAddress: '',
    amLessorTel: '',
    amLessorRep: '',
    amLessorRepNationality: 'ኢትዮጵያዊ',
    amLessorPoaNo: '',
    amLessorPoaDate: '',
    amLessorRepAddress: '',
    amLessorRepTel: '',
    // Amharic Lessee & Lessee Representative (ወኪል)
    amLesseeNameAndTitle: '',
    amLesseeAddress: '',
    amLesseeTel: '',
    amLesseeRepName: '',
    amLesseeRepNationality: 'ኢትዮጵያዊ',
    amLesseeRepPoaNo: '',
    amLesseeRepPoaDate: '',
    amLesseeRepAddress: '',
    amLesseeRepTel: '',
    // Amharic Article 1 & 3 Property
    amFormerAddress: '',
    amCurrentAddress: '',
    amTitleDeedDate: '',
    amBuildingFloors: '',
    amFloorNumber: '',
    amPurposeOfUse: 'ለቢሮ አገልግሎት ብቻ',
    amDurationText: 'የአንድ አመት',
    amStartDateEth: '',
    amEndDateEth: '',
    amWitness1: '',
    amWitness2: ''
};

// Build per-tenant contract defaults from Settings -> Lease Contract Template + General Config
const getTenantContractDefaults = (settingsObj) => {
    const rawTpl = settingsObj?.contractTemplate && typeof settingsObj.contractTemplate === 'object'
        ? settingsObj.contractTemplate
        : {};
    // Only apply non-empty values from template so blank fields don't override neutral defaults
    const cleanTpl = {};
    Object.entries(rawTpl).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
            cleanTpl[k] = v;
        }
    });
    return {
        ...DEFAULT_AGREEMENT_DETAILS,
        ...(settingsObj?.companyName ? { lessorCompany: settingsObj.companyName } : {}),
        ...(settingsObj?.address ? { lessorAddress: settingsObj.address } : {}),
        ...(settingsObj?.phone ? { lessorTel: settingsObj.phone, amLessorTel: settingsObj.phone } : {}),
        ...cleanTpl
    };
};

const Contracts = ({ user }) => {
    const [contracts, setContracts] = useState([]);
    const [units, setUnits] = useState([]);
    const [tenants, setTenants] = useState([]);
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [msg, setMsg] = useState({ text: '', type: '' });
    const [statusFilter, setStatusFilter] = useState('ALL');

    // Create / Edit Contract Modal
    const [showModal, setShowModal] = useState(false);
    const [formTab, setFormTab] = useState('CORE'); // CORE | LESSEE_PROPERTY | LESSOR_WITNESS
    const [formData, setFormData] = useState({
        id: null,
        unitId: '',
        tenantId: '',
        startDate: '',
        endDate: '',
        status: 'Active',
        unitPrice: '',
        agreementDetails: { ...DEFAULT_AGREEMENT_DETAILS }
    });

    // View & Print Legal Agreement Modal
    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [selectedContract, setSelectedContract] = useState(null);
    const [docTemplate, setDocTemplate] = useState('FULL_CONTRACT'); // FULL_CONTRACT | RENEWAL_ADDENDUM | EXPIRY_NOTICE | TERMINATION_CLEARANCE | SUMMARY_CARD

    // Due Date Action Modal 1: Renew Contract
    const [showRenewModal, setShowRenewModal] = useState(false);
    const [renewTarget, setRenewTarget] = useState(null);
    const [renewForm, setRenewForm] = useState({
        startDate: '',
        endDate: '',
        unitPrice: '',
        durationText: 'One year',
        renewalNote: 'Renewed upon due date with written consent of Lessor (Art. 13.3).'
    });

    // Due Date Action Modal 2: Terminate / Cancel & Handover Checklist
    const [showTerminateModal, setShowTerminateModal] = useState(false);
    const [terminateTarget, setTerminateTarget] = useState(null);
    const [terminateForm, setTerminateForm] = useState({
        terminationType: 'Contract Due Date Reached (Non-Renewal)',
        vacateDate: new Date().toISOString().slice(0, 10),
        utilityDeposit: 0,
        damageCost: 0,
        reason: 'Premises handed over in original state; all utilities and taxes cleared.',
        chkInspection: true,
        chkSigns: true,
        chkBills: true,
        chkEstimate: true,
        chkKeys: true
    });

    // DataTables Refs
    const contractsTableRef = useRef(null);
    const dtContractsRef = useRef(null);
    const contractsRef = useRef(contracts);
    contractsRef.current = contracts;

    const [sendingTelegram, setSendingTelegram] = useState(false);

    const showNotification = (text, type = 'success') => {
        setMsg({ text, type });
        setTimeout(() => setMsg({ text: '', type: '' }), 4500);
    };

    const handleSendTelegramAlert = async (contractId = null) => {
        setSendingTelegram(true);
        try {
            const url = contractId 
                ? `${API_URL}/contracts/notify-telegram/${contractId}` 
                : `${API_URL}/contracts/notify-telegram`;
            const res = await axios.post(url);
            showNotification(res.data.message || 'Telegram notification sent successfully!');
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to send Telegram notification', 'danger');
        } finally {
            setSendingTelegram(false);
        }
    };

    const fetchAll = async () => {
        setLoading(true);
        try {
            const [cRes, uRes, tRes, sRes] = await Promise.all([
                axios.get(`${API_URL}/contracts`),
                axios.get(`${API_URL}/buildings/units/all`),
                axios.get(`${API_URL}/tenants`),
                axios.get(`${API_URL}/settings`).catch(() => ({ data: null }))
            ]);
            setContracts(cRes.data);
            setUnits(uRes.data);
            setTenants(tRes.data);
            if (sRes?.data) setSettings(sRes.data);
        } catch (err) {
            console.error('Failed to load contracts data:', err);
            showNotification('Error loading contracts', 'danger');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAll();
    }, []);

    // Helper to build merged agreement details for any contract record
    const getMergedAgreement = (contract) => {
        const tenantDefaults = getTenantContractDefaults(settings);
        if (!contract) return { ...tenantDefaults };
        const saved = contract.agreementDetails || {};
        const defaultAmTitle = (contract.tenantContactNameAm || contract.tenantCompanyNameAm)
            ? `${contract.tenantContactNameAm || contract.tenantContactName || ''}${contract.tenantCompanyNameAm ? ' የ' + contract.tenantCompanyNameAm + ' ዋና ሥራ አስኪያጅ' : ''}`.trim()
            : `${contract.tenantContactName ? contract.tenantContactName + ' የ' : ''}${contract.tenantCompanyName || ''} ዋና ሥራ አስኪያጅ`;

        return {
            ...tenantDefaults,
            ...saved,
            lessorCompany: saved.lessorCompany || tenantDefaults.lessorCompany || settings?.companyName || '',
            lessorAddress: saved.lessorAddress || tenantDefaults.lessorAddress || settings?.address || '',
            lessorTel: saved.lessorTel || tenantDefaults.lessorTel || settings?.phone || '',
            lesseeName: saved.lesseeName || contract.tenantCompanyName || '',
            lesseeGM: saved.lesseeGM || contract.tenantContactName || '',
            lesseeAddress: saved.lesseeAddress || contract.tenantAddressEn || tenantDefaults.lesseeAddress,
            lesseeTel: saved.lesseeTel || contract.tenantPhone || '',
            lesseeMobile: saved.lesseeMobile || contract.tenantSecondPhone || contract.tenantPhone || '',
            lesseeEmail: saved.lesseeEmail || contract.tenantEmail || '',
            lesseeNatureOfWork: saved.lesseeNatureOfWork || contract.tenantNatureOfWork || tenantDefaults.lesseeNatureOfWork,
            roomNumbers: saved.roomNumbers || contract.unitName || '',
            amLesseeNameAndTitle: saved.amLesseeNameAndTitle || defaultAmTitle,
            amLesseeAddress: saved.amLesseeAddress || contract.tenantAddressAm || tenantDefaults.amLesseeAddress,
            amLesseeTel: saved.amLesseeTel || contract.tenantPhone || '',
            amLesseeRepName: saved.amLesseeRepName || contract.tenantRepNameAm || contract.tenantSecondContact || '',
            amLesseeRepPoaNo: saved.amLesseeRepPoaNo || contract.tenantRepPoaNo || '',
            amLesseeRepPoaDate: saved.amLesseeRepPoaDate || contract.tenantRepPoaDate || '',
            amLesseeRepAddress: saved.amLesseeRepAddress || contract.tenantRepAddressAm || '',
            amLesseeRepTel: saved.amLesseeRepTel || contract.tenantSecondPhone || ''
        };
    };

    const handleTenantSelect = (tId) => {
        const selectedTenant = tenants.find(t => String(t.id) === String(tId));
        if (!selectedTenant) {
            setFormData(prev => ({ ...prev, tenantId: tId }));
            return;
        }
        const autoAmTitle = (selectedTenant.contactNameAm || selectedTenant.companyNameAm)
            ? `${selectedTenant.contactNameAm || selectedTenant.contactName || ''}${selectedTenant.companyNameAm ? ' የ' + selectedTenant.companyNameAm + ' ዋና ሥራ አስኪያጅ' : ''}`.trim()
            : `${selectedTenant.contactName} የ${selectedTenant.companyName} ዋና ሥራ አስኪያጅ`;

        setFormData(prev => ({
            ...prev,
            tenantId: tId,
            agreementDetails: {
                ...prev.agreementDetails,
                lesseeName: selectedTenant.companyName || prev.agreementDetails.lesseeName,
                lesseeGM: selectedTenant.contactName || prev.agreementDetails.lesseeGM,
                lesseeAddress: selectedTenant.addressEn || prev.agreementDetails.lesseeAddress,
                lesseeTel: selectedTenant.contactPhone || prev.agreementDetails.lesseeTel,
                lesseeMobile: selectedTenant.secondPhone || selectedTenant.contactPhone || prev.agreementDetails.lesseeMobile,
                lesseeEmail: selectedTenant.email || prev.agreementDetails.lesseeEmail,
                lesseeNatureOfWork: selectedTenant.natureOfWork || prev.agreementDetails.lesseeNatureOfWork,
                amLesseeNameAndTitle: autoAmTitle,
                amLesseeAddress: selectedTenant.addressAm || prev.agreementDetails.amLesseeAddress,
                amLesseeTel: selectedTenant.contactPhone || prev.agreementDetails.amLesseeTel,
                amLesseeRepName: selectedTenant.repNameAm || selectedTenant.secondContactName || prev.agreementDetails.amLesseeRepName,
                amLesseeRepPoaNo: selectedTenant.repPoaNo || prev.agreementDetails.amLesseeRepPoaNo,
                amLesseeRepPoaDate: selectedTenant.repPoaDate || prev.agreementDetails.amLesseeRepPoaDate,
                amLesseeRepAddress: selectedTenant.repAddressAm || prev.agreementDetails.amLesseeRepAddress,
                amLesseeRepTel: selectedTenant.secondPhone || prev.agreementDetails.amLesseeRepTel
            }
        }));
    };

    const applySelectedUnits = (nextUnitIds) => {
        const cleanIds = [...new Set(nextUnitIds.map(id => Number(id)).filter(Boolean))];
        const selectedUnitObjects = cleanIds
            .map(id => units.find(u => Number(u.id) === id))
            .filter(Boolean);

        const combinedRoomNames = selectedUnitObjects.map(u => u.name).join(', ');
        const combinedArea = Math.round(
            selectedUnitObjects.reduce((sum, u) => sum + (Number(u.size) || 0), 0) * 100
        ) / 100;
        const combinedPrice = Math.round(
            selectedUnitObjects.reduce((sum, u) => sum + (Number(u.price) || 0), 0) * 100
        ) / 100;

        setFormData(prev => ({
            ...prev,
            unitId: cleanIds[0] || '',
            unitIds: cleanIds,
            unitPrice: cleanIds.length === 0 ? '' : (combinedPrice > 0 ? combinedPrice : prev.unitPrice),
            agreementDetails: {
                ...prev.agreementDetails,
                roomNumbers: cleanIds.length === 0 ? '' : (combinedRoomNames || prev.agreementDetails.roomNumbers),
                plotArea: cleanIds.length === 0 ? '' : (combinedArea > 0 ? String(combinedArea) : prev.agreementDetails.plotArea)
            }
        }));
    };

    const handleUnitSelect = (valOrEvent) => {
        const uId = (valOrEvent && typeof valOrEvent === 'object' && valOrEvent.target) ? valOrEvent.target.value : valOrEvent;
        if (!uId) return;
        const currentIds = Array.isArray(formData.unitIds) && formData.unitIds.length > 0
            ? formData.unitIds.map(Number)
            : (formData.unitId ? [Number(formData.unitId)] : []);
        if (currentIds.includes(Number(uId))) return;
        applySelectedUnits([...currentIds, Number(uId)]);
    };

    const handleRemoveUnitFromSelection = (uIdToRemove) => {
        const currentIds = Array.isArray(formData.unitIds) && formData.unitIds.length > 0
            ? formData.unitIds.map(Number)
            : (formData.unitId ? [Number(formData.unitId)] : []);
        const nextIds = currentIds.filter(id => id !== Number(uIdToRemove));
        applySelectedUnits(nextIds);
    };

    const handleStartDateChange = (newStart) => {
        let nextEnd = formData.endDate;
        if (newStart && !formData.id) {
            const d = new Date(newStart + 'T00:00:00');
            if (!isNaN(d)) {
                d.setFullYear(d.getFullYear() + 1);
                d.setDate(d.getDate() - 1);
                nextEnd = d.toISOString().slice(0, 10);
            }
        }
        setFormData(prev => ({ ...prev, startDate: newStart, endDate: nextEnd }));
    };

    const updateAgreementField = (field, value) => {
        setFormData(prev => ({
            ...prev,
            agreementDetails: {
                ...prev.agreementDetails,
                [field]: value
            }
        }));
    };

    const openNewContractModal = () => {
        const today = new Date().toISOString().slice(0, 10);
        const nextYear = new Date();
        nextYear.setFullYear(nextYear.getFullYear() + 1);
        nextYear.setDate(nextYear.getDate() - 1);

        setFormTab('CORE');
        setFormData({
            id: null,
            unitId: '',
            unitIds: [],
            tenantId: '',
            startDate: today,
            endDate: nextYear.toISOString().slice(0, 10),
            status: 'Active',
            unitPrice: '',
            agreementDetails: {
                ...getTenantContractDefaults(settings),
                contractDate: today,
                signingDateDisplay: new Date().toLocaleDateString('en-GB').replace(/\//g, ' / ')
            }
        });
        setShowModal(true);
    };

    const openEditContractModal = (contract) => {
        setFormTab('CORE');
        const initialUnitIds = Array.isArray(contract.unitIds) && contract.unitIds.length > 0
            ? contract.unitIds.map(Number)
            : (contract.unitId ? [Number(contract.unitId)] : []);
        setFormData({
            ...contract,
            unitIds: initialUnitIds,
            startDate: contract.startDate ? String(contract.startDate).slice(0, 10) : '',
            endDate: contract.endDate ? String(contract.endDate).slice(0, 10) : '',
            agreementDetails: getMergedAgreement(contract)
        });
        setShowModal(true);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!formData.unitId && (!formData.unitIds || formData.unitIds.length === 0)) {
            showNotification('Please select at least one Unit Space.', 'danger');
            return;
        }
        try {
            if (formData.id) {
                await axios.put(`${API_URL}/contracts/${formData.id}`, formData);
                showNotification('Lease contract & agreement details updated successfully');
            } else {
                await axios.post(`${API_URL}/contracts`, formData);
                showNotification('Lease contract created successfully');
            }
            setShowModal(false);
            fetchAll();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to save contract', 'danger');
        }
    };

    const handleQuickStatus = async (contract, newStatus) => {
        if (!window.confirm(`Are you sure you want to change status to "${newStatus}"?`)) return;
        try {
            await axios.put(`${API_URL}/contracts/${contract.id}`, {
                ...contract,
                status: newStatus
            });
            showNotification(`Contract marked as ${newStatus}`);
            fetchAll();
        } catch (err) {
            showNotification('Failed to update contract status', 'danger');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this contract?')) return;
        try {
            await axios.delete(`${API_URL}/contracts/${id}`);
            showNotification('Contract deleted successfully');
            fetchAll();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to delete contract', 'danger');
        }
    };

    // ========================================================================
    // DUE DATE ACTION 1: RENEW CONTRACT WORKFLOW
    // ========================================================================
    const openRenewWorkflow = (contract, e) => {
        if (e) e.stopPropagation();
        const oldEndStr = contract.endDate ? String(contract.endDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
        const oldEnd = new Date(oldEndStr + 'T00:00:00');
        const newStart = new Date(oldEnd);
        newStart.setDate(newStart.getDate() + 1);
        const newEnd = new Date(newStart);
        newEnd.setFullYear(newEnd.getFullYear() + 1);
        newEnd.setDate(newEnd.getDate() - 1);

        const ag = getMergedAgreement(contract);
        setRenewTarget(contract);
        setRenewForm({
            startDate: newStart.toISOString().slice(0, 10),
            endDate: newEnd.toISOString().slice(0, 10),
            unitPrice: contract.unitPrice,
            durationText: ag.durationText || 'One year',
            renewalNote: `Renewed from ${contract.contractNumber} with written consent of Lessor (Art. 13.3).`
        });
        setShowRenewModal(true);
    };

    const handleConfirmRenewal = async (e) => {
        e.preventDefault();
        if (!renewTarget) return;
        try {
            const ag = getMergedAgreement(renewTarget);
            const res = await axios.post(`${API_URL}/contracts/${renewTarget.id}/renew`, {
                startDate: renewForm.startDate,
                endDate: renewForm.endDate,
                unitPrice: renewForm.unitPrice,
                renewalNote: renewForm.renewalNote,
                agreementDetails: {
                    ...ag,
                    durationText: renewForm.durationText
                }
            });
            showNotification(res.data.message || 'Contract renewed successfully!');
            setShowRenewModal(false);
            setShowDetailsModal(false);
            await fetchAll();

            // Automatically open the newly created renewal contract for printing/Word export
            if (res.data?.id) {
                const freshRes = await axios.get(`${API_URL}/contracts/${res.data.id}`);
                if (freshRes.data) {
                    setSelectedContract(freshRes.data);
                    setDocTemplate('FULL_CONTRACT');
                    setShowDetailsModal(true);
                }
            }
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to renew contract', 'danger');
        }
    };

    // ========================================================================
    // DUE DATE ACTION 2: CANCEL / TERMINATE & HANDOVER CHECKLIST WORKFLOW
    // ========================================================================
    const openTerminateWorkflow = (contract, e) => {
        if (e) e.stopPropagation();
        const existingTerm = contract.terminationDetails || {};
        setTerminateTarget(contract);
        setTerminateForm({
            terminationType: existingTerm.terminationType || 'Contract Due Date Reached (Non-Renewal)',
            vacateDate: existingTerm.vacateDate || new Date().toISOString().slice(0, 10),
            utilityDeposit: existingTerm.utilityDeposit ?? 0,
            damageCost: existingTerm.damageCost ?? 0,
            reason: existingTerm.reason || 'Premises handed over in original state; all utilities and taxes cleared.',
            chkInspection: existingTerm.chkInspection ?? true,
            chkSigns: existingTerm.chkSigns ?? true,
            chkBills: existingTerm.chkBills ?? true,
            chkEstimate: existingTerm.chkEstimate ?? true,
            chkKeys: existingTerm.chkKeys ?? true
        });
        setShowTerminateModal(true);
    };

    const handleConfirmTermination = async (e) => {
        e.preventDefault();
        if (!terminateTarget) return;
        try {
            const res = await axios.post(`${API_URL}/contracts/${terminateTarget.id}/terminate`, terminateForm);
            showNotification(res.data.message || 'Contract terminated and clearance recorded!');
            setShowTerminateModal(false);
            await fetchAll();

            // Open the Termination & Handover Clearance Certificate so user can print/save to Word/PDF
            const freshRes = await axios.get(`${API_URL}/contracts/${terminateTarget.id}`);
            if (freshRes.data) {
                setSelectedContract(freshRes.data);
                setDocTemplate('TERMINATION_CLEARANCE');
                setShowDetailsModal(true);
            }
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to terminate contract', 'danger');
        }
    };

    // ========================================================================
    // EXPORT TO MICROSOFT WORD (.DOC)
    // ========================================================================
    const handleExportWord = () => {
        const el = document.getElementById('contract-print-area');
        if (!el || !selectedContract) return;

        const wordDoc = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office"
                  xmlns:w="urn:schemas-microsoft-com:office:word"
                  xmlns="http://www.w3.org/TR/REC-html40">
            <head>
                <meta charset="utf-8">
                <title>${selectedContract.contractNumber} - ${selectedContract.tenantCompanyName}</title>
                <style>
                    @page {
                        size: 21cm 29.7cm;
                        margin: 2.2cm 2.4cm 2.2cm 2.4cm;
                    }
                    body {
                        font-family: "Nyala", "Abyssinica SIL", "Ebrima", "Times New Roman", Times, serif;
                        font-size: 12pt;
                        line-height: 1.5;
                        color: #000000;
                        text-align: justify;
                    }
                    .doc-date-right { text-align: right; font-weight: bold; margin-bottom: 10pt; }
                    h1.doc-title { text-align: center; font-size: 15pt; font-weight: bold; text-decoration: underline; margin-bottom: 14pt; }
                    h2.article-title { text-align: center; font-size: 12.5pt; font-weight: bold; text-decoration: underline; margin-top: 14pt; margin-bottom: 4pt; }
                    h3.article-subtitle { text-align: center; font-size: 12pt; font-weight: bold; text-decoration: underline; margin-bottom: 8pt; }
                    p { margin: 0 0 6pt 0; }
                    ol { margin-top: 4pt; margin-bottom: 8pt; }
                    li { margin-bottom: 4pt; }
                    table.sig-table { width: 100%; border-collapse: collapse; margin-top: 22pt; }
                    table.sig-table td { width: 50%; vertical-align: top; padding: 6pt 10pt 6pt 0; font-family: "Times New Roman", serif; font-size: 12pt; }
                </style>
            </head>
            <body>
                ${el.innerHTML}
            </body>
            </html>
        `;

        const blob = new Blob(['\ufeff', wordDoc], { type: 'application/msword;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const safeTenant = (selectedContract.tenantCompanyName || 'Lease').replace(/[^a-zA-Z0-9_-]/g, '_');
        a.href = url;
        a.download = `${safeTenant}_${selectedContract.contractNumber}_${docTemplate}.doc`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const filteredContracts = contracts.filter(c => {
        if (statusFilter === 'ALL') return true;
        if (statusFilter === 'DUE_ACTION') {
            return c.status === 'Active' && c.daysRemaining <= 90;
        }
        return c.status === statusFilter;
    });

    // DataTable for Contracts
    useEffect(() => {
        if (loading) return;
        const timer = setTimeout(() => {
            if (contractsTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(contractsTableRef.current)) {
                    try { window.$(contractsTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtContractsRef.current = window.$(contractsTableRef.current).DataTable({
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
                        { extend: 'csv', className: 'custom-dt-button', title: 'Lease_Contracts_Report', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Lease_Contracts_Report', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Lease_Contracts_Report', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No lease contracts found.' },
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
                            const cId = window.$(this).attr('data-id');
                            const contract = contractsRef.current.find(item => String(item.id) === String(cId));
                            if (contract) {
                                setSelectedContract(contract);
                                setDocTemplate('FULL_CONTRACT');
                                setShowDetailsModal(true);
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
            if (dtContractsRef.current) {
                try { dtContractsRef.current.destroy(false); dtContractsRef.current = null; } catch(e){}
            }
        };
    }, [contracts, statusFilter, loading]);

    const activeContractsCount = contracts.filter(c => c.status === 'Active').length;
    const expiringSoonCount = contracts.filter(c => c.status === 'Active' && c.daysRemaining <= 15 && c.daysRemaining >= 0).length;
    const dueOrNoticeCount = contracts.filter(c => c.status === 'Active' && c.daysRemaining <= 90).length;
    const totalMonthlyRent = contracts.filter(c => c.status === 'Active').reduce((acc, c) => acc + (parseFloat(c.unitPrice) || 0), 0);

    // Calculate live values for form preview
    const formMonthlyRent = parseFloat(formData.unitPrice) || 0;
    const formAdvanceMonths = parseInt(formData.agreementDetails?.advanceMonths) || 6;
    const formVatPercent = parseFloat(formData.agreementDetails?.vatPercent) || 15;
    const formAdvanceBase = formMonthlyRent * formAdvanceMonths;
    const formAdvanceWithVat = formAdvanceBase * (1 + formVatPercent / 100);

    // Calculate values for selectedContract legal document rendering
    const selAg = getMergedAgreement(selectedContract);
    const selMonthlyRent = parseFloat(selectedContract?.unitPrice) || 0;
    const selRentWords = numberToWords(selMonthlyRent);
    const selAmRentWords = numberToAmharicWords(selMonthlyRent);
    const selAdvanceMonths = parseInt(selAg.advanceMonths) || 6;
    const selAdvanceAmount = selMonthlyRent * selAdvanceMonths;
    const selAmAdvanceWords = numberToAmharicWords(selAdvanceAmount);
    const selTerm = selectedContract?.terminationDetails || terminateForm;

    return (
        <div className="container-fluid p-4" style={{ maxWidth: '1440px' }}>
            {/* Header */}
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                <div>
                    <h2 className="fw-800 mb-1 d-flex align-items-center gap-2">
                        <FileText className="text-primary" size={28} />
                        Lease Contracts & Agreement Generator
                    </h2>
                    <p className="text-muted small mb-0">
                        Fill Ethiopian Lease Contract forms (Articles 1–13), export to Word/PDF, and control Due Date Renewals & Terminations.
                    </p>
                </div>
                <div className="d-flex align-items-center gap-2">
                    <button onClick={fetchAll} className="btn-modern btn-secondary">
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                    <button className="btn-modern btn-primary" onClick={openNewContractModal}>
                        <Plus size={16} /> New Lease Agreement
                    </button>
                </div>
            </div>

            {/* Notification alert */}
            {msg.text && (
                <div className={`alert alert-${msg.type} border-0 shadow-sm d-flex align-items-center gap-2 mb-4`} style={{ borderRadius: '12px' }}>
                    {msg.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    <div style={{ flex: 1 }}>{msg.text}</div>
                </div>
            )}

            {/* Metric KPI Cards */}
            <div className="row g-3 mb-4">
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #10b981' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Active Lease Contracts</div>
                                <div className="h3 fw-800 text-success mb-0 mt-1">{activeContractsCount}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                <CheckCircle size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #f59e0b' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Due / 90-Day Notice Window</div>
                                <div className="h3 fw-800 text-warning mb-0 mt-1">{dueOrNoticeCount}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#fffbeb', color: '#f59e0b' }}>
                                <Clock size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #ef4444' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Expiring in &le; 15 Days</div>
                                <div className="h3 fw-800 text-danger mb-0 mt-1">{expiringSoonCount}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#fef2f2', color: '#ef4444' }}>
                                <AlertTriangle size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #3b82f6' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Total Monthly Rent Value</div>
                                <div className="h3 fw-800 text-primary mb-0 mt-1">ETB {Number(totalMonthlyRent).toLocaleString()}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                <FileText size={24} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Lease Expiry Alert Banner */}
            {expiringSoonCount > 0 && (
                <div 
                    className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 p-3 mb-4 rounded-3 shadow-sm"
                    style={{ 
                        background: 'linear-gradient(135deg, #fff1f2 0%, #fee2e2 100%)', 
                        border: '1px solid #fecaca',
                        borderLeft: '5px solid #ef4444'
                    }}
                >
                    <div className="d-flex align-items-center gap-3">
                        <div className="p-2 rounded-circle" style={{ background: '#fee2e2', color: '#dc2626' }}>
                            <Bell size={24} />
                        </div>
                        <div>
                            <div className="fw-bold text-danger fs-6 d-flex align-items-center gap-2">
                                <AlertTriangle size={16} />
                                <span>Lease Expiry Warning: {expiringSoonCount} Contract{expiringSoonCount > 1 ? 's' : ''} Expiring Within 15 Days!</span>
                            </div>
                            <div className="small text-muted">
                                Contracts nearing due date require immediate action: click <strong>Renew</strong> to generate next term's contract or <strong>Cancel/Vacate</strong> to record property handover.
                            </div>
                        </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                        {statusFilter !== 'DUE_ACTION' && (
                            <button 
                                className="btn btn-sm btn-outline-danger fw-semibold"
                                onClick={() => setStatusFilter('DUE_ACTION')}
                                style={{ borderRadius: '8px' }}
                            >
                                Filter Due Contracts
                            </button>
                        )}
                        <button 
                            className="btn btn-sm btn-danger d-flex align-items-center gap-2 fw-bold shadow-sm"
                            style={{ borderRadius: '8px', padding: '7px 15px', background: '#dc2626', border: 'none' }}
                            disabled={sendingTelegram}
                            onClick={() => handleSendTelegramAlert()}
                            title="Send Telegram notification for all expiring contracts"
                        >
                            <Send size={15} className={sendingTelegram ? 'animate-spin' : ''} />
                            {sendingTelegram ? 'Sending Telegram...' : 'Send Telegram Alert'}
                        </button>
                    </div>
                </div>
            )}

            {/* Contracts Table Card */}
            <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                <div className="card-body p-4">
                    {/* Status Filter */}
                    <div className="d-flex justify-content-end align-items-center gap-2 mb-3">
                        <span className="text-muted small fw-bold">Filter By Status:</span>
                        <select 
                            className="form-select form-select-sm" 
                            style={{ width: '220px', borderRadius: '8px' }}
                            value={statusFilter}
                            onChange={e => setStatusFilter(e.target.value)}
                        >
                            <option value="ALL">All Contracts</option>
                            <option value="DUE_ACTION">Due / Expiring (&le; 90 Days)</option>
                            <option value="Active">Active Only</option>
                            <option value="Renewed">Renewed (Historical)</option>
                            <option value="Terminated">Terminated / Canceled</option>
                            <option value="Draft">Draft Only</option>
                            <option value="Expired">Expired Only</option>
                        </select>
                    </div>

                    <div key={`contracts-dt-${statusFilter}-${filteredContracts.length}`} className="table-responsive">
                        <table ref={contractsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                            <thead>
                                <tr className="text-muted small text-uppercase">
                                    <th>Contract # / Chain</th>
                                    <th>Tenant / Company</th>
                                    <th>Leased Space & Building</th>
                                    <th>Lease Term</th>
                                    <th>Monthly Rent (ETB)</th>
                                    <th>Status</th>
                                    <th>Remaining / Due Control</th>
                                    <th className="no-export">Lifecycle Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredContracts.map(c => {
                                    const days = c.daysRemaining;
                                    const isExpiring = c.status === 'Active' && days <= 30 && days >= 0;
                                    const isNoticeWindow = c.status === 'Active' && days <= 90 && days > 30;
                                    const isPast = c.status === 'Active' && days < 0;

                                    return (
                                        <tr 
                                            key={c.id} 
                                            data-id={c.id}
                                            style={{ cursor: 'pointer', background: (isExpiring || isPast) ? 'rgba(239, 68, 68, 0.04)' : undefined }}
                                            onClick={() => { setSelectedContract(c); setDocTemplate('FULL_CONTRACT'); setShowDetailsModal(true); }}
                                            title="Click to view full 13-Article Lease Agreement, export to Word/PDF, or manage"
                                        >
                                            <td className="fw-bold font-monospace text-primary">
                                                <div>{c.contractNumber}</div>
                                                {c.parentContractNumber && (
                                                    <span className="badge bg-info-subtle text-info border border-info-subtle fw-semibold" style={{ fontSize: '10.5px' }}>
                                                        ↳ Renewed from {c.parentContractNumber}
                                                    </span>
                                                )}
                                                {c.renewedToContractNumber && (
                                                    <span className="badge bg-primary-subtle text-primary border border-primary-subtle fw-semibold" style={{ fontSize: '10.5px' }}>
                                                        → Replaced by {c.renewedToContractNumber}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="fw-bold text-dark">
                                                <div>{c.tenantCompanyName}</div>
                                                <small className="text-muted fw-normal">{c.tenantContactName} ({c.tenantPhone})</small>
                                            </td>
                                            <td>
                                                <div className="d-flex align-items-center gap-1 flex-wrap">
                                                    <span className="fw-semibold text-dark">{c.unitName}</span>
                                                    {c.unitIds && c.unitIds.length > 1 && (
                                                        <span className="badge bg-primary-subtle text-primary border border-primary-subtle" style={{ fontSize: '10px' }}>
                                                            {c.unitIds.length} Units
                                                        </span>
                                                    )}
                                                </div>
                                                <small className="text-muted">
                                                    {c.buildingName}
                                                    {c.agreementDetails?.plotArea ? ` • ${c.agreementDetails.plotArea} m²` : ''}
                                                </small>
                                            </td>
                                            <td className="small text-muted">
                                                <div>From: {new Date(c.startDate).toLocaleDateString()}</div>
                                                <div>To: {new Date(c.endDate).toLocaleDateString()}</div>
                                            </td>
                                            <td className="fw-bold text-dark">
                                                ETB {Number(c.unitPrice).toLocaleString()}
                                            </td>
                                            <td>
                                                <span className={`badge ${
                                                    c.status === 'Active' ? 'bg-success' : 
                                                    c.status === 'Renewed' ? 'bg-primary' :
                                                    c.status === 'Draft' ? 'bg-warning text-dark' : 
                                                    c.status === 'Terminated' ? 'bg-danger' : 'bg-secondary'
                                                }`}>
                                                    {c.status}
                                                </span>
                                            </td>
                                            <td>
                                                {c.status === 'Active' ? (
                                                    isPast ? (
                                                        <span className="badge bg-danger text-white px-2 py-1 fw-bold d-inline-flex align-items-center gap-1">
                                                            <AlertCircle size={12} /> Due Date Passed ({Math.abs(days)}d overdue)
                                                        </span>
                                                    ) : isExpiring ? (
                                                        <div className="d-flex align-items-center gap-2">
                                                            <span className="badge bg-danger-subtle text-danger border border-danger-subtle px-2 py-1 fw-bold d-inline-flex align-items-center gap-1">
                                                                <AlertTriangle size={12} /> {days} days left
                                                            </span>
                                                            <button 
                                                                className="btn btn-xs btn-outline-danger p-1"
                                                                style={{ borderRadius: '6px', lineHeight: 1 }}
                                                                title="Send Telegram alert for this contract"
                                                                disabled={sendingTelegram}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleSendTelegramAlert(c.id);
                                                                }}
                                                            >
                                                                <Send size={12} />
                                                            </button>
                                                        </div>
                                                    ) : isNoticeWindow ? (
                                                        <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1 fw-semibold d-inline-flex align-items-center gap-1">
                                                            <Clock size={12} /> {days} days left (3-Mo Notice)
                                                        </span>
                                                    ) : (
                                                        <span className="badge bg-success-subtle text-success border px-2 py-1">
                                                            {days} days left
                                                        </span>
                                                    )
                                                ) : c.status === 'Renewed' ? (
                                                    <span className="text-primary small fw-semibold">Renewed → {c.renewedToContractNumber || 'New Term'}</span>
                                                ) : c.status === 'Terminated' ? (
                                                    <span className="text-danger small fw-semibold">
                                                        Vacated {c.terminationDetails?.vacateDate || ''}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted small">—</span>
                                                )}
                                            </td>
                                            <td className="no-export" onClick={e => e.stopPropagation()}>
                                                <div className="d-flex align-items-center gap-2 flex-wrap">
                                                    <button
                                                        className="btn-modern btn-secondary"
                                                        style={{ padding: '5px 10px', fontSize: '12px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                        onClick={() => {
                                                            setSelectedContract(c);
                                                            setDocTemplate('AMHARIC_CONTRACT');
                                                            setShowDetailsModal(true);
                                                        }}
                                                        title="Open Amharic Lease Contract (የቤት ኪራይ ውል)"
                                                    >
                                                        <Globe size={13} style={{ color: '#2563eb' }} /> የአማርኛ ውል
                                                    </button>
                                                    <button
                                                        className="btn-modern btn-secondary"
                                                        style={{ padding: '5px 10px', fontSize: '12px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                        onClick={() => {
                                                            setSelectedContract(c);
                                                            setDocTemplate('FULL_CONTRACT');
                                                            setShowDetailsModal(true);
                                                        }}
                                                        title="Open English Agreement & Export Word / PDF"
                                                    >
                                                        <FileText size={13} style={{ color: '#475569' }} /> English
                                                    </button>
                                                    {c.status !== 'Renewed' && c.status !== 'Terminated' && (
                                                        <>
                                                            <button
                                                                className="btn-modern btn-secondary"
                                                                style={{ padding: '5px 10px', fontSize: '12px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                                onClick={(e) => openRenewWorkflow(c, e)}
                                                                title="Renew Lease Contract for Next Period"
                                                            >
                                                                <Repeat size={13} style={{ color: '#059669' }} /> Renew
                                                            </button>
                                                            <button
                                                                className="btn-modern btn-secondary"
                                                                style={{ padding: '5px 10px', fontSize: '12px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                                onClick={(e) => openTerminateWorkflow(c, e)}
                                                                title="Cancel / Terminate Contract & Record Evacuation Checklist"
                                                            >
                                                                <Ban size={13} style={{ color: '#b45309' }} /> Cancel
                                                            </button>
                                                        </>
                                                    )}
                                                    {c.status === 'Terminated' && (
                                                        <button
                                                            className="btn-modern btn-secondary"
                                                            style={{ padding: '5px 10px', fontSize: '12px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                            onClick={() => {
                                                                setSelectedContract(c);
                                                                setDocTemplate('TERMINATION_CLEARANCE');
                                                                setShowDetailsModal(true);
                                                            }}
                                                        >
                                                            <CheckSquare size={13} style={{ color: '#059669' }} /> Handover Form
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* ===================================================================
                MODAL 1: CREATE / EDIT FULL LEASE CONTRACT & AGREEMENT FORM
            ==================================================================== */}
            {showModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '860px', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">
                                {formData.id ? `Edit Lease Contract ${formData.contractNumber || ''}` : 'Create & Fill Lease Contract Form'}
                            </h5>
                            <button className="close-btn-premium" onClick={() => setShowModal(false)}>✕</button>
                        </div>

                        {/* Form Section Tabs */}
                        <div className="d-flex flex-wrap gap-2 px-4 pt-3 border-bottom" style={{ background: '#f8fafc' }}>
                            <button
                                type="button"
                                className={`btn btn-sm fw-bold pb-2 ${formTab === 'CORE' ? 'btn-primary' : 'btn-light text-secondary'}`}
                                style={{ borderRadius: '8px 8px 0 0' }}
                                onClick={() => setFormTab('CORE')}
                            >
                                1. Core Lease & Rent
                            </button>
                            <button
                                type="button"
                                className={`btn btn-sm fw-bold pb-2 ${formTab === 'LESSEE_PROPERTY' ? 'btn-primary' : 'btn-light text-secondary'}`}
                                style={{ borderRadius: '8px 8px 0 0' }}
                                onClick={() => setFormTab('LESSEE_PROPERTY')}
                            >
                                2. English Lessee & Property
                            </button>
                            <button
                                type="button"
                                className={`btn btn-sm fw-bold pb-2 ${formTab === 'LESSOR_WITNESS' ? 'btn-primary' : 'btn-light text-secondary'}`}
                                style={{ borderRadius: '8px 8px 0 0' }}
                                onClick={() => setFormTab('LESSOR_WITNESS')}
                            >
                                3. English Lessor & Witnesses
                            </button>
                            <button
                                type="button"
                                className={`btn btn-sm fw-bold pb-2 d-inline-flex align-items-center gap-1 ${formTab === 'AMHARIC_FIELDS' ? 'btn-primary' : 'btn-light text-secondary'}`}
                                style={{ borderRadius: '8px 8px 0 0' }}
                                onClick={() => setFormTab('AMHARIC_FIELDS')}
                            >
                                <Globe size={14} /> 4. የአማርኛ ውል ዝርዝር (Amharic Fields)
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="modern-form p-4" style={{ overflowY: 'auto', flex: 1 }}>
                            {formTab === 'CORE' && (
                                <div className="row g-3">
                                    <div className="col-md-6">
                                        <div className="form-group">
                                            <label className="form-label">Select Tenant (Lessee) *</label>
                                            <SearchableSelect 
                                                options={tenants.map(t => ({
                                                    value: t.id,
                                                    label: t.companyNameAm ? `${t.companyName} (${t.companyNameAm})` : t.companyName,
                                                    sublabel: `${t.contactName ? t.contactName + (t.contactNameAm ? ' / ' + t.contactNameAm : '') + ' • ' : ''}${t.contactPhone || ''}`,
                                                    badge: t.tin ? `TIN: ${t.tin}` : undefined,
                                                    badgeClass: 'bg-light text-secondary border',
                                                    searchTerms: `${t.companyName} ${t.companyNameAm || ''} ${t.contactName || ''} ${t.contactNameAm || ''} ${t.contactPhone || ''} ${t.tin || ''}`
                                                }))}
                                                value={formData.tenantId}
                                                onChange={val => handleTenantSelect(val)}
                                                placeholder="Search & select tenant (English or Amharic)..."
                                                required
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-6">
                                        <div className="form-group">
                                            <div className="d-flex justify-content-between align-items-center mb-1">
                                                <label className="form-label mb-0">
                                                    Select Unit Space(s) *
                                                    {Array.isArray(formData.unitIds) && formData.unitIds.length > 0 && (
                                                        <span className="badge bg-primary ms-2" style={{ fontSize: '11px' }}>
                                                            {formData.unitIds.length} {formData.unitIds.length === 1 ? 'Unit' : 'Units'} Selected
                                                        </span>
                                                    )}
                                                </label>
                                                {Array.isArray(formData.unitIds) && formData.unitIds.length > 1 && (
                                                    <button
                                                        type="button"
                                                        className="btn btn-link btn-sm text-danger p-0 text-decoration-none"
                                                        style={{ fontSize: '11.5px' }}
                                                        onClick={() => applySelectedUnits([])}
                                                    >
                                                        Clear All
                                                    </button>
                                                )}
                                            </div>
                                            <SearchableSelect 
                                                options={units
                                                    .filter(u => {
                                                        const selectedArr = Array.isArray(formData.unitIds) ? formData.unitIds.map(Number) : [Number(formData.unitId)];
                                                        const isAlreadyPicked = selectedArr.includes(Number(u.id));
                                                        return (!u.isArchived || isAlreadyPicked) && !isAlreadyPicked;
                                                    })
                                                    .map(u => ({
                                                        value: u.id,
                                                        label: `${u.buildingName} - ${u.name}`,
                                                        sublabel: `${u.size ? u.size + ' m² • ' : ''}ETB ${Number(u.price || 0).toLocaleString()}/mo`,
                                                        badge: u.isArchived ? 'Archived' : u.status,
                                                        badgeClass: u.isArchived ? 'bg-secondary text-white' : u.status === 'Occupied' ? 'bg-success text-white' : 'bg-warning text-dark',
                                                        searchTerms: `${u.name} ${u.buildingName} ${u.unitTypeName || ''}`
                                                    }))}
                                                value=""
                                                onChange={val => handleUnitSelect(val)}
                                                placeholder={
                                                    Array.isArray(formData.unitIds) && formData.unitIds.length > 0
                                                        ? `+ Add another unit to this lease (${formData.unitIds.length} selected)...`
                                                        : 'Search & select unit space (can select multiple)...'
                                                }
                                                required={!formData.unitId && (!formData.unitIds || formData.unitIds.length === 0)}
                                            />

                                            {/* Selected Multi-Unit Chips & Auto-Calculated Summary */}
                                            {Array.isArray(formData.unitIds) && formData.unitIds.length > 0 && (
                                                <div className="mt-2 p-2 rounded border" style={{ background: '#f8fafc' }}>
                                                    <div className="d-flex flex-wrap gap-1 mb-1">
                                                        {formData.unitIds.map(uId => {
                                                            const uObj = units.find(u => Number(u.id) === Number(uId));
                                                            if (!uObj) return null;
                                                            return (
                                                                <span
                                                                    key={uId}
                                                                    className="badge bg-white text-dark border d-inline-flex align-items-center gap-1 px-2 py-1 shadow-xs"
                                                                    style={{ fontSize: '12px', fontWeight: 600 }}
                                                                >
                                                                    <Building2 size={12} className="text-primary" />
                                                                    <span>{uObj.name}</span>
                                                                    {uObj.size ? <span className="text-muted fw-normal">({uObj.size}m²)</span> : null}
                                                                    <button
                                                                        type="button"
                                                                        className="btn-close ms-1"
                                                                        style={{ fontSize: '8px' }}
                                                                        title={`Remove ${uObj.name}`}
                                                                        onClick={() => handleRemoveUnitFromSelection(uId)}
                                                                    />
                                                                </span>
                                                            );
                                                        })}
                                                    </div>
                                                    <div className="text-muted" style={{ fontSize: '11.5px' }}>
                                                        <strong>Rooms:</strong> {formData.agreementDetails?.roomNumbers || '—'} &nbsp;|&nbsp;
                                                        <strong>Total Area:</strong> {formData.agreementDetails?.plotArea || '0'} m²
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Start / Effective Date *</label>
                                            <input 
                                                type="date" 
                                                className="modern-input" 
                                                value={formData.startDate ? formData.startDate.slice(0, 10) : ''} 
                                                onChange={e => handleStartDateChange(e.target.value)} 
                                                required 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Ending / Expiry Date *</label>
                                            <input 
                                                type="date" 
                                                className="modern-input" 
                                                value={formData.endDate ? formData.endDate.slice(0, 10) : ''} 
                                                onChange={e => setFormData({ ...formData, endDate: e.target.value })} 
                                                required 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Duration Text (Art. 13)</label>
                                            <input 
                                                type="text" 
                                                className="modern-input" 
                                                value={formData.agreementDetails?.durationText || 'One year'} 
                                                onChange={e => updateAgreementField('durationText', e.target.value)} 
                                                placeholder="One year" 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Monthly Rent (Birr, excl. VAT) *</label>
                                            <input 
                                                type="number" 
                                                step="0.01" 
                                                className="modern-input" 
                                                value={formData.unitPrice || ''} 
                                                onChange={e => setFormData({ ...formData, unitPrice: e.target.value })} 
                                                required 
                                                placeholder="e.g. 221478" 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Advance Payment Period (Months)</label>
                                            <input 
                                                type="number" 
                                                className="modern-input" 
                                                value={formData.agreementDetails?.advanceMonths ?? 6} 
                                                onChange={e => updateAgreementField('advanceMonths', e.target.value)} 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">VAT Rate (%)</label>
                                            <input 
                                                type="number" 
                                                step="0.1" 
                                                className="modern-input" 
                                                value={formData.agreementDetails?.vatPercent ?? 15} 
                                                onChange={e => updateAgreementField('vatPercent', e.target.value)} 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Payment Deadline (Days, Art. 2.6)</label>
                                            <input 
                                                type="number" 
                                                className="modern-input" 
                                                value={formData.agreementDetails?.paymentGraceDays ?? 5} 
                                                onChange={e => updateAgreementField('paymentGraceDays', e.target.value)} 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Prior Notice Period (Months, Art. 12/13)</label>
                                            <input 
                                                type="number" 
                                                className="modern-input" 
                                                value={formData.agreementDetails?.noticePeriodMonths ?? 3} 
                                                onChange={e => updateAgreementField('noticePeriodMonths', e.target.value)} 
                                            />
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <div className="form-group">
                                            <label className="form-label">Contract Status</label>
                                            <select 
                                                className="modern-input" 
                                                value={formData.status} 
                                                onChange={e => setFormData({ ...formData, status: e.target.value })}
                                            >
                                                <option value="Active">Active</option>
                                                <option value="Draft">Draft</option>
                                                <option value="Renewed">Renewed</option>
                                                <option value="Terminated">Terminated</option>
                                                <option value="Expired">Expired</option>
                                            </select>
                                        </div>
                                    </div>

                                    {/* Auto-calculated Article 2 Summary Box (English & Amharic) */}
                                    <div className="col-12">
                                        <div className="p-3 rounded-3" style={{ background: '#eff6ff', border: '1px dashed #3b82f6', fontSize: '13px' }}>
                                            <div className="fw-bold text-primary mb-1">✨ Auto-Calculated Rent in Words (English & Amharic):</div>
                                            <div>• <strong>Monthly Rent (English):</strong> <em>"Birr {numberToWords(formMonthlyRent)}"</em> (+ {formVatPercent}% VAT)</div>
                                            <div>• <strong>የወር ኪራይ በፊደል (Amharic):</strong> <em>"ብር {numberToAmharicWords(formMonthlyRent)}"</em> (+ {formVatPercent}% ተ.እ.ታ)</div>
                                            <div>• <strong>{formAdvanceMonths}-Month Advance (English):</strong> <strong>Birr {formAdvanceBase.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> (<em>{numberToWords(formAdvanceBase)}</em>)</div>
                                            <div>• <strong>የ{formAdvanceMonths} ወራት ቅድሚያ ክፍያ (Amharic):</strong> <strong>ብር {formAdvanceBase.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> (<em>ብር {numberToAmharicWords(formAdvanceBase)}</em>)</div>
                                            <div>• <strong>Total {formAdvanceMonths}-Month Advance Incl. {formVatPercent}% VAT:</strong> Birr {formAdvanceWithVat.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {formTab === 'LESSEE_PROPERTY' && (
                                <div className="row g-3">
                                    <div className="col-md-6">
                                        <label className="form-label">Lessee General Manager Name</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeGM || ''} onChange={e => updateAgreementField('lesseeGM', e.target.value)} placeholder="e.g. Ato Nebiyu Krishina Morty" />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">Lessee GM Nationality</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeNationality || ''} onChange={e => updateAgreementField('lesseeNationality', e.target.value)} placeholder="Ethiopian" />
                                    </div>
                                    <div className="col-md-12">
                                        <label className="form-label">Lessee Full Address (City, Sub City, Kebele, House No.)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeAddress || ''} onChange={e => updateAgreementField('lesseeAddress', e.target.value)} placeholder="Addis Ababa Sub City Arada Kebele 09 House No 979" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Lessee Office Tel. No.</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeTel || ''} onChange={e => updateAgreementField('lesseeTel', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Lessee Mobile Tel. No.</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeMobile || ''} onChange={e => updateAgreementField('lesseeMobile', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Lessee Email</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeEmail || ''} onChange={e => updateAgreementField('lesseeEmail', e.target.value)} />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">Working Place</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeWorkingPlace || ''} onChange={e => updateAgreementField('lesseeWorkingPlace', e.target.value)} />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">Nature of Work / Business</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lesseeNatureOfWork || ''} onChange={e => updateAgreementField('lesseeNatureOfWork', e.target.value)} placeholder="Manufacturing of Steel product" />
                                    </div>

                                    <hr className="my-2" />
                                    <div className="col-md-4">
                                        <label className="form-label">Floor Number (Art. 1)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.floorNumber || ''} onChange={e => updateAgreementField('floorNumber', e.target.value)} placeholder="e.g. 2nd floor" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Room Number(s) (Art. 1 & 2)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.roomNumbers || ''} onChange={e => updateAgreementField('roomNumbers', e.target.value)} placeholder="e.g. 2474/201 - 2474/207" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Purpose of Use (Art. 3)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.purposeOfUse || ''} onChange={e => updateAgreementField('purposeOfUse', e.target.value)} placeholder="office purpose only" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Unique Parcel ID (UPI No.)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.upiNumber || ''} onChange={e => updateAgreementField('upiNumber', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Plot Area (Sq. Meter)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.plotArea || ''} onChange={e => updateAgreementField('plotArea', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Building House No.</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.buildingHouseNo || ''} onChange={e => updateAgreementField('buildingHouseNo', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Former Woreda / Kebele</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.formerWoredaKebele || ''} onChange={e => updateAgreementField('formerWoredaKebele', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Current Sub City & Woreda</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.currentSubCityWoreda || ''} onChange={e => updateAgreementField('currentSubCityWoreda', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Title Deed Date of Issuance</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.titleDeedDate || ''} onChange={e => updateAgreementField('titleDeedDate', e.target.value)} />
                                    </div>
                                </div>
                            )}

                            {formTab === 'LESSOR_WITNESS' && (
                                <div className="row g-3">
                                    <div className="col-md-6">
                                        <label className="form-label">Lessor Company Name</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorCompany || ''} onChange={e => updateAgreementField('lessorCompany', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Lessor General Manager</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorGM || ''} onChange={e => updateAgreementField('lessorGM', e.target.value)} />
                                    </div>
                                    <div className="col-md-2">
                                        <label className="form-label">Nationality</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorGMNationality || ''} onChange={e => updateAgreementField('lessorGMNationality', e.target.value)} />
                                    </div>
                                    <div className="col-md-8">
                                        <label className="form-label">Lessor Address</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorAddress || ''} onChange={e => updateAgreementField('lessorAddress', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Lessor Tel. No.</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorTel || ''} onChange={e => updateAgreementField('lessorTel', e.target.value)} />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">Lessor Representative Name</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorRep || ''} onChange={e => updateAgreementField('lessorRep', e.target.value)} />
                                    </div>
                                    <div className="col-md-3">
                                        <label className="form-label">Power of Attorney No.</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorPoaNo || ''} onChange={e => updateAgreementField('lessorPoaNo', e.target.value)} />
                                    </div>
                                    <div className="col-md-3">
                                        <label className="form-label">POA Date of Issue</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorPoaDate || ''} onChange={e => updateAgreementField('lessorPoaDate', e.target.value)} />
                                    </div>
                                    <div className="col-md-8">
                                        <label className="form-label">Representative Address</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorRepAddress || ''} onChange={e => updateAgreementField('lessorRepAddress', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">Representative Tel.</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.lessorRepTel || ''} onChange={e => updateAgreementField('lessorRepTel', e.target.value)} />
                                    </div>
                                    <hr className="my-2" />
                                    <div className="col-md-6">
                                        <label className="form-label">Contract Top Date</label>
                                        <input type="date" className="modern-input" value={formData.agreementDetails?.contractDate || ''} onChange={e => updateAgreementField('contractDate', e.target.value)} />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">Signing Date Display (Bottom of Art. 13)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.signingDateDisplay || ''} onChange={e => updateAgreementField('signingDateDisplay', e.target.value)} placeholder="14 / 5 / 2025" />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">Witness 1 Name</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.witness1 || ''} onChange={e => updateAgreementField('witness1', e.target.value)} />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">Witness 2 Name</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.witness2 || ''} onChange={e => updateAgreementField('witness2', e.target.value)} />
                                    </div>
                                </div>
                            )}

                            {formTab === 'AMHARIC_FIELDS' && (
                                <div className="row g-3">
                                    <div className="col-12">
                                        <div className="p-2 rounded bg-light border small text-secondary">
                                            🇪🇹 እነዚህ መረጃዎች ለ<strong>አማርኛው የቤት ኪራይ ውል (አንቀጽ 1–14)</strong> የሚውሉ ናቸው፡፡ የወር ኪራይ እና የ6 ወር ቅድሚያ ክፍያ በአማርኛ ፊደል በራሱ ይሰላል፡፡
                                        </div>
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">የውል ቀን (በኢትዮጵያ አቆጣጠር)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amContractDateText || ''} onChange={e => updateAgreementField('amContractDateText', e.target.value)} placeholder={toEthiopianDateString(formData.agreementDetails?.contractDate)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">ውሉ የሚጀምርበት ቀን (በኢትዮጵያ አቆጣጠር)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amStartDateEth || ''} onChange={e => updateAgreementField('amStartDateEth', e.target.value)} placeholder={toEthiopianDateString(formData.startDate)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">ውሉ የሚያበቃበት ቀን (በኢትዮጵያ አቆጣጠር)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amEndDateEth || ''} onChange={e => updateAgreementField('amEndDateEth', e.target.value)} placeholder={toEthiopianDateString(formData.endDate)} />
                                    </div>

                                    <div className="col-md-12">
                                        <label className="form-label">ተከራይ ስም እና የስራ ኃላፊነት (በአማርኛ)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeNameAndTitle || ''} onChange={e => updateAgreementField('amLesseeNameAndTitle', e.target.value)} placeholder="ምሳሌ፡ አቶ በለጠ ብርሃኑ እድሪስ የስኬል የአርክቴክቸር የማማከር አገልግሎት ስራ አስኪያጅ" />
                                    </div>
                                    <div className="col-md-8">
                                        <label className="form-label">ተከራይ አድራሻ (በአማርኛ)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeAddress || ''} onChange={e => updateAgreementField('amLesseeAddress', e.target.value)} placeholder="አዲስ አበባ ቂርቆስ ክ/ከተማ ወረዳ 03 የቤት ቁጥር አዲስ" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">ተከራይ ስልክ ቁጥር</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeTel || ''} onChange={e => updateAgreementField('amLesseeTel', e.target.value)} />
                                    </div>

                                    <div className="col-md-5">
                                        <label className="form-label">የተከራይ ወኪል ስም (ካለ)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeRepName || ''} onChange={e => updateAgreementField('amLesseeRepName', e.target.value)} placeholder="ምሳሌ፡ ወ/ሮ መሰሉ አየለ መኮንን" />
                                    </div>
                                    <div className="col-md-3">
                                        <label className="form-label">የተከራይ ወኪል ዜግነት</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeRepNationality || ''} onChange={e => updateAgreementField('amLesseeRepNationality', e.target.value)} placeholder="ኢትዮጵያዊት" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">የተከራይ ወኪል ስልክ</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeRepTel || ''} onChange={e => updateAgreementField('amLesseeRepTel', e.target.value)} />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">የተከራይ የውክልና ቁጥር</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeRepPoaNo || ''} onChange={e => updateAgreementField('amLesseeRepPoaNo', e.target.value)} placeholder="ምሳሌ፡ ቅ12/ 0025686/1/2018" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">ውክልና የተሰጠበት ቀን</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeRepPoaDate || ''} onChange={e => updateAgreementField('amLesseeRepPoaDate', e.target.value)} placeholder="ምሳሌ፡ 17/02/2015" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">የተከራይ ወኪል አድራሻ</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLesseeRepAddress || ''} onChange={e => updateAgreementField('amLesseeRepAddress', e.target.value)} placeholder="አዲስ አበባ የካ ክ/ከተማ ወረዳ 08 የቤት ቁ. 905" />
                                    </div>

                                    <hr className="my-2" />
                                    <div className="col-md-4">
                                        <label className="form-label">ወለል (በአማርኛ - አንቀጽ 1 እና 2)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amFloorNumber || ''} onChange={e => updateAgreementField('amFloorNumber', e.target.value)} placeholder="1ኛ ወለል" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">የክፍሉ አገልግሎት (አንቀጽ 3)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amPurposeOfUse || ''} onChange={e => updateAgreementField('amPurposeOfUse', e.target.value)} placeholder="ለቢሮ አገልግሎት ብቻ" />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label">የውሉ ቆይታ ጊዜ (አንቀጽ 14)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amDurationText || ''} onChange={e => updateAgreementField('amDurationText', e.target.value)} placeholder="የአንድ አመት" />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">አከራይ ድርጅት ስም (በአማርኛ)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLessorCompany || ''} onChange={e => updateAgreementField('amLessorCompany', e.target.value)} />
                                    </div>
                                    <div className="col-md-3">
                                        <label className="form-label">አከራይ ዋና ሥራ አስኪያጅ</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLessorGM || ''} onChange={e => updateAgreementField('amLessorGM', e.target.value)} />
                                    </div>
                                    <div className="col-md-3">
                                        <label className="form-label">አከራይ ወኪል ስም</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amLessorRep || ''} onChange={e => updateAgreementField('amLessorRep', e.target.value)} />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">እማኝ 1 (በአማርኛ)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amWitness1 || ''} onChange={e => updateAgreementField('amWitness1', e.target.value)} />
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label">እማኝ 2 (በአማርኛ)</label>
                                        <input type="text" className="modern-input" value={formData.agreementDetails?.amWitness2 || ''} onChange={e => updateAgreementField('amWitness2', e.target.value)} />
                                    </div>
                                </div>
                            )}

                            <div className="d-flex justify-content-between align-items-center mt-4 pt-3 border-top">
                                <div className="d-flex gap-2">
                                    {formTab !== 'CORE' && (
                                        <button type="button" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1" onClick={() => setFormTab(formTab === 'AMHARIC_FIELDS' ? 'LESSOR_WITNESS' : formTab === 'LESSOR_WITNESS' ? 'LESSEE_PROPERTY' : 'CORE')}>
                                            <ChevronLeft size={14} /> Previous Tab
                                        </button>
                                    )}
                                    {formTab !== 'AMHARIC_FIELDS' && (
                                        <button type="button" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1" onClick={() => setFormTab(formTab === 'CORE' ? 'LESSEE_PROPERTY' : formTab === 'LESSEE_PROPERTY' ? 'LESSOR_WITNESS' : 'AMHARIC_FIELDS')}>
                                            Next Tab <ChevronRight size={14} />
                                        </button>
                                    )}
                                </div>
                                <div className="d-flex gap-2">
                                    <button type="button" className="btn-modern btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                                    <button type="submit" className="btn-modern btn-primary d-inline-flex align-items-center gap-1">
                                        <Check size={15} /> Save Lease Contract
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ===================================================================
                MODAL 2: VIEW & EXPORT LEGAL AGREEMENT (WORD .DOC & PDF)
            ==================================================================== */}
            {showDetailsModal && selectedContract && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowDetailsModal(false); }}>
                    <div className="modal-content print-area" style={{ maxWidth: '940px', background: '#fff', padding: 0, borderRadius: '16px', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
                        {/* Header Actions - Non-printing (System Standard Style) */}
                        <div className="no-print d-flex flex-wrap justify-content-between align-items-center gap-2 p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowDetailsModal(false); 
                                        openEditContractModal(selectedContract);
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                </button>

                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowDetailsModal(false); 
                                        handleDelete(selectedContract.id); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                </button>

                                {selectedContract.status !== 'Renewed' && selectedContract.status !== 'Terminated' && (
                                    <>
                                        <button 
                                            className="btn-modern btn-secondary" 
                                            onClick={() => openRenewWorkflow(selectedContract)} 
                                            style={{ padding: '6px 14px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                        >
                                            <Repeat size={14} style={{ color: '#059669' }} /> Renew Lease
                                        </button>
                                        <button 
                                            className="btn-modern btn-secondary" 
                                            onClick={() => openTerminateWorkflow(selectedContract)} 
                                            style={{ padding: '6px 14px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                        >
                                            <Ban size={14} style={{ color: '#b45309' }} /> Cancel / Vacate
                                        </button>
                                    </>
                                )}

                                <div className="d-flex align-items-center gap-1 ps-1" style={{ borderLeft: '1px solid #cbd5e1' }}>
                                    <FileText size={15} className="text-primary ms-1" />
                                    <select
                                        className="form-select form-select-sm fw-semibold text-dark"
                                        style={{ width: '250px', height: '34px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: 'white', fontSize: '12.5px' }}
                                        value={docTemplate}
                                        onChange={e => setDocTemplate(e.target.value)}
                                        title="Switch Contract Template"
                                    >
                                        <option value="AMHARIC_CONTRACT">1. የቤት ኪራይ ውል (Amharic Contract)</option>
                                        <option value="AMHARIC_RENEWAL">2. የውል እድሳት (Amharic Renewal)</option>
                                        <option value="AMHARIC_CLEARANCE">3. የውል ማቋረጫ ክሊራንስ (Amharic Clearance)</option>
                                        <option value="FULL_CONTRACT">4. English Contract of Lease (Art. 1–13)</option>
                                        <option value="RENEWAL_ADDENDUM">5. English Lease Renewal Addendum</option>
                                        <option value="EXPIRY_NOTICE">6. 90-Day Expiry / Inquiry Notice</option>
                                        <option value="TERMINATION_CLEARANCE">7. English Termination Clearance Form</option>
                                        <option value="SUMMARY_CARD">8. Quick Contract Summary Sheet</option>
                                    </select>
                                </div>

                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={handleExportWord} 
                                    style={{ padding: '6px 14px', background: 'white', color: '#1e3a8a', border: '1px solid #bfdbfe', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Download size={14} style={{ color: '#2563eb' }} /> Save Word (.doc)
                                </button>

                                <button 
                                    className="btn-modern btn-primary" 
                                    onClick={() => printElement('contract-print-area')} 
                                    style={{ padding: '6px 14px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Printer size={14} /> Print / PDF
                                </button>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px 8px' }} onClick={() => setShowDetailsModal(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        {/* Printable Legal Document Area */}
                        <div
                            id="contract-print-area"
                            className="p-5"
                            style={{
                                background: '#fff',
                                color: '#000',
                                fontFamily: docTemplate === 'SUMMARY_CARD' ? 'Inter, sans-serif' : '"Nyala", "Abyssinica SIL", "Ebrima", "Times New Roman", Times, serif',
                                fontSize: docTemplate === 'SUMMARY_CARD' ? '14px' : '12pt',
                                lineHeight: 1.55,
                                textAlign: docTemplate === 'SUMMARY_CARD' ? 'left' : 'justify',
                                overflowY: 'auto',
                                flex: 1
                            }}
                        >
                            {/* ===============================================================
                                TEMPLATE A: FULL 14-ARTICLE AMHARIC CONTRACT OF LEASE (የቤት ኪራይ ውል)
                            ================================================================ */}
                            {docTemplate === 'AMHARIC_CONTRACT' && (
                                <div>
                                    <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '8px' }}>
                                        {selAg.amContractDateText || toEthiopianDateString(selAg.contractDate)}
                                    </div>
                                    <h1 className="doc-title" style={{ textAlign: 'center', fontSize: '15pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '16px' }}>
                                        የቤት ኪራይ ውል
                                    </h1>

                                    <div style={{ marginBottom: '12px' }}>
                                        <p className="mb-1"><strong>አከራይ፡-</strong> {selAg.amLessorCompany} (ከዚህ በኋላ አከራይ ተብሎ በሚጠራው)</p>
                                        <p className="mb-1"><strong>ዋና ሥራ አስኪያጅ ፡-</strong> {selAg.amLessorGM} &nbsp;&nbsp; <strong>ዜግነት ፡-</strong> {selAg.amLessorGMNationality}</p>
                                        <p className="mb-1"><strong>አድራሻ ፡-</strong> {selAg.amLessorAddress} &nbsp;&nbsp; <strong>ስ.ቁ.</strong> {selAg.amLessorTel}</p>
                                        <p className="mb-1"><strong>ወኪል ፡-</strong> {selAg.amLessorRep} &nbsp;&nbsp; <strong>ዜግነት ፡-</strong> {selAg.amLessorRepNationality}</p>
                                        <p className="mb-1"><strong>የውክልና ቁጥር</strong> {selAg.amLessorPoaNo} &nbsp;&nbsp; <strong>የተሰጠበት ቀን</strong> {selAg.amLessorPoaDate}</p>
                                        <p className="mb-1"><strong>አድራሻ ፡-</strong> {selAg.amLessorRepAddress} &nbsp;&nbsp; <strong>ስ.ቁ.</strong> {selAg.amLessorRepTel}</p>
                                    </div>

                                    <p style={{ textAlign: 'center', fontWeight: 'bold', margin: '8px 0' }}>እና</p>

                                    <div style={{ marginBottom: '14px' }}>
                                        <p className="mb-1">
                                            <strong>ተከራይ፡-</strong> {selAg.amLesseeNameAndTitle || `${selectedContract.tenantContactName} የ${selectedContract.tenantCompanyName} ስራ አስኪያጅ`} (ከዚህ በኋላ ተከራይ ተብሎ በሚጠራው)
                                        </p>
                                        <p className="mb-1">
                                            <strong>አድራሻ፡-</strong> {selAg.amLesseeAddress} &nbsp;&nbsp; <strong>ስ.ቁ.</strong> {selAg.amLesseeTel || selectedContract.tenantPhone}
                                        </p>
                                        {selAg.amLesseeRepName && (
                                            <>
                                                <p className="mb-1">
                                                    <strong>ወኪል ፡-</strong> {selAg.amLesseeRepName} &nbsp;&nbsp; <strong>ዜግነት ፡-</strong> {selAg.amLesseeRepNationality}
                                                </p>
                                                {(selAg.amLesseeRepPoaNo || selAg.amLesseeRepPoaDate) && (
                                                    <p className="mb-1">
                                                        <strong>የውክልና ቁጥር</strong> {selAg.amLesseeRepPoaNo || '—'} &nbsp;&nbsp; <strong>የተሰጠበት ቀን</strong> {selAg.amLesseeRepPoaDate || '—'}
                                                    </p>
                                                )}
                                                {(selAg.amLesseeRepAddress || selAg.amLesseeRepTel) && (
                                                    <p className="mb-1">
                                                        <strong>አድራሻ ፡-</strong> {selAg.amLesseeRepAddress || '—'} &nbsp;&nbsp; <strong>ስ.ቁ.</strong> {selAg.amLesseeRepTel || '—'}
                                                    </p>
                                                )}
                                            </>
                                        )}
                                    </div>

                                    <p className="mb-3">መካከል ይህ የቤት ኪራይ ውል ተፈርሟል፡፡</p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አንድ</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የተከራየው ክፍል</h3>
                                    <p>
                                        አከራይ በአዲስ አበባ ከተማ {selAg.amFormerAddress} {selAg.amCurrentAddress} የይዞታ ልዩ መለያ ቁጥር {selAg.upiNumber} የተሰጠበት ቀን {selAg.amTitleDeedDate} የቦታ ስፋት {selAg.plotArea} ካሬ ሜትር የቤት ቁጥር {selAg.buildingHouseNo} ከሆነው {selAg.amBuildingFloors} ውስጥ በህንፃው <strong>{selAg.amFloorNumber}</strong> ላይ የሚገኘውን የቢሮ ቁጥር <strong>{selAg.roomNumbers || selectedContract.unitName}</strong> የሆነውን ክፍል በዚህ ውል መሰረት ለተከራይ አከራይቷል፡፡
                                    </p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ ሁለት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የኪራይ እና ሌሎች ክፍያዎች አከፋፈል</h3>
                                    <ol>
                                        <li>አከራይ ለተከራይ ያከራየው ክፍል በህንጻው {selAg.amFloorNumber} ላይ የሚገኘውን የቢሮ ቁጥር <strong>{selAg.roomNumbers || selectedContract.unitName}</strong> የሆነውን ክፍል ሲሆን ተከራይ ለዚህ ክፍል <strong>ብር {selMonthlyRent.toLocaleString(undefined, { minimumFractionDigits: 2 })} (ብር {selAmRentWords})</strong> በወር ይከፍላል፡፡</li>
                                        <li>ይህ ውል ሲፈረም ተከራይ የ{selAdvanceMonths === 6 ? 'ስድስት' : selAdvanceMonths} ወራት ሂሳብ <strong>ብር {selAdvanceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} (ብር {selAmAdvanceWords})</strong> በቅድሚያ ይከፍላል፡፡</li>
                                        <li>ተከራይ በንዑስ አንቀጽ 1 ና 2 በተመለከተው መጠን ላይ የሚታሰብ {selAg.vatPercent}% የተጨማሪ እሴት ታክስ ይከፍላል፡፡</li>
                                        <li>ተከራይ በህግ የተወሰነውን የቴምብር ቀረጥ ክፍያ ይከፍላል፡፡</li>
                                        <li>ተከራይ ለተጠቀመበት ኤሌክትሪክ፣ ውሃ፣ ስልክ እና ተመሳሳይ አገልግሎት ክፍያውን በቆጠረው መሰረት ይከፍላል፡፡</li>
                                        <li>የቅድሚያ ክፍያ የተከፈለበት ጊዜ ሲያበቃ ተከራይ ውሉ ፀንቶ ለሚቆይበት የቀሪ {selAdvanceMonths} ወር የቅድሚያ ሂሳብ በመጀመሪያዎቹ አምስት ({selAg.paymentGraceDays}) ቀናት ውስጥ ይከፍላል፡፡</li>
                                        <li>ተከራይ የኪራዩን ገንዘብ በንዑስ አንቀጽ 6 መሰረት ሳይከፍል 10 ቀን የዘገየ እንደሆነ የቅድሚያ ክፍያውን ኪራይ ከ10% መቀጫ ጋር፣ 20 ቀን የዘገየ እንደሆነ ከ20% መቀጫ ጋር ይከፍላል፡፡</li>
                                        <li>ክፍያው ከ30 ቀናት በላይ ቢዘገይ ውዝፉን ኪራይ እና መቀጫውን አስከፍሎ ውሉን ያለማስጠንቀቂያ በተከራይ ጥፋት ለማቋረጥ በቂ ይሆናል፡፡</li>
                                        <li>ይህ የኪራይ ውል በተከራይ ጥፋት የሚቋረጥ ቢሆን በቅድሚያ የተከፈለ የኪራይ ገንዘብ ተመላሽ አይሆንም፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ ሶስት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የክፍሉ አጠቃቀም</h3>
                                    <ol>
                                        <li>ተከራይ ክፍሉን የሚጠቀመው {selAg.amPurposeOfUse} ይሆናል፡፡</li>
                                        <li>ተከራይ ክፍሉን ለህገወጥ ተግባር መፈፀሚያ ሊያውለው አይችልም፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አራት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የአከራይ መብት</h3>
                                    <p>አከራይ የሚከተሉት መብቶች አሉት፤</p>
                                    <ol>
                                        <li>የተከራየው ክፍል ለተፈቀደለት አገልግሎት ብቻ የሚውል መሆኑን የመቆጣጠር፣</li>
                                        <li>ተከራይ በውሉ የተመለከቱ ሌሎች ግዴታዎችን ማክበሩን መቆጣጠር፣</li>
                                        <li>የተከራዩ ክፍሎች አጠቃቀምን አስመልክቶ እንደአስፈላጊነቱ የዚህ ውል አካል የሚሆኑ ደንቦች ማውጣት እና ተግባራዊነታቸውን መከታተል፣</li>
                                        <li>የኪራዩን ገንዘብ የመሰብሰብ፣</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አምስት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የአከራይ ግዴታ</h3>
                                    <p>አከራይ የሚከተሉት ግዴታዎች አሉበት፤</p>
                                    <ol>
                                        <li>በህንፃው እና በአካባቢው የጋራ የጥበቃ አገልግሎት የመስጠት፣</li>
                                        <li>በህንፃው የጋራ መገልገያ ቦታዎች የፅዳት አገልግሎት የመስጠት፣</li>
                                        <li>ለተከራዮች የውሃ፣ የኤሌክትሪክ እና የቴሌፎን አገልግሎት የማመቻቸት፣</li>
                                        <li>ለተከራዮች የአሳንሰር አገልግሎት የመስጠት፣</li>
                                        <li>ከተከራይ ለሚሰበሰብ ማንኛውም ክፍያ ደረሰኝ የመስጠት፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ ስድስት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የተከራይ መብት</h3>
                                    <p>ተከራይ የሚከተሉት መብቶች አሉት፤</p>
                                    <ol>
                                        <li>የተከራየውን ክፍል ያለምንም ጣልቃ ገብነት ለተከራየበት አገልግሎት የመጠቀም፣</li>
                                        <li>በህንፃው የጋራ መገልገያ ቦታዎች ያለ ክፍያ የፅዳት አገልግሎት የማግኘት፣</li>
                                        <li>በህንፃው እና በአካባቢው የጥበቃ አገልግሎት ያለ ክፍያ የማግኘት፣</li>
                                        <li>ለአከራይ ለሚከፍለው ማንኛውም ክፍያ ደረሰኝ የማግኘት፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ ሰባት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የተከራይ ግዴታ</h3>
                                    <p>ተከራይ የሚከተሉት ግዴታዎች አሉበት፤</p>
                                    <ol>
                                        <li>የተከራየውን ክፍል በጥንቃቄ የመያዝ፣</li>
                                        <li>ለሌሎች ተከራዮች የሚገባ አክብሮት የማሳየት፣</li>
                                        <li>የአከራይ እና የሌሎች ተከራዮችን ጤንነት እና ፀጥታ ከሚያውኩ ድርጊቶች የመጠበቅ፣</li>
                                        <li>በዚህ ውል አንቀጽ ሁለት መሰረት የኪራዩን ገንዘብ በቅድሚያ የመክፈል፣</li>
                                        <li>ለሚያከናውነው ስራ ከመንግስት የሚፈለገውን ግብርና ማንኛውንም ክፍያ የመክፈል፣</li>
                                        <li>የደረቅ ቆሻሻ መሰብሰቢያ ዕቃ በራሱ ክፍል ውስጥ የማዘጋጀት፣</li>
                                        <li>በግሉ ወይም በጋራ በሚገለገልበት መታጠቢያ ቤት ቆሻሻ ያለመጣል፣</li>
                                        <li>የራሱን ደረቅ ቆሻሻ አከራይ በሚያወጣው ደንብና መመሪያ መሰረት ወደ ማዕከላዊ የደረቅ ቆሻሻ ማጠራቀሚያ ሥፍራ የማጓጓዝ፣</li>
                                        <li>ስለ አሳንሰር አገልግሎት በአከራይ የሚወጣውን የአጠቃቀም መመሪያ ማክበር እና ሰራተኞቹ እንዲያከብሩ ማድረግ፣</li>
                                        <li>ያለ አከራይ የፅሁፍ ፈቃድ በማንኛውም ሁኔታ በተከራየው ክፍል ላይ ለውጥ ያለማድረግ፣</li>
                                        <li>የተከራየውን ክፍል የውስጥም ሆነ የውጭ ፅዳት የመጠበቅ፣</li>
                                        <li>ከተከራየው ክፍል ውጪ ባሉት ኮሪደሮች ዕቃ ያለማስቀመጥ ወይንም ለማንኛውም አገልግሎት ያለመጠቀም፣</li>
                                        <li>በተከራየው ክፍል ላይ የሚደርሱ አደጋዎችን ወይንም ጉዳት ለህንፃው አስተዳደር በአስቸኳይ ሪፖርት የማድረግ፣</li>
                                        <li>በግዴለሽነት ወይንም በአጠቃቀም ጉድለት የተነሳ በህንፃው ወይም በህንፃው ላይ በተገጠሙ ዕቃዎች ላይ ለሚደርሰው ጉዳት ኃላፊ የመሆን፣</li>
                                        <li>የተከራየውን ክፍል ለሌላ 3ኛ ወገን በውክልና ወይም በማንኛውም ሁኔታ አሳልፎ ያለመስጠት ወይም ያለማከራየት፣</li>
                                        <li>የተከራየውን ክፍል የዕለቱን ስራ ሲያበቃ ቆልፎ ቁልፉን ይዞ የመሄድ፣</li>
                                        <li>አከራይ ስለቤቱ አያያዝ ቁጥጥር ለማድረግ እራሱ ወይም የሚወክለውን ተወካይ ያለምንም ቅድመ ሁኔታ ቤቱን ከፍቶ የማስጎብኘት፣</li>
                                        <li>የተከራየውን ክፍል ለተከራየው አገልግሎት ብቻ ከማዋል በስተቀር ተጨማሪ ደባል ያለማስገባት ወይንም ክፍሉን ሸንሽኖ ያለማከራየት፣</li>
                                        <li>በዚህ ውል የተከራየውን ክፍል ለመልቀቅ ሲፈልግ ከገቢዎች ክሊራንስ የማቅረብ እና የተከራየውን ክፍል ከተረከበው ንብረት ጋር በተረከበበት ቅፅ መሰረት ለአከራዩ የማስረከብ፣</li>
                                        <li>በተከራየው ክፍል ውስጥ በተረከበው ንብረት ላይ ብልሽት ወይንም ጉድለት ደርሶ ቢገኝ ቀድሞ በተረከበበት ሁኔታ አሟልቶ የማስረከብ፣</li>
                                        <li>የተከራየውን ክፍል ለቆ ከመሄዱ በፊት ለመንግስት መክፈል የሚገባውን ግብር የከፈለበት ደረሰኝ፣ ከገቢዎች ክሊራንስ የማቅረብ፣ የመብራት፣ የውሃ እና የስልክ የመጨረሻ ክፍያ ደረሰኞችን ለአከራይ አቅርቦ በማሳየት ፎቶ ኮፒውን የመስጠት፣</li>
                                        <li>የመብራት፣ የውሃ እና የስልክ ክፍያ ጊዜ ካልደረሰና ደረሰኝ ማቅረብ ካልቻለ የተከራይ ሂሳብ መተሳሰብ መብት ተጠብቆ ግምቱን ለአከራይ የመክፈል፣</li>
                                        <li>የፅሁፍ መልቀቂያ ከአከራይ በመውሰድ ቤቱን በሚለቅበት ወቅት ንብረቶቹን የማውጣት፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ ስምንት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>በክፍሎቹ ላይ ስለሚደረጉ የግንባታ ማሻሻያዎች እና የማስታወቂያ ምልክቶችን ስለማድረግ</h3>
                                    <ol>
                                        <li>በክፍል ላይ የግንባታ ማሻሻያ፣ የቅርፅ ወይም የይዘት ለውጥ እንዲሁም የማስታወቂያ ምልክት ለማድረግ በቅድሚያ በፅሁፍ ከአከራይ ፈቃድ ጠይቆ ማግኘት ያስፈልጋል፡፡</li>
                                        <li>ተለጣፊ እና የማሻሻያ ግንባታ የአከራዩን ፈቃድ ሲያገኝ ለውጡ የሚካሄደው በኢትዮጵያ በወጡ ህጎች፣ ደንቦችና መመሪያዎች መሰረት ሆኖ የግንባታው ወጪ የሚሸፈነው በተከራይ ይሆናል፡፡</li>
                                        <li>የሚደረግ የማሻሻያ ግንባታ የክፍሉን የይዞታ ወሰን ክልል የጠበቀ፣ የሌላውን ተከራይ መብት የማይነካ እንዲሁም ለግንባታው የሚውሉ ዕቃዎች ለህንፃው ግንባታ ከዋለው ዕቃ ጋር ተመሳሳይ ደረጃ ያላቸው መሆን አለባቸው፡፡</li>
                                        <li>ተከራይ ህንፃውን ለቆ በሚሄድበት ወቅት በህንፃው ላይ ያደረጋቸውን ማሻሻያና ለውጦች እንዲሁም ያቆማቸውን የማስታወቂያ ምልክቶች በራሱ ወጪ አፍርሶና ንብረቱን አንስቶ ክፍሉንም ቀድሞ ሲረከብ በነበረበት ሁኔታ አስተካክሎ ለአከራይ ያስረክባል፡፡</li>
                                        <li>ተከራይ የማስታወቂያ ሰሌዳውን የሚለጥፈው ከአከራዩ በፅሁፍ ፈቃድ ሲያገኝና ይኸውም ስለንግድ ስያሜና ስለማስታወቂያው ፅሁፍ ፈቃድ መስጠት ከሚችል የመንግስት መ/ቤት የተፈቀደ ሲሆን ነው፡፡</li>
                                        <li>የሰሌዳ መጠንና ስፋት እንዲሁም ማስታወቂያው የሚያርፍበት ቦታ በአከራዩ የተፈቀደ መሆን ይኖርበታል፡፡</li>
                                        <li>ተከራይ የማስታወቂያ ፅሁፎችን የሚለጥፈው ህንፃው በማይጎዳና ውበቱን በማይቀንስ መልኩ መሆን አለበት፡፡</li>
                                        <li>የማስታወቂያ ፅሁፉን ለመግጠም፣ ለማቆምና ለማንሳት የሚያስፈልገው ወጪ በተከራይ ይሸፈናል፡፡</li>
                                        <li>ለማስታወቂያ ሰሌዳ የሚጠየቀውን የመንግስት ግብር ክፍያ የመፈፀም ኃላፊነት ያለበት ተከራይ ነው፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ ዘጠኝ</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>ጥገና እና ዕድሳት</h3>
                                    <ol>
                                        <li>በእርጅና፣ በኮንስትራክሽን ጉድለት እንዲሁም ከአቅም በላይ የሆነ ምክንያት በህንፃው ላይ የሚደርስ ማንኛውንም ጉዳት አከራይ በራሱ ወጪ ይጠግናል፡፡</li>
                                        <li>በአሳንሰሩ ላይ የሚደርስ ብልሽት በአከራይ ይጠገናል፡፡</li>
                                        <li>በተከራይ አጠቃቀምና አያያዝ ጉድለት ወይም ግድየለሽነት በህንፃው አካል፣ በክፍሉ ወይም በመገልገያ መሳሪያዎች ላይ የሚደርሰው ጉዳት ጥገና የሚደረግበትን ወይም የሚተካበትን ወጪ ተከራይ ይሸፍናል፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አስር</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>ውል የሚፈርስባቸው ምክንያቶች</h3>
                                    <p>ይህ ውል በሚከተሉት ምክንያቶች ሊፈርስ ይችላል፤</p>
                                    <ol>
                                        <li>ውሉ እንዲፈርስ ሁለቱ ወገኖች ሲስማሙ፣</li>
                                        <li>የውል ዘመን ሲፈጸምና ውል ሳይታደስ ሲቀር፣</li>
                                        <li>ተዋዋይ ወገኖች ግዴታቸውን ሳያከብሩ ሲቀሩ እና በዚህ ውል ይህን ውል ለማቋረጥ በቂ ናቸው ተብለው በተገለፁት ምክንያቶች፣</li>
                                        <li>ተከራይ ያለአከራይ ፈቃድ እና ስምምነት የተከራየውን ክፍል ለሌላ አገልግሎት አውሎ ሲገኝ፣</li>
                                        <li>ተከራይ ያለአከራይ ፈቃድ እና ስምምነት የኪራይ መብቱን ለሌላ ሶስተኛ ወገን አሳልፎ ሲገኝ፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አስራ አንድ</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>ስለ ውል ማቋረጥ</h3>
                                    <ol>
                                        <li>ውል እንዲቋረጥ የሚጠይቀው በድርጅቱ የቢሮ ቁጥር የንግድ ፈቃድ ያወጣ ተከራይ ከሆነ ለአከራይ የ6 ወራት የቅድሚያ ማስጠንቀቂያ መስጠት ይኖርበታል፡፡</li>
                                        <li>ውል እንዲቋረጥ የሚጠይቀው በድርጅቱ ቢሮ ቁጥር የንግድ ፈቃድ ያላወጣ ተከራይ ከሆነ ለአከራይ የ3 ወራት የቅድሚያ ማስጠንቀቂያ መስጠት ይኖርበታል፡፡</li>
                                        <li>ውል እንዲቋረጥ የሚጠይቀው አከራይ ከሆነ የተከራይን የስራ ባህሪ በክፍሉ ላይ ያደረጋቸውን ማሻሻያዎች ግምት ውስጥ በማስገባት ከሶስት ወራት ያላነሰ የቅድሚያ ማስጠንቀቂያ መስጠት ይኖርበታል፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አስራ ሁለት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>የውሉ መፍረስ ውጤት</h3>
                                    <p>
                                        ውሉ ፀንቶ የሚቆይበት ዘመን ከመጠናቀቁ አስቀድሞ በማንኛውም ምክንያት ውሉ ቢቋረጥ ተከራይ የተረከባቸውን ክፍሎች በሙሉ በተረከበበት ሁኔታ መልሶ የማስረከብ፣ ውዝፍ ያልተከፈለ ኪራይና ሌሎችም የአገልግሎት ክፍያዎች ካሉ ይህንኑ አጠናቆ የመክፈል ግዴታ ያለበት ሆኖ የተጠቀሰውን በወቅቱ ባለመፈፀሙ በአከራይ ላይ ለሚደርስ ማናቸውንም ጉዳት ተከራይ ሙሉ ኃላፊነት አለበት፡፡
                                    </p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አስራ ሶስት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>ስለ ውል ማሻሻል</h3>
                                    <ol>
                                        <li>ይህ ውል በሁለቱ ወገኖች ስምምነት በማንኛውም ጊዜ ሊሻሻል ይችላል፡፡</li>
                                        <li>ይህ ውል እንዲሻሻል የሚፈልግ ወገን ለሌላው ወገን የሚሻሻሉትን ነጥቦች በማከል ቢያንስ የሁለት ወራት ቅድሚያ ማሳሰቢያ መስጠት ይኖርበታል፡፡</li>
                                        <li>ለህንፃው ደህንነት አከራይ በየጊዜው የሚያወጣቸውን ደንቦች ተከራይ በተከራየው ክፍል /ቤት/ የመጠቀም መብቱን የማይነኩ እስከሆኑ ድረስ የውል ማሻሻያ ሆነው በአከራይና በተከራይ ግንኙነት ላይ ተፈፃሚነት ይኖራቸዋል፡፡</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>አንቀጽ አስራ አራት</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>ስለ ውሉ ዘመን</h3>
                                    <ol>
                                        <li>
                                            ይህ ውል ከ<strong>{selAg.amStartDateEth || toEthiopianDateString(selectedContract.startDate)}</strong> ጀምሮ እስከ <strong>{selAg.amEndDateEth || toEthiopianDateString(selectedContract.endDate)}</strong> (እ.ኤ.አ. ከ<strong>{formatGregorianInAmharic(selectedContract.startDate)}</strong> ጀምሮ እስከ <strong>{formatGregorianInAmharic(selectedContract.endDate)}</strong>) ድረስ ላለው <strong>{selAg.amDurationText || 'የአንድ አመት'}</strong> ጊዜ የፀና ይሆናል፡፡
                                        </li>
                                        <li>ተከራይ የኪራይ ዘመኑን የማራዘም /የማቋረጥ ፍላጎት ሲኖረው የኪራዩ ዘመን ከመጠናቀቁ ሶስት ወራት በፊት ጥያቄውን ለአከራይ በፅሁፍ ማቅረብ ይኖርበታል፡፡</li>
                                        <li>የኪራዩ ዘመን የሚራዘመው አከራይ ስምምነቱን በጽሁፍ ሲገልፅ ብቻ ነው፡፡</li>
                                    </ol>

                                    <table className="sig-table" style={{ width: '100%', marginTop: '28px' }}>
                                        <tbody>
                                            <tr>
                                                <td style={{ width: '50%', verticalAlign: 'top' }}>
                                                    <strong>አከራይ</strong><br /><br />
                                                    ስም፡ <u>{selAg.amLessorRep || selAg.amLessorGM}</u><br /><br />
                                                    ፊርማ፡ ________________________
                                                </td>
                                                <td style={{ width: '50%', verticalAlign: 'top' }}>
                                                    <strong>ተከራይ</strong><br /><br />
                                                    ስም፡ <u>{selAg.amLesseeRepName || selectedContract.tenantContactName}</u><br /><br />
                                                    ፊርማ፡ ________________________
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>

                                    <p style={{ marginTop: '24px' }}>
                                        ይህ የኪራይ ውል ሲፈረም ያየንና የሰማን እማኞች፡-
                                    </p>
                                    <table className="sig-table" style={{ width: '100%', marginTop: '10px' }}>
                                        <tbody>
                                            <tr>
                                                <td><strong>የእማኞች ስም</strong></td>
                                                <td><strong>ፊርማ</strong></td>
                                            </tr>
                                            <tr>
                                                <td>1. {selAg.amWitness1}</td>
                                                <td>________________________</td>
                                            </tr>
                                            <tr>
                                                <td>2. {selAg.amWitness2}</td>
                                                <td>________________________</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* ===============================================================
                                TEMPLATE B: AMHARIC LEASE RENEWAL ADDENDUM (የውል እድሳት ስምምነት)
                            ================================================================ */}
                            {docTemplate === 'AMHARIC_RENEWAL' && (
                                <div>
                                    <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '8px' }}>
                                        {selAg.amContractDateText || toEthiopianDateString(selAg.contractDate)}
                                    </div>
                                    <h1 className="doc-title" style={{ textAlign: 'center', fontSize: '15pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '12px' }}>
                                        የቤት ኪራይ ውል ማራዘሚያ እና ማሻሻያ ስምምነት
                                    </h1>
                                    <p style={{ textAlign: 'center', fontWeight: 'bold', marginBottom: '18px' }}>
                                        (በዋናው የኪራይ ውል አንቀጽ 13 እና አንቀጽ 14 መሰረት የተዘጋጀ)<br />
                                        የውል ቁጥር፡ {selectedContract.contractNumber} {selectedContract.parentContractNumber ? `(የቀድሞ ውል ቁጥር፡ ${selectedContract.parentContractNumber})` : ''}
                                    </p>

                                    <p><strong>1. አከራይ፡-</strong> {selAg.amLessorCompany} (ወኪል፡ {selAg.amLessorRep || selAg.amLessorGM}) እና</p>
                                    <p><strong>2. ተከራይ፡-</strong> {selAg.amLesseeNameAndTitle || `${selectedContract.tenantContactName} (${selectedContract.tenantCompanyName})`}</p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>አንቀጽ አንድ — የውል ዘመን ማራዘም</h2>
                                    <p>
                                        በህንፃው <strong>{selAg.amFloorNumber}</strong> የቢሮ ቁጥር <strong>{selAg.roomNumbers || selectedContract.unitName}</strong> ላይ የተደረገው የኪራይ ውል በአንቀጽ 14 (3) መሰረት በአከራይና በተከራይ የፅሁፍ ስምምነት ከ<strong>{selAg.amStartDateEth || toEthiopianDateString(selectedContract.startDate)}</strong> ጀምሮ እስከ <strong>{selAg.amEndDateEth || toEthiopianDateString(selectedContract.endDate)}</strong> (እ.ኤ.አ. ከ{formatGregorianInAmharic(selectedContract.startDate)} እስከ {formatGregorianInAmharic(selectedContract.endDate)}) ድረስ ለ<strong>{selAg.amDurationText || 'የአንድ አመት'}</strong> ጊዜ ተራዝሟል፡፡
                                    </p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>አንቀጽ ሁለት — የኪራይ ክፍያ</h2>
                                    <p>
                                        በዚህ በተራዘመው የውል ዘመን ተከራይ በወር <strong>ብር {selMonthlyRent.toLocaleString(undefined, { minimumFractionDigits: 2 })} (ብር {selAmRentWords})</strong> እና {selAg.vatPercent}% የተጨማሪ እሴት ታክስ የሚከፍል ሲሆን፣ የ{selAdvanceMonths} ወራት የቅድሚያ ሂሳብ <strong>ብር {selAdvanceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} (ብር {selAmAdvanceWords})</strong> በቅድሚያ ይከፍላል፡፡
                                    </p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>አንቀጽ ሶስት — የዋናው ውል ድንጋጌዎች</h2>
                                    <p>
                                        በዚህ የውል ማራዘሚያ ከተሻሻሉት አንቀጾች ውጪ በዋናው የቤት ኪራይ ውል ከአንቀጽ 1 እስከ አንቀጽ 14 የተመለከቱት ድንጋጌዎች ሁሉ የዚህ ስምምነት አካል ሆነው የፀኑ ይሆናሉ፡፡
                                    </p>

                                    <table className="sig-table" style={{ width: '100%', marginTop: '28px' }}>
                                        <tbody>
                                            <tr>
                                                <td><strong>አከራይ፡</strong> {selAg.amLessorRep || selAg.amLessorGM}<br /><br />ፊርማ፡ ________________________</td>
                                                <td><strong>ተከራይ፡</strong> {selAg.amLesseeRepName || selectedContract.tenantContactName}<br /><br />ፊርማ፡ ________________________</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* ===============================================================
                                TEMPLATE C: AMHARIC TERMINATION & HANDOVER CLEARANCE (የውል ማቋረጫና ርክክብ)
                            ================================================================ */}
                            {docTemplate === 'AMHARIC_CLEARANCE' && (
                                <div>
                                    <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '8px' }}>
                                        ቀን፡ {toEthiopianDateString(selTerm.vacateDate)} ({selTerm.vacateDate})
                                    </div>
                                    <h1 className="doc-title" style={{ textAlign: 'center', fontSize: '14.5pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '12px' }}>
                                        የቤት ኪራይ ውል ማቋረጫ እና የንብረት ርክክብ ማረጋገጫ (ክሊራንስ)
                                    </h1>
                                    <p style={{ textAlign: 'center', fontWeight: 'bold', marginBottom: '16px' }}>
                                        (በውሉ አንቀጽ 7 (19–23)፣ አንቀጽ 8 (4) እና አንቀጽ 12 መሰረት የተዘጋጀ)
                                    </p>

                                    <p><strong>የውል ቁጥር፡-</strong> {selectedContract.contractNumber}</p>
                                    <p><strong>አከራይ፡-</strong> {selAg.amLessorCompany}</p>
                                    <p><strong>ተከራይ፡-</strong> {selAg.amLesseeNameAndTitle || selectedContract.tenantCompanyName}</p>
                                    <p><strong>የለቀቀው ክፍል፡-</strong> {selAg.amFloorNumber}፣ የቢሮ ቁጥር <strong>{selAg.roomNumbers || selectedContract.unitName}</strong></p>
                                    <p><strong>ውሉ የተቋረጠበት ምክንያት፡-</strong> {selTerm.terminationType}</p>
                                    <p><strong>ክፍሉ የተረከበበት ቀን፡-</strong> {toEthiopianDateString(selTerm.vacateDate)} ({selTerm.vacateDate})</p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>
                                        የርክክብ እና የክሊራንስ ማረጋገጫ ዝርዝር (አንቀጽ 7 እና 12)
                                    </h2>
                                    <ol>
                                        <li><strong>የክፍሉ እና የንብረት ፍተሻ (አንቀጽ 7.19 እና 7.20)፡</strong> {selTerm.chkInspection ? '☑ ተረጋግጦ ተረክቧል' : '☐ አልተጠናቀቀም'}</li>
                                        <li><strong>የግንባታ ማሻሻያና የማስታወቂያ ሰሌዳ ማንሳት (አንቀጽ 8.4)፡</strong> {selTerm.chkSigns ? '☑ ተነስቶ በነበረበት ሁኔታ ተስተካክሏል' : '☐ አልተጠናቀቀም'}</li>
                                        <li><strong>የገቢዎች ክሊራንስ፣ የመብራት፣ የውሃ እና የስልክ ደረሰኝ (አንቀጽ 7.21)፡</strong> {selTerm.chkBills ? '☑ ቀርቦ ተረጋግጧል' : '☐ አልተጠናቀቀም'}</li>
                                        <li><strong>ያልደረሰ የመብራት፣ ውሃ እና ስልክ ግምት ክፍያ (አንቀጽ 7.22)፡</strong> {selTerm.chkEstimate ? '☑ ተከፍሏል' : '☐ አልተከፈለም'} — መጠን፡ <strong>ብር {Number(selTerm.utilityDeposit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></li>
                                        <li><strong>የጉዳት ጥገና ወጪ (ካለ - አንቀጽ 7.20)፡</strong> <strong>ብር {Number(selTerm.damageCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></li>
                                        <li><strong>የተከራይ ንብረት መውጣት እና የቁልፍ ርክክብ (አንቀጽ 7.23)፡</strong> {selTerm.chkKeys ? '☑ ቁልፍ ተረክቧል' : '☐ አልተጠናቀቀም'}</li>
                                    </ol>

                                    <p><strong>ተጨማሪ ማብራሪያ፡-</strong> {selTerm.reason}</p>

                                    <table className="sig-table" style={{ width: '100%', marginTop: '28px' }}>
                                        <tbody>
                                            <tr>
                                                <td><strong>ያስረከበው (ተከራይ)፡</strong><br /><br />ስም፡ {selAg.amLesseeRepName || selectedContract.tenantContactName}<br /><br />ፊርማ፡ ________________________</td>
                                                <td><strong>የተረከበው (አከራይ)፡</strong><br /><br />ስም፡ {selAg.amLessorRep || selAg.amLessorGM}<br /><br />ፊርማ፡ ________________________</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* ===============================================================
                                TEMPLATE 1: FULL 13-ARTICLE ETHIOPIAN CONTRACT OF LEASE
                            ================================================================ */}
                            {docTemplate === 'FULL_CONTRACT' && (
                                <div>
                                    <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '8px' }}>
                                        {formatHeaderDate(selAg.contractDate)}
                                    </div>
                                    <h1 className="doc-title" style={{ textAlign: 'center', fontSize: '15pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '16px' }}>
                                        CONTRACT OF LEASE
                                    </h1>

                                    <div style={{ marginBottom: '12px' }}>
                                        <p className="mb-1"><strong>Lessor :-</strong> {selAg.lessorCompany}</p>
                                        <p className="mb-1"><strong>General Manager: -</strong> {selAg.lessorGM} /Nationality {selAg.lessorGMNationality}/</p>
                                        <p className="mb-1"><strong>Address: -</strong> {selAg.lessorAddress} &nbsp; <strong>Tel.No. -</strong> {selAg.lessorTel}</p>
                                        <p className="mb-1"><strong>Representative :-</strong> {selAg.lessorRep} / Nationality {selAg.lessorRepNationality} /</p>
                                        <p className="mb-1"><strong>Power of attorney number</strong> {selAg.lessorPoaNo} &nbsp; <strong>Date of Issue</strong> {selAg.lessorPoaDate}.</p>
                                        <p className="mb-1"><strong>Address :-</strong> {selAg.lessorRepAddress} &nbsp; <strong>Tel.</strong> {selAg.lessorRepTel}</p>
                                    </div>

                                    <div style={{ marginBottom: '14px' }}>
                                        <p className="mb-1"><strong>Lessee : -</strong> {selAg.lesseeName || selectedContract.tenantCompanyName}</p>
                                        <p className="mb-1"><strong>General Manager :-</strong> {selAg.lesseeGM || selectedContract.tenantContactName} / Nationality / {selAg.lesseeNationality}</p>
                                        <p className="mb-1"><strong>Address: -</strong> {selAg.lesseeAddress}</p>
                                        <p className="mb-1"><strong>Tel.No.</strong> {selAg.lesseeTel || selectedContract.tenantPhone} &nbsp; <strong>Mobile Tel.No.</strong> {selAg.lesseeMobile || selectedContract.tenantPhone} &nbsp; <strong>, E.Mail:-</strong> {selAg.lesseeEmail || '—'}</p>
                                        <p className="mb-1"><strong>Working Place :-</strong> {selAg.lesseeWorkingPlace} &nbsp; <strong>Nature of Work:-</strong> {selAg.lesseeNatureOfWork}.</p>
                                    </div>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article One</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>House Leased</h3>
                                    <p>
                                        The lessor hereby leases to the lessee an office space (herein after called "The House") situated in the City of {selAg.propertyCity}, {selAg.formerWoredaKebele}, Current {selAg.currentSubCityWoreda} Unique Parcel Identification NO. {selAg.upiNumber} Plot Area {selAg.plotArea} square meter Date of issuance :- {selAg.titleDeedDate} House Number {selAg.buildingHouseNo}, on the {selAg.floorNumber} room number <strong>{selAg.roomNumbers || selectedContract.unitName}</strong>.
                                    </p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Two</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Rent</h3>
                                    <ol>
                                        <li>The lessee shall pay to the lessor a total monthly rental payment of <strong>Birr {selMonthlyRent.toLocaleString(undefined, { minimumFractionDigits: 2 })} (Birr {selRentWords})</strong> per month plus {selAg.vatPercent}% VAT for private office space rented (room number {selAg.roomNumbers || selectedContract.unitName}).</li>
                                        <li>The lessee shall pay for the use of utilities such as water, electricity and telephone installed on the house in which it uses.</li>
                                        <li>Where utilities are shared with other lessees, the lessee shall pay to the lessor or the concerned public authority its share of the total fee as shall be determined by the lessor taking the reading of the service as a basis.</li>
                                        <li>The lessee shall be responsible to pay the appropriate stamp duty.</li>
                                        <li>The lessee agrees to pay to the lessor a successive {selAdvanceMonths} months rental payment <strong>Birr {selAdvanceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> in advance.</li>
                                        <li>Payment shall be made within {selAg.paymentGraceDays} days after the start of each {selAdvanceMonths} months period.</li>
                                        <li>The lessee shall bear a penalty of 10% of the rental amount for a delay in payment for 10 days and 20% of the rental amount for a delay in payment for 20 days.</li>
                                        <li>Payment delayed for more than a month shall entitle the lessor to terminate the contract without prior notice.</li>
                                        <li>The lessee shall not be entitled to a refund where the contract is terminated by his fault.</li>
                                        <li>Any notice, request or communication given by either party shall be in writing and shall be forwarded to the other party.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Three</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Use of the House</h3>
                                    <ol>
                                        <li>The house described in Article one shall be used for {selAg.purposeOfUse}.</li>
                                        <li>The lessee shall not do nor shall it permit others to do any unlawful or immoral act in the house.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Four</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Rights of the Lessor</h3>
                                    <p>The lessor shall have the following rights:</p>
                                    <ol>
                                        <li>To make sure that the house is used for the specified purpose</li>
                                        <li>To make sure that the lessee complies with its obligations</li>
                                        <li>To collect rental payments,</li>
                                        <li>To issue appropriate rules regarding the use of the house, which are deemed to constitute part of this contract, and</li>
                                        <li>To make visits and inspect the house during normal working hours.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Five</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Duties of the Lessor</h3>
                                    <p>The lessor shall have the following duties:</p>
                                    <ol>
                                        <li>To provide common security service around the building.</li>
                                        <li>To provide sanitary service for common areas of the building.</li>
                                        <li>To facilitate the provision of utilities.</li>
                                        <li>To provide elevator service and</li>
                                        <li>To provide receipts for payments.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Six</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Rights of the Lessee</h3>
                                    <p>The lessee shall have the following rights:</p>
                                    <ol>
                                        <li>To have a peaceful possession and enjoyment of the house leased.</li>
                                        <li>To receive free sanitary services for common areas.</li>
                                        <li>To receive free common security services around the building.</li>
                                        <li>To get receipts for payments made to the lessor.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Seven</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Duties of the Lessee</h3>
                                    <p>The lessee shall have the following duties:</p>
                                    <ol>
                                        <li>To take care of the house as a “bonus pater familias”</li>
                                        <li>To show appropriate respect to other lessees</li>
                                        <li>To refrain from undertaking any activity that affects the health and security of the lessor as well as neighboring lessees;</li>
                                        <li>Not to take steps or cause events to take place which may prejudice the rights and privileges of the lessor,</li>
                                        <li>To allow the lessor make visits and inspect the house during normal working hours provided the lessor gives a forty-eight hours prior notice,</li>
                                        <li>To pay the rent in advance according to the deadline indicated on article two</li>
                                        <li>To pay government tax and any other required fees,</li>
                                        <li>To place dry waste dumping material in the house,</li>
                                        <li>To transport its dry waste materials to central garbage disposal ground as per the rules and directives issued by the lessor;</li>
                                        <li>To refrain from disposing waste in the toilets.</li>
                                        <li>To abide by the rules issued by the lessor concerning the usage of the building’s elevator.</li>
                                        <li>Not to undertake any modification on the house without prior written consent of lessor;</li>
                                        <li>To maintain the internal and external sanitation of the rented house.</li>
                                        <li>Not to place or use its materials on the corridors.</li>
                                        <li>To immediately report accidents or damages on the rented house to the administrator of the building;</li>
                                        <li>To take full responsibility for damages on the rented room or related fixtures caused by its negligence or improper use.</li>
                                        <li>Not to hand over or rent out the rented house for a third party in whatsoever way.</li>
                                        <li>To lock the rented house after completing its daily routine.</li>
                                        <li>To hand over the house to the lessor according to the property handing over form, when intending to vacate the house;</li>
                                        <li>In the event of damage or loss of property, to fix the damage and replace the loss.</li>
                                        <li>To pay any pending government taxes, debts as well as water, electricity and telephone bills before evacuating the house and present the copy of the receipts to the lessor;</li>
                                        <li>To pay the estimated amount for water, electricity and telephone bills for later settlement when evacuating the house.</li>
                                        <li>To take out its properties when leaving the house.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Eight</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Modifications, Alterations, Additions and Signs</h3>
                                    <ol>
                                        <li>The lessee may not make any modification, alteration or addition nor shall it affix a sign unless it gets prior written approval from the lessor.</li>
                                        <li>Any approved modification, alteration, addition or affixing of a sign shall only be conducted according to existing national laws, regulations and directives, giving due regard to the rights of neighboring lessees and using materials of a standard not inferior than those used to build the house.</li>
                                        <li>The lessor shall not be obliged to pay modification, alteration or addition costs made by the lessee nor shall it be obliged to reduce the rent for the lease.</li>
                                        <li>Signs shall not be affixed without securing a permit from the relevant government authority.</li>
                                        <li>The size of the sign board and the area on which it rests shall be approved by the lessor before fixing.</li>
                                        <li>The lessee shall put up the sign boards in such a way that they would not damage or tarnish the beauty of the building.</li>
                                        <li>The lessee shall be responsible to pay the tax and other payments related to fixing sign boards.</li>
                                        <li>Any addition, fixture and/or signs so placed in or upon the house shall be removed by the lessee upon termination of this lease agreement in such a way that it doesn’t cause damage to the house.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Nine</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Maintenance and Renovation</h3>
                                    <ol>
                                        <li>The lessor undertakes to repair the house when it is damaged as a result of old age, force-majeure, hidden defects or when the house is damaged in such a way that its use or enjoyment is diminished provided that the lessee takes the initiative to facilitate the inspection of the house of its own accord.</li>
                                        <li>The lessor shall repair damages on the elevator.</li>
                                        <li>The lessee shall cover the expenses for the maintenance of damages on the rented house and associated utilities caused by its negligence or improper usage.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Ten</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Handing Over the House</h3>
                                    <ol>
                                        <li>The lessee hereby declares that it has taken possession of the houses and inspected the same.</li>
                                        <li>Upon the termination of this agreement, the lessee shall hand over the house to the lessor in its original form and state. However, the lessee shall not be responsible for damages caused by depreciation.</li>
                                        <li>In case of non-handing over the house as handed over to it, the lessee shall rectify all the defects occasioned due to mishandling.</li>
                                        <li>The lessee shall adjust the damages caused when the modifications and signs are dismantled.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Eleven</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Modification</h3>
                                    <ol>
                                        <li>The terms of this contract may be amended by the agreement of the two contracting parties.</li>
                                        <li>A proposal for amendment by either party shall be communicated to the other party in writing, at least two months in advance.</li>
                                        <li>An amendment agreed by both parties forms an integral part of this contract.</li>
                                        <li>Rules issued by the lessor for the safety of the building are deemed amendments and are applied on both parties provided they don’t violate the lessee’s rights to use the house for the intended purpose.</li>
                                    </ol>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Twelve</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Termination of the Lease Agreement</h3>
                                    <p>1. This lease agreement shall terminate:-</p>
                                    <p style={{ marginLeft: '24px' }}>1.1 When the parties agree to terminate the contract.</p>
                                    <p style={{ marginLeft: '24px' }}>1.2 When either contracting party fails to discharge its contractual obligations.</p>
                                    <p>2. A party desiring to terminate the contract, shall give the other a minimum of {selAg.noticePeriodMonths} months prior notice.</p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px', marginBottom: '4px' }}>Article Thirteen</h2>
                                    <h3 className="article-subtitle" style={{ textAlign: 'center', fontSize: '12pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '8px' }}>Duration, Renewal and Effective Date of the Lease Agreement</h3>
                                    <ol>
                                        <li>This lease agreement shall remain in force from <strong>{formatDateLong(selectedContract.startDate)}</strong> up to <strong>{formatDateLong(selectedContract.endDate)}</strong> for a period of <strong>{selAg.durationText}</strong>.</li>
                                        <li>If, upon the expiry of this agreement, the lessee wishes to terminate or continue occupying the houses, it shall submit its request in writing {selAg.noticePeriodMonths} months in advance.</li>
                                        <li>The contract shall be renewed only when the lessor expresses its consent in writing.</li>
                                        <li>This lease agreement shall take effect as of <strong>{formatDateLong(selectedContract.startDate)}</strong>.</li>
                                    </ol>

                                    <p style={{ marginTop: '16px' }}>
                                        The parties hereto have affixed their signatures hereunder on this <strong>{selAg.signingDateDisplay}</strong> at Addis Ababa, Ethiopia.
                                    </p>

                                    <table className="sig-table" style={{ width: '100%', marginTop: '24px' }}>
                                        <tbody>
                                            <tr>
                                                <td style={{ width: '50%', verticalAlign: 'top' }}>
                                                    <strong>Lessor</strong><br /><br />
                                                    Name: <u>{selAg.lessorRep || selAg.lessorGM}</u><br /><br />
                                                    Signature: ________________________
                                                </td>
                                                <td style={{ width: '50%', verticalAlign: 'top' }}>
                                                    <strong>Lessee</strong><br /><br />
                                                    Name: <u>{selAg.lesseeGM || selectedContract.tenantContactName}</u><br /><br />
                                                    Signature: ________________________
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>

                                    <p style={{ marginTop: '24px' }}>
                                        We, the witnesses, hereby testify with our signatures that we have seen and heard when the Lessor and the lessee made this agreement.
                                    </p>
                                    <table className="sig-table" style={{ width: '100%', marginTop: '10px' }}>
                                        <tbody>
                                            <tr>
                                                <td><strong>Witnesses Names</strong></td>
                                                <td><strong>Signature</strong></td>
                                            </tr>
                                            <tr>
                                                <td>1. {selAg.witness1}</td>
                                                <td>________________________</td>
                                            </tr>
                                            <tr>
                                                <td>2. {selAg.witness2}</td>
                                                <td>________________________</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* ===============================================================
                                TEMPLATE 2: LEASE RENEWAL ADDENDUM / WRITTEN CONSENT
                            ================================================================ */}
                            {docTemplate === 'RENEWAL_ADDENDUM' && (
                                <div>
                                    <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '8px' }}>
                                        {formatHeaderDate(selAg.contractDate)}
                                    </div>
                                    <h1 className="doc-title" style={{ textAlign: 'center', fontSize: '15pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '12px' }}>
                                        LEASE CONTRACT RENEWAL & AMENDMENT ADDENDUM
                                    </h1>
                                    <p style={{ textAlign: 'center', fontWeight: 'bold', marginBottom: '18px' }}>
                                        (Pursuant to Article Eleven and Article Thirteen of the Lease Agreement)<br />
                                        Contract No.: {selectedContract.contractNumber} {selectedContract.parentContractNumber ? `(Renewing Contract: ${selectedContract.parentContractNumber})` : ''}
                                    </p>

                                    <p>This Lease Renewal Agreement is entered into at Addis Ababa, Ethiopia between:</p>
                                    <p><strong>1. Lessor:</strong> {selAg.lessorCompany}, represented by {selAg.lessorRep || selAg.lessorGM}, and</p>
                                    <p><strong>2. Lessee:</strong> {selAg.lesseeName || selectedContract.tenantCompanyName}, represented by {selAg.lesseeGM || selectedContract.tenantContactName}.</p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>1. Written Consent to Renew (Article 13.3)</h2>
                                    <p>
                                        Whereas the Lessor and Lessee entered into a Contract of Lease for the premises at {selectedContract.buildingName}, <strong>{selAg.floorNumber}, Room No. {selAg.roomNumbers || selectedContract.unitName}</strong>, the Lessor hereby expresses its written consent to renew the Lease Agreement for a period of <strong>{selAg.durationText}</strong> from <strong>{formatDateLong(selectedContract.startDate)}</strong> to <strong>{formatDateLong(selectedContract.endDate)}</strong>.
                                    </p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>2. Rental Rate for Renewed Term (Article 2)</h2>
                                    <p>
                                        During the renewed term, the monthly rent shall be <strong>Birr {selMonthlyRent.toLocaleString(undefined, { minimumFractionDigits: 2 })} (Birr {selRentWords})</strong> plus {selAg.vatPercent}% VAT, payable in {selAdvanceMonths}-month advance installments of <strong>Birr {selAdvanceAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong> (plus VAT) within {selAg.paymentGraceDays} days of the start of each {selAdvanceMonths}-month period.
                                    </p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>3. Saving Clause</h2>
                                    <p>
                                        All other terms, rights, duties, and obligations set forth in Articles One through Thirteen of the principal Lease Contract remain unchanged and form an integral part of this renewal.
                                    </p>

                                    <table className="sig-table" style={{ width: '100%', marginTop: '28px' }}>
                                        <tbody>
                                            <tr>
                                                <td><strong>Lessor:</strong> {selAg.lessorRep || selAg.lessorGM}<br /><br />Signature: ________________________</td>
                                                <td><strong>Lessee:</strong> {selAg.lesseeGM || selectedContract.tenantContactName}<br /><br />Signature: ________________________</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* ===============================================================
                                TEMPLATE 3: 90-DAY UPCOMING EXPIRY & RENEWAL INQUIRY NOTICE
                            ================================================================ */}
                            {docTemplate === 'EXPIRY_NOTICE' && (
                                <div>
                                    <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '12px' }}>
                                        Date: {formatHeaderDate(new Date().toISOString().slice(0, 10))}
                                    </div>
                                    <p><strong>Ref:</strong> {selectedContract.contractNumber}/EXPIRY-NOTICE</p>
                                    <p><strong>To:</strong> {selAg.lesseeName || selectedContract.tenantCompanyName}<br />Attn: {selAg.lesseeGM || selectedContract.tenantContactName}<br />Premises: {selectedContract.buildingName}, {selAg.floorNumber}, Room {selAg.roomNumbers || selectedContract.unitName}</p>

                                    <h1 className="doc-title" style={{ textAlign: 'center', fontSize: '14pt', fontWeight: 'bold', textDecoration: 'underline', margin: '20px 0' }}>
                                        NOTICE OF UPCOMING LEASE EXPIRY & 3-MONTH RENEWAL INQUIRY
                                    </h1>

                                    <p>Dear Sir/Madam,</p>
                                    <p>
                                        We refer to the Contract of Lease ({selectedContract.contractNumber}) regarding the office space on the <strong>{selAg.floorNumber}, Room No. {selAg.roomNumbers || selectedContract.unitName}</strong>.
                                    </p>
                                    <p>
                                        Pursuant to <strong>Article Thirteen (1 & 2)</strong> of the Lease Contract, the current lease term expires on <strong>{formatDateLong(selectedContract.endDate)}</strong>, and the Lessee is required to submit its request in writing <strong>{selAg.noticePeriodMonths} months in advance</strong> if it wishes to renew the agreement or vacate the premises.
                                    </p>
                                    <p>
                                        Please confirm your intention in writing to the Building Administration Office so that we may either prepare the written Renewal Consent (Article 13.3) or schedule the Property Handover & Utility Clearance inspection (Articles 7 & 10).
                                    </p>

                                    <p style={{ marginTop: '36px' }}>
                                        Sincerely,<br /><br />
                                        ____________________________________<br />
                                        <strong>{selAg.lessorRep || selAg.lessorGM}</strong><br />
                                        {selAg.lessorCompany}
                                    </p>
                                </div>
                            )}

                            {/* ===============================================================
                                TEMPLATE 4: TERMINATION & PROPERTY HANDOVER CLEARANCE FORM
                            ================================================================ */}
                            {docTemplate === 'TERMINATION_CLEARANCE' && (
                                <div>
                                    <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '8px' }}>
                                        Date: {formatHeaderDate(selTerm.vacateDate)}
                                    </div>
                                    <h1 className="doc-title" style={{ textAlign: 'center', fontSize: '14.5pt', fontWeight: 'bold', textDecoration: 'underline', marginBottom: '12px' }}>
                                        LEASE TERMINATION & PROPERTY HANDOVER CLEARANCE CERTIFICATE
                                    </h1>
                                    <p style={{ textAlign: 'center', fontWeight: 'bold', marginBottom: '16px' }}>
                                        (Pursuant to Articles Seven (19–23), Eight (8), Ten, and Twelve of the Contract of Lease)
                                    </p>

                                    <p><strong>Contract Reference:</strong> {selectedContract.contractNumber} &nbsp;|&nbsp; <strong>Lease Period:</strong> {formatDateLong(selectedContract.startDate)} – {formatDateLong(selectedContract.endDate)}</p>
                                    <p><strong>Lessor:</strong> {selAg.lessorCompany}</p>
                                    <p><strong>Lessee (Vacating Tenant):</strong> {selAg.lesseeName || selectedContract.tenantCompanyName} (GM: {selAg.lesseeGM || selectedContract.tenantContactName})</p>
                                    <p><strong>Vacated Premises:</strong> {selectedContract.buildingName}, {selAg.floorNumber}, Room No. <strong>{selAg.roomNumbers || selectedContract.unitName}</strong></p>
                                    <p><strong>Termination / Cancellation Basis:</strong> {selTerm.terminationType}</p>
                                    <p><strong>Actual Evacuation & Handover Date:</strong> {formatDateLong(selTerm.vacateDate)}</p>

                                    <h2 className="article-title" style={{ textAlign: 'center', fontSize: '12.5pt', fontWeight: 'bold', textDecoration: 'underline', marginTop: '14px' }}>
                                        Mandatory Evacuation & Clearance Checklist
                                    </h2>
                                    <ol>
                                        <li><strong>Room Condition & Handover Form Inspection (Art. 7.19 & 10.2):</strong> {selTerm.chkInspection ? '☑ Verified & Cleared' : '☐ Pending'}</li>
                                        <li><strong>Removal of Modifications & Signboards (Art. 8.8 & 10.4):</strong> {selTerm.chkSigns ? '☑ Verified & Cleared' : '☐ Pending'}</li>
                                        <li><strong>Water, Electricity, Telephone & Tax Receipts Submitted (Art. 7.21):</strong> {selTerm.chkBills ? '☑ Verified & Cleared' : '☐ Pending'}</li>
                                        <li><strong>Estimated Unbilled Utility Settlement Paid (Art. 7.22):</strong> {selTerm.chkEstimate ? '☑ Collected' : '☐ Pending'} — Amount: <strong>Birr {Number(selTerm.utilityDeposit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></li>
                                        <li><strong>Damage Repair / Deductible Assessment (Art. 7.20 & 10.3):</strong> <strong>Birr {Number(selTerm.damageCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></li>
                                        <li><strong>Tenant Properties Removed & Keys Returned (Art. 7.18 & 7.23):</strong> {selTerm.chkKeys ? '☑ Keys Returned & Vacated' : '☐ Pending'}</li>
                                    </ol>

                                    <p><strong>Remarks / Notes:</strong> {selTerm.reason}</p>

                                    <table className="sig-table" style={{ width: '100%', marginTop: '28px' }}>
                                        <tbody>
                                            <tr>
                                                <td><strong>Handed Over By (Lessee):</strong><br /><br />Name: {selAg.lesseeGM || selectedContract.tenantContactName}<br /><br />Signature: ________________________</td>
                                                <td><strong>Received & Cleared By (Lessor):</strong><br /><br />Name: {selAg.lessorRep || selAg.lessorGM}<br /><br />Signature: ________________________</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* ===============================================================
                                TEMPLATE 5: ORIGINAL SUMMARY CARD VIEW
                            ================================================================ */}
                            {docTemplate === 'SUMMARY_CARD' && (
                                <div>
                                    <div className="d-flex justify-content-between align-items-start pb-4 border-bottom">
                                        <div>
                                            {settings?.document_header ? (
                                                <img src={settings.document_header} alt="Logo" style={{ maxHeight: '60px', maxWidth: '220px', objectFit: 'contain' }} className="mb-2" />
                                            ) : (
                                                <h3 className="fw-900 text-primary mb-1">{settings?.companyName || selAg.lessorCompany}</h3>
                                            )}
                                            <div className="small text-muted">{settings?.address || selAg.lessorAddress}</div>
                                            <div className="small text-muted">TIN: {settings?.tin || '—'} | Tel: {settings?.phone || selAg.lessorTel}</div>
                                        </div>
                                        <div className="text-end">
                                            <h4 className="fw-900 text-dark mb-1">COMMERCIAL LEASE SUMMARY</h4>
                                            <div className="fw-bold font-monospace text-primary fs-5">{selectedContract.contractNumber}</div>
                                            <div className="small text-muted mt-1">Status: <strong>{selectedContract.status.toUpperCase()}</strong></div>
                                        </div>
                                    </div>

                                    <div className="row g-4 my-4 p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div className="col-6">
                                            <div className="small text-muted text-uppercase fw-bold">Tenant / Lessee:</div>
                                            <h5 className="fw-bold text-dark mt-1 mb-1">{selectedContract.tenantCompanyName}</h5>
                                            <div className="small text-secondary">TIN: {selectedContract.tenantTin || 'Not Provided'}</div>
                                            <div className="small text-secondary">Representative: <strong>{selectedContract.tenantContactName}</strong> ({selectedContract.tenantPhone})</div>
                                        </div>
                                        <div className="col-6">
                                            <div className="small text-muted text-uppercase fw-bold">Leased Premises / Unit:</div>
                                            <h5 className="fw-bold text-dark mt-1 mb-1">{selectedContract.unitName} ({selAg.floorNumber})</h5>
                                            <div className="small text-secondary">Building: <strong>{selectedContract.buildingName}</strong></div>
                                            <div className="small text-secondary">Monthly Rate: <strong>ETB {Number(selectedContract.unitPrice).toLocaleString()} / month (+{selAg.vatPercent}% VAT)</strong></div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer (No Print) */}
                        <div className="modal-footer-premium d-flex justify-content-between align-items-center p-3 no-print" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <div className="small text-muted">
                                Tip: Use <strong>Save Word (.doc)</strong> to edit in Microsoft Word, or <strong>Print / PDF</strong> to save as a PDF.
                            </div>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowDetailsModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================
                MODAL 3: 1-CLICK RENEW CONTRACT AT DUE DATE (CREATES LINKED CONTRACT)
            ==================================================================== */}
            {showRenewModal && renewTarget && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowRenewModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '620px' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium d-flex align-items-center gap-2">
                                <Repeat size={18} className="text-primary" /> Renew Lease Contract ({renewTarget.contractNumber})
                            </h5>
                            <button className="close-btn-premium" onClick={() => setShowRenewModal(false)}>
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleConfirmRenewal} className="modern-form p-4">
                            <div className="p-3 rounded-3 mb-3" style={{ background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: '13px' }}>
                                Recording this renewal will mark <strong>{renewTarget.contractNumber}</strong> ({renewTarget.tenantCompanyName} — {renewTarget.unitName}) as <span className="badge bg-primary">Renewed</span> in your history and automatically create a new linked contract for the new term.
                            </div>
                            <div className="row g-3">
                                <div className="col-md-6">
                                    <label className="form-label">New Start / Effective Date *</label>
                                    <input type="date" className="modern-input" value={renewForm.startDate} onChange={e => setRenewForm({ ...renewForm, startDate: e.target.value })} required />
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label">New Expiry / End Date *</label>
                                    <input type="date" className="modern-input" value={renewForm.endDate} onChange={e => setRenewForm({ ...renewForm, endDate: e.target.value })} required />
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label">New Monthly Rent (ETB, excl. VAT) *</label>
                                    <input type="number" step="0.01" className="modern-input" value={renewForm.unitPrice} onChange={e => setRenewForm({ ...renewForm, unitPrice: e.target.value })} required />
                                    <small className="text-muted">Previous rent: ETB {Number(renewTarget.unitPrice).toLocaleString()}</small>
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label">Renewed Duration Text (Art. 13)</label>
                                    <input type="text" className="modern-input" value={renewForm.durationText} onChange={e => setRenewForm({ ...renewForm, durationText: e.target.value })} />
                                </div>
                                <div className="col-12">
                                    <label className="form-label">Renewal Note / Lessor Written Consent Reference (Art. 13.3)</label>
                                    <input type="text" className="modern-input" value={renewForm.renewalNote} onChange={e => setRenewForm({ ...renewForm, renewalNote: e.target.value })} />
                                </div>
                            </div>
                            <div className="d-flex justify-content-end gap-2 mt-4">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowRenewModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary d-inline-flex align-items-center gap-1">
                                    <CheckCircle size={15} /> Confirm Renewal & Generate New Contract
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ===================================================================
                MODAL 4: CANCEL / TERMINATE CONTRACT & HANDOVER CHECKLIST (ART. 7, 10, 12)
            ==================================================================== */}
            {showTerminateModal && terminateTarget && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowTerminateModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '700px', maxHeight: '92vh', overflowY: 'auto' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium d-flex align-items-center gap-2">
                                <Ban size={18} className="text-danger" /> Terminate / Cancel Contract & Handover ({terminateTarget.contractNumber})
                            </h5>
                            <button className="close-btn-premium" onClick={() => setShowTerminateModal(false)}>
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleConfirmTermination} className="modern-form p-4">
                            <div className="p-3 rounded-3 mb-3" style={{ background: '#fff1f2', border: '1px solid #fecdd3', fontSize: '13px' }}>
                                Recording termination for <strong>{terminateTarget.tenantCompanyName}</strong> ({terminateTarget.unitName}) will mark the contract as <span className="badge bg-danger">Terminated</span>, release the unit status to <strong>Available</strong>, and generate the printable <strong>Handover Clearance Certificate</strong>.
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-md-7">
                                    <label className="form-label">Termination / Cancellation Basis (Art. 12) *</label>
                                    <select className="modern-input" value={terminateForm.terminationType} onChange={e => setTerminateForm({ ...terminateForm, terminationType: e.target.value })}>
                                        <option value="Contract Due Date Reached (Non-Renewal)">1. Contract Due Date Reached (Non-Renewal)</option>
                                        <option value="Mutual Agreement of Both Parties (Art. 12.1.1)">2. Mutual Agreement of Both Parties (Art. 12.1.1)</option>
                                        <option value="3-Month Prior Written Notice (Art. 12.2)">3. 3-Month Prior Written Notice (Art. 12.2)</option>
                                        <option value="Breach of Obligations / Rent Delay > 1 Month (Art. 2.8 & 12.1.2)">4. Breach / Rent Delayed &gt; 1 Month (Art. 2.8 & 12.1.2)</option>
                                    </select>
                                </div>
                                <div className="col-md-5">
                                    <label className="form-label">Actual Evacuation / Handover Date *</label>
                                    <input type="date" className="modern-input" value={terminateForm.vacateDate} onChange={e => setTerminateForm({ ...terminateForm, vacateDate: e.target.value })} required />
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label">Estimated Unbilled Utilities Collected (ETB, Art. 7.22)</label>
                                    <input type="number" step="0.01" className="modern-input" value={terminateForm.utilityDeposit} onChange={e => setTerminateForm({ ...terminateForm, utilityDeposit: e.target.value })} />
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label">Damage Repair Cost Assessment (ETB, Art. 7.20)</label>
                                    <input type="number" step="0.01" className="modern-input" value={terminateForm.damageCost} onChange={e => setTerminateForm({ ...terminateForm, damageCost: e.target.value })} />
                                </div>
                                <div className="col-12">
                                    <label className="form-label">Handover Remarks / Reason</label>
                                    <input type="text" className="modern-input" value={terminateForm.reason} onChange={e => setTerminateForm({ ...terminateForm, reason: e.target.value })} />
                                </div>
                            </div>

                            <div className="fw-bold text-dark small text-uppercase mb-2">Mandatory Evacuation Checklist (Articles 7, 8 & 10):</div>
                            <div className="d-flex flex-column gap-2 mb-3">
                                <label className="d-flex align-items-start gap-2 p-2 rounded border bg-light" style={{ fontSize: '13px', cursor: 'pointer' }}>
                                    <input type="checkbox" className="mt-1" checked={terminateForm.chkInspection} onChange={e => setTerminateForm({ ...terminateForm, chkInspection: e.target.checked })} />
                                    <span><strong>Room Condition Inspected (Art. 7.19 & 10.2):</strong> Checked against original handover form; no unrectified mishandling defects.</span>
                                </label>
                                <label className="d-flex align-items-start gap-2 p-2 rounded border bg-light" style={{ fontSize: '13px', cursor: 'pointer' }}>
                                    <input type="checkbox" className="mt-1" checked={terminateForm.chkSigns} onChange={e => setTerminateForm({ ...terminateForm, chkSigns: e.target.checked })} />
                                    <span><strong>Modifications & Signboards Dismantled (Art. 8.8 & 10.4):</strong> Signs and fixtures removed and wall damages adjusted.</span>
                                </label>
                                <label className="d-flex align-items-start gap-2 p-2 rounded border bg-light" style={{ fontSize: '13px', cursor: 'pointer' }}>
                                    <input type="checkbox" className="mt-1" checked={terminateForm.chkBills} onChange={e => setTerminateForm({ ...terminateForm, chkBills: e.target.checked })} />
                                    <span><strong>Water, Electricity, Telephone & Tax Receipts Presented (Art. 7.21):</strong> Copies of paid utility and tax bills submitted.</span>
                                </label>
                                <label className="d-flex align-items-start gap-2 p-2 rounded border bg-light" style={{ fontSize: '13px', cursor: 'pointer' }}>
                                    <input type="checkbox" className="mt-1" checked={terminateForm.chkEstimate} onChange={e => setTerminateForm({ ...terminateForm, chkEstimate: e.target.checked })} />
                                    <span><strong>Estimated Utility Settlement Paid (Art. 7.22):</strong> Paid estimated water, electricity, and phone charges up to evacuation date.</span>
                                </label>
                                <label className="d-flex align-items-start gap-2 p-2 rounded border bg-light" style={{ fontSize: '13px', cursor: 'pointer' }}>
                                    <input type="checkbox" className="mt-1" checked={terminateForm.chkKeys} onChange={e => setTerminateForm({ ...terminateForm, chkKeys: e.target.checked })} />
                                    <span><strong>Properties Evacuated & Keys Returned (Art. 7.18 & 7.23):</strong> Tenant removed all property and returned keys.</span>
                                </label>
                            </div>

                            <div className="d-flex justify-content-end gap-2 mt-3">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowTerminateModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-danger d-inline-flex align-items-center gap-1" style={{ background: '#dc2626', color: '#fff' }}>
                                    <Ban size={15} /> Record Termination & Open Handover Certificate
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Contracts;
