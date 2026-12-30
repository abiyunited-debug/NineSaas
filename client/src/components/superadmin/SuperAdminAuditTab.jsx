import React from 'react';
import { RefreshCw } from 'lucide-react';
import DataTableWrapper from '../DataTableWrapper';
import { formatERPDate } from '../../utils/calendarMode';

const SuperAdminAuditTab = ({
    logs = [],
    severityFilter,
    setSeverityFilter,
    calendarMode = 'GC',
    onRefresh
}) => {
    const filtered = severityFilter === 'all'
        ? logs
        : logs.filter(l => String(l.severity || 'info').toLowerCase() === severityFilter);

    return (
        <>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div className="erp-seg-group">
                    {[
                        { id: 'all', label: 'All' },
                        { id: 'info', label: 'Info' },
                        { id: 'warning', label: 'Warning' },
                        { id: 'critical', label: 'Critical' }
                    ].map(s => (
                        <button
                            key={s.id}
                            type="button"
                            className={`erp-seg-btn ${severityFilter === s.id ? 'active' : ''}`}
                            onClick={() => setSeverityFilter(s.id)}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
                <button type="button" className="erp-btn" onClick={onRefresh}>
                    <RefreshCw size={13} /> Refresh Logs
                </button>
            </div>

            <DataTableWrapper
                id="superadmin-audit-dt"
                dataKey={`sa-aud-${filtered.length}-${severityFilter}-${calendarMode}`}
                pageLength={25}
                order={[[0, 'desc']]}
                exportTitle="SuperAdmin_Audit_Logs"
            >
                <thead>
                    <tr>
                        <th>Timestamp</th>
                        <th>Severity</th>
                        <th>Actor</th>
                        <th>Action</th>
                        <th>Target</th>
                        <th>Details</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {filtered.map(l => {
                        const sev = String(l.severity || 'info').toLowerCase();
                        const sevColor = sev === 'critical' ? 'var(--erp-danger)' : sev === 'warning' ? '#d97706' : 'var(--erp-accent-dk)';
                        return (
                            <tr key={l.id}>
                                <td data-order={l.created_at ? new Date(l.created_at).getTime() : 0} style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                                    {formatERPDate(l.created_at, calendarMode)}
                                </td>
                                <td style={{ fontWeight: 700, textTransform: 'uppercase', fontSize: 11.5, color: sevColor }}>{sev}</td>
                                <td>
                                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>{l.actor_username}</div>
                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{l.actor_role}</div>
                                </td>
                                <td style={{ fontWeight: 700, fontSize: 12 }}>{l.action}</td>
                                <td className="erp-id-accent" style={{ fontSize: 12 }}>{l.target}</td>
                                <td style={{ fontSize: 12, color: 'var(--erp-muted)' }}>{l.details || '—'}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </DataTableWrapper>
        </>
    );
};

export default SuperAdminAuditTab;
