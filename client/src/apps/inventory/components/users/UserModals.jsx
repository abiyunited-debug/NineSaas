import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
    X, Shield, Mail, Phone, Calendar, KeyRound, Lock, Edit2, Trash2,
    UserCheck, UserX, Eye, EyeOff, AlertTriangle, CheckCircle, Circle
} from 'lucide-react';
import { MODULE_TABS } from '../../../../utils/authUtils';
import { formatERPDate } from '../../../../utils/calendarMode';
import API_URL from '../../config';
import { ERP_MODULES, isAdminRoleName, parseRolePermissions, PASSWORD_RULES } from './rbacConfig';
import MultiAppAccessPicker from '../../../../components/MultiAppAccessPicker';

const fmtDate = (d, calendarMode) => formatERPDate(d, calendarMode, 'Never');

/* ───────────────────────────────────────────────────────────────────────────
   1. USER 360° DETAIL OVERLAY
   ─────────────────────────────────────────────────────────────────────────── */
export const UserDetailModal = ({
    targetUser,
    roleObj,
    currentUser,
    activeAdminCount = 1,
    calendarMode = 'GC',
    canEdit,
    canDelete,
    onClose,
    onJumpToRole,
    onToggleStatus,
    onEdit,
    onDelete
}) => {
    const [audit, setAudit] = useState(null);
    const [loadingAudit, setLoadingAudit] = useState(false);
    const [confirmDel, setConfirmDel] = useState(false);

    useEffect(() => {
        setConfirmDel(false);
        if (!targetUser?.id) return;
        let cancelled = false;
        setLoadingAudit(true);
        axios.get(`${API_URL}/users/${targetUser.id}/audit-summary`)
            .then(res => { if (!cancelled) setAudit(res.data || null); })
            .catch(() => { if (!cancelled) setAudit(null); })
            .finally(() => { if (!cancelled) setLoadingAudit(false); });
        return () => { cancelled = true; };
    }, [targetUser?.id]);

    if (!targetUser) return null;

    const isSelf = Number(currentUser?.id) === Number(targetUser.id);
    const callerIsAdmin = isAdminRoleName(currentUser?.role);
    const targetIsAdmin = isAdminRoleName(targetUser.role);
    const isLastActiveAdmin = targetIsAdmin && targetUser.isActive && activeAdminCount <= 1;
    const blockedAdminTarget = targetIsAdmin && !callerIsAdmin;

    const suspendLockReason = isSelf
        ? 'Cannot suspend your own account.'
        : blockedAdminTarget
            ? 'Only a System Administrator can suspend an Admin account.'
            : isLastActiveAdmin
                ? 'Cannot suspend the last active System Administrator.'
                : null;

    const hasHistory = Number(audit?.total || 0) > 0;
    const deleteLockReason = isSelf
        ? 'Cannot delete your own account.'
        : blockedAdminTarget
            ? 'Only a System Administrator can delete an Admin account.'
            : isLastActiveAdmin
                ? 'Cannot delete the last active System Administrator.'
                : hasHistory
                    ? `Delete locked (${audit.total} linked historical records). Suspend the account instead to preserve audit history.`
                    : null;

    const perms = parseRolePermissions(roleObj?.permissions);

    return (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw', maxWidth: 780, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                {/* Header */}
                <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                        <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span className="erp-id-accent">USR-{targetUser.id}</span>
                            <span>·</span>
                            <span>@{targetUser.username}</span>
                            {isSelf && <span style={{ color: 'var(--erp-accent-dk)', fontWeight: 700 }}>· You</span>}
                            <span>·</span>
                            <span style={{ fontWeight: 700, color: targetUser.isActive ? '#16a34a' : 'var(--erp-danger)' }}>
                                {targetUser.isActive ? 'Active' : 'Suspended'}
                            </span>
                        </div>
                        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
                            {targetUser.firstName} {targetUser.lastName}
                        </h3>
                        <div style={{ fontSize: 12.5, color: 'var(--erp-muted)', marginTop: 3 }}>
                            Assigned Role:{' '}
                            <button
                                type="button"
                                onClick={() => roleObj && onJumpToRole(roleObj)}
                                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--erp-accent-dk)', fontWeight: 700, cursor: roleObj ? 'pointer' : 'default', textDecoration: roleObj ? 'underline' : 'none' }}
                            >
                                {targetUser.role || 'Unassigned'}
                            </button>
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
                    {/* Metadata Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, paddingBottom: 14, marginBottom: 16, borderBottom: '1px solid var(--erp-border)', fontSize: 12.5 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                            <Mail size={15} style={{ color: 'var(--erp-accent-dk)', marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Email</div>
                                <div style={{ fontWeight: 600 }}>{targetUser.email || '—'}</div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                            <Phone size={15} style={{ color: 'var(--erp-accent-dk)', marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Phone</div>
                                <div style={{ fontWeight: 600 }}>{targetUser.phone || '—'}</div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                            <Calendar size={15} style={{ color: 'var(--erp-accent-dk)', marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Created</div>
                                <div style={{ fontWeight: 600 }}>{fmtDate(targetUser.created_at, calendarMode)}</div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                            <Shield size={15} style={{ color: 'var(--erp-accent-dk)', marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Last Login</div>
                                <div style={{ fontWeight: 600 }}>{fmtDate(targetUser.lastLoginAt, calendarMode)}</div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                            <KeyRound size={15} style={{ color: 'var(--erp-accent-dk)', marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Password Updated</div>
                                <div style={{ fontWeight: 600 }}>{fmtDate(targetUser.lastPasswordChangedAt, calendarMode)}</div>
                            </div>
                        </div>
                    </div>

                    {/* Historical Audit Footprint */}
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--erp-muted)', marginBottom: 8 }}>
                        Historical Audit Footprint
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginBottom: 18 }} className="tabular-nums">
                        {[
                            { label: 'Sales / Orders', val: (audit?.salesCount || 0) + (audit?.salesOrdersCount || 0) },
                            { label: 'Purchases / Proformas', val: (audit?.purchasesCount || 0) + (audit?.proformasCount || 0) },
                            { label: 'Deliveries / Bank', val: (audit?.deliveriesCount || 0) + (audit?.bankEntriesCount || 0) },
                            { label: 'Assigned Customers', val: audit?.customersAssigned || 0 }
                        ].map(item => (
                            <div key={item.label} style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{item.label}</div>
                                <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>{loadingAudit ? '…' : item.val}</div>
                            </div>
                        ))}
                    </div>

                    {/* Effective Access Summary */}
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--erp-muted)', marginBottom: 8 }}>
                        Effective Access (Inherited from {targetUser.role || 'Role'})
                    </div>
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 14 }}>
                        <table className="table table-sm mb-0" style={{ fontSize: 12, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', color: 'var(--erp-muted)', fontSize: 11 }}>
                                <tr>
                                    <th style={{ padding: '7px 10px' }}>Module</th>
                                    <th style={{ padding: '7px 10px' }}>Capabilities</th>
                                    <th style={{ padding: '7px 10px' }}>Allowed Sub-Tabs</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ERP_MODULES.map(m => {
                                    const mp = targetIsAdmin ? { view: true, add: true, edit: true, delete: true } : (perms[m.key] || {});
                                    const caps = ['view', 'add', 'edit', 'delete'].filter(k => mp[k]).map(k => k[0].toUpperCase()).join(' · ') || 'No access';
                                    const modTabs = MODULE_TABS[m.key];
                                    let tabLabel = '—';
                                    if (mp.view && modTabs) {
                                        if (targetIsAdmin || !Array.isArray(mp.tabs)) tabLabel = `All (${modTabs.length})`;
                                        else tabLabel = mp.tabs.length > 0 ? `${mp.tabs.length}/${modTabs.length} tabs` : 'None';
                                    }
                                    return (
                                        <tr key={m.key} style={{ borderTop: '1px solid var(--erp-border)', opacity: mp.view ? 1 : 0.55 }}>
                                            <td style={{ padding: '7px 10px', fontWeight: 600 }}>{m.label}</td>
                                            <td style={{ padding: '7px 10px', fontWeight: 700, color: mp.view ? 'var(--erp-accent-dk)' : 'var(--erp-muted)' }} className="tabular-nums">{caps}</td>
                                            <td style={{ padding: '7px 10px', color: 'var(--erp-muted)' }}>{tabLabel}</td>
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

                {/* Footer */}
                <div style={{ padding: '12px 22px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        {canEdit && (
                            <button
                                type="button"
                                className="erp-btn"
                                disabled={Boolean(suspendLockReason)}
                                title={suspendLockReason || ''}
                                style={{ color: targetUser.isActive ? '#d97706' : '#16a34a', opacity: suspendLockReason ? 0.5 : 1 }}
                                onClick={() => onToggleStatus(targetUser.id, !targetUser.isActive)}
                            >
                                {targetUser.isActive ? <><UserX size={14} /> Suspend Account</> : <><UserCheck size={14} /> Reactivate Account</>}
                            </button>
                        )}
                        {canDelete && !deleteLockReason && (
                            confirmDel ? (
                                <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete(targetUser.id)}>Confirm Delete</button>
                                    <button type="button" className="erp-btn" onClick={() => setConfirmDel(false)}>Cancel</button>
                                </div>
                            ) : (
                                <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDel(true)}>
                                    <Trash2 size={14} /> Delete User
                                </button>
                            )
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Close</button>
                        {canEdit && !blockedAdminTarget && (
                            <button type="button" className="erp-btn active" onClick={() => onEdit(targetUser)}>
                                <Edit2 size={14} /> Edit User / Reset Password
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   2. CREATE / EDIT USER MODAL (Never defaults to Admin + Live Password Checklist)
   ─────────────────────────────────────────────────────────────────────────── */
export const UserFormModal = ({
    isOpen,
    editUser,
    roles = [],
    currentUser,
    activeAdminCount = 1,
    saving,
    errorMsg = '',
    onClose,
    onSave
}) => {
    const [form, setForm] = useState({
        id: null, firstName: '', lastName: '', username: '', email: '', phone: '',
        roleId: '', password: '', confirmPassword: '', isActive: true
    });
    const [appAccess, setAppAccess] = useState([]);
    const [showPwd, setShowPwd] = useState(false);
    const [showConfirmPwd, setShowConfirmPwd] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setShowPwd(false);
            setShowConfirmPwd(false);
            setAppAccess([]);
            if (editUser) {
                setForm({
                    id: editUser.id,
                    firstName: editUser.firstName || '',
                    lastName: editUser.lastName || '',
                    username: editUser.username || '',
                    email: editUser.email || '',
                    phone: editUser.phone || '',
                    roleId: editUser.roleId ? String(editUser.roleId) : '',
                    password: '',
                    confirmPassword: '',
                    isActive: editUser.isActive !== false
                });
            } else {
                // CRITICAL SAFETY: New user starts with roleId = '' ("Select a role...") — NEVER defaults to Admin
                setForm({
                    id: null, firstName: '', lastName: '', username: '', email: '', phone: '',
                    roleId: '', password: '', confirmPassword: '', isActive: true
                });
            }
        }
    }, [isOpen, editUser]);

    if (!isOpen) return null;

    const isEditing = Boolean(form.id);
    const callerIsAdmin = isAdminRoleName(currentUser?.role);
    const isSelf = isEditing && Number(currentUser?.id) === Number(form.id);
    const editingWasAdmin = isEditing && isAdminRoleName(editUser?.role);
    const isLastActiveAdmin = editingWasAdmin && editUser?.isActive && activeAdminCount <= 1;

    const selectedRoleObj = roles.find(r => String(r.roleId) === String(form.roleId));
    const selectedIsAdmin = isAdminRoleName(selectedRoleObj?.role);

    const pwdRequired = !isEditing;
    const pwdProvided = form.password.length > 0;
    const pwdValid = (!pwdRequired && !pwdProvided) || PASSWORD_RULES.every(r => r.test(form.password));
    const confirmMatches = (!pwdRequired && !pwdProvided) || form.password === form.confirmPassword;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!form.roleId || !pwdValid || !confirmMatches) return;
        const { confirmPassword, ...payload } = form;
        if (appAccess.length > 0) payload.appAccess = appAccess;
        onSave(payload);
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 600, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                        {isEditing ? `Edit User · ${editUser.firstName} ${editUser.lastName}` : 'Create New User'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: 20, overflowY: 'auto' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label className="erp-field-label">First Name *</label>
                            <input className="erp-input w-100" required value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Last Name *</label>
                            <input className="erp-input w-100" required value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Username *</label>
                            <input className="erp-input w-100" required value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} placeholder="e.g. abebe.k" />
                        </div>
                        <div>
                            <label className="erp-field-label">Role *</label>
                            <select
                                className="erp-select w-100"
                                required
                                disabled={isLastActiveAdmin}
                                value={form.roleId}
                                onChange={e => setForm(f => ({ ...f, roleId: e.target.value }))}
                            >
                                <option value="">Select a role…</option>
                                {roles.map(r => {
                                    const rIsAdmin = isAdminRoleName(r.role);
                                    if (rIsAdmin && !callerIsAdmin) return null;
                                    return (
                                        <option key={r.roleId} value={String(r.roleId)}>
                                            {r.role}{rIsAdmin ? ' (Full System Access)' : ''}
                                        </option>
                                    );
                                })}
                            </select>
                        </div>
                        <div>
                            <label className="erp-field-label">Email</label>
                            <input type="email" className="erp-input w-100" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="name@company.com" />
                        </div>
                        <div>
                            <label className="erp-field-label">Phone</label>
                            <input className="erp-input w-100" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="09XX XXX XXX" />
                        </div>
                    </div>

                    {selectedIsAdmin && (
                        <div style={{ marginTop: 12, padding: '9px 12px', borderRadius: 6, background: 'rgba(217,119,6,0.12)', border: '1px solid rgba(217,119,6,0.4)', fontSize: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
                            <AlertTriangle size={15} style={{ color: '#d97706', flexShrink: 0 }} />
                            <span><strong>Elevated Privilege Warning:</strong> Admin role grants unrestricted access to all modules, settings, and user management.</span>
                        </div>
                    )}

                    {/* Active / Suspended Toggle */}
                    <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', borderRadius: 8, background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)' }}>
                        <div>
                            <div style={{ fontSize: 12.5, fontWeight: 700 }}>Account Status</div>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>
                                {isSelf ? 'Locked: cannot suspend yourself.' : isLastActiveAdmin ? 'Locked: last active System Administrator.' : 'Suspended users are immediately logged out.'}
                            </div>
                        </div>
                        <div className="erp-seg-group">
                            <button type="button" disabled={isSelf || isLastActiveAdmin} className={`erp-seg-btn ${form.isActive ? 'active' : ''}`} onClick={() => setForm(f => ({ ...f, isActive: true }))}>Active</button>
                            <button type="button" disabled={isSelf || isLastActiveAdmin} className={`erp-seg-btn ${!form.isActive ? 'active' : ''}`} onClick={() => setForm(f => ({ ...f, isActive: false }))}>Suspended</button>
                        </div>
                    </div>

                    {/* Password + Confirm Password + Live 5-Rule Checklist */}
                    <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label className="erp-field-label">
                                {isEditing ? 'Reset Password (Optional)' : 'Password *'}
                            </label>
                            <div style={{ position: 'relative' }}>
                                <input
                                    type={showPwd ? 'text' : 'password'}
                                    className="erp-input w-100"
                                    required={pwdRequired}
                                    value={form.password}
                                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                                    placeholder={isEditing ? 'Leave blank to keep' : 'Enter strong password'}
                                    style={{ paddingRight: 38 }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPwd(v => !v)}
                                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer', padding: 4 }}
                                >
                                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="erp-field-label">
                                Confirm Password {(pwdRequired || pwdProvided) ? '*' : ''}
                            </label>
                            <div style={{ position: 'relative' }}>
                                <input
                                    type={showConfirmPwd ? 'text' : 'password'}
                                    className="erp-input w-100"
                                    required={pwdRequired || pwdProvided}
                                    value={form.confirmPassword}
                                    onChange={e => setForm(f => ({ ...f, confirmPassword: e.target.value }))}
                                    placeholder="Re-enter password"
                                    style={{ paddingRight: 38 }}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirmPwd(v => !v)}
                                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer', padding: 4 }}
                                >
                                    {showConfirmPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>
                    </div>

                    {(pwdRequired || pwdProvided) && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginTop: 8, fontSize: 11.5 }}>
                            {PASSWORD_RULES.map(rule => {
                                const ok = rule.test(form.password);
                                return (
                                    <div key={rule.id} style={{ display: 'flex', alignItems: 'center', gap: 5, color: ok ? '#16a34a' : 'var(--erp-muted)' }}>
                                        {ok ? <CheckCircle size={12} /> : <Circle size={12} />}
                                        <span>{rule.label}</span>
                                    </div>
                                );
                            })}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: form.confirmPassword.length > 0 ? (confirmMatches ? '#16a34a' : 'var(--erp-danger)') : 'var(--erp-muted)' }}>
                                {form.confirmPassword.length > 0 && confirmMatches ? <CheckCircle size={12} /> : <Circle size={12} />}
                                <span>{form.confirmPassword.length > 0 && !confirmMatches ? 'Passwords do not match' : 'Passwords match'}</span>
                            </div>
                        </div>
                    )}

                    <MultiAppAccessPicker currentApp="inventory" value={appAccess} onChange={setAppAccess} />

                    {errorMsg && (
                        <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 6, background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)', fontSize: 12, color: 'var(--erp-danger)' }}>
                            {errorMsg}
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                        <button type="submit" className="erp-btn active" disabled={saving || !form.roleId || !pwdValid || !confirmMatches}>
                            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create User'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
