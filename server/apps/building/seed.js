const bcrypt = require('bcrypt');
const { DEFAULT_SMS_TEMPLATE } = require('./services/smsService');

/**
 * Seeds a newly provisioned BuildingMGV2 tenant database with essential defaults:
 * roles, unit types, utility types, payment methods, company settings, and initial admin user.
 */
async function seedBuildingTenant(tenantPool, tenantData) {
    const {
        company_name = 'Building Management System',
        owner_name = 'Admin',
        owner_phone = '',
        admin_username = 'admin',
        admin_password_hash
    } = tenantData;

    const nameParts = (owner_name || 'Admin User').trim().split(/\s+/);
    const firstName = nameParts[0] || 'Admin';
    const lastName = nameParts.slice(1).join(' ') || 'User';

    // 1. Default Roles with BuildingMGV2 module permissions
    const adminPerms = JSON.stringify({
        dashboard: { view: true },
        properties: { view: true, create: true, edit: true, delete: true, tabs: ['buildings', 'units', 'unit_types', 'archived'] },
        tenants: { view: true, create: true, edit: true, delete: true },
        contracts: { view: true, create: true, edit: true, delete: true },
        invoices: { view: true, create: true, edit: true, delete: true, tabs: ['rent', 'utilities', 'utility_types'] },
        users: { view: true, create: true, edit: true, delete: true, tabs: ['users', 'roles'] },
        settings: { view: true, edit: true, tabs: ['company', 'payment_methods', 'telegram', 'sms', 'backup'] }
    });
    const managerPerms = JSON.stringify({
        dashboard: { view: true },
        properties: { view: true, create: true, edit: true, tabs: ['buildings', 'units', 'unit_types'] },
        tenants: { view: true, create: true, edit: true },
        contracts: { view: true, create: true, edit: true },
        invoices: { view: true, create: true, edit: true, tabs: ['rent', 'utilities'] }
    });
    const accountantPerms = JSON.stringify({
        dashboard: { view: true },
        tenants: { view: true },
        contracts: { view: true },
        invoices: { view: true, create: true, edit: true, tabs: ['rent', 'utilities'] }
    });

    await tenantPool.query(
        `INSERT INTO roles (roleId, role, permissions) VALUES
         (1, 'Admin', ?),
         (2, 'Manager', ?),
         (3, 'Accountant', ?)
         ON DUPLICATE KEY UPDATE role = VALUES(role), permissions = VALUES(permissions)`,
        [adminPerms, managerPerms, accountantPerms]
    );

    // 2. Default Unit Types
    const defaultUnitTypes = ['Office', 'Shop', 'Apartment', 'Warehouse', 'Showroom', 'Parking'];
    for (const ut of defaultUnitTypes) {
        await tenantPool.query('INSERT IGNORE INTO unit_types (name) VALUES (?)', [ut]);
    }

    // 3. Default Utility Types
    const defaultUtilityTypes = [
        ['Electricity', 'Monthly electric meter / power charge'],
        ['Water', 'Water & sewerage utility charge'],
        ['Internet', 'Broadband / fiber internet service'],
        ['Generator Fuel', 'Backup generator diesel & power share'],
        ['Security & Cleaning', 'Common area sanitation and guard fee']
    ];
    for (const [uName, uDesc] of defaultUtilityTypes) {
        await tenantPool.query(
            'INSERT IGNORE INTO utility_types (name, description) VALUES (?, ?)',
            [uName, uDesc]
        );
    }

    // 4. Default Payment Methods
    const [[pmCount]] = await tenantPool.query('SELECT COUNT(*) as count FROM payment_methods');
    if ((pmCount?.count || 0) === 0) {
        await tenantPool.query(
            `INSERT INTO payment_methods (bankName, accountNo) VALUES
             ('Cash', 'CASH'),
             ('CBE (Commercial Bank of Ethiopia)', '1000000000000')`
        );
    }

    // 5. Company Settings
    await tenantPool.query(
        `INSERT INTO settings (id, companyName, address, phone, smsGatewayMode, smsTemplate)
         VALUES (1, ?, 'Addis Ababa, Ethiopia', ?, 'PHONE_LINK', ?)
         ON DUPLICATE KEY UPDATE companyName = VALUES(companyName), phone = VALUES(phone)`,
        [company_name, owner_phone || '', DEFAULT_SMS_TEMPLATE]
    );

    // 6. Seed Initial Admin User
    let finalHash = admin_password_hash || 'admin123';
    if (!finalHash.startsWith('$2b$') && !finalHash.startsWith('$2a$')) {
        finalHash = await bcrypt.hash(finalHash, 10);
    }

    await tenantPool.query(
        `INSERT INTO users (firstName, lastName, username, password, roleId)
         VALUES (?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE password = VALUES(password)`,
        [firstName, lastName, admin_username, finalHash]
    );

    console.log(`[PROVISION:BUILDING] Seeded BuildingMGV2 workspace for '${company_name}' (admin='${admin_username}').`);
}

module.exports = seedBuildingTenant;
