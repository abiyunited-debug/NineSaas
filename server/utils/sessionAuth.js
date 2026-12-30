const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// Short-lived per-tenant cache of live user auth fingerprints (invalidated immediately on user/role updates)
const authFpCache = new Map(); // key: `${tenantKey}:${userId}` -> { exists, afp, role, roleId, ts }
const CACHE_TTL_MS = 10000;

let _warnedDefaultJwt = false;
function getJwtSecret() {
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0) {
        return process.env.JWT_SECRET.trim();
    }
    if (process.env.NODE_ENV === 'production') {
        throw new Error('FATAL: JWT_SECRET environment variable must be set in production.');
    }
    if (!_warnedDefaultJwt) {
        _warnedDefaultJwt = true;
        console.warn('[SECURITY WARNING] JWT_SECRET is not set. Using development fallback secret.');
    }
    return 'ninesaas_dev_only_jwt_secret_change_me';
}

function getLocalDayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function normalizePermissionsForHash(permissions) {
    if (!permissions) return '';
    if (typeof permissions === 'string') {
        try {
            return JSON.stringify(JSON.parse(permissions));
        } catch (_) {
            return permissions.trim();
        }
    }
    try {
        return JSON.stringify(permissions);
    } catch (_) {
        return String(permissions);
    }
}

/**
 * Deterministic 16-char SHA-256 fingerprint of a user's active role, role permissions, isActive state, and password hash.
 * Any change to roleId, role name, role permissions, isActive, or password immediately changes this fingerprint.
 */
function computeAuthFingerprint({ roleId, role, permissions, password, isActive }) {
    const permStr = normalizePermissionsForHash(permissions);
    const pwdTail = password ? String(password).slice(-12) : '';
    const activeFlag = isActive === undefined || isActive === null ? '1' : (isActive ? '1' : '0');
    const raw = `${roleId ?? ''}|${String(role || '').trim().toLowerCase()}|${permStr}|${pwdTail}|${activeFlag}`;
    return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

/**
 * Sign a daily-expiring JWT (max 24h + local calendar day stamp + auth fingerprint).
 */
function signAppToken(payload, { includeFingerprintFrom = null, expiresIn = '24h' } = {}) {
    const enriched = {
        ...payload,
        loginDay: getLocalDayKey()
    };
    if (includeFingerprintFrom) {
        enriched.afp = computeAuthFingerprint(includeFingerprintFrom);
    }
    return jwt.sign(enriched, getJwtSecret(), { expiresIn });
}

/**
 * Fetch and cache a user's live auth fingerprint from the current tenant DB.
 */
async function getLiveUserAuthState(db, tenantKey, userId) {
    const cacheKey = `${tenantKey || 'default'}:${userId}`;
    const cached = authFpCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts < CACHE_TTL_MS)) {
        return cached;
    }

    let rows;
    try {
        [rows] = await db.query(
            'SELECT u.id, u.roleId, u.password, u.isActive, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.id = ? LIMIT 1',
            [userId]
        );
    } catch (err) {
        // Fallback for non-inventory apps (e.g. Building/HR) whose users table may not yet have isActive
        if (err && err.code === 'ER_BAD_FIELD_ERROR') {
            [rows] = await db.query(
                'SELECT u.id, u.roleId, u.password, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.id = ? LIMIT 1',
                [userId]
            );
        } else {
            throw err;
        }
    }

    if (!rows || rows.length === 0) {
        const entry = { exists: false, isActive: false, afp: null, role: null, roleId: null, ts: Date.now() };
        authFpCache.set(cacheKey, entry);
        return entry;
    }

    const u = rows[0];
    const isActive = u.isActive === undefined || u.isActive === null ? true : Boolean(u.isActive);
    const entry = {
        exists: true,
        isActive,
        afp: computeAuthFingerprint({ ...u, isActive }),
        role: u.role,
        roleId: u.roleId,
        ts: Date.now()
    };
    authFpCache.set(cacheKey, entry);
    return entry;
}

function invalidateUserAuthCache(tenantKey = null, userId = null) {
    if (!tenantKey) {
        authFpCache.clear();
        return;
    }
    const prefix = `${tenantKey}:`;
    for (const k of authFpCache.keys()) {
        if (k.startsWith(prefix) && (!userId || k.endsWith(`:${userId}`))) {
            authFpCache.delete(k);
        }
    }
}

module.exports = {
    getJwtSecret,
    getLocalDayKey,
    computeAuthFingerprint,
    signAppToken,
    getLiveUserAuthState,
    invalidateUserAuthCache
};
