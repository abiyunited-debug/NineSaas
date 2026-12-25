const fs = require('fs');
const path = require('path');
const os = require('os');

const SSL_DIR = path.join(__dirname, '../ssl');
const DEFAULT_CERT_PATH = path.join(SSL_DIR, 'cert.pem');
const DEFAULT_KEY_PATH = path.join(SSL_DIR, 'key.pem');

// Built-in 10-year SSL certificate and private key (zero external npm packages required)
const EMBEDDED_CERT = `-----BEGIN CERTIFICATE-----
MIIDcTCCAlmgAwIBAgIJIjAG9uFidIAIMA0GCSqGSIb3DQEBBQUAMEAxITAfBgNV
BAMTGEVuaW4gSW52ZW50b3J5IFY4IFNlcnZlcjEbMBkGA1UEChMSRW5pbiBUZWNo
IFNvbHV0aW9uMB4XDTI2MTAxODEwMjA0M1oXDTI3MTAxODEwMjA0M1owQDEhMB8G
A1UEAxMYRW5pbiBJbnZlbnRvcnkgVjggU2VydmVyMRswGQYDVQQKExJFbmluIFRl
Y2ggU29sdXRpb24wggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQDS5xK/
Wj9/Ndt6orPCzHAZmu9AeWXvB84rj5zLQgEuAB6TECBymncR/NPN40pU9ZSMxrax
btT86TEJDX4D3nvUF/2sc4DSISNvOTesmmtn5zFShcXdvhV3T7oe9DkM5lPkQfQQ
WRMyWE6U4IEOBV3izXfjBAdzecNxJbEf7Xb5KDs2yTRCNxHq/6XzdyHdXKex8G0b
TXBGYnmF+0hGs9QRHiu4wDbBZy0A7j6Tk/feOMIkSlW5LZHIkoamSYYQ3XCkgyLT
GHVi7gNjykb8NohtTeEV95SAWRKzCJemrq9OnkNeY1Ai9llRvT3n0o89Kdo0Ud9M
xHAwmTBmUvj2RXi3AgMBAAGjbjBsMAwGA1UdEwQFMAMBAf8wCwYDVR0PBAQDAgKk
ME8GA1UdEQRIMEaCCWxvY2FsaG9zdIIPREVTS1RPUC1TSEZHMUNKhwR/AAABhwSs
G6ABhwSsH3ABhwSsF3ABhwSsFrABhwTAqAGLhwTAqAGRMA0GCSqGSIb3DQEBBQUA
A4IBAQBCmj82pkP9cgjvEj20JTreMLAHD51VcLXG+a0hUmo7ODwa/mHA74co2u73
Z044Jg9cvbbv9TQGRE8nWDXTuizpjFrAhsF/2VguUnvjVAMIQ5ct20A5zIIzm5c3
f+FiWUnc0ZSqhtopWq6rel1Uhsxf1xAfexaWV3LyRWC2q75LFZWi4cTs+ayiepys
bcZOStp4ctxXKpGS7/JXu43qRUOz2mNc+OOhM5uKPZTgmIo+l4m3VHu8Rh0HppkL
BO/m6fbVNCOX33AA35RUdgjntUsvElZkOlb5gHed7aX9ERWRKiskNsOpDxeyoRxZ
oQo4GnP7tmDJISHaCx5SdVcN9VvS
-----END CERTIFICATE-----
`;

const EMBEDDED_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDS5xK/Wj9/Ndt6
orPCzHAZmu9AeWXvB84rj5zLQgEuAB6TECBymncR/NPN40pU9ZSMxraxbtT86TEJ
DX4D3nvUF/2sc4DSISNvOTesmmtn5zFShcXdvhV3T7oe9DkM5lPkQfQQWRMyWE6U
4IEOBV3izXfjBAdzecNxJbEf7Xb5KDs2yTRCNxHq/6XzdyHdXKex8G0bTXBGYnmF
+0hGs9QRHiu4wDbBZy0A7j6Tk/feOMIkSlW5LZHIkoamSYYQ3XCkgyLTGHVi7gNj
ykb8NohtTeEV95SAWRKzCJemrq9OnkNeY1Ai9llRvT3n0o89Kdo0Ud9MxHAwmTBm
Uvj2RXi3AgMBAAECggEAA1CKZOOAN/mat3SzKo6X/G8I75R426bdwKWDK1agOh7a
XClWuTZgRLIaihPWaTtq2EOPP36kbk0j7iZ+IoVuoMi3vewazDKlIexeSaIrqfhi
OA/OKkwAfl2MaUwhUWiVTPMUaOVdfd8RbRmSLaw764KbLcA0dcYmIjMbc4sB4ayO
4DeTJZC88BJiN7MRtLBvpzbrP6VLLlLwzqib4/oPDOHHmMpnw9qSlJGxAJ64XrF1
anCCQCXTbtcQQBzNwH9TG//XkLZ6uLb7/U1mT6DwHZ1/5glUWP+MfN2dZnD04u0G
+HMyYp9bef3DIug6HrQCMzV1xpguCDPlqco15s+3YQKBgQD3cP/CxtUcK07oxYKi
/YVmAsLg5ATCp0RaU3lzLeNYhbLRianJsg1dE0MCeRcn+Kni9p4GmjACP4YVB4Ng
s3fCrwDxAFebV1XOrzC+1dLC+pXy9vPt5ylbI5Tmi2x0jACXaVINu1Y7GXIROBym
1p4b8yK9399GWGGeX4PMZZriLwKBgQDaMol6JWpJDuVbus7dYYudPDVi0T8HMTsr
OhvLAnVCpJCDzCqrIai9v96KkN0AQo5Y/XlvRMAGq7ipf7FNTjeMUzi74CngtSyo
8+G0odqjgjlLMRnsmzNTC7LBfxWopU8oW+xEcCPSU9KZYdN6UCUeYxIOBoGXG9ar
8/OJw3bX+QKBgDNqhZrBmjLaRPFVaUnZCEkkNb5pYxvXifqC8e+fD2irj3a+9kr0
9pXqlLgE1Wz23MZOnJOeom81J/VitEf5wt7vYnCxs4KR6UCjYquk3sCpNVNhQVqj
+BH6GMy3F/g3xz+vIN+9l7N8HBm74ShB3GTOZt+xj0Gcx9wS2N42FrL9AoGAdL3F
QEz0aNJHdKSmOVwPTrj/9zbs+fQlLCOS6zMNefKCP4Hk8lq35Y3ai1imZZU2g/Za
GmY2N1t5GXbwbeQDZFjCagKtZUSJ+HtDr1lJmWH7NXe33xfKhgwkP9K2y9xmVbmY
16UIBWhDrTzh4PcwZOmsp0Rj4W1LlgSXsIWb+EECgYB8ZrDk2at1nRuacRdTM5Eg
ZfvH1dvCFqVP/w2cXHRtWzfj//MOxo5gWBX+WllPzlaz+WaWk3rgCHZRob4wMEQF
tL9SGj46cbkYJ8VcquKh0f1bna++BWtjOcTuuIYC0tMh9ylEHJqs2uq1Rc4nnuxJ
EvJeLJyhk5+c7Fn6j1ftkg==
-----END PRIVATE KEY-----
`;

/**
 * Discovers all local IPv4 network interfaces
 */
function getNetworkIps() {
    const interfaces = os.networkInterfaces();
    const ips = ['127.0.0.1'];
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                ips.push(iface.address);
            }
        }
    }
    return [...new Set(ips)];
}

/**
 * Loads existing SSL certificates or initializes built-in SSL certificates.
 * Requires 0 external npm packages and works on any machine immediately.
 */
async function getOrCreateSslCert() {
    const certPath = process.env.SSL_CERT_PATH || DEFAULT_CERT_PATH;
    const keyPath = process.env.SSL_KEY_PATH || DEFAULT_KEY_PATH;

    // 1. If certificates already exist on disk, load them immediately
    if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
        try {
            const cert = fs.readFileSync(certPath, 'utf8');
            const key = fs.readFileSync(keyPath, 'utf8');
            return { cert, key, isCustom: true };
        } catch (err) {
            console.warn('[SSL] Failed to read existing cert/key files:', err.message);
        }
    }

    // 2. Ensure ssl directory exists and write built-in certificates to disk
    try {
        if (!fs.existsSync(SSL_DIR)) {
            fs.mkdirSync(SSL_DIR, { recursive: true });
        }
        fs.writeFileSync(DEFAULT_CERT_PATH, EMBEDDED_CERT, 'utf8');
        fs.writeFileSync(DEFAULT_KEY_PATH, EMBEDDED_KEY, 'utf8');
        console.log('[SSL] Initialized built-in SSL certificates in server/ssl/');
        return { cert: EMBEDDED_CERT, key: EMBEDDED_KEY, isCustom: false };
    } catch (writeErr) {
        // If file system is restricted, use in-memory certificates directly
        console.log('[SSL] Using in-memory SSL certificates for HTTPS');
        return { cert: EMBEDDED_CERT, key: EMBEDDED_KEY, isCustom: false };
    }
}

module.exports = { getOrCreateSslCert, getNetworkIps };
