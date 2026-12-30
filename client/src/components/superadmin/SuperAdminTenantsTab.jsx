import React, { useMemo } from 'react';
import { Plus, ExternalLink } from 'lucide-react';
import DataTableWrapper from '../DataTableWrapper';
import { getAppMeta } from '../../apps/registry';
import { formatSubdomainDisplay, getTenantUrl } from '../../utils/domainUtils';
import { formatERPDate } from '../../utils/calendarMode';

const isExpiringOrExpired = (t) => {
    if (!t.license_expires_at) return false;
    const diffDays = (new Date(t.license_expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    return diffDays <= 30;
};

const isExpired = (t) => Boolean(t.license_expires_at && new Date(t.license_expires_at).getTime() < Date.now());

const SuperAdminTenantsTab = ({
    tenants = [],
    apps = [],
    statusFilter,
    setStatusFilter,
    appFilter,
    setAppFilter,
    calendarMode = 'GC',
    canAdd = false,
    onSelectTenant,
    onOpenNewTenant
}) => {
    const filteredTenants = useMemo(() => {
        return tenants.filter(t => {
            if (statusFilter === 'pending' && t.status !== 'pending') return false;
            if (statusFilter === 'active' && t.status !== 'active') return false;
            if (statusFilter === 'suspended' && t.status !== 'suspended') return false;
            if (statusFilter === 'expiring' && !isExpiringOrExpired(t)) return false;
            if (appFilter !== 'all') {
                const list = Array.isArray(t.enabled_apps) && t.enabled_apps.length ? t.enabled_apps : [t.app_type || 'inventory'];
                const queued = (t.tenant_apps || []).map(x => x.app_type);
                if (!list.includes(appFilter) && !queued.includes(appFilter)) return false;
            }
            return true;
        });
    }, [tenants, statusFilter, appFilter]);

    return (
        <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <div className="erp-seg-group">
                        {[
                            { id: 'all', label: 'All' },
                            { id: 'pending', label: 'Pending' },
                            { id: 'active', label: 'Active' },
                            { id: 'expiring', label: 'Expiring / Expired' },
                            { id: 'suspended', label: 'Suspended' }
                        ].map(st => (
                            <button
                                key={st.id}
                                type="button"
                                className={`erp-seg-btn ${statusFilter === st.id ? 'active' : ''}`}
                                onClick={() => setStatusFilter(st.id)}
                            >
                                {st.label}
                            </button>
                        ))}
                    </div>

                    <select className="erp-select" value={appFilter} onChange={e => setAppFilter(e.target.value)}>
                        <option value="all">All SaaS Apps</option>
                        {apps.map(a => (
                            <option key={a.id} value={a.id}>{a.shortName || a.name}</option>
                        ))}
                    </select>
                </div>

                {canAdd && (
                    <button type="button" className="erp-btn active" onClick={onOpenNewTenant}>
                        <Plus size={14} /> New Workspace
                    </button>
                )}
            </div>

            <DataTableWrapper
                id="superadmin-tenants-dt"
                dataKey={`sa-ten-${filteredTenants.length}-${statusFilter}-${appFilter}-${calendarMode}`}
                pageLength={15}
                order={[[5, 'desc']]}
                exportTitle="NineSaaS_Workspaces"
            >
                <thead>
                    <tr>
                        <th>Workspace · Subdomain</th>
                        <th>Enabled Apps</th>
                        <th>Owner · Contact</th>
                        <th>Plan · License</th>
                        <th>Status</th>
                        <th>Created</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filteredTenants.map(t => {
                        const expired = isExpired(t);
                        const expiringSoon = !expired && isExpiringOrExpired(t);
                        const statusColor = t.status === 'active'
                            ? '#16a34a'
                            : t.status === 'pending'
                                ? '#d97706'
                                : 'var(--erp-danger)';
                        const appKeys = (t.tenant_apps && t.tenant_apps.length > 0)
                            ? t.tenant_apps.map(x => `${getAppMeta(x.app_type)?.shortName || x.app_type}${x.status === 'pending' ? ' (Queued)' : x.status === 'disabled' ? ' (Off)' : ''}`)
                            : (t.enabled_apps || [t.app_type || 'inventory']).map(k => getAppMeta(k)?.shortName || k);

                        return (
                            <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => onSelectTenant(t.id)}>
                                <td>
                                    <div style={{ fontWeight: 700 }}>{t.company_name}</div>
                                    <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                                        <span className="erp-id-accent">{formatSubdomainDisplay(t.subdomain)}</span>
                                        {t.status === 'active' && (
                                            <a
                                                href={getTenantUrl(t.subdomain)}
                                                target="_blank"
                                                rel="noreferrer"
                                                onClick={e => e.stopPropagation()}
                                                style={{ color: 'var(--erp-accent-dk)', display: 'inline-flex' }}
                                                title="Open workspace"
                                            >
                                                <ExternalLink size={11} />
                                            </a>
                                        )}
                                    </div>
                                </td>
                                <td style={{ fontSize: 12, fontWeight: 600 }}>
                                    {appKeys.join(' · ')}
                                </td>
                                <td>
                                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{t.owner_name || '—'}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{t.owner_email || '—'}</div>
                                </td>
                                <td>
                                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{t.plan || 'Starter'}</div>
                                    <div style={{ fontSize: 11, fontWeight: expired || expiringSoon ? 700 : 400, color: expired ? 'var(--erp-danger)' : expiringSoon ? '#d97706' : 'var(--erp-muted)' }}>
                                        {t.license_expires_at
                                            ? `${expired ? 'Expired ' : 'Exp. '}${formatERPDate(t.license_expires_at, calendarMode)}`
                                            : 'Perpetual'}
                                    </div>
                                </td>
                                <td>
                                    <span style={{ fontWeight: 700, fontSize: 12, textTransform: 'capitalize', color: statusColor }}>
                                        {t.status}
                                    </span>
                                </td>
                                <td data-order={t.created_at ? new Date(t.created_at).getTime() : 0} style={{ whiteSpace: 'nowrap', fontSize: 12, color: 'var(--erp-muted)' }}>
                                    {formatERPDate(t.created_at, calendarMode)}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </>
    );
};

export default SuperAdminTenantsTab;
