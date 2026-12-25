const crypto = require('crypto');

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA12RD7q5gKN/cfR0jYaAN
h3XZmZLKJC7hvHT6QTeDGf2TcdXy5EydKCsFvWaoxCcfyfS8BNFkA2KOuVx9Anfq
kcZ30YitCMpJ0DI4KzA/sQqw5NBC+Ey9AFElP5SX1qgVjC4J6USKF8Q3SIDejyJ0
meypUwSfMme/1U3vLv4YIO76w5jdhAM0wbqfiu8knNqBmY+4N4LSc/anGadiQkgO
U11II8vPz5Uqyz6+aRs6ZawKqHF1wfGIvh3uaEsxt1V7w6zecgPzJ2L7eqtOnm5R
yXHXPtxLRnNcxWxnVf+EdHGsgKeVsSUWvLXN4TIxRJmbeMug6WIdrfQSwJXgHzOv
yQIDAQAB
-----END PUBLIC KEY-----`;

function decryptAndVerifyLicense(licenseKey) {
    try {
        if (!licenseKey) return { valid: false, reason: 'No key provided' };
        
        // Decode base64
        const decoded = Buffer.from(licenseKey, 'base64').toString('utf8');
        const { payload, signature } = JSON.parse(decoded);
        
        // Verify signature
        const verifier = crypto.createVerify('SHA256');
        verifier.update(JSON.stringify(payload));
        verifier.end();
        
        const isValid = verifier.verify(PUBLIC_KEY, signature, 'base64');
        if (!isValid) {
            return { valid: false, reason: 'Invalid signature' };
        }
        
        // Check expiration date
        const expDate = new Date(payload.expirationDate);
        const now = new Date();
        if (now > expDate) {
            return { valid: false, reason: 'License expired', payload };
        }
        
        return { valid: true, payload };
    } catch (e) {
        return { valid: false, reason: 'Malformed key structure' };
    }
}

// Generate a hardware signature based on system parameters (stable and deterministic across reboots)
function getSystemSignature() {
    const os = require('os');
    const nets = os.networkInterfaces();
    const validMacs = new Set();
    
    // Sort interface names to guarantee identical order regardless of boot sequence
    const interfaceNames = Object.keys(nets).sort();
    
    for (const name of interfaceNames) {
        // Skip virtual and loopback interfaces that appear/disappear on reboot
        const lowerName = name.toLowerCase();
        if (lowerName.includes('virtual') || lowerName.includes('vmware') || lowerName.includes('vbox') || lowerName.includes('tap') || lowerName.includes('bluetooth') || lowerName.includes('wsl') || lowerName.includes('docker') || lowerName.includes('npcap')) {
            continue;
        }

        for (const net of nets[name]) {
            if (!net.internal && net.mac && net.mac !== '00:00:00:00:00:00') {
                validMacs.add(net.mac.toLowerCase());
            }
        }
    }

    // Sort MACs alphabetically so network initialization sequence does not alter the signature
    const sortedMacs = Array.from(validMacs).sort().join(';');
    
    // Stable machine base identifier
    const hostname = (os.hostname() || 'localhost').toLowerCase().trim();
    const platform = (os.platform() || 'win32').toLowerCase();
    
    const rawSignature = `${hostname}-${platform}-${sortedMacs}`;
    return crypto.createHash('sha256').update(rawSignature).digest('hex').substring(0, 16).toUpperCase();
}

module.exports = {
    decryptAndVerifyLicense,
    getSystemSignature
};
