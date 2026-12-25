import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck, Database, Building2, Package, Users, Layers, Plus, X,
  Loader2, RefreshCw, Power, Trash2, ExternalLink, Globe, LogOut,
  Calendar, LayoutList, Table as TableIcon, Mail, Lock, Eye, EyeOff,
  CheckCircle2, Clock, PauseCircle, AlertCircle, User, Phone, KeyRound, Menu,
  Settings as SettingsIcon, Send, Bell, Save, Search, Copy, Check, MessageSquare
} from 'lucide-react';
import axios from 'axios';
import API_URL from '../config';
import { formatSubdomainDisplay, getTenantUrl, getLogoUrl } from '../utils/domainUtils';
import { SAAS_APP_CATALOG, getAppMeta } from '../apps/registry';
import DataTableWrapper from '../components/DataTableWrapper';
import ResponsiveTabs from '../components/ResponsiveTabs';
import EthiopianDateBridge from '../components/EthiopianDateBridge';
import { formatEthiopianDate } from '../utils/ethiopianDate';

const SUPER_MODULES = [
  { key: 'tenants', label: 'Workspaces (Tenants)', desc: 'Create, approve, suspend, and delete company workspaces' },
  { key: 'users', label: 'SuperAdmin Users', desc: 'Manage SuperAdmin portal user accounts' },
  { key: 'roles', label: 'Roles & Permissions', desc: 'Create and edit custom roles and permission rules' },
  { key: 'settings', label: 'Platform Settings', desc: 'Configure Telegram Bot notifications and platform settings' }
];

const EMPTY_PERMS = {
  tenants: { view: true, add: false, edit: false, delete: false },
  users: { view: false, add: false, edit: false, delete: false },
  roles: { view: false, add: false, edit: false, delete: false },
  settings: { view: false, add: false, edit: false, delete: false }
};

const getAppColor = (app) => app?.badgeColor || app?.color || '#0369a1';

const renderAppIcon = (iconName, size = 14) => {
  if (iconName === 'building') return <Building2 size={size} />;
  if (iconName === 'package') return <Package size={size} />;
  if (iconName === 'users') return <Users size={size} />;
  return <Layers size={size} />;
};

const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'SA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const formatDateShort = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const summarizePermissions = (perms = {}, isSystem = false) => {
  if (isSystem) return 'Full Unrestricted Access';
  const parts = [];
  SUPER_MODULES.forEach(m => {
    const p = perms?.[m.key] || {};
    const acts = ['view', 'add', 'edit', 'delete'].filter(a => p[a]);
    if (acts.length === 4) parts.push(`${m.label.split(' ')[0]}: Full`);
    else if (acts.length > 0) parts.push(`${m.label.split(' ')[0]}: ${acts.map(a => a[0].toUpperCase()).join('/')}`);
  });
  return parts.length ? parts.join(' • ') : 'No permissions';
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

  const [adminProfile, setAdminProfile] = useState(null);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');
  const [mobileTableMode, setMobileTableMode] = useState(() => localStorage.getItem('mobile_list_mode') === 'table');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Top-level navigation: 'workspaces' | 'users'
  const [activeSection, setActiveSection] = useState('workspaces');

  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Workspaces state
  const [tenants, setTenants] = useState([]);
  const [apps, setApps] = useState(SAAS_APP_CATALOG);
  const [summary, setSummary] = useState({ total: 0, pending: 0, active: 0, suspended: 0, byApp: {} });
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending', 'active', 'suspended', 'all'
  const [appFilter, setAppFilter] = useState('all');
  const [actionLoading, setActionLoading] = useState({});
  const [notification, setNotification] = useState({ type: '', message: '' });

  // Selected Tenant for Manage Tenant Modal
  const [selectedTenantId, setSelectedTenantId] = useState(null);
  const selectedTenant = useMemo(
    () => tenants.find(t => t.id === selectedTenantId) || null,
    [tenants, selectedTenantId]
  );

  // Create Company Workspace Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createFormError, setCreateFormError] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showCreateConfirmPassword, setShowCreateConfirmPassword] = useState(false);
  const [subdomainStatus, setSubdomainStatus] = useState({ state: 'idle', message: '', fullDomain: '' });
  const [createForm, setCreateForm] = useState({
    app_type: 'inventory',
    enabled_apps: ['inventory'],
    company_name: '',
    subdomain: '',
    owner_name: '',
    owner_email: '',
    owner_phone: '',
    admin_username: 'admin',
    admin_password: '',
    admin_confirm_password: '',
    plan: 'standard',
    provisionNow: true
  });
  const [appActionBusy, setAppActionBusy] = useState('');
  const [customAppDbs, setCustomAppDbs] = useState({});

  // Users & Roles state
  const [usersSubTab, setUsersSubTab] = useState('users'); // 'users' | 'roles'
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminRoles, setAdminRoles] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);

  // User Modal
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userSaving, setUserSaving] = useState(false);
  const [userFormError, setUserFormError] = useState('');
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [showConfirmUserPassword, setShowConfirmUserPassword] = useState(false);
  const [userForm, setUserForm] = useState({
    name: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    role_id: '',
    status: 'active'
  });

  // Role Modal
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleForm, setRoleForm] = useState({
    name: '',
    description: '',
    permissions: JSON.parse(JSON.stringify(EMPTY_PERMS))
  });

  // Settings & Telegram Bot state
  const [settingsForm, setSettingsForm] = useState({
    telegram_bot_token: '',
    telegram_chat_id: '',
    notify_on_new_app_request: true,
    notify_on_new_user: true,
    notify_on_approve: true
  });
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [showBotToken, setShowBotToken] = useState(false);
  const [checkingChatId, setCheckingChatId] = useState(false);
  const [detectedChats, setDetectedChats] = useState([]);
  const [chatIdStatus, setChatIdStatus] = useState({ type: '', text: '', canForceDrop: false });
  const [copiedChatId, setCopiedChatId] = useState(null);

  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
    localStorage.setItem('theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    document.body.classList.toggle('mobile-table-view', mobileTableMode);
    localStorage.setItem('mobile_list_mode', mobileTableMode ? 'table' : 'card');
  }, [mobileTableMode]);

  // Live debounced subdomain availability check in Create Company Workspace modal
  useEffect(() => {
    if (!showCreateModal) {
      setSubdomainStatus({ state: 'idle', message: '', fullDomain: '' });
      return;
    }
    const sub = String(createForm.subdomain || '').trim().toLowerCase();
    if (!sub) {
      setSubdomainStatus({ state: 'idle', message: '', fullDomain: '' });
      return;
    }
    if (sub.length < 3) {
      setSubdomainStatus({ state: 'invalid', message: 'Subdomain must be at least 3 characters.', fullDomain: '' });
      return;
    }
    let cancelled = false;
    setSubdomainStatus({ state: 'checking', message: 'Checking availability...', fullDomain: '' });
    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(`${API_URL}/saas/check-subdomain/${encodeURIComponent(sub)}`);
        if (cancelled) return;
        if (res.data?.available) {
          setSubdomainStatus({
            state: 'available',
            message: 'Subdomain is available',
            fullDomain: formatSubdomainDisplay(sub)
          });
        } else {
          setSubdomainStatus({
            state: 'taken',
            message: res.data?.reason || `'${sub}' is not available.`,
            fullDomain: ''
          });
        }
      } catch (err) {
        if (cancelled) return;
        setSubdomainStatus({
          state: 'error',
          message: err.response?.data?.error || 'Could not verify subdomain availability.',
          fullDomain: ''
        });
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [createForm.subdomain, showCreateModal]);

  const authHeaders = (overrideToken) => ({
    headers: { Authorization: `Bearer ${overrideToken || token}` }
  });

  const can = (mod, action) => {
    if (!adminProfile) return true;
    if (adminProfile.is_system) return true;
    return !!adminProfile.permissions?.[mod]?.[action];
  };

  const handleAuthError = (err) => {
    if (err.response?.status === 401) {
      setToken('');
      setAdminProfile(null);
      localStorage.removeItem('saas_superadmin_token');
      setLoginError(err.response?.data?.error || 'Session expired. Please log in again.');
      return true;
    }
    return false;
  };

  const fetchMe = async (overrideToken) => {
    const activeToken = overrideToken || token;
    if (!activeToken || activeToken === 'undefined') return null;
    try {
      const res = await axios.get(`${API_URL}/saas/admin/me`, authHeaders(activeToken));
      if (res.data?.admin) {
        setAdminProfile(res.data.admin);
        return res.data.admin;
      }
    } catch (err) {
      handleAuthError(err);
    }
    return null;
  };

  const fetchTenants = async (overrideToken) => {
    const activeToken = overrideToken || token;
    if (!activeToken || activeToken === 'undefined') return;
    setLoading(true);
    try {
      const res = await axios.get(`${API_URL}/saas/admin/tenants`, authHeaders(activeToken));
      if (!res.data || typeof res.data !== 'object' || !Array.isArray(res.data.tenants)) {
        setNotification({
          type: 'error',
          message: 'Backend API returned HTML instead of JSON. Ensure your Node.js server is running.'
        });
        return;
      }
      setTenants(res.data.tenants || []);
      if (Array.isArray(res.data.apps) && res.data.apps.length > 0) {
        setApps(res.data.apps);
      }
      setSummary(res.data.summary || { total: 0, pending: 0, active: 0, suspended: 0, byApp: {} });
    } catch (err) {
      if (!handleAuthError(err)) {
        setNotification({
          type: 'error',
          message: err.response?.data?.error || err.message || 'Failed to load companies from master database.'
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchUsersAndRoles = async (overrideToken) => {
    const activeToken = overrideToken || token;
    if (!activeToken || activeToken === 'undefined') return;
    setUsersLoading(true);
    try {
      const [uRes, rRes] = await Promise.all([
        axios.get(`${API_URL}/saas/admin/users`, authHeaders(activeToken)).catch(() => ({ data: { users: [] } })),
        axios.get(`${API_URL}/saas/admin/roles`, authHeaders(activeToken)).catch(() => ({ data: { roles: [] } }))
      ]);
      setAdminUsers(uRes.data?.users || []);
      setAdminRoles(rRes.data?.roles || []);
    } catch (err) {
      if (!handleAuthError(err)) {
        setNotification({ type: 'error', message: err.response?.data?.error || err.message });
      }
    } finally {
      setUsersLoading(false);
    }
  };

  const fetchSettings = async (overrideToken) => {
    const activeToken = overrideToken || token;
    if (!activeToken || activeToken === 'undefined') return;
    setSettingsLoading(true);
    try {
      const res = await axios.get(`${API_URL}/saas/admin/settings`, authHeaders(activeToken));
      if (res.data?.settings) {
        setSettingsForm(res.data.settings);
      }
    } catch (err) {
      if (err.response?.status !== 403) {
        handleAuthError(err);
      }
    } finally {
      setSettingsLoading(false);
    }
  };

  useEffect(() => {
    if (token && token !== 'undefined') {
      fetchMe(token).then(() => {
        fetchTenants(token);
        fetchUsersAndRoles(token);
        fetchSettings(token);
      });
    }
  }, [token]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError('');
    try {
      const res = await axios.post(`${API_URL}/saas/admin/login`, loginForm);
      if (!res.data || typeof res.data !== 'object' || !res.data.token) {
        setLoginError('Backend API not reached (received HTML instead of JSON). Ensure the Node.js API is running.');
        return;
      }
      const newToken = res.data.token;
      localStorage.setItem('saas_superadmin_token', newToken);
      if (res.data.admin) setAdminProfile(res.data.admin);
      setToken(newToken);
    } catch (err) {
      setLoginError(err.response?.data?.error || err.message || 'Invalid credentials');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    setAdminProfile(null);
    setSelectedTenantId(null);
    localStorage.removeItem('saas_superadmin_token');
  };

  // ─── TENANT HANDLERS ───────────────────────────────────────────────────────
  const handleApprove = async (tenant) => {
    const appMeta = getAppMeta(tenant.app_type, apps);
    if (!window.confirm(`Approve and provision '${appMeta.shortName}' database '${tenant.db_name}' for '${tenant.company_name}'?`)) {
      return;
    }
    setActionLoading(p => ({ ...p, [tenant.id]: true }));
    try {
      const res = await axios.post(`${API_URL}/saas/admin/tenants/${tenant.id}/approve`, {}, authHeaders());
      setNotification({ type: 'success', message: res.data.message || 'Workspace provisioned!' });
      await fetchTenants();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setActionLoading(p => ({ ...p, [tenant.id]: false }));
    }
  };

  const handleChangeAppType = async (tenant, newAppType) => {
    setActionLoading(p => ({ ...p, [tenant.id]: true }));
    try {
      const res = await axios.patch(
        `${API_URL}/saas/admin/tenants/${tenant.id}/app-type`,
        { app_type: newAppType },
        authHeaders()
      );
      setNotification({ type: 'success', message: res.data.message });
      await fetchTenants();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setActionLoading(p => ({ ...p, [tenant.id]: false }));
    }
  };

  const [licenseDrafts, setLicenseDrafts] = useState({});

  const handleUpdateTenantLicense = async (tenant, payload) => {
    setActionLoading(p => ({ ...p, [tenant.id]: true }));
    try {
      const res = await axios.patch(`${API_URL}/saas/admin/tenants/${tenant.id}/license`, payload, authHeaders());
      setNotification({ type: 'success', message: res.data.message });
      await fetchTenants();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setActionLoading(p => ({ ...p, [tenant.id]: false }));
    }
  };

  const handleSuspend = async (tenant) => {
    const actionName = tenant.status === 'active' ? 'suspend' : 'reactivate';
    if (!window.confirm(`Are you sure you want to ${actionName} '${tenant.company_name}'?`)) return;

    setActionLoading(p => ({ ...p, [tenant.id]: true }));
    try {
      const res = await axios.post(`${API_URL}/saas/admin/tenants/${tenant.id}/suspend`, {}, authHeaders());
      setNotification({ type: 'success', message: res.data.message });
      await fetchTenants();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setActionLoading(p => ({ ...p, [tenant.id]: false }));
    }
  };

  const handleDeleteTenant = async (tenant) => {
    const dropDb = window.confirm(`Drop physical database '${tenant.db_name}' as well?\n\nClick OK to drop DB, or CANCEL to only remove the tenant record.`);
    if (!window.confirm(`Permanently delete workspace for '${tenant.company_name}'? This cannot be undone.`)) return;

    setActionLoading(p => ({ ...p, [tenant.id]: true }));
    try {
      await axios.delete(`${API_URL}/saas/admin/tenants/${tenant.id}?dropDb=${dropDb}`, authHeaders());
      setNotification({ type: 'success', message: `Tenant '${tenant.subdomain}' deleted.` });
      setSelectedTenantId(null);
      await fetchTenants();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setActionLoading(p => ({ ...p, [tenant.id]: false }));
    }
  };

  const handleEnableAdditionalApp = async (tenant, appId) => {
    const appMeta = getAppMeta(appId, apps);
    const customDbName = String(customAppDbs[`${tenant.id}:${appId}`] || '').trim();
    const sufMap = { inventory: 'inv', building: 'bmg', hr: 'hr' };
    const cleanSub = String(tenant.subdomain || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    const expectedDb = customDbName || `tenant_${cleanSub}_${sufMap[appId] || appId}_db`;
    if (!window.confirm(`Enable and provision ${appMeta.shortName} on '${tenant.subdomain}'?\n\nDatabase: ${expectedDb}\nPrimary Admin login will be synced automatically.`)) return;
    setAppActionBusy(`${tenant.id}:${appId}`);
    setNotification({ type: '', message: '' });
    try {
      const res = await axios.post(
        `${API_URL}/saas/admin/tenants/${tenant.id}/apps`,
        { app_type: appId, customDbName: customDbName || null },
        authHeaders()
      );
      setNotification({ type: 'success', message: res.data.message || `${appMeta.shortName} enabled!` });
      setCustomAppDbs(prev => ({ ...prev, [`${tenant.id}:${appId}`]: '' }));
      await fetchTenants();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message || 'Failed to enable app' });
    } finally {
      setAppActionBusy('');
    }
  };

  const handleToggleTenantApp = async (tenant, appId, nextStatus) => {
    const appMeta = getAppMeta(appId, apps);
    if (nextStatus === 'disabled' && !window.confirm(`Disable ${appMeta.shortName} on '${tenant.subdomain}'? (Database data is kept safe and can be re-enabled anytime.)`)) return;
    setAppActionBusy(`${tenant.id}:${appId}`);
    setNotification({ type: '', message: '' });
    try {
      const res = await axios.patch(`${API_URL}/saas/admin/tenants/${tenant.id}/apps/${appId}`, { status: nextStatus }, authHeaders());
      setNotification({ type: 'success', message: res.data.message || 'App status updated.' });
      await fetchTenants();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || 'Failed to update app status' });
    } finally {
      setAppActionBusy('');
    }
  };

  const handleCreateTenant = async (e) => {
    e.preventDefault();
    setCreateFormError('');
    if (subdomainStatus.state === 'taken' || subdomainStatus.state === 'invalid') {
      setCreateFormError(subdomainStatus.message || 'Please choose an available subdomain.');
      return;
    }
    if (createForm.admin_password !== createForm.admin_confirm_password) {
      setCreateFormError('Admin passwords do not match. Please re-enter to confirm.');
      return;
    }
    setCreateLoading(true);
    setNotification({ type: '', message: '' });
    try {
      const { admin_confirm_password, ...payload } = createForm;
      const chosenApps = Array.isArray(payload.enabled_apps) && payload.enabled_apps.length > 0
        ? payload.enabled_apps
        : [payload.app_type || 'inventory'];
      const res = await axios.post(
        `${API_URL}/saas/admin/tenants`,
        { ...payload, app_type: chosenApps[0], enabled_apps: chosenApps },
        authHeaders()
      );
      setNotification({ type: 'success', message: res.data.message || 'Workspace created!' });
      setShowCreateModal(false);
      setCreateFormError('');
      setShowCreatePassword(false);
      setShowCreateConfirmPassword(false);
      setCreateForm({
        app_type: apps[0]?.id || 'inventory',
        enabled_apps: [apps[0]?.id || 'inventory'],
        company_name: '',
        subdomain: '',
        owner_name: '',
        owner_email: '',
        owner_phone: '',
        admin_username: 'admin',
        admin_password: '',
        admin_confirm_password: '',
        plan: 'standard',
        provisionNow: true
      });
      setActiveTab(createForm.provisionNow ? 'active' : 'pending');
      await fetchTenants();
    } catch (err) {
      const msg = err.response?.data?.error || err.message;
      setCreateFormError(msg);
      setNotification({ type: 'error', message: msg });
    } finally {
      setCreateLoading(false);
    }
  };

  // ─── SUPERADMIN USER HANDLERS ──────────────────────────────────────────────
  const openNewUser = () => {
    setEditingUser(null);
    setUserFormError('');
    setShowUserPassword(false);
    setShowConfirmUserPassword(false);
    setUserForm({
      name: '',
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
      role_id: adminRoles[0]?.id || '',
      status: 'active'
    });
    setShowUserModal(true);
  };

  const openEditUser = (u) => {
    setEditingUser(u);
    setUserFormError('');
    setShowUserPassword(false);
    setShowConfirmUserPassword(false);
    setUserForm({
      name: u.name || '',
      username: u.username || '',
      email: u.email || '',
      password: '',
      confirmPassword: '',
      role_id: u.role_id || adminRoles[0]?.id || '',
      status: u.status || 'active'
    });
    setShowUserModal(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setUserFormError('');
    if ((!editingUser || userForm.password) && userForm.password !== userForm.confirmPassword) {
      setUserFormError('Passwords do not match. Please re-enter to confirm.');
      return;
    }
    setUserSaving(true);
    setNotification({ type: '', message: '' });
    try {
      const payload = {
        name: userForm.name,
        username: userForm.username,
        email: userForm.email,
        password: userForm.password,
        role_id: userForm.role_id,
        status: userForm.status
      };
      if (editingUser) {
        const res = await axios.put(`${API_URL}/saas/admin/users/${editingUser.id}`, payload, authHeaders());
        setNotification({ type: 'success', message: res.data.message || 'User updated.' });
      } else {
        const res = await axios.post(`${API_URL}/saas/admin/users`, payload, authHeaders());
        setNotification({ type: 'success', message: res.data.message || 'User created.' });
      }
      setShowUserModal(false);
      await fetchUsersAndRoles();
      await fetchMe();
    } catch (err) {
      const msg = err.response?.data?.error || err.message;
      setUserFormError(msg);
      setNotification({ type: 'error', message: msg });
    } finally {
      setUserSaving(false);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Permanently delete SuperAdmin user '${u.username}'?`)) return;
    setUserSaving(true);
    try {
      const res = await axios.delete(`${API_URL}/saas/admin/users/${u.id}`, authHeaders());
      setNotification({ type: 'success', message: res.data.message || 'User deleted.' });
      setShowUserModal(false);
      await fetchUsersAndRoles();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setUserSaving(false);
    }
  };

  // ─── SUPERADMIN ROLE HANDLERS ──────────────────────────────────────────────
  const openNewRole = () => {
    setEditingRole(null);
    setRoleForm({
      name: '',
      description: '',
      permissions: JSON.parse(JSON.stringify(EMPTY_PERMS))
    });
    setShowRoleModal(true);
  };

  const openEditRole = (r) => {
    setEditingRole(r);
    const merged = {};
    SUPER_MODULES.forEach(m => {
      merged[m.key] = {
        view: !!r.permissions?.[m.key]?.view,
        add: !!r.permissions?.[m.key]?.add,
        edit: !!r.permissions?.[m.key]?.edit,
        delete: !!r.permissions?.[m.key]?.delete
      };
    });
    setRoleForm({
      name: r.name || '',
      description: r.description || '',
      permissions: merged
    });
    setShowRoleModal(true);
  };

  const toggleRolePerm = (modKey, act) => {
    if (editingRole?.is_system) return;
    setRoleForm(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [modKey]: {
          ...prev.permissions[modKey],
          [act]: !prev.permissions[modKey]?.[act]
        }
      }
    }));
  };

  const toggleRoleRowAll = (modKey, checked) => {
    if (editingRole?.is_system) return;
    setRoleForm(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [modKey]: { view: checked, add: checked, edit: checked, delete: checked }
      }
    }));
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    setRoleSaving(true);
    setNotification({ type: '', message: '' });
    try {
      if (editingRole) {
        const res = await axios.put(`${API_URL}/saas/admin/roles/${editingRole.id}`, roleForm, authHeaders());
        setNotification({ type: 'success', message: res.data.message || 'Role updated.' });
      } else {
        const res = await axios.post(`${API_URL}/saas/admin/roles`, roleForm, authHeaders());
        setNotification({ type: 'success', message: res.data.message || 'Role created.' });
      }
      setShowRoleModal(false);
      await fetchUsersAndRoles();
      await fetchMe();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setRoleSaving(false);
    }
  };

  const handleDeleteRole = async (r) => {
    if (!window.confirm(`Delete role '${r.name}'?`)) return;
    setRoleSaving(true);
    try {
      const res = await axios.delete(`${API_URL}/saas/admin/roles/${r.id}`, authHeaders());
      setNotification({ type: 'success', message: res.data.message || 'Role deleted.' });
      setShowRoleModal(false);
      await fetchUsersAndRoles();
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setRoleSaving(false);
    }
  };

  // ─── SETTINGS & TELEGRAM HANDLERS ──────────────────────────────────────────
  const handleSaveSettings = async (e) => {
    if (e) e.preventDefault();
    setSettingsSaving(true);
    setNotification({ type: '', message: '' });
    try {
      const res = await axios.put(`${API_URL}/saas/admin/settings`, settingsForm, authHeaders());
      setNotification({ type: 'success', message: res.data.message || 'Telegram settings saved!' });
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setSettingsSaving(false);
    }
  };

  const currentChatIds = useMemo(
    () => String(settingsForm.telegram_chat_id || '').split(/[\s,;]+/).map(s => s.trim()).filter(Boolean),
    [settingsForm.telegram_chat_id]
  );

  const toggleChatId = (cid) => {
    const idStr = String(cid).trim();
    if (!idStr) return;
    const exists = currentChatIds.includes(idStr);
    const next = exists ? currentChatIds.filter(x => x !== idStr) : [...currentChatIds, idStr];
    setSettingsForm(prev => ({ ...prev, telegram_chat_id: next.join(', ') }));
  };

  const removeChatId = (cid) => {
    const next = currentChatIds.filter(x => x !== String(cid));
    setSettingsForm(prev => ({ ...prev, telegram_chat_id: next.join(', ') }));
  };

  const addAllDetectedChats = () => {
    const merged = Array.from(new Set([...currentChatIds, ...detectedChats.map(c => String(c.chatId))]));
    setSettingsForm(prev => ({ ...prev, telegram_chat_id: merged.join(', ') }));
  };

  const handleCheckChatId = async (forceDropWebhook = false) => {
    if (!settingsForm.telegram_bot_token.trim()) {
      setChatIdStatus({ type: 'error', text: 'Please enter your Telegram Bot Token first.', canForceDrop: false });
      return;
    }
    setCheckingChatId(true);
    setChatIdStatus({ type: '', text: '', canForceDrop: false });
    try {
      const res = await axios.post(
        `${API_URL}/saas/admin/settings/detect-telegram-chats`,
        { telegram_bot_token: settingsForm.telegram_bot_token, forceDropWebhook },
        authHeaders()
      );
      const chats = res.data?.chats || [];
      setDetectedChats(chats);
      if (chats.length > 0) {
        setChatIdStatus({
          type: 'success',
          text: `Connected to ${res.data.botUsername ? `@${res.data.botUsername}` : 'your bot'}! Found ${chats.length} recent chat(s). Click "+ Add to Admins" below.`,
          canForceDrop: false
        });
      } else {
        setChatIdStatus({
          type: 'warning',
          text: `Connected to ${res.data.botUsername ? `@${res.data.botUsername}` : 'your bot'}, but no recent messages were found. Open Telegram, send /start to your bot, then click Detect again.`,
          canForceDrop: false
        });
      }
    } catch (err) {
      setChatIdStatus({
        type: 'error',
        text: err.response?.data?.error || err.message || 'Failed to detect Chat IDs.',
        canForceDrop: !!err.response?.data?.canForceDrop
      });
    } finally {
      setCheckingChatId(false);
    }
  };

  const handleTestTelegram = async () => {
    setTestingTelegram(true);
    setNotification({ type: '', message: '' });
    try {
      const res = await axios.post(
        `${API_URL}/saas/admin/settings/test-telegram`,
        {
          telegram_bot_token: settingsForm.telegram_bot_token,
          telegram_chat_id: settingsForm.telegram_chat_id
        },
        authHeaders()
      );
      setNotification({ type: 'success', message: res.data.message || 'Test message sent to Telegram!' });
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.error || err.message });
    } finally {
      setTestingTelegram(false);
    }
  };

  // ─── MEMOIZED LISTS & KEYS ─────────────────────────────────────────────────
  const filteredTenants = useMemo(() => {
    return tenants.filter(t => {
      const statusOk = activeTab === 'all' ? true : t.status === activeTab;
      const appOk = appFilter === 'all' ? true : (t.app_type || 'inventory') === appFilter;
      return statusOk && appOk;
    });
  }, [tenants, activeTab, appFilter]);

  const tenantsTableKey = useMemo(
    () => `${activeTab}-${appFilter}-${filteredTenants.map(t => `${t.id}:${t.status}:${t.app_type}`).join('|')}`,
    [activeTab, appFilter, filteredTenants]
  );

  const usersTableKey = useMemo(
    () => `sa-users-${adminUsers.map(u => `${u.id}:${u.username}:${u.role_id}:${u.status}`).join('|')}`,
    [adminUsers]
  );

  const rolesTableKey = useMemo(
    () => `sa-roles-${adminRoles.map(r => `${r.id}:${r.name}:${r.user_count}`).join('|')}`,
    [adminRoles]
  );

  // ─── LOGIN SCREEN (Matches NineSaaS Login.jsx) ─────────────────────────────
  if (!token) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-header">
            <div className="login-logo-container">
              <div className="login-icon">
                <img
                  src={getLogoUrl()}
                  alt="NineSaaS"
                  style={{ width: '42px', height: '42px', objectFit: 'contain' }}
                />
              </div>
              <div className="login-title-group">
                <h1 className="login-title">NineSaaS SuperAdmin</h1>
                <span className="login-subtitle">Multi-App Cloud Control &amp; Provisioning</span>
              </div>
            </div>
            <p className="login-welcome">
              Sign in with your Super Admin credentials to manage companies, users, and roles.
            </p>
          </div>

          {loginError && (
            <div
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#dc2626',
                padding: '10px 14px',
                borderRadius: '10px',
                fontSize: '0.86rem',
                marginBottom: '16px',
                fontWeight: 600
              }}
            >
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="login-form">
            <div className="login-input-group">
              <label>Super Admin Username</label>
              <div className="login-input-wrapper">
                <Mail size={18} className="login-input-icon" />
                <input
                  type="text"
                  required
                  placeholder="superadmin"
                  value={loginForm.username}
                  onChange={e => setLoginForm({ ...loginForm, username: e.target.value })}
                />
              </div>
            </div>

            <div className="login-input-group">
              <label>Password</label>
              <div className="login-input-wrapper">
                <Lock size={18} className="login-input-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Enter your password"
                  value={loginForm.password}
                  onChange={e => setLoginForm({ ...loginForm, password: e.target.value })}
                />
                <button
                  type="button"
                  className="login-input-action"
                  onClick={() => setShowPassword(p => !p)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="login-btn-primary"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              {loginLoading ? <Loader2 size={18} className="spin" /> : <><ShieldCheck size={18} /> Sign In to SuperAdmin</>}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ─── STATUS BADGE HELPER ───────────────────────────────────────────────────
  const renderStatusBadge = (status) => {
    if (status === 'active') {
      return <span className="badge bg-success-subtle text-success" style={{ fontWeight: 700, padding: '5px 10px', borderRadius: 999 }}>Active</span>;
    }
    if (status === 'pending') {
      return <span className="badge bg-warning-subtle text-warning" style={{ fontWeight: 700, padding: '5px 10px', borderRadius: 999 }}>Pending</span>;
    }
    return <span className="badge bg-danger-subtle text-danger" style={{ fontWeight: 700, padding: '5px 10px', borderRadius: 999 }}>{status === 'inactive' ? 'Inactive' : 'Suspended'}</span>;
  };

  const canAccessUsersSection = can('users', 'view') || can('roles', 'view');
  const displayAdminName = adminProfile?.name || adminProfile?.username || 'Super Admin';
  const displayAdminRole = adminProfile?.role_name || 'Super Admin';

  // ─── AUTHENTICATED WORKSPACE SHELL ─────────────────────────────────────────
  return (
    <div className="app-container">
      {/* Topbar */}
      <div className="topbar">
        <button
          type="button"
          className="topbar-right-btn mobile-only"
          onClick={() => setSidebarOpen(p => !p)}
          style={{ marginLeft: 8 }}
          aria-label="Toggle Menu"
        >
          <Menu size={20} />
        </button>

        <div className="topbar-brand" style={{ gap: '8px' }}>
          <img
            src={getLogoUrl()}
            alt="NineSaaS"
            style={{ width: 26, height: 26, objectFit: 'contain', background: '#fff', borderRadius: 6, padding: 2 }}
          />
          <span>NineSaaS SuperAdmin</span>
        </div>

        <nav className="topbar-nav desktop-only">
          <button
            type="button"
            onClick={() => setActiveSection('workspaces')}
            className={`topbar-nav-item${activeSection === 'workspaces' ? ' active' : ''}`}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
          >
            <Database size={15} />
            <span>Workspaces</span>
          </button>
          {canAccessUsersSection && (
            <button
              type="button"
              onClick={() => setActiveSection('users')}
              className={`topbar-nav-item${activeSection === 'users' ? ' active' : ''}`}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
            >
              <ShieldCheck size={15} />
              <span>Users &amp; Roles</span>
            </button>
          )}
          {can('settings', 'view') && (
            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              className={`topbar-nav-item${activeSection === 'settings' ? ' active' : ''}`}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
            >
              <SettingsIcon size={15} />
              <span>Settings</span>
            </button>
          )}
        </nav>

        <div className="topbar-right">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-ethiopian-calendar'))}
            className="eth-topbar-date-pill"
          >
            <Calendar size={13} />
            <span className="greg-main-pill">
              {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
            <span className="eth-sub-pill">• {formatEthiopianDate(new Date())}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTableMode(p => !p)}
            className="mobile-list-mode-btn mobile-only"
          >
            {mobileTableMode ? <LayoutList size={14} /> : <TableIcon size={14} />}
            <span>{mobileTableMode ? 'Cards' : 'Table'}</span>
          </button>

          <button
            type="button"
            className={`topbar-right-btn dark-toggle ${darkMode ? 'dark' : 'light'}`}
            onClick={() => setDarkMode(p => !p)}
            title="Toggle Dark / Light Mode"
            style={{ width: 40, height: 22, marginRight: 2 }}
          />

          <div className="topbar-user-pill" title={`${displayAdminName} (${displayAdminRole})`}>
            <div className="topbar-avatar">{getInitials(displayAdminName)}</div>
            <span className="desktop-only">{displayAdminName}</span>
          </div>

          <button
            type="button"
            className="topbar-right-btn"
            title="Logout"
            onClick={handleLogout}
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>

      {/* Body + Mobile Drawer */}
      <div className="app-body">
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="sidebar-header">
            <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--odoo-primary)' }}>NineSaaS SuperAdmin</span>
            <button type="button" onClick={() => setSidebarOpen(false)} className="sidebar-close-btn">
              <X size={20} />
            </button>
          </div>
          <div className="sidebar-nav-list">
            <button
              type="button"
              onClick={() => { setActiveSection('workspaces'); setSidebarOpen(false); }}
              className={`sidebar-item${activeSection === 'workspaces' ? ' active' : ''}`}
              style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
            >
              <Database size={16} />
              <span>Workspaces</span>
            </button>
            {canAccessUsersSection && (
              <button
                type="button"
                onClick={() => { setActiveSection('users'); setSidebarOpen(false); }}
                className={`sidebar-item${activeSection === 'users' ? ' active' : ''}`}
                style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
              >
                <ShieldCheck size={16} />
                <span>Users &amp; Roles</span>
              </button>
            )}
            {can('settings', 'view') && (
              <button
                type="button"
                onClick={() => { setActiveSection('settings'); setSidebarOpen(false); }}
                className={`sidebar-item${activeSection === 'settings' ? ' active' : ''}`}
                style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
              >
                <SettingsIcon size={16} />
                <span>Settings</span>
              </button>
            )}
          </div>
        </aside>
        {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

        <main className="main-content" style={{ marginLeft: 0, width: '100%' }}>
          <div className="page-relative-root">
            <div className="p-4">
              {/* Notification Banner */}
              {notification.message && (
                <div
                  className="mb-3 d-flex justify-content-between align-items-center gap-2"
                  style={{
                    padding: '12px 16px',
                    borderRadius: '12px',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    background: notification.type === 'error' ? 'rgba(239, 68, 68, 0.12)' : 'rgba(22, 163, 74, 0.12)',
                    border: `1px solid ${notification.type === 'error' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(22, 163, 74, 0.35)'}`,
                    color: notification.type === 'error' ? '#dc2626' : '#15803d'
                  }}
                >
                  <div className="d-flex align-items-center gap-2">
                    {notification.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
                    <span>{notification.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotification({ type: '', message: '' })}
                    style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2 }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              {/* ════════════════════════════════════════════════════════════════
                  SECTION 1: WORKSPACES (COMPANIES)
                 ════════════════════════════════════════════════════════════════ */}
              {activeSection === 'workspaces' && (
                <>
                  {/* Page Header */}
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                    <div className="d-flex align-items-center gap-3">
                      <div className="hr-page-header-icon">
                        <Database size={24} />
                      </div>
                      <div>
                        <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem' }}>
                          Multi-App SaaS Platform Control
                        </h2>
                        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                          {apps.length} Registered Cloud Applications • Plug-and-Play Tenant Provisioner
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap gap-2">
                      {can('tenants', 'add') && (
                        <button
                          type="button"
                          className="btn-modern btn-primary"
                          onClick={() => {
                            setCreateForm(f => ({ ...f, app_type: apps[0]?.id || 'inventory' }));
                            setShowCreateModal(true);
                          }}
                        >
                          <Plus size={15} /> Create Company Workspace
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-modern btn-secondary"
                        onClick={() => fetchTenants()}
                        disabled={loading}
                      >
                        <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
                      </button>
                    </div>
                  </div>

                  {/* KPI Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                    <div
                      className="dashboard-card"
                      style={{ padding: '18px', borderTop: '3px solid var(--odoo-primary)', cursor: 'pointer' }}
                      onClick={() => setActiveTab('all')}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Companies</span>
                        <Database size={18} color="var(--odoo-primary-dk)" />
                      </div>
                      <div style={{ fontSize: 28, fontWeight: 800 }}>{summary.total || 0}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {apps.map(a => `${a.shortName}: ${summary.byApp?.[a.id] || 0}`).join(' • ')}
                      </div>
                    </div>

                    <div
                      className="dashboard-card"
                      style={{ padding: '18px', borderTop: '3px solid #f59e0b', cursor: 'pointer' }}
                      onClick={() => setActiveTab('pending')}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pending Approvals</span>
                        <Clock size={18} color="#f59e0b" />
                      </div>
                      <div style={{ fontSize: 28, fontWeight: 800, color: '#f59e0b' }}>{summary.pending || 0}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Awaiting DB provisioning</div>
                    </div>

                    <div
                      className="dashboard-card"
                      style={{ padding: '18px', borderTop: '3px solid #16a34a', cursor: 'pointer' }}
                      onClick={() => setActiveTab('active')}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Active Workspaces</span>
                        <CheckCircle2 size={18} color="#16a34a" />
                      </div>
                      <div style={{ fontSize: 28, fontWeight: 800, color: '#16a34a' }}>{summary.active || 0}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Live isolated MySQL tenants</div>
                    </div>

                    <div
                      className="dashboard-card"
                      style={{ padding: '18px', borderTop: '3px solid #ef4444', cursor: 'pointer' }}
                      onClick={() => setActiveTab('suspended')}
                    >
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Suspended</span>
                        <PauseCircle size={18} color="#ef4444" />
                      </div>
                      <div style={{ fontSize: 28, fontWeight: 800, color: '#ef4444' }}>{summary.suspended || 0}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Paused tenant access</div>
                    </div>
                  </div>

                  {/* Premium Table Container */}
                  <div className="premium-table-container">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                      <ResponsiveTabs activeLabel={activeTab}>
                        <button
                          type="button"
                          className={`premium-tab-btn ${activeTab === 'pending' ? 'active' : ''}`}
                          onClick={() => setActiveTab('pending')}
                        >
                          Pending Approvals ({summary.pending || 0})
                        </button>
                        <button
                          type="button"
                          className={`premium-tab-btn ${activeTab === 'active' ? 'active' : ''}`}
                          onClick={() => setActiveTab('active')}
                        >
                          Active ({summary.active || 0})
                        </button>
                        <button
                          type="button"
                          className={`premium-tab-btn ${activeTab === 'suspended' ? 'active' : ''}`}
                          onClick={() => setActiveTab('suspended')}
                        >
                          Suspended ({summary.suspended || 0})
                        </button>
                        <button
                          type="button"
                          className={`premium-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
                          onClick={() => setActiveTab('all')}
                        >
                          All Companies ({summary.total || 0})
                        </button>
                      </ResponsiveTabs>

                      {/* SaaS App Filter Pills */}
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <button
                          type="button"
                          className={`btn-modern ${appFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                          onClick={() => setAppFilter('all')}
                        >
                          <Layers size={13} /> All Apps ({summary.total || 0})
                        </button>
                        {apps.map(app => {
                          const appColor = getAppColor(app);
                          return (
                            <button
                              key={app.id}
                              type="button"
                              className={`btn-modern ${appFilter === app.id ? 'btn-primary' : 'btn-secondary'}`}
                              style={{
                                padding: '6px 12px',
                                fontSize: '12px',
                                ...(appFilter === app.id ? { background: appColor, borderColor: appColor, color: '#fff' } : {})
                              }}
                              onClick={() => setAppFilter(app.id)}
                            >
                              {renderAppIcon(app.icon, 13)}
                              <span>{app.shortName} ({summary.byApp?.[app.id] || 0})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {loading && tenants.length === 0 ? (
                      <div className="d-flex justify-content-center align-items-center py-5">
                        <Loader2 size={28} className="spin" style={{ color: 'var(--odoo-primary)' }} />
                      </div>
                    ) : (
                      <DataTableWrapper
                        id="superadmin-tenants-table"
                        dataKey={tenantsTableKey}
                        bare
                        pageLength={15}
                        exportTitle="NineSaaS_Companies"
                      >
                        <thead>
                          <tr>
                            <th>Company &amp; Subdomain</th>
                            <th>SaaS App</th>
                            <th>Database</th>
                            <th>Owner Contact</th>
                            <th>Status</th>
                            <th>Plan</th>
                            <th>Registered</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredTenants.map(tenant => {
                            const appMeta = getAppMeta(tenant.app_type, apps);
                            const appColor = getAppColor(appMeta);
                            const tenantUrl = getTenantUrl(tenant.subdomain);
                            return (
                              <tr
                                key={tenant.id}
                                className="hr-clickable-row"
                                onClick={() => setSelectedTenantId(tenant.id)}
                                title="Click to manage workspace"
                              >
                                <td>
                                  <div className="d-flex align-items-center gap-2">
                                    <div className="hr-avatar-badge" style={{ background: `${appColor}20`, color: appColor }}>
                                      {getInitials(tenant.company_name)}
                                    </div>
                                    <div>
                                      <div style={{ fontWeight: 700, fontSize: '13.5px' }}>{tenant.company_name}</div>
                                      <a
                                        href={tenantUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={e => e.stopPropagation()}
                                        style={{
                                          fontSize: '12px',
                                          color: 'var(--odoo-primary-dk)',
                                          textDecoration: 'none',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 4,
                                          fontWeight: 600
                                        }}
                                      >
                                        <Globe size={11} />
                                        {formatSubdomainDisplay(tenant.subdomain)}
                                        <ExternalLink size={10} />
                                      </a>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 5,
                                      padding: '4px 10px',
                                      borderRadius: 999,
                                      fontSize: '12px',
                                      fontWeight: 700,
                                      background: `${appColor}18`,
                                      color: appColor,
                                      border: `1px solid ${appColor}40`
                                    }}
                                  >
                                    {renderAppIcon(appMeta.icon, 13)}
                                    {appMeta.shortName}
                                  </span>
                                </td>
                                <td>
                                  <span className="hr-code-pill">{tenant.db_name}</span>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 600, fontSize: '13px' }}>{tenant.owner_name || '—'}</div>
                                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                    {tenant.owner_email}
                                    {tenant.owner_phone ? ` • ${tenant.owner_phone}` : ''}
                                  </div>
                                </td>
                                <td>{renderStatusBadge(tenant.status)}</td>
                                <td>
                                  <span className="hr-code-pill" style={{ textTransform: 'capitalize' }}>
                                    {tenant.plan || 'standard'}
                                  </span>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 600, fontSize: '12.5px' }}>{formatDateShort(tenant.created_at)}</div>
                                  {tenant.created_at && (
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                      {formatEthiopianDate(new Date(tenant.created_at))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </DataTableWrapper>
                    )}
                  </div>
                </>
              )}

              {/* ════════════════════════════════════════════════════════════════
                  SECTION 2: USERS & ROLES MANAGEMENT (Matches Other NineSaaS Apps)
                 ════════════════════════════════════════════════════════════════ */}
              {activeSection === 'users' && (
                <>
                  {/* Page Header */}
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                    <div className="d-flex align-items-center gap-3">
                      <div className="hr-page-header-icon">
                        <ShieldCheck size={24} />
                      </div>
                      <div>
                        <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem' }}>
                          SuperAdmin Users &amp; Roles
                        </h2>
                        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                          Click any row to view, edit, or manage permissions • Signed in as <strong>{displayAdminRole}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap gap-2">
                      {usersSubTab === 'users' && can('users', 'add') && (
                        <button type="button" className="btn-modern btn-primary" onClick={openNewUser}>
                          <Plus size={15} /> Add User
                        </button>
                      )}
                      {usersSubTab === 'roles' && can('roles', 'add') && (
                        <button type="button" className="btn-modern btn-primary" onClick={openNewRole}>
                          <Plus size={15} /> Add Role
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-modern btn-secondary"
                        onClick={() => fetchUsersAndRoles()}
                        disabled={usersLoading}
                      >
                        <RefreshCw size={14} className={usersLoading ? 'spin' : ''} /> Refresh
                      </button>
                    </div>
                  </div>

                  {/* Users & Roles Table Container */}
                  <div className="premium-table-container">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                      <ResponsiveTabs activeLabel={usersSubTab}>
                        {can('users', 'view') && (
                          <button
                            type="button"
                            className={`premium-tab-btn ${usersSubTab === 'users' ? 'active' : ''}`}
                            onClick={() => setUsersSubTab('users')}
                          >
                            <Users size={14} style={{ marginRight: 6 }} />
                            Users ({adminUsers.length})
                          </button>
                        )}
                        {can('roles', 'view') && (
                          <button
                            type="button"
                            className={`premium-tab-btn ${usersSubTab === 'roles' ? 'active' : ''}`}
                            onClick={() => setUsersSubTab('roles')}
                          >
                            <KeyRound size={14} style={{ marginRight: 6 }} />
                            Roles ({adminRoles.length})
                          </button>
                        )}
                      </ResponsiveTabs>
                    </div>

                    {usersSubTab === 'users' && (
                      <DataTableWrapper
                        id="superadmin-users-table"
                        dataKey={usersTableKey}
                        bare
                        pageLength={15}
                        exportTitle="NineSaaS_SuperAdmin_Users"
                      >
                        <thead>
                          <tr>
                            <th>ID</th>
                            <th>Full Name</th>
                            <th>Username</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Status</th>
                            <th>Created</th>
                          </tr>
                        </thead>
                        <tbody>
                          {adminUsers.map(u => (
                            <tr
                              key={u.id}
                              className="hr-clickable-row"
                              onClick={() => openEditUser(u)}
                              title="Click to view or edit user"
                            >
                              <td><span className="hr-code-pill">#{u.id}</span></td>
                              <td>
                                <div className="d-flex align-items-center gap-2">
                                  <div className="hr-avatar-badge">{getInitials(u.name || u.username)}</div>
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: '13.5px' }}>
                                      {u.name || u.username}
                                      {adminProfile?.id === u.id && (
                                        <span className="badge bg-primary-subtle text-primary ms-2" style={{ fontSize: 10 }}>You</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td><span className="hr-code-pill">{u.username}</span></td>
                              <td style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{u.email || '—'}</td>
                              <td>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    background: u.role_is_system ? 'rgba(98, 201, 213, 0.18)' : 'rgba(99, 102, 241, 0.14)',
                                    color: u.role_is_system ? 'var(--odoo-primary-dk)' : '#6366f1'
                                  }}
                                >
                                  <ShieldCheck size={12} />
                                  {u.role_name || 'Super Admin'}
                                </span>
                              </td>
                              <td>{renderStatusBadge(u.status || 'active')}</td>
                              <td>
                                <div style={{ fontWeight: 600, fontSize: '12.5px' }}>{formatDateShort(u.created_at)}</div>
                                {u.created_at && (
                                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                    {formatEthiopianDate(new Date(u.created_at))}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </DataTableWrapper>
                    )}

                    {usersSubTab === 'roles' && (
                      <DataTableWrapper
                        id="superadmin-roles-table"
                        dataKey={rolesTableKey}
                        bare
                        pageLength={15}
                        exportTitle="NineSaaS_SuperAdmin_Roles"
                      >
                        <thead>
                          <tr>
                            <th>Role Name</th>
                            <th>Description</th>
                            <th>Assigned Users</th>
                            <th>Permissions Summary</th>
                            <th>Type</th>
                          </tr>
                        </thead>
                        <tbody>
                          {adminRoles.map(r => (
                            <tr
                              key={r.id}
                              className="hr-clickable-row"
                              onClick={() => openEditRole(r)}
                              title="Click to view or edit role permissions"
                            >
                              <td>
                                <div className="d-flex align-items-center gap-2">
                                  <div className="hr-avatar-badge">
                                    <KeyRound size={14} />
                                  </div>
                                  <strong style={{ fontSize: '13.5px' }}>{r.name}</strong>
                                </div>
                              </td>
                              <td style={{ fontSize: '12.5px', color: 'var(--text-muted)', maxWidth: 280 }}>
                                {r.description || '—'}
                              </td>
                              <td>
                                <span className="hr-code-pill">{r.user_count || 0} user(s)</span>
                              </td>
                              <td style={{ fontSize: '12px', fontWeight: 600 }}>
                                {summarizePermissions(r.permissions, r.is_system)}
                              </td>
                              <td>
                                {r.is_system ? (
                                  <span className="badge bg-info-subtle text-info" style={{ fontWeight: 700, padding: '5px 10px', borderRadius: 999 }}>
                                    System
                                  </span>
                                ) : (
                                  <span className="badge bg-secondary-subtle text-secondary" style={{ fontWeight: 700, padding: '5px 10px', borderRadius: 999 }}>
                                    Custom
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </DataTableWrapper>
                    )}
                  </div>
                </>
              )}

              {/* ════════════════════════════════════════════════════════════════
                  SECTION 3: SETTINGS & TELEGRAM BOT NOTIFICATIONS
                 ════════════════════════════════════════════════════════════════ */}
              {activeSection === 'settings' && (
                <>
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                    <div className="d-flex align-items-center gap-3">
                      <div className="hr-page-header-icon">
                        <SettingsIcon size={24} />
                      </div>
                      <div>
                        <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem' }}>
                          SuperAdmin Settings &amp; Telegram Alerts
                        </h2>
                        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                          Connect your Telegram Bot &amp; Chat ID to receive instant alerts for new app requests and new users
                        </div>
                      </div>
                    </div>

                    <div className="d-flex flex-wrap gap-2">
                      {can('settings', 'edit') && (
                        <>
                          <button
                            type="button"
                            className="btn-modern btn-secondary"
                            onClick={handleTestTelegram}
                            disabled={testingTelegram || settingsLoading}
                          >
                            {testingTelegram ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                            Send Test Message
                          </button>
                          <button
                            type="button"
                            className="btn-modern btn-primary"
                            onClick={handleSaveSettings}
                            disabled={settingsSaving || settingsLoading}
                          >
                            {settingsSaving ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                            Save Settings
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {settingsLoading ? (
                    <div className="d-flex justify-content-center align-items-center py-5">
                      <Loader2 size={28} className="spin" style={{ color: 'var(--odoo-primary)' }} />
                    </div>
                  ) : (
                    <form onSubmit={handleSaveSettings}>
                      {/* Card 1: Telegram Bot Connection (Matches Nine BMG Telegram UX) */}
                      <div className="dashboard-card mb-3" style={{ padding: '20px' }}>
                        <div className="d-flex align-items-center gap-2 mb-3">
                          <Send size={17} color="var(--odoo-primary-dk)" />
                          <h5 className="mb-0" style={{ fontSize: '15px', fontWeight: 800 }}>
                            1. Telegram Bot Connection
                          </h5>
                        </div>

                        {/* Bot Token */}
                        <div className="mb-3">
                          <label className="form-label" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                            Telegram Bot Token
                          </label>
                          <div style={{ position: 'relative' }}>
                            <input
                              type={showBotToken ? 'text' : 'password'}
                              className="form-control"
                              style={{ paddingRight: '38px' }}
                              disabled={!can('settings', 'edit')}
                              placeholder="Enter your Bot Token from @BotFather (e.g. 1234567890:AAH...)"
                              value={settingsForm.telegram_bot_token}
                              onChange={e => setSettingsForm({ ...settingsForm, telegram_bot_token: e.target.value })}
                            />
                            <button
                              type="button"
                              onClick={() => setShowBotToken(p => !p)}
                              aria-label={showBotToken ? 'Hide Bot Token' : 'Show Bot Token'}
                              style={{
                                position: 'absolute',
                                right: '10px',
                                top: '50%',
                                transform: 'translateY(-50%)',
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--text-muted)',
                                cursor: 'pointer',
                                padding: 0,
                                display: 'flex',
                                alignItems: 'center'
                              }}
                            >
                              {showBotToken ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                        </div>

                        {/* Admin Chat ID(s) Header + Detect & Test Buttons */}
                        <div className="mb-2">
                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                            <div className="d-flex align-items-center gap-2">
                              <label className="form-label mb-0" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                                Admin Chat ID(s)
                              </label>
                              <span className="hr-code-pill" style={{ fontSize: '11.5px' }}>
                                {currentChatIds.length} configured
                              </span>
                            </div>

                            {can('settings', 'edit') && (
                              <div className="d-flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  className="btn-modern btn-secondary"
                                  style={{ padding: '6px 12px', fontSize: '12px' }}
                                  onClick={() => handleCheckChatId(false)}
                                  disabled={checkingChatId}
                                  title="Detect recent chat IDs from users who messaged the bot"
                                >
                                  {checkingChatId ? <Loader2 size={13} className="spin" /> : <Search size={13} />}
                                  {checkingChatId ? 'Detecting...' : 'Detect / Check Admin Chat ID'}
                                </button>
                                {currentChatIds.length > 0 && (
                                  <button
                                    type="button"
                                    className="btn-modern"
                                    style={{
                                      padding: '6px 12px',
                                      fontSize: '12px',
                                      background: '#dcfce7',
                                      color: '#15803d',
                                      border: '1px solid #bbf7d0'
                                    }}
                                    onClick={handleTestTelegram}
                                    disabled={testingTelegram}
                                    title={`Send a test notification to all ${currentChatIds.length} admin chat(s)`}
                                  >
                                    {testingTelegram ? <Loader2 size={13} className="spin" /> : <Send size={13} />}
                                    {testingTelegram ? 'Sending...' : `Test Alert (${currentChatIds.length})`}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="input-group">
                            <input
                              type="text"
                              className="form-control"
                              disabled={!can('settings', 'edit')}
                              placeholder="e.g. 123456789, 987654321 (separate multiple with commas)"
                              value={settingsForm.telegram_chat_id}
                              onChange={e => setSettingsForm({ ...settingsForm, telegram_chat_id: e.target.value })}
                            />
                            {settingsForm.telegram_chat_id && (
                              <button
                                type="button"
                                className="btn btn-outline-secondary d-inline-flex align-items-center gap-1"
                                style={{ fontSize: '12px' }}
                                onClick={() => {
                                  navigator.clipboard.writeText(settingsForm.telegram_chat_id);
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
                            <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>Active Admins:</span>
                              {currentChatIds.map((cid, i) => (
                                <span
                                  key={i}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    fontFamily: 'monospace',
                                    background: 'rgba(98, 201, 213, 0.16)',
                                    color: 'var(--odoo-primary-dk)',
                                    border: '1px solid rgba(98, 201, 213, 0.4)'
                                  }}
                                >
                                  <span>ID: {cid}</span>
                                  {can('settings', 'edit') && (
                                    <button
                                      type="button"
                                      onClick={() => removeChatId(cid)}
                                      style={{ background: 'transparent', border: 'none', color: 'inherit', padding: 0, cursor: 'pointer', display: 'flex' }}
                                      title={`Remove ${cid}`}
                                    >
                                      <X size={12} />
                                    </button>
                                  )}
                                </span>
                              ))}
                              {currentChatIds.length > 1 && can('settings', 'edit') && (
                                <button
                                  type="button"
                                  className="btn btn-link btn-sm text-danger p-0"
                                  style={{ fontSize: '12px', textDecoration: 'none', fontWeight: 700 }}
                                  onClick={() => setSettingsForm(prev => ({ ...prev, telegram_chat_id: '' }))}
                                >
                                  Clear All
                                </button>
                              )}
                            </div>
                          )}

                          {/* Instructions Tip */}
                          <div
                            className="mt-3"
                            style={{
                              padding: '12px 14px',
                              borderRadius: '10px',
                              fontSize: '12.5px',
                              background: 'var(--bg-body)',
                              border: '1px solid var(--border-color)',
                              color: 'var(--text-muted)'
                            }}
                          >
                            <strong style={{ color: 'var(--text-main)' }}>How to get Admin Chat ID(s) automatically:</strong>
                            <ol className="mb-0 mt-1 ps-3" style={{ lineHeight: 1.55 }}>
                              <li>Paste your Bot Token from <code>@BotFather</code> above.</li>
                              <li>Open Telegram, find your bot, and send <code>/start</code> (or add the bot to your admin group).</li>
                              <li>Click <strong>Detect / Check Admin Chat ID</strong> above, then click <strong>+ Add to Admins</strong> and <strong>Save Settings</strong>.</li>
                            </ol>
                          </div>

                          {/* Detect Status Banner */}
                          {chatIdStatus.text && (
                            <div
                              className="mt-3 d-flex justify-content-between align-items-center gap-2 flex-wrap"
                              style={{
                                padding: '10px 14px',
                                borderRadius: '10px',
                                fontSize: '12.5px',
                                fontWeight: 600,
                                background:
                                  chatIdStatus.type === 'error'
                                    ? 'rgba(239, 68, 68, 0.12)'
                                    : chatIdStatus.type === 'warning'
                                    ? 'rgba(245, 158, 11, 0.14)'
                                    : 'rgba(22, 163, 74, 0.12)',
                                border: `1px solid ${
                                  chatIdStatus.type === 'error'
                                    ? 'rgba(239, 68, 68, 0.35)'
                                    : chatIdStatus.type === 'warning'
                                    ? 'rgba(245, 158, 11, 0.35)'
                                    : 'rgba(22, 163, 74, 0.35)'
                                }`,
                                color:
                                  chatIdStatus.type === 'error'
                                    ? '#dc2626'
                                    : chatIdStatus.type === 'warning'
                                    ? '#b45309'
                                    : '#15803d'
                              }}
                            >
                              <div className="d-flex align-items-center gap-2">
                                {chatIdStatus.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                                <span>{chatIdStatus.text}</span>
                              </div>
                              {chatIdStatus.canForceDrop && (
                                <button
                                  type="button"
                                  className="btn-modern"
                                  style={{ padding: '4px 10px', fontSize: '11.5px', background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}
                                  onClick={() => handleCheckChatId(true)}
                                >
                                  Sync Directly
                                </button>
                              )}
                            </div>
                          )}

                          {/* Detected Recent Senders & Chat IDs Viewer (Matches Nine BMG) */}
                          {detectedChats.length > 0 && (
                            <div
                              className="mt-3"
                              style={{
                                padding: '14px',
                                borderRadius: '12px',
                                background: 'var(--bg-body)',
                                border: '1px solid var(--border-color)'
                              }}
                            >
                              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2 pb-2" style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <span style={{ fontWeight: 800, fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                  <MessageSquare size={15} color="var(--odoo-primary-dk)" />
                                  Detected Recent Senders &amp; Chat IDs ({detectedChats.length})
                                </span>
                                <button
                                  type="button"
                                  className="btn-modern btn-secondary"
                                  style={{ padding: '4px 10px', fontSize: '11.5px' }}
                                  onClick={addAllDetectedChats}
                                >
                                  + Add All ({detectedChats.length})
                                </button>
                              </div>

                              <div className="d-flex flex-column gap-2" style={{ maxHeight: '260px', overflowY: 'auto' }}>
                                {detectedChats.map((c, idx) => {
                                  const isSelected = currentChatIds.includes(String(c.chatId));
                                  const displayName = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.title || 'Telegram User';
                                  return (
                                    <div
                                      key={idx}
                                      className="d-flex align-items-center justify-content-between gap-3 flex-wrap"
                                      style={{
                                        padding: '10px 12px',
                                        borderRadius: '10px',
                                        border: `1px solid ${isSelected ? 'var(--odoo-primary)' : 'var(--border-color)'}`,
                                        background: isSelected ? 'rgba(98, 201, 213, 0.1)' : 'var(--bg-card)'
                                      }}
                                    >
                                      <div className="d-flex align-items-center gap-2">
                                        <div className="hr-avatar-badge">
                                          {getInitials(c.username || displayName)}
                                        </div>
                                        <div>
                                          <div className="d-flex align-items-center gap-2 flex-wrap">
                                            <strong style={{ fontSize: '13px' }}>{displayName}</strong>
                                            {c.username && <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>@{c.username}</span>}
                                            <span className="hr-code-pill">ID: {c.chatId}</span>
                                            {isSelected && (
                                              <span className="badge bg-success-subtle text-success" style={{ fontSize: '10.5px' }}>
                                                Added
                                              </span>
                                            )}
                                          </div>
                                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                            Last message: <em>"{c.text}"</em> • {new Date(c.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="d-flex align-items-center gap-2">
                                        <button
                                          type="button"
                                          className="btn-modern btn-secondary"
                                          style={{ padding: '5px 9px', fontSize: '11.5px' }}
                                          onClick={() => {
                                            navigator.clipboard.writeText(String(c.chatId));
                                            setCopiedChatId(c.chatId);
                                            setTimeout(() => setCopiedChatId(null), 2000);
                                          }}
                                          title="Copy Chat ID"
                                        >
                                          {copiedChatId === c.chatId ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                                        </button>
                                        <button
                                          type="button"
                                          className={`btn-modern ${isSelected ? '' : 'btn-primary'}`}
                                          style={{
                                            padding: '5px 11px',
                                            fontSize: '11.5px',
                                            ...(isSelected ? { background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' } : {})
                                          }}
                                          onClick={() => toggleChatId(c.chatId)}
                                        >
                                          {isSelected ? 'Remove' : '+ Add to Admins'}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card 2: Notification Events */}
                      <div className="dashboard-card" style={{ padding: '20px' }}>
                        <div className="d-flex align-items-center gap-2 mb-3">
                          <Bell size={17} color="var(--odoo-primary-dk)" />
                          <h5 className="mb-0" style={{ fontSize: '15px', fontWeight: 800 }}>
                            2. Telegram Notification Triggers
                          </h5>
                        </div>

                        <div className="d-flex flex-column gap-3">
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '12px',
                              padding: '12px 14px',
                              borderRadius: '10px',
                              background: 'var(--bg-body)',
                              border: '1px solid var(--border-color)',
                              cursor: can('settings', 'edit') ? 'pointer' : 'not-allowed'
                            }}
                          >
                            <input
                              type="checkbox"
                              disabled={!can('settings', 'edit')}
                              checked={!!settingsForm.notify_on_new_app_request}
                              onChange={e => setSettingsForm({ ...settingsForm, notify_on_new_app_request: e.target.checked })}
                              style={{ width: 18, height: 18, marginTop: 2 }}
                            />
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '13.5px' }}>New App / Company Workspace Request</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                Send a Telegram alert immediately whenever a customer registers for Nine Inventory, Nine BMG, or Nine HR — or when a new workspace is created.
                              </div>
                            </div>
                          </label>

                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '12px',
                              padding: '12px 14px',
                              borderRadius: '10px',
                              background: 'var(--bg-body)',
                              border: '1px solid var(--border-color)',
                              cursor: can('settings', 'edit') ? 'pointer' : 'not-allowed'
                            }}
                          >
                            <input
                              type="checkbox"
                              disabled={!can('settings', 'edit')}
                              checked={!!settingsForm.notify_on_new_user}
                              onChange={e => setSettingsForm({ ...settingsForm, notify_on_new_user: e.target.checked })}
                              style={{ width: 18, height: 18, marginTop: 2 }}
                            />
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '13.5px' }}>New SuperAdmin User Created</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                Send a Telegram alert whenever a new SuperAdmin user account is added, including their username and assigned role.
                              </div>
                            </div>
                          </label>

                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '12px',
                              padding: '12px 14px',
                              borderRadius: '10px',
                              background: 'var(--bg-body)',
                              border: '1px solid var(--border-color)',
                              cursor: can('settings', 'edit') ? 'pointer' : 'not-allowed'
                            }}
                          >
                            <input
                              type="checkbox"
                              disabled={!can('settings', 'edit')}
                              checked={!!settingsForm.notify_on_approve}
                              onChange={e => setSettingsForm({ ...settingsForm, notify_on_approve: e.target.checked })}
                              style={{ width: 18, height: 18, marginTop: 2 }}
                            />
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Workspace Approved &amp; Provisioned</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                Send a Telegram confirmation when a pending company workspace is approved and its database is provisioned.
                              </div>
                            </div>
                          </label>
                        </div>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* ─── MODAL 1: MANAGE TENANT (Closes ONLY via X or Close) ─── */}
      {selectedTenant && (() => {
        const appMeta = getAppMeta(selectedTenant.app_type, apps);
        const appColor = getAppColor(appMeta);
        const tenantUrl = getTenantUrl(selectedTenant.subdomain);
        const busy = !!actionLoading[selectedTenant.id];

        return (
          <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: '640px' }}>
              <div className="modal-header">
                <div className="d-flex align-items-center gap-2">
                  <div className="hr-avatar-badge" style={{ background: `${appColor}20`, color: appColor }}>
                    {getInitials(selectedTenant.company_name)}
                  </div>
                  <div>
                    <h3 className="modal-title mb-0">{selectedTenant.company_name}</h3>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {formatSubdomainDisplay(selectedTenant.subdomain)} • {appMeta.shortName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedTenantId(null)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="modal-body">
                <div
                  className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3"
                  style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: 'var(--bg-body)',
                    border: '1px solid var(--border-color)'
                  }}
                >
                  <div className="d-flex align-items-center gap-2">
                    {renderStatusBadge(selectedTenant.status)}
                    <span className="hr-code-pill" style={{ textTransform: 'capitalize' }}>
                      {selectedTenant.plan || 'standard'} Plan
                    </span>
                  </div>
                  <a
                    href={tenantUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-modern btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '12px', textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} /> Open Workspace
                  </a>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-body)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Database</div>
                    <div className="d-flex align-items-center gap-2">
                      <Database size={14} color="var(--odoo-primary-dk)" />
                      <span className="hr-code-pill">{selectedTenant.db_name}</span>
                    </div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-body)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Registered</div>
                    <div style={{ fontWeight: 700, fontSize: '13px' }}>{formatDateShort(selectedTenant.created_at)}</div>
                    {selectedTenant.created_at && (
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        {formatEthiopianDate(new Date(selectedTenant.created_at))}
                      </div>
                    )}
                  </div>

                  <div style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-body)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Owner</div>
                    <div className="d-flex align-items-center gap-1" style={{ fontWeight: 700, fontSize: '13px' }}>
                      <User size={13} /> {selectedTenant.owner_name || '—'}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{selectedTenant.owner_email || '—'}</div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-body)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>Contact Phone</div>
                    <div className="d-flex align-items-center gap-1" style={{ fontWeight: 700, fontSize: '13px' }}>
                      <Phone size={13} /> {selectedTenant.owner_phone || 'Not provided'}
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Admin: <strong>{selectedTenant.admin_username || 'admin'}</strong>
                    </div>
                  </div>
                </div>

                {selectedTenant.status === 'active' && can('tenants', 'edit') && (
                  <div className="mb-3">
                    <label className="form-label" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                      Enabled Applications on <code>{selectedTenant.subdomain}</code> (One Subdomain Multi-App)
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(apps.length, 3)}, 1fr)`, gap: '10px' }}>
                      {apps.map(app => {
                        const enabledList = Array.isArray(selectedTenant.enabled_apps) && selectedTenant.enabled_apps.length > 0
                          ? selectedTenant.enabled_apps
                          : [selectedTenant.app_type || 'inventory'];
                        const isEnabled = enabledList.includes(app.id);
                        const isPrimary = (selectedTenant.app_type || 'inventory') === app.id;
                        const c = getAppColor(app);
                        const isThisBusy = appActionBusy === `${selectedTenant.id}:${app.id}`;
                        const taRow = (selectedTenant.tenant_apps || []).find(x => x.app_type === app.id);
                        const appDbName = taRow?.db_name || (isPrimary ? selectedTenant.db_name : '');
                        const sufMap = { inventory: 'inv', building: 'bmg', hr: 'hr' };
                        const cleanSub = String(selectedTenant.subdomain || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
                        const defaultDbPlaceholder = `tenant_${cleanSub}_${sufMap[app.id] || app.id}_db`;
                        const dbInputKey = `${selectedTenant.id}:${app.id}`;
                        return (
                          <div
                            key={app.id}
                            style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              border: `2px solid ${isEnabled ? c : 'var(--border-color)'}`,
                              background: isEnabled ? `${c}14` : 'var(--bg-body)',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: 8
                            }}
                          >
                            <div className="d-flex align-items-center justify-content-between gap-2">
                              <span className="d-flex align-items-center gap-2" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                                <span style={{ color: c }}>{renderAppIcon(app.icon, 16)}</span>
                                <span>{app.shortName}</span>
                              </span>
                              {isEnabled && <CheckCircle2 size={15} color={c} />}
                            </div>
                            {appDbName ? (
                              <div style={{ fontSize: '11px', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                                DB: <code style={{ fontSize: '10.5px', fontWeight: 700 }}>{appDbName}</code>
                              </div>
                            ) : (
                              <div>
                                <input
                                  type="text"
                                  className="form-control form-control-sm"
                                  style={{ fontSize: '11px', height: '28px', padding: '2px 8px' }}
                                  placeholder={`DB: ${defaultDbPlaceholder}`}
                                  title="Optional: enter pre-created cPanel DB name, or leave blank to auto-create"
                                  value={customAppDbs[dbInputKey] || ''}
                                  onChange={e => setCustomAppDbs(prev => ({ ...prev, [dbInputKey]: e.target.value }))}
                                />
                              </div>
                            )}
                            <div className="d-flex align-items-center justify-content-between gap-1">
                              <span style={{ fontSize: '11px', fontWeight: 700, color: isEnabled ? c : 'var(--text-muted)' }}>
                                {isPrimary ? 'Primary App' : isEnabled ? 'Active' : 'Not Enabled'}
                              </span>
                              {!isEnabled ? (
                                <button
                                  type="button"
                                  disabled={Boolean(appActionBusy)}
                                  className="btn btn-sm btn-primary py-0 px-2"
                                  style={{ fontSize: '11px', fontWeight: 700 }}
                                  onClick={() => handleEnableAdditionalApp(selectedTenant, app.id)}
                                >
                                  {isThisBusy ? 'Adding...' : '+ Enable'}
                                </button>
                              ) : !isPrimary && (
                                <button
                                  type="button"
                                  disabled={Boolean(appActionBusy)}
                                  className="btn btn-sm btn-outline-danger py-0 px-2"
                                  style={{ fontSize: '11px', fontWeight: 700 }}
                                  onClick={() => handleToggleTenantApp(selectedTenant, app.id, 'disabled')}
                                >
                                  {isThisBusy ? '...' : 'Disable'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedTenant.status === 'pending' && can('tenants', 'edit') && (
                  <div className="mb-3">
                    <label className="form-label" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                      SaaS Application (can be changed before provisioning)
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(apps.length, 3)}, 1fr)`, gap: '10px' }}>
                      {apps.map(app => {
                        const isSelected = (selectedTenant.app_type || 'inventory') === app.id;
                        const c = getAppColor(app);
                        return (
                          <button
                            key={app.id}
                            type="button"
                            disabled={busy}
                            onClick={() => !isSelected && handleChangeAppType(selectedTenant, app.id)}
                            style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              border: `2px solid ${isSelected ? c : 'var(--border-color)'}`,
                              background: isSelected ? `${c}18` : 'var(--bg-body)',
                              color: 'var(--text-main)',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              fontWeight: 700,
                              fontSize: '12.5px',
                              boxShadow: isSelected ? `0 0 0 2px ${c}28` : 'none'
                            }}
                          >
                            <span className="d-flex align-items-center gap-2">
                              <span style={{ color: c }}>{renderAppIcon(app.icon, 16)}</span>
                              <span>{app.shortName}</span>
                            </span>
                            {isSelected && <CheckCircle2 size={15} color={c} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {can('tenants', 'edit') && selectedTenant.status !== 'pending' && (() => {
                  const draft = licenseDrafts[selectedTenant.id] || {
                    date: selectedTenant.license_expires_at ? new Date(selectedTenant.license_expires_at).toISOString().slice(0, 10) : '',
                    note: selectedTenant.license_note || ''
                  };
                  const isExpired = Boolean(
                    selectedTenant.license_expires_at && new Date(selectedTenant.license_expires_at).getTime() < Date.now()
                  );
                  const applyPreset = (days) => {
                    const expIso = days === null
                      ? null
                      : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
                    handleUpdateTenantLicense(selectedTenant, {
                      status: 'active',
                      license_expires_at: expIso,
                      license_note: draft.note
                    });
                  };
                  return (
                    <div
                      style={{
                        marginTop: 14,
                        marginBottom: 14,
                        padding: '14px 16px',
                        borderRadius: '12px',
                        border: `1px solid ${isExpired ? '#fecaca' : 'var(--border-color)'}`,
                        background: isExpired ? '#fef2f2' : 'var(--bg-body)'
                      }}
                    >
                      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                        <div style={{ fontWeight: 800, fontSize: '13px', color: 'var(--text-main)' }}>
                          Subscription &amp; License Control (SuperAdmin)
                        </div>
                        <span
                          className="badge"
                          style={{
                            fontWeight: 700,
                            padding: '5px 10px',
                            background: selectedTenant.status !== 'active'
                              ? '#fee2e2'
                              : isExpired
                                ? '#fef3c7'
                                : '#dcfce7',
                            color: selectedTenant.status !== 'active'
                              ? '#b91c1c'
                              : isExpired
                                ? '#b45309'
                                : '#15803d'
                          }}
                        >
                          {selectedTenant.status !== 'active'
                            ? 'Disabled / Suspended'
                            : isExpired
                              ? `Expired (${new Date(selectedTenant.license_expires_at).toLocaleDateString()})`
                              : selectedTenant.license_expires_at
                                ? `Active until ${new Date(selectedTenant.license_expires_at).toLocaleDateString()}`
                                : 'Active (Unlimited)'}
                        </span>
                      </div>

                      <div className="d-flex flex-wrap gap-2 mb-3">
                        <button type="button" disabled={busy} className="btn-modern btn-secondary" style={{ fontSize: 12, padding: '6px 10px' }} onClick={() => applyPreset(null)}>
                          Set Unlimited
                        </button>
                        <button type="button" disabled={busy} className="btn-modern btn-secondary" style={{ fontSize: 12, padding: '6px 10px' }} onClick={() => applyPreset(30)}>
                          +30 Days
                        </button>
                        <button type="button" disabled={busy} className="btn-modern btn-secondary" style={{ fontSize: 12, padding: '6px 10px' }} onClick={() => applyPreset(180)}>
                          +6 Months
                        </button>
                        <button type="button" disabled={busy} className="btn-modern btn-secondary" style={{ fontSize: 12, padding: '6px 10px' }} onClick={() => applyPreset(365)}>
                          +1 Year
                        </button>
                      </div>

                      <div className="d-flex flex-wrap align-items-end gap-2">
                        <div style={{ flex: '1 1 160px' }}>
                          <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                            Custom Expiry Date (blank = Unlimited)
                          </label>
                          <input
                            type="date"
                            className="modern-input"
                            value={draft.date}
                            onChange={(e) => setLicenseDrafts(p => ({ ...p, [selectedTenant.id]: { ...draft, date: e.target.value } }))}
                            style={{ width: '100%', padding: '7px 10px', fontSize: 12.5 }}
                          />
                        </div>
                        <div style={{ flex: '2 1 200px' }}>
                          <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                            Admin Note (optional)
                          </label>
                          <input
                            type="text"
                            className="modern-input"
                            placeholder="e.g. Paid annual plan"
                            value={draft.note}
                            onChange={(e) => setLicenseDrafts(p => ({ ...p, [selectedTenant.id]: { ...draft, note: e.target.value } }))}
                            style={{ width: '100%', padding: '7px 10px', fontSize: 12.5 }}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          className="btn-modern btn-primary"
                          style={{ fontSize: 12.5, padding: '8px 14px' }}
                          onClick={() => handleUpdateTenantLicense(selectedTenant, {
                            status: selectedTenant.status === 'active' ? 'active' : 'active',
                            license_expires_at: draft.date ? `${draft.date}T23:59:59.000Z` : null,
                            license_note: draft.note
                          })}
                        >
                          Save &amp; Activate
                        </button>
                      </div>
                    </div>
                  );
                })()}

                <div className="form-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    {can('tenants', 'delete') && (
                      <button
                        type="button"
                        disabled={busy}
                        className="btn-modern"
                        style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }}
                        onClick={() => handleDeleteTenant(selectedTenant)}
                      >
                        {busy ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />} Delete Workspace
                      </button>
                    )}
                  </div>

                  <div className="d-flex flex-wrap gap-2">
                    {can('tenants', 'edit') && (
                      selectedTenant.status === 'pending' ? (
                        <button
                          type="button"
                          disabled={busy}
                          className="btn-modern btn-primary"
                          onClick={() => handleApprove(selectedTenant)}
                        >
                          {busy ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />} Approve &amp; Provision DB
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          className="btn-modern"
                          style={
                            selectedTenant.status === 'active'
                              ? { background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }
                              : { background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' }
                          }
                          onClick={() => handleSuspend(selectedTenant)}
                        >
                          {busy ? <Loader2 size={14} className="spin" /> : <Power size={14} />}
                          {selectedTenant.status === 'active' ? 'Disable Workspace' : 'Activate Workspace'}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      className="btn-modern btn-secondary"
                      onClick={() => setSelectedTenantId(null)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ─── MODAL 2: CREATE COMPANY WORKSPACE (Closes ONLY via X or Cancel) ─── */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <div className="d-flex align-items-center gap-2">
                <Plus size={18} color="var(--odoo-primary-dk)" />
                <h3 className="modal-title mb-0">Create Company Workspace</h3>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTenant} className="modal-body">
              <div className="mb-3">
                <label className="form-label" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                  Select SaaS Application(s) * <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>(Click one or more apps for this subdomain)</span>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(apps.length, 3)}, 1fr)`, gap: '10px' }}>
                  {apps.map(app => {
                    const currentList = Array.isArray(createForm.enabled_apps) && createForm.enabled_apps.length > 0
                      ? createForm.enabled_apps
                      : [createForm.app_type || 'inventory'];
                    const selected = currentList.includes(app.id);
                    const c = getAppColor(app);
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => {
                          let next;
                          if (selected) {
                            if (currentList.length === 1) return; // keep at least 1 app selected
                            next = currentList.filter(id => id !== app.id);
                          } else {
                            next = [...currentList, app.id];
                          }
                          setCreateForm({ ...createForm, app_type: next[0], enabled_apps: next });
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '12px',
                          borderRadius: '12px',
                          border: `2px solid ${selected ? c : 'var(--border-color)'}`,
                          background: selected ? `${c}18` : 'var(--bg-body)',
                          color: 'var(--text-main)',
                          cursor: 'pointer',
                          position: 'relative',
                          boxShadow: selected ? `0 0 0 3px ${c}28` : 'none',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                          <div className="d-flex align-items-center gap-2" style={{ fontWeight: 800, fontSize: '13px', color: selected ? c : 'var(--text-main)' }}>
                            <span style={{ color: c }}>{renderAppIcon(app.icon, 16)}</span>
                            <span>{app.shortName}</span>
                          </div>
                          {selected && <CheckCircle2 size={16} color={c} style={{ flexShrink: 0 }} />}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                          {app.tagline || app.description || ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Company Name *</label>
                  <input
                    type="text"
                    required
                    className="form-control"
                    placeholder="e.g. Bole Star Tower"
                    value={createForm.company_name}
                    onChange={e => setCreateForm({ ...createForm, company_name: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Subdomain *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      required
                      className="form-control"
                      style={{
                        paddingRight: '34px',
                        borderColor:
                          subdomainStatus.state === 'available'
                            ? '#16a34a'
                            : subdomainStatus.state === 'taken' || subdomainStatus.state === 'invalid'
                            ? '#dc2626'
                            : undefined
                      }}
                      placeholder="e.g. boletower"
                      value={createForm.subdomain}
                      onChange={e => {
                        setCreateFormError('');
                        setCreateForm({ ...createForm, subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') });
                      }}
                    />
                    {subdomainStatus.state === 'checking' && (
                      <Loader2 size={15} className="spin" style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    )}
                    {subdomainStatus.state === 'available' && (
                      <CheckCircle2 size={15} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#16a34a' }} />
                    )}
                    {(subdomainStatus.state === 'taken' || subdomainStatus.state === 'invalid') && (
                      <AlertCircle size={15} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#dc2626' }} />
                    )}
                  </div>
                  {subdomainStatus.state !== 'idle' && (
                    <div
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 600,
                        marginTop: '4px',
                        color:
                          subdomainStatus.state === 'available'
                            ? '#16a34a'
                            : subdomainStatus.state === 'checking'
                            ? 'var(--text-muted)'
                            : '#dc2626'
                      }}
                    >
                      {subdomainStatus.state === 'available'
                        ? `✓ Available — ${subdomainStatus.fullDomain}`
                        : subdomainStatus.message}
                    </div>
                  )}
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Owner Name *</label>
                  <input
                    type="text"
                    required
                    className="form-control"
                    placeholder="Full Name"
                    value={createForm.owner_name}
                    onChange={e => setCreateForm({ ...createForm, owner_name: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Owner Email *</label>
                  <input
                    type="email"
                    required
                    className="form-control"
                    placeholder="owner@company.com"
                    value={createForm.owner_email}
                    onChange={e => setCreateForm({ ...createForm, owner_email: e.target.value })}
                  />
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Phone</label>
                  <input
                    type="tel"
                    className="form-control"
                    placeholder="0911002233"
                    value={createForm.owner_phone}
                    onChange={e => setCreateForm({ ...createForm, owner_phone: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Plan</label>
                  <select
                    className="form-control"
                    value={createForm.plan}
                    onChange={e => setCreateForm({ ...createForm, plan: e.target.value })}
                  >
                    <option value="starter">Starter</option>
                    <option value="standard">Standard</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Admin Username *</label>
                <input
                  type="text"
                  required
                  className="form-control"
                  value={createForm.admin_username}
                  onChange={e => setCreateForm({ ...createForm, admin_username: e.target.value })}
                />
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Admin Password *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showCreatePassword ? 'text' : 'password'}
                      required
                      className="form-control"
                      style={{ paddingRight: '38px' }}
                      placeholder="Secure password"
                      value={createForm.admin_password}
                      onChange={e => {
                        setCreateFormError('');
                        setCreateForm({ ...createForm, admin_password: e.target.value });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword(p => !p)}
                      aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      {showCreatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Confirm Admin Password *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showCreateConfirmPassword ? 'text' : 'password'}
                      required
                      className="form-control"
                      style={{ paddingRight: '38px' }}
                      placeholder="Re-enter password"
                      value={createForm.admin_confirm_password}
                      onChange={e => {
                        setCreateFormError('');
                        setCreateForm({ ...createForm, admin_confirm_password: e.target.value });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreateConfirmPassword(p => !p)}
                      aria-label={showCreateConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      {showCreateConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                {createForm.admin_confirm_password && (
                  <div className="col-12" style={{ marginTop: '4px', fontSize: '11.5px', fontWeight: 600, color: createForm.admin_password === createForm.admin_confirm_password ? '#16a34a' : '#dc2626' }}>
                    {createForm.admin_password === createForm.admin_confirm_password ? '✓ Passwords match' : '✗ Passwords do not match'}
                  </div>
                )}
              </div>

              {createFormError && (
                <div
                  className="mb-3 d-flex align-items-center gap-2"
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    color: '#dc2626'
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{createFormError}</span>
                </div>
              )}

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '13px',
                  fontWeight: 700,
                  marginBottom: '16px',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="checkbox"
                  checked={createForm.provisionNow}
                  onChange={e => setCreateForm({ ...createForm, provisionNow: e.target.checked })}
                />
                Approve &amp; Provision database immediately
              </label>

              <div className="form-actions">
                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading || subdomainStatus.state === 'checking' || subdomainStatus.state === 'taken' || subdomainStatus.state === 'invalid'}
                  className="btn-modern btn-primary"
                >
                  {createLoading ? <Loader2 size={15} className="spin" /> : <><Plus size={15} /> Create Workspace</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: ADD / EDIT SUPERADMIN USER (Closes ONLY via X or Cancel) ─── */}
      {showUserModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <div className="d-flex align-items-center gap-2">
                <Users size={18} color="var(--odoo-primary-dk)" />
                <h3 className="modal-title mb-0">
                  {editingUser ? `Edit User — ${editingUser.username}` : 'Add SuperAdmin User'}
                </h3>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowUserModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="modal-body">
              {userFormError && (
                <div
                  className="mb-3 d-flex align-items-center gap-2"
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    color: '#dc2626'
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{userFormError}</span>
                </div>
              )}

              <div className="mb-3">
                <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Full Name *</label>
                <input
                  type="text"
                  required
                  className="form-control"
                  placeholder="e.g. Abebe Kebede"
                  value={userForm.name}
                  onChange={e => setUserForm({ ...userForm, name: e.target.value })}
                />
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Username *</label>
                  <input
                    type="text"
                    required
                    className="form-control"
                    placeholder="e.g. abebe"
                    value={userForm.username}
                    onChange={e => setUserForm({ ...userForm, username: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Email</label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="abebe@ninesaas.com"
                    value={userForm.email}
                    onChange={e => setUserForm({ ...userForm, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>
                    Password {editingUser ? '(optional)' : '*'}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showUserPassword ? 'text' : 'password'}
                      required={!editingUser}
                      className="form-control"
                      style={{ paddingRight: '38px' }}
                      placeholder={editingUser ? 'Leave blank to keep' : 'Enter password'}
                      value={userForm.password}
                      onChange={e => {
                        setUserFormError('');
                        setUserForm({ ...userForm, password: e.target.value });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowUserPassword(p => !p)}
                      aria-label={showUserPassword ? 'Hide password' : 'Show password'}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      {showUserPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>
                    Confirm Password {!editingUser || userForm.password ? '*' : ''}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showConfirmUserPassword ? 'text' : 'password'}
                      required={!editingUser || !!userForm.password}
                      className="form-control"
                      style={{ paddingRight: '38px' }}
                      placeholder="Re-enter password"
                      value={userForm.confirmPassword}
                      onChange={e => {
                        setUserFormError('');
                        setUserForm({ ...userForm, confirmPassword: e.target.value });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmUserPassword(p => !p)}
                      aria-label={showConfirmUserPassword ? 'Hide confirm password' : 'Show confirm password'}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      {showConfirmUserPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                {userForm.confirmPassword && (
                  <div className="col-12" style={{ marginTop: '4px', fontSize: '11.5px', fontWeight: 600, color: userForm.password === userForm.confirmPassword ? '#16a34a' : '#dc2626' }}>
                    {userForm.password === userForm.confirmPassword ? '✓ Passwords match' : '✗ Passwords do not match'}
                  </div>
                )}
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Role *</label>
                  <select
                    className="form-control"
                    required
                    value={userForm.role_id}
                    onChange={e => setUserForm({ ...userForm, role_id: Number(e.target.value) })}
                  >
                    {adminRoles.map(r => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Status</label>
                  <select
                    className="form-control"
                    value={userForm.status}
                    disabled={editingUser && adminProfile?.id === editingUser.id}
                    onChange={e => setUserForm({ ...userForm, status: e.target.value })}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="form-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  {editingUser && can('users', 'delete') && adminProfile?.id !== editingUser.id && (
                    <button
                      type="button"
                      disabled={userSaving}
                      className="btn-modern"
                      style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }}
                      onClick={() => handleDeleteUser(editingUser)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  )}
                </div>

                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowUserModal(false)}>
                    Cancel
                  </button>
                  {((editingUser && can('users', 'edit')) || (!editingUser && can('users', 'add'))) && (
                    <button type="submit" disabled={userSaving} className="btn-modern btn-primary">
                      {userSaving ? <Loader2 size={14} className="spin" /> : (editingUser ? 'Update User' : 'Save User')}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 4: ADD / EDIT ROLE & PERMISSIONS MATRIX (Closes ONLY via X or Cancel) ─── */}
      {showRoleModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <div className="d-flex align-items-center gap-2">
                <KeyRound size={18} color="var(--odoo-primary-dk)" />
                <h3 className="modal-title mb-0">
                  {editingRole ? `Role & Permissions — ${editingRole.name}` : 'Create Custom Role'}
                </h3>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowRoleModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRole} className="modal-body">
              <div className="row g-3 mb-3">
                <div className="col-md-5">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Role Name *</label>
                  <input
                    type="text"
                    required
                    disabled={!!editingRole?.is_system}
                    className="form-control"
                    placeholder="e.g. Onboarding Operator"
                    value={roleForm.name}
                    onChange={e => setRoleForm({ ...roleForm, name: e.target.value })}
                  />
                </div>
                <div className="col-md-7">
                  <label className="form-label" style={{ fontWeight: 700, fontSize: '12px' }}>Description</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Short summary of this role's responsibilities"
                    value={roleForm.description}
                    onChange={e => setRoleForm({ ...roleForm, description: e.target.value })}
                  />
                </div>
              </div>

              {editingRole?.is_system && (
                <div
                  className="mb-3"
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    fontSize: '12.5px',
                    background: 'rgba(98, 201, 213, 0.14)',
                    border: '1px solid rgba(98, 201, 213, 0.35)',
                    color: 'var(--odoo-primary-dk)',
                    fontWeight: 600
                  }}
                >
                  Built-in <strong>Super Admin</strong> system role always retains full unrestricted access.
                </div>
              )}

              {/* Permission Matrix Table (Matches Nine Inventory Users.jsx) */}
              <div className="mb-3">
                <label className="form-label" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                  Module Permissions
                </label>
                <div style={{ border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden' }}>
                  <table className="table mb-0" style={{ fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-body)' }}>
                        <th style={{ padding: '10px 12px' }}>Module</th>
                        <th className="text-center" style={{ padding: '10px 8px' }}>View</th>
                        <th className="text-center" style={{ padding: '10px 8px' }}>Add</th>
                        <th className="text-center" style={{ padding: '10px 8px' }}>Edit</th>
                        <th className="text-center" style={{ padding: '10px 8px' }}>Delete</th>
                        <th className="text-center" style={{ padding: '10px 8px' }}>All</th>
                      </tr>
                    </thead>
                    <tbody>
                      {SUPER_MODULES.map(mod => {
                        const mp = roleForm.permissions?.[mod.key] || {};
                        const allChecked = !!(mp.view && mp.add && mp.edit && mp.delete);
                        return (
                          <tr key={mod.key}>
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ fontWeight: 700 }}>{mod.label}</div>
                              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{mod.desc}</div>
                            </td>
                            {['view', 'add', 'edit', 'delete'].map(act => (
                              <td key={act} className="text-center align-middle">
                                <input
                                  type="checkbox"
                                  disabled={!!editingRole?.is_system}
                                  checked={editingRole?.is_system ? true : !!mp[act]}
                                  onChange={() => toggleRolePerm(mod.key, act)}
                                  style={{ width: 16, height: 16, cursor: editingRole?.is_system ? 'not-allowed' : 'pointer' }}
                                />
                              </td>
                            ))}
                            <td className="text-center align-middle">
                              <input
                                type="checkbox"
                                disabled={!!editingRole?.is_system}
                                checked={editingRole?.is_system ? true : allChecked}
                                onChange={e => toggleRoleRowAll(mod.key, e.target.checked)}
                                style={{ width: 16, height: 16, cursor: editingRole?.is_system ? 'not-allowed' : 'pointer' }}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="form-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  {editingRole && !editingRole.is_system && can('roles', 'delete') && (
                    <button
                      type="button"
                      disabled={roleSaving}
                      className="btn-modern"
                      style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }}
                      onClick={() => handleDeleteRole(editingRole)}
                    >
                      <Trash2 size={14} /> Delete Role
                    </button>
                  )}
                </div>

                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowRoleModal(false)}>
                    Cancel
                  </button>
                  {((editingRole && can('roles', 'edit')) || (!editingRole && can('roles', 'add'))) && (
                    <button type="submit" disabled={roleSaving} className="btn-modern btn-primary">
                      {roleSaving ? <Loader2 size={14} className="spin" /> : (editingRole ? 'Update Role' : 'Create Role')}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <EthiopianDateBridge />
    </div>
  );
};

export default SuperAdmin;
