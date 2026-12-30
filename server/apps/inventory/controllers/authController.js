const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { signAppToken } = require('../../../utils/sessionAuth');
const { masterPool, getTenantPool } = require('../config/tenantManager');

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

        // If still no tenant, search across active tenants to find the matching user credentials
        if (!targetTenant) {
            const [activeTenants] = await masterPool.query(
                'SELECT id, company_name, subdomain, db_name, status, plan, app_type FROM tenants WHERE status = "active"'
            );
            
            for (const t of activeTenants) {
                try {
                    const pool = await getTenantPool(t.db_name);
                    const [candidateUsers] = await pool.query(
                        'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE username = ?',
                        [username]
                    );
                    if (candidateUsers.length > 0) {
                        const match = await bcrypt.compare(password, candidateUsers[0].password);
                        if (match) {
                            targetTenant = t;
                            tenantDb = pool;
                            break;
                        }
                    }
                } catch (e) {
                    // Try next tenant
                }
            }
        }

        if (!targetTenant || !tenantDb) {
            return res.status(401).json({ message: 'Invalid credentials or company workspace not found' });
        }

        const [users] = await tenantDb.query(
            'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE username = ?',
            [username]
        );

        if (users.length === 0) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const user = users[0];
        const match = await bcrypt.compare(password, user.password);

        if (!match) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        if (user.isActive === 0 || user.isActive === false) {
            return res.status(403).json({
                code: 'ACCOUNT_SUSPENDED',
                message: 'Your account has been suspended. Contact an administrator.'
            });
        }

        // Best-effort non-blocking lastLoginAt update
        tenantDb.query('UPDATE users SET lastLoginAt = NOW() WHERE id = ?', [user.id]).catch(() => {});

        let parsedPermissions = null;
        try {
            parsedPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions;
        } catch (e) {
            console.error('Error parsing permissions:', e);
        }

        const resolvedAppType = targetTenant.app_type || 'inventory';
        const token = signAppToken(
            {
                id: user.id,
                username: user.username,
                role: user.role,
                roleId: user.roleId,
                subdomain: targetTenant.subdomain,
                tenantId: targetTenant.id,
                appType: resolvedAppType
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
            user: { 
                id: user.id, 
                firstName: user.firstName, 
                lastName: user.lastName, 
                username: user.username, 
                role: user.role, 
                permissions: parsedPermissions 
            } 
        });
    } catch (error) {
        console.error('LOGIN ERROR:', error);
        res.status(500).json({ message: 'Server error', detail: error.message });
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
        const { getJwtSecret } = require('../../../utils/sessionAuth');
        const decoded = jwt.verify(token, getJwtSecret());

        const [users] = await db.query(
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
            app_type: req.tenant?.app_type || decoded.appType || 'inventory',
            company_name: req.tenant?.company_name || null,
            subdomain: req.tenant?.subdomain || decoded.subdomain || null
        });
    } catch (error) {
        res.status(401).json({ message: 'Invalid or expired token' });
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
        if (!req.user || String(req.user.role || '').trim().toLowerCase() !== 'admin') {
            return res.status(403).json({ message: 'Direct registration is disabled. Ask an administrator to create your account.' });
        }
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
