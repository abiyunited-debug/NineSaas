const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
    const path = req.path;
    
    // Bypass auth for login, register, license, and telegram bot webhooks
    if (path.startsWith('/auth') || path.startsWith('/license') || path.startsWith('/telegram')) {
        return next();
    }

    // Log all incoming headers for debugging
    const allHeaders = Object.keys(req.headers).join(', ');
    const authVal = req.headers['authorization'] || 'MISSING';
    console.log(`[AUTH] ${req.method} ${path} | Headers: ${allHeaders} | Auth: ${authVal.substring(0, 60)}`);

    // Extract token from every possible source
    const rawAuth = req.headers['authorization'] || 
                    req.headers['http_authorization'] || 
                    req.headers['x-auth-token'] || 
                    req.headers['x-access-token'] || 
                    req.headers['x-authorization'] ||
                    req.query?.token;

    let token = null;
    if (rawAuth && typeof rawAuth === 'string') {
        token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();
    }

    // Also check cookie if present
    if (!token && req.headers['cookie']) {
        const cookieMatch = req.headers['cookie'].match(/token=([^;]+)/);
        if (cookieMatch) token = cookieMatch[1].trim();
    }

    if (!token || token === 'null' || token === 'undefined' || token === '') {
        console.log(`[AUTH] REJECTED - no token found on ${path}`);
        return res.status(401).json({ message: 'Authorization token required' });
    }

    try {
        const jwtSecret = process.env.JWT_SECRET || 'inventory_v8_super_secret_jwt_key_2026';
        const decoded = jwt.verify(token, jwtSecret);
        req.user = decoded;
        console.log(`[AUTH] OK - user: ${decoded.username} on ${path}`);
        next();
    } catch (err) {
        console.error(`[AUTH] JWT error on ${path}:`, err.message);
        return res.status(403).json({ message: 'Invalid or expired token' });
    }
};
