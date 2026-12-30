import React, { useState, useEffect } from 'react';
import {
    X, Database, CheckCircle, Power, Trash2, AlertTriangle, ExternalLink, Lock, Plus, Calendar
} from 'lucide-react';
import { getAppMeta } from '../../apps/registry';
import { formatSubdomainDisplay, getTenantUrl } from '../../utils/domainUtils';
import { formatERPDate } from '../../utils/calendarMode';

const TenantDetailModal = ({
    tenant,
    apps = [],
    calendarMode = 'GC',
    canEdit = false,
    canDelete = false,
    busy = false,
    onClose,
    onApprove,
    onSuspendToggle,
    onSaveLicense,
    onProvisionApp,
    onToggleApp,
    onDeleteTenant
}) => {
    const [plan, setPlan] = useState('Starter');
    const [expiresAt, setExpiresAt] = useState('');
    const [licenseNote, setLicenseNote] = useState('');
    const [showDeletePanel, setShowDeletePanel] = useState(false);
    const [dropDb, setDropDb] = useState(true);
    const [confirmSub, setConfirmSub] = useState('');

    useEffect(() => {
        if (tenant) {
            setPlan(tenant.plan || 'Starter');
            setExpiresAt(tenant.license_expires_at ? new Date(tenant.license_expires_at).toISOString().slice(0, 10) : '');
            setLicenseNote(tenant.license_note || '');
            setShowDeletePanel(false);
            setDropDb(true);
            setConfirmSub('');
        }
    }, [tenant]);

    if (!tenant) return null;

    const isPending = tenant.status === 'pending';
    const primaryAppKey = String(tenant.app_type || 'inventory').toLowerCase();
    const tenantAppsMap = new Map((tenant.tenant_apps || []).map(a => [String(a.app_type).toLowerCase(), a]));

    // All provisioned DBs (for delete summary)
    const provisionedDbs = Array.from(new Set([
        ...(tenant.db_name && !isPending ? [tenant.db_name] : []),
        ...(tenant.tenant_apps || []).filter(a => a.status !== 'pending' && a.db_name).map(a => a.db_name)
    ]));
    const queuedApps = (tenant.tenant_apps || []).filter(a => a.status === 'pending');

    const extendDays = (days) => {
        const base = expiresAt ? new Date(`${expiresAt}T00:00:00`) : new Date();
        const start = base.getTime() > Date.now() ? base : new Date();
        start.setDate(start.getDate() + days);
        setExpiresAt(start.toISOString().slice(0, 10));
    };

    const canConfirmDelete = confirmSub.trim().toLowerCase() === String(tenant.subdomain || '').trim().toLowerCase();

    return (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '96vw', maxWidth: 840, maxHeight: '92vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                {/* Header */}
                <div style={{ padding: '16px 22px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="tabular-nums">TEN-{tenant.id}</span>
                            <span>·</span>
                            <span>{formatSubdomainDisplay(tenant.subdomain)}</span>
                            <span>·</span>
                            <strong style={{ textTransform: 'uppercase', color: tenant.status === 'active' ? '#62c9d5' : '#fbbf24' }}>
                                {tenant.status}
                            </strong>
                        </div>
                        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#fff' }}>{tenant.company_name}</h3>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                            Owner: {tenant.owner_name} ({tenant.owner_email}){tenant.owner_phone ? ` · ${tenant.owner_phone}` : ''}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
                    {/* Pending Approval Banner */}
                    {isPending && (
                        <div style={{
                            display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12,
                            padding: '12px 14px', borderRadius: 8, marginBottom: 16,
                            background: 'rgba(217,119,6,0.12)', border: '1px solid rgba(217,119,6,0.4)'
                        }}>
                            <div style={{ fontSize: 12.5 }}>
                                <div style={{ fontWeight: 800, color: '#d97706' }}>Pending Approval &amp; Provisioning</div>
                                <div style={{ color: 'var(--erp-muted)', marginTop: 2 }}>
                                    Queued DBs:{' '}
                                    <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--erp-text)' }}>
                                        {queuedApps.length > 0 ? queuedApps.map(a => a.db_name).join(', ') : tenant.db_name}
                                    </span>
                                </div>
                            </div>
                            {canEdit && (
                                <button type="button" className="erp-btn active" disabled={busy} onClick={() => onApprove(tenant.id)}>
                                    <CheckCircle size={14} /> {busy ? 'Provisioning...' : 'Approve & Provision All Apps'}
                                </button>
                            )}
                        </div>
                    )}

                    {/* Multi-App Modules & Isolated Databases */}
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--erp-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Database size={13} /> Multi-App Modules &amp; Isolated Databases
                    </div>
                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 18 }}>
                        <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', color: 'var(--erp-muted)', fontSize: 11 }}>
                                <tr>
                                    <th style={{ padding: '8px 12px' }}>SaaS Module</th>
                                    <th style={{ padding: '8px 12px' }}>Database</th>
                                    <th style={{ padding: '8px 12px' }}>State</th>
                                    <th style={{ padding: '8px 12px' }} className="text-end">Control</th>
                                </tr>
                            </thead>
                            <tbody>
                                {apps.map(app => {
                                    const key = String(app.id).toLowerCase();
                                    const row = tenantAppsMap.get(key);
                                    const isPrimary = key === primaryAppKey;
                                    const state = row ? row.status : (isPrimary && !isPending ? 'active' : 'not_provisioned');
                                    const dbLabel = row?.db_name || (isPrimary ? tenant.db_name : '—');
                                    return (
                                        <tr key={app.id} style={{ borderTop: '1px solid var(--erp-border)' }}>
                                            <td style={{ padding: '8px 12px', fontWeight: 700 }}>
                                                {app.shortName || app.name}
                                                {isPrimary && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--erp-accent-dk)' }}>· Primary</span>}
                                            </td>
                                            <td style={{ padding: '8px 12px', fontSize: 12, color: 'var(--erp-muted)' }}>{dbLabel}</td>
                                            <td style={{ padding: '8px 12px', fontWeight: 700, color: state === 'active' ? '#16a34a' : state === 'pending' ? '#d97706' : 'var(--erp-muted)' }}>
                                                {state === 'not_provisioned' ? 'Not Provisioned' : state}
                                            </td>
                                            <td style={{ padding: '8px 12px' }} className="text-end">
                                                {isPrimary ? (
                                                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                        <Lock size={11} /> Primary
                                                    </span>
                                                ) : !canEdit || isPending ? (
                                                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>—</span>
                                                ) : state === 'not_provisioned' ? (
                                                    <button type="button" className="erp-btn" style={{ padding: '3px 9px', fontSize: 11.5 }} disabled={busy} onClick={() => onProvisionApp(tenant.id, key)}>
                                                        <Plus size={12} /> Provision &amp; Enable
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="erp-btn"
                                                        style={{ padding: '3px 9px', fontSize: 11.5, color: state === 'active' ? '#d97706' : '#16a34a' }}
                                                        disabled={busy}
                                                        onClick={() => onToggleApp(tenant.id, key, state === 'active' ? 'disabled' : 'active')}
                                                    >
                                                        {state === 'active' ? 'Disable' : 'Re-enable'}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Subscription Plan & License Expiry */}
                    <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--erp-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Calendar size={13} /> Subscription Plan &amp; License Expiry
                    </div>
                    <div className="erp-card" style={{ padding: 14, marginBottom: 18 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr', gap: 10, marginBottom: 10 }}>
                            <div>
                                <label className="erp-field-label">Plan Tier</label>
                                <select className="erp-select w-100" value={plan} onChange={e => setPlan(e.target.value)}>
                                    <option value="Starter">Starter</option>
                                    <option value="Business">Business</option>
                                    <option value="Enterprise">Enterprise</option>
                                </select>
                            </div>
                            <div>
                                <label className="erp-field-label">License Expires (Blank = Perpetual)</label>
                                <input type="date" className="erp-input w-100" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} />
                            </div>
                            <div>
                                <label className="erp-field-label">Billing / Audit Note</label>
                                <input className="erp-input w-100" value={licenseNote} onChange={e => setLicenseNote(e.target.value)} placeholder="e.g. Paid annual invoice #2026-41" />
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <button type="button" className="erp-btn" style={{ fontSize: 11.5, padding: '4px 9px' }} onClick={() => extendDays(30)}>+30d</button>
                                <button type="button" className="erp-btn" style={{ fontSize: 11.5, padding: '4px 9px' }} onClick={() => extendDays(90)}>+90d</button>
                                <button type="button" className="erp-btn" style={{ fontSize: 11.5, padding: '4px 9px' }} onClick={() => extendDays(365)}>+1 Year</button>
                                <button type="button" className="erp-btn" style={{ fontSize: 11.5, padding: '4px 9px' }} onClick={() => setExpiresAt('')}>Perpetual</button>
                            </div>
                            {canEdit && (
                                <button
                                    type="button"
                                    className="erp-btn active"
                                    disabled={busy}
                                    onClick={() => onSaveLicense(tenant.id, { plan, license_expires_at: expiresAt || null, license_note: licenseNote })}
                                >
                                    Save License
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Inline Typed-Confirmation Delete Panel */}
                    {showDeletePanel && canDelete && (
                        <div style={{ padding: 14, borderRadius: 8, background: 'rgba(220,53,69,0.09)', border: '1px solid rgba(220,53,69,0.4)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, color: 'var(--erp-danger)', marginBottom: 6 }}>
                                <AlertTriangle size={15} /> Permanently Delete Workspace &amp; Databases
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted)', marginBottom: 8 }}>
                                Provisioned DBs that will be dropped if checked:{' '}
                                <strong className="tabular-nums" style={{ color: 'var(--erp-text)' }}>
                                    {provisionedDbs.length ? provisionedDbs.join(', ') : 'None (unprovisioned)'}
                                </strong>
                            </div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, marginBottom: 10, cursor: 'pointer', fontWeight: 600 }}>
                                <input type="checkbox" checked={dropDb} onChange={e => setDropDb(e.target.checked)} />
                                <span>Drop all physical MySQL databases listed above</span>
                            </label>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                <input
                                    className="erp-input flex-grow-1"
                                    value={confirmSub}
                                    onChange={e => setConfirmSub(e.target.value)}
                                    placeholder={`Type "${tenant.subdomain}" to confirm`}
                                />
                                <button
                                    type="button"
                                    className="erp-btn"
                                    disabled={!canConfirmDelete || busy}
                                    style={{
                                        background: canConfirmDelete ? '#dc2626' : 'var(--erp-card)',
                                        color: canConfirmDelete ? '#fff' : 'var(--erp-muted)',
                                        borderColor: '#dc2626'
                                    }}
                                    onClick={() => onDeleteTenant(tenant.id, { dropDb, confirmSubdomain: confirmSub.trim() })}
                                >
                                    Permanently Delete
                                </button>
                                <button type="button" className="erp-btn" onClick={() => setShowDeletePanel(false)}>Cancel</button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div style={{ padding: '12px 22px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {canEdit && (
                            <button
                                type="button"
                                className="erp-btn"
                                disabled={isPending || busy}
                                title={isPending ? 'Pending workspaces must be approved and provisioned first' : ''}
                                style={{ color: tenant.status === 'active' ? '#d97706' : '#16a34a', opacity: isPending ? 0.5 : 1 }}
                                onClick={() => onSuspendToggle(tenant.id)}
                            >
                                <Power size={14} /> {tenant.status === 'active' ? 'Suspend Workspace' : 'Reactivate Workspace'}
                            </button>
                        )}
                        {canDelete && !showDeletePanel && (
                            <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setShowDeletePanel(true)}>
                                <Trash2 size={14} /> Delete Workspace
                            </button>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {tenant.status === 'active' && (
                            <a href={getTenantUrl(tenant.subdomain)} target="_blank" rel="noreferrer" className="erp-btn" style={{ textDecoration: 'none' }}>
                                <ExternalLink size={14} /> Open Workspace
                            </a>
                        )}
                        <button type="button" className="erp-btn active" onClick={onClose}>Close</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TenantDetailModal;
