const bcrypt = require('bcrypt');

/**
 * Seeds a newly provisioned Nine Inventory tenant database.
 */
async function seedInventoryTenant(tenantPool, tenantData) {
    const {
        company_name = 'Nine Inventory',
        owner_name = 'Admin',
        owner_phone = '',
        admin_username = 'admin',
        admin_password_hash
    } = tenantData;

    const nameParts = (owner_name || 'Admin User').trim().split(/\s+/);
    const firstName = nameParts[0] || 'Admin';
    const lastName = nameParts.slice(1).join(' ') || 'User';

    await tenantPool.query(`
        INSERT INTO roles (roleId, role, permissions) VALUES
        (1, 'Admin', '["*"]'),
        (2, 'Manager', '["sales","purchases","inventory","reports"]'),
        (3, 'Cashier', '["sales","pos"]'),
        (4, 'Storekeeper', '["inventory","deliveries"]')
        ON DUPLICATE KEY UPDATE role=VALUES(role);
    `);

    await tenantPool.query(`
        INSERT INTO warehouses (id, name, location) VALUES
        (1, 'Main Warehouse', 'Head Office')
        ON DUPLICATE KEY UPDATE name=VALUES(name);
    `);

    await tenantPool.query(`
        INSERT INTO units (unitId, name, unitCode) VALUES
        (1, 'Pcs', 'PCS'), (2, 'Box', 'BOX'), (3, 'Kg', 'KG'), (4, 'Set', 'SET')
        ON DUPLICATE KEY UPDATE name=VALUES(name);
    `);

    await tenantPool.query(`
        INSERT INTO paymentmethod (id, name, AccountNo, HolderName, AccountType, OpeningBalance, CurrentBalance) VALUES
        (1, 'Cash', 'CASH', 'Cash Register', 'Cash', 0.00, 0.00),
        (2, 'CBE (Commercial Bank of Ethiopia)', '1000...', 'Company Account', 'Bank', 0.00, 0.00)
        ON DUPLICATE KEY UPDATE name=VALUES(name);
    `);

    const defaultCats = [
        ['Sales Deposit', 'Income'],
        ['Customer Advance', 'Income'],
        ['Direct Income', 'Income'],
        ['Purchase Payment', 'Expense'],
        ['Operating Expense', 'Expense'],
        ['Rent', 'Expense'],
        ['Salary & Wages', 'Expense'],
        ['Bank Charges & Tax', 'Expense'],
        ['Transfer Out', 'Transfer'],
        ['Transfer In', 'Transfer'],
        ['Other Expense', 'Expense'],
        ['Other Income', 'Income']
    ];
    for (const [cName, cType] of defaultCats) {
        try {
            await tenantPool.query('INSERT IGNORE INTO bank_transaction_categories (name, type) VALUES (?, ?)', [cName, cType]);
        } catch (_) {}
    }

    try {
        await tenantPool.query(`
            INSERT INTO settings (id, companyName, address, phone)
            VALUES (1, ?, 'Addis Ababa', ?)
            ON DUPLICATE KEY UPDATE companyName=VALUES(companyName), phone=VALUES(phone);
        `, [company_name, owner_phone || '']);
    } catch (_) {}

    let finalHash = admin_password_hash || 'admin123';
    if (!finalHash.startsWith('$2b$') && !finalHash.startsWith('$2a$')) {
        finalHash = await bcrypt.hash(finalHash, 10);
    }

    await tenantPool.query(`
        INSERT INTO users (firstName, lastName, username, password, roleId)
        VALUES (?, ?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE password=VALUES(password);
    `, [firstName, lastName, admin_username, finalHash]);

    console.log(`[PROVISION:INVENTORY] Seeded Nine Inventory workspace for '${company_name}' (admin='${admin_username}').`);
}

module.exports = seedInventoryTenant;
