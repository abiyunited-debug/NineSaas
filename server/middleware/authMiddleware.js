const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { getTenantPool } = require('../config/tenantManager');
const { getPluginAppsToMount } = require('../apps/registry');
const { getJwtSecret, getLocalDayKey, getLiveUserAuthState } = require('../utils/sessionAuth');

const PUBLIC_EXACT_OR_PREFIX = [
    '/auth/login',
    '/auth/logout',
    '/saas',
    '/health',
    '/attendance/bridge/ping',
    '/attendance/bridge/sync',
    '/attendance/bridge/sync-users',
    '/attendance/bridge/download',
    '/attendance/bridge/commands/pending'
];

function matchesPublicBridgeResult(p) {
    return /^\/attendance\/bridge\/commands\/\d+\/result\/?$/.test(p);
}

function isPublicSubPath(subPath, method) {
    const clean = (subPath || '').replace(/\/+$/, '') || '/';
    if (PUBLIC_EXACT_OR_PREFIX.some(seg => clean === seg || clean.startsWith(seg + '/'))) {
        return true;
    }
    if (matchesPublicBridgeResult(clean)) return true;
    // Allow unauthenticated POST /telegram/webhook (Telegram bot delivery only)
    if (method === 'POST' && clean === '/telegram/webhook') return true;
    return false;
}

function isPublicApiPath(reqPath, method) {
    if (isPublicSubPath(reqPath, method)) return true;
    // Also check registered plugin app prefixes (e.g. /inv/auth/login, /bmg/telegram/webhook)
    for (const appDef of getPluginAppsToMount()) {
        if (reqPath.startsWith(appDef.apiPrefix + '/')) {
            const subPath = reqPath.slice(appDef.apiPrefix.length);
            if (isPublicSubPath(subPath, method)) {
                return true;
            }
        }
    }
    return false;
}

module.exports = async (req, res, next) => {
    const path = req.path;

    // Bypass auth strictly for login/logout, GET /license/status, POST /telegram/webhook, health, bridge, and saas portal
    if (isPublicApiPath(path, req.method)) {
        return next();
    }

    // Extract token from every possible source
    const rawAuth = req.headers['authorization'] ||
        req.headers['http_authorization'] ||
        req.headers['x-auth-token'] ||
        req.headers['x-access-token'] ||
        req.headers['x-authorization'] ||
        req.query?.token;

    let token = null;
    if (rawAuth && typeof rawAuth === 'string') {
        token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();
    }

    // Also check cookie if present
    if (!token && req.headers['cookie']) {
        const cookieMatch = req.headers['cookie'].match(/token=([^;]+)/);
        if (cookieMatch) token = cookieMatch[1].trim();
    }

    if (!token || token === 'null' || token === 'undefined' || token === '') {
        console.log(`[AUTH] REJECTED - no token found on ${path}`);
        return res.status(401).json({ message: 'Authorization token required' });
    }

    try {
        const jwtSecret = getJwtSecret();
        const decoded = jwt.verify(token, jwtSecret);

        // 1. Strict tenant binding: prevent cross-tenant token replay via x-tenant-subdomain/query/body
        if (req.tenant && !decoded.isSuperAdmin) {
            const tokenSub = String(decoded.subdomain || '').trim().toLowerCase();
            const reqSub = String(req.tenant.subdomain || '').trim().toLowerCase();
            if (!tokenSub || tokenSub !== reqSub) {
                return res.status(403).json({
                    code: 'TENANT_MISMATCH',
                    message: 'Access denied: session token does not belong to this workspace.'
                });
            }
        }

        // 2. Daily midnight cutoff check: force fresh sign-in on each new calendar day
        if (decoded.loginDay && decoded.loginDay !== getLocalDayKey()) {
            return res.status(401).json({
                code: 'SESSION_EXPIRED',
                message: 'Your daily session has expired. Please sign in again.'
            });
        }

        // 2b. App-scope authorization guard for app-prefixed API paths (/inv/, /bmg/, /hr/)
        // Return 403 (never 401) so cross-app probes never destroy a valid session
        if (req.tenant && !decoded.isSuperAdmin && decoded.appType) {
            const isAppPrefixed =
                path.startsWith('/inv/') || path === '/inv' ||
                path.startsWith('/bmg/') || path === '/bmg' ||
                path.startsWith('/hr/') || path === '/hr';
            if (isAppPrefixed) {
                const tokenApp = String(decoded.appType).trim().toLowerCase();
                const reqApp = String(req.activeApp || '').trim().toLowerCase();
                if (reqApp && tokenApp !== reqApp) {
                    return res.status(403).json({
                        code: 'APP_MISMATCH',
                        message: 'Please switch to this application to access it.'
                    });
                }
            }
        }

        // 3. Live role / permissions / password / account verification against the TOKEN'S own app DB (fail closed)
        if (decoded.id && !decoded.isSuperAdmin && req.tenant) {
            try {
                const tokenApp = String(decoded.appType || req.activeApp || 'inventory').trim().toLowerCase();
                const tenantKey = `${req.tenant.subdomain}:${tokenApp}`;
                const tokenDbName = req.tenant.apps?.[tokenApp] || req.tenant.db_name;
                const tokenAppPool = tokenDbName ? await getTenantPool(tokenDbName) : db;
                const live = await getLiveUserAuthState(tokenAppPool, tenantKey, decoded.id);
                if (!live.exists) {
                    return res.status(401).json({
                        code: 'USER_REMOVED',
                        message: 'Your account is no longer active. Please contact your administrator.'
                    });
                }
                if (live.isActive === false) {
                    return res.status(401).json({
                        code: 'ACCOUNT_SUSPENDED',
                        message: 'Your account has been suspended. Please contact an administrator.'
                    });
                }
                if (decoded.afp && live.afp !== decoded.afp) {
                    return res.status(401).json({
                        code: 'ROLE_CHANGED',
                        message: 'Your role or permissions were updated. Please sign in again.'
                    });
                }
                // Even for legacy tokens issued before afp existed, verify roleId still matches
                if (!decoded.afp && decoded.roleId !== undefined && Number(live.roleId) !== Number(decoded.roleId)) {
                    return res.status(401).json({
                        code: 'ROLE_CHANGED',
                        message: 'Your role or permissions were updated. Please sign in again.'
                    });
                }
            } catch (dbErr) {
                console.error(`[AUTH] Live session verification failed on ${path}:`, dbErr.message);
                return res.status(503).json({
                    code: 'AUTH_CHECK_UNAVAILABLE',
                    message: 'Unable to verify your session right now. Please try again.'
                });
            }
        }

        req.user = decoded;
        next();
    } catch (err) {
        console.error(`[AUTH] JWT error on ${path}:`, err.message);
        return res.status(401).json({
            code: 'SESSION_EXPIRED',
            message: err.name === 'TokenExpiredError'
                ? 'Your daily session has expired. Please sign in again.'
                : 'Invalid or expired session. Please sign in again.'
        });
    }
};
