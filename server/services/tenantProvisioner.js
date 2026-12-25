const fs = require('fs');
const path = require('path');
const { masterPool, getTenantPool, invalidateTenantCache, ensureTenantAppsTable, cpanelPrefix } = require('../config/tenantManager');
const cpanelService = require('./cpanelService');
const { getAppDefinition } = require('../apps/registry');

class TenantProvisioner {
    /**
     * Compute full database name respecting cPanel prefix if set
     */
    getTenantDbName(subdomain) {
        const cleanSub = subdomain.toLowerCase().replace(/[^a-z0-9_]/g, '');
        return `${cpanelPrefix}tenant_${cleanSub}_db`;
    }

    getAppDbName(subdomain, appType) {
        const cleanSub = subdomain.toLowerCase().replace(/[^a-z0-9_]/g, '');
        const cleanApp = String(appType || 'inventory').toLowerCase().replace(/[^a-z0-9_]/g, '');
        const suffixMap = { inventory: 'inv', building: 'bmg', hr: 'hr' };
        const suf = suffixMap[cleanApp] || cleanApp;
        return `${cpanelPrefix}tenant_${cleanSub}_${suf}_db`;
    }

    /**
     * Create the physical MySQL database
     */
    async createDatabase(dbName, rawDbName) {
        // Attempt 0: Check if database already exists (e.g. manually created in cPanel)
        try {
            const testPool = await getTenantPool(dbName);
            await testPool.query('SELECT 1');
            console.log(`[PROVISION] Database '${dbName}' already exists and is accessible. Skipping database creation.`);
            return true;
        } catch (existErr) {
            // DB does not exist yet or user not yet assigned, proceed to create
        }

        let created = false;

        // Attempt 1: Direct SQL query
        try {
            await masterPool.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
            created = true;
            console.log(`[PROVISION] Database created via direct SQL: ${dbName}`);
        } catch (sqlErr) {
            console.warn(`[PROVISION] Direct SQL CREATE DATABASE failed (${sqlErr.message}). Checking cPanel UAPI...`);

            // Attempt 2: cPanel UAPI if configured
            if (cpanelService.isConfigured()) {
                try {
                    await cpanelService.createDatabase(rawDbName);
                    if (process.env.DB_USER) {
                        await cpanelService.setPrivileges(dbName, process.env.DB_USER);
                    }
                    created = true;
                    console.log(`[PROVISION] Database created via cPanel UAPI: ${dbName}`);
                } catch (cpErr) {
                    throw new Error(`Failed to create database via SQL and cPanel: ${cpErr.message}`);
                }
            } else {
                throw new Error(`Cannot create database '${dbName}': MySQL user lacks CREATE privilege. Either create the database '${dbName}' in cPanel MySQL Databases and assign '${process.env.DB_USER || 'your user'}' to it, or set a valid CPANEL_API_TOKEN in .env for 1-click automatic creation.`);
            }
        }

        return created;
    }

    /**
     * Run an app's schema SQL file statement by statement
     */
    async executeSchemaTemplate(tenantPool, appType = 'inventory') {
        const appDef = getAppDefinition(appType);
        const schemaPath = appDef.schemaFile || path.join(__dirname, '../template_schema.sql');
        if (!fs.existsSync(schemaPath)) {
            throw new Error(`Template schema for app '${appDef.id}' not found at ${schemaPath}`);
        }

        let sqlContent = fs.readFileSync(schemaPath, 'utf8');

        // Clean comments & strip any leftover AUTO_INCREMENT=N offsets so every new tenant starts at ID 1
        sqlContent = sqlContent
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/^--.*$/gm, '')
            .replace(/\bAUTO_INCREMENT\s*=\s*\d+\s*/gi, '');

        // Split into discrete SQL statements
        const statements = sqlContent
            .split(';')
            .map(s => s.trim())
            .filter(s => s.length > 0);

        // Disable foreign key checks while creating all tables
        await tenantPool.query('SET FOREIGN_KEY_CHECKS = 0;');

        for (const stmt of statements) {
            try {
                await tenantPool.query(stmt);
            } catch (err) {
                if (!err.message.includes('already exists')) {
                    console.warn(`[PROVISION NOTICE:${appDef.id}] Schema statement skipped: ${err.message.slice(0, 120)}`);
                }
            }
        }

        await tenantPool.query('SET FOREIGN_KEY_CHECKS = 1;');
        console.log(`[PROVISION:${appDef.id}] Applied ${statements.length} schema statements from ${path.basename(schemaPath)}.`);
    }

    /**
     * Seed initial essential company data using the registered SaaS app's seeder
     */
    async seedTenantData(tenantPool, tenantData) {
        const appDef = getAppDefinition(tenantData.app_type || 'inventory');
        if (typeof appDef.seed !== 'function') {
            throw new Error(`No seed function registered for app '${appDef.id}'`);
        }
        await appDef.seed(tenantPool, tenantData);
    }

    /**
     * Complete workflow: Provision a tenant from a Master DB record
     */
    async provisionTenant(tenantId) {
        const [rows] = await masterPool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) {
            throw new Error(`Tenant record ID ${tenantId} not found in Master DB.`);
        }

        const tenant = rows[0];
        const dbName = tenant.db_name;
        const cleanSub = tenant.subdomain.toLowerCase();
        const appDef = getAppDefinition(tenant.app_type || 'inventory');

        console.log(`[PROVISIONING STARTED] App: ${appDef.shortName} (${appDef.id}) | Tenant: ${tenant.company_name} (${tenant.subdomain}) -> DB: ${dbName}`);

        // Step 1: Create Database
        await this.createDatabase(dbName, `tenant_${cleanSub}_db`);

        // Step 2: Connect to the new tenant DB
        const tenantPool = await getTenantPool(dbName);

        // Step 3: Run app-specific schema tables
        await this.executeSchemaTemplate(tenantPool, appDef.id);

        // Step 4: Seed app-specific initial data & admin user
        await this.seedTenantData(tenantPool, tenant);

        // Step 5: Register in tenant_apps & update tenant status to active in Master DB
        await ensureTenantAppsTable();
        await masterPool.query(
            `INSERT INTO tenant_apps (tenant_id, app_type, db_name, status)
             VALUES (?, ?, ?, 'active')
             ON DUPLICATE KEY UPDATE db_name = VALUES(db_name), status = 'active'`,
            [tenantId, appDef.id, dbName]
        );
        await masterPool.query(`
            UPDATE tenants 
            SET status = 'active', approved_at = NOW() 
            WHERE id = ?
        `, [tenantId]);

        // Invalidate memory cache so next request resolves immediately
        invalidateTenantCache(tenant.subdomain);

        console.log(`[PROVISIONING COMPLETE] Tenant ${tenant.subdomain} (${appDef.id}) is now ACTIVE!`);
        return { success: true, subdomain: tenant.subdomain, dbName, app_type: appDef.id, app_name: appDef.shortName };
    }

    /**
     * Provision & attach an additional SaaS app (inventory / building / hr) onto an existing subdomain.
     * Copies the company's primary Admin username + bcrypt password hash into the new app DB (Option A).
     */
    async provisionAdditionalApp(tenantId, appType, { customDbName = null } = {}) {
        await ensureTenantAppsTable();
        const cleanApp = String(appType || '').trim().toLowerCase();
        const appDef = getAppDefinition(cleanApp);
        if (!appDef || appDef.id !== cleanApp) {
            throw new Error(`Invalid app_type '${appType}'.`);
        }

        const [rows] = await masterPool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
        if (rows.length === 0) {
            throw new Error(`Tenant ID ${tenantId} not found.`);
        }
        const tenant = rows[0];

        const [existingAppRows] = await masterPool.query(
            'SELECT id, db_name, status FROM tenant_apps WHERE tenant_id = ? AND app_type = ? LIMIT 1',
            [tenantId, cleanApp]
        );
        if (existingAppRows.length > 0 && existingAppRows[0].db_name) {
            await masterPool.query('UPDATE tenant_apps SET status = "active" WHERE id = ?', [existingAppRows[0].id]);
            invalidateTenantCache(tenant.subdomain);
            return { success: true, alreadyProvisioned: true, dbName: existingAppRows[0].db_name, app_type: cleanApp };
        }

        // Read primary Admin credentials from the tenant's primary DB so Admin uses the exact same username & password
        let primaryAdmin = null;
        try {
            if (tenant.db_name) {
                const primaryPool = await getTenantPool(tenant.db_name);
                const [admRows] = await primaryPool.query(
                    `SELECT u.firstName, u.lastName, u.username, u.password
                     FROM users u
                     LEFT JOIN roles r ON u.roleId = r.roleId
                     WHERE u.roleId = 1 OR LOWER(COALESCE(r.role, '')) = 'admin'
                     ORDER BY u.id ASC
                     LIMIT 1`
                );
                if (admRows.length > 0) primaryAdmin = admRows[0];
            }
        } catch (err) {
            console.warn('[PROVISION ADDITIONAL APP] Could not read primary admin:', err.message);
        }

        const dbName = (customDbName && customDbName.trim())
            ? customDbName.trim()
            : this.getAppDbName(tenant.subdomain, cleanApp);
        const rawDbName = dbName.startsWith(cpanelPrefix) ? dbName.slice(cpanelPrefix.length) : dbName;

        await this.createDatabase(dbName, rawDbName);
        const appPool = await getTenantPool(dbName);
        await this.executeSchemaTemplate(appPool, cleanApp);
        await this.seedTenantData(appPool, { ...tenant, app_type: cleanApp, db_name: dbName });

        // Sync primary Admin username + bcrypt hash into the newly seeded app DB (Option A)
        if (primaryAdmin) {
            try {
                const [existingSeedAdmin] = await appPool.query(
                    `SELECT id FROM users WHERE username = ? OR roleId = 1 ORDER BY id ASC LIMIT 1`,
                    [primaryAdmin.username]
                );
                if (existingSeedAdmin.length > 0) {
                    await appPool.query(
                        `UPDATE users SET firstName = ?, lastName = ?, username = ?, password = ?, roleId = 1 WHERE id = ?`,
                        [primaryAdmin.firstName || 'Admin', primaryAdmin.lastName || '', primaryAdmin.username, primaryAdmin.password, existingSeedAdmin[0].id]
                    );
                } else {
                    await appPool.query(
                        `INSERT INTO users (firstName, lastName, username, password, roleId) VALUES (?, ?, ?, ?, 1)`,
                        [primaryAdmin.firstName || 'Admin', primaryAdmin.lastName || '', primaryAdmin.username, primaryAdmin.password]
                    );
                }
            } catch (syncErr) {
                console.warn('[PROVISION ADDITIONAL APP] Admin sync warning:', syncErr.message);
            }
        }

        await masterPool.query(
            `INSERT INTO tenant_apps (tenant_id, app_type, db_name, status)
             VALUES (?, ?, ?, 'active')
             ON DUPLICATE KEY UPDATE db_name = VALUES(db_name), status = 'active'`,
            [tenantId, cleanApp, dbName]
        );

        invalidateTenantCache(tenant.subdomain);
        console.log(`[PROVISION] Enabled additional app '${cleanApp}' (${dbName}) on tenant '${tenant.subdomain}'!`);
        return { success: true, alreadyProvisioned: false, dbName, app_type: cleanApp };
    }
}

module.exports = new TenantProvisioner();
