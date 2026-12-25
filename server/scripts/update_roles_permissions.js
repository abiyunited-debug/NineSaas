const pool = require('../config/db');

async function migrate() {
    try {
        console.log('Starting Roles Permissions Migration...');

        // 1. Add permissions column to roles table
        console.log('Adding permissions column to roles table...');
        try {
            await pool.query('ALTER TABLE roles ADD COLUMN permissions JSON DEFAULT NULL');
            console.log('✅ Added permissions column.');
        } catch (e) {
            if (e.code === 'ER_DUP_FIELDNAME') {
                console.log('ℹ️ permissions column already exists.');
            } else {
                throw e;
            }
        }

        // 2. Define full permissions for Admin
        const fullPermissions = {
            dashboard: { view: true, add: true, edit: true, delete: true },
            inventory: { view: true, add: true, edit: true, delete: true },
            production: { view: true, add: true, edit: true, delete: true },
            sales: { view: true, add: true, edit: true, delete: true },
            purchases: { view: true, add: true, edit: true, delete: true },
            deliveries: { view: true, add: true, edit: true, delete: true },
            partners: { view: true, add: true, edit: true, delete: true },
            reports: { view: true, add: true, edit: true, delete: true },
            users: { view: true, add: true, edit: true, delete: true },
            settings: { view: true, add: true, edit: true, delete: true }
        };

        const defaultPermissions = {
            dashboard: { view: true, add: false, edit: false, delete: false },
            inventory: { view: true, add: false, edit: false, delete: false },
            production: { view: true, add: false, edit: false, delete: false },
            sales: { view: true, add: false, edit: false, delete: false },
            purchases: { view: true, add: false, edit: false, delete: false },
            deliveries: { view: true, add: false, edit: false, delete: false },
            partners: { view: true, add: false, edit: false, delete: false },
            reports: { view: true, add: false, edit: false, delete: false },
            users: { view: false, add: false, edit: false, delete: false },
            settings: { view: false, add: false, edit: false, delete: false }
        };

        // 3. Update Admin role
        console.log('Updating Admin role with full permissions...');
        await pool.query('UPDATE roles SET permissions = ? WHERE role = ?', [JSON.stringify(fullPermissions), 'Admin']);
        
        // 4. Set default view-only permissions for any other roles (so they aren't completely locked out if existing)
        console.log('Setting default view-only permissions for non-admin roles...');
        await pool.query('UPDATE roles SET permissions = ? WHERE role != ? AND permissions IS NULL', [JSON.stringify(defaultPermissions), 'Admin']);

        console.log('Migration completed successfully!');
        process.exit(0);
    } catch (e) {
        console.error('Migration failed:', e);
        process.exit(1);
    }
}

migrate();
