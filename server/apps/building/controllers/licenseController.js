const db = require('../config/db');
const { decryptAndVerifyLicense, getSystemSignature } = require('../helpers/licenseHelper');
const { clearLicenseCache } = require('../middleware/licenseMiddleware');

exports.getLicenseStatus = async (req, res) => {
    try {
        const currentSignature = getSystemSignature();
        
        // Fetch current license key
        const [[licRow]] = await db.query('SELECT licenseKey FROM license ORDER BY id DESC LIMIT 1');
        
        if (!licRow) {
            return res.json({
                activated: false,
                expired: true,
                reason: 'No license key found',
                systemSignature: currentSignature
            });
        }
        
        const result = decryptAndVerifyLicense(licRow.licenseKey);
        
        if (!result.valid) {
            return res.json({
                activated: false,
                expired: true,
                reason: result.reason,
                systemSignature: currentSignature,
                clientName: result.payload?.clientName || 'Unknown',
                expiresAt: result.payload?.expirationDate || null
            });
        }
        
        // If license signature is tied to a specific hardware signature
        if (result.payload.systemSignature !== 'ANY' && result.payload.systemSignature !== currentSignature) {
            return res.json({
                activated: false,
                expired: true,
                reason: 'Hardware signature mismatch',
                systemSignature: currentSignature,
                registeredSignature: result.payload.systemSignature,
                clientName: result.payload.clientName,
                expiresAt: result.payload.expirationDate
            });
        }
        
        res.json({
            activated: true,
            expired: false,
            clientName: result.payload.clientName,
            expiresAt: result.payload.expirationDate,
            systemSignature: currentSignature,
            registeredSignature: result.payload.systemSignature
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.activateLicense = async (req, res) => {
    try {
        const { licenseKey } = req.body;
        if (!licenseKey) {
            return res.status(400).json({ message: 'License key is required' });
        }
        
        const currentSignature = getSystemSignature();
        const result = decryptAndVerifyLicense(licenseKey);
        
        if (!result.valid) {
            return res.status(400).json({ message: `Activation failed: ${result.reason}` });
        }
        
        // Match hardware signature if restricted
        if (result.payload.systemSignature !== 'ANY' && result.payload.systemSignature !== currentSignature) {
            return res.status(400).json({
                message: `Activation failed: Hardware signature mismatch. Key registered for ${result.payload.systemSignature}, but current machine is ${currentSignature}.`
            });
        }
        
        // Save to DB (truncate old first to keep only 1 key)
        await db.query('TRUNCATE TABLE license');
        await db.query('INSERT INTO license (licenseKey) VALUES (?)', [licenseKey]);
        clearLicenseCache();
        
        res.json({
            message: 'Activation successful',
            clientName: result.payload.clientName,
            expiresAt: result.payload.expirationDate
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
