const db = require('../config/db');
const bcrypt = require('bcrypt');
const { invalidateUserAuthCache } = require('../../../utils/sessionAuth');
const { clearRolePermissionCache } = require('../../../middleware/permissionMiddleware');
const { syncUserAcrossApps } = require('../../../utils/multiAppUserSync');

const getTenantKey = (req) => {
    const sub = req.tenant?.subdomain || req.user?.subdomain || null;
    if (!sub) return null;
    return `${sub}:${req.activeApp || 'hr'}`;
};

exports.getUsers = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT u.id, u.firstName, u.lastName, u.username, u.roleId, u.created_at, r.role
            FROM users u
            LEFT JOIN roles r ON u.roleId = r.roleId
            ORDER BY u.id DESC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createUser = async (req, res) => {
    try {
        const { firstName, lastName, username, password, roleId } = req.body;
        if (!firstName || !username || !password) {
            return res.status(400).json({ message: 'First name, username, and password are required.' });
        }
        const hash = await bcrypt.hash(password, 10);
        const [result] = await db.query(
            'INSERT INTO users (firstName, lastName, username, password, roleId) VALUES (?, ?, ?, ?, ?)',
            [firstName.trim(), (lastName || '').trim(), username.trim(), hash, roleId || 2]
        );
        const syncRes = await syncUserAcrossApps(req, {
            username: username.trim(),
            firstName: firstName.trim(),
            lastName: (lastName || '').trim(),
            passwordHash: hash,
            appAccess: req.body?.appAccess,
            syncToApps: req.body?.syncToApps
        });
        res.status(201).json({ id: result.insertId, message: 'User created successfully', syncedApps: syncRes.syncedApps || [] });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateUser = async (req, res) => {
    try {
        const { firstName, lastName, username, password, roleId } = req.body;
        const [[existing]] = await db.query('SELECT password FROM users WHERE id = ?', [req.params.id]);
        let effectiveHash = existing?.password || null;
        if (password && password.trim()) {
            const hash = await bcrypt.hash(password.trim(), 10);
            effectiveHash = hash;
            await db.query(
                'UPDATE users SET firstName=?, lastName=?, username=?, password=?, roleId=? WHERE id=?',
                [firstName.trim(), (lastName || '').trim(), username.trim(), hash, roleId || 2, req.params.id]
            );
        } else {
            await db.query(
                'UPDATE users SET firstName=?, lastName=?, username=?, roleId=? WHERE id=?',
                [firstName.trim(), (lastName || '').trim(), username.trim(), roleId || 2, req.params.id]
            );
        }
        const syncRes = await syncUserAcrossApps(req, {
            username: username.trim(),
            firstName: firstName.trim(),
            lastName: (lastName || '').trim(),
            passwordHash: effectiveHash,
            appAccess: req.body?.appAccess,
            syncToApps: req.body?.syncToApps
        });
        invalidateUserAuthCache(getTenantKey(req), req.params.id);
        res.json({ message: 'User updated successfully', syncedApps: syncRes.syncedApps || [] });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteUser = async (req, res) => {
    try {
        if (Number(req.params.id) === Number(req.user?.id)) {
            return res.status(400).json({ message: 'You cannot delete your own active account.' });
        }
        await db.query('DELETE FROM users WHERE id = ?', [req.params.id]);
        invalidateUserAuthCache(getTenantKey(req), req.params.id);
        res.json({ message: 'User deleted' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getRoles = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM roles ORDER BY roleId ASC');
        res.json(rows.map(r => ({
            ...r,
            permissions: typeof r.permissions === 'string' ? JSON.parse(r.permissions) : r.permissions
        })));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
