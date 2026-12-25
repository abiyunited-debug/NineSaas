import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Plus, Edit2, Trash2, ShieldCheck, Users as UsersIcon, Tag, ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { hasPermission, hasTabPermission, getFirstAllowedTab, MODULE_TABS } from '../../../utils/authUtils';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';

const Users = ({ user }) => {
    const API_BASE = API_URL;

    const ALL_USER_TABS = ['Users', 'Roles'];
    const availableTabs = ALL_USER_TABS.filter(tab => hasTabPermission(user, 'users', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'users', ALL_USER_TABS, 'Users'));
    const [users, setUsers] = useState(null);
    const [roles, setRoles] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [showRoleModal, setShowRoleModal] = useState(false);
    const [newRoleName, setNewRoleName] = useState('');
    const [editingRole, setEditingRole] = useState(null); 
    const [rolePermissions, setRolePermissions] = useState({});
    const [expandedModTabs, setExpandedModTabs] = useState({});
    
    const MODULES = ['dashboard', 'inventory', 'production', 'deliveries', 'sales', 'purchases', 'partners', 'finance', 'reports', 'users', 'settings'];
    const MODULE_LABELS = {
        dashboard: 'Dashboard',
        inventory: 'Inventory',
        production: 'Production',
        deliveries: 'Deliveries',
        sales: 'Sales',
        purchases: 'Purchases',
        partners: 'Partners',
        finance: 'Bank & Cash (Finance)',
        reports: 'Reports',
        users: 'Users & Access',
        settings: 'Settings'
    };
    
    const [visibleUsersCols, setVisibleUsersCols] = useState({ Name: true, Username: true, Role: true });
    const [showColSelector, setShowColSelector] = useState(false);
    const [formData, setFormData] = useState({ id: null, firstName: '', lastName: '', username: '', password: '', roleId: 1 });
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);

    useEffect(() => {
        if (availableTabs.length > 0 && !hasTabPermission(user, 'users', activeTab)) {
            setActiveTab(availableTabs[0]);
        }
    }, [user, activeTab]);

    const isTabActive = (mod, tabId) => {
        const modPerm = rolePermissions[mod];
        if (!modPerm) return true;
        if (modPerm.tabs === undefined || modPerm.tabs === null) return true;
        if (Array.isArray(modPerm.tabs)) {
            return modPerm.tabs.includes(tabId);
        }
        if (typeof modPerm.tabs === 'object') {
            if (typeof modPerm.tabs[tabId] === 'boolean') {
                return modPerm.tabs[tabId];
            }
            const hasAnyExplicitTrue = Object.values(modPerm.tabs).some(v => v === true);
            if (hasAnyExplicitTrue) return false;
        }
        return true;
    };

    const getActiveTabCount = (mod) => {
        const tabsList = MODULE_TABS[mod] || [];
        return tabsList.filter(t => isTabActive(mod, t.id)).length;
    };

    const isRestricted = (mod) => {
        const tabsList = MODULE_TABS[mod] || [];
        if (tabsList.length === 0) return false;
        return getActiveTabCount(mod) < tabsList.length;
    };

    const handleToggleTab = (mod, tabId) => {
        setRolePermissions(prev => {
            const modPerm = prev[mod] || { view: true, add: false, edit: false, delete: false };
            const tabsList = MODULE_TABS[mod] || [];
            
            let currentTabsArray;
            if (modPerm.tabs === undefined || modPerm.tabs === null) {
                currentTabsArray = tabsList.map(t => t.id);
            } else if (Array.isArray(modPerm.tabs)) {
                currentTabsArray = [...modPerm.tabs];
            } else if (typeof modPerm.tabs === 'object') {
                currentTabsArray = tabsList.filter(t => isTabActive(mod, t.id)).map(t => t.id);
            } else {
                currentTabsArray = tabsList.map(t => t.id);
            }

            let newTabsArray;
            if (currentTabsArray.includes(tabId)) {
                newTabsArray = currentTabsArray.filter(id => id !== tabId);
            } else {
                newTabsArray = [...currentTabsArray, tabId];
            }

            return {
                ...prev,
                [mod]: {
                    ...modPerm,
                    tabs: newTabsArray
                }
            };
        });
    };

    const handleSelectAllTabs = (mod) => {
        const tabsList = MODULE_TABS[mod] || [];
        setRolePermissions(prev => ({
            ...prev,
            [mod]: {
                ...(prev[mod] || { view: true, add: false, edit: false, delete: false }),
                tabs: tabsList.map(t => t.id)
            }
        }));
    };

    const handleDeselectAllTabs = (mod) => {
        setRolePermissions(prev => ({
            ...prev,
            [mod]: {
                ...(prev[mod] || { view: true, add: false, edit: false, delete: false }),
                tabs: []
            }
        }));
    };

    const usersTableRef = useRef(null);
    const rolesTableRef = useRef(null);
    const dtUsersRef = useRef(null);
    const dtRolesRef = useRef(null);

    useEffect(() => { fetchUsers(); fetchRoles(); }, []);

    useEffect(() => {
        if (users === null || users.length === 0) return;
        if (activeTab !== 'Users') return;
        const timer = setTimeout(() => {
            if (usersTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (dtUsersRef.current) { try { dtUsersRef.current.destroy(); } catch(e){} dtUsersRef.current = null; }
                dtUsersRef.current = window.$(usersTableRef.current).DataTable({ 
                    paging: true, searching: true, pageLength: 10, order: [[0, 'desc']], responsive: true, 
                    dom: 'Blfrtip',
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Users_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Users_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Users_Report', orientation: 'landscape' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    language: { emptyTable: 'No users found' } 
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [users, activeTab, visibleUsersCols]);

    useEffect(() => {
        if (roles === null || roles.length === 0) return;
        if (activeTab !== 'Roles') return;
        const timer = setTimeout(() => {
            if (rolesTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (dtRolesRef.current) { try { dtRolesRef.current.destroy(); } catch(e){} dtRolesRef.current = null; }
                dtRolesRef.current = window.$(rolesTableRef.current).DataTable({ 
                    paging: true, searching: true, pageLength: 10, order: [[0, 'desc']], responsive: true, 
                    dom: 'Blfrtip',
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Roles_Report' },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Roles_Report' },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Roles_Report', orientation: 'landscape' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    language: { emptyTable: 'No roles found' } 
                });
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [roles, activeTab]);

    const handleTabChange = (tab) => {
        if (tab === 'Roles' && dtUsersRef.current) { try { dtUsersRef.current.destroy(); } catch(e){} dtUsersRef.current = null; }
        if (tab === 'Users' && dtRolesRef.current) { try { dtRolesRef.current.destroy(); } catch(e){} dtRolesRef.current = null; }
        setActiveTab(tab);
    };

    const fetchUsers = async () => {
        if (dtUsersRef.current) { try { dtUsersRef.current.destroy(); } catch(e){} dtUsersRef.current = null; }
        setUsers(null);
        const res = await axios.get(`${API_BASE}/users`);
        setUsers(res.data);
    };

    const fetchRoles = async () => {
        if (dtRolesRef.current) { try { dtRolesRef.current.destroy(); } catch(e){} dtRolesRef.current = null; }
        setRoles(null);
        const res = await axios.get(`${API_BASE}/users/roles`);
        setRoles(res.data);
    };

    const getPasswordStrength = (pass) => {
        if (!pass) return '';
        if (pass.length < 8) return 'Too short (min 8 characters)';
        const hasUpperCase = /[A-Z]/.test(pass);
        const hasLowerCase = /[a-z]/.test(pass);
        const hasNumbers = /\d/.test(pass);
        const hasSpecial = /[^A-Za-z0-9]/.test(pass);
        
        const score = [hasUpperCase, hasLowerCase, hasNumbers, hasSpecial].filter(Boolean).length;
        if (score < 4) return 'Weak (needs uppercase, lowercase, number, and special character)';
        return 'Strong';
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;

        // Validate password if setting/updating it
        if (!formData.id || formData.password) {
            const strength = getPasswordStrength(formData.password);
            if (strength !== 'Strong') {
                alert('Please enter a strong password. ' + strength);
                return;
            }
            if (formData.password !== confirmPassword) {
                alert('Passwords do not match.');
                return;
            }
        }

        savingRef.current = true;
        setIsSaving(true);
        try {
            if (formData.id) {
                await axios.put(`${API_BASE}/users/${formData.id}`, formData);
            } else {
                await axios.post(`${API_BASE}/users`, formData);
            }
            setShowModal(false);
            setFormData({ id: null, firstName: '', lastName: '', username: '', password: '', roleId: 1 });
            setConfirmPassword('');
            fetchUsers();
        } catch (err) { 
            alert(err.response?.data?.message || 'Error saving user'); 
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleCreateRole = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            const normalizedPermissions = {};
            MODULES.forEach(mod => {
                const p = rolePermissions[mod] || {};
                normalizedPermissions[mod] = {
                    view: !!p.view,
                    add: !!p.add,
                    edit: !!p.edit,
                    delete: !!p.delete,
                    ...(p.tabs !== undefined ? { tabs: p.tabs } : {})
                };
            });
            const payload = { role: newRoleName, permissions: normalizedPermissions };
            if (editingRole) {
                await axios.put(`${API_BASE}/users/roles/${editingRole.roleId}`, payload);
            } else {
                await axios.post(`${API_BASE}/users/roles`, payload);
            }
            setShowRoleModal(false);
            setNewRoleName('');
            setEditingRole(null);
            setRolePermissions({});
            fetchRoles();
        } catch (err) { alert(err.response?.data?.message || 'Error saving role'); }
        finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleEdit = (user) => { setFormData({ ...user, password: '' }); setConfirmPassword(''); setShowModal(true); };

    const handleDelete = async (id) => {
        if (confirm('Are you sure?')) {
            await axios.delete(`${API_BASE}/users/${id}`);
            fetchUsers();
        }
    };

    const handleDeleteRole = async (id) => {
        if (confirm('Delete this role?')) {
            await axios.delete(`${API_BASE}/users/roles/${id}`);
            fetchRoles();
        }
    };

    const [selectedUser, setSelectedUser] = useState(null);
    const [showDetailsModal, setShowDetailsModal] = useState(false);

    const viewUserDetails = (u) => {
        setSelectedUser(u);
        setShowDetailsModal(true);
    };

    const handleEditFromDetails = (u) => {
        setShowDetailsModal(false);
        handleEdit(u);
    };

    return (
        <div className="page-relative-root">
            <div className="p-4">
                {/* DASHBOARD HEADER */}
                <div className="d-flex justify-content-between align-items-center mb-4 no-print">
                    <div className="d-flex align-items-center gap-3">
                        <div style={{ background: 'var(--odoo-primary)', color: 'white', width: '50px', height: '50px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 20px -5px var(--odoo-primary-shadow)' }}>
                            <UsersIcon size={26} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>User & Access Management</h2>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>Configure system operator accounts, authentication roles and granular module permissions</p>
                        </div>
                    </div>

                    <div className="d-flex gap-2">
                        {activeTab === 'Users' && (
                            <div style={{ position: 'relative' }}>
                                <button className="btn-modern btn-secondary shadow-sm" onClick={() => setShowColSelector(!showColSelector)}>
                                    <Tag size={16} /> Columns
                                </button>
                                {showColSelector && (
                                    <div className="glass-panel shadow-lg" style={{ position: 'absolute', top: '100%', right: 0, zIndex: 1000, width: '220px', padding: '16px', marginTop: '8px', border: '1px solid rgba(0,0,0,0.1)', background: '#fff', borderRadius: '12px' }}>
                                        <h5 style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px' }}>Select Attributes</h5>
                                        {Object.keys(visibleUsersCols).map(col => (
                                            <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 0', cursor: 'pointer', fontSize: '13px' }}>
                                                <input 
                                                    type="checkbox" 
                                                    checked={visibleUsersCols[col]} 
                                                    onChange={() => setVisibleUsersCols(prev => ({ ...prev, [col]: !prev[col] }))}
                                                    style={{ width: '16px', height: '16px' }}
                                                />
                                                {col}
                                            </label>
                                        ))}
                                        <button className="btn-modern btn-primary w-100 mt-2" onClick={() => setShowColSelector(false)} style={{ fontSize: '12px', padding: '6px' }}>Close</button>
                                    </div>
                                )}
                            </div>
                        )}
                        {activeTab === 'Users' && hasPermission(user, 'users', 'add') && (
                            <button className="btn-modern btn-primary px-4 py-2 shadow-sm" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} onClick={() => { setFormData({ id: null, firstName: '', lastName: '', username: '', password: '', roleId: 1 }); setConfirmPassword(''); setShowModal(true); }}>
                                <Plus size={16} /> New User
                            </button>
                        )}
                        {activeTab === 'Roles' && hasPermission(user, 'users', 'add') && (
                            <button className="btn-modern btn-primary px-4 py-2 shadow-sm" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} onClick={() => { setEditingRole(null); setNewRoleName(''); setRolePermissions({}); setShowRoleModal(true); }}>
                                <Plus size={16} /> Add Role
                            </button>
                        )}
                    </div>
                </div>

                {/* SUMMARY METRIC CARDS (LIKE SALES) */}
                {/* Metric Cards Removed */}

                {/* MAIN CONTENT AREA */}
                <div className="premium-table-container">
                    <div className="no-print d-flex justify-content-between align-items-center mb-4 px-2">
                        <ResponsiveTabs activeLabel={activeTab}>

                            {availableTabs.map(tab => (
                                <button key={tab}
                                    className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                    onClick={() => handleTabChange(tab)}
                                >
                                    {tab}
                                </button>
                            ))}
                        
</ResponsiveTabs>
                    </div>

                    {availableTabs.length === 0 && (
                        <div style={{ padding: '60px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0', margin: '20px 0' }}>
                            <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🔒</div>
                            <h4 style={{ fontWeight: 700, color: '#334155' }}>Access Restricted</h4>
                            <p style={{ color: '#64748b', margin: 0 }}>You do not have permission to view any tabs in this section.</p>
                        </div>
                    )}

                    {hasTabPermission(user, 'users', 'Users') && activeTab === 'Users' && (
                        <div className="table-responsive">
                            <table ref={usersTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                <thead className="table-light">
                                    <tr>
                                        {visibleUsersCols.Name && <th>Name</th>}
                                        {visibleUsersCols.Username && <th>Username</th>}
                                        {visibleUsersCols.Role && <th>Role</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {users && users.map(u => (
                                        <tr key={u.id} style={{ cursor: 'pointer' }} onClick={(e) => {
                                            if (e.target.closest('.dtr-control')) return;
                                            viewUserDetails(u);
                                        }}>
                                            {visibleUsersCols.Name && <td style={{ fontWeight: 600 }}>{u.firstName} {u.lastName}</td>}
                                            {visibleUsersCols.Username && <td><code>{u.username}</code></td>}
                                            {visibleUsersCols.Role && <td><span className="badge" style={{ background: '#eff6ff', color: '#3b82f6', padding: '4px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: 600 }}>{u.role}</span></td>}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {hasTabPermission(user, 'users', 'Roles') && activeTab === 'Roles' && (
                        <div className="table-responsive">
                            <table ref={rolesTableRef} className="table table-custom table-bordered mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                <thead className="table-light">
                                    <tr><th>ID</th><th>Role Name</th></tr>
                                </thead>
                                <tbody>
                                    {roles && roles.map(role => (
                                        <tr key={role.roleId} style={{ cursor: 'pointer' }} onClick={() => {
                                            setEditingRole(role);
                                            setNewRoleName(role.role);
                                            let perms = {};
                                            if (role.permissions) {
                                                try {
                                                    const raw = typeof role.permissions === 'string' ? JSON.parse(role.permissions) : role.permissions;
                                                    if (Array.isArray(raw)) {
                                                        // Convert legacy seeded array roles (e.g. ["sales","inventory"]) into standard object format
                                                        const allowAll = raw.includes('*');
                                                        MODULES.forEach(m => {
                                                            const hasMod = allowAll || raw.includes(m);
                                                            perms[m] = { view: hasMod, add: hasMod, edit: hasMod, delete: allowAll };
                                                        });
                                                    } else if (raw && typeof raw === 'object') {
                                                        perms = raw;
                                                    }
                                                } catch(e){}
                                            }
                                            setRolePermissions(perms);
                                            setExpandedModTabs({});
                                            setShowRoleModal(true);
                                        }}>
                                            <td style={{ fontWeight: 600 }}>{role.roleId}</td>
                                            <td style={{ fontWeight: 600, color: '#0284c7' }}>{role.role}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

            {/* User View Details Modal (Sales-Style) */}
            {showDetailsModal && selectedUser && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '560px' }}>
                        <div className="modal-header-premium">
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box" style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <UsersIcon size={22} />
                                </div>
                                <div>
                                    <h3 className="modal-title-premium">{selectedUser.firstName} {selectedUser.lastName}</h3>
                                    <p className="modal-subtitle-premium">Operator Account ID: #{selectedUser.id}</p>
                                </div>
                            </div>
                            <button className="close-btn-premium" onClick={() => setShowDetailsModal(false)}>✕</button>
                        </div>

                        <div className="modal-body-scroll p-4">
                            {/* Cards Removed */}

                            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                <h6 style={{ fontWeight: 800, fontSize: '0.9rem', color: '#1e293b', marginBottom: '10px' }}>Account Status & Access</h6>
                                <div className="d-flex justify-content-between align-items-center py-2 border-bottom">
                                    <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Authentication</span>
                                    <span className="badge badge-success">✓ Active Credentials</span>
                                </div>
                                <div className="d-flex justify-content-between align-items-center py-2 border-bottom">
                                    <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Role Level</span>
                                    <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>Role #{selectedUser.roleId || 1}</span>
                                </div>
                                <div className="d-flex justify-content-between align-items-center pt-2">
                                    <span style={{ color: '#64748b', fontSize: '0.85rem' }}>Sales Representative Status</span>
                                    <span className="badge" style={{ background: (selectedUser.role || '').toLowerCase().includes('sale') ? '#eff6ff' : '#f1f5f9', color: (selectedUser.role || '').toLowerCase().includes('sale') ? '#0284c7' : '#64748b' }}>
                                        {(selectedUser.role || '').toLowerCase().includes('sale') ? 'Eligible for Commissions & Leads' : 'Standard Role'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="modal-footer-premium d-flex justify-content-between">
                            {hasPermission(user, 'users', 'delete') && (
                                <button type="button" className="btn-modern" style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5' }} onClick={() => { setShowDetailsModal(false); handleDelete(selectedUser.id); }}>
                                    <Trash2 size={15} /> Delete Account
                                </button>
                            )}
                            <div className="d-flex gap-2 ms-auto">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowDetailsModal(false)}>Close</button>
                                {hasPermission(user, 'users', 'edit') && (
                                    <button type="button" className="btn-modern btn-primary" onClick={() => handleEditFromDetails(selectedUser)}>
                                        <Edit2 size={15} /> Edit User
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* User Edit/Create Modal */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '520px' }}>
                        <div className="modal-header-premium">
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box" style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <UsersIcon size={22} />
                                </div>
                                <div>
                                    <h3 className="modal-title-premium">{formData.id ? 'Edit User Profile' : 'Create User Account'}</h3>
                                    <p className="modal-subtitle-premium">{formData.id ? `Editing details for @${formData.username}` : 'Configure credentials and access privileges'}</p>
                                </div>
                            </div>
                            <button className="close-btn-premium" onClick={() => setShowModal(false)}>✕</button>
                        </div>

                        <form onSubmit={handleSubmit} className="modern-form p-4">
                            <div className="row g-3">
                                <div className="col-6">
                                    <div className="form-group">
                                        <label className="form-label">First Name</label>
                                        <input className="modern-input" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} required placeholder="John" />
                                    </div>
                                </div>
                                <div className="col-6">
                                    <div className="form-group">
                                        <label className="form-label">Last Name</label>
                                        <input className="modern-input" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} required placeholder="Doe" />
                                    </div>
                                </div>
                            </div>

                            <div className="form-group mt-3">
                                <label className="form-label">Username</label>
                                <input className="modern-input" value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} required placeholder="johndoe" />
                            </div>

                            <div className="form-group mt-3">
                                <label className="form-label">Password {formData.id && <span style={{fontWeight: 400, color: '#94a3b8'}}>(Leave blank to keep current)</span>}</label>
                                <input className="modern-input" type="password" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} required={!formData.id} placeholder="••••••••" />
                                {formData.password && (
                                    <div style={{ fontSize: '0.8rem', marginTop: '4px', color: getPasswordStrength(formData.password) === 'Strong' ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                                        Strength: {getPasswordStrength(formData.password)}
                                    </div>
                                )}
                            </div>

                            <div className="form-group mt-3">
                                <label className="form-label">Confirm Password</label>
                                <input className="modern-input" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required={!formData.id || formData.password !== ''} placeholder="••••••••" />
                                {confirmPassword && (
                                    <div style={{ fontSize: '0.8rem', marginTop: '4px', color: formData.password === confirmPassword ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                                        {formData.password === confirmPassword ? '✓ Passwords match' : '✗ Passwords do not match'}
                                    </div>
                                )}
                            </div>

                            <div className="form-group mt-3">
                                <label className="form-label">Assign Security Role</label>
                                <select className="modern-input" value={formData.roleId} onChange={e => setFormData({...formData, roleId: e.target.value})}>
                                    {roles && roles.map(r => <option key={r.roleId} value={r.roleId}>{r.role}</option>)}
                                </select>
                            </div>

                            <div className="form-actions mt-4 d-flex justify-content-between">
                                <div>
                                    {formData.id && (
                                        <button type="button" className="btn-modern" style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5' }} onClick={() => { setShowModal(false); handleDelete(formData.id); }}>
                                            <Trash2 size={16} /> Delete
                                        </button>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button type="button" className="btn-modern btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                                    <button type="submit" disabled={isSaving} className="btn-modern btn-primary">{isSaving ? 'Saving...' : (formData.id ? 'Save Changes' : 'Create User')}</button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Role Modal */}
            {showRoleModal && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '780px' }}>
                        <div className="modal-header-premium">
                            <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box" style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <ShieldCheck size={22} />
                                </div>
                                <div>
                                    <h3 className="modal-title-premium">{editingRole ? 'Edit Role & Permissions' : 'Add Role & Permissions'}</h3>
                                    <p className="modal-subtitle-premium">Set module level access policies and granular sub-tabs restrictions</p>
                                </div>
                            </div>
                            <button className="close-btn-premium" onClick={() => { setShowRoleModal(false); setEditingRole(null); setRolePermissions({}); setExpandedModTabs({}); }}>✕</button>
                        </div>
                        <form onSubmit={handleCreateRole} className="modern-form p-4">
                            <div className="form-group">
                                <label className="form-label">Role Name</label>
                                <input className="modern-input" value={newRoleName} onChange={e => setNewRoleName(e.target.value)} required placeholder="e.g. Supervisor" disabled={newRoleName === 'Admin'} />
                            </div>

                            {newRoleName !== 'Admin' && (
                                <div className="form-group mt-3">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <label className="form-label mb-0" style={{ fontWeight: 700 }}>Module & Sub-Tab Permissions</label>
                                        <span style={{ fontSize: '12px', color: '#64748b' }}>Click on <strong>Customize Tabs</strong> to restrict specific menus</span>
                                    </div>
                                    <div style={{ maxHeight: '380px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                                        <table className="table table-custom mb-0" style={{ width: '100%', fontSize: '0.85rem' }}>
                                            <thead style={{ position: 'sticky', top: 0, background: '#f8fafc', zIndex: 2 }}>
                                                <tr>
                                                    <th>Module</th>
                                                    <th className="text-center" style={{ width: '60px' }}>View</th>
                                                    <th className="text-center" style={{ width: '60px' }}>Add</th>
                                                    <th className="text-center" style={{ width: '60px' }}>Edit</th>
                                                    <th className="text-center" style={{ width: '60px' }}>Delete</th>
                                                    <th className="text-center" style={{ width: '170px' }}>Sub-Tabs Access</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {MODULES.map(mod => {
                                                    const hasTabs = Boolean(MODULE_TABS[mod]);
                                                    const isViewEnabled = Boolean(rolePermissions[mod]?.view);
                                                    const isExp = Boolean(expandedModTabs[mod]);
                                                    const restricted = isRestricted(mod);
                                                    const activeCount = getActiveTabCount(mod);
                                                    const totalCount = MODULE_TABS[mod]?.length || 0;

                                                    return (
                                                        <React.Fragment key={mod}>
                                                            <tr style={{ background: isExp ? '#f8fafc' : 'transparent', borderBottom: isExp ? 'none' : '1px solid #f1f5f9' }}>
                                                                <td style={{ fontWeight: 600 }}>
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                        {hasTabs ? (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setExpandedModTabs(prev => ({ ...prev, [mod]: !prev[mod] }))}
                                                                                style={{ background: 'transparent', border: 'none', padding: '2px', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#64748b' }}
                                                                                title={isExp ? 'Collapse sub-tabs' : 'Expand sub-tabs'}
                                                                            >
                                                                                {isExp ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                                            </button>
                                                                        ) : <span style={{ width: '14px' }} />}
                                                                        <span>{MODULE_LABELS[mod] || mod}</span>
                                                                    </div>
                                                                </td>
                                                                {['view', 'add', 'edit', 'delete'].map(action => (
                                                                    <td key={action} className="text-center">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={rolePermissions[mod]?.[action] || false}
                                                                            onChange={(e) => {
                                                                                const val = e.target.checked;
                                                                                setRolePermissions(prev => ({
                                                                                    ...prev,
                                                                                    [mod]: { ...prev[mod], [action]: val }
                                                                                }));
                                                                            }}
                                                                            style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                                                        />
                                                                    </td>
                                                                ))}
                                                                <td className="text-center">
                                                                    {hasTabs ? (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                if (!isViewEnabled) return;
                                                                                setExpandedModTabs(prev => ({ ...prev, [mod]: !prev[mod] }));
                                                                            }}
                                                                            className="btn-modern"
                                                                            style={{
                                                                                padding: '4px 10px',
                                                                                fontSize: '11px',
                                                                                borderRadius: '20px',
                                                                                border: '1px solid',
                                                                                borderColor: !isViewEnabled 
                                                                                    ? '#e2e8f0' 
                                                                                    : (restricted ? '#f59e0b' : '#3b82f6'),
                                                                                background: !isViewEnabled 
                                                                                    ? '#f8fafc' 
                                                                                    : (restricted ? '#fef3c7' : '#eff6ff'),
                                                                                color: !isViewEnabled 
                                                                                    ? '#94a3b8' 
                                                                                    : (restricted ? '#b45309' : '#1d4ed8'),
                                                                                cursor: isViewEnabled ? 'pointer' : 'not-allowed',
                                                                                opacity: isViewEnabled ? 1 : 0.5,
                                                                                fontWeight: 700,
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                gap: '5px'
                                                                            }}
                                                                            disabled={!isViewEnabled}
                                                                        >
                                                                            <SlidersHorizontal size={12} />
                                                                            <span>
                                                                                {restricted 
                                                                                    ? `${activeCount}/${totalCount} Tabs` 
                                                                                    : `All Tabs (${totalCount})`}
                                                                            </span>
                                                                            {isExp ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                                                                        </button>
                                                                    ) : (
                                                                        <span style={{ fontSize: '11px', color: '#94a3b8' }}>—</span>
                                                                    )}
                                                                </td>
                                                            </tr>

                                                            {/* Accordion row for granular sub-tabs */}
                                                            {isExp && hasTabs && isViewEnabled && (
                                                                <tr style={{ background: '#f8fafc' }}>
                                                                    <td colSpan={6} style={{ padding: '10px 16px 14px', borderTop: 'none', borderBottom: '2px solid #e2e8f0' }}>
                                                                        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                                                                <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                                                                                    Configure Accessible Sub-Tabs for <span style={{ color: 'var(--odoo-primary)' }}>{MODULE_LABELS[mod] || mod}</span>:
                                                                                </span>
                                                                                <div style={{ display: 'flex', gap: '8px' }}>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleSelectAllTabs(mod)}
                                                                                        style={{ background: 'none', border: 'none', color: '#3b82f6', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                                                                                    >
                                                                                        ✓ Select All
                                                                                    </button>
                                                                                    <span style={{ color: '#cbd5e1' }}>|</span>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleDeselectAllTabs(mod)}
                                                                                        style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                                                                                    >
                                                                                        ✕ Deselect All
                                                                                    </button>
                                                                                </div>
                                                                            </div>

                                                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                                                                {MODULE_TABS[mod].map(tab => {
                                                                                    const active = isTabActive(mod, tab.id);
                                                                                    return (
                                                                                        <label
                                                                                            key={tab.id}
                                                                                            style={{
                                                                                                display: 'inline-flex',
                                                                                                alignItems: 'center',
                                                                                                gap: '6px',
                                                                                                padding: '6px 12px',
                                                                                                borderRadius: '8px',
                                                                                                fontSize: '12px',
                                                                                                fontWeight: active ? 700 : 500,
                                                                                                cursor: 'pointer',
                                                                                                border: '1px solid',
                                                                                                borderColor: active ? '#93c5fd' : '#e2e8f0',
                                                                                                background: active ? '#eff6ff' : '#f8fafc',
                                                                                                color: active ? '#1d4ed8' : '#64748b',
                                                                                                transition: 'all 0.15s ease',
                                                                                                userSelect: 'none'
                                                                                            }}
                                                                                        >
                                                                                            <input
                                                                                                type="checkbox"
                                                                                                checked={active}
                                                                                                onChange={() => handleToggleTab(mod, tab.id)}
                                                                                                style={{ width: '14px', height: '14px', cursor: 'pointer' }}
                                                                                            />
                                                                                            <span>{tab.label}</span>
                                                                                        </label>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            )}
                                                        </React.Fragment>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            <div className="form-actions mt-4 d-flex justify-content-between">
                                <div>
                                    {editingRole && (
                                        <button type="button" className="btn-modern" style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5' }} onClick={() => { setShowRoleModal(false); handleDeleteRole(editingRole.roleId); }}>
                                            <Trash2 size={16} /> Delete
                                        </button>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button type="button" className="btn-modern btn-secondary" onClick={() => { setShowRoleModal(false); setEditingRole(null); setRolePermissions({}); setExpandedModTabs({}); }}>Cancel</button>
                                    <button type="submit" disabled={isSaving} className="btn-modern btn-primary">{isSaving ? 'Saving...' : (editingRole ? 'Update Role' : 'Save Role')}</button>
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

export default Users;
