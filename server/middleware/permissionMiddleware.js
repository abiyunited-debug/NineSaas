const db = require('../config/db');

// Cache role permissions for 30 seconds to minimize DB hits
const roleCache = new Map();
const CACHE_TTL_MS = 30000;

async function getRolePermissions(roleId, tenantKey = 'default') {
    if (!roleId) return null;
    const cacheKey = `${tenantKey || 'default'}:${roleId}`;
    const cached = roleCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
        return cached.permissions;
    }
    const [rows] = await db.query('SELECT permissions FROM roles WHERE roleId = ?', [roleId]);
    if (rows.length === 0) return null;
    let permissions = rows[0].permissions;
    if (typeof permissions === 'string') {
        try {
            permissions = JSON.parse(permissions);
        } catch (e) {
            permissions = {};
        }
    }
    roleCache.set(cacheKey, { permissions, timestamp: Date.now() });
    return permissions;
}

/**
 * Middleware generator to enforce module action permissions.
 * @param {string} module - e.g. 'sales', 'inventory', 'purchases', 'deliveries'
 * @param {string} action - e.g. 'view', 'add', 'edit', 'delete'
 */
function requirePermission(module, action) {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({ message: 'Authentication required' });
            }

            // Admins implicitly have all permissions
            if (req.user.role && req.user.role.toLowerCase() === 'admin') {
                return next();
            }

            const tenantKey = req.tenant?.subdomain || req.user?.subdomain || 'default';
            const perms = await getRolePermissions(req.user.roleId, tenantKey);
            if (!perms) {
                return res.status(403).json({ message: 'Role has no permissions assigned.' });
            }

            // Support legacy array permissions (e.g. ["*"] or ["sales", "inventory"])
            if (Array.isArray(perms)) {
                if (perms.includes('*') || perms.includes(module)) {
                    return next();
                }
                return res.status(403).json({
                    message: `Permission denied: you do not have permission to ${action} ${module}.`
                });
            }

            const modPerm = perms[module];
            if (!modPerm || !modPerm[action]) {
                return res.status(403).json({
                    message: `Permission denied: you do not have permission to ${action} ${module}.`
                });
            }

            next();
        } catch (err) {
            console.error(`Permission check error (${module}:${action}):`, err);
            return res.status(500).json({ message: 'Error checking permissions' });
        }
    };
}

function clearRolePermissionCache(roleId = null) {
    if (roleId !== null && roleId !== undefined) {
        const suffix = `:${roleId}`;
        for (const k of roleCache.keys()) {
            if (k === String(roleId) || k === Number(roleId) || String(k).endsWith(suffix)) {
                roleCache.delete(k);
            }
        }
    } else {
        roleCache.clear();
    }
}

function requireAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
    }
    const role = String(req.user.role || '').trim().toLowerCase();
    if (role === 'admin' || req.user.isSuperAdmin === true) {
        return next();
    }
    return res.status(403).json({ message: 'Permission denied: administrator privileges required.' });
}

module.exports = { requirePermission, requireAdmin, getRolePermissions, clearRolePermissionCache };
