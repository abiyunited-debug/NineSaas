import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
    Settings as SettingsIcon, Save, Building, MapPin, Hash, Phone, Image, Upload, 
    X as XIcon, Database, Download, Send, CheckCircle, AlertTriangle, ShieldCheck, 
    CreditCard, Plus, Edit2, Trash2, Search, MessageSquare, Check, Copy, RefreshCw, User, FileText 
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import { hasTabPermission, getFirstAllowedTab } from '../utils/authUtils';

const ALL_SETTINGS_TABS = [
    { id: 'General', label: 'General Config', key: 'General Config', icon: <Building size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'ContractTemplate', label: 'Lease Contract Template', key: 'Lease Contract Template', icon: <FileText size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'PaymentMethods', label: 'Payment Methods', key: 'Payment Methods', icon: <CreditCard size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'Modular', label: 'Modular Backup', key: 'Modular Backup', icon: <Database size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'Telegram', label: 'Telegram & Phone SMS', key: 'Telegram Integration', icon: <Send size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'Licensing', label: 'System Subscription', key: 'System Subscription', icon: <ShieldCheck size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> }
];

const EMPTY_CONTRACT_TEMPLATE = {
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
    propertyCity: 'Addis Ababa',
    formerWoredaKebele: '',
    currentSubCityWoreda: '',
    upiNumber: '',
    plotArea: '',
    titleDeedDate: '',
    buildingHouseNo: '',
    floorNumber: '',
    purposeOfUse: 'office purpose only',
    vatPercent: 15,
    advanceMonths: 6,
    paymentGraceDays: 5,
    durationText: 'One year',
    noticePeriodMonths: 3,
    witness1: '',
    witness2: '',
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
    amFormerAddress: '',
    amCurrentAddress: '',
    amTitleDeedDate: '',
    amBuildingFloors: '',
    amFloorNumber: '',
    amPurposeOfUse: 'ለቢሮ አገልግሎት ብቻ',
    amDurationText: 'የአንድ አመት',
    amWitness1: '',
    amWitness2: ''
};

const Settings = ({ user: propUser }) => {
    const { t } = useLanguage();

    const user = propUser || (() => {
        try {
            return JSON.parse(localStorage.getItem('user'));
        } catch (e) {
            return null;
        }
    })();

    const allowedSettingsTabs = ALL_SETTINGS_TABS.filter(tab => hasTabPermission(user, 'settings', tab.id));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'settings', ALL_SETTINGS_TABS.map(t => t.id), 'General'));

    useEffect(() => {
        if (allowedSettingsTabs.length > 0 && !allowedSettingsTabs.some(t => t.id === activeTab)) {
            setActiveTab(allowedSettingsTabs[0].id);
        }
    }, [allowedSettingsTabs, activeTab]);

    const [formData, setFormData] = useState({
        companyName: '',
        address: '',
        tin: '',
        phone: '',
        document_header: null,
        telegramBotToken: '',
        telegramChatId: '',
        smsGatewayMode: 'PHONE_LINK',
        smsGatewayUrl: '',
        smsGatewayUser: '',
        smsGatewayPass: '',
        smsAutoSendDue: 0,
        smsTemplate: 'ሰላም {tenantName}፣ የ{unitName} ({buildingName}) የ{month} የቤት ኪራይ ክፍያ ብር {total} (ደረሰኝ #{invoiceNumber}) የመክፈያ ቀን {dueDate} ({statusText}) ስለሆነ በወቅቱ እንዲከፍሉ በአክብሮት እናሳስባለን። - {companyName}',
        contractTemplate: { ...EMPTY_CONTRACT_TEMPLATE }
    });

    const updateContractTemplateField = (field, value) => {
        setFormData(prev => ({
            ...prev,
            contractTemplate: {
                ...EMPTY_CONTRACT_TEMPLATE,
                ...(prev.contractTemplate || {}),
                [field]: value
            }
        }));
    };
    const [testSmsPhone, setTestSmsPhone] = useState('');
    const [testingSms, setTestingSms] = useState(false);
    const [testSmsResult, setTestSmsResult] = useState({ text: '', type: '', smsUri: '' });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState({ text: '', type: '' });

    // Payment Methods State
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [pmForm, setPmForm] = useState({ id: null, bankName: '', accountNo: '' });
    const [showPmModal, setShowPmModal] = useState(false);

    // DataTables Refs
    const pmTableRef = useRef(null);
    const dtPmRef = useRef(null);

    // Modular Backup State
    const [downloading, setDownloading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedModule, setSelectedModule] = useState('properties');

    // Licensing State
    const [licenseInfo, setLicenseInfo] = useState({ activated: false, expired: true, clientName: '', expiresAt: '', systemSignature: '' });
    const [newLicenseKey, setNewLicenseKey] = useState('');
    const [licActivating, setLicActivating] = useState(false);
    const [licMsg, setLicMsg] = useState({ text: '', type: '' });

    // Telegram Admin Chat ID Detector & Shower State
    const [checkingChatId, setCheckingChatId] = useState(false);
    const [detectedChats, setDetectedChats] = useState([]);
    const [chatIdStatus, setChatIdStatus] = useState({ text: '', type: '', canForceDrop: false });
    const [testingNotification, setTestingNotification] = useState(false);
    const [testNotifResult, setTestNotifResult] = useState({ text: '', type: '' });
    const [copiedChatId, setCopiedChatId] = useState(null);

    const API_SETTINGS = `${API_URL}/settings`;
    const API_BACKUP = `${API_URL}/backup`;
    const API_TELEGRAM = `${API_URL}/telegram`;
    const API_PM = `${API_URL}/payment-methods`;

    // Helper to get active Chat IDs as clean array
    const currentChatIds = (formData.telegramChatId || '')
        .toString()
        .split(/[\s,;\n\r]+/)
        .map(id => id.trim())
        .filter(Boolean);

    const toggleChatId = (idToAdd) => {
        const strId = String(idToAdd).trim();
        if (!strId) return;
        const exists = currentChatIds.includes(strId);
        let updated;
        if (exists) {
            updated = currentChatIds.filter(id => id !== strId);
        } else {
            updated = [...currentChatIds, strId];
        }
        setFormData(prev => ({ ...prev, telegramChatId: updated.join(', ') }));
    };

    const removeChatId = (idToRemove) => {
        const updated = currentChatIds.filter(id => id !== idToRemove);
        setFormData(prev => ({ ...prev, telegramChatId: updated.join(', ') }));
    };

    const addAllDetectedChats = () => {
        const newIds = detectedChats.map(c => String(c.chatId).trim()).filter(Boolean);
        const merged = Array.from(new Set([...currentChatIds, ...newIds]));
        setFormData(prev => ({ ...prev, telegramChatId: merged.join(', ') }));
    };

    const handleCheckChatId = async (forceDrop = false) => {
        if (!formData.telegramBotToken) {
            setChatIdStatus({ text: 'Please enter a Telegram Bot Token first.', type: 'warning' });
            return;
        }
        setCheckingChatId(true);
        setChatIdStatus({ text: '', type: '' });
        try {
            const res = await axios.get(`${API_TELEGRAM}/check-chat-id`, {
                params: {
                    botToken: formData.telegramBotToken,
                    forceDropWebhook: forceDrop
                }
            });

            if (res.data.success && res.data.chats && res.data.chats.length > 0) {
                setDetectedChats(res.data.chats);
                setChatIdStatus({
                    text: `✅ ${res.data.message || `Detected ${res.data.chats.length} chat(s)!`}`,
                    type: 'success'
                });
                if (currentChatIds.length === 0 && res.data.chats.length === 1) {
                    setFormData(prev => ({ ...prev, telegramChatId: String(res.data.chats[0].chatId) }));
                }
            } else if (res.data.isWebhookActive) {
                setDetectedChats(res.data.chats || []);
                setChatIdStatus({
                    text: res.data.message || 'Telegram webhook is active. Send any message to your bot on Telegram, then click Check again.',
                    type: 'warning',
                    canForceDrop: true
                });
            } else {
                setDetectedChats([]);
                setChatIdStatus({
                    text: res.data.message || 'No recent messages found. Please send "/start" or "hello" to your bot on Telegram, then click Check again.',
                    type: 'info'
                });
            }
        } catch (err) {
            setDetectedChats([]);
            setChatIdStatus({
                text: err.response?.data?.message || err.message || 'Failed to check Telegram chat ID.',
                type: 'error'
            });
        } finally {
            setCheckingChatId(false);
        }
    };

    const handleSendTestNotification = async () => {
        if (!formData.telegramBotToken || !formData.telegramChatId) {
            setTestNotifResult({ text: 'Both Bot Token and Admin Chat ID are required.', type: 'error' });
            return;
        }
        setTestingNotification(true);
        setTestNotifResult({ text: '', type: '' });
        try {
            const res = await axios.post(`${API_TELEGRAM}/test-notification`, {
                botToken: formData.telegramBotToken,
                chatId: formData.telegramChatId
            });
            setTestNotifResult({ text: `✅ ${res.data.message}`, type: 'success' });
            setTimeout(() => setTestNotifResult({ text: '', type: '' }), 6000);
        } catch (err) {
            setTestNotifResult({ 
                text: `❌ ${err.response?.data?.message || err.message}`, 
                type: 'error' 
            });
        } finally {
            setTestingNotification(false);
        }
    };

    const handleSendTestSms = async () => {
        if (!testSmsPhone.trim()) {
            setTestSmsResult({ text: 'Please enter a test phone number (e.g. 0911223344).', type: 'error', smsUri: '' });
            return;
        }
        setTestingSms(true);
        setTestSmsResult({ text: '', type: '', smsUri: '' });
        try {
            const res = await axios.post(`${API_SETTINGS}/test-sms`, {
                phone: testSmsPhone.trim(),
                smsGatewayMode: formData.smsGatewayMode || 'PHONE_LINK',
                smsGatewayUrl: formData.smsGatewayUrl || '',
                smsGatewayUser: formData.smsGatewayUser || '',
                smsGatewayPass: formData.smsGatewayPass || ''
            });
            if (res.data.mode === 'PHONE_LINK' && res.data.smsUri) {
                setTestSmsResult({
                    text: '✅ Opening your Phone SMS app with the pre-filled test message...',
                    type: 'success',
                    smsUri: res.data.smsUri
                });
                window.location.href = res.data.smsUri;
            } else {
                setTestSmsResult({
                    text: `✅ ${res.data.message || 'Test SMS sent via your phone gateway!'}`,
                    type: 'success',
                    smsUri: res.data.smsUri || ''
                });
            }
        } catch (err) {
            setTestSmsResult({
                text: `❌ ${err.response?.data?.message || err.message}`,
                type: 'error',
                smsUri: ''
            });
        } finally {
            setTestingSms(false);
        }
    };

    useEffect(() => {
        fetchSettings();
        fetchPaymentMethods();
    }, []);

    const fetchSettings = async () => {
        try {
            const res = await axios.get(API_SETTINGS);
            const data = res.data || {};
            setFormData({
                ...data,
                contractTemplate: {
                    ...EMPTY_CONTRACT_TEMPLATE,
                    ...(data.contractTemplate || {})
                }
            });
            setLoading(false);
        } catch (err) {
            console.error('Error fetching settings:', err);
            setLoading(false);
        }
    };

    const fetchPaymentMethods = async () => {
        try {
            const res = await axios.get(API_PM);
            setPaymentMethods(res.data);
        } catch (err) {
            console.error('Error fetching payment methods:', err);
        }
    };

    // DataTable for Payment Methods
    useEffect(() => {
        if (loading || activeTab !== 'PaymentMethods') return;
        const timer = setTimeout(() => {
            if (pmTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(pmTableRef.current)) {
                    try { window.$(pmTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtPmRef.current = window.$(pmTableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 10,
                    order: [[0, 'asc']],
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Payment_Methods', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Payment_Methods', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Payment_Methods', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No payment methods registered yet.' },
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
        }, 150);
        return () => {
            clearTimeout(timer);
            if (dtPmRef.current) {
                try { dtPmRef.current.destroy(false); dtPmRef.current = null; } catch(e){}
            }
        };
    }, [paymentMethods, activeTab, loading]);

    const fetchLicenseStatus = async () => {
        try {
            const res = await axios.get(`${API_URL}/license/status`);
            setLicenseInfo({
                activated: res.data.activated,
                expired: res.data.expired,
                clientName: res.data.clientName,
                expiresAt: res.data.expiresAt,
                systemSignature: res.data.systemSignature
            });
        } catch (e) {
            console.error('Error fetching license status:', e);
        }
    };

    const handleActivateNewKey = async (e) => {
        e.preventDefault();
        if (!newLicenseKey.trim()) return;
        setLicActivating(true);
        setLicMsg({ text: '', type: '' });
        try {
            const res = await axios.post(`${API_URL}/license/activate`, { licenseKey: newLicenseKey.trim() });
            setLicMsg({ text: `✅ ${res.data.message || 'Activated successfully!'}`, type: 'success' });
            setNewLicenseKey('');
            fetchLicenseStatus();
        } catch (err) {
            setLicMsg({ text: `❌ ${err.response?.data?.message || 'Activation failed.'}`, type: 'error' });
        } finally {
            setLicActivating(false);
        }
    };

    useEffect(() => {
        if (activeTab === 'Licensing') {
            fetchLicenseStatus();
        }
    }, [activeTab]);

    const handleLogoUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        if (!file.type.startsWith('image/')) {
            setMsg({ text: 'Please select a valid image file.', type: 'error' });
            return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            setFormData({ ...formData, document_header: event.target.result });
        };
        reader.readAsDataURL(file);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        setMsg({ text: '', type: '' });
        try {
            await axios.put(API_SETTINGS, formData);
            setMsg({ text: 'Settings updated successfully!', type: 'success' });
            setTimeout(() => setMsg({ text: '', type: '' }), 3000);
        } catch (err) {
            setMsg({ text: 'Error updating settings. Please try again.', type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    // --- Payment Methods CRUD ---
    const handleSavePM = async (e) => {
        e.preventDefault();
        try {
            if (pmForm.id) {
                await axios.put(`${API_PM}/${pmForm.id}`, pmForm);
                setMsg({ text: 'Payment method updated successfully!', type: 'success' });
            } else {
                await axios.post(API_PM, pmForm);
                setMsg({ text: 'Payment method added successfully!', type: 'success' });
            }
            setShowPmModal(false);
            setPmForm({ id: null, bankName: '', accountNo: '' });
            fetchPaymentMethods();
            setTimeout(() => setMsg({ text: '', type: '' }), 3000);
        } catch (err) {
            setMsg({ text: 'Failed to save payment method', type: 'error' });
        }
    };

    const handleDeletePM = async (id) => {
        if (!window.confirm('Are you sure you want to delete this payment method?')) return;
        try {
            await axios.delete(`${API_PM}/${id}`);
            setMsg({ text: 'Payment method deleted successfully!', type: 'success' });
            fetchPaymentMethods();
            setTimeout(() => setMsg({ text: '', type: '' }), 3000);
        } catch (err) {
            setMsg({ text: 'Failed to delete payment method', type: 'error' });
        }
    };

    // --- Modular Backup ---
    const handleModuleExport = async () => {
        try {
            setDownloading(true);
            const res = await axios.get(`${API_BACKUP}/export?module=${selectedModule}&format=json`);
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `NinePMG_${selectedModule}_${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            setMsg({ text: `Exported ${selectedModule} successfully!`, type: 'success' });
            setTimeout(() => setMsg({ text: '', type: '' }), 3000);
        } catch (err) {
            setMsg({ text: 'Error generating backup. Please try again.', type: 'error' });
        } finally {
            setDownloading(false);
        }
    };

    const handleModuleImport = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (window.confirm(`Are you sure you want to restore ${selectedModule}? Current data will be replaced.`)) {
            setUploading(true);
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const parsedData = JSON.parse(event.target.result);
                    await axios.post(`${API_BACKUP}/import`, { data: parsedData.data });
                    setMsg({ text: `${selectedModule} restored successfully!`, type: 'success' });
                    fetchSettings();
                } catch (err) {
                    setMsg({ text: 'Error importing backup. Please verify file format.', type: 'error' });
                } finally {
                    setUploading(false);
                }
            };
            reader.readAsText(file);
        }
    };

    if (loading) {
        return (
            <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '60vh' }}>
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="container-fluid p-4" style={{ maxWidth: '1400px' }}>
            {/* Header */}
            <div className="d-flex align-items-center justify-content-between mb-4">
                <div>
                    <h2 className="fw-800 mb-1 d-flex align-items-center gap-2">
                        <SettingsIcon className="text-primary" size={28} />
                        Nine PMG Settings
                    </h2>
                    <p className="text-muted small mb-0">Manage system parameters, banking payment methods, backups, and subscriptions.</p>
                </div>
                {activeTab === 'PaymentMethods' && (
                    <button 
                        className="btn-modern btn-primary"
                        onClick={() => { setPmForm({ id: null, bankName: '', accountNo: '' }); setShowPmModal(true); }}
                    >
                        <Plus size={16} /> Add Payment Method
                    </button>
                )}
            </div>

            {/* Notification Feedback */}
            {msg.text && (
                <div className={`alert ${msg.type === 'success' ? 'alert-success' : 'alert-danger'} border-0 shadow-sm d-flex align-items-center gap-2 mb-4`} style={{ borderRadius: '12px' }}>
                    {msg.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    <div style={{ flex: 1 }}>{msg.text}</div>
                    <button type="button" className="btn-close" onClick={() => setMsg({ text: '', type: '' })}></button>
                </div>
            )}

            {/* Responsive Tabs Header */}
            <div className="mb-4">
                <ResponsiveTabs activeLabel={activeTab}>
                    {allowedSettingsTabs.map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                            onClick={() => setActiveTab(tab.id)}
                        >
                            {tab.icon}
                            {tab.label}
                        </button>
                    ))}
                </ResponsiveTabs>
            </div>

            {/* Tab Contents */}
            <div className="tab-content">
                {/* GENERAL CONFIG */}
                {activeTab === 'General' && hasTabPermission(user, 'settings', 'General') && (
                    <form onSubmit={handleSave}>
                        <div className="row g-4">
                            <div className="col-md-6">
                                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px', height: '100%' }}>
                                    <div className="card-body p-4">
                                        <div className="d-flex align-items-center gap-2 mb-4">
                                            <Building size={18} className="text-primary" />
                                            <h5 className="mb-0 fw-800">Building / Company Identity</h5>
                                        </div>
                                        
                                        <div className="form-group mb-3">
                                            <label className="form-label text-muted small fw-bold">Company / Building Name</label>
                                            <input 
                                                className="modern-input" 
                                                value={formData.companyName || ''} 
                                                onChange={e => setFormData({ ...formData, companyName: e.target.value })} 
                                                required 
                                            />
                                        </div>
                                        
                                        <div className="form-group mb-3">
                                            <label className="form-label text-muted small fw-bold">Business Address</label>
                                            <input 
                                                className="modern-input" 
                                                value={formData.address || ''} 
                                                onChange={e => setFormData({ ...formData, address: e.target.value })} 
                                                required 
                                            />
                                        </div>

                                        <div className="row">
                                            <div className="col-md-6">
                                                <div className="form-group mb-3">
                                                    <label className="form-label text-muted small fw-bold">TIN Number</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.tin || ''} 
                                                        onChange={e => setFormData({ ...formData, tin: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-6">
                                                <div className="form-group mb-3">
                                                    <label className="form-label text-muted small fw-bold">Phone Number</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.phone || ''} 
                                                        onChange={e => setFormData({ ...formData, phone: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="col-md-6">
                                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px', height: '100%' }}>
                                    <div className="card-body p-4">
                                        <div className="d-flex align-items-center gap-2 mb-4">
                                            <Image size={18} className="text-primary" />
                                            <h5 className="mb-0 fw-800">Visual Branding & Invoice Logo</h5>
                                        </div>

                                        <div className="branding-upload-container" style={{ position: 'relative' }}>
                                            {formData.document_header ? (
                                                <div style={{ position: 'relative', width: '100%', height: '160px', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                                                    <img src={formData.document_header} alt="Branding Header" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                                    <button 
                                                        type="button"
                                                        onClick={() => setFormData({ ...formData, document_header: null })}
                                                        style={{ position: 'absolute', top: '8px', right: '8px', background: '#ef4444', color: 'white', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                                                    >
                                                        <XIcon size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div 
                                                    onClick={() => document.getElementById('logo-upload').click()}
                                                    className="glass-panel"
                                                    style={{ width: '100%', height: '160px', border: '2px dashed #cbd5e1', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.4)', gap: '8px', color: '#64748b', transition: 'all 0.2s' }}
                                                >
                                                    <Upload size={28} />
                                                    <span className="small fw-700">Upload Document Logo / Header</span>
                                                    <span style={{ fontSize: '11px' }}>Displayed on printed commercial lease invoices</span>
                                                </div>
                                            )}
                                            <input id="logo-upload" type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogoUpload} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="col-12 d-flex justify-content-end">
                                <button 
                                    type="submit" 
                                    className="btn-modern btn-primary px-5 py-3 shadow-lg" 
                                    style={{ borderRadius: '12px' }}
                                    disabled={saving}
                                >
                                    {saving ? 'Saving...' : <><Save size={18} className="me-2" /> Save Configuration</>}
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                {/* LEASE CONTRACT TEMPLATE TAB */}
                {activeTab === 'ContractTemplate' && hasTabPermission(user, 'settings', 'ContractTemplate') && (() => {
                    const ct = { ...EMPTY_CONTRACT_TEMPLATE, ...(formData.contractTemplate || {}) };
                    return (
                        <form onSubmit={handleSave}>
                            <div className="row g-4">
                                <div className="col-12">
                                    <div className="alert alert-info small mb-0" style={{ borderRadius: '12px' }}>
                                        Configure your company&apos;s default <strong>English &amp; Amharic Lease Contract Template</strong> here. Every new lease contract you create will automatically pre-fill with these Lessor, Representative, Property/Title Deed, Default Terms, and Witness details.
                                    </div>
                                </div>

                                {/* 1. English Lessor & Representative */}
                                <div className="col-lg-6">
                                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '16px' }}>
                                        <div className="card-body p-4">
                                            <h5 className="fw-800 text-dark mb-3">1. English Lessor &amp; Representative</h5>
                                            <div className="row g-3">
                                                <div className="col-12">
                                                    <label className="form-label fw-bold small">Lessor Company / Landlord Name</label>
                                                    <input className="form-control" placeholder={formData.companyName || 'e.g. Horizon Tower PLC'} value={ct.lessorCompany || ''} onChange={e => updateContractTemplateField('lessorCompany', e.target.value)} />
                                                </div>
                                                <div className="col-md-7">
                                                    <label className="form-label fw-bold small">General Manager Name</label>
                                                    <input className="form-control" placeholder="e.g. Ato Abebe Kebede" value={ct.lessorGM || ''} onChange={e => updateContractTemplateField('lessorGM', e.target.value)} />
                                                </div>
                                                <div className="col-md-5">
                                                    <label className="form-label fw-bold small">GM Nationality</label>
                                                    <input className="form-control" value={ct.lessorGMNationality || ''} onChange={e => updateContractTemplateField('lessorGMNationality', e.target.value)} />
                                                </div>
                                                <div className="col-md-8">
                                                    <label className="form-label fw-bold small">Lessor Address</label>
                                                    <input className="form-control" placeholder={formData.address || 'Addis Ababa, Bole Sub City...'} value={ct.lessorAddress || ''} onChange={e => updateContractTemplateField('lessorAddress', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Lessor Tel</label>
                                                    <input className="form-control" placeholder={formData.phone || '011-...'} value={ct.lessorTel || ''} onChange={e => updateContractTemplateField('lessorTel', e.target.value)} />
                                                </div>
                                                <div className="col-md-7">
                                                    <label className="form-label fw-bold small">Representative Name (Optional)</label>
                                                    <input className="form-control" value={ct.lessorRep || ''} onChange={e => updateContractTemplateField('lessorRep', e.target.value)} />
                                                </div>
                                                <div className="col-md-5">
                                                    <label className="form-label fw-bold small">Rep. Nationality</label>
                                                    <input className="form-control" value={ct.lessorRepNationality || ''} onChange={e => updateContractTemplateField('lessorRepNationality', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">POA Number</label>
                                                    <input className="form-control" value={ct.lessorPoaNo || ''} onChange={e => updateContractTemplateField('lessorPoaNo', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">POA Date</label>
                                                    <input className="form-control" placeholder="e.g. 25/06/2018 (Eth.Calendar)" value={ct.lessorPoaDate || ''} onChange={e => updateContractTemplateField('lessorPoaDate', e.target.value)} />
                                                </div>
                                                <div className="col-md-8">
                                                    <label className="form-label fw-bold small">Rep. Address</label>
                                                    <input className="form-control" value={ct.lessorRepAddress || ''} onChange={e => updateContractTemplateField('lessorRepAddress', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Rep. Tel</label>
                                                    <input className="form-control" value={ct.lessorRepTel || ''} onChange={e => updateContractTemplateField('lessorRepTel', e.target.value)} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 2. Amharic Lessor & Representative */}
                                <div className="col-lg-6">
                                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '16px' }}>
                                        <div className="card-body p-4">
                                            <h5 className="fw-800 text-dark mb-3">2. Amharic Lessor &amp; Representative (የአከራይ ዝርዝር)</h5>
                                            <div className="row g-3">
                                                <div className="col-12">
                                                    <label className="form-label fw-bold small">የአከራይ ድርጅት / ባለቤት ስም</label>
                                                    <input className="form-control" placeholder="ለምሳሌ፡ ሆራይዘን ታወር ኃላ/የተ/የግ/ማህበር" value={ct.amLessorCompany || ''} onChange={e => updateContractTemplateField('amLessorCompany', e.target.value)} />
                                                </div>
                                                <div className="col-md-7">
                                                    <label className="form-label fw-bold small">ዋና ሥራ አስኪያጅ ስም</label>
                                                    <input className="form-control" value={ct.amLessorGM || ''} onChange={e => updateContractTemplateField('amLessorGM', e.target.value)} />
                                                </div>
                                                <div className="col-md-5">
                                                    <label className="form-label fw-bold small">ዜግነት</label>
                                                    <input className="form-control" value={ct.amLessorGMNationality || ''} onChange={e => updateContractTemplateField('amLessorGMNationality', e.target.value)} />
                                                </div>
                                                <div className="col-md-8">
                                                    <label className="form-label fw-bold small">የአከራይ አድራሻ</label>
                                                    <input className="form-control" value={ct.amLessorAddress || ''} onChange={e => updateContractTemplateField('amLessorAddress', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">ስልክ ቁጥር</label>
                                                    <input className="form-control" value={ct.amLessorTel || ''} onChange={e => updateContractTemplateField('amLessorTel', e.target.value)} />
                                                </div>
                                                <div className="col-md-7">
                                                    <label className="form-label fw-bold small">የአከራይ ወኪል ስም (አማራጭ)</label>
                                                    <input className="form-control" value={ct.amLessorRep || ''} onChange={e => updateContractTemplateField('amLessorRep', e.target.value)} />
                                                </div>
                                                <div className="col-md-5">
                                                    <label className="form-label fw-bold small">የወኪል ዜግነት</label>
                                                    <input className="form-control" value={ct.amLessorRepNationality || ''} onChange={e => updateContractTemplateField('amLessorRepNationality', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">የውክልና ቁጥር</label>
                                                    <input className="form-control" value={ct.amLessorPoaNo || ''} onChange={e => updateContractTemplateField('amLessorPoaNo', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">የውክልና ቀን</label>
                                                    <input className="form-control" value={ct.amLessorPoaDate || ''} onChange={e => updateContractTemplateField('amLessorPoaDate', e.target.value)} />
                                                </div>
                                                <div className="col-md-8">
                                                    <label className="form-label fw-bold small">የወኪል አድራሻ</label>
                                                    <input className="form-control" value={ct.amLessorRepAddress || ''} onChange={e => updateContractTemplateField('amLessorRepAddress', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">የወኪል ስልክ</label>
                                                    <input className="form-control" value={ct.amLessorRepTel || ''} onChange={e => updateContractTemplateField('amLessorRepTel', e.target.value)} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 3. Property & Title Deed Defaults */}
                                <div className="col-lg-6">
                                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '16px' }}>
                                        <div className="card-body p-4">
                                            <h5 className="fw-800 text-dark mb-3">3. Building &amp; Title Deed Defaults (Article 1 &amp; 3)</h5>
                                            <div className="row g-3">
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">City</label>
                                                    <input className="form-control" value={ct.propertyCity || ''} onChange={e => updateContractTemplateField('propertyCity', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">UPI / Parcel No</label>
                                                    <input className="form-control" value={ct.upiNumber || ''} onChange={e => updateContractTemplateField('upiNumber', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Plot Area (m²)</label>
                                                    <input className="form-control" value={ct.plotArea || ''} onChange={e => updateContractTemplateField('plotArea', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">Former Woreda / Kebele (EN)</label>
                                                    <input className="form-control" value={ct.formerWoredaKebele || ''} onChange={e => updateContractTemplateField('formerWoredaKebele', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">Current Sub-City / Woreda (EN)</label>
                                                    <input className="form-control" value={ct.currentSubCityWoreda || ''} onChange={e => updateContractTemplateField('currentSubCityWoreda', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">House No</label>
                                                    <input className="form-control" value={ct.buildingHouseNo || ''} onChange={e => updateContractTemplateField('buildingHouseNo', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Title Deed Date (EN)</label>
                                                    <input className="form-control" value={ct.titleDeedDate || ''} onChange={e => updateContractTemplateField('titleDeedDate', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Default Purpose (EN)</label>
                                                    <input className="form-control" value={ct.purposeOfUse || ''} onChange={e => updateContractTemplateField('purposeOfUse', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">የቀድሞ አድራሻ (AM)</label>
                                                    <input className="form-control" value={ct.amFormerAddress || ''} onChange={e => updateContractTemplateField('amFormerAddress', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">የአሁኑ አድራሻ (AM)</label>
                                                    <input className="form-control" value={ct.amCurrentAddress || ''} onChange={e => updateContractTemplateField('amCurrentAddress', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">የካርታ ቀን (AM)</label>
                                                    <input className="form-control" value={ct.amTitleDeedDate || ''} onChange={e => updateContractTemplateField('amTitleDeedDate', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">የህንፃው ፎቅ (AM)</label>
                                                    <input className="form-control" placeholder="ለምሳሌ፡ ባለ 7 ፎቅ ህንፃ" value={ct.amBuildingFloors || ''} onChange={e => updateContractTemplateField('amBuildingFloors', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">የአገልግሎት ዓላማ (AM)</label>
                                                    <input className="form-control" value={ct.amPurposeOfUse || ''} onChange={e => updateContractTemplateField('amPurposeOfUse', e.target.value)} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 4. Default Lease Terms & Witnesses */}
                                <div className="col-lg-6">
                                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '16px' }}>
                                        <div className="card-body p-4">
                                            <h5 className="fw-800 text-dark mb-3">4. Default Lease Terms &amp; Witnesses (Article 2 &amp; 13)</h5>
                                            <div className="row g-3">
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">VAT (%)</label>
                                                    <input type="number" className="form-control" value={ct.vatPercent ?? 15} onChange={e => updateContractTemplateField('vatPercent', Number(e.target.value))} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Advance Months</label>
                                                    <input type="number" className="form-control" value={ct.advanceMonths ?? 6} onChange={e => updateContractTemplateField('advanceMonths', Number(e.target.value))} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Grace Days</label>
                                                    <input type="number" className="form-control" value={ct.paymentGraceDays ?? 5} onChange={e => updateContractTemplateField('paymentGraceDays', Number(e.target.value))} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Notice Period (Months)</label>
                                                    <input type="number" className="form-control" value={ct.noticePeriodMonths ?? 3} onChange={e => updateContractTemplateField('noticePeriodMonths', Number(e.target.value))} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">Duration Text (EN)</label>
                                                    <input className="form-control" value={ct.durationText || ''} onChange={e => updateContractTemplateField('durationText', e.target.value)} />
                                                </div>
                                                <div className="col-md-4">
                                                    <label className="form-label fw-bold small">የውል ጊዜ (AM)</label>
                                                    <input className="form-control" value={ct.amDurationText || ''} onChange={e => updateContractTemplateField('amDurationText', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">Default Witness 1 (EN)</label>
                                                    <input className="form-control" value={ct.witness1 || ''} onChange={e => updateContractTemplateField('witness1', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">Default Witness 2 (EN)</label>
                                                    <input className="form-control" value={ct.witness2 || ''} onChange={e => updateContractTemplateField('witness2', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">ምስክር 1 (AM)</label>
                                                    <input className="form-control" value={ct.amWitness1 || ''} onChange={e => updateContractTemplateField('amWitness1', e.target.value)} />
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label fw-bold small">ምስክር 2 (AM)</label>
                                                    <input className="form-control" value={ct.amWitness2 || ''} onChange={e => updateContractTemplateField('amWitness2', e.target.value)} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="col-12 d-flex justify-content-end">
                                    <button
                                        type="submit"
                                        className="btn-modern btn-primary px-5 py-3 shadow-lg"
                                        style={{ borderRadius: '12px' }}
                                        disabled={saving}
                                    >
                                        {saving ? 'Saving...' : <><Save size={18} className="me-2" /> Save Lease Contract Template</>}
                                    </button>
                                </div>
                            </div>
                        </form>
                    );
                })()}

                {/* PAYMENT METHODS TAB */}
                {activeTab === 'PaymentMethods' && hasTabPermission(user, 'settings', 'PaymentMethods') && (
                    <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                        <div className="card-body p-4">
                            <div className="d-flex justify-content-between align-items-center mb-4">
                                <div>
                                    <h5 className="fw-800 text-dark mb-1">Company Bank & Payment Accounts</h5>
                                    <p className="text-muted small mb-0">These bank accounts appear on tenant rent invoices and are used for payment recording.</p>
                                </div>
                            </div>

                            <div key={`pm-dt-${paymentMethods.length}`} className="table-responsive">
                                <table ref={pmTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                    <thead>
                                        <tr className="text-muted small text-uppercase">
                                            <th>ID</th>
                                            <th>Bank / Method Name</th>
                                            <th>Account Number / IBAN</th>
                                            <th className="no-export text-end">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paymentMethods.map(pm => (
                                            <tr key={pm.id}>
                                                <td className="fw-bold text-secondary">#{pm.id}</td>
                                                <td className="fw-bold text-dark flex items-center gap-2">
                                                    <CreditCard size={16} className="text-primary" /> {pm.bankName}
                                                </td>
                                                <td className="font-monospace text-primary fw-bold">{pm.accountNo}</td>
                                                <td className="text-end">
                                                    <div className="btn-group">
                                                        <button className="btn btn-sm btn-outline-secondary" title="Edit" onClick={() => { setPmForm(pm); setShowPmModal(true); }}>
                                                            <Edit2 size={14} />
                                                        </button>
                                                        <button className="btn btn-sm btn-outline-danger" title="Delete" onClick={() => handleDeletePM(pm.id)}>
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODULAR BACKUP */}
                {activeTab === 'Modular' && hasTabPermission(user, 'settings', 'Modular') && (
                    <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                        <div className="card-body p-5">
                            <div className="text-center mb-5">
                                <div style={{ width: '60px', height: '60px', background: '#f0fdf4', color: '#16a34a', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                                    <Database size={32} />
                                </div>
                                <h4 className="fw-800 text-success">Modular Backup & Restore</h4>
                                <p className="text-muted mx-auto" style={{ maxWidth: '600px' }}>
                                    Export or restore specific building management datasets safely.
                                </p>
                            </div>
                            
                            <div className="d-flex justify-content-center mb-5">
                                <div style={{ maxWidth: '420px', width: '100%' }}>
                                    <label className="form-label text-muted small fw-bold">Select Dataset / Module</label>
                                    <select 
                                        className="modern-input"
                                        value={selectedModule}
                                        onChange={(e) => setSelectedModule(e.target.value)}
                                    >
                                        <option value="properties">Properties (Buildings, Units, Unit Types)</option>
                                        <option value="tenants">Tenants Directory</option>
                                        <option value="contracts">Lease Contracts</option>
                                        <option value="billing">Billing (Invoices, Utility Bills, Payment Methods)</option>
                                        <option value="users">System Users & Roles</option>
                                        <option value="settings">Settings (Configuration, Branding, License)</option>
                                        <option value="full_database">Full Database (All Tables)</option>
                                    </select>
                                </div>
                            </div>

                            <div className="row justify-content-center g-4">
                                <div className="col-md-5">
                                    <button 
                                        onClick={handleModuleExport}
                                        className="btn-modern btn-secondary py-3 w-100 shadow-sm d-flex align-items-center justify-content-center gap-2"
                                        style={{ borderRadius: '12px' }}
                                        disabled={downloading}
                                    >
                                        <Download size={18} /> {downloading ? 'Downloading...' : `Download ${selectedModule} Backup`}
                                    </button>
                                </div>
                                <div className="col-md-5">
                                    <input type="file" id="module_upload" style={{ display: 'none' }} accept=".json" onChange={handleModuleImport} />
                                    <button 
                                        onClick={() => document.getElementById('module_upload').click()}
                                        className="btn-modern btn-warning py-3 w-100 shadow-sm d-flex align-items-center justify-content-center gap-2"
                                        style={{ borderRadius: '12px', background: '#f59e0b', color: 'white', border: 'none' }}
                                        disabled={uploading}
                                    >
                                        <Upload size={18} /> {uploading ? 'Restoring...' : `Restore ${selectedModule} Data`}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* TELEGRAM INTEGRATION */}
                {activeTab === 'Telegram' && hasTabPermission(user, 'settings', 'Telegram') && (
                    <form onSubmit={handleSave}>
                        <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                            <div className="card-body p-5">
                                <div className="text-center mb-5">
                                    <div style={{ width: '60px', height: '60px', background: '#e0f2fe', color: '#0ea5e9', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                                        <Send size={32} />
                                    </div>
                                    <h4 className="fw-800" style={{ color: '#0369a1' }}>Telegram Integration</h4>
                                    <p className="text-muted mx-auto" style={{ maxWidth: '600px' }}>
                                        Configure your Telegram Bot token and chat ID to receive instant alerts for expiring leases, tenant inquiries, and billing reminders.
                                    </p>
                                </div>

                                <div className="row g-4 justify-content-center">
                                    <div className="col-md-8">
                                        <div className="form-group mb-4">
                                            <label className="form-label text-muted small fw-bold">Telegram Bot Token</label>
                                            <input 
                                                type="password"
                                                className="modern-input" 
                                                placeholder="Enter your Bot Token from @BotFather"
                                                value={formData.telegramBotToken || ''} 
                                                onChange={e => setFormData({ ...formData, telegramBotToken: e.target.value })} 
                                            />
                                        </div>

                                        <div className="form-group mb-4">
                                            <div className="d-flex justify-content-between align-items-center mb-1 flex-wrap gap-2">
                                                <div className="d-flex align-items-center gap-2">
                                                    <label className="form-label text-muted small fw-bold mb-0">Admin Chat ID(s)</label>
                                                    <span className="badge bg-secondary-subtle text-secondary" style={{ fontSize: '0.72rem' }}>
                                                        {currentChatIds.length} configured
                                                    </span>
                                                </div>
                                                <div className="d-flex gap-2">
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                                                        style={{ fontSize: '0.78rem', borderRadius: '8px', padding: '4px 10px', fontWeight: 600 }}
                                                        onClick={() => handleCheckChatId(false)}
                                                        disabled={checkingChatId}
                                                        title="Detect recent chat IDs from users who messaged the bot"
                                                    >
                                                        <Search size={14} className={checkingChatId ? 'animate-spin' : ''} />
                                                        {checkingChatId ? 'Detecting...' : 'Detect / Check Admin Chat ID'}
                                                    </button>
                                                    {currentChatIds.length > 0 && (
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                                                            style={{ fontSize: '0.78rem', borderRadius: '8px', padding: '4px 10px', fontWeight: 600 }}
                                                            onClick={handleSendTestNotification}
                                                            disabled={testingNotification}
                                                            title={`Send a test notification to all ${currentChatIds.length} admin chat(s)`}
                                                        >
                                                            <Send size={14} className={testingNotification ? 'animate-spin' : ''} />
                                                            {testingNotification ? 'Sending...' : `Test Alert (${currentChatIds.length})`}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="input-group">
                                                <input 
                                                    className="modern-input" 
                                                    placeholder="e.g. 123456789, 987654321 (separate multiple with commas)"
                                                    value={formData.telegramChatId || ''} 
                                                    onChange={e => setFormData({ ...formData, telegramChatId: e.target.value })} 
                                                />
                                                {formData.telegramChatId && (
                                                    <button
                                                        type="button"
                                                        className="btn btn-outline-secondary"
                                                        style={{ borderTopRightRadius: '10px', borderBottomRightRadius: '10px', fontSize: '0.8rem' }}
                                                        onClick={() => {
                                                            navigator.clipboard.writeText(formData.telegramChatId);
                                                            setCopiedChatId('current');
                                                            setTimeout(() => setCopiedChatId(null), 2000);
                                                        }}
                                                        title="Copy all Chat IDs"
                                                    >
                                                        {copiedChatId === 'current' ? <><Check size={14} className="text-success" /> Copied</> : <Copy size={14} />}
                                                    </button>
                                                )}
                                            </div>

                                            {/* Configured Admin IDs Pills */}
                                            {currentChatIds.length > 0 && (
                                                <div className="d-flex flex-wrap align-items-center gap-1.5 mt-2">
                                                    <span className="small text-muted me-1" style={{ fontSize: '0.75rem', fontWeight: 600 }}>Active Admins:</span>
                                                    {currentChatIds.map((cid, i) => (
                                                        <span 
                                                            key={i} 
                                                            className="badge d-inline-flex align-items-center gap-1.5 py-1.5 px-2.5 rounded-pill font-monospace"
                                                            style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.78rem' }}
                                                        >
                                                            <span>ID: {cid}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => removeChatId(cid)}
                                                                style={{ background: 'transparent', border: 'none', color: '#1d4ed8', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                                                title={`Remove ${cid}`}
                                                            >
                                                                <XIcon size={12} />
                                                            </button>
                                                        </span>
                                                    ))}
                                                    {currentChatIds.length > 1 && (
                                                        <button
                                                            type="button"
                                                            className="btn btn-link btn-sm text-danger p-0 ms-1"
                                                            style={{ fontSize: '0.75rem', textDecoration: 'none' }}
                                                            onClick={() => setFormData(prev => ({ ...prev, telegramChatId: '' }))}
                                                        >
                                                            Clear All
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {/* Instructions Tip */}
                                            <div className="mt-2 p-2.5 rounded-3 bg-light border" style={{ fontSize: '0.8rem', color: '#475569' }}>
                                                <strong>👉 How to add multiple Admins:</strong>
                                                <ol className="mb-0 mt-1 ps-3" style={{ lineHeight: '1.45' }}>
                                                    <li>Ask each admin to open Telegram, find your bot, and send <code>/start</code>.</li>
                                                    <li>Click <strong>Detect / Check Admin Chat ID</strong> above.</li>
                                                    <li>Click <strong>+ Add to Admins</strong> on each detected sender, or use <strong>+ Add All</strong>. You can also paste comma-separated IDs directly.</li>
                                                </ol>
                                            </div>

                                            {/* Status Message */}
                                            {chatIdStatus.text && (
                                                <div className={`alert alert-${chatIdStatus.type === 'error' ? 'danger' : chatIdStatus.type === 'warning' ? 'warning' : chatIdStatus.type === 'success' ? 'success' : 'info'} border-0 py-2 px-3 small mt-3 d-flex align-items-center justify-content-between`} style={{ borderRadius: '10px' }}>
                                                    <div className="d-flex align-items-center gap-2">
                                                        {chatIdStatus.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                                                        <span>{chatIdStatus.text}</span>
                                                    </div>
                                                    {chatIdStatus.canForceDrop && (
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-warning ms-2"
                                                            style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: '6px' }}
                                                            onClick={() => handleCheckChatId(true)}
                                                        >
                                                            Sync Directly
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {/* Test Notification Feedback */}
                                            {testNotifResult.text && (
                                                <div className={`alert ${testNotifResult.type === 'success' ? 'alert-success' : 'alert-danger'} border-0 py-2 px-3 small mt-2 d-flex align-items-center gap-2`} style={{ borderRadius: '10px' }}>
                                                    {testNotifResult.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                                                    <span>{testNotifResult.text}</span>
                                                </div>
                                            )}

                                            {/* ADMIN CHAT ID SHOWER VIEWER */}
                                            {detectedChats.length > 0 && (
                                                <div className="mt-3 p-3 rounded-4 border shadow-sm" style={{ background: '#f8fafc', borderColor: '#cbd5e1' }}>
                                                    <div className="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom flex-wrap gap-2">
                                                        <span className="fw-bold small text-dark d-flex align-items-center gap-1.5">
                                                            <MessageSquare size={16} className="text-primary" />
                                                            Detected Recent Senders &amp; Chat IDs ({detectedChats.length})
                                                        </span>
                                                        <div className="d-flex gap-2">
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-primary py-0.5 px-2.5"
                                                                style={{ fontSize: '0.75rem', borderRadius: '6px', fontWeight: 600 }}
                                                                onClick={addAllDetectedChats}
                                                                title="Add all detected Chat IDs to the admin list"
                                                            >
                                                                + Add All ({detectedChats.length})
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="d-flex flex-column gap-2" style={{ maxHeight: '250px', overflowY: 'auto' }}>
                                                        {detectedChats.map((c, idx) => {
                                                            const isSelected = currentChatIds.includes(String(c.chatId));
                                                            const displayName = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.title || 'Telegram User';
                                                            return (
                                                                <div 
                                                                    key={idx} 
                                                                    className="p-2.5 rounded-3 border bg-white d-flex align-items-center justify-content-between gap-3"
                                                                    style={{ borderColor: isSelected ? '#3b82f6' : '#e2e8f0', background: isSelected ? '#eff6ff' : '#fff' }}
                                                                >
                                                                    <div className="d-flex align-items-center gap-2.5 overflow-hidden">
                                                                        <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: isSelected ? '#3b82f6' : '#dbeafe', color: isSelected ? '#fff' : '#1d4ed8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontWeight: 700, fontSize: '0.85rem' }}>
                                                                            {c.username ? c.username.slice(0, 2).toUpperCase() : displayName.slice(0, 2).toUpperCase()}
                                                                        </div>
                                                                        <div className="text-truncate">
                                                                            <div className="d-flex align-items-center gap-1.5 flex-wrap">
                                                                                <strong className="text-dark small">{displayName}</strong>
                                                                                {c.username && <span className="text-muted small">(@{c.username})</span>}
                                                                                <span className="badge bg-secondary-subtle text-dark font-monospace" style={{ fontSize: '0.75rem' }}>
                                                                                    ID: {c.chatId}
                                                                                </span>
                                                                                {isSelected && (
                                                                                    <span className="badge bg-primary text-white" style={{ fontSize: '0.68rem' }}>
                                                                                        Configured Admin
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <div className="text-muted text-truncate" style={{ fontSize: '0.72rem' }}>
                                                                                Last message: <em>"{c.text}"</em> • {new Date(c.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    <div className="d-flex align-items-center gap-1.5 flex-shrink-0">
                                                                        <button
                                                                            type="button"
                                                                            className="btn btn-sm btn-outline-secondary p-1 px-2"
                                                                            style={{ fontSize: '0.75rem', borderRadius: '6px' }}
                                                                            onClick={() => {
                                                                                navigator.clipboard.writeText(String(c.chatId));
                                                                                setCopiedChatId(c.chatId);
                                                                                setTimeout(() => setCopiedChatId(null), 2000);
                                                                            }}
                                                                            title="Copy ID"
                                                                        >
                                                                            {copiedChatId === c.chatId ? <Check size={13} className="text-success" /> : <Copy size={13} />}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            className={`btn btn-sm ${isSelected ? 'btn-outline-danger' : 'btn-primary'} py-1 px-2.5`}
                                                                            style={{ fontSize: '0.75rem', borderRadius: '6px', fontWeight: 600 }}
                                                                            onClick={() => toggleChatId(c.chatId)}
                                                                        >
                                                                            {isSelected ? '✕ Remove' : '+ Add ID'}
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* FREE PHONE SMS GATEWAY SECTION */}
                                        <div className="p-4 border rounded-4 mb-4" style={{ background: '#f8fafc', borderColor: '#cbd5e1' }}>
                                            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                                                <div className="d-flex align-items-center gap-2.5">
                                                    <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                        <Phone size={21} />
                                                    </div>
                                                    <div>
                                                        <h5 className="fw-800 text-dark mb-0" style={{ fontSize: '1.05rem' }}>
                                                            Tenant SMS Reminders (100% Free Using Your Phone SIM)
                                                        </h5>
                                                        <span className="text-muted small">
                                                            Send rent due reminders directly to tenants' phone numbers using your own phone / Ethio Telecom / Safaricom SIM card — zero third-party SMS fees.
                                                        </span>
                                                    </div>
                                                </div>
                                                <span className="badge bg-success-subtle text-success border border-success-subtle px-2.5 py-1.5 fw-bold">
                                                    ✓ Free SIM SMS
                                                </span>
                                            </div>

                                            {/* Gateway Mode Selector */}
                                            <div className="form-group mb-3">
                                                <label className="form-label fw-bold text-secondary small">
                                                    Select How Your Phone Sends SMS
                                                </label>
                                                <select
                                                    className="modern-input"
                                                    value={formData.smsGatewayMode || 'PHONE_LINK'}
                                                    onChange={e => setFormData({ ...formData, smsGatewayMode: e.target.value })}
                                                >
                                                    <option value="PHONE_LINK">
                                                        📱 Mode 1: Direct Phone SMS App / Windows Phone Link (No Extra App Needed — 1-Click Open & Send)
                                                    </option>
                                                    <option value="ANDROID_WIFI">
                                                        📶 Mode 2: Free Android Gateway App over Wi-Fi (100% Automatic Background SMS via Local IP)
                                                    </option>
                                                    <option value="TEXTBEE">
                                                        🌐 Mode 3: TextBee.dev Free Android App (100% Automatic Background SMS Anywhere via Internet)
                                                    </option>
                                                    <option value="CUSTOM_HTTP">
                                                        ⚙️ Mode 4: Custom Phone HTTP Webhook URL
                                                    </option>
                                                </select>
                                            </div>

                                            {/* Mode-Specific Instructions & Inputs */}
                                            {(formData.smsGatewayMode || 'PHONE_LINK') === 'PHONE_LINK' && (
                                                <div className="p-3 rounded-3 mb-3 border" style={{ background: '#ffffff', fontSize: '0.83rem' }}>
                                                    <div className="fw-bold text-primary mb-1">💡 How Direct Phone SMS Mode Works:</div>
                                                    <ul className="mb-0 ps-3 text-muted">
                                                        <li>When you click <strong>SMS</strong> on any due invoice (from your phone browser or PC linked with <strong>Windows Phone Link</strong>), it opens your phone's native Messages app with the tenant's phone number and pre-filled Amharic/English rent reminder ready to tap Send.</li>
                                                        <li>Works immediately with zero installation or setup.</li>
                                                    </ul>
                                                </div>
                                            )}

                                            {formData.smsGatewayMode === 'ANDROID_WIFI' && (
                                                <div className="p-3 rounded-3 mb-3 border" style={{ background: '#ffffff' }}>
                                                    <div className="fw-bold text-success small mb-2">
                                                        📶 Free Android Local Wi-Fi Gateway Setup (Automatic Sending):
                                                    </div>
                                                    <ol className="small text-muted ps-3 mb-3">
                                                        <li>Install the free open-source Android app <strong>"SMS Gateway for Android™" (by CAPCOM6)</strong> or <strong>"Traccar SMS Gateway"</strong> on your Android phone connected to your office Wi-Fi.</li>
                                                        <li>Turn on <strong>Local Server</strong> in the app and copy the URL shown on your phone screen (e.g. <code>http://192.168.1.50:8080/message</code>) along with the username/password if shown.</li>
                                                    </ol>
                                                    <div className="row g-2">
                                                        <div className="col-md-6">
                                                            <label className="form-label small fw-bold text-secondary mb-1">Phone Gateway Local URL *</label>
                                                            <input
                                                                className="modern-input"
                                                                placeholder="e.g. http://192.168.1.50:8080/message"
                                                                value={formData.smsGatewayUrl || ''}
                                                                onChange={e => setFormData({ ...formData, smsGatewayUrl: e.target.value })}
                                                            />
                                                        </div>
                                                        <div className="col-md-3">
                                                            <label className="form-label small fw-bold text-secondary mb-1">Username (if any)</label>
                                                            <input
                                                                className="modern-input"
                                                                placeholder="sms"
                                                                value={formData.smsGatewayUser || ''}
                                                                onChange={e => setFormData({ ...formData, smsGatewayUser: e.target.value })}
                                                            />
                                                        </div>
                                                        <div className="col-md-3">
                                                            <label className="form-label small fw-bold text-secondary mb-1">Password / Token</label>
                                                            <input
                                                                type="password"
                                                                className="modern-input"
                                                                placeholder="••••••••"
                                                                value={formData.smsGatewayPass || ''}
                                                                onChange={e => setFormData({ ...formData, smsGatewayPass: e.target.value })}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {formData.smsGatewayMode === 'TEXTBEE' && (
                                                <div className="p-3 rounded-3 mb-3 border" style={{ background: '#ffffff' }}>
                                                    <div className="fw-bold text-success small mb-2">
                                                        🌐 TextBee.dev Free Android SIM Gateway Setup (Works Even Outside Office Wi-Fi):
                                                    </div>
                                                    <ol className="small text-muted ps-3 mb-3">
                                                        <li>Download the free open-source <strong>TextBee</strong> Android app from <code>textbee.dev</code> and sign in.</li>
                                                        <li>Copy your <strong>Device ID</strong> and <strong>API Key</strong> and paste them below. The system will send SMS through your phone's SIM automatically!</li>
                                                    </ol>
                                                    <div className="row g-2">
                                                        <div className="col-md-6">
                                                            <label className="form-label small fw-bold text-secondary mb-1">TextBee Device ID *</label>
                                                            <input
                                                                className="modern-input"
                                                                placeholder="e.g. 65f1a2b3c4d5e6f7a8b9c0d1"
                                                                value={formData.smsGatewayUser || ''}
                                                                onChange={e => setFormData({ ...formData, smsGatewayUser: e.target.value })}
                                                            />
                                                        </div>
                                                        <div className="col-md-6">
                                                            <label className="form-label small fw-bold text-secondary mb-1">TextBee API Key *</label>
                                                            <input
                                                                type="password"
                                                                className="modern-input"
                                                                placeholder="Your TextBee API Key"
                                                                value={formData.smsGatewayPass || ''}
                                                                onChange={e => setFormData({ ...formData, smsGatewayPass: e.target.value })}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {formData.smsGatewayMode === 'CUSTOM_HTTP' && (
                                                <div className="p-3 rounded-3 mb-3 border" style={{ background: '#ffffff' }}>
                                                    <div className="row g-2">
                                                        <div className="col-md-8">
                                                            <label className="form-label small fw-bold text-secondary mb-1">Custom HTTP POST Gateway URL *</label>
                                                            <input
                                                                className="modern-input"
                                                                placeholder="https://your-phone-gateway.local/send"
                                                                value={formData.smsGatewayUrl || ''}
                                                                onChange={e => setFormData({ ...formData, smsGatewayUrl: e.target.value })}
                                                            />
                                                        </div>
                                                        <div className="col-md-4">
                                                            <label className="form-label small fw-bold text-secondary mb-1">Bearer Token / API Key (Optional)</label>
                                                            <input
                                                                type="password"
                                                                className="modern-input"
                                                                placeholder="Optional token"
                                                                value={formData.smsGatewayPass || ''}
                                                                onChange={e => setFormData({ ...formData, smsGatewayPass: e.target.value })}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Automatic Daily Due-Date SMS Toggle */}
                                            {formData.smsGatewayMode && formData.smsGatewayMode !== 'PHONE_LINK' && (
                                                <div className="form-check form-switch mb-3 p-3 rounded-3 border bg-white d-flex align-items-center justify-content-between">
                                                    <div>
                                                        <label className="form-check-label fw-bold text-dark d-block" htmlFor="smsAutoSendSwitch">
                                                            🤖 Automatically Send Daily SMS to Tenants When Invoice is Due (≤ 15 Days) or Overdue
                                                        </label>
                                                        <small className="text-muted">
                                                            When enabled, the system automatically texts each tenant with an upcoming or overdue invoice once per day using your connected phone.
                                                        </small>
                                                    </div>
                                                    <input
                                                        className="form-check-input ms-3"
                                                        type="checkbox"
                                                        id="smsAutoSendSwitch"
                                                        style={{ width: '44px', height: '22px', cursor: 'pointer' }}
                                                        checked={Boolean(Number(formData.smsAutoSendDue))}
                                                        onChange={e => setFormData({ ...formData, smsAutoSendDue: e.target.checked ? 1 : 0 })}
                                                    />
                                                </div>
                                            )}

                                            {/* Customizable SMS Message Template */}
                                            <div className="form-group mb-3">
                                                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
                                                    <label className="form-label fw-bold text-secondary small mb-0">
                                                        Tenant SMS Message Template
                                                    </label>
                                                    <div className="d-flex gap-1.5">
                                                        <button
                                                            type="button"
                                                            className="btn btn-xs btn-outline-primary py-0.5 px-2"
                                                            style={{ fontSize: '0.73rem', borderRadius: '6px' }}
                                                            onClick={() => setFormData({
                                                                ...formData,
                                                                smsTemplate: 'ሰላም {tenantName}፣ የ{unitName} ({buildingName}) የ{month} የቤት ኪራይ ክፍያ ብር {total} (ደረሰኝ #{invoiceNumber}) የመክፈያ ቀን {dueDate} ({statusText}) ስለሆነ በወቅቱ እንዲከፍሉ በአክብሮት እናሳስባለን። - {companyName}'
                                                            })}
                                                        >
                                                            🇪🇹 Amharic Template
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-xs btn-outline-secondary py-0.5 px-2"
                                                            style={{ fontSize: '0.73rem', borderRadius: '6px' }}
                                                            onClick={() => setFormData({
                                                                ...formData,
                                                                smsTemplate: 'Dear {tenantName}, this is a friendly reminder from {companyName} that rent of ETB {total} for {unitName} ({buildingName}), Invoice #{invoiceNumber} ({month}), is due on {dueDate} ({statusText}). Thank you!'
                                                            })}
                                                        >
                                                            🇬🇧 English Template
                                                        </button>
                                                    </div>
                                                </div>
                                                <textarea
                                                    rows="3"
                                                    className="modern-input"
                                                    value={formData.smsTemplate || ''}
                                                    onChange={e => setFormData({ ...formData, smsTemplate: e.target.value })}
                                                    placeholder="Enter SMS template..."
                                                />
                                                <div className="text-muted mt-1" style={{ fontSize: '0.73rem' }}>
                                                    Available placeholders: <code>{'{tenantName}'}</code>, <code>{'{unitName}'}</code>, <code>{'{buildingName}'}</code>, <code>{'{invoiceNumber}'}</code>, <code>{'{month}'}</code>, <code>{'{total}'}</code>, <code>{'{dueDate}'}</code>, <code>{'{statusText}'}</code>, <code>{'{companyName}'}</code>
                                                </div>
                                            </div>

                                            {/* Test Phone SMS Box */}
                                            <div className="p-3 rounded-3 border bg-white">
                                                <label className="form-label small fw-bold text-secondary mb-1">
                                                    Test Your Phone SMS Setup
                                                </label>
                                                <div className="d-flex flex-column flex-sm-row gap-2">
                                                    <input
                                                        type="tel"
                                                        className="modern-input"
                                                        placeholder="Enter test phone number (e.g. 0911223344)"
                                                        value={testSmsPhone}
                                                        onChange={e => setTestSmsPhone(e.target.value)}
                                                    />
                                                    <button
                                                        type="button"
                                                        className="btn-modern btn-primary d-flex align-items-center justify-content-center gap-2 flex-shrink-0 px-4"
                                                        style={{ borderRadius: '10px', background: '#059669', border: 'none' }}
                                                        disabled={testingSms}
                                                        onClick={handleSendTestSms}
                                                    >
                                                        <MessageSquare size={16} />
                                                        {testingSms ? 'Testing...' : 'Send Test SMS'}
                                                    </button>
                                                </div>
                                                {testSmsResult.text && (
                                                    <div className={`alert ${testSmsResult.type === 'success' ? 'alert-success' : 'alert-danger'} py-2 px-3 small mt-2 mb-0 d-flex align-items-center justify-content-between`}>
                                                        <span>{testSmsResult.text}</span>
                                                        {testSmsResult.smsUri && (
                                                            <a href={testSmsResult.smsUri} className="btn btn-xs btn-success py-0.5 px-2 fw-bold">
                                                                Open SMS App
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="d-flex justify-content-end gap-3">
                                            <button 
                                                type="submit" 
                                                className="btn-modern btn-primary px-5 py-3 shadow-lg" 
                                                style={{ borderRadius: '12px' }}
                                                disabled={saving}
                                            >
                                                {saving ? 'Saving...' : <><Save size={18} className="me-2" /> Save Notification & SMS Settings</>}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </form>
                )}

                {/* LICENSING */}
                {activeTab === 'Licensing' && hasTabPermission(user, 'settings', 'Licensing') && (
                    <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                        <div className="card-body p-5">
                            <div className="text-center mb-5">
                                <div style={{ width: '60px', height: '60px', background: '#f0fdf4', color: '#16a34a', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                                    <ShieldCheck size={32} />
                                </div>
                                <h4 className="fw-800 text-success">System Subscription & Licensing</h4>
                                <p className="text-muted mx-auto" style={{ maxWidth: '600px' }}>
                                    Manage your system activation status, view subscription details, or renew your subscription key.
                                </p>
                            </div>

                            <div className="row g-4 justify-content-center">
                                <div className="col-md-8">
                                    <div className="p-4 border rounded-4 bg-light mb-4">
                                        <h6 className="fw-bold mb-3">Current License Status</h6>
                                        <div className="row g-3">
                                            <div className="col-sm-6">
                                                <span className="small text-muted d-block">Activation Status</span>
                                                <span className={`badge ${licenseInfo.activated ? 'bg-success' : 'bg-danger'} py-2 px-3 fw-bold mt-1`} style={{ fontSize: '0.85rem' }}>
                                                    {licenseInfo.activated ? '✅ Activated / Active' : '❌ Expired / Inactive'}
                                                </span>
                                            </div>
                                            <div className="col-sm-6">
                                                <span className="small text-muted d-block">Registered Client</span>
                                                <strong className="text-secondary mt-1 d-block" style={{ fontSize: '1rem' }}>{licenseInfo.clientName || 'N/A'}</strong>
                                            </div>
                                            <div className="col-sm-6">
                                                <span className="small text-muted d-block">Expiration Date</span>
                                                <strong className="text-secondary mt-1 d-block" style={{ fontSize: '1rem' }}>
                                                    {licenseInfo.expiresAt ? new Date(licenseInfo.expiresAt).toLocaleDateString() : 'N/A'}
                                                </strong>
                                            </div>
                                            <div className="col-sm-6">
                                                <span className="small text-muted d-block">Hardware Signature (This Machine)</span>
                                                <div className="d-flex align-items-center gap-2 mt-1">
                                                    <code className="text-primary fw-bold" style={{ fontSize: '0.9rem' }}>{licenseInfo.systemSignature}</code>
                                                    <button 
                                                        type="button" 
                                                        onClick={() => {
                                                            navigator.clipboard.writeText(licenseInfo.systemSignature);
                                                            alert('Signature copied!');
                                                        }} 
                                                        className="btn btn-sm btn-outline-primary py-0 px-2" 
                                                        style={{ fontSize: '0.75rem' }}
                                                    >Copy</button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <form onSubmit={handleActivateNewKey} className="border p-4 rounded-4" style={{ background: '#fff' }}>
                                        <h6 className="fw-bold mb-3">Update / Renew Subscription Key</h6>
                                        <div className="form-group mb-3">
                                            <label className="form-label text-muted small fw-bold">Paste New License Key</label>
                                            <textarea 
                                                rows="4" 
                                                className="modern-input" 
                                                placeholder="Paste key here..."
                                                value={newLicenseKey}
                                                onChange={e => setNewLicenseKey(e.target.value)}
                                                required
                                                style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}
                                            />
                                        </div>
                                        {licMsg.text && (
                                            <div className={`alert ${licMsg.type === 'success' ? 'alert-success' : 'alert-danger'} p-2 small border-0 mb-3`} style={{ borderRadius: '8px' }}>
                                                {licMsg.text}
                                            </div>
                                        )}
                                        <button 
                                            type="submit" 
                                            className="btn-modern btn-primary py-3 w-100 shadow-sm" 
                                            style={{ borderRadius: '12px', border: 'none' }}
                                            disabled={licActivating}
                                        >
                                            {licActivating ? 'Verifying...' : '🔗 Update License Key'}
                                        </button>
                                    </form>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal: Add/Edit Payment Method */}
            {showPmModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowPmModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '480px' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">{pmForm.id ? 'Edit Bank Account' : 'Add Bank Account'}</h5>
                            <button className="close-btn-premium" onClick={() => setShowPmModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSavePM} className="modern-form p-4">
                            <div className="form-group mb-3">
                                <label className="form-label">Bank or Method Name *</label>
                                <input 
                                    className="modern-input" 
                                    value={pmForm.bankName} 
                                    onChange={e => setPmForm({ ...pmForm, bankName: e.target.value })} 
                                    required 
                                    placeholder="e.g. Commercial Bank of Ethiopia (CBE), Telebirr" 
                                />
                            </div>
                            <div className="form-group mb-4">
                                <label className="form-label">Account Number / Reference *</label>
                                <input 
                                    className="modern-input" 
                                    value={pmForm.accountNo} 
                                    onChange={e => setPmForm({ ...pmForm, accountNo: e.target.value })} 
                                    required 
                                    placeholder="e.g. 100012345678" 
                                />
                            </div>
                            <div className="d-flex justify-content-end gap-2">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowPmModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary">Save Account</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Settings;
