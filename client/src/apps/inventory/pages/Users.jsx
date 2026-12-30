import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { Shield, Plus, Lock, UserCheck, UserX } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission, getFirstAllowedTab, MODULE_TABS } from '../../../utils/authUtils';
import { formatERPDate, calendarModeLabel, useCalendarMode } from '../../../utils/calendarMode';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { ERP_MODULES, isAdminRoleName, parseRolePermissions, summarizeRole } from '../components/users/rbacConfig';
import { UserDetailModal, UserFormModal } from '../components/users/UserModals';
import { RoleDetailModal, RoleFormModal } from '../components/users/RoleModals';

const ALL_USER_TABS = ['Users', 'Roles', 'Matrix'];

const Users = ({ user: propUser }) => {
    const { t } = useLanguage();
    const currentUser = propUser || (() => {
        try { return JSON.parse(localStorage.getItem('user')); } catch (_) { return null; }
    })();

    const canAdd = hasPermission(currentUser, 'users', 'add');
    const canEdit = hasPermission(currentUser, 'users', 'edit');
    const canDelete = hasPermission(currentUser, 'users', 'delete');
    const callerIsAdmin = isAdminRoleName(currentUser?.role);

    const tabs = ALL_USER_TABS.filter(tab => hasTabPermission(currentUser, 'users', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(currentUser, 'users', ALL_USER_TABS, 'Users'));

    useEffect(() => {
        if (tabs.length > 0 && !tabs.includes(activeTab)) {
            setActiveTab(tabs[0]);
        }
    }, [tabs, activeTab]);

    const [calendarMode, , toggleCalendarMode] = useCalendarMode();

    const fmtDate = useCallback((d) => formatERPDate(d, calendarMode, 'Never'), [calendarMode]);

    // Data state
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);

    // Filters
    const [roleFilter, setRoleFilter] = useState('All');
    const [statusFilter, setStatusFilter] = useState('All'); // All | Active | Suspended

    // Overlays
    const [detailUser, setDetailUser] = useState(null);
    const [detailRole, setDetailRole] = useState(null);
    const [userForm, setUserForm] = useState({ open: false, editUser: null, error: '' });
    const [roleForm, setRoleForm] = useState({ open: false, editRole: null, cloneSource: null, error: '' });
    const [saving, setSaving] = useState(false);
    const [notification, setNotification] = useState(null);

    const notify = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 4000);
    }, []);

    const fetchAll = useCallback(async () => {
        try {
            const [uRes, rRes] = await Promise.all([
                axios.get(`${API_URL}/users`),
                axios.get(`${API_URL}/users/roles`)
            ]);
            setUsers(uRes.data || []);
            setRoles(rRes.data || []);
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to load users and roles', 'error');
        }
    }, [notify]);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    // KPI counts
    const kpis = useMemo(() => {
        const activeOps = users.filter(u => u.isActive !== false).length;
        const admins = users.filter(u => isAdminRoleName(u.role) && u.isActive !== false).length;
        const suspended = users.filter(u => u.isActive === false).length;
        return { activeOps, admins, roleCount: roles.length, suspended };
    }, [users, roles]);

    const filteredUsers = useMemo(() => {
        return users.filter(u => {
            if (statusFilter === 'Active' && u.isActive === false) return false;
            if (statusFilter === 'Suspended' && u.isActive !== false) return false;
            if (roleFilter !== 'All' && String(u.role || '') !== roleFilter) return false;
            return true;
        });
    }, [users, statusFilter, roleFilter]);

    // Handlers
    const handleSaveUser = async (payload) => {
        setSaving(true);
        setUserForm(f => ({ ...f, error: '' }));
        try {
            if (payload.id) {
                await axios.put(`${API_URL}/users/${payload.id}`, payload);
                notify('User updated successfully');
            } else {
                await axios.post(`${API_URL}/users`, payload);
                notify('User created successfully');
            }
            setUserForm({ open: false, editUser: null, error: '' });
            await fetchAll();
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to save user';
            setUserForm(f => ({ ...f, error: msg }));
            notify(msg, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleUserStatus = async (userId, nextActive) => {
        try {
            const res = await axios.patch(`${API_URL}/users/${userId}/status`, { isActive: nextActive });
            notify(res.data?.message || (nextActive ? 'User reactivated' : 'User suspended'));
            setDetailUser(prev => prev && prev.id === userId ? { ...prev, isActive: nextActive } : prev);
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to update status', 'error');
        }
    };

    const handleDeleteUser = async (userId) => {
        try {
            await axios.delete(`${API_URL}/users/${userId}`);
            notify('User deleted successfully');
            setDetailUser(null);
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Cannot delete user', 'error');
        }
    };

    const handleSaveRole = async ({ roleId, role, description, permissions }) => {
        setSaving(true);
        setRoleForm(f => ({ ...f, error: '' }));
        try {
            if (roleId) {
                await axios.put(`${API_URL}/users/roles/${roleId}`, { role, description, permissions });
                notify('Role permissions updated — affected sessions will refresh');
            } else {
                await axios.post(`${API_URL}/users/roles`, { role, description, permissions });
                notify('Role created successfully');
            }
            setRoleForm({ open: false, editRole: null, cloneSource: null, error: '' });
            await fetchAll();
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to save role';
            setRoleForm(f => ({ ...f, error: msg }));
            notify(msg, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteRole = async (roleId) => {
        try {
            await axios.delete(`${API_URL}/users/roles/${roleId}`);
            notify('Role deleted successfully');
            setDetailRole(null);
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Cannot delete role', 'error');
        }
    };

    const detailUserRole = useMemo(
        () => detailUser ? roles.find(r => Number(r.roleId) === Number(detailUser.roleId)) || null : null,
        [detailUser, roles]
    );

    const detailRoleUsers = useMemo(
        () => detailRole ? users.filter(u => Number(u.roleId) === Number(detailRole.roleId)) : [],
        [detailRole, users]
    );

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
                        <Shield size={20} />
                    </div>
                    <div>
                        <h1 className="erp-page-title">{t('users.title', 'Users, Roles & Access Control')}</h1>
                        <p className="erp-page-sub">{t('users.subtitle', 'Manage operators, least-privilege RBAC profiles, account suspension, and audit safety')}</p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="erp-btn" onClick={toggleCalendarMode} title="Switch Date Format (GC / EC / Both)">
                        {calendarModeLabel(calendarMode)}
                    </button>
                    {activeTab === 'Roles' && callerIsAdmin && (
                        <button type="button" className="erp-btn active" onClick={() => setRoleForm({ open: true, editRole: null, cloneSource: null, error: '' })}>
                            <Plus size={14} /> New Role
                        </button>
                    )}
                    {activeTab !== 'Roles' && canAdd && (
                        <button type="button" className="erp-btn active" onClick={() => setUserForm({ open: true, editUser: null, error: '' })}>
                            <Plus size={14} /> New User
                        </button>
                    )}
                </div>
            </div>

            {/* 4 Clickable KPI Summary Cards */}
            <div className="erp-kpi-strip tabular-nums no-print">
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => { setActiveTab('Users'); setRoleFilter('All'); setStatusFilter('Active'); }}>
                    <div className="erp-kpi-strip-label">Active Operators</div>
                    <div className="erp-kpi-strip-val">{kpis.activeOps}</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => { setActiveTab('Users'); setRoleFilter('Admin'); setStatusFilter('Active'); }}>
                    <div className="erp-kpi-strip-label">System Administrators</div>
                    <div className="erp-kpi-strip-val" style={{ color: 'var(--erp-accent-dk)' }}>{kpis.admins}</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('Roles')}>
                    <div className="erp-kpi-strip-label">Access Roles</div>
                    <div className="erp-kpi-strip-val">{kpis.roleCount}</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => { setActiveTab('Users'); setRoleFilter('All'); setStatusFilter('Suspended'); }}>
                    <div className="erp-kpi-strip-label">Suspended Accounts</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.suspended > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>
                        {kpis.suspended}
                    </div>
                </div>
            </div>

            {/* Main Card Container */}
            <div className="premium-table-container">
                <div className="no-print mb-3">
                    <ResponsiveTabs activeLabel={activeTab}>
                        {tabs.map(tab => (
                            <button
                                key={tab}
                                type="button"
                                className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab)}
                            >
                                {tab === 'Roles' ? `Roles & Permissions (${roles.length})` : tab === 'Matrix' ? 'Access Matrix' : `Users (${users.length})`}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>

                {/* ─── TAB 1: USERS (DataTableWrapper, No Actions Column) ─── */}
                {activeTab === 'Users' && (
                    <>
                        <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                                <div className="erp-seg-group">
                                    {['All', 'Active', 'Suspended'].map(st => (
                                        <button key={st} type="button" className={`erp-seg-btn ${statusFilter === st ? 'active' : ''}`} onClick={() => setStatusFilter(st)}>
                                            {st}
                                        </button>
                                    ))}
                                </div>
                                <select className="erp-select" value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
                                    <option value="All">All Roles</option>
                                    {roles.map(r => <option key={r.roleId} value={r.role}>{r.role}</option>)}
                                </select>
                            </div>
                            <span style={{ fontSize: 12, color: 'var(--erp-muted)' }}>
                                Click any operator row to inspect audit history, permissions, or suspend/edit
                            </span>
                        </div>

                        <DataTableWrapper
                            id="users-list-dt"
                            dataKey={`usr-${filteredUsers.length}-${statusFilter}-${roleFilter}-${calendarMode}`}
                            pageLength={15}
                            order={[[0, 'asc']]}
                            exportTitle="Users_Access_Directory"
                        >
                            <thead>
                                <tr>
                                    <th>Operator</th>
                                    <th>Role</th>
                                    <th>Contact</th>
                                    <th>Status</th>
                                    <th>Last Login</th>
                                    <th>Password Updated</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {filteredUsers.map(u => {
                                    const isSelf = Number(currentUser?.id) === Number(u.id);
                                    return (
                                        <tr key={u.id} style={{ cursor: 'pointer', opacity: u.isActive === false ? 0.65 : 1 }} onClick={() => setDetailUser(u)}>
                                            <td>
                                                <div style={{ fontWeight: 700 }}>
                                                    {u.firstName} {u.lastName}
                                                    {isSelf && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--erp-accent-dk)', fontWeight: 700 }}>(You)</span>}
                                                </div>
                                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>@{u.username}</div>
                                            </td>
                                            <td>
                                                <span style={{ fontWeight: 700, color: isAdminRoleName(u.role) ? 'var(--erp-accent-dk)' : 'var(--erp-text)' }}>
                                                    {u.role || 'Unassigned'}
                                                </span>
                                            </td>
                                            <td>
                                                <div style={{ fontSize: 12.5 }}>{u.email || '—'}</div>
                                                {u.phone && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{u.phone}</div>}
                                            </td>
                                            <td>
                                                <span style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, color: u.isActive !== false ? '#16a34a' : 'var(--erp-danger)' }}>
                                                    {u.isActive !== false ? <UserCheck size={13} /> : <UserX size={13} />}
                                                    {u.isActive !== false ? 'Active' : 'Suspended'}
                                                </span>
                                            </td>
                                            <td data-order={u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0} style={{ whiteSpace: 'nowrap', fontSize: 12.5, color: 'var(--erp-muted)' }}>
                                                {fmtDate(u.lastLoginAt)}
                                            </td>
                                            <td data-order={u.lastPasswordChangedAt ? new Date(u.lastPasswordChangedAt).getTime() : 0} style={{ whiteSpace: 'nowrap', fontSize: 12.5, color: 'var(--erp-muted)' }}>
                                                {fmtDate(u.lastPasswordChangedAt)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </DataTableWrapper>
                    </>
                )}

                {/* ─── TAB 2: ROLES & PERMISSIONS (DataTableWrapper, No Actions Column) ─── */}
                {activeTab === 'Roles' && (
                    <DataTableWrapper
                        id="roles-list-dt"
                        dataKey={`rol-${roles.length}-${users.length}`}
                        pageLength={15}
                        order={[[0, 'asc']]}
                        exportTitle="Roles_Permissions_Directory"
                    >
                        <thead>
                            <tr>
                                <th>Role Name</th>
                                <th>Description</th>
                                <th className="text-end">Assigned Users</th>
                                <th>Module Access Summary</th>
                                <th>Sub-Tab Scope</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {roles.map(r => {
                                const isAdmin = isAdminRoleName(r.role);
                                const sum = summarizeRole(r);
                                return (
                                    <tr key={r.roleId} style={{ cursor: 'pointer' }} onClick={() => setDetailRole(r)}>
                                        <td>
                                            <div style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                                {isAdmin && <Lock size={13} style={{ color: '#d97706' }} />}
                                                <span>{r.role}</span>
                                            </div>
                                        </td>
                                        <td style={{ fontSize: 12.5, color: 'var(--erp-muted)' }}>
                                            {r.description || (isAdmin ? 'System Protected Full Administrator' : '—')}
                                        </td>
                                        <td className="text-end" data-order={Number(r.userCount || 0)}>
                                            <span style={{ fontWeight: 700 }}>{Number(r.activeUserCount || 0)}</span>
                                            <span style={{ color: 'var(--erp-muted)' }}> / {Number(r.userCount || 0)}</span>
                                        </td>
                                        <td style={{ fontSize: 12.5, fontWeight: 600 }}>
                                            {sum.viewCount}/{ERP_MODULES.length} View · {sum.writeCount} Write · {sum.deleteCount} Delete
                                        </td>
                                        <td style={{ fontSize: 12, color: 'var(--erp-muted)' }}>{sum.tabSummary}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </DataTableWrapper>
                )}

                {/* ─── TAB 3: ACCESS MATRIX (Company-Wide Comparison Grid) ─── */}
                {activeTab === 'Matrix' && (
                    <div style={{ overflowX: 'auto', border: '1px solid var(--erp-border)', borderRadius: 8 }}>
                        <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', color: 'var(--erp-muted)', fontSize: 11.5 }}>
                                <tr>
                                    <th style={{ padding: '10px 14px', minWidth: 210 }}>ERP Module</th>
                                    {roles.map(r => (
                                        <th
                                            key={r.roleId}
                                            style={{ padding: '10px 12px', cursor: 'pointer', minWidth: 135 }}
                                            className="text-center"
                                            onClick={() => setDetailRole(r)}
                                            title="Click to open role details"
                                        >
                                            <div style={{ fontWeight: 700, color: 'var(--erp-accent-dk)' }}>{r.role}</div>
                                            <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>{Number(r.activeUserCount || 0)} active</div>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {ERP_MODULES.map(m => (
                                    <tr key={m.key} style={{ borderTop: '1px solid var(--erp-border)' }}>
                                        <td style={{ padding: '9px 14px', fontWeight: 600 }}>{m.label}</td>
                                        {roles.map(r => {
                                            const isAdmin = isAdminRoleName(r.role);
                                            const perms = parseRolePermissions(r.permissions);
                                            const mp = isAdmin ? { view: true, add: true, edit: true, delete: true } : (perms[m.key] || {});
                                            const modTabs = MODULE_TABS[m.key];
                                            const tokens = [
                                                { k: 'view', l: 'V' },
                                                { k: 'add', l: 'A' },
                                                { k: 'edit', l: 'E' },
                                                { k: 'delete', l: 'D' }
                                            ];
                                            let subTxt = '';
                                            if (mp.view && modTabs) {
                                                if (isAdmin || !Array.isArray(mp.tabs)) subTxt = `${modTabs.length}/${modTabs.length} tabs`;
                                                else subTxt = mp.tabs.length > 0 ? `${mp.tabs.length}/${modTabs.length} tabs` : 'Restricted';
                                            }
                                            return (
                                                <td key={r.roleId} style={{ padding: '8px 10px' }} className="text-center">
                                                    <div style={{ display: 'inline-flex', gap: 4, fontWeight: 700, fontSize: 11 }}>
                                                        {tokens.map(tk => (
                                                            <span
                                                                key={tk.k}
                                                                style={{
                                                                    width: 19, height: 19, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                                                    borderRadius: 4,
                                                                    background: mp[tk.k] ? 'var(--erp-accent-tint)' : 'transparent',
                                                                    color: mp[tk.k] ? 'var(--erp-accent-dk)' : 'var(--erp-muted)',
                                                                    opacity: mp[tk.k] ? 1 : 0.35
                                                                }}
                                                            >
                                                                {tk.l}
                                                            </span>
                                                        ))}
                                                    </div>
                                                    {subTxt && <div style={{ fontSize: 10, color: 'var(--erp-muted)', marginTop: 2 }}>{subTxt}</div>}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* 4 Overlays (No Outside-Click Close) */}
            <UserDetailModal
                targetUser={detailUser}
                roleObj={detailUserRole}
                currentUser={currentUser}
                activeAdminCount={kpis.admins}
                calendarMode={calendarMode}
                canEdit={canEdit}
                canDelete={canDelete}
                onClose={() => setDetailUser(null)}
                onJumpToRole={(r) => { setDetailUser(null); setDetailRole(r); }}
                onToggleStatus={handleToggleUserStatus}
                onEdit={(u) => { setDetailUser(null); setUserForm({ open: true, editUser: u, error: '' }); }}
                onDelete={handleDeleteUser}
            />

            <UserFormModal
                isOpen={userForm.open}
                editUser={userForm.editUser}
                roles={roles}
                currentUser={currentUser}
                activeAdminCount={kpis.admins}
                saving={saving}
                errorMsg={userForm.error}
                onClose={() => setUserForm({ open: false, editUser: null, error: '' })}
                onSave={handleSaveUser}
            />

            <RoleDetailModal
                roleObj={detailRole}
                assignedUsers={detailRoleUsers}
                callerIsAdmin={callerIsAdmin}
                onClose={() => setDetailRole(null)}
                onJumpToUser={(u) => { setDetailRole(null); setDetailUser(u); }}
                onClone={(r) => { setDetailRole(null); setRoleForm({ open: true, editRole: null, cloneSource: r, error: '' }); }}
                onEdit={(r) => { setDetailRole(null); setRoleForm({ open: true, editRole: r, cloneSource: null, error: '' }); }}
                onDelete={handleDeleteRole}
            />

            <RoleFormModal
                isOpen={roleForm.open}
                editRole={roleForm.editRole}
                cloneSource={roleForm.cloneSource}
                saving={saving}
                errorMsg={roleForm.error}
                onClose={() => setRoleForm({ open: false, editRole: null, cloneSource: null, error: '' })}
                onSave={handleSaveRole}
            />
        </div>
    );
};

export default Users;
