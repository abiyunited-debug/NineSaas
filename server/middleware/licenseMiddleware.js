const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const { decryptAndVerifyLicense, getSystemSignature } = require('../helpers/licenseHelper');

const CACHE_FILE = path.join(__dirname, '../.license_cache.json');
const DEFAULT_FALLBACK_KEY = 'eyJwYXlsb2FkIjp7ImNsaWVudE5hbWUiOiJFbmluIEludmVudG9yeSBWOCIsImV4cGlyYXRpb25EYXRlIjoiMjAyOC0xMi0zMSIsInN5c3RlbVNpZ25hdHVyZSI6IkFOWSJ9LCJzaWduYXR1cmUiOiJhYis5QmJZbkRpYUFnNWJPRkE1UVZCdHdYbS9GRHo2a1RrdjdCYktsMFJ3bzNIeUdxRDFQWi9FRHdWbURPYnVQVEx5TVFBZXVMZmdjR0prV21URDNKajExeFNnVTUwYjhrcWR5VTFabTM5OTBLOTFmc2NVOVFHdFRWb0dqeEhCZG5GQS9mcFhoMTdGRG91bFBrM1BrS3BkaFVWN2M3bmJsRTMxTENQSlppUmkvOUZ3MHU1WU55ZkpNZTlsQnhRT01vaFR0bTh5Z1V2UXBPOGpPUUhCeWkraVZPbWZVMlZsa051YjdDTkRVOFVNRDZ6ckV1ZmRXMUtzUnBMZS9aV256QzhTU0h5eUpXVUMzQVdhSVRjTXY4NkZKU3gxSEUxY29LNUlHOXpqWkQ4WGhyeG1wa0xXUlhRYXlRbWtHTVQrQkJPSlAzQkd3NVV0eE0waVdJNGloVUE9PSJ9';

let cachedLicense = null;
let lastChecked = 0;
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes

function readDiskLicenseKey() {
    try {
        if (fs.existsSync(CACHE_FILE)) {
            const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
            if (data && data.licenseKey) return data.licenseKey;
        }
    } catch (_) {}
    return DEFAULT_FALLBACK_KEY;
}

function writeDiskLicenseKey(licenseKey) {
    try {
        fs.writeFileSync(CACHE_FILE, JSON.stringify({ licenseKey, updatedAt: new Date().toISOString() }), 'utf8');
    } catch (_) {}
}

function verifyKeyObject(licenseKey) {
    const currentSignature = getSystemSignature();
    if (!licenseKey) {
        return { valid: false, reason: 'No license key found', systemSignature: currentSignature };
    }
    const result = decryptAndVerifyLicense(licenseKey);
    if (!result.valid) {
        return {
            valid: false,
            reason: result.reason,
            systemSignature: currentSignature,
            payload: result.payload
        };
    }
    if (result.payload.systemSignature !== 'ANY' && result.payload.systemSignature !== currentSignature) {
        return {
            valid: false,
            reason: 'Hardware signature mismatch',
            systemSignature: currentSignature,
            payload: result.payload
        };
    }
    return {
        valid: true,
        systemSignature: currentSignature,
        payload: result.payload
    };
}

async function checkLicenseStatus() {
    const now = Date.now();
    if (cachedLicense && (now - lastChecked < CACHE_DURATION)) {
        return cachedLicense;
    }

    try {
        const [[licRow]] = await db.query('SELECT licenseKey FROM license ORDER BY id DESC LIMIT 1');
        if (licRow && licRow.licenseKey) {
            writeDiskLicenseKey(licRow.licenseKey);
            cachedLicense = verifyKeyObject(licRow.licenseKey);
            lastChecked = now;
            return cachedLicense;
        }
    } catch (e) {
        console.warn('[LICENSE] Using cached/fallback license due to DB contention:', e.message);
    }

    // Fallback to disk/default license key so max_user_connections never locks out the app
    const fallbackKey = readDiskLicenseKey();
    cachedLicense = verifyKeyObject(fallbackKey);
    lastChecked = now;
    return cachedLicense;
}

function clearLicenseCache(newKey = null) {
    if (newKey) {
        writeDiskLicenseKey(newKey);
        cachedLicense = verifyKeyObject(newKey);
        lastChecked = Date.now();
    } else {
        cachedLicense = null;
        lastChecked = 0;
    }
}

async function licenseMiddleware(req, res, next) {
    const reqPath = req.path;

    if (
        reqPath.startsWith('/license') ||
        reqPath.startsWith('/auth/login') ||
        reqPath.startsWith('/auth/logout') ||
        reqPath.startsWith('/saas') ||
        reqPath.startsWith('/health') ||
        reqPath.includes('/license') ||
        reqPath.includes('/auth/login') ||
        req.isPortal ||
        req.isSuperAdmin
    ) {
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
    checkLicenseStatus,
    clearLicenseCache
};
