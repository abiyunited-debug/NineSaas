const { getTenantPool, getTenantAppsMap } = require('../config/tenantManager');
const { invalidateUserAuthCache } = require('./sessionAuth');

const isCallerAdmin = (req) => String(req.user?.role || '').trim().toLowerCase() === 'admin';

/**
 * Admin-only multi-app user provisioning / sync.
 * Reuses the exact same username and bcrypt password hash across selected enabled app DBs
 * so staff users can log in once and switch cleanly between their assigned apps.
 */
async function syncUserAcrossApps(req, { username, firstName, lastName, passwordHash, appAccess, syncToApps }) {
    if (!req.tenant || !isCallerAdmin(req)) return { syncedApps: [] };

    const entries = [];
    if (Array.isArray(appAccess) && appAccess.length > 0) {
        for (const item of appAccess) {
            if (!item || !item.appType) continue;
            entries.push({
                appType: String(item.appType).trim().toLowerCase(),
                roleId: item.roleId ? Number(item.roleId) : null
            });
        }
    } else if (Array.isArray(syncToApps) && syncToApps.length > 0) {
        for (const appType of syncToApps) {
            if (!appType) continue;
            entries.push({ appType: String(appType).trim().toLowerCase(), roleId: null });
        }
    }

    if (entries.length === 0) return { syncedApps: [] };

    const currentApp = String(req.activeApp || req.user?.appType || req.tenant.app_type || 'inventory').trim().toLowerCase();
    const { apps: appsMap } = req.tenant.apps
        ? { apps: req.tenant.apps }
        : await getTenantAppsMap(req.tenant.id, req.tenant.app_type, req.tenant.db_name);

    const syncedApps = [];
    const skippedApps = [];

    for (const entry of entries) {
        const targetApp = entry.appType;
        if (!targetApp || targetApp === currentApp) continue;
        const dbName = appsMap[targetApp];
        if (!dbName) continue;

        try {
            const pool = await getTenantPool(dbName);
            const [roles] = await pool.query('SELECT roleId, role FROM roles ORDER BY roleId ASC');
            if (roles.length === 0) continue;

            let resolvedRoleId = null;
            if (entry.roleId && roles.some(r => Number(r.roleId) === Number(entry.roleId))) {
                resolvedRoleId = Number(entry.roleId);
            } else {
                const nonAdmin = roles.find(r => String(r.role || '').trim().toLowerCase() !== 'admin');
                resolvedRoleId = Number((nonAdmin || roles[0]).roleId);
            }

            const [existing] = await pool.query('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);
            if (existing.length > 0) {
                const existingId = existing[0].id;
                if (passwordHash) {
                    await pool.query(
                        'UPDATE users SET firstName = ?, lastName = ?, password = ?, roleId = ? WHERE id = ?',
                        [firstName, lastName, passwordHash, resolvedRoleId, existingId]
                    );
                } else {
                    await pool.query(
                        'UPDATE users SET firstName = ?, lastName = ?, roleId = ? WHERE id = ?',
                        [firstName, lastName, resolvedRoleId, existingId]
                    );
                }
                invalidateUserAuthCache(`${req.tenant.subdomain}:${targetApp}`, existingId);
                syncedApps.push(targetApp);
            } else if (passwordHash) {
                await pool.query(
                    'INSERT INTO users (firstName, lastName, username, password, roleId) VALUES (?, ?, ?, ?, ?)',
                    [firstName, lastName, username, passwordHash, resolvedRoleId]
                );
                syncedApps.push(targetApp);
            } else {
                skippedApps.push({ appType: targetApp, reason: 'Password required to create new account in secondary app.' });
            }
        } catch (err) {
            console.warn(`[MULTI-APP USER SYNC:${targetApp}]`, err.message);
            skippedApps.push({ appType: targetApp, reason: err.message });
        }
    }

    return { syncedApps, skippedApps };
}

/**
 * Returns roles across all enabled apps for the current tenant (Admin-only).
 */
async function getTenantAppRolesMap(req) {
    if (!req.tenant) return {};
    const { apps: appsMap, enabledApps } = req.tenant.apps
        ? { apps: req.tenant.apps, enabledApps: req.tenant.enabled_apps || Object.keys(req.tenant.apps) }
        : await getTenantAppsMap(req.tenant.id, req.tenant.app_type, req.tenant.db_name);

    const result = {};
    for (const appId of enabledApps) {
        const dbName = appsMap[appId];
        if (!dbName) continue;
        try {
            const pool = await getTenantPool(dbName);
            const [roles] = await pool.query('SELECT roleId, role FROM roles ORDER BY roleId ASC');
            result[appId] = roles;
        } catch (err) {
            console.warn(`[TENANT APP ROLES:${appId}]`, err.message);
            result[appId] = [];
        }
    }
    return result;
}

module.exports = { syncUserAcrossApps, getTenantAppRolesMap };
