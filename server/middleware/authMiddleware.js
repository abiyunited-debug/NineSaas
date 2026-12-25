const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { getPluginAppsToMount } = require('../apps/registry');
const { getJwtSecret, getLocalDayKey, getLiveUserAuthState } = require('../utils/sessionAuth');

const PUBLIC_SEGMENTS = ['/auth', '/license', '/telegram', '/saas', '/health', '/attendance/bridge/ping', '/attendance/bridge/sync', '/attendance/bridge/sync-users', '/attendance/bridge/download', '/attendance/bridge/commands/pending'];

function matchesPublicBridgeResult(p) {
    return /^\/attendance\/bridge\/commands\/\d+\/result\/?$/.test(p);
}

function isPublicApiPath(reqPath) {
    if (PUBLIC_SEGMENTS.some(seg => reqPath.startsWith(seg)) || matchesPublicBridgeResult(reqPath)) return true;
    // Also bypass public endpoints for any registered plugin app (e.g. /bmg/auth, /bmg/license, /bmg/telegram, /bmg/health)
    for (const appDef of getPluginAppsToMount()) {
        if (reqPath.startsWith(appDef.apiPrefix + '/')) {
            const subPath = reqPath.slice(appDef.apiPrefix.length);
            if (PUBLIC_SEGMENTS.some(seg => subPath.startsWith(seg)) || matchesPublicBridgeResult(subPath)) {
                return true;
            }
        }
    }
    return false;
}

module.exports = async (req, res, next) => {
    const path = req.path;

    // Bypass auth for login, register, license, telegram bot webhooks, health, and saas portal
    if (isPublicApiPath(path)) {
        return next();
    }

    // Log all incoming headers for debugging
    const allHeaders = Object.keys(req.headers).join(', ');
    const authVal = req.headers['authorization'] || 'MISSING';
    console.log(`[AUTH] ${req.method} ${path} | Headers: ${allHeaders} | Auth: ${authVal.substring(0, 60)}`);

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

        // 1. Daily midnight cutoff check: force fresh sign-in on each new calendar day
        if (decoded.loginDay && decoded.loginDay !== getLocalDayKey()) {
            return res.status(401).json({
                code: 'SESSION_EXPIRED',
                message: 'Your daily session has expired. Please sign in again.'
            });
        }

        // 2. Live role / permissions / password / account verification for tenant app users
        if (decoded.id && !decoded.isSuperAdmin) {
            try {
                const appKey = req.activeApp || decoded.appType || 'inventory';
                const tenantKey = `${req.tenant?.subdomain || decoded.subdomain || 'default'}:${appKey}`;
                const live = await getLiveUserAuthState(db, tenantKey, decoded.id);
                if (!live.exists) {
                    return res.status(401).json({
                        code: 'USER_REMOVED',
                        message: 'Your account is no longer active. Please contact your administrator.'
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
                // Only skip live check if this route has no tenant DB context (e.g., master-only endpoint)
                if (req.tenant) {
                    console.error(`[AUTH] Live session check warning on ${path}:`, dbErr.message);
                }
            }
        }

        req.user = decoded;
        console.log(`[AUTH] OK - user: ${decoded.username} on ${path}`);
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
