import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, CheckCircle, Circle, AlertTriangle, Lock, Trash2 } from 'lucide-react';

const PASSWORD_RULES = [
    { id: 'len', label: '8+ characters', test: (p) => (p || '').length >= 8 },
    { id: 'upper', label: 'Uppercase (A-Z)', test: (p) => /[A-Z]/.test(p || '') },
    { id: 'lower', label: 'Lowercase (a-z)', test: (p) => /[a-z]/.test(p || '') },
    { id: 'num', label: 'Number (0-9)', test: (p) => /\d/.test(p || '') },
    { id: 'sym', label: 'Special char', test: (p) => /[^A-Za-z0-9]/.test(p || '') }
];

const SuperAdminUserModal = ({
    isOpen,
    user = null,
    roles = [],
    currentAdmin = null,
    activeSystemAdminCount = 0,
    canEdit = false,
    canDelete = false,
    busy = false,
    errorMsg = '',
    onClose,
    onSave,
    onDelete
}) => {
    const isEdit = Boolean(user);
    const callerIsSystem = Boolean(currentAdmin?.is_system);
    const targetIsSystem = Boolean(user?.role_is_system || user?.is_system);
    const isSelf = isEdit && Number(user?.id) === Number(currentAdmin?.id);
    const isLastActiveSystemAdmin = isEdit && targetIsSystem && user?.status === 'active' && activeSystemAdminCount <= 1;
    const blockedBySystemBoundary = isEdit && targetIsSystem && !callerIsSystem;

    const [form, setForm] = useState({
        name: '',
        username: '',
        email: '',
        role_id: '',
        status: 'active',
        password: '',
        confirm_password: ''
    });
    const [showPwd, setShowPwd] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setForm({
                name: user?.name || user?.full_name || '',
                username: user?.username || '',
                email: user?.email || '',
                role_id: user?.role_id ? String(user.role_id) : '',
                status: user?.status || 'active',
                password: '',
                confirm_password: ''
            });
            setShowPwd(false);
            setConfirmDelete(false);
        }
    }, [isOpen, user]);

    if (!isOpen) return null;

    const selectedRole = roles.find(r => String(r.id) === String(form.role_id));
    const selectedIsSystem = Boolean(selectedRole?.is_system);

    const passwordProvided = form.password.length > 0 || form.confirm_password.length > 0;
    const passwordRequired = !isEdit;
    const rulesPass = PASSWORD_RULES.every(r => r.test(form.password));
    const passwordsMatch = form.password === form.confirm_password;
    const passwordValid = (!passwordRequired && !passwordProvided) || (rulesPass && passwordsMatch);

    const canSubmit =
        !busy &&
        !blockedBySystemBoundary &&
        (isEdit ? canEdit : true) &&
        form.name.trim().length >= 2 &&
        form.username.trim().length >= 3 &&
        Boolean(form.role_id) &&
        passwordValid;

    const statusToggleLocked = isSelf || isLastActiveSystemAdmin || blockedBySystemBoundary || (isEdit && !canEdit);
    const roleLocked = isLastActiveSystemAdmin || blockedBySystemBoundary || (isEdit && !canEdit);
    const deleteLocked = !isEdit || !canDelete || isSelf || isLastActiveSystemAdmin || blockedBySystemBoundary;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!canSubmit) return;
        const payload = {
            name: form.name.trim(),
            username: form.username.trim(),
            email: form.email.trim() || null,
            role_id: Number(form.role_id),
            status: form.status
        };
        if (form.password) payload.password = form.password;
        onSave(payload, user?.id || null);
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
                    width: '100%', maxWidth: 620, maxHeight: '92vh',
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
                            {isEdit ? `Portal Operator · ${user.username}` : 'New Portal Operator'}
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                            {isEdit ? (user.role_name || 'Assigned Role') : 'Explicit role assignment required'}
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

                    {blockedBySystemBoundary && (
                        <div style={{
                            padding: '10px 12px', borderRadius: 6,
                            background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)',
                            color: '#b45309', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8
                        }}>
                            <Lock size={15} />
                            Only a System Super Admin can modify or delete a System Super Admin operator.
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Full Name *</label>
                            <input
                                type="text"
                                className="erp-input"
                                required
                                value={form.name}
                                disabled={blockedBySystemBoundary || (isEdit && !canEdit)}
                                onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))}
                                placeholder="e.g. Selamawit Tadesse"
                                style={{ width: '100%' }}
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Username *</label>
                            <input
                                type="text"
                                className="erp-input font-mono-num"
                                required
                                value={form.username}
                                disabled={blockedBySystemBoundary || (isEdit && !canEdit)}
                                onChange={(e) => setForm(f => ({ ...f, username: e.target.value }))}
                                placeholder="e.g. ops.admin"
                                style={{ width: '100%' }}
                            />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Email</label>
                            <input
                                type="email"
                                className="erp-input"
                                value={form.email}
                                disabled={blockedBySystemBoundary || (isEdit && !canEdit)}
                                onChange={(e) => setForm(f => ({ ...f, email: e.target.value }))}
                                placeholder="operator@company.com"
                                style={{ width: '100%' }}
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Portal Role *</label>
                            <select
                                className="erp-input"
                                required
                                value={form.role_id}
                                disabled={roleLocked}
                                onChange={(e) => setForm(f => ({ ...f, role_id: e.target.value }))}
                                style={{ width: '100%' }}
                            >
                                <option value="">-- Select Role --</option>
                                {roles.map(r => {
                                    const disallowSystem = Boolean(r.is_system) && !callerIsSystem;
                                    return (
                                        <option key={r.id} value={String(r.id)} disabled={disallowSystem}>
                                            {r.name}{r.is_system ? ' (System)' : ''}{disallowSystem ? ' — Restricted' : ''}
                                        </option>
                                    );
                                })}
                            </select>
                            {isLastActiveSystemAdmin && (
                                <div style={{ fontSize: 11, color: '#b45309', marginTop: 4 }}>
                                    Locked: last active System Super Admin.
                                </div>
                            )}
                        </div>
                    </div>

                    {selectedIsSystem && (
                        <div style={{
                            padding: '10px 12px', borderRadius: 6,
                            background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)',
                            color: '#b45309', fontSize: 12, display: 'flex', alignItems: 'flex-start', gap: 8
                        }}>
                            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                            <span>
                                <strong>Elevated Privilege:</strong> System Super Admin grants unrestricted access to all customer workspaces, databases, operators, roles, and audit logs.
                            </span>
                        </div>
                    )}

                    {isEdit && (
                        <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border-color)',
                            background: 'var(--bg-subtle)'
                        }}>
                            <div>
                                <div style={{ fontSize: 13, fontWeight: 600 }}>Account Status</div>
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                    {isSelf
                                        ? 'You cannot deactivate your own active session.'
                                        : isLastActiveSystemAdmin
                                            ? 'Cannot deactivate the last active System Super Admin.'
                                            : 'Deactivated operators are immediately logged out.'}
                                </div>
                            </div>
                            <div className="erp-seg-group">
                                <button
                                    type="button"
                                    disabled={statusToggleLocked}
                                    className={`erp-seg-btn ${form.status === 'active' ? 'active' : ''}`}
                                    onClick={() => setForm(f => ({ ...f, status: 'active' }))}
                                >
                                    Active
                                </button>
                                <button
                                    type="button"
                                    disabled={statusToggleLocked}
                                    className={`erp-seg-btn ${form.status === 'inactive' ? 'active' : ''}`}
                                    onClick={() => setForm(f => ({ ...f, status: 'inactive' }))}
                                >
                                    Inactive
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Password section */}
                    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                                {isEdit ? 'Reset Password (leave blank to keep current)' : 'Password *'}
                            </div>
                            <button
                                type="button"
                                className="erp-btn"
                                style={{ padding: '3px 8px', fontSize: 11.5 }}
                                onClick={() => setShowPwd(v => !v)}
                            >
                                {showPwd ? <EyeOff size={12} /> : <Eye size={12} />} {showPwd ? 'Hide' : 'Show'}
                            </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                                    {isEdit ? 'New Password' : 'Password *'}
                                </label>
                                <input
                                    type={showPwd ? 'text' : 'password'}
                                    className="erp-input"
                                    required={passwordRequired}
                                    disabled={blockedBySystemBoundary || (isEdit && !canEdit)}
                                    value={form.password}
                                    onChange={(e) => setForm(f => ({ ...f, password: e.target.value }))}
                                    placeholder={isEdit ? 'Optional new password' : 'Strong password'}
                                    style={{ width: '100%' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                                    Confirm Password {passwordRequired || passwordProvided ? '*' : ''}
                                </label>
                                <input
                                    type={showPwd ? 'text' : 'password'}
                                    className="erp-input"
                                    required={passwordRequired || passwordProvided}
                                    disabled={blockedBySystemBoundary || (isEdit && !canEdit)}
                                    value={form.confirm_password}
                                    onChange={(e) => setForm(f => ({ ...f, confirm_password: e.target.value }))}
                                    placeholder="Re-enter password"
                                    style={{ width: '100%' }}
                                />
                            </div>
                        </div>

                        {(passwordRequired || passwordProvided) && (
                            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                                {PASSWORD_RULES.map(r => {
                                    const ok = r.test(form.password);
                                    return (
                                        <span key={r.id} style={{
                                            display: 'inline-flex', alignItems: 'center', gap: 4,
                                            fontSize: 11.5, color: ok ? '#28a745' : 'var(--text-muted)'
                                        }}>
                                            {ok ? <CheckCircle size={12} /> : <Circle size={12} />} {r.label}
                                        </span>
                                    );
                                })}
                                <span style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 4,
                                    fontSize: 11.5,
                                    color: form.confirm_password && passwordsMatch ? '#28a745' : (form.confirm_password ? '#dc3545' : 'var(--text-muted)')
                                }}>
                                    {form.confirm_password && passwordsMatch ? <CheckCircle size={12} /> : <Circle size={12} />}
                                    {form.confirm_password && !passwordsMatch ? 'Passwords do not match' : 'Passwords match'}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Inline Delete Confirm */}
                    {isEdit && confirmDelete && !deleteLocked && (
                        <div style={{
                            padding: 12, borderRadius: 6,
                            background: 'rgba(220,53,69,0.08)', border: '1px solid rgba(220,53,69,0.35)',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10
                        }}>
                            <div style={{ fontSize: 12.5, color: '#dc3545' }}>
                                Permanently delete operator <strong>{user.username}</strong>? This cannot be undone.
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                                <button type="button" className="erp-btn" onClick={() => setConfirmDelete(false)} disabled={busy}>
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="erp-btn"
                                    disabled={busy}
                                    onClick={() => onDelete(user.id)}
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
                                    {isSelf
                                        ? 'Self-delete locked'
                                        : isLastActiveSystemAdmin
                                            ? 'Last System Admin locked'
                                            : blockedBySystemBoundary
                                                ? 'System Admin boundary'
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
                                        <Trash2 size={13} /> Delete Operator
                                    </button>
                                )
                            )
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="erp-btn" onClick={onClose} disabled={busy}>
                            Cancel
                        </button>
                        {(!isEdit || (canEdit && !blockedBySystemBoundary)) && (
                            <button
                                type="submit"
                                className="erp-btn erp-btn-primary"
                                disabled={!canSubmit}
                            >
                                {busy ? 'Saving...' : (isEdit ? 'Save Changes' : 'Create Operator')}
                            </button>
                        )}
                    </div>
                </div>
            </form>
        </div>
    );
};

export default SuperAdminUserModal;
