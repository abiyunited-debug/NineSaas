const db = require('../config/db');
const bcrypt = require('bcrypt');
const { invalidateUserAuthCache } = require('../../../utils/sessionAuth');
const { clearRolePermissionCache } = require('../../../middleware/permissionMiddleware');
const { syncUserAcrossApps } = require('../../../utils/multiAppUserSync');

const getTenantKey = (req) => {
    const sub = req.tenant?.subdomain || req.user?.subdomain || null;
    if (!sub) return null;
    return `${sub}:${req.activeApp || 'building'}`;
};

exports.getUsers = async (req, res) => {
    try {
        const [users] = await db.query(
            'SELECT u.id, u.firstName, u.lastName, u.username, u.roleId, r.role FROM users u left JOIN roles r ON u.roleId = r.roleId'
        );
        res.json(users);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getRoles = async (req, res) => {
    try {
        const [roles] = await db.query('SELECT * FROM roles');
        res.json(roles);
    } catch (error) {
        console.error('getRoles Error:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.createRole = async (req, res) => {
    try {
        const { role, permissions } = req.body;
        if (!role) return res.status(400).json({ message: 'Role name is required' });
        
        let permissionsStr = permissions ? JSON.stringify(permissions) : null;
        
        await db.query('INSERT INTO roles (role, permissions) VALUES (?, ?)', [role, permissionsStr]);
        res.status(201).json({ message: 'Role created successfully' });
    } catch (error) {
        console.error('createRole Error:', error);
        if (error.code === 'ER_DUP_ENTRY') return res.status(400).json({ message: 'Role already exists' });
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.deleteRole = async (req, res) => {
    try {
        await db.query('DELETE FROM roles WHERE roleId=?', [req.params.id]);
        invalidateUserAuthCache(getTenantKey(req));
        clearRolePermissionCache(req.params.id);
        res.json({ message: 'Role deleted' });
    } catch (error) {
        console.error('deleteRole Error:', error);
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(400).json({ message: 'Cannot delete this role because it is assigned to one or more users.' });
        }
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.updateRole = async (req, res) => {
    try {
        const { role, permissions } = req.body;
        if (!role) return res.status(400).json({ message: 'Role name is required' });
        
        let permissionsStr = permissions ? JSON.stringify(permissions) : null;
        
        await db.query('UPDATE roles SET role=?, permissions=? WHERE roleId=?', [role, permissionsStr, req.params.id]);
        invalidateUserAuthCache(getTenantKey(req));
        clearRolePermissionCache(req.params.id);
        res.json({ message: 'Role updated' });
    } catch (error) {
        console.error('updateRole Error:', error);
        if (error.code === 'ER_DUP_ENTRY') return res.status(400).json({ message: 'Role name already exists' });
        res.status(500).json({ message: 'Server error', error: error.message });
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

exports.createUser = async (req, res) => {
    try {
        const { firstName, lastName, username, password, roleId } = req.body;
        
        if (!isPasswordStrong(password)) {
            return res.status(400).json({ 
                message: 'Password is too weak. It must be at least 8 characters long and contain uppercase, lowercase, numbers, and special characters.' 
            });
        }

        const hash = await bcrypt.hash(password, 10);
        await db.query(
            'INSERT INTO users (firstName, lastName, username, password, roleId) VALUES (?, ?, ?, ?, ?)',
            [firstName, lastName, username, hash, roleId]
        );
        const syncRes = await syncUserAcrossApps(req, {
            username, firstName, lastName, passwordHash: hash,
            appAccess: req.body?.appAccess, syncToApps: req.body?.syncToApps
        });
        res.status(201).json({ message: 'User created', syncedApps: syncRes.syncedApps || [] });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(400).json({ message: 'Username exists' });
        res.status(500).json({ message: 'Server error' });
    }
};

exports.updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const { firstName, lastName, username, password, roleId } = req.body;
        
        const [[existing]] = await db.query('SELECT password FROM users WHERE id=?', [id]);
        let effectiveHash = existing?.password || null;
        if (password) {
            if (!isPasswordStrong(password)) {
                return res.status(400).json({ 
                    message: 'Password is too weak. It must be at least 8 characters long and contain uppercase, lowercase, numbers, and special characters.' 
                });
            }
            const hash = await bcrypt.hash(password, 10);
            effectiveHash = hash;
            await db.query(
                'UPDATE users SET firstName=?, lastName=?, username=?, password=?, roleId=? WHERE id=?',
                [firstName, lastName, username, hash, roleId, id]
            );
        } else {
            await db.query(
                'UPDATE users SET firstName=?, lastName=?, username=?, roleId=? WHERE id=?',
                [firstName, lastName, username, roleId, id]
            );
        }
        const syncRes = await syncUserAcrossApps(req, {
            username, firstName, lastName, passwordHash: effectiveHash,
            appAccess: req.body?.appAccess, syncToApps: req.body?.syncToApps
        });
        invalidateUserAuthCache(getTenantKey(req), id);
        res.json({ message: 'User updated', syncedApps: syncRes.syncedApps || [] });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

exports.deleteUser = async (req, res) => {
    try {
        const { id } = req.params;
        await db.query('DELETE FROM users WHERE id=?', [id]);
        invalidateUserAuthCache(getTenantKey(req), id);
        res.json({ message: 'User deleted' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};
