const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { signAppToken, getJwtSecret, getLocalDayKey } = require('../utils/sessionAuth');
const { masterPool, getTenantPool, getTenantAppsMap } = require('../config/tenantManager');
const { getTenantAppRolesMap } = require('../utils/multiAppUserSync');

exports.login = async (req, res) => {
    try {
        const { username, password, workspace, subdomain } = req.body;
        
        let targetTenant = req.tenant;
        let tenantDb = req.db;

        // If not already resolved by subdomain middleware (e.g. accessing via raw IP)
        if (!targetTenant) {
            const requestedSub = (workspace || subdomain || req.headers['x-tenant-subdomain'] || req.headers['x-workspace'] || process.env.DEFAULT_TENANT || '').trim().toLowerCase();
            
            if (requestedSub) {
                const [rows] = await masterPool.query(
                    'SELECT id, company_name, subdomain, db_name, status, plan, app_type FROM tenants WHERE subdomain = ?',
                    [requestedSub]
                );
                if (rows.length > 0 && rows[0].status === 'active') {
                    targetTenant = rows[0];
                    tenantDb = await getTenantPool(targetTenant.db_name);
                }
            }
        }

        // If still no tenant, search across ALL enabled app DBs of active tenants to find matching credentials
        if (!targetTenant) {
            const [activeTenants] = await masterPool.query(
                'SELECT id, company_name, subdomain, db_name, status, plan, app_type FROM tenants WHERE status = "active"'
            );

            const matchedTenants = [];
            for (const t of activeTenants) {
                try {
                    const { apps: tAppsMap, enabledApps: tEnabledApps } = await getTenantAppsMap(t.id, t.app_type, t.db_name);
                    const uniqueDbs = [...new Set(tEnabledApps.map(a => tAppsMap[a]).filter(Boolean))];
                    if (uniqueDbs.length === 0 && t.db_name) uniqueDbs.push(t.db_name);

                    let tenantMatched = false;
                    for (const dbName of uniqueDbs) {
                        try {
                            const pool = await getTenantPool(dbName);
                            const [candidateUsers] = await pool.query(
                                'SELECT u.id, u.password FROM users u WHERE u.username = ? LIMIT 1',
                                [username]
                            );
                            if (candidateUsers.length > 0) {
                                const match = await bcrypt.compare(password, candidateUsers[0].password);
                                if (match) {
                                    tenantMatched = true;
                                    break;
                                }
                            }
                        } catch (_) {
                            // Try next app DB
                        }
                    }

                    if (tenantMatched) {
                        matchedTenants.push(t);
                        if (matchedTenants.length > 1) break;
                    }
                } catch (_) {
                    // Try next tenant
                }
            }

            if (matchedTenants.length > 1) {
                return res.status(400).json({
                    code: 'WORKSPACE_REQUIRED',
                    message: 'Multiple company workspaces match these credentials. Please enter your Company Workspace slug to sign in.'
                });
            }
            if (matchedTenants.length === 1) {
                targetTenant = matchedTenants[0];
                tenantDb = await getTenantPool(targetTenant.db_name);
            }
        }

        if (!targetTenant) {
            return res.status(401).json({ message: 'Invalid credentials or company workspace not found' });
        }

        // Load all active enabled apps for this subdomain
        const { apps: appsMap, enabledApps } = await getTenantAppsMap(
            targetTenant.id,
            targetTenant.app_type,
            targetTenant.db_name
        );

        // Check every enabled app DB for a matching username + password (Option A: Admin matches all; staff match only their assigned app(s))
        const matchedEntries = [];
        for (const appId of enabledApps) {
            const dbName = appsMap[appId];
            if (!dbName) continue;
            try {
                const pool = await getTenantPool(dbName);
                const [candidateUsers] = await pool.query(
                    'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.username = ? LIMIT 1',
                    [username]
                );
                if (candidateUsers.length > 0) {
                    const candidate = candidateUsers[0];
                    const ok = await bcrypt.compare(password, candidate.password);
                    if (ok) {
                        matchedEntries.push({ appId, dbName, user: candidate });
                    }
                }
            } catch (e) {
                console.warn(`[LOGIN MULTI-APP CHECK:${appId}]`, e.message);
            }
        }

        if (matchedEntries.length === 0) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        // Strictly honor explicit req.body.appType — never a stale browser x-app-type header
        const requestedApp = String(req.body?.appType || '').trim().toLowerCase();
        const chosen =
            matchedEntries.find(m => m.appId === requestedApp) ||
            matchedEntries.find(m => m.appId === String(targetTenant.app_type || '').toLowerCase()) ||
            matchedEntries[0];

        const user = chosen.user;
        if (user.isActive === 0 || user.isActive === false) {
            return res.status(403).json({
                code: 'ACCOUNT_SUSPENDED',
                message: 'Your account has been suspended. Contact an administrator.'
            });
        }

        // Best-effort non-blocking lastLoginAt update on the chosen app DB
        getTenantPool(chosen.dbName)
            .then(pool => pool.query('UPDATE users SET lastLoginAt = NOW() WHERE id = ?', [user.id]))
            .catch(() => {});

        const resolvedAppType = chosen.appId;
        const accessibleApps = matchedEntries.map(m => m.appId);

        let parsedPermissions = null;
        try {
            parsedPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions;
        } catch (e) {
            console.error('Error parsing permissions:', e);
        }

        const token = signAppToken(
            {
                id: user.id,
                username: user.username,
                role: user.role,
                roleId: user.roleId,
                subdomain: targetTenant.subdomain,
                tenantId: targetTenant.id,
                appType: resolvedAppType,
                accessibleApps
            },
            { includeFingerprintFrom: user, expiresIn: '24h' }
        );

        // Also set tenant cookie so browser remembers on IP / localhost
        res.cookie('tenant_subdomain', targetTenant.subdomain, { maxAge: 7 * 24 * 3600 * 1000, httpOnly: false });

        res.json({
            token,
            workspace: targetTenant.subdomain,
            companyName: targetTenant.company_name,
            app_type: resolvedAppType,
            enabled_apps: accessibleApps,
            user: {
                id: user.id,
                firstName: user.firstName,
                lastName: user.lastName,
                username: user.username,
                role: user.role,
                roleId: user.roleId,
                permissions: parsedPermissions
            }
        });
    } catch (error) {
        console.error('LOGIN ERROR:', error);
        res.status(500).json({ message: 'Server error', detail: error.message });
    }
};

exports.switchApp = async (req, res) => {
    try {
        const rawAuth = req.headers['authorization'] || req.headers['x-auth-token'] || req.headers['x-access-token'];
        if (!rawAuth) return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Authentication required' });
        const rawToken = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();

        let decoded;
        try {
            decoded = jwt.verify(rawToken, getJwtSecret());
        } catch (_) {
            return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Session expired. Please sign in again.' });
        }
        if (decoded.loginDay && decoded.loginDay !== getLocalDayKey()) {
            return res.status(401).json({ code: 'SESSION_EXPIRED', message: 'Your daily session has expired. Please sign in again.' });
        }

        const targetApp = String(req.body?.targetApp || '').trim().toLowerCase();
        if (!targetApp) {
            return res.status(400).json({ message: 'targetApp is required.' });
        }

        // Strictly resolve targetTenant from the authenticated token's own subdomain (never trust req.tenant override)
        const tokenSubdomain = String(decoded.subdomain || '').trim().toLowerCase();
        if (!tokenSubdomain) {
            return res.status(403).json({ message: 'Workspace binding missing from session token.' });
        }
        if (req.tenant && String(req.tenant.subdomain || '').trim().toLowerCase() !== tokenSubdomain) {
            return res.status(403).json({ message: 'Access denied: cannot switch apps across different workspaces.' });
        }

        const [tenantRows] = await masterPool.query(
            'SELECT id, company_name, subdomain, db_name, status, plan, app_type FROM tenants WHERE subdomain = ? LIMIT 1',
            [tokenSubdomain]
        );
        const targetTenant = tenantRows.length > 0 ? tenantRows[0] : null;
        if (!targetTenant) {
            return res.status(404).json({ message: 'Workspace not found.' });
        }

        const { apps: appsMap, enabledApps } = await getTenantAppsMap(
            targetTenant.id,
            targetTenant.app_type,
            targetTenant.db_name
        );

        if (!appsMap[targetApp]) {
            return res.status(403).json({ message: `The '${targetApp}' app is not enabled on this workspace.` });
        }

        // Verify caller exists in targetApp DB (and for non-admin, verify it's in their accessibleApps list)
        const targetPool = await getTenantPool(appsMap[targetApp]);
        const [targetUsers] = await targetPool.query(
            'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.username = ? LIMIT 1',
            [decoded.username]
        );
        if (targetUsers.length === 0) {
            return res.status(403).json({
                message: `Your account (@${decoded.username}) does not have access to '${targetApp}'. Ask your administrator to create an account for you in that app.`
            });
        }

        const targetUser = targetUsers[0];
        if (targetUser.isActive === 0 || targetUser.isActive === false) {
            return res.status(403).json({
                code: 'ACCOUNT_SUSPENDED',
                message: `Your account in '${targetApp}' has been suspended.`
            });
        }

        const isCurrentAdmin = String(decoded.role || '').toLowerCase() === 'admin';
        const allowedList = Array.isArray(decoded.accessibleApps) ? decoded.accessibleApps : [];
        let verifiedNonAdminAccess = allowedList.includes(targetApp);

        // If non-admin wasn't in cached accessibleApps (e.g., newly provisioned), verify identical password hash with current session DB
        if (!isCurrentAdmin && !verifiedNonAdminAccess) {
            const currentApp = String(decoded.appType || targetTenant.app_type || 'inventory').toLowerCase();
            const currentDbName = appsMap[currentApp] || targetTenant.db_name;
            try {
                const currentPool = await getTenantPool(currentDbName);
                const [curRows] = await currentPool.query('SELECT password FROM users WHERE id = ? LIMIT 1', [decoded.id]);
                if (curRows.length > 0 && curRows[0].password && curRows[0].password === targetUser.password) {
                    verifiedNonAdminAccess = true;
                }
            } catch (_) {}
        }

        if (!isCurrentAdmin && !verifiedNonAdminAccess) {
            return res.status(403).json({
                message: `You do not have permission to switch to '${targetApp}'. Please sign in directly with your ${targetApp} credentials.`
            });
        }

        let parsedPermissions = null;
        try {
            parsedPermissions = typeof targetUser.permissions === 'string' ? JSON.parse(targetUser.permissions) : targetUser.permissions;
        } catch (_) {}

        const accessibleApps = isCurrentAdmin
            ? enabledApps
            : Array.from(new Set([...allowedList, targetApp]));

        const newToken = signAppToken(
            {
                id: targetUser.id,
                username: targetUser.username,
                role: targetUser.role,
                roleId: targetUser.roleId,
                subdomain: targetTenant.subdomain,
                tenantId: targetTenant.id,
                appType: targetApp,
                accessibleApps
            },
            { includeFingerprintFrom: targetUser, expiresIn: '24h' }
        );

        res.json({
            token: newToken,
            workspace: targetTenant.subdomain,
            companyName: targetTenant.company_name,
            app_type: targetApp,
            enabled_apps: accessibleApps,
            user: {
                id: targetUser.id,
                firstName: targetUser.firstName,
                lastName: targetUser.lastName,
                username: targetUser.username,
                role: targetUser.role,
                roleId: targetUser.roleId,
                permissions: parsedPermissions
            }
        });
    } catch (error) {
        console.error('SWITCH APP ERROR:', error);
        res.status(500).json({ message: 'Failed to switch application', error: error.message });
    }
};

exports.getMe = async (req, res) => {
    try {
        if (req.isPortal || !req.tenant) {
            return res.json({ isPortal: true, message: 'Portal mode' });
        }

        const rawAuth = req.headers['authorization'] || req.headers['x-auth-token'] || req.headers['x-access-token'];
        if (!rawAuth) return res.status(401).json({ message: 'No token provided' });
        const token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();
        const decoded = jwt.verify(token, getJwtSecret());
        if (req.tenant && String(decoded.subdomain || '').toLowerCase() !== String(req.tenant.subdomain || '').toLowerCase()) {
            return res.status(403).json({ message: 'Access denied: workspace mismatch.' });
        }

        const tokenApp = String(decoded.appType || req.activeApp || req.tenant?.app_type || 'inventory').trim().toLowerCase();
        const { apps: appsMap } = req.tenant?.apps
            ? { apps: req.tenant.apps }
            : await getTenantAppsMap(req.tenant.id, req.tenant.app_type, req.tenant.db_name);
        const tokenDbName = appsMap[tokenApp] || req.tenant.db_name;
        const tokenPool = await getTenantPool(tokenDbName);

        const [users] = await tokenPool.query(
            'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.id = ?',
            [decoded.id]
        );
        if (users.length === 0) return res.status(404).json({ message: 'User not found' });
        const user = users[0];
        if (user.isActive === 0 || user.isActive === false) {
            return res.status(401).json({
                code: 'ACCOUNT_SUSPENDED',
                message: 'Your account has been suspended. Please contact an administrator.'
            });
        }
        let parsedPermissions = null;
        try {
            parsedPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions;
        } catch (e) {}
        const enabledApps = Array.isArray(decoded.accessibleApps) && decoded.accessibleApps.length > 0
            ? decoded.accessibleApps
            : [tokenApp];
        res.json({
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            username: user.username,
            email: user.email || null,
            phone: user.phone || null,
            isActive: user.isActive === undefined || user.isActive === null ? true : Boolean(user.isActive),
            lastLoginAt: user.lastLoginAt || null,
            lastPasswordChangedAt: user.lastPasswordChangedAt || null,
            role: user.role,
            roleId: user.roleId,
            permissions: parsedPermissions,
            app_type: tokenApp,
            enabled_apps: enabledApps,
            company_name: req.tenant?.company_name || null,
            subdomain: req.tenant?.subdomain || decoded.subdomain || null
        });
    } catch (error) {
        res.status(401).json({ message: 'Invalid or expired token' });
    }
};

exports.getTenantAppRoles = async (req, res) => {
    try {
        if (!req.tenant) return res.status(400).json({ message: 'Workspace context required.' });
        if (String(req.user?.role || '').trim().toLowerCase() !== 'admin') {
            return res.status(403).json({ message: 'Administrator permission required.' });
        }
        const apps = await getTenantAppRolesMap(req);
        res.json({ apps });
    } catch (error) {
        res.status(500).json({ message: 'Failed to load tenant app roles', error: error.message });
    }
};

function isPasswordStrong(password) {
    if (!password || password.length < 8) return false;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecial = /[^A-Za-z0-9]/.test(password);
    return hasUpperCase && hasLowerCase && hasNumbers && hasSpecial;
}

exports.register = async (req, res) => {
    try {
        const { firstName, lastName, username, password, roleId } = req.body;

        if (!isPasswordStrong(password)) {
            return res.status(400).json({ 
                message: 'Password is too weak. It must be at least 8 characters long and contain uppercase, lowercase, numbers, and special characters.' 
            });
        }

        const [existing] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
        if (existing.length > 0) {
            return res.status(400).json({ message: 'Username already exists' });
        }

        const hash = await bcrypt.hash(password, 10);
        await db.query(
            'INSERT INTO users (firstName, lastName, username, password, roleId) VALUES (?, ?, ?, ?, ?)',
            [firstName, lastName, username, hash, roleId || 2] 
        );

        res.status(201).json({ message: 'User registered successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};
