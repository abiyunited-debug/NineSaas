const pool = require('../config/db');

async function update() {
    try {
        console.log('Adding telegramBotToken to settings...');
        await pool.query('ALTER TABLE settings ADD COLUMN IF NOT EXISTS telegramBotToken VARCHAR(255)');
        console.log('Adding telegramChatId to settings...');
        await pool.query('ALTER TABLE settings ADD COLUMN IF NOT EXISTS telegramChatId VARCHAR(255)');
        console.log('Database updated successfully');
        process.exit(0);
    } catch (e) {
        console.error('Error updating database:', e);
        process.exit(1);
    }
}

update();
