import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Settings as SettingsIcon, Save, Building, MapPin, Hash, Phone, FileText, CheckCircle, Image, Upload, X as XIcon, Database, Download, AlertTriangle, Send, ShieldCheck, CreditCard, Edit2, Trash2, Plus, Search, Landmark, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';

const ALL_SETTINGS_TABS = [
    { id: 'General', label: 'General Config', key: 'General Config' },
    { id: 'PaymentMethods', label: 'Payment Methods', key: 'Payment Methods', icon: <CreditCard size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'Modular', label: 'Modular Backup', key: 'Modular Backup' },
    { id: 'Telegram', label: 'Telegram Integration', key: 'Telegram Integration' },
    { id: 'Backup', label: 'Period Close', key: 'Period Close' },
    { id: 'Licensing', label: 'System Subscription', key: 'System Subscription' }
];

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
        salesHeader: '',
        purchaseHeader: '',
        orderHeader: '',
        proformaHeader: '',
        deliveryHeader: '',
        document_header: null,
        telegramBotToken: '',
        telegramChatId: ''
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState({ text: '', type: '' });
    const [webhookStatus, setWebhookStatus] = useState(null); // null | {ok, url, message}
    const [settingWebhook, setSettingWebhook] = useState(false);

    const [downloading, setDownloading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [selectedModule, setSelectedModule] = useState('inventory');

    const [licenseInfo, setLicenseInfo] = useState({ activated: false, expired: true, clientName: '', expiresAt: '', systemSignature: '' });
    const [newLicenseKey, setNewLicenseKey] = useState('');
    const [licActivating, setLicActivating] = useState(false);
    const [licMsg, setLicMsg] = useState({ text: '', type: '' });

    // Payment Methods State
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [pmLoading, setPmLoading] = useState(false);
    const [pmFormData, setPmFormData] = useState({ id: null, name: '', AccountNo: '' });
    const [pmSaving, setPmSaving] = useState(false);
    const [pmFilter, setPmFilter] = useState('');

    const API_SETTINGS = `${API_URL}/settings`;
    const API_BACKUP = `${API_URL}/backup`;
    const API_TELEGRAM = `${API_URL}/telegram`;
    const API_SALES = `${API_URL}/sales`;

    useEffect(() => {
        fetchSettings();
        fetchPaymentMethods();
    }, []);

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

    const fetchSettings = async () => {
        try {
            const res = await axios.get(API_SETTINGS);
            setFormData(res.data);
            setLoading(false);
            // Also fetch current webhook info
            try {
                const wh = await axios.get(`${API_URL}/telegram/webhook-info`);
                if (wh.data.success) setWebhookStatus(wh.data.info);
            } catch (_) {}
        } catch (err) {
            console.error('Error fetching settings:', err);
            setLoading(false);
        }
    };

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

    const handleSetupWebhook = async () => {
        setSettingWebhook(true);
        try {
            const res = await axios.get(`${API_TELEGRAM}/setup-webhook`);
            if (res.data.success) {
                setMsg({ text: `✅ Webhook registered: ${res.data.webhookUrl}`, type: 'success' });
                // Refresh webhook info
                const wh = await axios.get(`${API_TELEGRAM}/webhook-info`);
                if (wh.data.success) setWebhookStatus(wh.data.info);
            } else {
                setMsg({ text: `❌ Failed: ${res.data.message}`, type: 'error' });
            }
        } catch (err) {
            setMsg({ text: `❌ Error: ${err.response?.data?.message || err.message}`, type: 'error' });
        } finally {
            setSettingWebhook(false);
            setTimeout(() => setMsg({ text: '', type: '' }), 8000);
        }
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

    const handleBackupDownload = async () => {
        try {
            setDownloading(true);
            const res = await axios.get(`${API_BACKUP}/export?type=ending_balance&format=json`);
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `Ending_Balance_Snapshot_${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            setMsg({ text: 'Snapshot downloaded successfully!', type: 'success' });
            setTimeout(() => setMsg({ text: '', type: '' }), 3000);
        } catch (err) {
            setMsg({ text: 'Error generating snapshot. Please try again.', type: 'error' });
        } finally {
            setDownloading(false);
        }
    };

    const handleNewPeriodUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (window.confirm("WARNING: This will permanently wipe all historical transactions, periods, orders, and deliveries. It will seed the uploaded quantities as the ONLY beginning balance. Proceed?")) {
            setUploading(true);
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const parsedData = JSON.parse(event.target.result);
                    await axios.post(`${API_BACKUP}/import?mode=new_period`, { data: parsedData.data });
                    setMsg({ text: 'New period started successfully! All histories wiped.', type: 'success' });
                    setFormData({...formData}); // Refresh UI loosely
                } catch (err) {
                    setMsg({ text: 'Error importing snapshot. Ensure file is correct.', type: 'error' });
                } finally {
                    setUploading(false);
                }
            };
            reader.readAsText(file);
        }
    };

    const handleModuleExport = async () => {
        try {
            setDownloading(true);
            const res = await axios.get(`${API_BACKUP}/export?module=${selectedModule}&format=json`);
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `Backup_${selectedModule}_${new Date().toISOString().split('T')[0]}.json`;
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

        if (window.confirm(`WARNING: This will replace all data in the "${selectedModule}" module. Proceed?`)) {
            setUploading(true);
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const parsedData = JSON.parse(event.target.result);
                    await axios.post(`${API_BACKUP}/import?mode=restore`, { data: parsedData.data });
                    setMsg({ text: `Restored ${selectedModule} successfully!`, type: 'success' });
                    setTimeout(() => setMsg({ text: '', type: '' }), 3000);
                } catch (err) {
                    setMsg({ text: 'Error importing backup. Ensure file is correct.', type: 'error' });
                } finally {
                    setUploading(false);
                }
            };
            reader.readAsText(file);
        }
    };

    const fetchPaymentMethods = async () => {
        try {
            setPmLoading(true);
            const res = await axios.get(`${API_SALES}/payment-methods`);
            setPaymentMethods(res.data || []);
        } catch (err) {
            console.error('Error fetching payment methods:', err);
        } finally {
            setPmLoading(false);
        }
    };

    const handleSavePM = async (e) => {
        e.preventDefault();
        if (!pmFormData.name.trim()) return;
        setPmSaving(true);
        try {
            if (pmFormData.id) {
                await axios.put(`${API_SALES}/payment-methods/${pmFormData.id}`, {
                    name: pmFormData.name.trim(),
                    AccountNo: pmFormData.AccountNo ? pmFormData.AccountNo.trim() : ''
                });
                setMsg({ text: 'Payment method updated successfully!', type: 'success' });
            } else {
                await axios.post(`${API_SALES}/payment-methods`, {
                    name: pmFormData.name.trim(),
                    AccountNo: pmFormData.AccountNo ? pmFormData.AccountNo.trim() : ''
                });
                setMsg({ text: 'Payment method added successfully!', type: 'success' });
            }
            setPmFormData({ id: null, name: '', AccountNo: '' });
            fetchPaymentMethods();
            setTimeout(() => setMsg({ text: '', type: '' }), 4000);
        } catch (err) {
            setMsg({ text: err.response?.data?.error || err.message || 'Error saving payment method', type: 'error' });
            setTimeout(() => setMsg({ text: '', type: '' }), 4000);
        } finally {
            setPmSaving(false);
        }
    };

    const handleDeletePM = async (pm) => {
        if (!window.confirm(`Are you sure you want to delete payment method "${pm.name}"?`)) return;
        try {
            await axios.delete(`${API_SALES}/payment-methods/${pm.id}`);
            setMsg({ text: `Payment method "${pm.name}" deleted successfully!`, type: 'success' });
            if (pmFormData.id === pm.id) {
                setPmFormData({ id: null, name: '', AccountNo: '' });
            }
            fetchPaymentMethods();
            setTimeout(() => setMsg({ text: '', type: '' }), 4000);
        } catch (err) {
            setMsg({ text: err.response?.data?.error || err.message || 'Error deleting payment method', type: 'error' });
            setTimeout(() => setMsg({ text: '', type: '' }), 4000);
        }
    };

    const filteredPaymentMethods = paymentMethods.filter(pm => {
        if (!pmFilter.trim()) return true;
        const q = pmFilter.toLowerCase();
        return (pm.name && pm.name.toLowerCase().includes(q)) || 
               (pm.AccountNo && pm.AccountNo.toLowerCase().includes(q));
    });

    if (loading) return (
        <div className="d-flex justify-content-center align-items-center" style={{ height: '80vh' }}>
            <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading...</span>
            </div>
        </div>
    );

    return (
        <div className="page-relative-root">
            <div className="p-4">
                    <div className="d-flex align-items-center gap-3 mb-4">
                        <div style={{ backgroundColor: 'var(--odoo-primary)', color: 'white', padding: '12px', borderRadius: '12px' }}>
                            <SettingsIcon size={24} />
                        </div>
                        <div>
                            <h2 className="mb-0" style={{ fontWeight: 800, color: '#1e293b' }}>{t('settings.title', 'Global Settings')}</h2>
                            <p className="text-muted mb-0">{t('settings.subtitle', 'Manage company information and document presentation')}</p>
                        </div>
                    </div>

                    {allowedSettingsTabs.length > 0 && (
                        <ResponsiveTabs activeLabel={activeTab}>
                            {allowedSettingsTabs.map(tab => (
                                <button
                                    key={tab.id}
                                    className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                    onClick={() => {
                                        setActiveTab(tab.id);
                                        if (tab.id === 'PaymentMethods') fetchPaymentMethods();
                                    }}
                                >
                                    {tab.icon}
                                    {t(tab.key, tab.label)}
                                </button>
                            ))}
                        </ResponsiveTabs>
                    )}

                    {allowedSettingsTabs.length === 0 && (
                        <div className="alert alert-warning text-center p-5 my-4" style={{ borderRadius: '12px' }}>
                            <AlertTriangle className="mb-2 text-warning" size={36} />
                            <h5 className="fw-bold">Access Restricted</h5>
                            <p className="text-muted mb-0">You do not have permission to access any settings tabs.</p>
                        </div>
                    )}

                    {msg.text && (
                        <div className={`alert ${msg.type === 'success' ? 'alert-success' : 'alert-danger'} border-0 shadow-sm mb-4 d-flex align-items-center gap-2`} style={{ borderRadius: '12px' }}>
                            {msg.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                            {msg.text}
                        </div>
                    )}

                    {activeTab === 'General' && hasTabPermission(user, 'settings', 'General') && (
                    <form onSubmit={handleSave}>
                        <div className="row g-4">
                            {/* Company Information */}
                            <div className="col-md-6">
                                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px', height: '100%' }}>
                                    <div className="card-body p-4">
                                        <div className="d-flex align-items-center gap-2 mb-4">
                                            <Building size={18} className="text-primary" />
                                            <h5 className="mb-0 fw-800">Company Identity</h5>
                                        </div>
                                        
                                        <div className="form-group mb-3">
                                            <label className="form-label text-muted small fw-bold">Company Name</label>
                                            <input 
                                                className="modern-input" 
                                                value={formData.companyName} 
                                                onChange={e => setFormData({ ...formData, companyName: e.target.value })} 
                                                required 
                                            />
                                        </div>
                                        
                                        <div className="form-group mb-3">
                                            <label className="form-label text-muted small fw-bold">Business Address</label>
                                            <input 
                                                className="modern-input" 
                                                value={formData.address} 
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
                                                        value={formData.tin} 
                                                        onChange={e => setFormData({ ...formData, tin: e.target.value })} 
                                                        required 
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-6">
                                                <div className="form-group mb-3">
                                                    <label className="form-label text-muted small fw-bold">Phone Number</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.phone} 
                                                        onChange={e => setFormData({ ...formData, phone: e.target.value })} 
                                                        required 
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Document Headers */}
                            <div className="col-md-6">
                                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px', height: '100%' }}>
                                    <div className="card-body p-4">
                                        <div className="d-flex align-items-center gap-2 mb-4">
                                            <FileText size={18} className="text-primary" />
                                            <h5 className="mb-0 fw-800">Document Customization</h5>
                                        </div>

                                        <div className="row g-3">
                                            <div className="col-md-6">
                                                <div className="form-group">
                                                    <label className="form-label text-muted small fw-bold">Sales Header (Invoice)</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.salesHeader} 
                                                        onChange={e => setFormData({ ...formData, salesHeader: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-6">
                                                <div className="form-group">
                                                    <label className="form-label text-muted small fw-bold">Purchases Header</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.purchaseHeader} 
                                                        onChange={e => setFormData({ ...formData, purchaseHeader: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-6">
                                                <div className="form-group">
                                                    <label className="form-label text-muted small fw-bold">Sales Order Header</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.orderHeader} 
                                                        onChange={e => setFormData({ ...formData, orderHeader: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-6">
                                                <div className="form-group">
                                                    <label className="form-label text-muted small fw-bold">Proforma Header</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.proformaHeader} 
                                                        onChange={e => setFormData({ ...formData, proformaHeader: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                            <div className="col-md-12">
                                                <div className="form-group">
                                                    <label className="form-label text-muted small fw-bold">Deliveries Header</label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={formData.deliveryHeader} 
                                                        onChange={e => setFormData({ ...formData, deliveryHeader: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="mt-4 pt-4 border-top">
                                            <div className="d-flex align-items-center gap-2 mb-3">
                                                <Image size={18} className="text-success" />
                                                <h6 className="mb-0 fw-800">Visual Branding</h6>
                                            </div>
                                            
                                            <div className="branding-upload-container" style={{ position: 'relative' }}>
                                                {formData.document_header ? (
                                                    <div style={{ position: 'relative', width: '100%', height: '120px', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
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
                                                        style={{ width: '100%', height: '120px', border: '2px dashed #cbd5e1', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.4)', gap: '8px', color: '#64748b', transition: 'all 0.2s' }}
                                                        onMouseOver={(e) => e.currentTarget.style.borderColor = 'var(--odoo-primary)'}
                                                        onMouseOut={(e) => e.currentTarget.style.borderColor = '#cbd5e1'}
                                                    >
                                                        <Upload size={24} />
                                                        <span className="small fw-700">Upload Document Logo / Header</span>
                                                        <span style={{ fontSize: '10px' }}>Recommended: Wide aspect ratio PNG/JPG</span>
                                                    </div>
                                                )}
                                                <input id="logo-upload" type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogoUpload} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="col-12 mt-4 d-flex justify-content-end">
                                <button 
                                    type="submit" 
                                    className="btn-modern btn-primary px-5 py-3 shadow-lg" 
                                    style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), #4c4d9b)', border: 'none' }}
                                    disabled={saving}
                                >
                                    {saving ? (
                                        <>
                                            <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                            Saving...
                                        </>
                                    ) : (
                                        <>
                                            <Save size={18} className="me-2" /> Save Configuration
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </form>
                    )}

                    {activeTab === 'Backup' && hasTabPermission(user, 'settings', 'Backup') && (
                        <div>
                            {/* PERIOD END CLOSER */}
                            <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                                <div className="card-body p-5">
                                    <div className="text-center mb-5">
                                        <div style={{ width: '60px', height: '60px', background: '#fef2f2', color: '#ef4444', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                                            <AlertTriangle size={32} />
                                        </div>
                                        <h4 className="fw-800 text-danger">Period-End Closing Area</h4>
                                        <p className="text-muted mx-auto" style={{ maxWidth: '600px' }}>
                                            This module manages fiscal year closing. It performs two strict operations: 
                                            <b> Snapshotting current balances</b> and <b> Wiping the database history</b> to start fresh. Execute these carefully.
                                        </p>
                                    </div>

                                    <div className="row justify-content-center g-4">
                                        <div className="col-md-5">
                                            <div className="p-4 border rounded-4 bg-light text-center" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                                                <h5 className="fw-700 mb-3 text-secondary">Step 1: Snapshot Balances</h5>
                                                <p className="small text-muted flex-grow-1">
                                                    Download a snapshot of the current inventory and warehouse quantities. 
                                                    This represents your "Ending Balance" and acts as a safe restore point.
                                                </p>
                                                <button 
                                                    onClick={handleBackupDownload}
                                                    className="btn-modern btn-primary mt-3 py-3 w-100 shadow-sm"
                                                    style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none' }}
                                                    disabled={downloading}
                                                >
                                                    {downloading ? 'Capturing...' : <><Download size={18} className="me-2"/> Download Snapshot JSON</>}
                                                </button>
                                            </div>
                                        </div>

                                        <div className="col-md-5">
                                            <div className="p-4 border border-danger rounded-4 text-center" style={{ background: '#fef2f2', height: '100%', display: 'flex', flexDirection: 'column' }}>
                                                <h5 className="fw-700 mb-3 text-danger">Step 2: Wipe & Start Fresh</h5>
                                                <p className="small text-danger flex-grow-1">
                                                    Upload the Snapshot JSON. This will <b>DELETE ALL HISTORICAL DATA</b> 
                                                    and re-seed your Ending Balance as the new Beginning Balance. <b>IRREVERSIBLE.</b>
                                                </p>
                                                <input type="file" id="snapshot_upload" style={{display: 'none'}} accept=".json" onChange={handleNewPeriodUpload} />
                                                <button 
                                                    onClick={() => document.getElementById('snapshot_upload').click()}
                                                    className="btn-modern btn-danger mt-3 py-3 w-100 shadow-sm"
                                                    style={{ borderRadius: '12px', background: '#ef4444', border: 'none' }}
                                                    disabled={uploading}
                                                >
                                                    {uploading ? 'Processing...' : <><Upload size={18} className="me-2"/> Wipe & Import New Period</>}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'Modular' && hasTabPermission(user, 'settings', 'Modular') && (
                        <div>
                            {/* MODULAR BACKUP */}
                            <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                                <div className="card-body p-5">
                                    <div className="text-center mb-5">
                                        <div style={{ width: '60px', height: '60px', background: '#f0fdf4', color: '#16a34a', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                                            <Database size={32} />
                                        </div>
                                        <h4 className="fw-800 text-success">Modular Backup & Restore</h4>
                                        <p className="text-muted mx-auto" style={{ maxWidth: '600px' }}>
                                            Select specific modules to export or restore. Restoring a module will overwrite existing data in those specific tables.
                                        </p>
                                    </div>
                                    
                                    <div className="d-flex justify-content-center mb-5">
                                        <div style={{ maxWidth: '400px', width: '100%' }}>
                                            <label className="form-label text-muted small fw-bold">Select Module</label>
                                            <select 
                                                className="modern-input"
                                                value={selectedModule}
                                                onChange={(e) => setSelectedModule(e.target.value)}
                                            >
                                                <option value="inventory">Inventory (Items, stock, transfers)</option>
                                                <option value="sales">Sales (Transactions, Proformas, Orders)</option>
                                                <option value="purchases">Purchases (Receipts, Vendor bills)</option>
                                                <option value="deliveries">Deliveries (Delivery Notes)</option>
                                                <option value="partners">Partners (Customers, Vendors)</option>
                                                <option value="users">System Users</option>
                                                <option value="full_database">Full Database Backup (All Tables)</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="row justify-content-center g-4">
                                        <div className="col-md-5">
                                            <button 
                                                onClick={handleModuleExport}
                                                className="btn-modern btn-secondary mt-3 py-3 w-100 shadow-sm d-flex align-items-center justify-content-center gap-2"
                                                style={{ borderRadius: '12px' }}
                                                disabled={downloading}
                                            >
                                                <Download size={18} /> Download {selectedModule} Backup
                                            </button>
                                        </div>
                                        <div className="col-md-5">
                                            <input type="file" id="module_upload" style={{display: 'none'}} accept=".json" onChange={handleModuleImport} />
                                            <button 
                                                onClick={() => document.getElementById('module_upload').click()}
                                                className="btn-modern btn-warning mt-3 py-3 w-100 shadow-sm d-flex align-items-center justify-content-center gap-2"
                                                style={{ borderRadius: '12px', background: '#f59e0b', color: 'white', border: 'none' }}
                                                disabled={uploading}
                                            >
                                                <Upload size={18} /> Restore {selectedModule} Data
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    {activeTab === 'Telegram' && hasTabPermission(user, 'settings', 'Telegram') && (
                        <form onSubmit={handleSave}>
                            <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                                <div className="card-body p-5">
                                    <div className="text-center mb-5">
                                        <div style={{ width: '60px', height: '60px', background: '#e0f2fe', color: '#0ea5e9', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                                            <Send size={32} />
                                        </div>
                                        <h4 className="fw-800" style={{ color: '#0369a1' }}>Telegram Ticket Bot</h4>
                                        <p className="text-muted mx-auto" style={{ maxWidth: '600px' }}>
                                            Configure your Telegram Bot to allow users to create tickets via Telegram. 
                                            You can also receive admin notifications here.
                                        </p>
                                    </div>

                                    <div className="row g-4 justify-content-center">
                                        <div className="col-md-8">
                                            <div className="form-group mb-4">
                                                <label className="form-label text-muted small fw-bold">Telegram Bot Token</label>
                                                <div className="input-group">
                                                    <input 
                                                        type="password"
                                                        className="modern-input" 
                                                        placeholder="Enter your Bot Token from @BotFather"
                                                        value={formData.telegramBotToken || ''} 
                                                        onChange={e => setFormData({ ...formData, telegramBotToken: e.target.value })} 
                                                    />
                                                </div>
                                                <p className="small text-muted mt-2">Get this token by creating a bot through <a href="https://t.me/botfather" target="_blank" rel="noreferrer">@BotFather</a> on Telegram.</p>
                                            </div>

                                            <div className="form-group mb-4">
                                                <label className="form-label text-muted small fw-bold">Admin Chat ID (Optional)</label>
                                                <input 
                                                    className="modern-input" 
                                                    placeholder="Chat ID for notifications"
                                                    value={formData.telegramChatId || ''} 
                                                    onChange={e => setFormData({ ...formData, telegramChatId: e.target.value })} 
                                                />
                                                <p className="small text-muted mt-2">The chat ID where you want to receive notifications when new tickets are created.</p>
                                            </div>

                                            <div className="alert alert-info border-0 shadow-sm" style={{ borderRadius: '12px' }}>
                                                <div className="d-flex gap-2">
                                                    <SettingsIcon size={18} />
                                                    <div style={{ flex: 1 }}>
                                                        <h6 className="mb-1 fw-bold">Webhook Configuration</h6>
                                                        <p className="mb-2 small">Your webhook must point to your server. Click below to register it automatically:</p>
                                                        <code style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>https://your-domain.com/api/telegram/webhook</code>

                                                        {webhookStatus && (
                                                            <div className="mt-3 p-3" style={{ background: webhookStatus.url ? '#dcfce7' : '#fee2e2', borderRadius: '8px', fontSize: '0.82rem' }}>
                                                                <strong>Current Webhook:</strong>{' '}
                                                                {webhookStatus.url 
                                                                    ? <span style={{ color: '#15803d' }}>✅ {webhookStatus.url}</span>
                                                                    : <span style={{ color: '#dc2626' }}>❌ Not registered</span>
                                                                }
                                                                {webhookStatus.last_error_message && (
                                                                    <div className="mt-1" style={{ color: '#dc2626' }}>
                                                                        Last error: {webhookStatus.last_error_message}
                                                                    </div>
                                                                )}
                                                                {webhookStatus.pending_update_count > 0 && (
                                                                    <div className="mt-1" style={{ color: '#d97706' }}>
                                                                        ⏳ {webhookStatus.pending_update_count} pending updates
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}

                                                        <button
                                                            type="button"
                                                            className="btn-modern btn-primary mt-3"
                                                            style={{ background: 'linear-gradient(135deg, #0ea5e9, #0369a1)', border: 'none', fontSize: '0.85rem' }}
                                                            onClick={handleSetupWebhook}
                                                            disabled={settingWebhook}
                                                        >
                                                            {settingWebhook ? '⏳ Registering...' : '🔗 Register Webhook with Telegram'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="text-end mt-4">
                                                <button 
                                                    type="submit" 
                                                    className="btn-modern btn-primary px-5 py-3" 
                                                    style={{ borderRadius: '12px', background: 'linear-gradient(135deg, #0ea5e9, #0369a1)', border: 'none' }}
                                                    disabled={saving}
                                                >
                                                    {saving ? 'Saving...' : 'Update Telegram Config'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </form>
                    )}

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
                                                    <span className="small text-muted d-block font-sans">Activation Status</span>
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
                                                style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), #4c4d9b)', border: 'none' }}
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
                    {/* PAYMENT METHODS CONFIGURATION TAB */}
                    {activeTab === 'PaymentMethods' && hasTabPermission(user, 'settings', 'PaymentMethods') && (
                        <div>
                            <div className="row g-4">
                                {/* Form: Add / Edit Payment Method */}
                                <div className="col-lg-4">
                                    <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                                        <div className="card-body p-4">
                                            <div className="d-flex align-items-center gap-2 mb-2">
                                                <div style={{ backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', padding: '8px', borderRadius: '10px' }}>
                                                    <CreditCard size={20} />
                                                </div>
                                                <h5 className="mb-0 fw-800">
                                                    {pmFormData.id ? t('Edit Payment Method', 'Edit Payment Method') : t('Add Payment Method', 'Add Payment Method')}
                                                </h5>
                                            </div>
                                            <p className="text-muted small mb-4">
                                                {t('Configure bank accounts, cash registers, or digital wallets used in sales and purchases.', 'Configure bank accounts, cash registers, or digital wallets used in sales and purchases.')}
                                            </p>

                                            {pmFormData.id && (
                                                <div className="alert alert-info border-0 py-2 px-3 small d-flex justify-content-between align-items-center mb-3" style={{ borderRadius: '10px' }}>
                                                    <span>Editing: <strong>{pmFormData.name}</strong></span>
                                                    <button 
                                                        type="button" 
                                                        className="btn-link text-muted border-0 bg-transparent p-0 small fw-bold"
                                                        onClick={() => setPmFormData({ id: null, name: '', AccountNo: '' })}
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            )}

                                            <form onSubmit={handleSavePM}>
                                                <div className="form-group mb-3">
                                                    <label className="form-label text-muted small fw-bold">
                                                        {t('Method / Bank Name', 'Method / Bank Name')} <span className="text-danger">*</span>
                                                    </label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={pmFormData.name} 
                                                        onChange={e => setPmFormData({ ...pmFormData, name: e.target.value })} 
                                                        placeholder="e.g. CBE, Telebirr, Cash, Awash Bank" 
                                                        required 
                                                    />
                                                </div>

                                                <div className="form-group mb-4">
                                                    <label className="form-label text-muted small fw-bold">
                                                        {t('Account No / Reference', 'Account No / Reference')}
                                                    </label>
                                                    <input 
                                                        className="modern-input" 
                                                        value={pmFormData.AccountNo || ''} 
                                                        onChange={e => setPmFormData({ ...pmFormData, AccountNo: e.target.value })} 
                                                        placeholder="e.g. 100012345678 or IBAN/phone" 
                                                    />
                                                    <small className="text-muted d-block mt-1">Optional. Printed on customer receipts or invoices.</small>
                                                </div>

                                                <div className="d-flex gap-2">
                                                    {pmFormData.id && (
                                                        <button 
                                                            type="button" 
                                                            className="btn-modern btn-secondary w-50"
                                                            onClick={() => setPmFormData({ id: null, name: '', AccountNo: '' })}
                                                        >
                                                            {t('Cancel', 'Cancel')}
                                                        </button>
                                                    )}
                                                    <button 
                                                        type="submit" 
                                                        className={`btn-modern btn-primary ${pmFormData.id ? 'w-50' : 'w-100'}`}
                                                        disabled={pmSaving}
                                                    >
                                                        {pmSaving ? t('Saving...', 'Saving...') : (pmFormData.id ? t('Update Method', 'Update Method') : t('Add Method', 'Add Method'))}
                                                    </button>
                                                </div>
                                            </form>
                                        </div>
                                    </div>
                                </div>

                                {/* Table: List of existing payment methods */}
                                <div className="col-lg-8">
                                    <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                                        <div className="card-body p-4">
                                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                                                <div>
                                                    <div className="d-flex align-items-center gap-2">
                                                        <h5 className="mb-0 fw-800">{t('Payment Methods & Accounts', 'Payment Methods & Accounts')}</h5>
                                                        <span className="badge bg-light text-dark border px-2 py-1" style={{ borderRadius: '8px', fontSize: '0.8rem' }}>
                                                            {paymentMethods.length} {t('Methods', 'Methods')}
                                                        </span>
                                                    </div>
                                                    <p className="text-muted small mb-0">Used in Sales, Purchases, Deposits, and Accounting</p>
                                                </div>

                                                <div className="d-flex gap-2 align-items-center">
                                                    <div className="position-relative" style={{ minWidth: '220px' }}>
                                                        <Search size={15} className="position-absolute text-muted" style={{ left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                                                        <input 
                                                            type="text" 
                                                            className="modern-input py-1 ps-5 pe-3" 
                                                            style={{ fontSize: '13px' }} 
                                                            placeholder={t('Search methods...', 'Search methods...')}
                                                            value={pmFilter}
                                                            onChange={e => setPmFilter(e.target.value)}
                                                        />
                                                    </div>
                                                    <button 
                                                        type="button" 
                                                        className="btn-modern btn-secondary p-2" 
                                                        onClick={fetchPaymentMethods}
                                                        title="Refresh list"
                                                    >
                                                        <RefreshCw size={15} />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="table-responsive" style={{ borderRadius: '12px', border: '1px solid #f1f5f9' }}>
                                                <table className="premium-table mb-0 w-100">
                                                    <thead>
                                                        <tr>
                                                            <th style={{ width: '60px' }}>#</th>
                                                            <th>{t('Method / Bank Name', 'Method / Bank Name')}</th>
                                                            <th>{t('Account / Reference No', 'Account / Reference No')}</th>
                                                            <th className="text-end" style={{ width: '120px' }}>{t('Actions', 'Actions')}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {pmLoading ? (
                                                            <tr>
                                                                <td colSpan="4" className="text-center py-4 text-muted">
                                                                    <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                                                                    Loading payment methods...
                                                                </td>
                                                            </tr>
                                                        ) : filteredPaymentMethods.length === 0 ? (
                                                            <tr>
                                                                <td colSpan="4" className="text-center py-5 text-muted">
                                                                    <Landmark size={36} className="text-muted mb-2 d-block mx-auto opacity-50" />
                                                                    {pmFilter ? 'No payment methods matching your search.' : 'No payment methods found. Add your first payment method above!'}
                                                                </td>
                                                            </tr>
                                                        ) : (
                                                            filteredPaymentMethods.map((pm, idx) => (
                                                                <tr key={pm.id} style={{ background: pmFormData.id === pm.id ? 'rgba(59, 130, 246, 0.05)' : undefined }}>
                                                                    <td className="text-muted small fw-bold">{idx + 1}</td>
                                                                    <td>
                                                                        <div className="d-flex align-items-center gap-2">
                                                                            <div style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', width: '32px', height: '32px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                                <Landmark size={16} />
                                                                            </div>
                                                                            <strong style={{ color: '#1e293b' }}>{pm.name}</strong>
                                                                        </div>
                                                                    </td>
                                                                    <td>
                                                                        {pm.AccountNo ? (
                                                                            <code style={{ background: '#f8fafc', padding: '3px 8px', borderRadius: '6px', color: '#0f172a', fontSize: '0.85rem' }}>
                                                                                {pm.AccountNo}
                                                                            </code>
                                                                        ) : (
                                                                            <span className="text-muted small italic">None</span>
                                                                        )}
                                                                    </td>
                                                                    <td className="text-end">
                                                                        <button 
                                                                            type="button"
                                                                            className="action-btn me-2" 
                                                                            style={{ color: '#f59e0b' }} 
                                                                            title="Edit Payment Method"
                                                                            onClick={() => {
                                                                                setPmFormData({ id: pm.id, name: pm.name, AccountNo: pm.AccountNo || '' });
                                                                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                                                            }}
                                                                        >
                                                                            <Edit2 size={16} />
                                                                        </button>
                                                                        <button 
                                                                            type="button"
                                                                            className="action-btn" 
                                                                            style={{ color: '#ef4444' }} 
                                                                            title="Delete Payment Method"
                                                                            onClick={() => handleDeletePM(pm)}
                                                                        >
                                                                            <Trash2 size={16} />
                                                                        </button>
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
                            </div>
                        </div>
                    )}
                </div>
            </div>
    );
};

export default Settings;
