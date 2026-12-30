import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import axios from 'axios';
import {
    ShieldCheck, Sun, Moon, LogOut, RefreshCw, Calendar,
    Building2, Clock, AlertTriangle, Users, Send, FileText,
    Eye, EyeOff, Lock, X
} from 'lucide-react';
import API_URL from '../config';
import { SAAS_APP_CATALOG } from '../apps/registry';
import { useCalendarMode } from '../utils/calendarMode';
import SuperAdminTenantsTab from '../components/superadmin/SuperAdminTenantsTab';
import TenantDetailModal from '../components/superadmin/TenantDetailModal';
import NewTenantModal from '../components/superadmin/NewTenantModal';
import SuperAdminRbacTab from '../components/superadmin/SuperAdminRbacTab';
import SuperAdminUserModal from '../components/superadmin/SuperAdminUserModal';
import SuperAdminRoleModal from '../components/superadmin/SuperAdminRoleModal';
import SuperAdminTelegramTab from '../components/superadmin/SuperAdminTelegramTab';
import SuperAdminAuditTab from '../components/superadmin/SuperAdminAuditTab';

const isExpiringOrExpired = (t) => {
    if (!t.license_expires_at) return false;
    const diffDays = (new Date(t.license_expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    return diffDays <= 30;
};

const SuperAdmin = () => {
    const [token, setToken] = useState(() => {
        const saved = localStorage.getItem('saas_superadmin_token');
        if (!saved || saved === 'undefined' || saved === 'null') {
            localStorage.removeItem('saas_superadmin_token');
            return '';
        }
        return saved;
    });

    const [darkMode, setDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');
    const [calendarMode, setCalendarMode] = useCalendarMode();

    // Login state
    const [loginForm, setLoginForm] = useState({ username: '', password: '' });
    const [showLoginPwd, setShowLoginPwd] = useState(false);
    const [loginBusy, setLoginBusy] = useState(false);
    const [loginError, setLoginError] = useState('');

    // Profile & active tab
    const [adminProfile, setAdminProfile] = useState(null);
    const adminProfileRef = useRef(null);
    const [activeTab, setActiveTab] = useState('tenants');

    // Data collections
    const [tenants, setTenants] = useState([]);
    const [appsCatalog, setAppsCatalog] = useState(SAAS_APP_CATALOG);
    const [adminUsers, setAdminUsers] = useState([]);
    const [adminRoles, setAdminRoles] = useState([]);
    const [telegramSettings, setTelegramSettings] = useState(null);
    const [detectedChats, setDetectedChats] = useState([]);
    const [detectWarning, setDetectWarning] = useState('');
    const [auditLogs, setAuditLogs] = useState([]);

    // Filters
    const [statusFilter, setStatusFilter] = useState('all');
    const [appFilter, setAppFilter] = useState('all');
    const [auditSeverity, setAuditSeverity] = useState('all');

    // Modals & busy states
    const [selectedTenantId, setSelectedTenantId] = useState(null);
    const [showNewTenant, setShowNewTenant] = useState(false);
    const [newTenantError, setNewTenantError] = useState('');
    const [tenantBusy, setTenantBusy] = useState(false);

    const [userModalState, setUserModalState] = useState({ open: false, user: null, error: '' });
    const [roleModalState, setRoleModalState] = useState({ open: false, role: null, error: '' });
    const [rbacBusy, setRbacBusy] = useState(false);
    const [telegramBusy, setTelegramBusy] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Inline toast
    const [toast, setToast] = useState(null);
    const showToast = useCallback((type, text) => {
        setToast({ type, text });
    }, []);

    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), 5000);
        return () => clearTimeout(t);
    }, [toast]);

    useEffect(() => {
        document.body.classList.toggle('dark', darkMode);
        localStorage.setItem('theme', darkMode ? 'dark' : 'light');
    }, [darkMode]);

    const authHeaders = useCallback((overrideToken) => ({
        headers: { Authorization: `Bearer ${overrideToken || token}` }
    }), [token]);

    const handleAuthError = useCallback((err) => {
        if (err?.response?.status === 401) {
            setToken('');
            setAdminProfile(null);
            localStorage.removeItem('saas_superadmin_token');
            setLoginError(err.response?.data?.error || 'Session expired. Please sign in again.');
            return true;
        }
        return false;
    }, []);

    const can = useCallback((mod, action) => {
        if (!adminProfile) return false;
        if (adminProfile.is_system) return true;
        return Boolean(adminProfile.permissions?.[mod]?.[action]);
    }, [adminProfile]);

    // Data loaders
    const fetchTenants = useCallback(async (tk) => {
        try {
            const res = await axios.get(`${API_URL}/saas/admin/tenants`, authHeaders(tk));
            setTenants(res.data?.tenants || []);
            if (Array.isArray(res.data?.apps) && res.data.apps.length) {
                setAppsCatalog(res.data.apps);
            }
        } catch (err) {
            if (!handleAuthError(err) && err.response?.status !== 403) {
                showToast('error', err.response?.data?.error || 'Failed to load workspaces.');
            }
        }
    }, [authHeaders, handleAuthError, showToast]);

    const fetchUsersAndRoles = useCallback(async (tk, profile) => {
        const p = profile || adminProfileRef.current;
        const isSys = Boolean(p?.is_system);
        const allowUsers = isSys || Boolean(p?.permissions?.users?.view);
        const allowRoles = isSys || Boolean(p?.permissions?.roles?.view);
        try {
            const reqs = [];
            if (allowUsers) reqs.push(axios.get(`${API_URL}/saas/admin/users`, authHeaders(tk)).then(r => setAdminUsers(r.data?.users || [])));
            if (allowRoles) reqs.push(axios.get(`${API_URL}/saas/admin/roles`, authHeaders(tk)).then(r => setAdminRoles(r.data?.roles || [])));
            await Promise.all(reqs);
        } catch (err) {
            if (!handleAuthError(err) && err.response?.status !== 403) {
                showToast('error', err.response?.data?.error || 'Failed to load portal operators & roles.');
            }
        }
    }, [authHeaders, handleAuthError, showToast]);

    const fetchTelegramSettings = useCallback(async (tk) => {
        try {
            const res = await axios.get(`${API_URL}/saas/admin/settings`, authHeaders(tk));
            setTelegramSettings(res.data?.settings || {});
        } catch (err) {
            if (!handleAuthError(err) && err.response?.status !== 403) {
                showToast('error', err.response?.data?.error || 'Failed to load Telegram settings.');
            }
        }
    }, [authHeaders, handleAuthError, showToast]);

    const fetchAuditLogs = useCallback(async (tk) => {
        try {
            const res = await axios.get(`${API_URL}/saas/admin/audit-logs?limit=250`, authHeaders(tk));
            setAuditLogs(res.data?.logs || []);
        } catch (err) {
            if (!handleAuthError(err) && err.response?.status !== 403) {
                showToast('error', err.response?.data?.error || 'Failed to load audit logs.');
            }
        }
    }, [authHeaders, handleAuthError, showToast]);

    const bootstrapSession = useCallback(async (activeToken) => {
        if (!activeToken) return;
        setRefreshing(true);
        try {
            const meRes = await axios.get(`${API_URL}/saas/admin/me`, authHeaders(activeToken));
            const profile = meRes.data?.admin || meRes.data;
            adminProfileRef.current = profile;
            setAdminProfile(profile);

            const isSys = Boolean(profile?.is_system);
            const perms = profile?.permissions || {};
            const jobs = [];
            if (isSys || perms.tenants?.view) jobs.push(fetchTenants(activeToken));
            if (isSys || perms.users?.view || perms.roles?.view) jobs.push(fetchUsersAndRoles(activeToken, profile));
            if (isSys || perms.settings?.view) jobs.push(fetchTelegramSettings(activeToken));
            if (isSys || perms.audit?.view) jobs.push(fetchAuditLogs(activeToken));
            await Promise.all(jobs);

            // Ensure active tab is permitted
            if (!(isSys || perms.tenants?.view)) {
                if (isSys || perms.users?.view || perms.roles?.view) setActiveTab('rbac');
                else if (isSys || perms.settings?.view) setActiveTab('telegram');
                else if (isSys || perms.audit?.view) setActiveTab('audit');
            }
        } catch (err) {
            handleAuthError(err);
        } finally {
            setRefreshing(false);
        }
    }, [authHeaders, fetchAuditLogs, fetchTelegramSettings, fetchTenants, fetchUsersAndRoles, handleAuthError]);

    useEffect(() => {
        if (token) {
            bootstrapSession(token);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    // Login & Logout
    const handleLogin = async (e) => {
        e.preventDefault();
        setLoginError('');
        setLoginBusy(true);
        try {
            const res = await axios.post(`${API_URL}/saas/admin/login`, {
                username: loginForm.username.trim(),
                password: loginForm.password
            });
            const tk = res.data?.token;
            if (!tk) throw new Error('Invalid login response.');
            localStorage.setItem('saas_superadmin_token', tk);
            setToken(tk);
            setLoginForm({ username: '', password: '' });
        } catch (err) {
            const status = err?.response?.status;
            const retryAfter = err?.response?.headers?.['retry-after'];
            if (status === 429) {
                setLoginError(err.response?.data?.error || `Too many failed attempts. Please retry in ${retryAfter || 900}s.`);
            } else {
                setLoginError(err.response?.data?.error || err.message || 'Sign-in failed.');
            }
        } finally {
            setLoginBusy(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('saas_superadmin_token');
        setToken('');
        setAdminProfile(null);
        setTenants([]);
        setAdminUsers([]);
        setAdminRoles([]);
        setAuditLogs([]);
        setSelectedTenantId(null);
    };

    // Derived KPIs & selected tenant
    const selectedTenant = useMemo(
        () => tenants.find(t => Number(t.id) === Number(selectedTenantId)) || null,
        [tenants, selectedTenantId]
    );

    const kpis = useMemo(() => {
        const active = tenants.filter(t => t.status === 'active').length;
        const pending = tenants.filter(t => t.status === 'pending').length;
        const expiringOrSusp = tenants.filter(t => t.status === 'suspended' || isExpiringOrExpired(t)).length;
        const activeOperators = adminUsers.filter(u => u.status === 'active').length;
        return { active, pending, expiringOrSusp, activeOperators };
    }, [tenants, adminUsers]);

    const activeSystemAdminCount = useMemo(
        () => adminUsers.filter(u => Boolean(u.role_is_system || u.is_system) && u.status === 'active').length,
        [adminUsers]
    );

    // Tenant Actions
    const handleCreateTenant = async (payload) => {
        setTenantBusy(true);
        setNewTenantError('');
        try {
            const res = await axios.post(`${API_URL}/saas/admin/tenants`, payload, authHeaders());
            showToast('success', res.data?.message || 'Workspace created successfully.');
            setShowNewTenant(false);
            await fetchTenants();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) {
                setNewTenantError(err.response?.data?.error || 'Failed to create workspace.');
            }
        } finally {
            setTenantBusy(false);
        }
    };

    const handleApproveTenant = async (tenantId) => {
        setTenantBusy(true);
        try {
            const res = await axios.post(`${API_URL}/saas/admin/tenants/${tenantId}/approve`, {}, authHeaders());
            showToast('success', res.data?.message || 'Workspace approved & provisioned.');
            await fetchTenants();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Approval failed.');
        } finally {
            setTenantBusy(false);
        }
    };

    const handleSuspendToggle = async (tenantId) => {
        setTenantBusy(true);
        try {
            const res = await axios.post(`${API_URL}/saas/admin/tenants/${tenantId}/suspend`, {}, authHeaders());
            showToast('success', res.data?.message || 'Workspace status updated.');
            await fetchTenants();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Status update failed.');
        } finally {
            setTenantBusy(false);
        }
    };

    const handleSaveLicense = async (tenantId, payload) => {
        setTenantBusy(true);
        try {
            const res = await axios.patch(`${API_URL}/saas/admin/tenants/${tenantId}/license`, payload, authHeaders());
            showToast('success', res.data?.message || 'License updated.');
            await fetchTenants();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Failed to save license.');
        } finally {
            setTenantBusy(false);
        }
    };

    const handleProvisionApp = async (tenantId, appType) => {
        setTenantBusy(true);
        try {
            const res = await axios.post(`${API_URL}/saas/admin/tenants/${tenantId}/apps`, { app_type: appType }, authHeaders());
            showToast('success', res.data?.message || `Provisioned ${appType}.`);
            await fetchTenants();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Failed to provision app.');
        } finally {
            setTenantBusy(false);
        }
    };

    const handleToggleApp = async (tenantId, appType, status) => {
        setTenantBusy(true);
        try {
            const res = await axios.patch(`${API_URL}/saas/admin/tenants/${tenantId}/apps/${appType}`, { status }, authHeaders());
            showToast('success', res.data?.message || 'App status updated.');
            await fetchTenants();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Failed to update app status.');
        } finally {
            setTenantBusy(false);
        }
    };

    const handleDeleteTenant = async (tenantId, { dropDb, confirmSubdomain }) => {
        setTenantBusy(true);
        try {
            const res = await axios.delete(`${API_URL}/saas/admin/tenants/${tenantId}`, {
                ...authHeaders(),
                params: { dropDb: dropDb ? 'true' : 'false' },
                data: { confirmSubdomain }
            });
            showToast('success', res.data?.message || 'Workspace permanently deleted.');
            setSelectedTenantId(null);
            await fetchTenants();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Failed to delete workspace.');
        } finally {
            setTenantBusy(false);
        }
    };

    // RBAC Actions
    const handleSaveUser = async (payload, userId) => {
        setRbacBusy(true);
        setUserModalState(s => ({ ...s, error: '' }));
        try {
            const res = userId
                ? await axios.put(`${API_URL}/saas/admin/users/${userId}`, payload, authHeaders())
                : await axios.post(`${API_URL}/saas/admin/users`, payload, authHeaders());
            showToast('success', res.data?.message || 'Operator saved.');
            setUserModalState({ open: false, user: null, error: '' });
            await fetchUsersAndRoles();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) {
                setUserModalState(s => ({ ...s, error: err.response?.data?.error || 'Failed to save operator.' }));
            }
        } finally {
            setRbacBusy(false);
        }
    };

    const handleDeleteUser = async (userId) => {
        setRbacBusy(true);
        setUserModalState(s => ({ ...s, error: '' }));
        try {
            const res = await axios.delete(`${API_URL}/saas/admin/users/${userId}`, authHeaders());
            showToast('success', res.data?.message || 'Operator deleted.');
            setUserModalState({ open: false, user: null, error: '' });
            await fetchUsersAndRoles();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) {
                setUserModalState(s => ({ ...s, error: err.response?.data?.error || 'Failed to delete operator.' }));
            }
        } finally {
            setRbacBusy(false);
        }
    };

    const handleSaveRole = async (payload, roleId) => {
        setRbacBusy(true);
        setRoleModalState(s => ({ ...s, error: '' }));
        try {
            const res = roleId
                ? await axios.put(`${API_URL}/saas/admin/roles/${roleId}`, payload, authHeaders())
                : await axios.post(`${API_URL}/saas/admin/roles`, payload, authHeaders());
            showToast('success', res.data?.message || 'Role saved.');
            setRoleModalState({ open: false, role: null, error: '' });
            await fetchUsersAndRoles();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) {
                setRoleModalState(s => ({ ...s, error: err.response?.data?.error || 'Failed to save role.' }));
            }
        } finally {
            setRbacBusy(false);
        }
    };

    const handleDeleteRole = async (roleId) => {
        setRbacBusy(true);
        setRoleModalState(s => ({ ...s, error: '' }));
        try {
            const res = await axios.delete(`${API_URL}/saas/admin/roles/${roleId}`, authHeaders());
            showToast('success', res.data?.message || 'Role deleted.');
            setRoleModalState({ open: false, role: null, error: '' });
            await fetchUsersAndRoles();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) {
                setRoleModalState(s => ({ ...s, error: err.response?.data?.error || 'Failed to delete role.' }));
            }
        } finally {
            setRbacBusy(false);
        }
    };

    // Telegram Actions
    const handleSaveTelegram = async (form) => {
        setTelegramBusy(true);
        try {
            const res = await axios.put(`${API_URL}/saas/admin/settings`, form, authHeaders());
            showToast('success', res.data?.message || 'Telegram settings saved.');
            await fetchTelegramSettings();
            if (can('audit', 'view')) fetchAuditLogs();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Failed to save Telegram settings.');
        } finally {
            setTelegramBusy(false);
        }
    };

    const handleTestTelegram = async (form) => {
        setTelegramBusy(true);
        try {
            const res = await axios.post(`${API_URL}/saas/admin/settings/test-telegram`, {
                telegram_bot_token: form.telegram_bot_token || undefined,
                telegram_chat_id: form.telegram_chat_id || undefined
            }, authHeaders());
            showToast('success', res.data?.message || 'Test alert sent successfully.');
            await fetchTelegramSettings();
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Test alert failed.');
        } finally {
            setTelegramBusy(false);
        }
    };

    const handleDetectChats = async (botToken, forceDropWebhook = false) => {
        setTelegramBusy(true);
        setDetectWarning('');
        try {
            const res = await axios.post(`${API_URL}/saas/admin/settings/detect-telegram-chats`, {
                telegram_bot_token: botToken || undefined,
                force_drop_webhook: forceDropWebhook
            }, authHeaders());
            if (res.data?.webhookActive) {
                setDetectWarning(res.data?.message || 'An active webhook is configured on this bot; polling was skipped to avoid disrupting it.');
                setDetectedChats([]);
            } else {
                setDetectedChats(res.data?.chats || []);
                if (!(res.data?.chats || []).length) {
                    showToast('info', 'No recent chats found. Send /start to your bot and try again.');
                }
            }
        } catch (err) {
            if (!handleAuthError(err)) showToast('error', err.response?.data?.error || 'Failed to detect chats.');
        } finally {
            setTelegramBusy(false);
        }
    };

    // ==================== LOGIN GATE ====================
    if (!token) {
        return (
            <div style={{
                minHeight: '100vh',
                background: 'var(--bg-color)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: 20
            }}>
                <form
                    onSubmit={handleLogin}
                    className="erp-card"
                    style={{
                        width: '100%', maxWidth: 410, overflow: 'hidden',
                        padding: 0, boxShadow: '0 16px 40px rgba(0,0,0,0.12)'
                    }}
                >
                    <div style={{
                        background: '#1a3a3f', color: '#fff', padding: '20px 22px',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <ShieldCheck size={22} style={{ color: '#62c9d5' }} />
                            <div>
                                <div style={{ fontWeight: 700, fontSize: 16 }}>NineSaaS Control Plane</div>
                                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.72)' }}>SuperAdmin Portal Authentication</div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setDarkMode(d => !d)}
                            title="Toggle theme"
                            style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
                        >
                            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                        </button>
                    </div>

                    <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {loginError && (
                            <div style={{
                                padding: '10px 12px', borderRadius: 6,
                                background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)',
                                color: '#dc3545', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 7
                            }}>
                                <Lock size={14} style={{ flexShrink: 0 }} />
                                <span>{loginError}</span>
                            </div>
                        )}

                        <div>
                            <label className="erp-field-label">Username</label>
                            <input
                                type="text"
                                className="erp-input w-100"
                                required
                                autoFocus
                                value={loginForm.username}
                                onChange={(e) => setLoginForm(f => ({ ...f, username: e.target.value }))}
                                placeholder="superadmin"
                            />
                        </div>

                        <div>
                            <label className="erp-field-label">Password</label>
                            <div style={{ position: 'relative' }}>
                                <input
                                    type={showLoginPwd ? 'text' : 'password'}
                                    className="erp-input w-100"
                                    required
                                    value={loginForm.password}
                                    onChange={(e) => setLoginForm(f => ({ ...f, password: e.target.value }))}
                                    placeholder="Enter password"
                                    style={{ paddingRight: 36 }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowLoginPwd(v => !v)}
                                    style={{
                                        position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                                        background: 'transparent', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer'
                                    }}
                                >
                                    {showLoginPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="erp-btn active"
                            disabled={loginBusy}
                            style={{ width: '100%', justifyContent: 'center', padding: '10px 14px', fontWeight: 700, marginTop: 4 }}
                        >
                            {loginBusy ? 'Signing in...' : 'Sign In to Control Plane'}
                        </button>
                    </div>
                </form>
            </div>
        );
    }

    // ==================== MAIN CONTROL PLANE ====================
    const tabs = [
        can('tenants', 'view') && { id: 'tenants', label: 'Workspaces', icon: Building2, count: tenants.length },
        (can('users', 'view') || can('roles', 'view')) && { id: 'rbac', label: 'Operators & Roles', icon: Users, count: adminUsers.length },
        can('settings', 'view') && { id: 'telegram', label: 'Telegram Alerts', icon: Send },
        can('audit', 'view') && { id: 'audit', label: 'Audit Log', icon: FileText, count: auditLogs.length }
    ].filter(Boolean);

    return (
        <div style={{ minHeight: '100vh', background: 'var(--bg-color)', color: 'var(--erp-text)' }}>
            {/* Odoo-Style Topbar */}
            <header style={{
                height: 46, background: '#1a3a3f', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '0 18px', position: 'sticky', top: 0, zIndex: 100,
                borderBottom: '1px solid rgba(255,255,255,0.08)'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <ShieldCheck size={19} style={{ color: '#62c9d5' }} />
                    <span style={{ fontWeight: 700, fontSize: 14.5, letterSpacing: '-0.01em' }}>NineSaaS Control Plane</span>
                    {adminProfile?.role_name && (
                        <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.7)', marginLeft: 4 }}>
                            · {adminProfile.role_name}
                        </span>
                    )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {/* Global Calendar Mode Switcher */}
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Calendar size={13} style={{ color: '#62c9d5' }} />
                        <select
                            value={calendarMode}
                            onChange={(e) => setCalendarMode(e.target.value)}
                            title="Date Display Calendar"
                            style={{
                                background: 'rgba(255,255,255,0.1)', color: '#fff',
                                border: '1px solid rgba(255,255,255,0.2)', borderRadius: 4,
                                padding: '3px 7px', fontSize: 11.5, cursor: 'pointer'
                            }}
                        >
                            <option value="GC" style={{ color: '#111' }}>GC</option>
                            <option value="EC" style={{ color: '#111' }}>EC</option>
                            <option value="BOTH" style={{ color: '#111' }}>EC + GC</option>
                        </select>
                    </div>

                    <button
                        type="button"
                        onClick={() => bootstrapSession(token)}
                        disabled={refreshing}
                        title="Refresh all data"
                        style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4, opacity: refreshing ? 0.5 : 1 }}
                    >
                        <RefreshCw size={15} />
                    </button>

                    <button
                        type="button"
                        onClick={() => setDarkMode(d => !d)}
                        title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
                    >
                        {darkMode ? <Sun size={15} /> : <Moon size={15} />}
                    </button>

                    <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.85)', fontWeight: 600 }}>
                        {adminProfile?.name || adminProfile?.username || 'Operator'}
                    </span>

                    <button
                        type="button"
                        onClick={handleLogout}
                        style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5,
                            background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
                            color: '#fff', borderRadius: 4, padding: '4px 9px', fontSize: 12, cursor: 'pointer'
                        }}
                    >
                        <LogOut size={13} /> Sign Out
                    </button>
                </div>
            </header>

            {/* Centered Main Container */}
            <main style={{ maxWidth: 1800, margin: '0 auto', padding: '18px 20px 36px' }}>
                {/* Inline Toast Banner */}
                {toast && (
                    <div style={{
                        marginBottom: 14, padding: '10px 14px', borderRadius: 6,
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                        fontSize: 13, fontWeight: 500,
                        background: toast.type === 'error'
                            ? 'rgba(220,53,69,0.12)'
                            : toast.type === 'info'
                                ? 'rgba(98,201,213,0.15)'
                                : 'rgba(40,167,69,0.12)',
                        border: `1px solid ${toast.type === 'error' ? 'rgba(220,53,69,0.4)' : toast.type === 'info' ? 'rgba(98,201,213,0.45)' : 'rgba(40,167,69,0.4)'}`,
                        color: toast.type === 'error' ? '#dc3545' : toast.type === 'info' ? '#0e7490' : '#28a745'
                    }}>
                        <span>{toast.text}</span>
                        <button type="button" onClick={() => setToast(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}>
                            <X size={15} />
                        </button>
                    </div>
                )}

                {/* 4 Clickable KPI Strip */}
                <div style={{
                    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 12, marginBottom: 16
                }}>
                    <div
                        className="erp-card"
                        onClick={() => { if (can('tenants', 'view')) { setActiveTab('tenants'); setStatusFilter('active'); } }}
                        style={{ padding: '14px 16px', cursor: can('tenants', 'view') ? 'pointer' : 'default' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--erp-muted)', fontSize: 12, fontWeight: 600 }}>
                            <span>Active Workspaces</span>
                            <Building2 size={15} style={{ color: '#0e7490' }} />
                        </div>
                        <div className="font-mono-num" style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>{kpis.active}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginTop: 2 }}>of {tenants.length} total registered</div>
                    </div>

                    <div
                        className="erp-card"
                        onClick={() => { if (can('tenants', 'view')) { setActiveTab('tenants'); setStatusFilter('pending'); } }}
                        style={{ padding: '14px 16px', cursor: can('tenants', 'view') ? 'pointer' : 'default' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--erp-muted)', fontSize: 12, fontWeight: 600 }}>
                            <span>Pending Approvals</span>
                            <Clock size={15} style={{ color: kpis.pending > 0 ? '#d97706' : 'var(--erp-muted)' }} />
                        </div>
                        <div className="font-mono-num" style={{ fontSize: 24, fontWeight: 700, marginTop: 6, color: kpis.pending > 0 ? '#d97706' : 'inherit' }}>
                            {kpis.pending}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginTop: 2 }}>Awaiting DB provisioning</div>
                    </div>

                    <div
                        className="erp-card"
                        onClick={() => { if (can('tenants', 'view')) { setActiveTab('tenants'); setStatusFilter('expiring'); } }}
                        style={{ padding: '14px 16px', cursor: can('tenants', 'view') ? 'pointer' : 'default' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--erp-muted)', fontSize: 12, fontWeight: 600 }}>
                            <span>Expiring / Suspended</span>
                            <AlertTriangle size={15} style={{ color: kpis.expiringOrSusp > 0 ? '#dc3545' : 'var(--erp-muted)' }} />
                        </div>
                        <div className="font-mono-num" style={{ fontSize: 24, fontWeight: 700, marginTop: 6, color: kpis.expiringOrSusp > 0 ? '#dc3545' : 'inherit' }}>
                            {kpis.expiringOrSusp}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginTop: 2 }}>≤ 30d license or suspended</div>
                    </div>

                    <div
                        className="erp-card"
                        onClick={() => { if (can('users', 'view') || can('roles', 'view')) setActiveTab('rbac'); }}
                        style={{ padding: '14px 16px', cursor: (can('users', 'view') || can('roles', 'view')) ? 'pointer' : 'default' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--erp-muted)', fontSize: 12, fontWeight: 600 }}>
                            <span>Portal Operators</span>
                            <Users size={15} style={{ color: '#0e7490' }} />
                        </div>
                        <div className="font-mono-num" style={{ fontSize: 24, fontWeight: 700, marginTop: 6 }}>{kpis.activeOperators}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginTop: 2 }}>{adminRoles.length} configured roles</div>
                    </div>
                </div>

                {/* Unified ERP Tab Bar */}
                <div style={{
                    display: 'flex', gap: 4, borderBottom: '1px solid var(--erp-border)',
                    marginBottom: 16, overflowX: 'auto'
                }}>
                    {tabs.map(t => {
                        const Icon = t.icon;
                        const active = activeTab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setActiveTab(t.id)}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 7,
                                    padding: '10px 16px', fontSize: 13, fontWeight: active ? 700 : 500,
                                    background: active ? 'var(--erp-card)' : 'transparent',
                                    color: active ? 'var(--erp-text)' : 'var(--erp-muted)',
                                    border: 'none',
                                    borderBottom: active ? '2px solid #62c9d5' : '2px solid transparent',
                                    borderTopLeftRadius: 6, borderTopRightRadius: 6,
                                    cursor: 'pointer', whiteSpace: 'nowrap'
                                }}
                            >
                                <Icon size={14} />
                                <span>{t.label}</span>
                                {typeof t.count === 'number' && (
                                    <span className="font-mono-num" style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                        ({t.count})
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Tab Content */}
                <div className="erp-card" style={{ padding: 16 }}>
                    {activeTab === 'tenants' && can('tenants', 'view') && (
                        <SuperAdminTenantsTab
                            tenants={tenants}
                            apps={appsCatalog}
                            statusFilter={statusFilter}
                            setStatusFilter={setStatusFilter}
                            appFilter={appFilter}
                            setAppFilter={setAppFilter}
                            calendarMode={calendarMode}
                            canAdd={can('tenants', 'add')}
                            onSelectTenant={(tOrId) => setSelectedTenantId(typeof tOrId === 'object' ? tOrId?.id : tOrId)}
                            onOpenNewTenant={() => { setNewTenantError(''); setShowNewTenant(true); }}
                        />
                    )}

                    {activeTab === 'rbac' && (can('users', 'view') || can('roles', 'view')) && (
                        <SuperAdminRbacTab
                            users={adminUsers}
                            roles={adminRoles}
                            currentAdmin={adminProfile}
                            canViewUsers={can('users', 'view')}
                            canAddUsers={can('users', 'add')}
                            canViewRoles={can('roles', 'view')}
                            canAddRoles={can('roles', 'add')}
                            calendarMode={calendarMode}
                            onSelectUser={(u) => setUserModalState({ open: true, user: u, error: '' })}
                            onOpenNewUser={() => setUserModalState({ open: true, user: null, error: '' })}
                            onSelectRole={(r) => setRoleModalState({ open: true, role: r, error: '' })}
                            onOpenNewRole={() => setRoleModalState({ open: true, role: null, error: '' })}
                        />
                    )}

                    {activeTab === 'telegram' && can('settings', 'view') && (
                        <SuperAdminTelegramTab
                            settings={telegramSettings}
                            canEdit={can('settings', 'edit')}
                            busy={telegramBusy}
                            detectedChats={detectedChats}
                            detectWarning={detectWarning}
                            calendarMode={calendarMode}
                            onSave={handleSaveTelegram}
                            onTest={handleTestTelegram}
                            onDetectChats={handleDetectChats}
                        />
                    )}

                    {activeTab === 'audit' && can('audit', 'view') && (
                        <SuperAdminAuditTab
                            logs={auditLogs}
                            severityFilter={auditSeverity}
                            setSeverityFilter={setAuditSeverity}
                            calendarMode={calendarMode}
                            onRefresh={() => fetchAuditLogs()}
                        />
                    )}
                </div>
            </main>

            {/* Overlays (No outside-click dismissal) */}
            <TenantDetailModal
                tenant={selectedTenant}
                apps={appsCatalog}
                calendarMode={calendarMode}
                canEdit={can('tenants', 'edit')}
                canDelete={can('tenants', 'delete')}
                busy={tenantBusy}
                onClose={() => setSelectedTenantId(null)}
                onApprove={handleApproveTenant}
                onSuspendToggle={handleSuspendToggle}
                onSaveLicense={handleSaveLicense}
                onProvisionApp={handleProvisionApp}
                onToggleApp={handleToggleApp}
                onDeleteTenant={handleDeleteTenant}
            />

            <NewTenantModal
                isOpen={showNewTenant}
                apps={appsCatalog}
                saving={tenantBusy}
                errorMsg={newTenantError}
                onClose={() => setShowNewTenant(false)}
                onCreate={handleCreateTenant}
            />

            <SuperAdminUserModal
                isOpen={userModalState.open}
                user={userModalState.user}
                roles={adminRoles}
                currentAdmin={adminProfile}
                activeSystemAdminCount={activeSystemAdminCount}
                canEdit={can('users', 'edit')}
                canDelete={can('users', 'delete')}
                busy={rbacBusy}
                errorMsg={userModalState.error}
                onClose={() => setUserModalState({ open: false, user: null, error: '' })}
                onSave={handleSaveUser}
                onDelete={handleDeleteUser}
            />

            <SuperAdminRoleModal
                isOpen={roleModalState.open}
                role={roleModalState.role}
                canEdit={can('roles', 'edit')}
                canDelete={can('roles', 'delete')}
                busy={rbacBusy}
                errorMsg={roleModalState.error}
                onClose={() => setRoleModalState({ open: false, role: null, error: '' })}
                onSave={handleSaveRole}
                onDelete={handleDeleteRole}
            />
        </div>
    );
};

export default SuperAdmin;
