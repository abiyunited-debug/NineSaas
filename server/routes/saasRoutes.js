const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { signAppToken, getJwtSecret, getLocalDayKey, computeAuthFingerprint } = require('../utils/sessionAuth');
const axios = require('axios');
const { masterPool, invalidateTenantCache, ensureTenantAppsTable, getTenantAppsMap } = require('../config/tenantManager');
const tenantProvisioner = require('../services/tenantProvisioner');
const { extractSubdomain } = require('../middleware/subdomainResolver');
const { getAppDefinition, isValidAppType, getPublicAppsList } = require('../apps/registry');

// Reserved subdomains that customers cannot claim
const RESERVED_SUBDOMAINS = new Set([
    'admin', 'superadmin', 'api', 'app', 'www', 'mail', 'ftp', 'cpanel', 'whm',
    'webmail', 'test', 'demo', 'staging', 'dev', 'portal', 'static', 'auth'
]);

const DEFAULT_FULL_PERMISSIONS = {
    tenants: { view: true, add: true, edit: true, delete: true },
    users: { view: true, add: true, edit: true, delete: true },
    roles: { view: true, add: true, edit: true, delete: true },
    settings: { view: true, add: true, edit: true, delete: true }
};

function parseChatIds(raw) {
    return String(raw || '')
        .split(/[\s,;]+/)
        .map(s => s.trim())
        .filter(Boolean);
}

async function sendSuperAdminTelegram(text, flagColumn = null) {
    try {
        const [rows] = await masterPool.query('SELECT * FROM super_admin_settings WHERE id = 1 LIMIT 1');
        if (!rows.length) return;
        const cfg = rows[0];
        const botToken = (cfg.telegram_bot_token || '').trim();
        const chatIds = parseChatIds(cfg.telegram_chat_id);
        if (!botToken || chatIds.length === 0) return;
        if (flagColumn && !cfg[flagColumn]) return;

        await Promise.allSettled(
            chatIds.map(chatId =>
                axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                    chat_id: chatId,
                    text,
                    parse_mode: 'Markdown'
                }, { timeout: 8000 })
            )
        );
    } catch (err) {
        console.warn('[SUPERADMIN TELEGRAM NOTICE]', err.response?.data?.description || err.message);
    }
}

function parseRolePermissions(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return {};
    }
}

/**
 * Super Admin Auth Middleware (loads live role & permissions from master_db)
 */
async function verifySuperAdmin(req, res, next) {
    const authHeader = req.headers.authorization || req.headers['x-auth-token'];
    if (!authHeader) {
        return res.status(401).json({ error: 'Super Admin authentication required' });
    }

    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;

    try {
        const decoded = jwt.verify(token, getJwtSecret());
        if (decoded.role !== 'superadmin') {
            return res.status(403).json({ error: 'Access denied: Requires super admin privileges' });
        }
        if (decoded.loginDay && decoded.loginDay !== getLocalDayKey()) {
            return res.status(401).json({ code: 'SESSION_EXPIRED', error: 'Your daily session has expired. Please sign in again.' });
        }

        const [rows] = await masterPool.query(`
            SELECT sa.id, sa.username, sa.name, sa.email, sa.role, sa.role_id, sa.password_hash,
                   COALESCE(sa.status, 'active') AS status,
                   r.name AS role_name, r.permissions AS role_permissions, COALESCE(r.is_system, 0) AS is_system
            FROM super_admins sa
            LEFT JOIN super_admin_roles r ON sa.role_id = r.id
            WHERE sa.id = ?
            LIMIT 1
        `, [decoded.id]);

        if (rows.length === 0) {
            return res.status(401).json({ code: 'USER_REMOVED', error: 'Super Admin account no longer exists.' });
        }
        const admin = rows[0];
        if (admin.status !== 'active') {
            return res.status(401).json({ code: 'USER_REMOVED', error: 'Your Super Admin account has been deactivated.' });
        }

        if (decoded.afp) {
            const liveAfp = computeAuthFingerprint({
                roleId: admin.role_id,
                role: 'superadmin',
                permissions: admin.role_permissions,
                password: admin.password_hash
            });
            if (liveAfp !== decoded.afp) {
                return res.status(401).json({ code: 'ROLE_CHANGED', error: 'Your role or permissions were updated. Please sign in again.' });
            }
        }

        const permissions = admin.is_system
            ? DEFAULT_FULL_PERMISSIONS
            : parseRolePermissions(admin.role_permissions);

        req.superAdmin = {
            id: admin.id,
            username: admin.username,
            name: admin.name,
            email: admin.email,
            role: 'superadmin',
            role_id: admin.role_id,
            role_name: admin.role_name || 'Super Admin',
            is_system: !!admin.is_system,
            status: admin.status,
            permissions
        };
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired Super Admin token' });
    }
}

function requireSuperPerm(mod, action) {
    return (req, res, next) => {
        const sa = req.superAdmin;
        if (!sa) return res.status(401).json({ error: 'Authentication required' });
        if (sa.is_system) return next();
        if (sa.permissions?.[mod]?.[action]) return next();
        return res.status(403).json({ error: `Permission denied: requires '${mod}.${action}' access.` });
    };
}

/**
 * GET /api/saas/apps
 * Public catalog of all registered SaaS applications (Plug-and-Play Registry)
 */
router.get('/apps', (req, res) => {
    return res.json({ apps: getPublicAppsList() });
});

/**
 * GET /api/saas/tenant-info
 * Returns workspace info & assigned SaaS app_type for the current subdomain/workspace
 */
router.get('/tenant-info', async (req, res) => {
    try {
        const SYSTEM_SUBDOMAINS = new Set(['www', 'app', 'portal', 'api', 'static']);
        const sub = req.subdomain || extractSubdomain(req);

        if (!sub || SYSTEM_SUBDOMAINS.has(sub)) {
            return res.json({ isPortal: true, message: 'Main SaaS Portal', apps: getPublicAppsList() });
        }

        if (sub === 'admin' || sub === 'superadmin') {
            return res.json({ isSuperAdmin: true, message: 'Super Admin Portal' });
        }

        let tenant = req.tenant;
        if (!tenant) {
            const [rows] = await masterPool.query(
                'SELECT id, company_name, subdomain, status, license_expires_at, license_note, plan, app_type FROM tenants WHERE subdomain = ?',
                [sub]
            );
            if (rows.length > 0) {
                tenant = rows[0];
            }
        }

        if (tenant) {
            const appDef = getAppDefinition(tenant.app_type || 'inventory');
            const { enabledApps } = await getTenantAppsMap(tenant.id, tenant.app_type, tenant.db_name);
            const isExpired = Boolean(
                tenant.license_expires_at && new Date(tenant.license_expires_at).getTime() < Date.now()
            );
            return res.json({
                company_name: tenant.company_name,
                subdomain: tenant.subdomain,
                status: tenant.status,
                license_expires_at: tenant.license_expires_at || null,
                is_expired: isExpired,
                plan: tenant.plan,
                app_type: appDef.id,
                app_name: appDef.shortName,
                api_prefix: appDef.apiPrefix,
                enabled_apps: enabledApps
            });
        }

        return res.status(404).json({ error: 'Workspace not found', subdomain: sub });
    } catch (err) {
        console.error('[TENANT-INFO ERROR]', err.message);
        return res.status(500).json({ error: 'Failed to resolve workspace info' });
    }
});

/**
 * GET /api/saas/check-subdomain/:subdomain
 * Real-time check if a requested subdomain is available
 */
router.get('/check-subdomain/:subdomain', async (req, res) => {
    const sub = (req.params.subdomain || '').trim().toLowerCase();

    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(sub)) {
        return res.json({
            available: false,
            reason: 'Subdomain must be 3-30 characters long and contain only lowercase letters, numbers, and hyphens.'
        });
    }

    if (RESERVED_SUBDOMAINS.has(sub)) {
        return res.json({
            available: false,
            reason: `'${sub}' is a reserved system keyword and cannot be used.`
        });
    }

    const [rows] = await masterPool.query('SELECT id FROM tenants WHERE subdomain = ?', [sub]);
    if (rows.length > 0) {
        return res.json({
            available: false,
            reason: `'${sub}' is already taken by another company.`
        });
    }

    return res.json({
        available: true,
        subdomain: sub,
        fullDomain: `${sub}.${process.env.BASE_DOMAIN || 'yourdomain.com'}`
    });
});

/**
 * POST /api/saas/register
 * Public registration for new companies across any registered SaaS app
 */
router.post('/register', async (req, res) => {
    try {
        const {
            company_name,
            subdomain,
            owner_name,
            owner_email,
            owner_phone,
            admin_username = 'admin',
            admin_password,
            plan = 'standard',
            app_type = 'inventory'
        } = req.body;

        if (!company_name || !subdomain || !owner_name || !owner_email || !admin_password) {
            return res.status(400).json({ error: 'Please provide all required fields.' });
        }

        const resolvedAppType = String(app_type || 'inventory').trim().toLowerCase();
        if (!isValidAppType(resolvedAppType)) {
            return res.status(400).json({ error: `Unsupported application type '${resolvedAppType}'.` });
        }
        const appDef = getAppDefinition(resolvedAppType);

        const cleanSub = subdomain.trim().toLowerCase();

        if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(cleanSub) || RESERVED_SUBDOMAINS.has(cleanSub)) {
            return res.status(400).json({ error: 'Invalid or reserved subdomain format.' });
        }

        const [existing] = await masterPool.query(
            'SELECT id FROM tenants WHERE subdomain = ? OR owner_email = ?',
            [cleanSub, owner_email.trim().toLowerCase()]
        );
        if (existing.length > 0) {
            return res.status(400).json({ error: 'Subdomain or Email is already registered.' });
        }

        const passwordHash = await bcrypt.hash(admin_password, 10);
        const dbName = tenantProvisioner.getTenantDbName(cleanSub);

        const autoProvision = process.env.AUTO_PROVISION === 'true';
        const initialStatus = autoProvision ? 'active' : 'pending';

        const [result] = await masterPool.query(`
            INSERT INTO tenants (
                company_name, subdomain, db_name, owner_name, owner_email, owner_phone,
                admin_username, admin_password_hash, status, plan, app_type
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            company_name.trim(),
            cleanSub,
            dbName,
            owner_name.trim(),
            owner_email.trim().toLowerCase(),
            owner_phone ? owner_phone.trim() : null,
            admin_username.trim(),
            passwordHash,
            initialStatus,
            plan,
            appDef.id
        ]);

        const tenantId = result.insertId;

        if (autoProvision) {
            try {
                await tenantProvisioner.provisionTenant(tenantId);
                sendSuperAdminTelegram(
                    `🚀 *New App Registration (Auto-Provisioned)*\n` +
                    `• *App:* ${appDef.shortName}\n` +
                    `• *Company:* ${company_name.trim()}\n` +
                    `• *Subdomain:* \`${cleanSub}\`\n` +
                    `• *Owner:* ${owner_name.trim()} (${owner_email.trim().toLowerCase()})\n` +
                    `${owner_phone ? `• *Phone:* ${owner_phone.trim()}\n` : ''}` +
                    `• *Plan:* ${plan}`,
                    'notify_on_new_app_request'
                );
                return res.status(201).json({
                    success: true,
                    autoProvisioned: true,
                    app_type: appDef.id,
                    app_name: appDef.shortName,
                    message: `Your ${appDef.shortName} workspace has been automatically created and is ready!`,
                    subdomain: cleanSub,
                    workspaceUrl: `https://${cleanSub}.${process.env.BASE_DOMAIN || 'yourdomain.com'}`
                });
            } catch (provErr) {
                console.error('[AUTO PROVISION FAILED]', provErr);
                await masterPool.query('UPDATE tenants SET status = "pending" WHERE id = ?', [tenantId]);
                sendSuperAdminTelegram(
                    `🆕 *New App Request (Pending Approval)*\n` +
                    `• *App:* ${appDef.shortName}\n` +
                    `• *Company:* ${company_name.trim()}\n` +
                    `• *Subdomain:* \`${cleanSub}\`\n` +
                    `• *Owner:* ${owner_name.trim()} (${owner_email.trim().toLowerCase()})\n` +
                    `${owner_phone ? `• *Phone:* ${owner_phone.trim()}\n` : ''}` +
                    `• *Plan:* ${plan}`,
                    'notify_on_new_app_request'
                );
                return res.status(201).json({
                    success: true,
                    autoProvisioned: false,
                    pendingApproval: true,
                    app_type: appDef.id,
                    app_name: appDef.shortName,
                    message: 'Registration received! Our team is provisioning your database and will notify you.'
                });
            }
        }

        sendSuperAdminTelegram(
            `🆕 *New App Request (Pending Approval)*\n` +
            `• *App:* ${appDef.shortName}\n` +
            `• *Company:* ${company_name.trim()}\n` +
            `• *Subdomain:* \`${cleanSub}\`\n` +
            `• *Owner:* ${owner_name.trim()} (${owner_email.trim().toLowerCase()})\n` +
            `${owner_phone ? `• *Phone:* ${owner_phone.trim()}\n` : ''}` +
            `• *Plan:* ${plan}`,
            'notify_on_new_app_request'
        );

        return res.status(201).json({
            success: true,
            autoProvisioned: false,
            pendingApproval: true,
            app_type: appDef.id,
            app_name: appDef.shortName,
            message: `Registration for ${appDef.shortName} submitted successfully! Your workspace will be activated upon administrator approval.`,
            subdomain: cleanSub
        });

    } catch (err) {
        console.error('[SAAS REGISTER ERROR]', err);
        return res.status(500).json({ error: 'Failed to process registration: ' + err.message });
    }
});

/**
 * POST /api/saas/admin/login
 * Super Admin Login
 */
router.post('/admin/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' });
        }

        const [rows] = await masterPool.query(`
            SELECT sa.*, COALESCE(sa.status, 'active') AS account_status,
                   r.name AS role_name, r.permissions AS role_permissions, COALESCE(r.is_system, 0) AS is_system
            FROM super_admins sa
            LEFT JOIN super_admin_roles r ON sa.role_id = r.id
            WHERE sa.username = ?
            LIMIT 1
        `, [username.trim()]);
        if (rows.length === 0) {
            return res.status(401).json({ error: 'Invalid super admin credentials' });
        }

        const admin = rows[0];
        if (admin.account_status !== 'active') {
            return res.status(403).json({ error: 'This Super Admin account is inactive. Contact an administrator.' });
        }

        const match = await bcrypt.compare(password, admin.password_hash);
        if (!match) {
            return res.status(401).json({ error: 'Invalid super admin credentials' });
        }

        const permissions = admin.is_system
            ? DEFAULT_FULL_PERMISSIONS
            : parseRolePermissions(admin.role_permissions);

        const token = signAppToken(
            { id: admin.id, username: admin.username, role: 'superadmin', role_id: admin.role_id, isSuperAdmin: true },
            { includeFingerprintFrom: { roleId: admin.role_id, role: 'superadmin', permissions: admin.role_permissions, password: admin.password_hash }, expiresIn: '24h' }
        );

        return res.json({
            token,
            admin: {
                id: admin.id,
                username: admin.username,
                name: admin.name,
                email: admin.email,
                role: admin.role,
                role_id: admin.role_id,
                role_name: admin.role_name || 'Super Admin',
                is_system: !!admin.is_system,
                status: admin.account_status,
                permissions
            }
        });
    } catch (err) {
        console.error('[SUPER ADMIN LOGIN ERROR]', err);
        return res.status(500).json({ error: 'Login error' });
    }
});

/**
 * GET /api/saas/admin/me
 * Return current authenticated Super Admin profile & live permissions
 */
router.get('/admin/me', verifySuperAdmin, (req, res) => {
    return res.json({ admin: req.superAdmin });
});

/**
 * GET /api/saas/admin/tenants
 * List all tenants (Pending, Active, Suspended) across all registered SaaS apps
 */
router.get('/admin/tenants', verifySuperAdmin, requireSuperPerm('tenants', 'view'), async (req, res) => {
    try {
        await ensureTenantAppsTable();
        const [tenants] = await masterPool.query(`
            SELECT id, company_name, subdomain, db_name, owner_name, owner_email, owner_phone,
                   admin_username, status, license_expires_at, license_note, plan,
                   COALESCE(app_type, 'inventory') as app_type,
                   max_users, created_at, approved_at
            FROM tenants
            ORDER BY id DESC
        `);

        const [allTenantApps] = await masterPool.query(
            'SELECT tenant_id, app_type, db_name, status FROM tenant_apps ORDER BY id ASC'
        );
        const appsByTenant = new Map();
        for (const ta of allTenantApps) {
            const arr = appsByTenant.get(ta.tenant_id) || [];
            arr.push(ta);
            appsByTenant.set(ta.tenant_id, arr);
        }

        const enrichedTenants = tenants.map(t => {
            const list = appsByTenant.get(t.id) || [];
            const enabled = list.filter(x => x.status === 'active').map(x => x.app_type);
            if (enabled.length === 0) enabled.push(t.app_type || 'inventory');
            return {
                ...t,
                enabled_apps: enabled,
                tenant_apps: list
            };
        });

        const apps = getPublicAppsList();
        const byApp = {};
        apps.forEach(a => { byApp[a.id] = 0; });
        enrichedTenants.forEach(t => {
            t.enabled_apps.forEach(key => {
                byApp[key] = (byApp[key] || 0) + 1;
            });
        });

        const summary = {
            total: enrichedTenants.length,
            pending: enrichedTenants.filter(t => t.status === 'pending').length,
            active: enrichedTenants.filter(t => t.status === 'active').length,
            suspended: enrichedTenants.filter(t => t.status === 'suspended').length,
            expired: enrichedTenants.filter(t => t.license_expires_at && new Date(t.license_expires_at).getTime() < Date.now()).length,
            byApp
        };

        return res.json({ tenants: enrichedTenants, summary, apps });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/tenants
 * Super Admin directly creates a new tenant workspace for any registered SaaS app
 */
router.post('/admin/tenants', verifySuperAdmin, requireSuperPerm('tenants', 'add'), async (req, res) => {
    try {
        const {
            company_name,
            subdomain,
            owner_name,
            owner_email,
            owner_phone,
            admin_username = 'admin',
            admin_password,
            plan = 'standard',
            app_type = 'inventory',
            enabled_apps = null,
            provisionNow = false
        } = req.body;

        if (!company_name || !subdomain || !owner_name || !owner_email || !admin_password) {
            return res.status(400).json({ error: 'Company name, subdomain, owner name, email, and password are required.' });
        }

        const requestedApps = Array.isArray(enabled_apps) && enabled_apps.length > 0
            ? [...new Set(enabled_apps.map(a => String(a || '').trim().toLowerCase()).filter(isValidAppType))]
            : [String(app_type || 'inventory').trim().toLowerCase()];

        if (requestedApps.length === 0 || !isValidAppType(requestedApps[0])) {
            return res.status(400).json({ error: `Unsupported application type '${app_type}'.` });
        }
        const resolvedAppType = requestedApps[0];
        const appDef = getAppDefinition(resolvedAppType);

        const cleanSub = subdomain.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
        if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(cleanSub) || RESERVED_SUBDOMAINS.has(cleanSub)) {
            return res.status(400).json({ error: 'Invalid or reserved subdomain format.' });
        }

        const [existing] = await masterPool.query(
            'SELECT id FROM tenants WHERE subdomain = ? OR owner_email = ?',
            [cleanSub, owner_email.trim().toLowerCase()]
        );
        if (existing.length > 0) {
            return res.status(400).json({ error: 'Subdomain or Email is already registered.' });
        }

        const passwordHash = await bcrypt.hash(admin_password, 10);
        const dbName = tenantProvisioner.getTenantDbName(cleanSub);

        const [result] = await masterPool.query(`
            INSERT INTO tenants (
                company_name, subdomain, db_name, owner_name, owner_email, owner_phone,
                admin_username, admin_password_hash, status, plan, app_type
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
        `, [
            company_name.trim(),
            cleanSub,
            dbName,
            owner_name.trim(),
            owner_email.trim().toLowerCase(),
            owner_phone ? owner_phone.trim() : null,
            admin_username.trim(),
            passwordHash,
            plan,
            appDef.id
        ]);

        const tenantId = result.insertId;

        if (provisionNow) {
            const provResult = await tenantProvisioner.provisionTenant(tenantId);
            const extraResults = [];
            for (const extraApp of requestedApps.slice(1)) {
                const r = await tenantProvisioner.provisionAdditionalApp(tenantId, extraApp);
                extraResults.push(r);
            }
            const appNames = requestedApps.map(id => getAppDefinition(id).shortName).join(' + ');
            sendSuperAdminTelegram(
                `🏢 *New Workspace Created & Provisioned*\n` +
                `• *Apps:* ${appNames}\n` +
                `• *Company:* ${company_name.trim()}\n` +
                `• *Subdomain:* \`${cleanSub}\`\n` +
                `• *Owner:* ${owner_name.trim()} (${owner_email.trim().toLowerCase()})\n` +
                `• *Plan:* ${plan}\n` +
                `• *Created By:* ${req.superAdmin?.username || 'superadmin'}`,
                'notify_on_new_app_request'
            );
            return res.status(201).json({
                success: true,
                provisioned: true,
                message: `${appNames} workspace '${cleanSub}' created and provisioned!`,
                details: provResult,
                extraApps: extraResults
            });
        }

        sendSuperAdminTelegram(
            `🆕 *New Workspace Created (Pending)*\n` +
            `• *App:* ${appDef.shortName}\n` +
            `• *Company:* ${company_name.trim()}\n` +
            `• *Subdomain:* \`${cleanSub}\`\n` +
            `• *Owner:* ${owner_name.trim()} (${owner_email.trim().toLowerCase()})\n` +
            `• *Plan:* ${plan}\n` +
            `• *Created By:* ${req.superAdmin?.username || 'superadmin'}`,
            'notify_on_new_app_request'
        );

        return res.status(201).json({
            success: true,
            provisioned: false,
            message: `${appDef.shortName} workspace '${cleanSub}' created as pending. Click Approve & Provision when ready.`
        });
    } catch (err) {
        console.error('[ADMIN CREATE TENANT ERROR]', err);
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/tenants/:id/apps
 * Super Admin enables & provisions an additional SaaS app on an existing subdomain (Option A: syncs Admin login)
 */
router.post('/admin/tenants/:id/apps', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        const tenantId = Number(req.params.id);
        const { app_type, customDbName = null } = req.body || {};
        if (!isValidAppType(app_type)) {
            return res.status(400).json({ error: `Unsupported app_type '${app_type}'.` });
        }
        const result = await tenantProvisioner.provisionAdditionalApp(tenantId, app_type, { customDbName });
        const appDef = getAppDefinition(app_type);
        return res.json({
            success: true,
            message: result.alreadyProvisioned
                ? `${appDef.shortName} re-activated on this workspace.`
                : `${appDef.shortName} provisioned & enabled on this workspace (Admin login synced)!`,
            ...result
        });
    } catch (err) {
        console.error('[ENABLE ADDITIONAL APP ERROR]', err);
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PATCH /api/saas/admin/tenants/:id/apps/:appType
 * Super Admin enables or disables an attached app on a workspace
 */
router.patch('/admin/tenants/:id/apps/:appType', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        await ensureTenantAppsTable();
        const tenantId = Number(req.params.id);
        const appType = String(req.params.appType || '').trim().toLowerCase();
        const nextStatus = req.body?.status === 'disabled' ? 'disabled' : 'active';

        const [tRows] = await masterPool.query('SELECT subdomain, app_type FROM tenants WHERE id = ?', [tenantId]);
        if (tRows.length === 0) return res.status(404).json({ error: 'Tenant not found' });

        if (nextStatus === 'disabled' && String(tRows[0].app_type || '').toLowerCase() === appType) {
            return res.status(400).json({ error: 'Cannot disable the workspace primary application.' });
        }

        await masterPool.query(
            'UPDATE tenant_apps SET status = ? WHERE tenant_id = ? AND app_type = ?',
            [nextStatus, tenantId, appType]
        );
        invalidateTenantCache(tRows[0].subdomain);
        return res.json({ success: true, message: `Application '${appType}' marked as ${nextStatus}.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PATCH /api/saas/admin/tenants/:id/app-type
 * Super Admin changes the assigned SaaS app of a pending tenant before provisioning
 */
router.patch('/admin/tenants/:id/app-type', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        const tenantId = req.params.id;
        const { app_type } = req.body;
        if (!isValidAppType(app_type)) {
            return res.status(400).json({ error: `Unsupported app_type '${app_type}'.` });
        }
        const [rows] = await masterPool.query('SELECT subdomain, status FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Tenant not found' });
        if (rows[0].status !== 'pending') {
            return res.status(400).json({ error: 'Cannot change application type after a workspace database has been provisioned.' });
        }

        const appDef = getAppDefinition(app_type);
        await masterPool.query('UPDATE tenants SET app_type = ? WHERE id = ?', [appDef.id, tenantId]);
        invalidateTenantCache(rows[0].subdomain);

        return res.json({
            success: true,
            app_type: appDef.id,
            message: `Workspace '${rows[0].subdomain}' switched to ${appDef.shortName}.`
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/tenants/:id/approve
 * Super Admin manually approves and provisions a tenant database using its registered SaaS app
 */
router.post('/admin/tenants/:id/approve', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        const tenantId = req.params.id;
        const result = await tenantProvisioner.provisionTenant(tenantId);
        sendSuperAdminTelegram(
            `✅ *Workspace Approved & Activated*\n` +
            `• *App:* ${result.app_name}\n` +
            `• *Subdomain:* \`${result.subdomain}\`\n` +
            `• *Database:* \`${result.dbName || ''}\`\n` +
            `• *Approved By:* ${req.superAdmin?.username || 'superadmin'}`,
            'notify_on_approve'
        );
        return res.json({
            success: true,
            message: `${result.app_name} workspace '${result.subdomain}' has been successfully provisioned and activated!`,
            details: result
        });
    } catch (err) {
        console.error('[APPROVE TENANT ERROR]', err);
        return res.status(500).json({ error: 'Provisioning failed: ' + err.message });
    }
});

/**
 * POST /api/saas/admin/tenants/:id/suspend
 * Suspend or reactivate a tenant workspace
 */
router.post('/admin/tenants/:id/suspend', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        const tenantId = req.params.id;
        const [rows] = await masterPool.query('SELECT subdomain, status FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Tenant not found' });

        const currentStatus = rows[0].status;
        const newStatus = currentStatus === 'active' ? 'suspended' : 'active';

        await masterPool.query('UPDATE tenants SET status = ? WHERE id = ?', [newStatus, tenantId]);
        invalidateTenantCache(rows[0].subdomain);

        return res.json({
            success: true,
            status: newStatus,
            message: `Tenant is now ${newStatus}.`
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PATCH /api/saas/admin/tenants/:id/license
 * Super Admin activates/disables a tenant workspace and manages subscription expiration
 */
router.patch('/admin/tenants/:id/license', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        const tenantId = req.params.id;
        const { status, license_expires_at, license_note } = req.body || {};

        const [rows] = await masterPool.query('SELECT id, subdomain, company_name, status, license_expires_at, license_note FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Tenant not found' });

        const current = rows[0];
        const updates = [];
        const params = [];

        if (status !== undefined) {
            const cleanStatus = String(status).trim().toLowerCase();
            if (!['active', 'suspended'].includes(cleanStatus)) {
                return res.status(400).json({ error: "Status must be 'active' or 'suspended'." });
            }
            updates.push('status = ?');
            params.push(cleanStatus);
        }

        if (license_expires_at !== undefined) {
            if (license_expires_at === null || String(license_expires_at).trim() === '') {
                updates.push('license_expires_at = NULL');
            } else {
                const parsed = new Date(license_expires_at);
                if (Number.isNaN(parsed.getTime())) {
                    return res.status(400).json({ error: 'Invalid license_expires_at date.' });
                }
                const mysqlDt = parsed.toISOString().slice(0, 19).replace('T', ' ');
                updates.push('license_expires_at = ?');
                params.push(mysqlDt);
            }
        }

        if (license_note !== undefined) {
            updates.push('license_note = ?');
            params.push(license_note ? String(license_note).trim().slice(0, 255) : null);
        }

        if (updates.length === 0) {
            return res.status(400).json({ error: 'No subscription fields provided to update.' });
        }

        params.push(tenantId);
        await masterPool.query(`UPDATE tenants SET ${updates.join(', ')} WHERE id = ?`, params);
        invalidateTenantCache(current.subdomain);

        const [[updated]] = await masterPool.query(
            'SELECT id, company_name, subdomain, status, license_expires_at, license_note FROM tenants WHERE id = ?',
            [tenantId]
        );

        return res.json({
            success: true,
            tenant: updated,
            message: `Subscription updated for '${updated.company_name}' (${updated.status}).`
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * DELETE /api/saas/admin/tenants/:id
 * Delete or reject a tenant
 */
router.delete('/admin/tenants/:id', verifySuperAdmin, requireSuperPerm('tenants', 'delete'), async (req, res) => {
    try {
        const tenantId = req.params.id;
        const dropDb = req.query.dropDb === 'true';

        const [rows] = await masterPool.query('SELECT subdomain, db_name FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Tenant not found' });

        const { subdomain, db_name } = rows[0];

        if (dropDb) {
            try {
                await masterPool.query(`DROP DATABASE IF EXISTS \`${db_name}\`;`);
                console.log(`[DELETED] Database ${db_name} dropped.`);
            } catch (dropErr) {
                console.warn(`[WARN] Could not drop DB ${db_name}:`, dropErr.message);
            }
        }

        await masterPool.query('DELETE FROM tenants WHERE id = ?', [tenantId]);
        invalidateTenantCache(subdomain);

        return res.json({ success: true, message: `Tenant '${subdomain}' deleted successfully.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// =============================================================================
// SUPER ADMIN USERS & ROLES MANAGEMENT (Master DB)
// =============================================================================

/**
 * GET /api/saas/admin/users
 */
router.get('/admin/users', verifySuperAdmin, requireSuperPerm('users', 'view'), async (req, res) => {
    try {
        const [users] = await masterPool.query(`
            SELECT sa.id, sa.username, sa.name, sa.email, sa.role, sa.role_id,
                   COALESCE(sa.status, 'active') AS status, sa.created_at,
                   r.name AS role_name, COALESCE(r.is_system, 0) AS role_is_system
            FROM super_admins sa
            LEFT JOIN super_admin_roles r ON sa.role_id = r.id
            ORDER BY sa.id ASC
        `);
        return res.json({ users });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/users
 */
router.post('/admin/users', verifySuperAdmin, requireSuperPerm('users', 'add'), async (req, res) => {
    try {
        const { name, username, email, password, role_id, status = 'active' } = req.body;
        if (!name || !username || !password) {
            return res.status(400).json({ error: 'Full name, username, and password are required.' });
        }
        const cleanUser = username.trim().toLowerCase();
        const [dup] = await masterPool.query('SELECT id FROM super_admins WHERE LOWER(username) = ?', [cleanUser]);
        if (dup.length > 0) {
            return res.status(400).json({ error: `Username '${cleanUser}' is already taken.` });
        }

        let resolvedRoleId = role_id ? Number(role_id) : null;
        if (!resolvedRoleId) {
            const [[rRow]] = await masterPool.query('SELECT id FROM super_admin_roles ORDER BY id ASC LIMIT 1');
            resolvedRoleId = rRow ? rRow.id : 1;
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const safeStatus = status === 'inactive' ? 'inactive' : 'active';

        const [result] = await masterPool.query(
            'INSERT INTO super_admins (username, password_hash, name, email, role, role_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [cleanUser, passwordHash, name.trim(), email ? email.trim().toLowerCase() : null, 'superadmin', resolvedRoleId, safeStatus]
        );
        const [[roleRow]] = await masterPool.query('SELECT name FROM super_admin_roles WHERE id = ? LIMIT 1', [resolvedRoleId]);
        sendSuperAdminTelegram(
            `👤 *New SuperAdmin User Created*\n` +
            `• *Name:* ${name.trim()}\n` +
            `• *Username:* \`${cleanUser}\`\n` +
            `${email ? `• *Email:* ${email.trim().toLowerCase()}\n` : ''}` +
            `• *Role:* ${roleRow?.name || 'Super Admin'}\n` +
            `• *Status:* ${safeStatus}\n` +
            `• *Created By:* ${req.superAdmin?.username || 'superadmin'}`,
            'notify_on_new_user'
        );
        return res.status(201).json({ success: true, id: result.insertId, message: `User '${cleanUser}' created successfully.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/saas/admin/users/:id
 */
router.put('/admin/users/:id', verifySuperAdmin, requireSuperPerm('users', 'edit'), async (req, res) => {
    try {
        const targetId = Number(req.params.id);
        const { name, username, email, password, role_id, status } = req.body;
        if (!name || !username) {
            return res.status(400).json({ error: 'Full name and username are required.' });
        }

        const [existingRows] = await masterPool.query('SELECT * FROM super_admins WHERE id = ?', [targetId]);
        if (existingRows.length === 0) return res.status(404).json({ error: 'User not found.' });

        const cleanUser = username.trim().toLowerCase();
        const [dup] = await masterPool.query('SELECT id FROM super_admins WHERE LOWER(username) = ? AND id != ?', [cleanUser, targetId]);
        if (dup.length > 0) {
            return res.status(400).json({ error: `Username '${cleanUser}' is already used by another account.` });
        }

        const safeStatus = status === 'inactive' ? 'inactive' : 'active';
        if (targetId === req.superAdmin.id && safeStatus === 'inactive') {
            return res.status(400).json({ error: 'You cannot deactivate your own active session.' });
        }

        const resolvedRoleId = role_id ? Number(role_id) : existingRows[0].role_id;
        if (password && password.trim()) {
            const passwordHash = await bcrypt.hash(password.trim(), 10);
            await masterPool.query(
                'UPDATE super_admins SET name = ?, username = ?, email = ?, password_hash = ?, role_id = ?, status = ? WHERE id = ?',
                [name.trim(), cleanUser, email ? email.trim().toLowerCase() : null, passwordHash, resolvedRoleId, safeStatus, targetId]
            );
        } else {
            await masterPool.query(
                'UPDATE super_admins SET name = ?, username = ?, email = ?, role_id = ?, status = ? WHERE id = ?',
                [name.trim(), cleanUser, email ? email.trim().toLowerCase() : null, resolvedRoleId, safeStatus, targetId]
            );
        }
        return res.json({ success: true, message: `User '${cleanUser}' updated successfully.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * DELETE /api/saas/admin/users/:id
 */
router.delete('/admin/users/:id', verifySuperAdmin, requireSuperPerm('users', 'delete'), async (req, res) => {
    try {
        const targetId = Number(req.params.id);
        if (targetId === req.superAdmin.id) {
            return res.status(400).json({ error: 'You cannot delete your own account.' });
        }
        const [[cnt]] = await masterPool.query("SELECT COUNT(*) AS c FROM super_admins WHERE COALESCE(status, 'active') = 'active'");
        if (cnt.c <= 1) {
            return res.status(400).json({ error: 'Cannot delete the last active Super Admin account.' });
        }
        await masterPool.query('DELETE FROM super_admins WHERE id = ?', [targetId]);
        return res.json({ success: true, message: 'User deleted successfully.' });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * GET /api/saas/admin/roles
 */
router.get('/admin/roles', verifySuperAdmin, async (req, res) => {
    try {
        const sa = req.superAdmin;
        if (!sa.is_system && !sa.permissions?.roles?.view && !sa.permissions?.users?.view) {
            return res.status(403).json({ error: "Permission denied: requires 'roles.view' access." });
        }
        const [rows] = await masterPool.query(`
            SELECT r.*, COUNT(sa.id) AS user_count
            FROM super_admin_roles r
            LEFT JOIN super_admins sa ON sa.role_id = r.id
            GROUP BY r.id
            ORDER BY r.is_system DESC, r.id ASC
        `);
        const roles = rows.map(r => ({
            ...r,
            is_system: !!r.is_system,
            permissions: parseRolePermissions(r.permissions)
        }));
        return res.json({ roles });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/roles
 */
router.post('/admin/roles', verifySuperAdmin, requireSuperPerm('roles', 'add'), async (req, res) => {
    try {
        const { name, description = '', permissions } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Role name is required.' });
        }
        const [dup] = await masterPool.query('SELECT id FROM super_admin_roles WHERE LOWER(name) = ?', [name.trim().toLowerCase()]);
        if (dup.length > 0) {
            return res.status(400).json({ error: `Role '${name.trim()}' already exists.` });
        }
        const safePerms = typeof permissions === 'object' && permissions ? permissions : DEFAULT_FULL_PERMISSIONS;
        const [result] = await masterPool.query(
            'INSERT INTO super_admin_roles (name, description, permissions, is_system) VALUES (?, ?, ?, 0)',
            [name.trim(), description.trim(), JSON.stringify(safePerms)]
        );
        return res.status(201).json({ success: true, id: result.insertId, message: `Role '${name.trim()}' created.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/saas/admin/roles/:id
 */
router.put('/admin/roles/:id', verifySuperAdmin, requireSuperPerm('roles', 'edit'), async (req, res) => {
    try {
        const roleId = Number(req.params.id);
        const { name, description = '', permissions } = req.body;
        const [rows] = await masterPool.query('SELECT * FROM super_admin_roles WHERE id = ?', [roleId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Role not found.' });

        const existing = rows[0];
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Role name is required.' });
        }
        const [dup] = await masterPool.query('SELECT id FROM super_admin_roles WHERE LOWER(name) = ? AND id != ?', [name.trim().toLowerCase(), roleId]);
        if (dup.length > 0) {
            return res.status(400).json({ error: `Role '${name.trim()}' already exists.` });
        }

        const finalPerms = existing.is_system
            ? DEFAULT_FULL_PERMISSIONS
            : (typeof permissions === 'object' && permissions ? permissions : parseRolePermissions(existing.permissions));

        await masterPool.query(
            'UPDATE super_admin_roles SET name = ?, description = ?, permissions = ? WHERE id = ?',
            [existing.is_system ? existing.name : name.trim(), description.trim(), JSON.stringify(finalPerms), roleId]
        );
        return res.json({ success: true, message: `Role '${existing.is_system ? existing.name : name.trim()}' updated.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * DELETE /api/saas/admin/roles/:id
 */
router.delete('/admin/roles/:id', verifySuperAdmin, requireSuperPerm('roles', 'delete'), async (req, res) => {
    try {
        const roleId = Number(req.params.id);
        const [rows] = await masterPool.query('SELECT * FROM super_admin_roles WHERE id = ?', [roleId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Role not found.' });
        if (rows[0].is_system) {
            return res.status(400).json({ error: 'The built-in Super Admin system role cannot be deleted.' });
        }
        const [[assigned]] = await masterPool.query('SELECT COUNT(*) AS c FROM super_admins WHERE role_id = ?', [roleId]);
        if (assigned.c > 0) {
            return res.status(400).json({ error: `Cannot delete role '${rows[0].name}' because ${assigned.c} user(s) are assigned to it.` });
        }
        await masterPool.query('DELETE FROM super_admin_roles WHERE id = ?', [roleId]);
        return res.json({ success: true, message: `Role '${rows[0].name}' deleted.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// =============================================================================
// SUPER ADMIN SETTINGS & TELEGRAM BOT NOTIFICATIONS (Master DB)
// =============================================================================

/**
 * GET /api/saas/admin/settings
 */
router.get('/admin/settings', verifySuperAdmin, requireSuperPerm('settings', 'view'), async (req, res) => {
    try {
        const [rows] = await masterPool.query('SELECT * FROM super_admin_settings WHERE id = 1 LIMIT 1');
        const cfg = rows[0] || {
            telegram_bot_token: '',
            telegram_chat_id: '',
            notify_on_new_app_request: 1,
            notify_on_new_user: 1,
            notify_on_approve: 1
        };
        return res.json({
            settings: {
                telegram_bot_token: cfg.telegram_bot_token || '',
                telegram_chat_id: cfg.telegram_chat_id || '',
                notify_on_new_app_request: !!cfg.notify_on_new_app_request,
                notify_on_new_user: !!cfg.notify_on_new_user,
                notify_on_approve: !!cfg.notify_on_approve
            }
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/saas/admin/settings
 */
router.put('/admin/settings', verifySuperAdmin, requireSuperPerm('settings', 'edit'), async (req, res) => {
    try {
        const {
            telegram_bot_token = '',
            telegram_chat_id = '',
            notify_on_new_app_request = true,
            notify_on_new_user = true,
            notify_on_approve = true
        } = req.body;

        await masterPool.query(`
            INSERT INTO super_admin_settings (id, telegram_bot_token, telegram_chat_id, notify_on_new_app_request, notify_on_new_user, notify_on_approve)
            VALUES (1, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                telegram_bot_token = VALUES(telegram_bot_token),
                telegram_chat_id = VALUES(telegram_chat_id),
                notify_on_new_app_request = VALUES(notify_on_new_app_request),
                notify_on_new_user = VALUES(notify_on_new_user),
                notify_on_approve = VALUES(notify_on_approve)
        `, [
            String(telegram_bot_token).trim(),
            String(telegram_chat_id).trim(),
            notify_on_new_app_request ? 1 : 0,
            notify_on_new_user ? 1 : 0,
            notify_on_approve ? 1 : 0
        ]);

        return res.json({ success: true, message: 'SuperAdmin Telegram settings saved successfully!' });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/settings/detect-telegram-chats
 * Calls Telegram Bot API getUpdates to detect recent senders & Chat IDs (just like Nine BMG)
 */
router.post('/admin/settings/detect-telegram-chats', verifySuperAdmin, requireSuperPerm('settings', 'edit'), async (req, res) => {
    try {
        let botToken = (req.body?.telegram_bot_token || '').trim();
        const forceDropWebhook = !!req.body?.forceDropWebhook;

        if (!botToken) {
            const [rows] = await masterPool.query('SELECT telegram_bot_token FROM super_admin_settings WHERE id = 1 LIMIT 1');
            if (rows.length) botToken = (rows[0].telegram_bot_token || '').trim();
        }
        if (!botToken) {
            return res.status(400).json({ error: 'Please enter your Telegram Bot Token first.' });
        }

        if (forceDropWebhook) {
            try {
                await axios.post(`https://api.telegram.org/bot${botToken}/deleteWebhook`, { drop_pending_updates: false }, { timeout: 8000 });
            } catch (_) {}
        }

        let botInfo = null;
        try {
            const meRes = await axios.get(`https://api.telegram.org/bot${botToken}/getMe`, { timeout: 8000 });
            botInfo = meRes.data?.result || null;
        } catch (meErr) {
            return res.status(400).json({ error: `Invalid Bot Token: ${meErr.response?.data?.description || meErr.message}` });
        }

        let updatesRes;
        try {
            updatesRes = await axios.get(`https://api.telegram.org/bot${botToken}/getUpdates`, {
                params: { limit: 100 },
                timeout: 10000
            });
        } catch (updErr) {
            const desc = updErr.response?.data?.description || updErr.message;
            if (/webhook/i.test(desc)) {
                return res.status(409).json({
                    error: 'This bot currently has an active webhook. Click "Sync Directly" to clear the webhook and detect recent Chat IDs.',
                    canForceDrop: true
                });
            }
            return res.status(400).json({ error: `Telegram API error: ${desc}` });
        }

        const updates = Array.isArray(updatesRes.data?.result) ? updatesRes.data.result : [];
        const chatMap = new Map();

        for (const u of updates) {
            const msg = u.message || u.edited_message || u.channel_post || u.my_chat_member?.chat ? (u.message || u.edited_message || u.channel_post) : null;
            const chat = msg?.chat || u.my_chat_member?.chat || u.callback_query?.message?.chat;
            if (!chat || chat.id === undefined) continue;
            const idStr = String(chat.id);
            const ts = (msg?.date || u.my_chat_member?.date || Math.floor(Date.now() / 1000)) * 1000;
            const existing = chatMap.get(idStr);
            if (!existing || ts >= existing.date) {
                chatMap.set(idStr, {
                    chatId: idStr,
                    type: chat.type || 'private',
                    firstName: chat.first_name || msg?.from?.first_name || '',
                    lastName: chat.last_name || msg?.from?.last_name || '',
                    username: chat.username || msg?.from?.username || '',
                    title: chat.title || '',
                    text: msg?.text || msg?.caption || (u.my_chat_member ? 'Bot added to chat' : '(message)'),
                    date: ts
                });
            }
        }

        const chats = Array.from(chatMap.values()).sort((a, b) => b.date - a.date);
        return res.json({
            success: true,
            botUsername: botInfo?.username || '',
            botName: botInfo?.first_name || '',
            chats
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/settings/test-telegram
 * Sends a test message to all configured Admin Chat IDs
 */
router.post('/admin/settings/test-telegram', verifySuperAdmin, requireSuperPerm('settings', 'edit'), async (req, res) => {
    try {
        let botToken = (req.body?.telegram_bot_token || '').trim();
        let rawChatIds = (req.body?.telegram_chat_id || '').trim();

        if (!botToken || !rawChatIds) {
            const [rows] = await masterPool.query('SELECT telegram_bot_token, telegram_chat_id FROM super_admin_settings WHERE id = 1 LIMIT 1');
            if (rows.length) {
                botToken = botToken || (rows[0].telegram_bot_token || '').trim();
                rawChatIds = rawChatIds || (rows[0].telegram_chat_id || '').trim();
            }
        }

        const chatIds = parseChatIds(rawChatIds);
        if (!botToken || chatIds.length === 0) {
            return res.status(400).json({ error: 'Please enter both Telegram Bot Token and at least one Admin Chat ID first.' });
        }

        const results = await Promise.allSettled(
            chatIds.map(chatId =>
                axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                    chat_id: chatId,
                    text: `✅ *NineSaaS SuperAdmin Connected!*\nTelegram Bot alerts are active.\n• Tested by: \`${req.superAdmin?.username || 'superadmin'}\``,
                    parse_mode: 'Markdown'
                }, { timeout: 10000 })
            )
        );

        const succeeded = results.filter(r => r.status === 'fulfilled').length;
        const failed = results.filter(r => r.status === 'rejected');

        if (succeeded === 0) {
            const firstErr = failed[0]?.reason?.response?.data?.description || failed[0]?.reason?.message || 'Failed to send';
            return res.status(400).json({ error: `Telegram error: ${firstErr}` });
        }

        return res.json({
            success: true,
            message: failed.length === 0
                ? `Test notification sent to ${succeeded} admin chat(s) successfully!`
                : `Sent to ${succeeded}/${chatIds.length} chat(s). (${failed.length} failed — ensure each admin sent /start to the bot.)`
        });
    } catch (err) {
        const tgErr = err.response?.data?.description || err.message;
        return res.status(400).json({ error: `Telegram error: ${tgErr}` });
    }
});

module.exports = router;
