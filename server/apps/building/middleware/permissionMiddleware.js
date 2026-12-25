const db = require('../config/db');

// Cache role permissions for 30 seconds to minimize DB hits
const roleCache = new Map();
const CACHE_TTL_MS = 30000;

async function getRolePermissions(roleId) {
    if (!roleId) return null;
    const cached = roleCache.get(roleId);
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
    roleCache.set(roleId, { permissions, timestamp: Date.now() });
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

            const perms = await getRolePermissions(req.user.roleId);
            if (!perms) {
                return res.status(403).json({ message: 'Role has no permissions assigned.' });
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

module.exports = { requirePermission };
