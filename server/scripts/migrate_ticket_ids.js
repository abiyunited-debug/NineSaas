const pool = require('../config/db');

async function migrate() {
    try {
        console.log('Migrating Tickets and Resolutions to String IDs...');

        await pool.query('SET FOREIGN_KEY_CHECKS = 0');

        // Drop constraints if they exist (we can try-catch or just use the names from error)
        try { await pool.query('ALTER TABLE ticketresolutionitems DROP FOREIGN KEY ticketresolutionitems_ibfk_1'); } catch(e){}
        try { await pool.query('ALTER TABLE ticketresolutions DROP FOREIGN KEY ticketresolutions_ibfk_1'); } catch(e){}

        // 1. ticketresolutionitems
        console.log('Altering ticketresolutionitems resolutionId column...');
        await pool.query('ALTER TABLE ticketresolutionitems MODIFY COLUMN resolutionId VARCHAR(50) NOT NULL');

        // 2. ticketresolutions
        console.log('Altering ticketresolutions columns...');
        await pool.query('ALTER TABLE ticketresolutions MODIFY COLUMN id VARCHAR(50) NOT NULL');
        await pool.query('ALTER TABLE ticketresolutions MODIFY COLUMN ticketId VARCHAR(50) NOT NULL');

        // 3. tickets
        console.log('Altering tickets id column...');
        await pool.query('ALTER TABLE tickets MODIFY COLUMN id VARCHAR(50) NOT NULL');

        // 4. Convert existing numeric IDs to TIK-000 format
        console.log('Converting existing ticket IDs...');
        await pool.query("UPDATE tickets SET id = CONCAT('TIK-', LPAD(id, 3, '0')) WHERE id NOT LIKE 'TIK-%'");
        
        console.log('Converting existing resolution IDs...');
        await pool.query("UPDATE ticketresolutions SET id = CONCAT('SO-', LPAD(id, 3, '0')) WHERE id NOT LIKE 'SO-%'");
        await pool.query("UPDATE ticketresolutions SET ticketId = CONCAT('TIK-', LPAD(ticketId, 3, '0')) WHERE ticketId NOT LIKE 'TIK-%'");

        console.log('Converting existing resolution item IDs...');
        await pool.query("UPDATE ticketresolutionitems SET resolutionId = CONCAT('SO-', LPAD(resolutionId, 3, '0')) WHERE resolutionId NOT LIKE 'SO-%'");

        // 5. Re-add constraints
        console.log('Re-adding constraints...');
        await pool.query('ALTER TABLE ticketresolutions ADD CONSTRAINT ticketresolutions_ibfk_1 FOREIGN KEY (ticketId) REFERENCES tickets(id)');
        await pool.query('ALTER TABLE ticketresolutionitems ADD CONSTRAINT ticketresolutionitems_ibfk_1 FOREIGN KEY (resolutionId) REFERENCES ticketresolutions(id)');

        await pool.query('SET FOREIGN_KEY_CHECKS = 1');
        
        console.log('Migration completed successfully!');
        process.exit(0);
    } catch (e) {
        console.error('Migration failed:', e);
        process.exit(1);
    }
}

migrate();
