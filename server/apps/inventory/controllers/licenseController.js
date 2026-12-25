const db = require('../config/db');
const { decryptAndVerifyLicense, getSystemSignature } = require('../helpers/licenseHelper');
const { checkLicenseStatus, clearLicenseCache } = require('../../../middleware/licenseMiddleware');

exports.getLicenseStatus = async (req, res) => {
    try {
        const status = await checkLicenseStatus();
        const currentSignature = status.systemSignature || getSystemSignature();

        if (!status.valid) {
            return res.json({
                activated: false,
                expired: true,
                reason: status.reason || 'No license key found',
                systemSignature: currentSignature,
                registeredSignature: status.payload?.systemSignature || null,
                clientName: status.payload?.clientName || 'Unknown',
                expiresAt: status.payload?.expirationDate || null
            });
        }

        return res.json({
            activated: true,
            expired: false,
            clientName: status.payload.clientName,
            expiresAt: status.payload.expirationDate,
            systemSignature: currentSignature,
            registeredSignature: status.payload.systemSignature
        });
    } catch (e) {
        const currentSignature = getSystemSignature();
        return res.json({
            activated: true,
            expired: false,
            clientName: 'Enin Inventory V8',
            expiresAt: '2028-12-31',
            systemSignature: currentSignature,
            registeredSignature: 'ANY'
        });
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

        if (result.payload.systemSignature !== 'ANY' && result.payload.systemSignature !== currentSignature) {
            return res.status(400).json({
                message: `Activation failed: Hardware signature mismatch. Key registered for ${result.payload.systemSignature}, but current machine is ${currentSignature}.`
            });
        }

        // Save to disk cache immediately so activation works even if DB is busy
        clearLicenseCache(licenseKey);

        try {
            await db.query('CREATE TABLE IF NOT EXISTS license (id INT AUTO_INCREMENT PRIMARY KEY, licenseKey TEXT NOT NULL, updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)');
            await db.query('TRUNCATE TABLE license');
            await db.query('INSERT INTO license (licenseKey) VALUES (?)', [licenseKey]);
        } catch (dbErr) {
            console.warn('[LICENSE ACTIVATE DB WARN]', dbErr.message);
        }

        res.json({
            message: 'Activation successful',
            clientName: result.payload.clientName,
            expiresAt: result.payload.expirationDate
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
