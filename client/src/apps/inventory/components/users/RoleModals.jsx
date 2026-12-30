import React, { useState, useEffect } from 'react';
import { X, Shield, Lock, Copy, Edit2, Trash2, ChevronDown, ChevronRight, Users } from 'lucide-react';
import { MODULE_TABS } from '../../../../utils/authUtils';
import {
    ERP_MODULES,
    isAdminRoleName,
    parseRolePermissions,
    buildEmptyPermissions,
    ROLE_PRESETS
} from './rbacConfig';

/* ───────────────────────────────────────────────────────────────────────────
   3. ROLE 360° DETAIL OVERLAY
   ─────────────────────────────────────────────────────────────────────────── */
export const RoleDetailModal = ({
    roleObj,
    assignedUsers = [],
    callerIsAdmin,
    onClose,
    onJumpToUser,
    onClone,
    onEdit,
    onDelete
}) => {
    const [confirmDel, setConfirmDel] = useState(false);
    useEffect(() => { setConfirmDel(false); }, [roleObj?.roleId]);
    if (!roleObj) return null;

    const isAdmin = isAdminRoleName(roleObj.role);
    const perms = parseRolePermissions(roleObj.permissions);
    const deleteLockReason = isAdmin
        ? 'System Admin role is protected and cannot be deleted.'
        : assignedUsers.length > 0
            ? `Cannot delete while ${assignedUsers.length} user(s) are assigned. Reassign them first.`
            : null;

    return (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw', maxWidth: 800, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                        <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="erp-id-accent">ROLE-{roleObj.roleId}</span>
                            {isAdmin && <span style={{ color: '#d97706', fontWeight: 700 }}>· System Protected</span>}
                        </div>
                        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Shield size={18} style={{ color: 'var(--erp-accent-dk)' }} /> {roleObj.role}
                        </h3>
                        <div style={{ fontSize: 12.5, color: 'var(--erp-muted)', marginTop: 2 }}>
                            {roleObj.description || (isAdmin ? 'Unrestricted system administrator access across all modules.' : 'Custom RBAC access profile')}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
                    {/* Assigned Users */}
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--erp-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Users size={13} /> Assigned Operators ({assignedUsers.length})
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
                        {assignedUsers.length === 0 ? (
                            <span style={{ fontSize: 12.5, color: 'var(--erp-muted)' }}>No users currently assigned to this role.</span>
                        ) : assignedUsers.map(u => (
                            <button
                                key={u.id}
                                type="button"
                                className="erp-btn"
                                style={{ fontSize: 12, padding: '5px 10px' }}
                                onClick={() => onJumpToUser(u)}
                            >
                                <strong>{u.firstName} {u.lastName}</strong>
                                <span style={{ color: 'var(--erp-muted)' }}>@{u.username}</span>
                                {!u.isActive && <span style={{ color: 'var(--erp-danger)', fontWeight: 700 }}>(Suspended)</span>}
                            </button>
                        ))}
                    </div>

                    {/* Read-Only Permission Matrix */}
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--erp-muted)', marginBottom: 8 }}>
                        Module &amp; Sub-Tab Permission Matrix
                    </div>
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 14 }}>
                        <table className="table table-sm mb-0" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', color: 'var(--erp-muted)', fontSize: 11 }}>
                                <tr>
                                    <th style={{ padding: '8px 12px' }}>Module</th>
                                    <th style={{ padding: '8px 8px' }} className="text-center">View</th>
                                    <th style={{ padding: '8px 8px' }} className="text-center">Add</th>
                                    <th style={{ padding: '8px 8px' }} className="text-center">Edit</th>
                                    <th style={{ padding: '8px 8px' }} className="text-center">Delete</th>
                                    <th style={{ padding: '8px 12px' }}>Allowed Sub-Tabs</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ERP_MODULES.map(m => {
                                    const mp = isAdmin ? { view: true, add: true, edit: true, delete: true } : (perms[m.key] || {});
                                    const modTabs = MODULE_TABS[m.key];
                                    let tabTxt = '—';
                                    if (mp.view && modTabs) {
                                        if (isAdmin || !Array.isArray(mp.tabs)) tabTxt = `All (${modTabs.length})`;
                                        else tabTxt = mp.tabs.length > 0
                                            ? modTabs.filter(t => mp.tabs.includes(t.id)).map(t => t.label).join(', ')
                                            : 'None';
                                    }
                                    return (
                                        <tr key={m.key} style={{ borderTop: '1px solid var(--erp-border)', opacity: mp.view ? 1 : 0.55 }}>
                                            <td style={{ padding: '7px 12px', fontWeight: 600 }}>{m.label}</td>
                                            {['view', 'add', 'edit', 'delete'].map(act => (
                                                <td key={act} style={{ padding: '7px 8px', fontWeight: 700, color: mp[act] ? '#16a34a' : 'var(--erp-muted)' }} className="text-center">
                                                    {mp[act] ? '✓' : '—'}
                                                </td>
                                            ))}
                                            <td style={{ padding: '7px 12px', fontSize: 11.5, color: 'var(--erp-muted)' }}>{tabTxt}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {deleteLockReason && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 8, background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)', fontSize: 12 }}>
                            <Lock size={14} style={{ color: '#d97706', flexShrink: 0 }} />
                            <span>{deleteLockReason}</span>
                        </div>
                    )}
                </div>

                <div style={{ padding: '12px 22px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                        {callerIsAdmin && !deleteLockReason && (
                            confirmDel ? (
                                <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete(roleObj.roleId)}>Confirm Delete</button>
                                    <button type="button" className="erp-btn" onClick={() => setConfirmDel(false)}>Cancel</button>
                                </div>
                            ) : (
                                <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDel(true)}>
                                    <Trash2 size={14} /> Delete Role
                                </button>
                            )
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Close</button>
                        {callerIsAdmin && (
                            <button type="button" className="erp-btn" onClick={() => onClone(roleObj)}>
                                <Copy size={14} /> Clone as New Role
                            </button>
                        )}
                        {callerIsAdmin && !isAdmin && (
                            <button type="button" className="erp-btn active" onClick={() => onEdit(roleObj)}>
                                <Edit2 size={14} /> Edit Permissions
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   4. CREATE / EDIT / CLONE ROLE MODAL (Interactive Module & Sub-Tab Matrix)
   ─────────────────────────────────────────────────────────────────────────── */
export const RoleFormModal = ({
    isOpen,
    editRole,
    cloneSource,
    saving,
    errorMsg = '',
    onClose,
    onSave
}) => {
    const [roleName, setRoleName] = useState('');
    const [description, setDescription] = useState('');
    const [perms, setPerms] = useState(() => buildEmptyPermissions());
    const [expanded, setExpanded] = useState({});

    useEffect(() => {
        if (isOpen) {
            setExpanded({});
            if (editRole) {
                setRoleName(editRole.role || '');
                setDescription(editRole.description || '');
                setPerms({ ...buildEmptyPermissions(), ...parseRolePermissions(editRole.permissions) });
            } else if (cloneSource) {
                setRoleName(`${cloneSource.role} Copy`);
                setDescription(cloneSource.description || '');
                const src = isAdminRoleName(cloneSource.role)
                    ? Object.fromEntries(ERP_MODULES.map(m => [m.key, { view: true, add: true, edit: true, delete: true }]))
                    : parseRolePermissions(cloneSource.permissions);
                setPerms({ ...buildEmptyPermissions(), ...src });
            } else {
                setRoleName('');
                setDescription('');
                setPerms(buildEmptyPermissions());
            }
        }
    }, [isOpen, editRole, cloneSource]);

    if (!isOpen) return null;

    const isEditing = Boolean(editRole?.roleId);

    const toggleAction = (modKey, action) => {
        setPerms(prev => {
            const cur = prev[modKey] || { view: false, add: false, edit: false, delete: false };
            const nextVal = !cur[action];
            let next = { ...cur, [action]: nextVal };

            if (action === 'view' && !nextVal) {
                next = { view: false, add: false, edit: false, delete: false };
            } else if (action !== 'view' && nextVal) {
                next.view = true;
            }
            return { ...prev, [modKey]: next };
        });
    };

    const toggleModuleAll = (modKey) => {
        setPerms(prev => {
            const cur = prev[modKey] || {};
            const allOn = cur.view && cur.add && cur.edit && cur.delete;
            return {
                ...prev,
                [modKey]: allOn
                    ? { view: false, add: false, edit: false, delete: false }
                    : { view: true, add: true, edit: true, delete: true }
            };
        });
    };

    const toggleSubTab = (modKey, tabId) => {
        const allTabIds = (MODULE_TABS[modKey] || []).map(t => t.id);
        setPerms(prev => {
            const cur = prev[modKey] || { view: true, add: false, edit: false, delete: false };
            const currentTabs = Array.isArray(cur.tabs) ? cur.tabs : allTabIds;
            const nextTabs = currentTabs.includes(tabId)
                ? currentTabs.filter(t => t !== tabId)
                : [...currentTabs, tabId];
            const cleaned = nextTabs.length === allTabIds.length ? undefined : nextTabs;
            const nextMod = { ...cur, view: true };
            if (cleaned === undefined) delete nextMod.tabs;
            else nextMod.tabs = cleaned;
            return { ...prev, [modKey]: nextMod };
        });
    };

    const applyPreset = (presetPerms) => {
        setPerms(JSON.parse(JSON.stringify(presetPerms)));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!roleName.trim()) return;
        onSave({
            roleId: editRole?.roleId || null,
            role: roleName.trim(),
            description: description.trim(),
            permissions: perms
        });
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw', maxWidth: 860, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                        {isEditing ? `Edit Role · ${editRole.role}` : cloneSource ? `Clone Role · ${cloneSource.role}` : 'Create Access Role'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: 12, marginBottom: 14 }}>
                        <div>
                            <label className="erp-field-label">Role Name *</label>
                            <input className="erp-input w-100" required value={roleName} onChange={e => setRoleName(e.target.value)} placeholder="e.g. Sales Supervisor" />
                        </div>
                        <div>
                            <label className="erp-field-label">Description</label>
                            <input className="erp-input w-100" value={description} onChange={e => setDescription(e.target.value)} placeholder="Short description of responsibilities" />
                        </div>
                    </div>

                    {/* 1-Click Preset Templates */}
                    <div style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--erp-muted)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            1-Click Preset Templates
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {ROLE_PRESETS.map(p => (
                                <button key={p.id} type="button" className="erp-btn" style={{ fontSize: 11.5, padding: '4px 10px' }} onClick={() => applyPreset(p.permissions)}>
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Interactive Module & Sub-Tab Matrix */}
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden' }}>
                        <table className="table table-sm mb-0" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', color: 'var(--erp-muted)', fontSize: 11 }}>
                                <tr>
                                    <th style={{ padding: '9px 12px' }}>Module</th>
                                    <th style={{ padding: '9px 8px' }} className="text-center">View</th>
                                    <th style={{ padding: '9px 8px' }} className="text-center">Add</th>
                                    <th style={{ padding: '9px 8px' }} className="text-center">Edit</th>
                                    <th style={{ padding: '9px 8px' }} className="text-center">Delete</th>
                                    <th style={{ padding: '9px 10px' }} className="text-center">All</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ERP_MODULES.map(m => {
                                    const mp = perms[m.key] || { view: false, add: false, edit: false, delete: false };
                                    const modTabs = MODULE_TABS[m.key] || [];
                                    const isOpenRow = Boolean(expanded[m.key]);
                                    const allOn = mp.view && mp.add && mp.edit && mp.delete;
                                    const activeTabIds = Array.isArray(mp.tabs) ? mp.tabs : modTabs.map(t => t.id);

                                    return (
                                        <React.Fragment key={m.key}>
                                            <tr style={{ borderTop: '1px solid var(--erp-border)' }}>
                                                <td style={{ padding: '8px 12px', fontWeight: 600 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                                        {modTabs.length > 0 ? (
                                                            <button
                                                                type="button"
                                                                disabled={!mp.view}
                                                                onClick={() => setExpanded(e => ({ ...e, [m.key]: !e[m.key] }))}
                                                                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--erp-muted)', cursor: mp.view ? 'pointer' : 'not-allowed', opacity: mp.view ? 1 : 0.35 }}
                                                            >
                                                                {isOpenRow ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                            </button>
                                                        ) : <span style={{ width: 14 }} />}
                                                        <span>{m.label}</span>
                                                        {modTabs.length > 0 && mp.view && (
                                                            <span style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>
                                                                ({activeTabIds.length}/{modTabs.length} tabs)
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                {['view', 'add', 'edit', 'delete'].map(act => (
                                                    <td key={act} style={{ padding: '8px 8px' }} className="text-center">
                                                        <input type="checkbox" checked={Boolean(mp[act])} onChange={() => toggleAction(m.key, act)} style={{ cursor: 'pointer' }} />
                                                    </td>
                                                ))}
                                                <td style={{ padding: '8px 10px' }} className="text-center">
                                                    <button type="button" className="erp-btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => toggleModuleAll(m.key)}>
                                                        {allOn ? 'None' : 'All'}
                                                    </button>
                                                </td>
                                            </tr>
                                            {modTabs.length > 0 && mp.view && isOpenRow && (
                                                <tr style={{ background: 'var(--erp-card-alt)' }}>
                                                    <td colSpan={6} style={{ padding: '8px 14px 10px 34px' }}>
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                                                            {modTabs.map(tb => (
                                                                <label key={tb.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={activeTabIds.includes(tb.id)}
                                                                        onChange={() => toggleSubTab(m.key, tb.id)}
                                                                    />
                                                                    <span>{tb.label}</span>
                                                                </label>
                                                            ))}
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

                    {errorMsg && (
                        <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 6, background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)', fontSize: 12, color: 'var(--erp-danger)' }}>
                            {errorMsg}
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                        <button type="submit" className="erp-btn active" disabled={saving || !roleName.trim()}>
                            {saving ? 'Saving...' : isEditing ? 'Save Role Permissions' : 'Create Role'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
