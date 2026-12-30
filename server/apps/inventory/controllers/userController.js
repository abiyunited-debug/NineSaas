const db = require('../config/db');
const bcrypt = require('bcrypt');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');
const { invalidateUserAuthCache } = require('../../../utils/sessionAuth');
const { clearRolePermissionCache } = require('../../../middleware/permissionMiddleware');
const { syncUserAcrossApps } = require('../../../utils/multiAppUserSync');

const isAdminRole = (roleRow) => String(roleRow?.role || '').trim().toLowerCase() === 'admin';
const isCallerAdmin = (req) => String(req.user?.role || '').trim().toLowerCase() === 'admin';

const getTenantKey = (req) => {
    const sub = req.tenant?.subdomain || req.user?.subdomain || null;
    if (!sub) return null;
    const appKey = req.activeApp || req.user?.appType || 'inventory';
    return `${sub}:${appKey}`;
};

async function countActiveAdmins() {
    const [[row]] = await db.query(`
        SELECT COUNT(*) AS cnt
        FROM users u
        JOIN roles r ON u.roleId = r.roleId
        WHERE LOWER(TRIM(r.role)) = 'admin' AND u.isActive = 1
    `);
    return Number(row?.cnt || 0);
}

function isPasswordStrong(password) {
    if (!password || password.length < 8) return false;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecial = /[^A-Za-z0-9]/.test(password);
    return hasUpperCase && hasLowerCase && hasNumbers && hasSpecial;
}

async function safeCount(sql, params = []) {
    try {
        const [[row]] = await db.query(sql, params);
        return Number(row?.cnt || 0);
    } catch (_) {
        return 0;
    }
}

async function computeUserAuditSummary(userId) {
    const [
        salesCount,
        purchasesCount,
        proformasCount,
        salesOrdersCount,
        deliveriesCount,
        bankEntriesCount,
        customersAssigned
    ] = await Promise.all([
        safeCount('SELECT COUNT(*) AS cnt FROM sales WHERE UserId = ?', [userId]),
        safeCount('SELECT COUNT(*) AS cnt FROM purchase WHERE UserId = ?', [userId]),
        safeCount('SELECT COUNT(*) AS cnt FROM proforma WHERE UserId = ?', [userId]),
        safeCount('SELECT COUNT(*) AS cnt FROM salesorder WHERE UserId = ?', [userId]),
        safeCount('SELECT COUNT(*) AS cnt FROM delivery WHERE UserId = ?', [userId]),
        safeCount('SELECT COUNT(*) AS cnt FROM bank_ledger WHERE UserId = ?', [userId]),
        safeCount('SELECT COUNT(*) AS cnt FROM customers WHERE salesPersonId = ?', [userId])
    ]);

    const total =
        salesCount +
        purchasesCount +
        proformasCount +
        salesOrdersCount +
        deliveriesCount +
        bankEntriesCount +
        customersAssigned;

    return {
        salesCount,
        purchasesCount,
        proformasCount,
        salesOrdersCount,
        deliveriesCount,
        bankEntriesCount,
        customersAssigned,
        total
    };
}

/**
 * Minimal authenticated lookup list for dropdowns (Sales/Delivery/Customer/Ticket assignees)
 */
exports.getUserLookup = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT u.id, u.firstName, u.lastName, u.username, u.isActive, r.role
            FROM users u
            LEFT JOIN roles r ON u.roleId = r.roleId
            ORDER BY u.firstName ASC, u.lastName ASC
        `);
        res.json((rows || []).map(u => ({
            ...u,
            isActive: u.isActive === undefined || u.isActive === null ? true : Boolean(u.isActive)
        })));
    } catch (error) {
        console.error('getUserLookup Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getUsers = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [users] = await db.query(`
            SELECT
                u.id,
                u.firstName,
                u.lastName,
                u.username,
                u.email,
                u.phone,
                u.roleId,
                r.role,
                u.isActive,
                u.created_at,
                u.lastLoginAt,
                u.lastPasswordChangedAt
            FROM users u
            LEFT JOIN roles r ON u.roleId = r.roleId
            ORDER BY u.id ASC
        `);
        res.json((users || []).map(u => ({
            ...u,
            isActive: u.isActive === undefined || u.isActive === null ? true : Boolean(u.isActive)
        })));
    } catch (error) {
        console.error('getUsers Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getUserAuditSummary = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const [[existing]] = await db.query('SELECT id FROM users WHERE id = ?', [id]);
        if (!existing) return res.status(404).json({ message: 'User not found' });

        const summary = await computeUserAuditSummary(id);
        res.json(summary);
    } catch (error) {
        console.error('getUserAuditSummary Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getRoles = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [roles] = await db.query(`
            SELECT
                r.roleId,
                r.role,
                r.description,
                r.permissions,
                r.created_at,
                COUNT(u.id) AS userCount,
                COALESCE(SUM(CASE WHEN u.isActive = 1 THEN 1 ELSE 0 END), 0) AS activeUserCount
            FROM roles r
            LEFT JOIN users u ON u.roleId = r.roleId
            GROUP BY r.roleId
            ORDER BY CASE WHEN LOWER(TRIM(r.role)) = 'admin' THEN 0 ELSE 1 END ASC, r.role ASC
        `);
        res.json((roles || []).map(r => ({
            ...r,
            userCount: Number(r.userCount || 0),
            activeUserCount: Number(r.activeUserCount || 0)
        })));
    } catch (error) {
        console.error('getRoles Error:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.createRole = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const cleanRole = String(req.body?.role || '').trim();
        const cleanDesc = req.body?.description ? String(req.body.description).trim().slice(0, 255) : null;
        const { permissions } = req.body;

        if (!cleanRole) return res.status(400).json({ message: 'Role name is required' });
        if (cleanRole.toLowerCase() === 'admin') {
            return res.status(400).json({ message: 'Cannot create another role named Admin.' });
        }

        if (permissions !== undefined && permissions !== null && typeof permissions !== 'object') {
            return res.status(400).json({ message: 'Permissions must be a valid JSON object.' });
        }

        const permissionsStr = permissions ? JSON.stringify(permissions) : JSON.stringify({});
        const [result] = await db.query(
            'INSERT INTO roles (role, description, permissions) VALUES (?, ?, ?)',
            [cleanRole, cleanDesc, permissionsStr]
        );
        res.status(201).json({ message: 'Role created successfully', roleId: result.insertId });
    } catch (error) {
        console.error('createRole Error:', error);
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Role name already exists' });
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.updateRole = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const cleanRole = String(req.body?.role || '').trim();
        const cleanDesc = req.body?.description !== undefined
            ? (req.body.description ? String(req.body.description).trim().slice(0, 255) : null)
            : undefined;
        const { permissions } = req.body;

        const [[existing]] = await db.query('SELECT * FROM roles WHERE roleId = ?', [id]);
        if (!existing) return res.status(404).json({ message: 'Role not found' });

        if (isAdminRole(existing)) {
            return res.status(403).json({ message: 'System Admin role is protected and cannot be renamed or restricted.' });
        }
        if (!cleanRole) return res.status(400).json({ message: 'Role name is required' });
        if (cleanRole.toLowerCase() === 'admin') {
            return res.status(400).json({ message: 'Cannot rename a role to Admin.' });
        }
        if (permissions !== undefined && permissions !== null && typeof permissions !== 'object') {
            return res.status(400).json({ message: 'Permissions must be a valid JSON object.' });
        }

        const permissionsStr = permissions !== undefined ? JSON.stringify(permissions || {}) : existing.permissions;
        const nextDesc = cleanDesc !== undefined ? cleanDesc : existing.description;

        await db.query(
            'UPDATE roles SET role = ?, description = ?, permissions = ? WHERE roleId = ?',
            [cleanRole, nextDesc, permissionsStr, id]
        );

        invalidateUserAuthCache(getTenantKey(req));
        clearRolePermissionCache(id);
        res.json({ message: 'Role updated successfully' });
    } catch (error) {
        console.error('updateRole Error:', error);
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Role name already exists' });
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.deleteRole = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const [[existing]] = await db.query('SELECT * FROM roles WHERE roleId = ?', [id]);
        if (!existing) return res.status(404).json({ message: 'Role not found' });

        if (isAdminRole(existing)) {
            return res.status(403).json({ message: 'System Admin role is protected and cannot be deleted.' });
        }

        const [[assigned]] = await db.query('SELECT COUNT(*) AS cnt FROM users WHERE roleId = ?', [id]);
        if (Number(assigned?.cnt || 0) > 0) {
            return res.status(409).json({
                message: `Cannot delete role while ${assigned.cnt} user(s) are still assigned. Reassign them first.`
            });
        }

        await db.query('DELETE FROM roles WHERE roleId = ?', [id]);
        invalidateUserAuthCache(getTenantKey(req));
        clearRolePermissionCache(id);
        res.json({ message: 'Role deleted successfully' });
    } catch (error) {
        console.error('deleteRole Error:', error);
        if (error.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).json({ message: 'Cannot delete role while users are still assigned. Reassign them first.' });
        }
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

exports.createUser = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const firstName = String(req.body?.firstName || '').trim();
        const lastName = String(req.body?.lastName || '').trim();
        const username = String(req.body?.username || '').trim();
        const email = req.body?.email ? String(req.body.email).trim() : null;
        const phone = req.body?.phone ? String(req.body.phone).trim() : null;
        const password = req.body?.password || '';
        const roleId = req.body?.roleId;
        const isActive = req.body?.isActive === undefined ? 1 : (req.body.isActive ? 1 : 0);

        if (!firstName || !lastName || !username) {
            return res.status(400).json({ message: 'First name, last name, and username are required.' });
        }
        if (!roleId) {
            return res.status(400).json({ message: 'Please select a valid role.' });
        }

        const [[targetRole]] = await db.query('SELECT roleId, role FROM roles WHERE roleId = ?', [roleId]);
        if (!targetRole) {
            return res.status(400).json({ message: 'Selected role does not exist.' });
        }

        if (isAdminRole(targetRole) && !isCallerAdmin(req)) {
            return res.status(403).json({ message: 'Only a System Administrator can assign the Admin role.' });
        }

        if (!isPasswordStrong(password)) {
            return res.status(400).json({
                message: 'Password is too weak. It must be at least 8 characters long and contain uppercase, lowercase, numbers, and special characters.'
            });
        }

        const hash = await bcrypt.hash(password, 10);
        const [result] = await db.query(
            `INSERT INTO users (firstName, lastName, username, email, phone, password, roleId, isActive, lastPasswordChangedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
            [firstName, lastName, username, email, phone, hash, targetRole.roleId, isActive]
        );
        const syncRes = await syncUserAcrossApps(req, {
            username, firstName, lastName, passwordHash: hash,
            appAccess: req.body?.appAccess, syncToApps: req.body?.syncToApps
        });
        res.status(201).json({ message: 'User created successfully', id: result.insertId, syncedApps: syncRes.syncedApps || [] });
    } catch (error) {
        console.error('createUser Error:', error);
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Username is already taken.' });
        res.status(500).json({ message: 'Server error' });
    }
};

exports.updateUser = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const firstName = String(req.body?.firstName || '').trim();
        const lastName = String(req.body?.lastName || '').trim();
        const username = String(req.body?.username || '').trim();
        const email = req.body?.email !== undefined ? (req.body.email ? String(req.body.email).trim() : null) : undefined;
        const phone = req.body?.phone !== undefined ? (req.body.phone ? String(req.body.phone).trim() : null) : undefined;
        const password = req.body?.password ? String(req.body.password) : '';
        const roleId = req.body?.roleId;
        const hasIsActive = req.body?.isActive !== undefined;
        const nextIsActive = hasIsActive ? (req.body.isActive ? 1 : 0) : undefined;

        if (!firstName || !lastName || !username) {
            return res.status(400).json({ message: 'First name, last name, and username are required.' });
        }

        const [[existing]] = await db.query(`
            SELECT u.*, r.role
            FROM users u
            LEFT JOIN roles r ON u.roleId = r.roleId
            WHERE u.id = ?
        `, [id]);
        if (!existing) return res.status(404).json({ message: 'User not found' });

        const targetRoleId = roleId !== undefined && roleId !== '' ? roleId : existing.roleId;
        const [[newRole]] = await db.query('SELECT roleId, role FROM roles WHERE roleId = ?', [targetRoleId]);
        if (!newRole) {
            return res.status(400).json({ message: 'Selected role does not exist.' });
        }

        const existingIsAdmin = isAdminRole(existing);
        const newIsAdmin = isAdminRole(newRole);
        const isSelf = Number(req.user?.id) === Number(id);

        // Privilege escalation guard
        if (!isCallerAdmin(req) && (existingIsAdmin || newIsAdmin)) {
            return res.status(403).json({ message: 'Only a System Administrator can modify an Admin account or assign the Admin role.' });
        }

        // Self-protection
        if (isSelf) {
            if (hasIsActive && nextIsActive === 0) {
                return res.status(400).json({ message: 'You cannot suspend your own account.' });
            }
            if (!isCallerAdmin(req) && Number(newRole.roleId) !== Number(existing.roleId) && newIsAdmin) {
                return res.status(403).json({ message: 'You cannot elevate your own role to Admin.' });
            }
        }

        // Last-Admin guard
        if (existingIsAdmin && Boolean(existing.isActive)) {
            const demoting = !newIsAdmin;
            const suspending = hasIsActive && nextIsActive === 0;
            if (demoting || suspending) {
                const activeAdmins = await countActiveAdmins();
                if (activeAdmins <= 1) {
                    return res.status(409).json({
                        message: 'Cannot demote or suspend the last active System Administrator.'
                    });
                }
            }
        }

        const finalEmail = email !== undefined ? email : existing.email;
        const finalPhone = phone !== undefined ? phone : existing.phone;
        const finalActive = hasIsActive ? nextIsActive : (existing.isActive ? 1 : 0);

        let effectiveHash = existing.password || null;
        if (password) {
            if (!isPasswordStrong(password)) {
                return res.status(400).json({
                    message: 'Password is too weak. It must be at least 8 characters long and contain uppercase, lowercase, numbers, and special characters.'
                });
            }
            const hash = await bcrypt.hash(password, 10);
            effectiveHash = hash;
            await db.query(
                `UPDATE users
                 SET firstName = ?, lastName = ?, username = ?, email = ?, phone = ?, password = ?, roleId = ?, isActive = ?, lastPasswordChangedAt = NOW()
                 WHERE id = ?`,
                [firstName, lastName, username, finalEmail, finalPhone, hash, newRole.roleId, finalActive, id]
            );
        } else {
            await db.query(
                `UPDATE users
                 SET firstName = ?, lastName = ?, username = ?, email = ?, phone = ?, roleId = ?, isActive = ?
                 WHERE id = ?`,
                [firstName, lastName, username, finalEmail, finalPhone, newRole.roleId, finalActive, id]
            );
        }

        const syncRes = await syncUserAcrossApps(req, {
            username, firstName, lastName, passwordHash: effectiveHash,
            appAccess: req.body?.appAccess, syncToApps: req.body?.syncToApps
        });

        invalidateUserAuthCache(getTenantKey(req), id);
        res.json({ message: 'User updated successfully', syncedApps: syncRes.syncedApps || [] });
    } catch (error) {
        console.error('updateUser Error:', error);
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Username is already taken.' });
        res.status(500).json({ message: 'Server error' });
    }
};

exports.toggleUserStatus = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;
        const nextActive = req.body?.isActive ? 1 : 0;

        if (Number(req.user?.id) === Number(id) && nextActive === 0) {
            return res.status(400).json({ message: 'You cannot suspend your own account.' });
        }

        const [[existing]] = await db.query(`
            SELECT u.*, r.role
            FROM users u
            LEFT JOIN roles r ON u.roleId = r.roleId
            WHERE u.id = ?
        `, [id]);
        if (!existing) return res.status(404).json({ message: 'User not found' });

        if (isAdminRole(existing) && !isCallerAdmin(req)) {
            return res.status(403).json({ message: 'Only a System Administrator can suspend or reactivate an Admin account.' });
        }

        if (isAdminRole(existing) && Boolean(existing.isActive) && nextActive === 0) {
            const activeAdmins = await countActiveAdmins();
            if (activeAdmins <= 1) {
                return res.status(409).json({ message: 'Cannot suspend the last active System Administrator.' });
            }
        }

        await db.query('UPDATE users SET isActive = ? WHERE id = ?', [nextActive, id]);
        invalidateUserAuthCache(getTenantKey(req), id);
        res.json({
            message: nextActive ? 'User account reactivated.' : 'User account suspended.',
            id: Number(id),
            isActive: Boolean(nextActive)
        });
    } catch (error) {
        console.error('toggleUserStatus Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.deleteUser = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { id } = req.params;

        if (Number(req.user?.id) === Number(id)) {
            return res.status(400).json({ message: 'You cannot delete your own account.' });
        }

        const [[existing]] = await db.query(`
            SELECT u.*, r.role
            FROM users u
            LEFT JOIN roles r ON u.roleId = r.roleId
            WHERE u.id = ?
        `, [id]);
        if (!existing) return res.status(404).json({ message: 'User not found' });

        if (isAdminRole(existing) && !isCallerAdmin(req)) {
            return res.status(403).json({ message: 'Only a System Administrator can delete an Admin account.' });
        }

        if (isAdminRole(existing) && Boolean(existing.isActive)) {
            const activeAdmins = await countActiveAdmins();
            if (activeAdmins <= 1) {
                return res.status(409).json({ message: 'Cannot delete the last active System Administrator.' });
            }
        }

        const audit = await computeUserAuditSummary(id);
        if (audit.total > 0) {
            return res.status(409).json({
                message: 'Cannot delete user with historical records. Suspend the account instead to preserve audit history.',
                audit
            });
        }

        await db.query('DELETE FROM users WHERE id = ?', [id]);
        invalidateUserAuthCache(getTenantKey(req), id);
        res.json({ message: 'User deleted successfully' });
    } catch (error) {
        console.error('deleteUser Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};
