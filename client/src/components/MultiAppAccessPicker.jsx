import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Layers } from 'lucide-react';
import ROOT_API_URL from '../config';
import { getAppMeta } from '../apps/registry';

/**
 * Admin-only App Access picker for multi-app tenants.
 * Allows provisioning/syncing a user across multiple enabled apps in one step
 * with per-app role selection.
 */
const MultiAppAccessPicker = ({ currentApp, value = [], onChange }) => {
    const [appRolesMap, setAppRolesMap] = useState(null);
    const [loading, setLoading] = useState(false);

    const enabledApps = (() => {
        try {
            const parsed = JSON.parse(localStorage.getItem('enabled_apps') || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    })();

    const currentUser = (() => {
        try {
            return JSON.parse(localStorage.getItem('user'));
        } catch {
            return null;
        }
    })();

    const isAdmin = String(currentUser?.role || '').trim().toLowerCase() === 'admin';
    const otherApps = enabledApps.filter(a => a && a !== currentApp);

    useEffect(() => {
        if (!isAdmin || otherApps.length === 0) return;
        let cancelled = false;
        setLoading(true);
        axios.get(`${ROOT_API_URL}/auth/tenant-app-roles`)
            .then(res => {
                if (!cancelled) setAppRolesMap(res.data?.apps || {});
            })
            .catch(() => {
                if (!cancelled) setAppRolesMap({});
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAdmin, currentApp, otherApps.join(',')]);

    if (!isAdmin || otherApps.length === 0) return null;

    const selectedMap = new Map(value.map(v => [v.appType, v.roleId]));

    const toggleApp = (appId) => {
        if (selectedMap.has(appId)) {
            onChange(value.filter(v => v.appType !== appId));
        } else {
            const roles = appRolesMap?.[appId] || [];
            const defaultRole = roles.find(r => String(r.role || '').trim().toLowerCase() !== 'admin') || roles[0];
            onChange([...value, { appType: appId, roleId: defaultRole ? Number(defaultRole.roleId) : null }]);
        }
    };

    const setAppRole = (appId, roleId) => {
        onChange(value.map(v => (v.appType === appId ? { ...v, roleId: Number(roleId) } : v)));
    };

    const currentMeta = getAppMeta(currentApp);

    return (
        <div style={{
            marginTop: 14,
            padding: 12,
            borderRadius: 6,
            border: '1px solid var(--erp-border, #e2e8f0)',
            background: 'var(--erp-card-alt, #f8fafc)'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                <Layers size={14} style={{ color: '#0e7490' }} />
                <span>App Access (Multi-App Sync)</span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--erp-muted, #64748b)', marginBottom: 10 }}>
                Optionally provision this user in additional enabled apps using the same username and password.
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, margin: 0, fontWeight: 600 }}>
                        <input type="checkbox" checked disabled style={{ width: 15, height: 15, accentColor: '#0e7490' }} />
                        <span>{currentMeta?.shortName || currentApp}</span>
                    </label>
                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted, #64748b)' }}>Current App (uses Role above)</span>
                </div>

                {loading ? (
                    <div style={{ fontSize: 12, color: 'var(--erp-muted, #64748b)' }}>Loading app roles...</div>
                ) : (
                    otherApps.map(appId => {
                        const meta = getAppMeta(appId);
                        const checked = selectedMap.has(appId);
                        const roles = appRolesMap?.[appId] || [];
                        return (
                            <div key={appId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 12.5 }}>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, margin: 0, cursor: 'pointer', fontWeight: checked ? 600 : 500 }}>
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleApp(appId)}
                                        style={{ width: 15, height: 15, accentColor: '#0e7490', cursor: 'pointer' }}
                                    />
                                    <span>{meta?.shortName || appId}</span>
                                </label>
                                {checked && roles.length > 0 && (
                                    <select
                                        className="erp-select form-select-sm"
                                        style={{ minWidth: 160, fontSize: 12, padding: '3px 8px' }}
                                        value={selectedMap.get(appId) || ''}
                                        onChange={e => setAppRole(appId, e.target.value)}
                                    >
                                        {roles.map(r => (
                                            <option key={r.roleId} value={r.roleId}>{r.role}</option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default MultiAppAccessPicker;
