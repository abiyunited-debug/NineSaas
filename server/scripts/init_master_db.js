const bcrypt = require('bcrypt');
const dotenv = require('dotenv');
const { masterPool, masterDbName } = require('../config/tenantManager');

dotenv.config();

async function initMasterDatabase() {
    console.log(`[INIT MASTER DB] Ensuring master tables exist in '${masterDbName}'...`);

    try {
        // 1. Create 'tenants' table
        await masterPool.query(`
            CREATE TABLE IF NOT EXISTS \`tenants\` (
                \`id\` INT AUTO_INCREMENT PRIMARY KEY,
                \`company_name\` VARCHAR(150) NOT NULL,
                \`subdomain\` VARCHAR(63) NOT NULL UNIQUE,
                \`db_name\` VARCHAR(100) NOT NULL UNIQUE,
                \`owner_name\` VARCHAR(100) NOT NULL,
                \`owner_email\` VARCHAR(150) NOT NULL,
                \`owner_phone\` VARCHAR(50) DEFAULT NULL,
                \`admin_username\` VARCHAR(50) NOT NULL DEFAULT 'admin',
                \`admin_password_hash\` VARCHAR(255) NOT NULL,
                \`status\` ENUM('pending', 'active', 'suspended', 'rejected') NOT NULL DEFAULT 'pending',
                \`plan\` VARCHAR(50) NOT NULL DEFAULT 'standard',
                \`app_type\` VARCHAR(50) NOT NULL DEFAULT 'inventory',
                \`max_users\` INT NOT NULL DEFAULT 10,
                \`notes\` TEXT DEFAULT NULL,
                \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                \`approved_at\` TIMESTAMP NULL DEFAULT NULL,
                INDEX idx_subdomain (subdomain),
                INDEX idx_status (status),
                INDEX idx_app_type (app_type)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        // Auto-migrate existing master databases to add `app_type` column if missing
        try {
            const [appTypeCol] = await masterPool.query(`SHOW COLUMNS FROM \`tenants\` LIKE 'app_type'`);
            if (appTypeCol.length === 0) {
                await masterPool.query(`ALTER TABLE \`tenants\` ADD COLUMN \`app_type\` VARCHAR(50) NOT NULL DEFAULT 'inventory' AFTER \`plan\``);
                await masterPool.query(`ALTER TABLE \`tenants\` ADD INDEX idx_app_type (\`app_type\`)`);
                console.log(`[INIT MASTER DB] Auto-added 'app_type' column to existing 'tenants' table.`);
            }
        } catch (migErr) {
            console.warn('[INIT MASTER DB] app_type column check notice:', migErr.message);
        }
        console.log(`[INIT MASTER DB] Table 'tenants' ready.`);

        // 2. Create 'super_admin_roles' table
        await masterPool.query(`
            CREATE TABLE IF NOT EXISTS \`super_admin_roles\` (
                \`id\` INT AUTO_INCREMENT PRIMARY KEY,
                \`name\` VARCHAR(80) NOT NULL UNIQUE,
                \`description\` VARCHAR(255) DEFAULT NULL,
                \`permissions\` LONGTEXT NOT NULL,
                \`is_system\` TINYINT(1) NOT NULL DEFAULT 0,
                \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        console.log(`[INIT MASTER DB] Table 'super_admin_roles' ready.`);

        // Seed default SuperAdmin roles if missing
        const defaultRoles = [
            {
                name: 'Super Admin',
                description: 'Full unrestricted control over all workspaces, users, roles, and settings.',
                is_system: 1,
                permissions: {
                    tenants: { view: true, add: true, edit: true, delete: true },
                    users: { view: true, add: true, edit: true, delete: true },
                    roles: { view: true, add: true, edit: true, delete: true },
                    settings: { view: true, add: true, edit: true, delete: true }
                }
            },
            {
                name: 'Platform Manager',
                description: 'Create, approve, and manage tenant workspaces; read-only access to users, roles, and settings.',
                is_system: 0,
                permissions: {
                    tenants: { view: true, add: true, edit: true, delete: false },
                    users: { view: true, add: false, edit: false, delete: false },
                    roles: { view: true, add: false, edit: false, delete: false },
                    settings: { view: true, add: false, edit: false, delete: false }
                }
            },
            {
                name: 'Support Viewer',
                description: 'Read-only access to monitor workspaces, users, roles, and settings.',
                is_system: 0,
                permissions: {
                    tenants: { view: true, add: false, edit: false, delete: false },
                    users: { view: true, add: false, edit: false, delete: false },
                    roles: { view: true, add: false, edit: false, delete: false },
                    settings: { view: true, add: false, edit: false, delete: false }
                }
            }
        ];

        for (const r of defaultRoles) {
            const [rExist] = await masterPool.query('SELECT id FROM super_admin_roles WHERE name = ?', [r.name]);
            if (rExist.length === 0) {
                await masterPool.query(
                    'INSERT INTO super_admin_roles (name, description, permissions, is_system) VALUES (?, ?, ?, ?)',
                    [r.name, r.description, JSON.stringify(r.permissions), r.is_system]
                );
            }
        }
        const [[superAdminRoleRow]] = await masterPool.query("SELECT id FROM super_admin_roles WHERE name = 'Super Admin' LIMIT 1");
        const superAdminRoleId = superAdminRoleRow ? superAdminRoleRow.id : 1;

        // 3. Create 'super_admins' table
        await masterPool.query(`
            CREATE TABLE IF NOT EXISTS \`super_admins\` (
                \`id\` INT AUTO_INCREMENT PRIMARY KEY,
                \`username\` VARCHAR(50) NOT NULL UNIQUE,
                \`password_hash\` VARCHAR(255) NOT NULL,
                \`name\` VARCHAR(100) DEFAULT 'Super Admin',
                \`email\` VARCHAR(150) DEFAULT NULL,
                \`role\` VARCHAR(50) DEFAULT 'superadmin',
                \`role_id\` INT DEFAULT NULL,
                \`status\` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
                \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        // Auto-migrate existing super_admins table to add role_id & status if missing
        try {
            const [roleIdCol] = await masterPool.query(`SHOW COLUMNS FROM \`super_admins\` LIKE 'role_id'`);
            if (roleIdCol.length === 0) {
                await masterPool.query(`ALTER TABLE \`super_admins\` ADD COLUMN \`role_id\` INT DEFAULT NULL AFTER \`role\``);
                console.log(`[INIT MASTER DB] Auto-added 'role_id' column to 'super_admins'.`);
            }
            const [statusCol] = await masterPool.query(`SHOW COLUMNS FROM \`super_admins\` LIKE 'status'`);
            if (statusCol.length === 0) {
                await masterPool.query(`ALTER TABLE \`super_admins\` ADD COLUMN \`status\` ENUM('active', 'inactive') NOT NULL DEFAULT 'active' AFTER \`role_id\``);
                console.log(`[INIT MASTER DB] Auto-added 'status' column to 'super_admins'.`);
            }
            await masterPool.query('UPDATE super_admins SET role_id = ? WHERE role_id IS NULL', [superAdminRoleId]);
        } catch (saMigErr) {
            console.warn('[INIT MASTER DB] super_admins migration notice:', saMigErr.message);
        }
        console.log(`[INIT MASTER DB] Table 'super_admins' ready.`);

        // 4. Create 'super_admin_settings' table (Telegram Bot & Platform Notifications)
        await masterPool.query(`
            CREATE TABLE IF NOT EXISTS \`super_admin_settings\` (
                \`id\` INT PRIMARY KEY DEFAULT 1,
                \`telegram_bot_token\` VARCHAR(255) DEFAULT '',
                \`telegram_chat_id\` TEXT DEFAULT NULL,
                \`notify_on_new_app_request\` TINYINT(1) NOT NULL DEFAULT 1,
                \`notify_on_new_user\` TINYINT(1) NOT NULL DEFAULT 1,
                \`notify_on_approve\` TINYINT(1) NOT NULL DEFAULT 1,
                \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);
        try {
            await masterPool.query(`ALTER TABLE \`super_admin_settings\` MODIFY COLUMN \`telegram_chat_id\` TEXT DEFAULT NULL`);
        } catch (_) {}
        await masterPool.query(`
            INSERT IGNORE INTO \`super_admin_settings\` (id, telegram_bot_token, telegram_chat_id, notify_on_new_app_request, notify_on_new_user, notify_on_approve)
            VALUES (1, '', '', 1, 1, 1);
        `);
        console.log(`[INIT MASTER DB] Table 'super_admin_settings' ready.`);

        // Auto-migrate existing tenants table to add license_expires_at & license_note if missing
        try {
            const [expCol] = await masterPool.query(`SHOW COLUMNS FROM \`tenants\` LIKE 'license_expires_at'`);
            if (expCol.length === 0) {
                await masterPool.query(`ALTER TABLE \`tenants\` ADD COLUMN \`license_expires_at\` DATETIME NULL DEFAULT NULL AFTER \`status\``);
                console.log(`[INIT MASTER DB] Auto-added 'license_expires_at' column to 'tenants'.`);
            }
            const [noteCol] = await masterPool.query(`SHOW COLUMNS FROM \`tenants\` LIKE 'license_note'`);
            if (noteCol.length === 0) {
                await masterPool.query(`ALTER TABLE \`tenants\` ADD COLUMN \`license_note\` VARCHAR(255) NULL DEFAULT NULL AFTER \`license_expires_at\``);
                console.log(`[INIT MASTER DB] Auto-added 'license_note' column to 'tenants'.`);
            }
        } catch (tMigErr) {
            console.warn('[INIT MASTER DB] tenants license migration notice:', tMigErr.message);
        }

        // 5. Create 'license' table in master DB
        await masterPool.query(`
            CREATE TABLE IF NOT EXISTS \`license\` (
                \`id\` INT AUTO_INCREMENT PRIMARY KEY,
                \`licenseKey\` LONGTEXT NOT NULL,
                \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // 5. Seed default superadmin if not exists
        const defaultUser = process.env.SUPERADMIN_USERNAME || 'superadmin';
        const envPass = (process.env.SUPERADMIN_PASSWORD || '').trim();

        const [existing] = await masterPool.query('SELECT id FROM super_admins WHERE username = ?', [defaultUser]);
        if (existing.length === 0) {
            if (!envPass && process.env.NODE_ENV === 'production') {
                console.error('[INIT MASTER DB] SUPERADMIN_PASSWORD is not set in production. Skipping default superadmin seed.');
            } else {
                const crypto = require('crypto');
                const seedPass = envPass || crypto.randomBytes(12).toString('base64url');
                const hash = await bcrypt.hash(seedPass, 10);
                await masterPool.query(`
                    INSERT INTO super_admins (username, password_hash, name, email, role, role_id, status) 
                    VALUES (?, ?, 'Super Administrator', 'admin@ninesaas.com', 'superadmin', ?, 'active');
                `, [defaultUser, hash, superAdminRoleId]);
                if (!envPass) {
                    console.warn(`[INIT MASTER DB] Seeded dev super admin '${defaultUser}' with generated password: ${seedPass}`);
                } else {
                    console.log(`[INIT MASTER DB] Seeded default super admin: username='${defaultUser}'`);
                }
            }
        } else {
            console.log(`[INIT MASTER DB] Super admin '${defaultUser}' already exists.`);
        }

        console.log(`[INIT MASTER DB] Initialization completed successfully!`);
    } catch (err) {
        console.error('[INIT MASTER DB ERROR]', err.message);
        throw err;
    }
}

if (require.main === module) {
    initMasterDatabase()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}

module.exports = { initMasterDatabase };
