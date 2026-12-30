import React, { useState, useEffect } from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import DataTableWrapper from '../DataTableWrapper';
import { formatERPDate } from '../../utils/calendarMode';
import { PORTAL_MODULES } from './SuperAdminRoleModal';

const summarizeRolePermissions = (perms = {}, isSystem = false) => {
    if (isSystem) return 'Full Unrestricted Access';
    const parts = [];
    PORTAL_MODULES.forEach(m => {
        const p = perms?.[m.key] || {};
        const acts = m.actions.filter(a => p[a]);
        if (acts.length === m.actions.length) {
            parts.push(`${m.label.split(' ')[0]}: Full`);
        } else if (acts.length > 0) {
            parts.push(`${m.label.split(' ')[0]}: ${acts.map(a => a[0].toUpperCase()).join('/')}`);
        }
    });
    return parts.length ? parts.join(' · ') : 'No permissions';
};

const SuperAdminRbacTab = ({
    users = [],
    roles = [],
    currentAdmin = null,
    canViewUsers = false,
    canAddUsers = false,
    canViewRoles = false,
    canAddRoles = false,
    calendarMode = 'GC',
    onSelectUser,
    onOpenNewUser,
    onSelectRole,
    onOpenNewRole
}) => {
    const [subTab, setSubTab] = useState(canViewUsers ? 'users' : 'roles');

    useEffect(() => {
        if (subTab === 'users' && !canViewUsers && canViewRoles) setSubTab('roles');
        if (subTab === 'roles' && !canViewRoles && canViewUsers) setSubTab('users');
    }, [subTab, canViewUsers, canViewRoles]);

    return (
        <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <div className="erp-seg-group">
                    {canViewUsers && (
                        <button
                            type="button"
                            className={`erp-seg-btn ${subTab === 'users' ? 'active' : ''}`}
                            onClick={() => setSubTab('users')}
                        >
                            Portal Operators ({users.length})
                        </button>
                    )}
                    {canViewRoles && (
                        <button
                            type="button"
                            className={`erp-seg-btn ${subTab === 'roles' ? 'active' : ''}`}
                            onClick={() => setSubTab('roles')}
                        >
                            Portal Roles ({roles.length})
                        </button>
                    )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                    {subTab === 'users' && canAddUsers && (
                        <button type="button" className="erp-btn erp-btn-primary" onClick={onOpenNewUser}>
                            <Plus size={14} /> New Operator
                        </button>
                    )}
                    {subTab === 'roles' && canAddRoles && (
                        <button type="button" className="erp-btn erp-btn-primary" onClick={onOpenNewRole}>
                            <Plus size={14} /> New Role
                        </button>
                    )}
                </div>
            </div>

            {subTab === 'users' && canViewUsers && (
                <DataTableWrapper
                    id="superadmin-users-dt"
                    dataKey={`sa-users-${users.length}-${calendarMode}`}
                    pageLength={15}
                    order={[[4, 'desc']]}
                >
                    <thead>
                        <tr>
                            <th>Operator</th>
                            <th>Role</th>
                            <th>Email</th>
                            <th>Status</th>
                            <th>Created</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map(u => {
                            const isSelf = Number(u.id) === Number(currentAdmin?.id);
                            const isSys = Boolean(u.role_is_system || u.is_system);
                            return (
                                <tr
                                    key={u.id}
                                    onClick={() => onSelectUser(u)}
                                    style={{ cursor: 'pointer' }}
                                    title="Click to view or edit operator"
                                >
                                    <td>
                                        <div style={{ fontWeight: 600 }}>
                                            {u.name || u.username}
                                            {isSelf && <span style={{ marginLeft: 6, fontSize: 11, color: '#0e7490', fontWeight: 600 }}>(You)</span>}
                                        </div>
                                        <div className="font-mono-num" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                            @{u.username}
                                        </div>
                                    </td>
                                    <td>
                                        <span style={{
                                            fontWeight: 600,
                                            color: isSys ? '#0e7490' : 'var(--text-primary)',
                                            display: 'inline-flex', alignItems: 'center', gap: 4
                                        }}>
                                            {isSys ? <ShieldCheck size={13} /> : null}
                                            {u.role_name || 'Unassigned'}
                                        </span>
                                    </td>
                                    <td style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                                        {u.email || '—'}
                                    </td>
                                    <td>
                                        <span style={{
                                            fontSize: 12, fontWeight: 600,
                                            color: u.status === 'active' ? '#28a745' : '#dc3545'
                                        }}>
                                            {u.status === 'active' ? 'Active' : 'Inactive'}
                                        </span>
                                    </td>
                                    <td className="font-mono-num" data-order={u.created_at ? new Date(u.created_at).getTime() : 0} style={{ fontSize: 12.5 }}>
                                        {u.created_at ? formatERPDate(u.created_at, calendarMode) : '—'}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </DataTableWrapper>
            )}

            {subTab === 'roles' && canViewRoles && (
                <DataTableWrapper
                    id="superadmin-roles-dt"
                    dataKey={`sa-roles-${roles.length}-${calendarMode}`}
                    pageLength={15}
                    order={[[2, 'desc']]}
                >
                    <thead>
                        <tr>
                            <th>Role Name</th>
                            <th>Permission Summary</th>
                            <th>Assigned Operators</th>
                            <th>Type</th>
                            <th>Created</th>
                        </tr>
                    </thead>
                    <tbody>
                        {roles.map(r => (
                            <tr
                                key={r.id}
                                onClick={() => onSelectRole(r)}
                                style={{ cursor: 'pointer' }}
                                title="Click to inspect or edit role"
                            >
                                <td>
                                    <div style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                        {r.is_system ? <ShieldCheck size={14} style={{ color: '#0e7490' }} /> : null}
                                        {r.name}
                                    </div>
                                    {r.description && (
                                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{r.description}</div>
                                    )}
                                </td>
                                <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                                    {summarizeRolePermissions(r.permissions, Boolean(r.is_system))}
                                </td>
                                <td className="font-mono-num" data-order={Number(r.user_count || 0)} style={{ fontWeight: 600 }}>
                                    {Number(r.user_count || 0)}
                                </td>
                                <td style={{ fontSize: 12, fontWeight: 600, color: r.is_system ? '#0e7490' : 'var(--text-muted)' }}>
                                    {r.is_system ? 'System (Locked)' : 'Custom'}
                                </td>
                                <td className="font-mono-num" data-order={r.created_at ? new Date(r.created_at).getTime() : 0} style={{ fontSize: 12.5 }}>
                                    {r.created_at ? formatERPDate(r.created_at, calendarMode) : '—'}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </DataTableWrapper>
            )}
        </>
    );
};

export default SuperAdminRbacTab;
