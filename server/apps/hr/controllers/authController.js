const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { signAppToken } = require('../../../utils/sessionAuth');

const JWT_SECRET = process.env.JWT_SECRET || 'enin_hrv1_super_secret_jwt_key_2026';

exports.login = async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password are required' });
        }

        const [users] = await db.query(
            'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.username = ?',
            [username.trim()]
        );
        if (users.length === 0) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        const user = users[0];
        const match = await bcrypt.compare(password, user.password);
        if (!match) {
            return res.status(401).json({ message: 'Invalid username or password' });
        }

        let permissions = null;
        try {
            permissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions;
        } catch (_) {}

        const token = signAppToken(
            { id: user.id, username: user.username, role: user.role, roleId: user.roleId, subdomain: req.tenant?.subdomain || null },
            { includeFingerprintFrom: user, expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                firstName: user.firstName,
                lastName: user.lastName,
                username: user.username,
                role: user.role,
                roleId: user.roleId,
                permissions
            }
        });
    } catch (err) {
        console.error('[HRV1 LOGIN ERROR]', err);
        res.status(500).json({ message: 'Login failed', error: err.message });
    }
};

exports.getMe = async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) return res.status(401).json({ message: 'Unauthorized' });

        const [users] = await db.query(
            'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.id = ?',
            [userId]
        );
        if (users.length === 0) return res.status(404).json({ message: 'User not found' });

        const user = users[0];
        let permissions = null;
        try {
            permissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions;
        } catch (_) {}

        res.json({
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            username: user.username,
            role: user.role,
            roleId: user.roleId,
            permissions
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
