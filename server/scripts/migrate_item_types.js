require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mysql = require('mysql2/promise');

async function migrate() {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'inventoryv8'
    });

    try {
        console.log('Starting Item Types Migration...');

        // 1. Create itemtypes table
        console.log('Creating itemtypes table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS itemtypes (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL UNIQUE
            )
        `);

        // 2. Fetch distinct existing item types from items table
        console.log('Fetching distinct item types...');
        const [types] = await connection.query('SELECT DISTINCT itemType FROM items WHERE itemType IS NOT NULL AND itemType != ""');
        
        // 3. Insert unique types into itemtypes table
        for (const t of types) {
            console.log(`Inserting item type: ${t.itemType}`);
            await connection.query('INSERT IGNORE INTO itemtypes (name) VALUES (?)', [t.itemType]);
        }

        // 4. Add itemTypeId column to items table if it doesn't exist
        console.log('Adding itemTypeId column to items table...');
        try {
            await connection.query('ALTER TABLE items ADD COLUMN itemTypeId INT');
            console.log('Added foreign key constraint...');
            await connection.query('ALTER TABLE items ADD CONSTRAINT fk_item_type FOREIGN KEY (itemTypeId) REFERENCES itemtypes(id) ON DELETE SET NULL');
        } catch (err) {
            if (err.code === 'ER_DUP_FIELDNAME') {
                console.log('Column itemTypeId already exists.');
            } else {
                throw err;
            }
        }

        // 5. Update items.itemTypeId based on items.itemType
        console.log('Updating items with itemTypeId...');
        await connection.query(`
            UPDATE items i
            JOIN itemtypes it ON i.itemType = it.name
            SET i.itemTypeId = it.id
            WHERE i.itemType IS NOT NULL
        `);

        console.log('Migration completed successfully.');
        console.log('NOTE: The old itemType column is intentionally kept for rollback safety. You can drop it later once everything is verified.');

    } catch (error) {
        console.error('Migration failed:', error);
    } finally {
        await connection.end();
    }
}

migrate();
