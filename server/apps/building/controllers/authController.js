const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { signAppToken } = require('../../../utils/sessionAuth');

exports.login = async (req, res) => {
    try {
        const { username, password } = req.body;
        
        const [users] = await db.query(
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

        let parsedPermissions = null;
        try {
            parsedPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions;
        } catch (e) {
            console.error('Error parsing permissions:', e);
        }

        const token = signAppToken(
            { id: user.id, username: user.username, role: user.role, roleId: user.roleId, subdomain: req.tenant?.subdomain || null },
            { includeFingerprintFrom: user, expiresIn: '24h' }
        );

        res.json({ token, user: { id: user.id, firstName: user.firstName, lastName: user.lastName, username: user.username, role: user.role, permissions: parsedPermissions } });
    } catch (error) {
        console.error('LOGIN ERROR:', error);
        res.status(500).json({ message: 'Server error', detail: error.message });
    }
};

exports.getMe = async (req, res) => {
    try {
        const rawAuth = req.headers['authorization'] || req.headers['x-auth-token'] || req.headers['x-access-token'];
        if (!rawAuth) return res.status(401).json({ message: 'No token provided' });
        const token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();
        const jwtSecret = process.env.JWT_SECRET || 'inventory_v8_super_secret_jwt_key_2026';
        const decoded = jwt.verify(token, jwtSecret);

        const [users] = await db.query(
            'SELECT u.*, r.role, r.permissions FROM users u LEFT JOIN roles r ON u.roleId = r.roleId WHERE u.id = ?',
            [decoded.id]
        );
        if (users.length === 0) return res.status(404).json({ message: 'User not found' });
        const user = users[0];
        let parsedPermissions = null;
        try {
            parsedPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : user.permissions;
        } catch (e) {}
        res.json({ id: user.id, firstName: user.firstName, lastName: user.lastName, username: user.username, role: user.role, roleId: user.roleId, permissions: parsedPermissions });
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
