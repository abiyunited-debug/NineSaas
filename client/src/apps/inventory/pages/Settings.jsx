import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
    Settings as SettingsIcon, Building2, Landmark, Send, Database, CalendarCheck,
    Upload, Download, RefreshCw, Eye, ShieldCheck, Plus, CheckCircle, AlertTriangle,
    KeyRound, Trash2, ExternalLink
} from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';
import { formatERPDate, calendarModeLabel, useCalendarMode } from '../../../utils/calendarMode';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import DataTableWrapper from '../../../components/DataTableWrapper';
import {
    PrintHeaderPreviewModal,
    PaymentMethodDetailModal,
    RestoreConfirmModal,
    PeriodCloseConfirmModal
} from '../components/SettingsModals';

const ALL_SETTINGS_TABS = ['General', 'PaymentMethods', 'Telegram', 'Modular', 'Backup'];
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MAX_LOGO_BYTES = 500 * 1024;

const MODULE_OPTIONS = [
    { key: 'full_database', label: 'Full Database (All Tables)' },
    { key: 'inventory', label: 'Inventory & Warehouse Stock' },
    { key: 'sales', label: 'Sales, Orders, Proformas & AR' },
    { key: 'purchases', label: 'Purchases & Vendor AP' },
    { key: 'deliveries', label: 'Deliveries & Waybills' },
    { key: 'partners', label: 'Partners (Customers & Vendors)' },
    { key: 'finance', label: 'Bank & Finance Treasury' },
    { key: 'production', label: 'Production Orders' },
    { key: 'tickets', label: 'Support Tickets' },
    { key: 'users', label: 'Users & Roles (RBAC)' },
    { key: 'settings', label: 'System Settings' }
];

const Settings = ({ user: propUser }) => {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const user = propUser || (() => {
        try { return JSON.parse(localStorage.getItem('user')); } catch (_) { return null; }
    })();

    const canEdit = hasPermission(user, 'settings', 'edit');
    const canDelete = hasPermission(user, 'settings', 'delete');
    const isAdmin = String(user?.role || '').trim().toLowerCase() === 'admin';

    const tabs = ALL_SETTINGS_TABS.filter(tab => hasTabPermission(user, 'settings', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'settings', ALL_SETTINGS_TABS, 'General'));

    useEffect(() => {
        if (tabs.length > 0 && !tabs.includes(activeTab)) {
            setActiveTab(tabs[0]);
        }
    }, [tabs, activeTab]);

    const [calendarMode, , toggleCalendarMode] = useCalendarMode();

    const fmtDate = useCallback((d) => formatERPDate(d, calendarMode), [calendarMode]);

    // General Settings state
    const [general, setGeneral] = useState({
        companyName: '', address: '', tin: '', phone: '', email: '', website: '',
        invoiceFooterNote: '', fiscalYearLabel: '',
        salesHeader: 'Tax Invoice', purchaseHeader: 'Purchase Order',
        orderHeader: 'Sales Order', proformaHeader: 'Proforma / Reservation',
        deliveryHeader: 'Delivery Note', document_header: null
    });
    const [logoError, setLogoError] = useState('');
    const [previewOpen, setPreviewOpen] = useState(false);

    // Telegram state
    const [tg, setTg] = useState({
        telegramHasToken: false,
        telegramBotTokenMasked: '',
        newBotToken: '',
        clearBotToken: false,
        telegramChatId: '',
        telegramWebhookSecret: '',
        telegramRequireVerifiedContact: true,
        telegramNotifyOnNewTicket: true,
        telegramNotifyOnLowStock: false,
        telegramNotifyOnLargeSale: false
    });
    const [webhookInfo, setWebhookInfo] = useState(null);
    const [tgBusy, setTgBusy] = useState(false);

    // Payment Methods state
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [pmTypeFilter, setPmTypeFilter] = useState('All');
    const [pmModal, setPmModal] = useState({ pm: null, isCreate: false });

    // Modular Backup & Period Close state
    const [backupStats, setBackupStats] = useState({ modules: {}, preClose: {} });
    const [backupHistory, setBackupHistory] = useState([]);
    const [selectedMod, setSelectedMod] = useState('full_database');
    const [redactSecrets, setRedactSecrets] = useState(true);
    const [exportFormat, setExportFormat] = useState('json');
    const [restorePayload, setRestorePayload] = useState(null);
    const [restoreDryRun, setRestoreDryRun] = useState(null);
    const [restoring, setRestoring] = useState(false);
    const restoreFileRef = useRef(null);

    // Period Close state
    const [closingDate, setClosingDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [nextFiscalYear, setNextFiscalYear] = useState('');
    const [carryForwardBank, setCarryForwardBank] = useState(true);
    const [clearProdTickets, setClearProdTickets] = useState(false);
    const [snapshotData, setSnapshotData] = useState(null);
    const [periodModalOpen, setPeriodModalOpen] = useState(false);
    const [closingPeriod, setClosingPeriod] = useState(false);
    const snapshotFileRef = useRef(null);

    const [saving, setSaving] = useState(false);
    const [notification, setNotification] = useState(null);

    const notify = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 4200);
    }, []);

    const fetchSettings = useCallback(async () => {
        try {
            const res = await axios.get(`${API_URL}/settings/admin`);
            const d = res.data || {};
            setGeneral({
                companyName: d.companyName || '',
                address: d.address || '',
                tin: d.tin || '',
                phone: d.phone || '',
                email: d.email || '',
                website: d.website || '',
                invoiceFooterNote: d.invoiceFooterNote || '',
                fiscalYearLabel: d.fiscalYearLabel || '',
                salesHeader: d.salesHeader || 'Tax Invoice',
                purchaseHeader: d.purchaseHeader || 'Purchase Order',
                orderHeader: d.orderHeader || 'Sales Order',
                proformaHeader: d.proformaHeader || 'Proforma / Reservation',
                deliveryHeader: d.deliveryHeader || 'Delivery Note',
                document_header: d.document_header || null
            });
            setTg(prev => ({
                ...prev,
                telegramHasToken: Boolean(d.telegramHasToken),
                telegramBotTokenMasked: d.telegramBotTokenMasked || '',
                newBotToken: '',
                clearBotToken: false,
                telegramChatId: d.telegramChatId || '',
                telegramWebhookSecret: d.telegramWebhookSecret || '',
                telegramRequireVerifiedContact: d.telegramRequireVerifiedContact !== false,
                telegramNotifyOnNewTicket: d.telegramNotifyOnNewTicket !== false,
                telegramNotifyOnLowStock: Boolean(d.telegramNotifyOnLowStock),
                telegramNotifyOnLargeSale: Boolean(d.telegramNotifyOnLargeSale)
            }));
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to load settings', 'error');
        }
    }, [notify]);

    const fetchPaymentMethods = useCallback(async () => {
        try {
            const res = await axios.get(`${API_URL}/sales/payment-methods`);
            setPaymentMethods(res.data || []);
        } catch (_) {}
    }, []);

    const fetchBackupData = useCallback(async () => {
        if (!isAdmin) return;
        try {
            const [stRes, histRes] = await Promise.all([
                axios.get(`${API_URL}/backup/stats`),
                axios.get(`${API_URL}/backup/history`)
            ]);
            setBackupStats(stRes.data || { modules: {}, preClose: {} });
            setBackupHistory(histRes.data || []);
        } catch (_) {}
    }, [isAdmin]);

    const fetchWebhookInfo = useCallback(async () => {
        try {
            const res = await axios.get(`${API_URL}/telegram/webhook-info`);
            if (res.data?.success) setWebhookInfo(res.data.info || null);
        } catch (_) {}
    }, []);

    useEffect(() => {
        fetchSettings();
        fetchPaymentMethods();
        fetchBackupData();
        fetchWebhookInfo();
    }, [fetchSettings, fetchPaymentMethods, fetchBackupData, fetchWebhookInfo]);

    // Logo Upload with 500 KB check
    const handleLogoUpload = (e) => {
        setLogoError('');
        const file = e.target.files?.[0];
        if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
            setLogoError('Unsupported format. Please upload PNG, JPEG, WebP, or SVG.');
            return;
        }
        if (file.size > MAX_LOGO_BYTES) {
            setLogoError(`File is ${Math.round(file.size / 1024)} KB — maximum allowed logo size is 500 KB.`);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => setGeneral(g => ({ ...g, document_header: reader.result }));
        reader.readAsDataURL(file);
    };

    const handleSaveGeneral = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.put(`${API_URL}/settings/general`, general);
            notify('Company & document settings saved');
            await fetchSettings();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to save settings', 'error');
        } finally {
            setSaving(false);
        }
    };

    // Payment Methods handlers
    const handleSavePM = async (payload) => {
        setSaving(true);
        try {
            if (payload.id) {
                await axios.put(`${API_URL}/sales/payment-methods/${payload.id}`, payload);
                notify('Payment method updated');
            } else {
                await axios.post(`${API_URL}/sales/payment-methods`, payload);
                notify('Payment method created');
            }
            setPmModal({ pm: null, isCreate: false });
            await fetchPaymentMethods();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to save payment method', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDeletePM = async (id) => {
        try {
            await axios.delete(`${API_URL}/sales/payment-methods/${id}`);
            notify('Payment method deleted');
            setPmModal({ pm: null, isCreate: false });
            await fetchPaymentMethods();
        } catch (err) {
            notify(err.response?.data?.error || 'Cannot delete payment method', 'error');
        }
    };

    // Telegram handlers
    const generateRandomSecret = () => {
        const arr = new Uint8Array(16);
        window.crypto.getRandomValues(arr);
        const hex = Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
        setTg(prev => ({ ...prev, telegramWebhookSecret: hex }));
    };

    const handleSaveTelegram = async (e) => {
        e.preventDefault();
        setTgBusy(true);
        try {
            const res = await axios.put(`${API_URL}/settings/telegram`, {
                newBotToken: tg.newBotToken,
                clearBotToken: tg.clearBotToken,
                telegramChatId: tg.telegramChatId,
                telegramWebhookSecret: tg.telegramWebhookSecret,
                telegramRequireVerifiedContact: tg.telegramRequireVerifiedContact,
                telegramNotifyOnNewTicket: tg.telegramNotifyOnNewTicket,
                telegramNotifyOnLowStock: tg.telegramNotifyOnLowStock,
                telegramNotifyOnLargeSale: tg.telegramNotifyOnLargeSale
            });
            notify(res.data?.message || 'Telegram config saved');
            await fetchSettings();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to save Telegram settings', 'error');
        } finally {
            setTgBusy(false);
        }
    };

    const handleRegisterWebhook = async () => {
        setTgBusy(true);
        try {
            const res = await axios.post(`${API_URL}/telegram/setup-webhook`);
            notify(res.data?.message || 'Webhook registered');
            await fetchSettings();
            await fetchWebhookInfo();
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to register webhook', 'error');
        } finally {
            setTgBusy(false);
        }
    };

    const handleSendTestAlert = async () => {
        setTgBusy(true);
        try {
            const res = await axios.post(`${API_URL}/telegram/test-message`, { telegramChatId: tg.telegramChatId });
            notify(res.data?.message || 'Test alert sent');
        } catch (err) {
            notify(err.response?.data?.message || 'Test alert failed', 'error');
        } finally {
            setTgBusy(false);
        }
    };

    // Backup Export & Restore handlers
    const triggerDownload = (dataObj, filename) => {
        const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleExportModule = async () => {
        setSaving(true);
        try {
            const res = await axios.get(`${API_URL}/backup/export`, {
                params: { module: selectedMod, format: exportFormat, redactSecrets }
            });
            const stamp = new Date().toISOString().slice(0, 10);
            triggerDownload(res.data, `NineInventory_${selectedMod}_${stamp}.${exportFormat}`);
            notify(`Exported ${selectedMod} backup (${exportFormat.toUpperCase()})`);
            await fetchBackupData();
        } catch (err) {
            notify(err.response?.data?.error || 'Export failed', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleRestoreFileSelected = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const data = parsed?.data || parsed;
            const res = await axios.post(
                `${API_URL}/backup/import`,
                { data },
                { params: { mode: 'restore', module: selectedMod, dryRun: 'true' } }
            );
            setRestorePayload(data);
            setRestoreDryRun(res.data);
        } catch (err) {
            notify(err.response?.data?.error || 'Invalid JSON backup file', 'error');
        } finally {
            if (restoreFileRef.current) restoreFileRef.current.value = '';
        }
    };

    const handleCommitRestore = async () => {
        if (!restorePayload) return;
        setRestoring(true);
        try {
            const res = await axios.post(
                `${API_URL}/backup/import`,
                { data: restorePayload },
                { params: { mode: 'restore', module: selectedMod } }
            );
            notify(res.data?.message || 'Restore completed');
            setRestoreDryRun(null);
            setRestorePayload(null);
            await fetchBackupData();
        } catch (err) {
            notify(err.response?.data?.error || 'Restore failed', 'error');
        } finally {
            setRestoring(false);
        }
    };

    // Period Close handlers
    const handleDownloadEndingSnapshot = async () => {
        setSaving(true);
        try {
            const res = await axios.get(`${API_URL}/backup/export`, { params: { type: 'ending_balance', format: 'json' } });
            const stamp = new Date().toISOString().slice(0, 10);
            triggerDownload(res.data, `NineInventory_EndingBalance_${stamp}.json`);
            setSnapshotData(res.data?.data || null);
            notify('Ending Balance Snapshot downloaded & loaded for Step 03');
            await fetchBackupData();
        } catch (err) {
            notify(err.response?.data?.error || 'Snapshot export failed', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSnapshotFileSelected = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text());
            const d = parsed?.data || parsed;
            if (!Array.isArray(d?.inventory_quantities)) {
                notify('Invalid snapshot: missing inventory_quantities array', 'error');
                return;
            }
            setSnapshotData(d);
            notify(`Snapshot verified (${d.inventory_quantities.length} items)`);
        } catch (_) {
            notify('Invalid JSON snapshot file', 'error');
        } finally {
            if (snapshotFileRef.current) snapshotFileRef.current.value = '';
        }
    };

    const handleExecutePeriodClose = async () => {
        if (!snapshotData) return;
        setClosingPeriod(true);
        try {
            const res = await axios.post(
                `${API_URL}/backup/import`,
                {
                    data: snapshotData,
                    closingDate,
                    newFiscalYearLabel: nextFiscalYear,
                    carryForwardBankBalances: carryForwardBank,
                    clearProductionAndTickets: clearProdTickets
                },
                { params: { mode: 'new_period' } }
            );
            notify(res.data?.message || 'Period closed successfully');
            setPeriodModalOpen(false);
            setSnapshotData(null);
            await fetchSettings();
            await fetchBackupData();
            await fetchPaymentMethods();
        } catch (err) {
            notify(err.response?.data?.error || 'Period close failed', 'error');
        } finally {
            setClosingPeriod(false);
        }
    };

    // Derived KPI values
    const totalTreasury = useMemo(
        () => paymentMethods.reduce((s, p) => s + parseFloat(p.CurrentBalance || 0), 0),
        [paymentMethods]
    );
    const filteredPMs = useMemo(
        () => paymentMethods.filter(p => pmTypeFilter === 'All' || String(p.AccountType || 'Bank').toLowerCase() === pmTypeFilter.toLowerCase()),
        [paymentMethods, pmTypeFilter]
    );
    const latestBackup = backupHistory[0] || null;
    const webhookRegistered = Boolean(webhookInfo?.url && String(webhookInfo.url).includes('/telegram/webhook'));
    const expectedWebhookUrl = `${window.location.origin}/api/inv/telegram/webhook`;

    const tabLabel = (tab) => {
        if (tab === 'General') return 'Company & Documents';
        if (tab === 'PaymentMethods') return `Payment Methods (${paymentMethods.length})`;
        if (tab === 'Telegram') return 'Telegram Bot';
        if (tab === 'Modular') return 'Modular Backup & Restore';
        if (tab === 'Backup') return 'Period Close';
        return tab;
    };

    return (
        <div className="erp-analytics-page" style={{ paddingTop: 12 }}>
            {notification && (
                <div style={{
                    position: 'fixed', top: 64, right: 20, zIndex: 99999, padding: '10px 16px',
                    borderRadius: 8, fontWeight: 600, fontSize: 13, color: '#fff',
                    background: notification.type === 'error' ? '#dc3545' : '#16a34a',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.22)'
                }}>
                    {notification.message}
                </div>
            )}

            {/* Header */}
            <div className="erp-header-bar no-print">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ background: 'var(--erp-accent-tint)', color: 'var(--erp-accent-dk)', padding: 9, borderRadius: 8, border: '1px solid var(--erp-border)' }}>
                        <SettingsIcon size={20} />
                    </div>
                    <div>
                        <h1 className="erp-page-title">{t('settings.title', 'System Settings & Administration')}</h1>
                        <p className="erp-page-sub">{t('settings.subtitle', 'Company branding, payment accounts, Telegram bot security, modular backups, and period close')}</p>
                    </div>
                </div>
                <button type="button" className="erp-btn" onClick={toggleCalendarMode} title="Switch Date Format (GC / EC / Both)">
                    {calendarModeLabel(calendarMode)}
                </button>
            </div>

            {/* 4 Clickable Summary KPI Cards */}
            <div className="erp-kpi-strip tabular-nums no-print">
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('General')}>
                    <div className="erp-kpi-strip-label">Company Profile</div>
                    <div className="erp-kpi-strip-val" style={{ fontSize: 16 }}>{general.companyName || 'Not Configured'}</div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                        TIN {general.tin || '—'}{general.fiscalYearLabel ? ` · ${general.fiscalYearLabel}` : ''}
                    </div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('PaymentMethods')}>
                    <div className="erp-kpi-strip-label">Payment Methods ({paymentMethods.length})</div>
                    <div className="erp-kpi-strip-val">ETB {fmtETB(totalTreasury)}</div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>Total Treasury Balance</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('Telegram')}>
                    <div className="erp-kpi-strip-label">Telegram Webhook</div>
                    <div className="erp-kpi-strip-val" style={{ fontSize: 16, color: webhookRegistered ? '#16a34a' : '#d97706' }}>
                        {webhookRegistered ? 'Active & Verified' : 'Not Registered'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                        {tg.telegramHasToken ? `Token: ${tg.telegramBotTokenMasked}` : 'No bot token stored'}
                    </div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('Modular')}>
                    <div className="erp-kpi-strip-label">Latest Verified Backup</div>
                    <div className="erp-kpi-strip-val" style={{ fontSize: 16 }}>
                        {latestBackup ? latestBackup.archiveCode : 'None yet'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                        {latestBackup ? `${latestBackup.operationType} · ${fmtDate(latestBackup.createdAt)}` : 'Run a backup export'}
                    </div>
                </div>
            </div>

            {/* Main Card Container */}
            <div className="premium-table-container">
                <div className="no-print mb-3">
                    <ResponsiveTabs activeLabel={tabLabel(activeTab)}>
                        {tabs.map(tab => (
                            <button
                                key={tab}
                                type="button"
                                className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab)}
                            >
                                {tabLabel(tab)}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>

                {/* ─── TAB 1: COMPANY & DOCUMENTS (General — NO Tax/Calendar defaults per request) ─── */}
                {activeTab === 'General' && (
                    <form onSubmit={handleSaveGeneral}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 20 }}>
                            {/* Left: Legal Business Profile */}
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <Building2 size={16} style={{ color: 'var(--erp-accent-dk)' }} /> Legal Business Profile
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                    <div style={{ gridColumn: '1 / -1' }}>
                                        <label className="erp-field-label">Company Name *</label>
                                        <input className="erp-input w-100" required value={general.companyName} onChange={e => setGeneral(g => ({ ...g, companyName: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">TIN Number</label>
                                        <input className="erp-input w-100 tabular-nums" value={general.tin} onChange={e => setGeneral(g => ({ ...g, tin: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Phone</label>
                                        <input className="erp-input w-100" value={general.phone} onChange={e => setGeneral(g => ({ ...g, phone: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Email</label>
                                        <input type="email" className="erp-input w-100" value={general.email} onChange={e => setGeneral(g => ({ ...g, email: e.target.value }))} placeholder="info@company.com" />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Website</label>
                                        <input className="erp-input w-100" value={general.website} onChange={e => setGeneral(g => ({ ...g, website: e.target.value }))} placeholder="https://..." />
                                    </div>
                                    <div style={{ gridColumn: '1 / -1' }}>
                                        <label className="erp-field-label">Business Address</label>
                                        <input className="erp-input w-100" value={general.address} onChange={e => setGeneral(g => ({ ...g, address: e.target.value }))} />
                                    </div>
                                    <div style={{ gridColumn: '1 / -1' }}>
                                        <label className="erp-field-label">Active Fiscal Year Label</label>
                                        <input className="erp-input w-100" value={general.fiscalYearLabel} onChange={e => setGeneral(g => ({ ...g, fiscalYearLabel: e.target.value }))} placeholder="e.g. FY 2026/27" />
                                    </div>
                                </div>
                            </div>

                            {/* Right: Print Headers & Logo */}
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                    <div style={{ fontSize: 13.5, fontWeight: 800 }}>Document Print Headers &amp; Logo</div>
                                    <button type="button" className="erp-btn" onClick={() => setPreviewOpen(true)}>
                                        <Eye size={13} /> Preview Print Header
                                    </button>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                                    <div>
                                        <label className="erp-field-label">Sales Invoice Title</label>
                                        <input className="erp-input w-100" value={general.salesHeader} onChange={e => setGeneral(g => ({ ...g, salesHeader: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Purchase Order Title</label>
                                        <input className="erp-input w-100" value={general.purchaseHeader} onChange={e => setGeneral(g => ({ ...g, purchaseHeader: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Sales Order Title</label>
                                        <input className="erp-input w-100" value={general.orderHeader} onChange={e => setGeneral(g => ({ ...g, orderHeader: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Proforma Title</label>
                                        <input className="erp-input w-100" value={general.proformaHeader} onChange={e => setGeneral(g => ({ ...g, proformaHeader: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Delivery Note Title</label>
                                        <input className="erp-input w-100" value={general.deliveryHeader} onChange={e => setGeneral(g => ({ ...g, deliveryHeader: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label className="erp-field-label">Company Header Logo (Max 500 KB)</label>
                                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                            <label className="erp-btn" style={{ margin: 0, cursor: 'pointer' }}>
                                                <Upload size={13} /> Upload
                                                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={handleLogoUpload} />
                                            </label>
                                            {general.document_header && (
                                                <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setGeneral(g => ({ ...g, document_header: null }))}>
                                                    <Trash2 size={13} /> Remove
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {logoError && (
                                    <div style={{ marginBottom: 10, padding: '7px 10px', borderRadius: 6, background: 'rgba(220,53,69,0.1)', color: 'var(--erp-danger)', fontSize: 12 }}>
                                        {logoError}
                                    </div>
                                )}
                                {general.document_header && (
                                    <div style={{ marginBottom: 10, padding: 8, borderRadius: 6, border: '1px solid var(--erp-border)', background: '#fff', textAlign: 'center' }}>
                                        <img src={general.document_header} alt="Header Logo" style={{ maxHeight: 62, maxWidth: '100%', objectFit: 'contain' }} />
                                    </div>
                                )}

                                <div>
                                    <label className="erp-field-label">Invoice / Document Footer Note</label>
                                    <textarea className="erp-input w-100" rows={2} value={general.invoiceFooterNote} onChange={e => setGeneral(g => ({ ...g, invoiceFooterNote: e.target.value }))} placeholder="e.g. Thank you for your business. Goods sold are not returnable after 7 days." />
                                </div>
                            </div>
                        </div>

                        {canEdit && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                                <button type="submit" className="erp-btn active" disabled={saving} style={{ padding: '8px 20px' }}>
                                    {saving ? 'Saving...' : 'Save Company & Document Settings'}
                                </button>
                            </div>
                        )}
                    </form>
                )}

                {/* ─── TAB 2: PAYMENT METHODS (DataTableWrapper, No Actions Column) ─── */}
                {activeTab === 'PaymentMethods' && (
                    <>
                        <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                            <div className="erp-seg-group">
                                {['All', 'Bank', 'Mobile Wallet', 'Cash'].map(tp => (
                                    <button key={tp} type="button" className={`erp-seg-btn ${pmTypeFilter === tp ? 'active' : ''}`} onClick={() => setPmTypeFilter(tp)}>
                                        {tp}
                                    </button>
                                ))}
                            </div>
                            <div style={{ display: 'flex', gap: 8 }}>
                                <button type="button" className="erp-btn" onClick={() => navigate('/finance')}>
                                    <ExternalLink size={13} /> Manage in Bank &amp; Finance
                                </button>
                                {canEdit && (
                                    <button type="button" className="erp-btn active" onClick={() => setPmModal({ pm: null, isCreate: true })}>
                                        <Plus size={14} /> Add Payment Method
                                    </button>
                                )}
                            </div>
                        </div>

                        <DataTableWrapper
                            id="settings-pm-dt"
                            dataKey={`spm-${filteredPMs.length}-${pmTypeFilter}`}
                            pageLength={15}
                            order={[[0, 'asc']]}
                            exportTitle="Payment_Methods"
                        >
                            <thead>
                                <tr>
                                    <th>Account Name</th>
                                    <th>Type</th>
                                    <th>Account # / Holder</th>
                                    <th className="text-end">Current Balance (ETB)</th>
                                    <th className="text-end">Ledger Entries</th>
                                    <th>Default</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {filteredPMs.map(pm => (
                                    <tr key={pm.id} style={{ cursor: 'pointer' }} onClick={() => setPmModal({ pm, isCreate: false })}>
                                        <td style={{ fontWeight: 700 }}>{pm.name}</td>
                                        <td style={{ fontWeight: 600 }}>{pm.AccountType || 'Bank'}</td>
                                        <td>
                                            <div>{pm.AccountNo || '—'}</div>
                                            {pm.HolderName && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{pm.HolderName}</div>}
                                        </td>
                                        <td className="text-end" data-order={Number(pm.CurrentBalance || 0)} style={{ fontWeight: 800 }}>
                                            {fmtETB(pm.CurrentBalance)}
                                        </td>
                                        <td className="text-end" data-order={Number(pm.ledgerCount || 0)}>{Number(pm.ledgerCount || 0)}</td>
                                        <td>
                                            {pm.isDefault ? <span style={{ color: '#16a34a', fontWeight: 700 }}>Default</span> : <span style={{ color: 'var(--erp-muted)' }}>—</span>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </>
                )}

                {/* ─── TAB 3: TELEGRAM BOT SECURITY ─── */}
                {activeTab === 'Telegram' && (
                    <form onSubmit={handleSaveTelegram}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 20 }}>
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <Send size={16} style={{ color: 'var(--erp-accent-dk)' }} /> Bot Credentials &amp; Webhook Security
                                </div>

                                <div className="mb-3">
                                    <label className="erp-field-label">
                                        Bot Token {tg.telegramHasToken ? `(Stored: ${tg.telegramBotTokenMasked})` : '(Not set)'}
                                    </label>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <input
                                            type="password"
                                            className="erp-input flex-grow-1"
                                            disabled={tg.clearBotToken}
                                            value={tg.newBotToken}
                                            onChange={e => setTg(p => ({ ...p, newBotToken: e.target.value, clearBotToken: false }))}
                                            placeholder={tg.telegramHasToken ? 'Leave blank to keep existing token' : 'Paste BotFather token...'}
                                        />
                                        {tg.telegramHasToken && (
                                            <button
                                                type="button"
                                                className="erp-btn"
                                                style={{ color: tg.clearBotToken ? '#fff' : 'var(--erp-danger)', background: tg.clearBotToken ? '#dc2626' : undefined }}
                                                onClick={() => setTg(p => ({ ...p, clearBotToken: !p.clearBotToken, newBotToken: '' }))}
                                            >
                                                {tg.clearBotToken ? 'Will Clear' : 'Clear Token'}
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="mb-3">
                                    <label className="erp-field-label">Admin / Alert Group Chat ID</label>
                                    <input className="erp-input w-100 tabular-nums" value={tg.telegramChatId} onChange={e => setTg(p => ({ ...p, telegramChatId: e.target.value }))} placeholder="e.g. -1001234567890" />
                                </div>

                                <div className="mb-3">
                                    <label className="erp-field-label">Mounted Webhook Endpoint</label>
                                    <input className="erp-input w-100" readOnly value={expectedWebhookUrl} style={{ opacity: 0.8 }} />
                                </div>

                                <div className="mb-3">
                                    <label className="erp-field-label">X-Telegram-Bot-Api-Secret-Token</label>
                                    <div style={{ display: 'flex', gap: 8 }}>
                                        <input className="erp-input flex-grow-1 tabular-nums" value={tg.telegramWebhookSecret} onChange={e => setTg(p => ({ ...p, telegramWebhookSecret: e.target.value }))} placeholder="Auto-generated 32-char hex on save" />
                                        <button type="button" className="erp-btn" onClick={generateRandomSecret}>
                                            <KeyRound size={13} /> Regenerate
                                        </button>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, fontSize: 13 }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600 }}>
                                        <input type="checkbox" checked={tg.telegramRequireVerifiedContact} onChange={e => setTg(p => ({ ...p, telegramRequireVerifiedContact: e.target.checked }))} />
                                        <span>Enforce Verified Contact Ownership (blocks forwarded-contact spoofing)</span>
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                        <input type="checkbox" checked={tg.telegramNotifyOnNewTicket} onChange={e => setTg(p => ({ ...p, telegramNotifyOnNewTicket: e.target.checked }))} />
                                        <span>Notify Admin Chat on New Support Ticket</span>
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                        <input type="checkbox" checked={tg.telegramNotifyOnLowStock} onChange={e => setTg(p => ({ ...p, telegramNotifyOnLowStock: e.target.checked }))} />
                                        <span>Notify Admin Chat on Low Stock Alerts</span>
                                    </label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                        <input type="checkbox" checked={tg.telegramNotifyOnLargeSale} onChange={e => setTg(p => ({ ...p, telegramNotifyOnLargeSale: e.target.checked }))} />
                                        <span>Notify Admin Chat on Large Sales</span>
                                    </label>
                                </div>

                                {canEdit && (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                                        <button type="submit" className="erp-btn active" disabled={tgBusy}>Save Telegram Config</button>
                                        <button type="button" className="erp-btn" disabled={tgBusy} onClick={handleRegisterWebhook}>Register Webhook (POST)</button>
                                        <button type="button" className="erp-btn" disabled={tgBusy} onClick={handleSendTestAlert}>Send Test Alert</button>
                                    </div>
                                )}
                            </div>

                            <div className="erp-card" style={{ padding: 18 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                    <div style={{ fontSize: 13.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
                                        <ShieldCheck size={16} style={{ color: 'var(--erp-accent-dk)' }} /> Webhook Security Status
                                    </div>
                                    <button type="button" className="erp-btn" onClick={fetchWebhookInfo}><RefreshCw size={13} /> Refresh</button>
                                </div>
                                <div style={{ fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <div style={{ padding: 10, borderRadius: 6, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)' }}>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Registered Telegram URL</div>
                                        <div style={{ fontWeight: 700, wordBreak: 'break-all' }}>{webhookInfo?.url || 'Not registered'}</div>
                                    </div>
                                    <div style={{ padding: 10, borderRadius: 6, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)' }}>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Pending Updates / Last Error</div>
                                        <div style={{ fontWeight: 600 }}>
                                            {webhookInfo ? `${webhookInfo.pending_update_count || 0} pending` : '—'}
                                            {webhookInfo?.last_error_message ? ` · ${webhookInfo.last_error_message}` : ''}
                                        </div>
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--erp-muted)', lineHeight: 1.5 }}>
                                        Incoming webhook requests without a matching <code>X-Telegram-Bot-Api-Secret-Token</code> header are rejected with HTTP <code>401</code> via timing-safe comparison.
                                    </div>
                                </div>
                            </div>
                        </div>
                    </form>
                )}

                {/* ─── TAB 4: MODULAR BACKUP & RESTORE ─── */}
                {activeTab === 'Modular' && (
                    <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginBottom: 20 }}>
                            {/* Export Card */}
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <Download size={16} style={{ color: 'var(--erp-accent-dk)' }} /> Export Module Archive
                                </div>
                                <label className="erp-field-label">Select Module Scope</label>
                                <select className="erp-select w-100 mb-3" value={selectedMod} onChange={e => setSelectedMod(e.target.value)}>
                                    {MODULE_OPTIONS.map(m => {
                                        const st = backupStats.modules?.[m.key];
                                        return (
                                            <option key={m.key} value={m.key}>
                                                {m.label}{st ? ` (${st.rowCount} rows)` : ''}
                                            </option>
                                        );
                                    })}
                                </select>

                                {selectedMod !== 'full_database' && backupStats.modules?.[selectedMod] && (
                                    <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 12 }}>
                                        Tables: {backupStats.modules[selectedMod].tables.join(', ')}
                                    </div>
                                )}

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                                        <input type="checkbox" checked={redactSecrets} onChange={e => setRedactSecrets(e.target.checked)} />
                                        <span>Redact passwords &amp; bot secrets</span>
                                    </label>
                                    <div className="erp-seg-group">
                                        <button type="button" className={`erp-seg-btn ${exportFormat === 'json' ? 'active' : ''}`} onClick={() => setExportFormat('json')}>JSON</button>
                                        <button type="button" className={`erp-seg-btn ${exportFormat === 'csv' ? 'active' : ''}`} onClick={() => setExportFormat('csv')}>CSV</button>
                                    </div>
                                </div>

                                <button type="button" className="erp-btn active" disabled={saving || !isAdmin} onClick={handleExportModule}>
                                    <Download size={14} /> Download {selectedMod} ({exportFormat.toUpperCase()})
                                </button>
                            </div>

                            {/* Restore Card */}
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <Upload size={16} style={{ color: '#d97706' }} /> Scope-Guarded Restore
                                </div>
                                <p style={{ fontSize: 12.5, color: 'var(--erp-muted)', marginTop: 0 }}>
                                    Uploading a JSON archive runs a dry-run scope check against <strong>{selectedMod}</strong> first. Any table outside the selected module blocks restore before any data is deleted.
                                </p>
                                <input ref={restoreFileRef} type="file" accept=".json,application/json" hidden onChange={handleRestoreFileSelected} />
                                <button type="button" className="erp-btn" disabled={!isAdmin} onClick={() => restoreFileRef.current?.click()}>
                                    <Upload size={14} /> Inspect &amp; Restore JSON Backup
                                </button>
                            </div>
                        </div>

                        {/* Backup Activity History (DataTableWrapper) */}
                        <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--erp-muted)', marginBottom: 10 }}>
                            Backup &amp; Restore Audit History
                        </div>
                        <DataTableWrapper
                            id="settings-backup-history-dt"
                            dataKey={`bh-${backupHistory.length}-${calendarMode}`}
                            pageLength={10}
                            order={[[0, 'desc']]}
                            exportTitle="Backup_History"
                        >
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Archive Code</th>
                                    <th>Operation</th>
                                    <th>Module</th>
                                    <th className="text-end">Rows · Size</th>
                                    <th>Performed By</th>
                                    <th>Notes</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {backupHistory.map(row => (
                                    <tr key={row.id}>
                                        <td data-order={row.createdAt ? new Date(row.createdAt).getTime() : 0} style={{ whiteSpace: 'nowrap' }}>{fmtDate(row.createdAt)}</td>
                                        <td><span className="erp-id-accent">{row.archiveCode}</span></td>
                                        <td style={{ fontWeight: 700 }}>{row.operationType}</td>
                                        <td>{row.moduleKey} ({row.format})</td>
                                        <td className="text-end">{Number(row.recordCount || 0).toLocaleString()} · {row.sizeKb} KB</td>
                                        <td>{row.performedBy || 'Admin'}</td>
                                        <td style={{ fontSize: 12, color: 'var(--erp-muted)' }}>{row.notes || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </>
                )}

                {/* ─── TAB 5: PERIOD CLOSE (Guided 3-Step Flow) ─── */}
                {activeTab === 'Backup' && (
                    <>
                        {/* Pre-Close Live Cards */}
                        <div className="tabular-nums" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 18 }}>
                            <div className="erp-card" style={{ padding: '12px 14px' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Physical SKUs</div>
                                <div style={{ fontSize: 18, fontWeight: 800 }}>{backupStats.preClose?.physicalSkus || 0}</div>
                            </div>
                            <div className="erp-card" style={{ padding: '12px 14px' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Inventory Cost Value</div>
                                <div style={{ fontSize: 18, fontWeight: 800 }}>ETB {fmtETB(backupStats.preClose?.inventoryCostValue)}</div>
                            </div>
                            <div className="erp-card" style={{ padding: '12px 14px' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Treasury Cash</div>
                                <div style={{ fontSize: 18, fontWeight: 800 }}>ETB {fmtETB(backupStats.preClose?.treasuryCash)}</div>
                            </div>
                            <div className="erp-card" style={{ padding: '12px 14px' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Docs to Archive</div>
                                <div style={{ fontSize: 18, fontWeight: 800, color: '#d97706' }}>{backupStats.preClose?.docsToArchive || 0}</div>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 16 }}>
                            {/* Step 01 */}
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div className="erp-id-accent" style={{ fontSize: 12, marginBottom: 4 }}>STEP 01</div>
                                <h4 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Download Ending Snapshot</h4>
                                <p style={{ fontSize: 12.5, color: 'var(--erp-muted)', lineHeight: 1.5 }}>
                                    Exports current physical item quantities, per-warehouse bin balances, and bank closing balances as a verified JSON archive.
                                </p>
                                <button type="button" className="erp-btn active" disabled={saving || !isAdmin} onClick={handleDownloadEndingSnapshot}>
                                    <Download size={14} /> Download Ending Balance Snapshot
                                </button>
                            </div>

                            {/* Step 02 */}
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div className="erp-id-accent" style={{ fontSize: 12, marginBottom: 4 }}>STEP 02</div>
                                <h4 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Configure Next Period</h4>
                                <div className="mb-2">
                                    <label className="erp-field-label">Opening Balance Date</label>
                                    <input type="date" className="erp-input w-100" value={closingDate} onChange={e => setClosingDate(e.target.value)} />
                                </div>
                                <div className="mb-3">
                                    <label className="erp-field-label">Next Fiscal Year Label</label>
                                    <input className="erp-input w-100" value={nextFiscalYear} onChange={e => setNextFiscalYear(e.target.value)} placeholder="e.g. FY 2027/28" />
                                </div>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, marginBottom: 6, cursor: 'pointer' }}>
                                    <input type="checkbox" checked={carryForwardBank} onChange={e => setCarryForwardBank(e.target.checked)} />
                                    <span>Consolidate Bank Ledger into Opening Balances</span>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, cursor: 'pointer' }}>
                                    <input type="checkbox" checked={clearProdTickets} onChange={e => setClearProdTickets(e.target.checked)} />
                                    <span>Clear closed Production &amp; Ticket orders</span>
                                </label>
                            </div>

                            {/* Step 03 */}
                            <div className="erp-card" style={{ padding: 18 }}>
                                <div className="erp-id-accent" style={{ fontSize: 12, marginBottom: 4 }}>STEP 03</div>
                                <h4 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Verify &amp; Close Period</h4>
                                <p style={{ fontSize: 12.5, color: 'var(--erp-muted)', lineHeight: 1.5 }}>
                                    Upload a previously downloaded Ending Balance Snapshot (or use the one downloaded in Step 01) and confirm with typed phrase.
                                </p>
                                <input ref={snapshotFileRef} type="file" accept=".json,application/json" hidden onChange={handleSnapshotFileSelected} />
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <button type="button" className="erp-btn" disabled={!isAdmin} onClick={() => snapshotFileRef.current?.click()}>
                                        <Upload size={14} /> {snapshotData ? `Snapshot Ready (${snapshotData.inventory_quantities?.length || 0} SKUs)` : 'Upload Ending Snapshot JSON'}
                                    </button>
                                    <button
                                        type="button"
                                        className="erp-btn"
                                        disabled={!snapshotData || !isAdmin}
                                        style={{ color: '#dc2626', borderColor: '#dc2626', opacity: snapshotData ? 1 : 0.5 }}
                                        onClick={() => setPeriodModalOpen(true)}
                                    >
                                        <AlertTriangle size={14} /> Execute Period Close
                                    </button>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* Overlays (No Outside-Click Close) */}
            <PrintHeaderPreviewModal isOpen={previewOpen} settings={general} onClose={() => setPreviewOpen(false)} />

            <PaymentMethodDetailModal
                pm={pmModal.pm}
                isCreate={pmModal.isCreate}
                canEdit={canEdit}
                canDelete={canDelete}
                saving={saving}
                onClose={() => setPmModal({ pm: null, isCreate: false })}
                onSave={handleSavePM}
                onDelete={handleDeletePM}
            />

            <RestoreConfirmModal
                isOpen={Boolean(restoreDryRun)}
                dryRunResult={restoreDryRun}
                targetModule={selectedMod}
                restoring={restoring}
                onClose={() => { setRestoreDryRun(null); setRestorePayload(null); }}
                onConfirm={handleCommitRestore}
            />

            <PeriodCloseConfirmModal
                isOpen={periodModalOpen}
                closing={closingPeriod}
                summary={{
                    closingDate,
                    newFiscalYearLabel: nextFiscalYear,
                    itemCount: snapshotData?.inventory_quantities?.length || 0,
                    warehouseCount: snapshotData?.warehouse_balances?.length || 0,
                    carryForwardBankBalances: carryForwardBank,
                    clearProductionAndTickets: clearProdTickets
                }}
                onClose={() => setPeriodModalOpen(false)}
                onConfirm={handleExecutePeriodClose}
            />
        </div>
    );
};

export default Settings;
