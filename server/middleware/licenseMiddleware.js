const db = require('../config/db');
const { decryptAndVerifyLicense, getSystemSignature } = require('../helpers/licenseHelper');

// Per-tenant license status cache: key = `${subdomain}:${appType}` -> { status, checkedAt }
const tenantLicenseCache = new Map();
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

function getTenantLicenseCacheKey(req) {
    const sub = req?.tenant?.subdomain || req?.subdomain || 'default';
    const app = req?.activeApp || req?.tenant?.app_type || 'inventory';
    return `${String(sub).toLowerCase()}:${String(app).toLowerCase()}`;
}

function verifyKeyObject(licenseKey) {
    const currentSignature = getSystemSignature();
    if (!licenseKey) {
        return { valid: false, reason: 'No license key found', systemSignature: currentSignature };
    }
    const result = decryptAndVerifyLicense(licenseKey);
    if (!result.valid) {
        return {
            valid: false,
            reason: result.reason,
            systemSignature: currentSignature,
            payload: result.payload
        };
    }
    if (result.payload.systemSignature !== 'ANY' && result.payload.systemSignature !== currentSignature) {
        return {
            valid: false,
            reason: 'Hardware signature mismatch',
            systemSignature: currentSignature,
            payload: result.payload
        };
    }
    return {
        valid: true,
        systemSignature: currentSignature,
        payload: result.payload
    };
}

async function checkLicenseStatus(req = null) {
    const cacheKey = getTenantLicenseCacheKey(req);
    const now = Date.now();
    const cached = tenantLicenseCache.get(cacheKey);
    if (cached && (now - cached.checkedAt < CACHE_DURATION)) {
        return cached.status;
    }

    try {
        const [[licRow]] = await db.query('SELECT licenseKey FROM license ORDER BY id DESC LIMIT 1');
        if (licRow && licRow.licenseKey) {
            const status = verifyKeyObject(licRow.licenseKey);
            tenantLicenseCache.set(cacheKey, { status, checkedAt: now });
            return status;
        }
        const missing = {
            valid: false,
            reason: 'No active license key configured for this workspace',
            systemSignature: getSystemSignature()
        };
        tenantLicenseCache.set(cacheKey, { status: missing, checkedAt: now });
        return missing;
    } catch (e) {
        console.warn(`[LICENSE] DB check failed for ${cacheKey}:`, e.message);
        if (cached && cached.status) {
            return cached.status;
        }
        return {
            valid: false,
            reason: 'Unable to verify workspace license',
            systemSignature: getSystemSignature()
        };
    }
}

function clearLicenseCache(newKey = null, req = null) {
    if (req) {
        const cacheKey = getTenantLicenseCacheKey(req);
        if (newKey) {
            tenantLicenseCache.set(cacheKey, { status: verifyKeyObject(newKey), checkedAt: Date.now() });
        } else {
            tenantLicenseCache.delete(cacheKey);
        }
        return;
    }
    tenantLicenseCache.clear();
}

async function licenseMiddleware(req, res, next) {
    const reqPath = (req.path || '').replace(/\/+$/, '') || '/';

    if (
        reqPath === '/license/status' ||
        reqPath.endsWith('/license/status') ||
        reqPath === '/license/activate' ||
        reqPath.endsWith('/license/activate') ||
        reqPath === '/auth/login' ||
        reqPath.endsWith('/auth/login') ||
        reqPath === '/auth/logout' ||
        reqPath.endsWith('/auth/logout') ||
        (req.method === 'POST' && (reqPath === '/telegram/webhook' || reqPath.endsWith('/telegram/webhook'))) ||
        reqPath.startsWith('/saas') ||
        reqPath.startsWith('/health') ||
        req.isPortal
    ) {
        return next();
    }

    // Do not allow ?workspace=superadmin on tenant API routes to bypass license checks
    if (!req.tenant) {
        return next();
    }

    const status = await checkLicenseStatus(req);
    if (!status.valid) {
        return res.status(402).json({
            error: 'License Required',
            message: `Your system subscription has expired or is inactive. Reason: ${status.reason}`,
            expired: true
        });
    }

    next();
}

module.exports = {
    licenseMiddleware,
    checkLicenseStatus,
    clearLicenseCache
};
