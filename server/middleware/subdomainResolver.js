const { masterPool, getTenantPool, tenantCache, asyncLocalStorage, getTenantAppsMap } = require('../config/tenantManager');

function decodeTokenPayload(req) {
    let rawToken = null;
    const rawAuth = req.headers['authorization'] || req.headers['http_authorization'] || req.headers['x-auth-token'] || req.headers['x-access-token'];
    if (rawAuth && typeof rawAuth === 'string') {
        rawToken = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();
    }
    if (!rawToken && req.headers.cookie) {
        const match = req.headers.cookie.match(/token=([^;]+)/);
        if (match) rawToken = decodeURIComponent(match[1]).trim();
    }
    if (!rawToken || rawToken === 'null' || rawToken === 'undefined') return null;
    try {
        const jwt = require('jsonwebtoken');
        return jwt.decode(rawToken);
    } catch (_) {
        return null;
    }
}

function detectAppFromRequest(req, tenant) {
    const p = req.path || '';
    if (p.startsWith('/inv/') || p === '/inv') return 'inventory';
    if (p.startsWith('/bmg/') || p === '/bmg') return 'building';
    if (p.startsWith('/hr/') || p === '/hr' || p.startsWith('/attendance/bridge')) return 'hr';

    const hdrApp = String(req.headers['x-app-type'] || req.query?.appType || '').trim().toLowerCase();
    if (hdrApp && tenant?.apps && tenant.apps[hdrApp]) {
        return hdrApp;
    }

    const decoded = decodeTokenPayload(req);
    const tokenApp = String(decoded?.appType || '').trim().toLowerCase();
    if (tokenApp && tenant?.apps && tenant.apps[tokenApp]) {
        return tokenApp;
    }

    return String(tenant?.app_type || 'inventory').trim().toLowerCase();
}

/**
 * Extracts and normalizes the subdomain from the incoming request.
 * Handles:
 * - Direct HTTP headers: Host, X-Forwarded-Host, X-Tenant-Subdomain
 * - Both production (company.yourdomain.com) and local development (company.localhost:5000)
 */
function extractSubdomain(req) {
    // 0. Body override (strictly workspace/subdomain; never req.body.tenant which collides with BMG renter payloads)
    if (req.body && (req.body.workspace || req.body.subdomain)) {
        return String(req.body.workspace || req.body.subdomain).trim().toLowerCase();
    }

    // 1. Query parameter override (e.g. ?workspace=acme or ?tenant=acme)
    if (req.query && (req.query.workspace || req.query.tenant)) {
        return String(req.query.workspace || req.query.tenant).trim().toLowerCase();
    }

    // 2. Explicit override header (useful for testing, mobile apps, or local dev)
    const headerOverride = req.headers['x-tenant-subdomain'] || req.headers['x-workspace'];
    if (headerOverride && typeof headerOverride === 'string') {
        return headerOverride.trim().toLowerCase();
    }

    // 3. Cookie override
    if (req.headers.cookie) {
        const match = req.headers.cookie.match(/tenant_subdomain=([^;]+)/);
        if (match) return decodeURIComponent(match[1]).trim().toLowerCase();
    }

    // 4. JWT Token fallback (if user is authenticated)
    const rawAuth = req.headers['authorization'] || req.headers['http_authorization'] || req.headers['x-auth-token'] || req.headers['x-access-token'];
    if (rawAuth && typeof rawAuth === 'string') {
        try {
            const token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();
            const jwt = require('jsonwebtoken');
            const decoded = jwt.decode(token);
            if (decoded && decoded.subdomain) {
                return decoded.subdomain.trim().toLowerCase();
            }
        } catch (_) {}
    }

    // 5. Parse from Host header
    const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
    const hostWithoutPort = rawHost.split(':')[0].toLowerCase();

    // Check if host is raw IP or localhost root
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(hostWithoutPort) || hostWithoutPort === 'localhost') {
        if (process.env.DEFAULT_TENANT) {
            return process.env.DEFAULT_TENANT.trim().toLowerCase();
        }
        return null;
    }

    const parts = hostWithoutPort.split('.');

    // Case: company.localhost
    if (parts.length === 2 && parts[1] === 'localhost') {
        return parts[0];
    }

    // Case: company.yourdomain.com (3 parts or more)
    if (parts.length >= 3) {
        return parts[0];
    }

    return process.env.DEFAULT_TENANT ? process.env.DEFAULT_TENANT.trim().toLowerCase() : null;
}

/**
 * Middleware: Subdomain & Multi-Tenant Database Resolver
 */
async function subdomainResolver(req, res, next) {
    try {
        const subdomain = extractSubdomain(req);

        // System subdomains / Root domain -> Root Portal or Super Admin
        const SYSTEM_SUBDOMAINS = new Set(['www', 'app', 'portal', 'api', 'static']);

        if (!subdomain || SYSTEM_SUBDOMAINS.has(subdomain)) {
            req.isPortal = true;
            req.subdomain = null;
            return next();
        }

        if (subdomain === 'admin' || subdomain === 'superadmin') {
            req.isSuperAdmin = true;
            req.subdomain = 'admin';
            return next();
        }

        // It is a company tenant subdomain (e.g. 'acme', 'pharma')
        req.subdomain = subdomain;

        // Check memory cache first
        let tenant = tenantCache.get(subdomain);

        if (!tenant) {
            const [rows] = await masterPool.query(
                'SELECT id, company_name, subdomain, db_name, status, license_expires_at, license_note, plan, app_type, owner_name, owner_email FROM tenants WHERE subdomain = ?',
                [subdomain]
            );

            if (rows.length === 0) {
                if (req.path.startsWith('/license') || req.path.startsWith('/saas') || req.path.startsWith('/health')) {
                    req.isPortal = true;
                    req.subdomain = null;
                    return next();
                }
                return res.status(404).json({
                    error: `Workspace '${subdomain}' does not exist.`,
                    code: 'TENANT_NOT_FOUND',
                    subdomain
                });
            }

            tenant = rows[0];
            const { apps, enabledApps } = await getTenantAppsMap(tenant.id, tenant.app_type, tenant.db_name);
            tenant.apps = apps;
            tenant.enabled_apps = enabledApps;
            tenantCache.set(subdomain, tenant);
        }

        // Validate tenant status
        if (tenant.status === 'pending') {
            return res.status(403).json({
                error: `Workspace '${tenant.company_name}' is currently pending administrator approval.`,
                code: 'TENANT_PENDING',
                company_name: tenant.company_name,
                subdomain
            });
        }

        if (tenant.status === 'suspended') {
            return res.status(403).json({
                error: `Workspace '${tenant.company_name}' has been suspended. Please contact customer support.`,
                code: 'TENANT_SUSPENDED',
                company_name: tenant.company_name,
                subdomain
            });
        }

        if (tenant.status === 'rejected') {
            return res.status(403).json({
                error: `Workspace application for '${tenant.company_name}' was declined.`,
                code: 'TENANT_REJECTED',
                company_name: tenant.company_name,
                subdomain
            });
        }

        // SuperAdmin-managed subscription expiration check
        if (tenant.license_expires_at) {
            const expTime = new Date(tenant.license_expires_at).getTime();
            if (!Number.isNaN(expTime) && expTime < Date.now()) {
                return res.status(403).json({
                    error: `Subscription for '${tenant.company_name}' expired on ${new Date(expTime).toLocaleDateString()}. Please contact your administrator to renew.`,
                    code: 'TENANT_EXPIRED',
                    company_name: tenant.company_name,
                    expires_at: tenant.license_expires_at,
                    subdomain
                });
            }
        }

        // Resolve the exact per-app database for this request (/inv -> inventory DB, /bmg -> building DB, /hr -> hr DB)
        const activeApp = detectAppFromRequest(req, tenant);
        if (
            Array.isArray(tenant.enabled_apps) &&
            tenant.enabled_apps.length > 0 &&
            (req.path.startsWith('/inv/') || req.path.startsWith('/bmg/') || req.path.startsWith('/hr/')) &&
            !tenant.enabled_apps.includes(activeApp)
        ) {
            return res.status(403).json({
                error: `The '${activeApp}' module is disabled for '${tenant.company_name}'. Please contact your administrator.`,
                code: 'APP_DISABLED',
                company_name: tenant.company_name,
                app: activeApp,
                subdomain
            });
        }
        const targetDbName = (tenant.apps && tenant.apps[activeApp]) || tenant.db_name;
        const tenantPool = await getTenantPool(targetDbName);

        req.tenant = tenant;
        req.activeApp = activeApp;
        req.db = tenantPool;

        // Run the entire rest of the request within AsyncLocalStorage
        // Any controller doing require('../config/db').query() will transparently query the active app's DB!
        asyncLocalStorage.run({ db: tenantPool, tenant, activeApp }, () => {
            next();
        });
    } catch (err) {
        console.error('[SUBDOMAIN RESOLVER ERROR]', err);
        return res.status(500).json({
            error: 'Failed to resolve company workspace. Please try again.',
            code: 'TENANT_RESOLVER_ERROR'
        });
    }
}

module.exports = { subdomainResolver, extractSubdomain };

