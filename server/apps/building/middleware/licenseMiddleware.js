const db = require('../config/db');
const { decryptAndVerifyLicense, getSystemSignature } = require('../helpers/licenseHelper');

let cachedLicense = null;
let lastChecked = 0;
const CACHE_DURATION = 15000; // 15 seconds

async function checkLicenseStatus() {
    const now = Date.now();
    if (cachedLicense && (now - lastChecked < CACHE_DURATION)) {
        return cachedLicense;
    }
    
    try {
        const [[licRow]] = await db.query('SELECT licenseKey FROM license ORDER BY id DESC LIMIT 1');
        if (!licRow) {
            cachedLicense = { valid: false, reason: 'License not found' };
            lastChecked = now;
            return cachedLicense;
        }
        
        const result = decryptAndVerifyLicense(licRow.licenseKey);
        if (!result.valid) {
            cachedLicense = { valid: false, reason: result.reason };
            lastChecked = now;
            return cachedLicense;
        }
        
        const currentSignature = getSystemSignature();
        if (result.payload.systemSignature !== 'ANY' && result.payload.systemSignature !== currentSignature) {
            cachedLicense = { valid: false, reason: 'Hardware signature mismatch' };
            lastChecked = now;
            return cachedLicense;
        }
        
        cachedLicense = { valid: true, payload: result.payload };
        lastChecked = now;
        return cachedLicense;
    } catch (e) {
        if (e.code === 'ER_NO_SUCH_TABLE') {
            try {
                await db.query(`
                    CREATE TABLE IF NOT EXISTS license (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        licenseKey TEXT NOT NULL,
                        updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                    )
                `);
                cachedLicense = { valid: false, reason: 'License not found' };
                lastChecked = now;
                return cachedLicense;
            } catch (createErr) {
                console.error('❌ Failed to auto-create license table:', createErr.message || createErr);
            }
        }
        console.error('❌ License DB verification error:', e.message || e);
        return { valid: false, reason: 'Database error verification' };
    }
}

function clearLicenseCache() {
    cachedLicense = null;
    lastChecked = 0;
}

async function licenseMiddleware(req, res, next) {
    const path = req.path;
    
    if (path.startsWith('/license') || path.startsWith('/auth/login') || path.startsWith('/auth/logout')) {
        return next();
    }
    
    const status = await checkLicenseStatus();
    if (!status.valid) {
        return res.status(402).json({
            error: 'License Required',
            message: `Your system subscription has expired or is inactive. Reason: ${status.reason}`,
            expired: true
        });
    }
    
    next();
}

module.exports = {
    licenseMiddleware,
    clearLicenseCache
};
