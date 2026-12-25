const pool = require('../config/db');

async function main() {
    try {
        console.log('Creating license table...');
        await pool.query(`
            CREATE TABLE IF NOT EXISTS license (
                id INT AUTO_INCREMENT PRIMARY KEY,
                licenseKey TEXT NOT NULL,
                updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ License table created successfully.');
        process.exit(0);
    } catch (e) {
        console.error('Failed to create license table:', e);
        process.exit(1);
    }
}

main();
