const pool = require('../config/db');

async function update() {
    try {
        console.log('Adding telegramChatId to customers...');
        await pool.query('ALTER TABLE customers ADD COLUMN IF NOT EXISTS telegramChatId VARCHAR(255)');
        console.log('Database updated successfully');
        process.exit(0);
    } catch (e) {
        console.error('Error updating database:', e);
        process.exit(1);
    }
}

update();
