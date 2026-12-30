const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { signAppToken, getJwtSecret, getLocalDayKey, computeAuthFingerprint } = require('../utils/sessionAuth');
const axios = require('axios');
const {
    masterPool,
    invalidateTenantCache,
    ensureTenantAppsTable,
    getTenantAppsMap,
    closeTenantPool,
    validateSafeTenantDbName
} = require('../config/tenantManager');
const tenantProvisioner = require('../services/tenantProvisioner');
const cpanelService = require('../services/cpanelService');
const { extractSubdomain } = require('../middleware/subdomainResolver');
const { getAppDefinition, isValidAppType, getPublicAppsList } = require('../apps/registry');

// Reserved subdomains that customers cannot claim
const RESERVED_SUBDOMAINS = new Set([
    'admin', 'superadmin', 'api', 'app', 'www', 'mail', 'ftp', 'cpanel', 'whm',
    'webmail', 'test', 'demo', 'staging', 'dev', 'portal', 'static', 'auth',
    'billing', 'support', 'status'
]);

const ALLOWED_SUPER_MODULES = ['tenants', 'users', 'roles', 'settings', 'audit'];

const DEFAULT_FULL_PERMISSIONS = {
    tenants: { view: true, add: true, edit: true, delete: true },
    users: { view: true, add: true, edit: true, delete: true },
    roles: { view: true, add: true, edit: true, delete: true },
    settings: { view: true, add: true, edit: true, delete: true },
    audit: { view: true, add: false, edit: false, delete: false }
};

const DEFAULT_EMPTY_PERMISSIONS = {
    tenants: { view: false, add: false, edit: false, delete: false },
    users: { view: false, add: false, edit: false, delete: false },
    roles: { view: false, add: false, edit: false, delete: false },
    settings: { view: false, add: false, edit: false, delete: false },
    audit: { view: false, add: false, edit: false, delete: false }
};

function sanitizeRolePermissions(raw) {
    const out = {};
    for (const mod of ALLOWED_SUPER_MODULES) {
        const src = raw && typeof raw === 'object' ? raw[mod] : null;
        if (mod === 'audit') {
            out.audit = { view: Boolean(src?.view), add: false, edit: false, delete: false };
        } else {
            out[mod] = {
                view: Boolean(src?.view || src?.add || src?.edit || src?.delete),
                add: Boolean(src?.add),
                edit: Boolean(src?.edit),
                delete: Boolean(src?.delete)
            };
        }
    }
    return out;
}

function isStrongPassword(password) {
    if (!password || String(password).length < 8) return false;
    const p = String(password);
    return /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);
}

function maskBotToken(token) {
    const t = String(token || '').trim();
    if (!t) return '';
    if (t.length <= 8) return '••••••••';
    return `${t.slice(0, 4)}••••••••••••••${t.slice(-4)}`;
}

// Sliding in-memory login rate limiter (max 10 failed attempts per IP+username per 15 min)
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 10;

function getLoginAttemptKey(req, username) {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
    return `${ip}:${String(username || '').trim().toLowerCase()}`;
}

function checkLoginRateLimit(key) {
    const now = Date.now();
    const arr = (loginAttempts.get(key) || []).filter(ts => now - ts < LOGIN_WINDOW_MS);
    loginAttempts.set(key, arr);
    if (arr.length >= MAX_LOGIN_FAILURES) {
        const retryAfterSec = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - arr[0])) / 1000));
        return { blocked: true, retryAfterSec };
    }
    return { blocked: false, retryAfterSec: 0 };
}

function recordLoginFailure(key) {
    const now = Date.now();
    const arr = (loginAttempts.get(key) || []).filter(ts => now - ts < LOGIN_WINDOW_MS);
    arr.push(now);
    loginAttempts.set(key, arr);
}

function clearLoginFailures(key) {
    loginAttempts.delete(key);
}

let auditTableReady = false;
async function ensureSuperAdminAuditTable() {
    if (auditTableReady) return;
    try {
        await masterPool.query(`
            CREATE TABLE IF NOT EXISTS super_admin_audit_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                actor_id INT NULL,
                actor_username VARCHAR(100) NOT NULL,
                actor_role VARCHAR(100) NOT NULL,
                action VARCHAR(64) NOT NULL,
                target VARCHAR(255) NOT NULL,
                details TEXT NULL,
                severity ENUM('info','warning','critical') NOT NULL DEFAULT 'info',
                ip_address VARCHAR(64) NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_created_at (created_at),
                INDEX idx_severity (severity),
                INDEX idx_action (action)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
        await masterPool.query('ALTER TABLE super_admin_settings ADD COLUMN bot_username VARCHAR(120) NULL').catch(() => {});
        await masterPool.query('ALTER TABLE super_admin_settings ADD COLUMN notify_on_expiring_license TINYINT(1) NOT NULL DEFAULT 1').catch(() => {});
        await masterPool.query('ALTER TABLE super_admin_settings ADD COLUMN last_tested_at DATETIME NULL').catch(() => {});
        auditTableReady = true;
    } catch (err) {
        console.warn('[SUPERADMIN AUDIT INIT NOTICE]', err.message);
    }
}

async function recordSuperAudit(req, { action, target, details = null, severity = 'info' }) {
    try {
        await ensureSuperAdminAuditTable();
        const actor = req.superAdmin || {};
        const ip = req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || null;
        await masterPool.query(
            `INSERT INTO super_admin_audit_logs (actor_id, actor_username, actor_role, action, target, details, severity, ip_address)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                actor.id || null,
                actor.username || 'system',
                actor.role_name || 'Super Admin',
                String(action || 'ACTION').slice(0, 64),
                String(target || '—').slice(0, 255),
                details ? String(details) : null,
                ['info', 'warning', 'critical'].includes(severity) ? severity : 'info',
                ip ? String(ip).slice(0, 64) : null
            ]
        );
    } catch (err) {
        console.warn('[SUPERADMIN AUDIT WRITE NOTICE]', err.message);
    }
}

async function countActiveSystemSuperAdmins() {
    const [[row]] = await masterPool.query(`
        SELECT COUNT(*) AS cnt
        FROM super_admins sa
        JOIN super_admin_roles r ON sa.role_id = r.id
        WHERE r.is_system = 1 AND COALESCE(sa.status, 'active') = 'active'
    `);
    return Number(row?.cnt || 0);
}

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

        const attemptKey = getLoginAttemptKey(req, username);
        const limitState = checkLoginRateLimit(attemptKey);
        if (limitState.blocked) {
            res.set('Retry-After', String(limitState.retryAfterSec));
            return res.status(429).json({
                error: `Too many failed login attempts. Try again in ${Math.ceil(limitState.retryAfterSec / 60)} minute(s).`
            });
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
            recordLoginFailure(attemptKey);
            return res.status(401).json({ error: 'Invalid super admin credentials' });
        }

        const admin = rows[0];
        if (admin.account_status !== 'active') {
            recordLoginFailure(attemptKey);
            return res.status(403).json({ error: 'This Super Admin account is inactive. Contact an administrator.' });
        }

        const match = await bcrypt.compare(password, admin.password_hash);
        if (!match) {
            recordLoginFailure(attemptKey);
            return res.status(401).json({ error: 'Invalid super admin credentials' });
        }

        clearLoginFailures(attemptKey);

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
        await ensureTenantAppsTable();
        const {
            company_name,
            subdomain,
            owner_name,
            owner_email,
            owner_phone,
            admin_username = 'admin',
            admin_password,
            plan = 'Starter',
            license_expires_at = null,
            license_note = null,
            app_type = 'inventory',
            enabled_apps = null,
            provisionNow = false
        } = req.body;

        if (!company_name || !subdomain || !owner_name || !owner_email || !admin_password) {
            return res.status(400).json({ error: 'Company name, subdomain, owner name, email, and password are required.' });
        }

        if (!isStrongPassword(admin_password)) {
            return res.status(400).json({
                error: 'Initial admin password must be at least 8 characters and include uppercase, lowercase, number, and special character.'
            });
        }

        const requestedApps = Array.isArray(enabled_apps) && enabled_apps.length > 0
            ? [...new Set(enabled_apps.map(a => String(a || '').trim().toLowerCase()).filter(isValidAppType))]
            : [String(app_type || 'inventory').trim().toLowerCase()];

        if (requestedApps.length === 0 || !isValidAppType(requestedApps[0])) {
            return res.status(400).json({ error: `Unsupported application type '${app_type}'.` });
        }
        const resolvedAppType = requestedApps[0];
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

        let mysqlExpiry = null;
        if (license_expires_at && String(license_expires_at).trim() !== '') {
            const parsed = new Date(license_expires_at);
            if (Number.isNaN(parsed.getTime())) {
                return res.status(400).json({ error: 'Invalid license_expires_at date.' });
            }
            mysqlExpiry = parsed.toISOString().slice(0, 19).replace('T', ' ');
        }

        const passwordHash = await bcrypt.hash(admin_password, 10);
        const dbName = tenantProvisioner.getTenantDbName(cleanSub);

        const [result] = await masterPool.query(`
            INSERT INTO tenants (
                company_name, subdomain, db_name, owner_name, owner_email, owner_phone,
                admin_username, admin_password_hash, status, plan, license_expires_at, license_note, app_type
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)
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
            mysqlExpiry,
            license_note ? String(license_note).trim().slice(0, 255) : null,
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
            await masterPool.query('UPDATE tenant_apps SET provisioned_at = NOW() WHERE tenant_id = ? AND status = "active"', [tenantId]).catch(() => {});
            const appNames = requestedApps.map(id => getAppDefinition(id).shortName).join(' + ');
            await recordSuperAudit(req, {
                action: 'TENANT_PROVISIONED',
                target: cleanSub,
                details: `Created & provisioned ${appNames} (${company_name.trim()})`,
                severity: 'info'
            });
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

        // Preserve ALL selected apps as status = 'pending' with deterministic db_name
        for (let i = 0; i < requestedApps.length; i++) {
            const appKey = requestedApps[i];
            const appDb = i === 0 ? dbName : tenantProvisioner.getAppDbName(cleanSub, appKey);
            await masterPool.query(
                `INSERT INTO tenant_apps (tenant_id, app_type, db_name, status)
                 VALUES (?, ?, ?, 'pending')
                 ON DUPLICATE KEY UPDATE db_name = VALUES(db_name), status = 'pending'`,
                [tenantId, appKey, appDb]
            );
        }

        const appNames = requestedApps.map(id => getAppDefinition(id).shortName).join(' + ');
        await recordSuperAudit(req, {
            action: 'TENANT_CREATED',
            target: cleanSub,
            details: `Queued pending workspace (${appNames}) for ${company_name.trim()}`,
            severity: 'info'
        });

        sendSuperAdminTelegram(
            `🆕 *New Workspace Created (Pending)*\n` +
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
            provisioned: false,
            message: `${appNames} workspace '${cleanSub}' created as pending. Click Approve & Provision when ready.`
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
        await masterPool.query('UPDATE tenant_apps SET provisioned_at = NOW() WHERE tenant_id = ? AND app_type = ?', [tenantId, app_type]).catch(() => {});
        const appDef = getAppDefinition(app_type);
        await recordSuperAudit(req, {
            action: 'APP_PROVISIONED',
            target: `tenant:${tenantId}/${app_type}`,
            details: `Provisioned ${appDef.shortName} (${result.dbName || ''})`,
            severity: 'info'
        });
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
        await recordSuperAudit(req, {
            action: 'APP_TOGGLED',
            target: `${tRows[0].subdomain}/${appType}`,
            details: `Set app status to ${nextStatus}`,
            severity: nextStatus === 'disabled' ? 'warning' : 'info'
        });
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
        await ensureTenantAppsTable();
        const tenantId = Number(req.params.id);
        const [pendingApps] = await masterPool.query(
            "SELECT app_type, db_name FROM tenant_apps WHERE tenant_id = ? AND status = 'pending' ORDER BY id ASC",
            [tenantId]
        );

        const result = await tenantProvisioner.provisionTenant(tenantId);
        const primaryType = String(result.app_type || 'inventory').toLowerCase();

        const extraProvisioned = [];
        for (const pa of pendingApps) {
            const k = String(pa.app_type || '').toLowerCase();
            if (!k || k === primaryType) continue;
            const r = await tenantProvisioner.provisionAdditionalApp(tenantId, k, { customDbName: pa.db_name });
            extraProvisioned.push(r);
        }

        await masterPool.query(
            "UPDATE tenant_apps SET status = 'active', provisioned_at = NOW() WHERE tenant_id = ? AND status IN ('pending','active')",
            [tenantId]
        ).catch(() => {});
        invalidateTenantCache(result.subdomain);

        await recordSuperAudit(req, {
            action: 'TENANT_PROVISIONED',
            target: result.subdomain,
            details: `Approved & provisioned ${result.app_name}${extraProvisioned.length ? ` + ${extraProvisioned.length} queued app(s)` : ''}`,
            severity: 'info'
        });

        sendSuperAdminTelegram(
            `✅ *Workspace Approved & Activated*\n` +
            `• *App:* ${result.app_name}${extraProvisioned.length ? ` (+${extraProvisioned.length} apps)` : ''}\n` +
            `• *Subdomain:* \`${result.subdomain}\`\n` +
            `• *Database:* \`${result.dbName || ''}\`\n` +
            `• *Approved By:* ${req.superAdmin?.username || 'superadmin'}`,
            'notify_on_approve'
        );
        return res.json({
            success: true,
            message: `${result.app_name} workspace '${result.subdomain}' has been successfully provisioned and activated!`,
            details: result,
            extraApps: extraProvisioned
        });
    } catch (err) {
        console.error('[APPROVE TENANT ERROR]', err);
        return res.status(500).json({ error: 'Provisioning failed: ' + err.message });
    }
});

/**
 * POST /api/saas/admin/tenants/:id/suspend
 * Suspend or reactivate an already-provisioned tenant workspace (blocks pending/rejected)
 */
router.post('/admin/tenants/:id/suspend', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        const tenantId = req.params.id;
        const [rows] = await masterPool.query('SELECT subdomain, status FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Tenant not found' });

        const currentStatus = String(rows[0].status || '').toLowerCase();
        if (currentStatus === 'pending' || currentStatus === 'rejected') {
            return res.status(400).json({
                error: 'Pending workspaces must be approved and provisioned before suspending or activating.'
            });
        }

        const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
        await masterPool.query('UPDATE tenants SET status = ? WHERE id = ?', [newStatus, tenantId]);
        invalidateTenantCache(rows[0].subdomain);

        await recordSuperAudit(req, {
            action: newStatus === 'suspended' ? 'TENANT_SUSPENDED' : 'TENANT_REACTIVATED',
            target: rows[0].subdomain,
            details: `Workspace status changed from ${currentStatus} to ${newStatus}`,
            severity: newStatus === 'suspended' ? 'warning' : 'info'
        });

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
 * Super Admin updates plan, status (never bypassing pending provisioning), and subscription expiration
 */
router.patch('/admin/tenants/:id/license', verifySuperAdmin, requireSuperPerm('tenants', 'edit'), async (req, res) => {
    try {
        const tenantId = req.params.id;
        const { status, plan, license_expires_at, license_note } = req.body || {};

        const [rows] = await masterPool.query('SELECT id, subdomain, company_name, status, plan, license_expires_at, license_note FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Tenant not found' });

        const current = rows[0];
        const updates = [];
        const params = [];

        if (status !== undefined) {
            const cleanStatus = String(status).trim().toLowerCase();
            if (!['active', 'suspended'].includes(cleanStatus)) {
                return res.status(400).json({ error: "Status must be 'active' or 'suspended'." });
            }
            if (String(current.status || '').toLowerCase() === 'pending' && cleanStatus === 'active') {
                return res.status(400).json({ error: 'Pending workspaces cannot be activated via license edit. Approve & Provision first.' });
            }
            updates.push('status = ?');
            params.push(cleanStatus);
        }

        if (plan !== undefined && String(plan).trim() !== '') {
            updates.push('plan = ?');
            params.push(String(plan).trim().slice(0, 50));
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
            'SELECT id, company_name, subdomain, status, plan, license_expires_at, license_note FROM tenants WHERE id = ?',
            [tenantId]
        );

        await recordSuperAudit(req, {
            action: 'LICENSE_UPDATED',
            target: current.subdomain,
            details: `Plan: ${updated.plan}, Status: ${updated.status}, Expires: ${updated.license_expires_at || 'Perpetual'}`,
            severity: 'info'
        });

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
 * Safe multi-DB tenant deletion requiring confirmSubdomain + pool close + safe DB validation
 */
router.delete('/admin/tenants/:id', verifySuperAdmin, requireSuperPerm('tenants', 'delete'), async (req, res) => {
    try {
        await ensureTenantAppsTable();
        const tenantId = Number(req.params.id);
        const dropDb = req.query.dropDb === 'true' || req.body?.dropDb === true;
        const confirmSub = String(req.body?.confirmSubdomain || req.headers['x-confirm-subdomain'] || '').trim().toLowerCase();

        const [rows] = await masterPool.query('SELECT subdomain, db_name, company_name FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) return res.status(404).json({ error: 'Tenant not found' });

        const { subdomain, db_name, company_name } = rows[0];
        if (!confirmSub || confirmSub !== String(subdomain).trim().toLowerCase()) {
            return res.status(400).json({
                error: `Confirmation mismatch: provide confirmSubdomain matching '${subdomain}'.`
            });
        }

        const droppedDbs = [];
        if (dropDb) {
            const [appRows] = await masterPool.query(
                "SELECT db_name FROM tenant_apps WHERE tenant_id = ? AND status != 'pending' AND db_name IS NOT NULL AND db_name != ''",
                [tenantId]
            );
            const allDbs = new Set();
            if (db_name) allDbs.add(String(db_name).trim());
            for (const ar of appRows) allDbs.add(String(ar.db_name).trim());

            for (const dbToDrop of allDbs) {
                const check = validateSafeTenantDbName(dbToDrop);
                if (!check.ok) {
                    return res.status(400).json({ error: check.reason });
                }
            }

            for (const dbToDrop of allDbs) {
                await closeTenantPool(dbToDrop);
                try {
                    await masterPool.query(`DROP DATABASE IF EXISTS \`${dbToDrop}\`;`);
                    droppedDbs.push(dbToDrop);
                } catch (dropErr) {
                    if (cpanelService.isConfigured() && typeof cpanelService.deleteDatabase === 'function') {
                        await cpanelService.deleteDatabase(dbToDrop).catch(() => {});
                        droppedDbs.push(dbToDrop);
                    } else {
                        console.warn(`[WARN] Could not drop DB ${dbToDrop}:`, dropErr.message);
                    }
                }
            }
        }

        await masterPool.query('DELETE FROM tenant_apps WHERE tenant_id = ?', [tenantId]);
        await masterPool.query('DELETE FROM tenants WHERE id = ?', [tenantId]);
        invalidateTenantCache(subdomain);

        await recordSuperAudit(req, {
            action: 'TENANT_DELETED',
            target: subdomain,
            details: `Deleted '${company_name}' (${subdomain}). Dropped DBs: ${droppedDbs.length ? droppedDbs.join(', ') : 'None (preserved)'}`,
            severity: 'critical'
        });

        return res.json({
            success: true,
            droppedDatabases: droppedDbs,
            message: `Tenant '${subdomain}' deleted successfully.`
        });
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
        if (!role_id) {
            return res.status(400).json({ error: 'An explicit role_id is required.' });
        }
        if (!isStrongPassword(password)) {
            return res.status(400).json({
                error: 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.'
            });
        }

        const [[targetRole]] = await masterPool.query('SELECT id, name, COALESCE(is_system, 0) AS is_system FROM super_admin_roles WHERE id = ?', [Number(role_id)]);
        if (!targetRole) {
            return res.status(400).json({ error: 'Selected role does not exist.' });
        }
        if (targetRole.is_system && !req.superAdmin.is_system) {
            return res.status(403).json({ error: 'Only a System Super Admin can assign the System Super Admin role.' });
        }

        const cleanUser = username.trim().toLowerCase();
        const [dup] = await masterPool.query('SELECT id FROM super_admins WHERE LOWER(username) = ?', [cleanUser]);
        if (dup.length > 0) {
            return res.status(400).json({ error: `Username '${cleanUser}' is already taken.` });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const safeStatus = status === 'inactive' ? 'inactive' : 'active';

        const [result] = await masterPool.query(
            'INSERT INTO super_admins (username, password_hash, name, email, role, role_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [cleanUser, passwordHash, name.trim(), email ? email.trim().toLowerCase() : null, 'superadmin', targetRole.id, safeStatus]
        );
        await recordSuperAudit(req, {
            action: 'ADMIN_USER_SAVED',
            target: cleanUser,
            details: `Created portal operator '${name.trim()}' with role '${targetRole.name}' (${safeStatus})`,
            severity: targetRole.is_system ? 'warning' : 'info'
        });
        sendSuperAdminTelegram(
            `👤 *New SuperAdmin User Created*\n` +
            `• *Name:* ${name.trim()}\n` +
            `• *Username:* \`${cleanUser}\`\n` +
            `${email ? `• *Email:* ${email.trim().toLowerCase()}\n` : ''}` +
            `• *Role:* ${targetRole.name}\n` +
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

        const [existingRows] = await masterPool.query(`
            SELECT sa.*, COALESCE(r.is_system, 0) AS current_is_system
            FROM super_admins sa
            LEFT JOIN super_admin_roles r ON sa.role_id = r.id
            WHERE sa.id = ?
        `, [targetId]);
        if (existingRows.length === 0) return res.status(404).json({ error: 'User not found.' });
        const existing = existingRows[0];

        const resolvedRoleId = role_id ? Number(role_id) : existing.role_id;
        const [[newRole]] = await masterPool.query('SELECT id, name, COALESCE(is_system, 0) AS is_system FROM super_admin_roles WHERE id = ?', [resolvedRoleId]);
        if (!newRole) return res.status(400).json({ error: 'Selected role does not exist.' });

        if (!req.superAdmin.is_system && (existing.current_is_system || newRole.is_system)) {
            return res.status(403).json({ error: 'Only a System Super Admin can modify a System Super Admin user or assign the System role.' });
        }

        const cleanUser = username.trim().toLowerCase();
        const [dup] = await masterPool.query('SELECT id FROM super_admins WHERE LOWER(username) = ? AND id != ?', [cleanUser, targetId]);
        if (dup.length > 0) {
            return res.status(400).json({ error: `Username '${cleanUser}' is already used by another account.` });
        }

        const safeStatus = status === 'inactive' ? 'inactive' : 'active';
        if (targetId === req.superAdmin.id && safeStatus === 'inactive') {
            return res.status(400).json({ error: 'You cannot deactivate your own active session.' });
        }

        // Last active System Super Admin guard
        if (existing.current_is_system && (existing.status || 'active') === 'active') {
            if (safeStatus === 'inactive' || !newRole.is_system) {
                const activeSysAdmins = await countActiveSystemSuperAdmins();
                if (activeSysAdmins <= 1) {
                    return res.status(400).json({ error: 'Cannot deactivate or demote the last active System Super Admin.' });
                }
            }
        }

        if (password && password.trim()) {
            if (!isStrongPassword(password.trim())) {
                return res.status(400).json({
                    error: 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.'
                });
            }
            const passwordHash = await bcrypt.hash(password.trim(), 10);
            await masterPool.query(
                'UPDATE super_admins SET name = ?, username = ?, email = ?, password_hash = ?, role_id = ?, status = ? WHERE id = ?',
                [name.trim(), cleanUser, email ? email.trim().toLowerCase() : null, passwordHash, newRole.id, safeStatus, targetId]
            );
        } else {
            await masterPool.query(
                'UPDATE super_admins SET name = ?, username = ?, email = ?, role_id = ?, status = ? WHERE id = ?',
                [name.trim(), cleanUser, email ? email.trim().toLowerCase() : null, newRole.id, safeStatus, targetId]
            );
        }

        await recordSuperAudit(req, {
            action: 'ADMIN_USER_SAVED',
            target: cleanUser,
            details: `Updated operator '${name.trim()}' (role: ${newRole.name}, status: ${safeStatus})`,
            severity: safeStatus === 'inactive' ? 'warning' : 'info'
        });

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

        const [rows] = await masterPool.query(`
            SELECT sa.username, COALESCE(sa.status, 'active') AS status, COALESCE(r.is_system, 0) AS is_system
            FROM super_admins sa
            LEFT JOIN super_admin_roles r ON sa.role_id = r.id
            WHERE sa.id = ?
        `, [targetId]);
        if (rows.length === 0) return res.status(404).json({ error: 'User not found.' });
        const target = rows[0];

        if (target.is_system && !req.superAdmin.is_system) {
            return res.status(403).json({ error: 'Only a System Super Admin can delete a System Super Admin user.' });
        }
        if (target.is_system && target.status === 'active') {
            const activeSysAdmins = await countActiveSystemSuperAdmins();
            if (activeSysAdmins <= 1) {
                return res.status(400).json({ error: 'Cannot delete the last active System Super Admin account.' });
            }
        }

        await masterPool.query('DELETE FROM super_admins WHERE id = ?', [targetId]);
        await recordSuperAudit(req, {
            action: 'ADMIN_USER_DELETED',
            target: target.username,
            details: `Deleted portal operator '${target.username}'`,
            severity: 'warning'
        });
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
        const safePerms = (typeof permissions === 'object' && permissions)
            ? sanitizeRolePermissions(permissions)
            : DEFAULT_EMPTY_PERMISSIONS;

        if (!req.superAdmin.is_system) {
            for (const mod of ['users', 'roles']) {
                for (const act of ['add', 'edit', 'delete']) {
                    if (safePerms[mod]?.[act] && !req.superAdmin.permissions?.[mod]?.[act]) {
                        return res.status(403).json({ error: `Cannot grant '${mod}.${act}' privilege beyond your own role.` });
                    }
                }
            }
        }

        const [result] = await masterPool.query(
            'INSERT INTO super_admin_roles (name, description, permissions, is_system) VALUES (?, ?, ?, 0)',
            [name.trim(), description.trim(), JSON.stringify(safePerms)]
        );
        await recordSuperAudit(req, {
            action: 'ADMIN_ROLE_SAVED',
            target: name.trim(),
            details: `Created custom portal role '${name.trim()}'`,
            severity: 'info'
        });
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
        if (existing.is_system) {
            return res.status(403).json({ error: 'The built-in System Super Admin role is protected and cannot be modified.' });
        }
        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Role name is required.' });
        }
        const [dup] = await masterPool.query('SELECT id FROM super_admin_roles WHERE LOWER(name) = ? AND id != ?', [name.trim().toLowerCase(), roleId]);
        if (dup.length > 0) {
            return res.status(400).json({ error: `Role '${name.trim()}' already exists.` });
        }

        const finalPerms = (typeof permissions === 'object' && permissions)
            ? sanitizeRolePermissions(permissions)
            : sanitizeRolePermissions(parseRolePermissions(existing.permissions));

        if (!req.superAdmin.is_system) {
            for (const mod of ['users', 'roles']) {
                for (const act of ['add', 'edit', 'delete']) {
                    if (finalPerms[mod]?.[act] && !req.superAdmin.permissions?.[mod]?.[act]) {
                        return res.status(403).json({ error: `Cannot grant '${mod}.${act}' privilege beyond your own role.` });
                    }
                }
            }
        }

        await masterPool.query(
            'UPDATE super_admin_roles SET name = ?, description = ?, permissions = ? WHERE id = ?',
            [name.trim(), description.trim(), JSON.stringify(finalPerms), roleId]
        );
        await recordSuperAudit(req, {
            action: 'ADMIN_ROLE_SAVED',
            target: name.trim(),
            details: `Updated portal role '${name.trim()}'`,
            severity: 'info'
        });
        return res.json({ success: true, message: `Role '${name.trim()}' updated.` });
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
            return res.status(403).json({ error: 'The built-in System Super Admin role cannot be deleted.' });
        }
        const [[assigned]] = await masterPool.query('SELECT COUNT(*) AS c FROM super_admins WHERE role_id = ?', [roleId]);
        if (assigned.c > 0) {
            return res.status(409).json({ error: `Cannot delete role '${rows[0].name}' because ${assigned.c} user(s) are assigned to it.` });
        }
        await masterPool.query('DELETE FROM super_admin_roles WHERE id = ?', [roleId]);
        await recordSuperAudit(req, {
            action: 'ADMIN_ROLE_DELETED',
            target: rows[0].name,
            details: `Deleted portal role '${rows[0].name}'`,
            severity: 'warning'
        });
        return res.json({ success: true, message: `Role '${rows[0].name}' deleted.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// =============================================================================
// SUPER ADMIN AUDIT LOGS (Append-Only)
// =============================================================================
router.get('/admin/audit-logs', verifySuperAdmin, requireSuperPerm('audit', 'view'), async (req, res) => {
    try {
        await ensureSuperAdminAuditTable();
        const { severity, search, limit } = req.query;
        const safeLimit = Math.min(250, Math.max(1, parseInt(limit || '150', 10) || 150));

        let sql = 'SELECT * FROM super_admin_audit_logs WHERE 1=1';
        const params = [];
        if (severity && ['info', 'warning', 'critical'].includes(String(severity).toLowerCase())) {
            sql += ' AND severity = ?';
            params.push(String(severity).toLowerCase());
        }
        if (search && String(search).trim()) {
            const q = `%${String(search).trim()}%`;
            sql += ' AND (actor_username LIKE ? OR action LIKE ? OR target LIKE ? OR details LIKE ?)';
            params.push(q, q, q, q);
        }
        sql += ' ORDER BY created_at DESC, id DESC LIMIT ?';
        params.push(safeLimit);

        const [logs] = await masterPool.query(sql, params);
        return res.json({ logs });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// =============================================================================
// SUPER ADMIN SETTINGS & TELEGRAM BOT NOTIFICATIONS (Master DB)
// =============================================================================

/**
 * GET /api/saas/admin/settings (NEVER returns plaintext telegram_bot_token)
 */
router.get('/admin/settings', verifySuperAdmin, requireSuperPerm('settings', 'view'), async (req, res) => {
    try {
        await ensureSuperAdminAuditTable();
        const [rows] = await masterPool.query('SELECT * FROM super_admin_settings WHERE id = 1 LIMIT 1');
        const cfg = rows[0] || {};
        const token = String(cfg.telegram_bot_token || '').trim();
        return res.json({
            settings: {
                has_bot_token: Boolean(token),
                telegram_bot_token_masked: maskBotToken(token),
                bot_username: cfg.bot_username || '',
                telegram_chat_id: cfg.telegram_chat_id || '',
                notify_on_new_app_request: cfg.notify_on_new_app_request !== 0,
                notify_on_new_user: cfg.notify_on_new_user !== 0,
                notify_on_approve: cfg.notify_on_approve !== 0,
                notify_on_expiring_license: cfg.notify_on_expiring_license !== 0,
                last_tested_at: cfg.last_tested_at || null
            }
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * PUT /api/saas/admin/settings (Preserves existing token when blank; clears only if clear_bot_token: true)
 */
router.put('/admin/settings', verifySuperAdmin, requireSuperPerm('settings', 'edit'), async (req, res) => {
    try {
        await ensureSuperAdminAuditTable();
        const {
            telegram_bot_token = '',
            clear_bot_token = false,
            telegram_chat_id = '',
            notify_on_new_app_request = true,
            notify_on_new_user = true,
            notify_on_approve = true,
            notify_on_expiring_license = true
        } = req.body || {};

        const [existingRows] = await masterPool.query('SELECT telegram_bot_token, bot_username FROM super_admin_settings WHERE id = 1 LIMIT 1');
        const existingToken = existingRows.length ? String(existingRows[0].telegram_bot_token || '').trim() : '';
        const nextToken = clear_bot_token === true
            ? ''
            : (String(telegram_bot_token || '').trim() || existingToken);

        await masterPool.query(`
            INSERT INTO super_admin_settings (id, telegram_bot_token, telegram_chat_id, notify_on_new_app_request, notify_on_new_user, notify_on_approve, notify_on_expiring_license)
            VALUES (1, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                telegram_bot_token = VALUES(telegram_bot_token),
                telegram_chat_id = VALUES(telegram_chat_id),
                notify_on_new_app_request = VALUES(notify_on_new_app_request),
                notify_on_new_user = VALUES(notify_on_new_user),
                notify_on_approve = VALUES(notify_on_approve),
                notify_on_expiring_license = VALUES(notify_on_expiring_license)
        `, [
            nextToken,
            String(telegram_chat_id || '').trim(),
            notify_on_new_app_request ? 1 : 0,
            notify_on_new_user ? 1 : 0,
            notify_on_approve ? 1 : 0,
            notify_on_expiring_license ? 1 : 0
        ]);

        await recordSuperAudit(req, {
            action: 'TELEGRAM_UPDATED',
            target: 'super_admin_settings',
            details: clear_bot_token ? 'Cleared Telegram bot token' : 'Updated Telegram notification settings',
            severity: 'info'
        });

        return res.json({
            success: true,
            has_bot_token: Boolean(nextToken),
            telegram_bot_token_masked: maskBotToken(nextToken),
            message: 'SuperAdmin Telegram settings saved successfully!'
        });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

/**
 * POST /api/saas/admin/settings/detect-telegram-chats (Non-destructive: checks getWebhookInfo first!)
 */
router.post('/admin/settings/detect-telegram-chats', verifySuperAdmin, requireSuperPerm('settings', 'edit'), async (req, res) => {
    try {
        await ensureSuperAdminAuditTable();
        let botToken = (req.body?.telegram_bot_token || '').trim();
        const forceClearWebhook = !!(req.body?.forceClearWebhook || req.body?.forceDropWebhook);

        if (!botToken) {
            const [rows] = await masterPool.query('SELECT telegram_bot_token FROM super_admin_settings WHERE id = 1 LIMIT 1');
            if (rows.length) botToken = (rows[0].telegram_bot_token || '').trim();
        }
        if (!botToken) {
            return res.status(400).json({ error: 'Please enter or save your Telegram Bot Token first.' });
        }

        // Check active webhook first — NEVER silently delete production webhooks
        try {
            const whRes = await axios.get(`https://api.telegram.org/bot${botToken}/getWebhookInfo`, { timeout: 8000 });
            const activeUrl = whRes.data?.result?.url || '';
            if (activeUrl && !forceClearWebhook) {
                return res.status(409).json({
                    error: `An active webhook (${activeUrl}) is configured on this bot. Chat detection via getUpdates requires clearing it, which would pause webhook delivery. Pass forceClearWebhook only if you intend to switch to polling.`,
                    activeWebhookUrl: activeUrl,
                    canForceDrop: true
                });
            }
            if (activeUrl && forceClearWebhook) {
                await axios.post(`https://api.telegram.org/bot${botToken}/deleteWebhook`, { drop_pending_updates: false }, { timeout: 8000 });
            }
        } catch (whErr) {
            // Continue to getMe which will report invalid token clearly
        }

        let botInfo = null;
        try {
            const meRes = await axios.get(`https://api.telegram.org/bot${botToken}/getMe`, { timeout: 8000 });
            botInfo = meRes.data?.result || null;
            if (botInfo?.username) {
                await masterPool.query('UPDATE super_admin_settings SET bot_username = ? WHERE id = 1', [botInfo.username]).catch(() => {});
            }
        } catch (meErr) {
            return res.status(400).json({ error: `Invalid Bot Token: ${meErr.response?.data?.description || meErr.message}` });
        }

        const updatesRes = await axios.get(`https://api.telegram.org/bot${botToken}/getUpdates`, {
            params: { limit: 100 },
            timeout: 10000
        });

        const updates = Array.isArray(updatesRes.data?.result) ? updatesRes.data.result : [];
        const chatMap = new Map();

        for (const u of updates) {
            const msg = u.message || u.edited_message || u.channel_post || null;
            const chat = msg?.chat || u.my_chat_member?.chat || u.callback_query?.message?.chat;
            if (!chat || chat.id === undefined) continue;
            const idStr = String(chat.id);
            const ts = (msg?.date || u.my_chat_member?.date || Math.floor(Date.now() / 1000)) * 1000;
            const label = chat.title || [chat.first_name || msg?.from?.first_name, chat.last_name || msg?.from?.last_name].filter(Boolean).join(' ') || chat.username || idStr;
            const existing = chatMap.get(idStr);
            if (!existing || ts >= existing.date) {
                chatMap.set(idStr, {
                    chatId: idStr,
                    label,
                    type: chat.type || 'private',
                    username: chat.username || msg?.from?.username || '',
                    lastMessage: msg?.text || msg?.caption || (u.my_chat_member ? 'Bot added to chat' : '(message)'),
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
        return res.status(400).json({ error: err.response?.data?.description || err.message });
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

        await masterPool.query('UPDATE super_admin_settings SET last_tested_at = NOW() WHERE id = 1').catch(() => {});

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
