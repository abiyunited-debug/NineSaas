import React, { useState, useEffect } from 'react';
import { X, Lock, Trash2, ShieldCheck } from 'lucide-react';

export const PORTAL_MODULES = [
    { key: 'tenants', label: 'Workspaces (Tenants)', desc: 'Create, approve, suspend, license, and delete customer workspaces', actions: ['view', 'add', 'edit', 'delete'] },
    { key: 'users', label: 'Portal Operators', desc: 'Create, edit, deactivate, and delete SuperAdmin operators', actions: ['view', 'add', 'edit', 'delete'] },
    { key: 'roles', label: 'Roles & Permissions', desc: 'Create and edit custom portal roles and access rules', actions: ['view', 'add', 'edit', 'delete'] },
    { key: 'settings', label: 'Telegram & Platform Settings', desc: 'Configure Telegram bot notifications and platform alerts', actions: ['view', 'add', 'edit', 'delete'] },
    { key: 'audit', label: 'Audit Log', desc: 'Inspect append-only platform activity and security events', actions: ['view'] }
];

const buildDefaultDeny = () => ({
    tenants: { view: false, add: false, edit: false, delete: false },
    users: { view: false, add: false, edit: false, delete: false },
    roles: { view: false, add: false, edit: false, delete: false },
    settings: { view: false, add: false, edit: false, delete: false },
    audit: { view: false, add: false, edit: false, delete: false }
});

const mergePermissions = (raw) => {
    const base = buildDefaultDeny();
    if (!raw || typeof raw !== 'object') return base;
    PORTAL_MODULES.forEach(m => {
        const src = raw[m.key] || {};
        m.actions.forEach(a => {
            base[m.key][a] = Boolean(src[a]);
        });
    });
    return base;
};

const SuperAdminRoleModal = ({
    isOpen,
    role = null,
    canEdit = false,
    canDelete = false,
    busy = false,
    errorMsg = '',
    onClose,
    onSave,
    onDelete
}) => {
    const isEdit = Boolean(role);
    const isSystem = Boolean(role?.is_system);
    const assignedUsers = Number(role?.user_count || 0);
    const readOnly = isSystem || (isEdit && !canEdit);
    const deleteLocked = !isEdit || isSystem || assignedUsers > 0 || !canDelete;

    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [permissions, setPermissions] = useState(buildDefaultDeny);
    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setName(role?.name || '');
            setDescription(role?.description || '');
            setPermissions(isEdit ? mergePermissions(role?.permissions) : buildDefaultDeny());
            setConfirmDelete(false);
        }
    }, [isOpen, role, isEdit]);

    if (!isOpen) return null;

    const togglePerm = (modKey, action) => {
        if (readOnly) return;
        setPermissions(prev => {
            const cur = { ...(prev[modKey] || {}) };
            const nextVal = !cur[action];
            cur[action] = nextVal;
            if (action !== 'view' && nextVal) {
                cur.view = true;
            }
            if (action === 'view' && !nextVal) {
                cur.add = false;
                cur.edit = false;
                cur.delete = false;
            }
            return { ...prev, [modKey]: cur };
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (readOnly || busy || !name.trim()) return;
        onSave({
            name: name.trim(),
            description: description.trim(),
            permissions
        }, role?.id || null);
    };

    return (
        <div
            style={{
                position: 'fixed', inset: 0, zIndex: 1050,
                background: 'rgba(15, 23, 42, 0.58)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
            }}
        >
            <form
                onSubmit={handleSubmit}
                style={{
                    width: '100%', maxWidth: 680, maxHeight: '92vh',
                    background: 'var(--bg-surface)', borderRadius: 6,
                    border: '1px solid var(--border-color)',
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.35)'
                }}
            >
                {/* Header */}
                <div style={{
                    background: '#1a3a3f', color: '#fff', padding: '14px 18px',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>
                            {isEdit ? `Portal Role · ${role.name}` : 'New Custom Portal Role'}
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                            {isSystem
                                ? 'Protected system role — unrestricted access (read-only)'
                                : 'Default-deny RBAC matrix — grant only required capabilities'}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {errorMsg && (
                        <div style={{
                            padding: '10px 12px', borderRadius: 6,
                            background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)',
                            color: '#dc3545', fontSize: 13
                        }}>
                            {errorMsg}
                        </div>
                    )}

                    {isSystem && (
                        <div style={{
                            padding: '10px 12px', borderRadius: 6,
                            background: 'rgba(98,201,213,0.12)', border: '1px solid rgba(98,201,213,0.4)',
                            color: 'var(--text-primary)', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8
                        }}>
                            <ShieldCheck size={15} style={{ color: '#0e7490', flexShrink: 0 }} />
                            <span>
                                <strong>Protected System Role:</strong> This role cannot be edited or deleted. Create a custom role to delegate scoped permissions.
                            </span>
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Role Name *</label>
                            <input
                                type="text"
                                className="erp-input"
                                required
                                disabled={readOnly}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Support Auditor"
                                style={{ width: '100%' }}
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Description</label>
                            <input
                                type="text"
                                className="erp-input"
                                disabled={readOnly}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Short scope summary"
                                style={{ width: '100%' }}
                            />
                        </div>
                    </div>

                    {/* Permission Matrix */}
                    <div style={{ border: '1px solid var(--border-color)', borderRadius: 6, overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                            <thead>
                                <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-color)' }}>
                                    <th style={{ textAlign: 'left', padding: '9px 12px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)' }}>MODULE</th>
                                    <th style={{ textAlign: 'center', padding: '9px 8px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', width: 72 }}>VIEW</th>
                                    <th style={{ textAlign: 'center', padding: '9px 8px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', width: 72 }}>ADD</th>
                                    <th style={{ textAlign: 'center', padding: '9px 8px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', width: 72 }}>EDIT</th>
                                    <th style={{ textAlign: 'center', padding: '9px 8px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', width: 72 }}>DELETE</th>
                                </tr>
                            </thead>
                            <tbody>
                                {PORTAL_MODULES.map((m, idx) => (
                                    <tr key={m.key} style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--border-color)' }}>
                                        <td style={{ padding: '10px 12px' }}>
                                            <div style={{ fontWeight: 600, fontSize: 13 }}>{m.label}</div>
                                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{m.desc}</div>
                                        </td>
                                        {['view', 'add', 'edit', 'delete'].map(act => {
                                            const supported = m.actions.includes(act);
                                            const checked = isSystem ? supported : Boolean(permissions[m.key]?.[act]);
                                            return (
                                                <td key={act} style={{ textAlign: 'center', padding: '10px 8px' }}>
                                                    {supported ? (
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            disabled={readOnly}
                                                            onChange={() => togglePerm(m.key, act)}
                                                            style={{ width: 16, height: 16, accentColor: '#0e7490', cursor: readOnly ? 'not-allowed' : 'pointer' }}
                                                        />
                                                    ) : (
                                                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>
                                                    )}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Inline Delete Confirm */}
                    {isEdit && confirmDelete && !deleteLocked && (
                        <div style={{
                            padding: 12, borderRadius: 6,
                            background: 'rgba(220,53,69,0.08)', border: '1px solid rgba(220,53,69,0.35)',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10
                        }}>
                            <div style={{ fontSize: 12.5, color: '#dc3545' }}>
                                Delete custom role <strong>{role.name}</strong>? This cannot be undone.
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                                <button type="button" className="erp-btn" onClick={() => setConfirmDelete(false)} disabled={busy}>
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="erp-btn"
                                    disabled={busy}
                                    onClick={() => onDelete(role.id)}
                                    style={{ background: '#dc3545', color: '#fff', borderColor: '#dc3545' }}
                                >
                                    {busy ? 'Deleting...' : 'Confirm Delete'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div style={{
                    padding: '12px 18px', borderTop: '1px solid var(--border-color)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    background: 'var(--bg-subtle)'
                }}>
                    <div>
                        {isEdit && (
                            deleteLocked ? (
                                <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                    <Lock size={13} />
                                    {isSystem
                                        ? 'Protected system role'
                                        : assignedUsers > 0
                                            ? `Assigned to ${assignedUsers} operator${assignedUsers === 1 ? '' : 's'} — reassign before deleting`
                                            : 'Delete not permitted'}
                                </span>
                            ) : (
                                !confirmDelete && (
                                    <button
                                        type="button"
                                        className="erp-btn"
                                        onClick={() => setConfirmDelete(true)}
                                        style={{ color: '#dc3545', borderColor: 'rgba(220,53,69,0.4)' }}
                                    >
                                        <Trash2 size={13} /> Delete Role
                                    </button>
                                )
                            )
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="erp-btn" onClick={onClose} disabled={busy}>
                            {readOnly ? 'Close' : 'Cancel'}
                        </button>
                        {!readOnly && (
                            <button
                                type="submit"
                                className="erp-btn erp-btn-primary"
                                disabled={busy || !name.trim()}
                            >
                                {busy ? 'Saving...' : (isEdit ? 'Save Role' : 'Create Role')}
                            </button>
                        )}
                    </div>
                </div>
            </form>
        </div>
    );
};

export default SuperAdminRoleModal;
