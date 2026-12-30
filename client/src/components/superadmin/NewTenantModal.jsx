import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Eye, EyeOff, CheckCircle, Circle } from 'lucide-react';
import API_URL from '../../config';

const PASSWORD_RULES = [
    { id: 'len', label: '8+ characters', test: (p) => (p || '').length >= 8 },
    { id: 'upper', label: 'Uppercase (A-Z)', test: (p) => /[A-Z]/.test(p || '') },
    { id: 'lower', label: 'Lowercase (a-z)', test: (p) => /[a-z]/.test(p || '') },
    { id: 'num', label: 'Number (0-9)', test: (p) => /\d/.test(p || '') },
    { id: 'sym', label: 'Special char', test: (p) => /[^A-Za-z0-9]/.test(p || '') }
];

const NewTenantModal = ({ isOpen, apps = [], saving, errorMsg = '', onClose, onCreate }) => {
    const [form, setForm] = useState({
        enabled_apps: ['inventory'],
        company_name: '',
        subdomain: '',
        owner_name: '',
        owner_email: '',
        owner_phone: '',
        admin_username: 'admin',
        admin_password: '',
        confirm_password: '',
        plan: 'Starter',
        license_expires_at: '',
        provisionNow: true
    });
    const [subCheck, setSubCheck] = useState({ state: 'idle', message: '' });
    const [showPwd, setShowPwd] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setForm({
                enabled_apps: ['inventory'],
                company_name: '',
                subdomain: '',
                owner_name: '',
                owner_email: '',
                owner_phone: '',
                admin_username: 'admin',
                admin_password: '',
                confirm_password: '',
                plan: 'Starter',
                license_expires_at: '',
                provisionNow: true
            });
            setSubCheck({ state: 'idle', message: '' });
            setShowPwd(false);
        }
    }, [isOpen]);

    useEffect(() => {
        const sub = form.subdomain.trim().toLowerCase();
        if (!isOpen || sub.length < 3) {
            setSubCheck({ state: 'idle', message: '' });
            return;
        }
        const timer = setTimeout(async () => {
            try {
                const res = await axios.get(`${API_URL}/saas/check-subdomain/${encodeURIComponent(sub)}`);
                if (res.data?.available) {
                    setSubCheck({ state: 'ok', message: `Available (${res.data.fullDomain})` });
                } else {
                    setSubCheck({ state: 'bad', message: res.data?.reason || 'Subdomain unavailable' });
                }
            } catch (_) {
                setSubCheck({ state: 'idle', message: '' });
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [form.subdomain, isOpen]);

    if (!isOpen) return null;

    const toggleApp = (appId) => {
        setForm(prev => {
            const exists = prev.enabled_apps.includes(appId);
            if (exists && prev.enabled_apps.length === 1) return prev;
            return {
                ...prev,
                enabled_apps: exists ? prev.enabled_apps.filter(a => a !== appId) : [...prev.enabled_apps, appId]
            };
        });
    };

    const pwdStrong = PASSWORD_RULES.every(r => r.test(form.admin_password));
    const pwdMatches = form.admin_password === form.confirm_password;
    const canSubmit = form.company_name.trim() && form.subdomain.trim().length >= 3 && subCheck.state !== 'bad' && form.owner_name.trim() && form.owner_email.trim() && pwdStrong && pwdMatches;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!canSubmit) return;
        const { confirm_password, ...payload } = form;
        onCreate({ ...payload, app_type: payload.enabled_apps[0] });
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw', maxWidth: 680, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>Create Company Workspace</h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={handleSubmit} style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
                    {/* Multi-App Card Selector */}
                    <div style={{ marginBottom: 14 }}>
                        <label className="erp-field-label">Enabled SaaS Applications (First selected is Primary) *</label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                            {apps.map(app => {
                                const selected = form.enabled_apps.includes(app.id);
                                const isPrimary = form.enabled_apps[0] === app.id;
                                return (
                                    <button
                                        key={app.id}
                                        type="button"
                                        onClick={() => toggleApp(app.id)}
                                        style={{
                                            padding: '10px 12px', borderRadius: 8, textAlign: 'left', cursor: 'pointer',
                                            border: `1.5px solid ${selected ? '#46b0bc' : 'var(--erp-border)'}`,
                                            background: selected ? 'var(--erp-accent-tint)' : 'var(--erp-card-alt)',
                                            color: 'var(--erp-text)'
                                        }}
                                    >
                                        <div style={{ fontWeight: 700, fontSize: 13 }}>{app.shortName || app.name}</div>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{isPrimary ? 'Primary App' : selected ? 'Secondary App' : 'Click to add'}</div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                            <label className="erp-field-label">Company Name *</label>
                            <input className="erp-input w-100" required value={form.company_name} onChange={e => setForm(f => ({ ...f, company_name: e.target.value }))} placeholder="e.g. Abyssinia Trading PLC" />
                        </div>
                        <div>
                            <label className="erp-field-label">Subdomain *</label>
                            <input className="erp-input w-100" required value={form.subdomain} onChange={e => setForm(f => ({ ...f, subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))} placeholder="e.g. abyssinia" />
                            {subCheck.message && (
                                <div style={{ fontSize: 11, marginTop: 3, fontWeight: 600, color: subCheck.state === 'ok' ? '#16a34a' : 'var(--erp-danger)' }}>
                                    {subCheck.message}
                                </div>
                            )}
                        </div>
                        <div>
                            <label className="erp-field-label">Owner Name *</label>
                            <input className="erp-input w-100" required value={form.owner_name} onChange={e => setForm(f => ({ ...f, owner_name: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Owner Email *</label>
                            <input type="email" className="erp-input w-100" required value={form.owner_email} onChange={e => setForm(f => ({ ...f, owner_email: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Owner Phone</label>
                            <input className="erp-input w-100" value={form.owner_phone} onChange={e => setForm(f => ({ ...f, owner_phone: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Initial Admin Username *</label>
                            <input className="erp-input w-100" required value={form.admin_username} onChange={e => setForm(f => ({ ...f, admin_username: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Initial Admin Password *</label>
                            <div style={{ position: 'relative' }}>
                                <input type={showPwd ? 'text' : 'password'} className="erp-input w-100" required value={form.admin_password} onChange={e => setForm(f => ({ ...f, admin_password: e.target.value }))} style={{ paddingRight: 36 }} />
                                <button type="button" onClick={() => setShowPwd(v => !v)} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer' }}>
                                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label className="erp-field-label">Confirm Password *</label>
                            <input type={showPwd ? 'text' : 'password'} className="erp-input w-100" required value={form.confirm_password} onChange={e => setForm(f => ({ ...f, confirm_password: e.target.value }))} />
                        </div>
                        <div>
                            <label className="erp-field-label">Plan Tier</label>
                            <select className="erp-select w-100" value={form.plan} onChange={e => setForm(f => ({ ...f, plan: e.target.value }))}>
                                <option value="Starter">Starter</option>
                                <option value="Business">Business</option>
                                <option value="Enterprise">Enterprise</option>
                            </select>
                        </div>
                        <div>
                            <label className="erp-field-label">License Expiry (Optional)</label>
                            <input type="date" className="erp-input w-100" value={form.license_expires_at} onChange={e => setForm(f => ({ ...f, license_expires_at: e.target.value }))} />
                        </div>
                    </div>

                    {/* Password Strength Checklist */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 5, marginTop: 10, fontSize: 11.5 }}>
                        {PASSWORD_RULES.map(rule => {
                            const ok = rule.test(form.admin_password);
                            return (
                                <div key={rule.id} style={{ display: 'flex', alignItems: 'center', gap: 4, color: ok ? '#16a34a' : 'var(--erp-muted)' }}>
                                    {ok ? <CheckCircle size={12} /> : <Circle size={12} />} {rule.label}
                                </div>
                            );
                        })}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: form.confirm_password ? (pwdMatches ? '#16a34a' : 'var(--erp-danger)') : 'var(--erp-muted)' }}>
                            {form.confirm_password && pwdMatches ? <CheckCircle size={12} /> : <Circle size={12} />} Passwords match
                        </div>
                    </div>

                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.provisionNow} onChange={e => setForm(f => ({ ...f, provisionNow: e.target.checked }))} />
                        <span>Provision databases immediately (uncheck to queue all selected apps as Pending)</span>
                    </label>

                    {errorMsg && (
                        <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 6, background: 'rgba(220,53,69,0.1)', color: 'var(--erp-danger)', fontSize: 12 }}>
                            {errorMsg}
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                        <button type="submit" className="erp-btn active" disabled={saving || !canSubmit}>
                            {saving ? 'Creating...' : form.provisionNow ? 'Create & Provision' : 'Queue Pending Workspace'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default NewTenantModal;
