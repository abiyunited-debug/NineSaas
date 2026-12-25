const db = require('../config/db');
const { asyncLocalStorage } = require('../../../config/tenantManager');

const migratedTenants = new Map();

async function safeExec(sql) {
    try {
        await db.query(sql);
    } catch (e) {
        // Ignore duplicate column / table already exists errors
    }
}

async function addColumnIfNotExists(table, column, definition) {
    try {
        const [cols] = await db.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
        if (cols.length === 0) {
            await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
            console.log(`[DB MIGRATION] Added column ${table}.${column}`);
        }
    } catch (e) {
        // Ignore if table doesn't exist or column already exists
    }
}

async function runSchemaMigrations() {
    try {
        // 1. Create missing lookup & feature tables if they don't exist
        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`codes\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`name\` varchar(255) NOT NULL,
                PRIMARY KEY (\`id\`),
                UNIQUE KEY \`name\` (\`name\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`itemtypes\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`name\` varchar(255) NOT NULL,
                PRIMARY KEY (\`id\`),
                UNIQUE KEY \`name\` (\`name\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`sizes\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`name\` varchar(255) NOT NULL,
                PRIMARY KEY (\`id\`),
                UNIQUE KEY \`name\` (\`name\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`credit_sales\` (
                \`id\` varchar(50) NOT NULL,
                \`SalesId\` varchar(50) NOT NULL DEFAULT '',
                \`CustomerId\` varchar(50) DEFAULT NULL,
                \`TotalAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AmountPaid\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`RemainingAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`Status\` enum('Unpaid','Partial','Settled') NOT NULL DEFAULT 'Unpaid',
                \`Notes\` text DEFAULT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`credit_payments\` (
                \`id\` varchar(50) NOT NULL,
                \`CreditSaleId\` varchar(50) NOT NULL,
                \`AmountPaid\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`PaymentDate\` date NOT NULL,
                \`PaymentMethodId\` int(11) DEFAULT NULL,
                \`Notes\` text DEFAULT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`credit_purchases\` (
                \`id\` varchar(50) NOT NULL,
                \`PurchaseId\` varchar(50) NOT NULL,
                \`VendorId\` varchar(50) NOT NULL,
                \`TotalAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AmountPaid\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`RemainingAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`Status\` varchar(50) NOT NULL DEFAULT 'Unpaid',
                \`CreatedAt\` datetime NOT NULL,
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`customer_inquiries\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`customerId\` varchar(50) DEFAULT NULL,
                \`customerName\` varchar(255) DEFAULT NULL,
                \`customerPhone\` varchar(100) DEFAULT NULL,
                \`itemId\` varchar(50) DEFAULT NULL,
                \`itemDescription\` varchar(255) NOT NULL,
                \`quantity\` decimal(10,2) DEFAULT 1.00,
                \`targetPrice\` decimal(15,2) DEFAULT 0.00,
                \`priority\` varchar(50) DEFAULT 'Normal',
                \`status\` varchar(50) DEFAULT 'Pending',
                \`notes\` text DEFAULT NULL,
                \`userId\` int(11) DEFAULT NULL,
                \`createdAt\` datetime DEFAULT current_timestamp(),
                \`updatedAt\` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`customer_ledger\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`CustomerId\` varchar(50) NOT NULL,
                \`TransactionType\` varchar(50) NOT NULL,
                \`ReferenceId\` varchar(50) NOT NULL,
                \`Detail\` varchar(255) DEFAULT '',
                \`DebitAmount\` decimal(15,2) DEFAULT 0.00,
                \`CreditAmount\` decimal(15,2) DEFAULT 0.00,
                \`Amount\` decimal(15,2) DEFAULT 0.00,
                \`Flow\` enum('Debit','Credit','Info') NOT NULL,
                \`RunningBalance\` decimal(15,2) NOT NULL,
                \`TransactionDate\` datetime NOT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`customer_wallet\` (
                \`id\` varchar(50) NOT NULL,
                \`CustomerId\` varchar(50) NOT NULL,
                \`DepositAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`UsedAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AvailableBalance\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`BankName\` varchar(100) DEFAULT NULL,
                \`PaymentMethodIds\` longtext DEFAULT NULL,
                \`ReferenceNo\` varchar(100) DEFAULT NULL,
                \`DepositDate\` datetime NOT NULL,
                \`Notes\` text DEFAULT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`customer_wallet_balance\` (
                \`CustomerId\` varchar(50) NOT NULL,
                \`TotalDeposited\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`TotalUsed\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AvailableBalance\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`UpdatedAt\` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
                PRIMARY KEY (\`CustomerId\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`production_orders\` (
                \`id\` varchar(50) NOT NULL,
                \`date\` date NOT NULL,
                \`targetItemId\` varchar(50) NOT NULL,
                \`targetQty\` decimal(12,2) NOT NULL,
                \`producedQty\` decimal(12,2) DEFAULT 0.00,
                \`status\` varchar(30) DEFAULT 'Requested',
                \`notes\` text DEFAULT NULL,
                \`targetWarehouseId\` int(11) DEFAULT NULL,
                \`userId\` int(11) DEFAULT NULL,
                \`createdAt\` timestamp NOT NULL DEFAULT current_timestamp(),
                \`updatedAt\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`production_order_items\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`productionOrderId\` varchar(50) NOT NULL,
                \`itemId\` varchar(50) NOT NULL,
                \`requestedQty\` decimal(12,2) NOT NULL,
                \`issuedQty\` decimal(12,2) DEFAULT 0.00,
                \`warehouseId\` int(11) DEFAULT NULL,
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`purchase_deposits\` (
                \`id\` varchar(50) NOT NULL,
                \`PurchaseId\` varchar(50) NOT NULL,
                \`VendorId\` varchar(50) DEFAULT NULL,
                \`DepositAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AppliedToCreditId\` varchar(50) DEFAULT NULL,
                \`BankName\` varchar(100) DEFAULT NULL,
                \`PaymentMethodIds\` longtext DEFAULT NULL,
                \`ReferenceNo\` varchar(100) DEFAULT NULL,
                \`DepositDate\` datetime NOT NULL,
                \`Notes\` text DEFAULT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`sale_deposits\` (
                \`id\` varchar(50) NOT NULL,
                \`SalesId\` varchar(50) NOT NULL,
                \`CustomerId\` varchar(50) DEFAULT NULL,
                \`DepositAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AppliedToCreditId\` varchar(50) DEFAULT NULL,
                \`BankName\` varchar(100) DEFAULT NULL,
                \`PaymentMethodIds\` longtext DEFAULT NULL,
                \`ReferenceNo\` varchar(100) DEFAULT NULL,
                \`DepositDate\` datetime NOT NULL,
                \`Notes\` text DEFAULT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`vendor_ledger\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`VendorId\` varchar(50) NOT NULL,
                \`TransactionType\` varchar(50) NOT NULL,
                \`ReferenceId\` varchar(50) NOT NULL,
                \`Detail\` varchar(255) DEFAULT '',
                \`DebitAmount\` decimal(15,2) DEFAULT 0.00,
                \`CreditAmount\` decimal(15,2) DEFAULT 0.00,
                \`Amount\` decimal(15,2) DEFAULT 0.00,
                \`Flow\` enum('Debit','Credit','Info') NOT NULL,
                \`RunningBalance\` decimal(15,2) NOT NULL,
                \`TransactionDate\` datetime NOT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`vendor_wallet\` (
                \`id\` varchar(50) NOT NULL,
                \`VendorId\` varchar(50) NOT NULL,
                \`DepositAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`UsedAmount\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AvailableBalance\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`BankName\` varchar(100) DEFAULT NULL,
                \`PaymentMethodIds\` longtext DEFAULT NULL,
                \`ReferenceNo\` varchar(100) DEFAULT NULL,
                \`DepositDate\` datetime NOT NULL,
                \`Notes\` text DEFAULT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`vendor_wallet_applications\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`WalletId\` varchar(50) NOT NULL,
                \`CreditPurchaseId\` varchar(50) NOT NULL,
                \`AmountApplied\` decimal(15,2) NOT NULL,
                \`AppliedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`vendor_wallet_balance\` (
                \`VendorId\` varchar(50) NOT NULL,
                \`TotalDeposited\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`TotalUsed\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AvailableBalance\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`UpdatedAt\` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
                PRIMARY KEY (\`VendorId\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`wallet_applications\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`WalletId\` varchar(50) NOT NULL,
                \`CreditSaleId\` varchar(50) NOT NULL,
                \`AmountApplied\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`AppliedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`bank_ledger\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`PaymentMethodId\` int(11) NOT NULL,
                \`TransactionType\` varchar(50) NOT NULL,
                \`ReferenceId\` varchar(100) DEFAULT NULL,
                \`DebitAmount\` decimal(15,2) DEFAULT 0.00,
                \`CreditAmount\` decimal(15,2) DEFAULT 0.00,
                \`Amount\` decimal(15,2) DEFAULT 0.00,
                \`Flow\` enum('Debit','Credit','Info') NOT NULL,
                \`RunningBalance\` decimal(15,2) NOT NULL DEFAULT 0.00,
                \`CounterpartyName\` varchar(150) DEFAULT NULL,
                \`CounterpartyAccount\` varchar(100) DEFAULT NULL,
                \`TransactionDate\` datetime NOT NULL,
                \`Description\` text DEFAULT NULL,
                \`Category\` varchar(100) DEFAULT 'General',
                \`Reconciled\` tinyint(1) DEFAULT 0,
                \`UserId\` int(11) DEFAULT NULL,
                \`CreatedAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`),
                KEY \`idx_pm_date\` (\`PaymentMethodId\`, \`TransactionDate\`),
                KEY \`idx_ref\` (\`ReferenceId\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        await safeExec(`
            CREATE TABLE IF NOT EXISTS \`bank_transaction_categories\` (
                \`id\` int(11) NOT NULL AUTO_INCREMENT,
                \`name\` varchar(100) NOT NULL,
                \`type\` varchar(50) DEFAULT 'Both',
                \`createdAt\` datetime DEFAULT current_timestamp(),
                PRIMARY KEY (\`id\`),
                UNIQUE KEY \`idx_name\` (\`name\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
        `);

        // Seed default categories if empty
        try {
            const [catRows] = await db.query('SELECT COUNT(*) as c FROM bank_transaction_categories');
            if (catRows[0].c === 0) {
                const defaultCats = [
                    ['Operating Expense', 'Expense'],
                    ['Rent', 'Expense'],
                    ['Salaries & Wages', 'Expense'],
                    ['Utilities (Water/Electric)', 'Expense'],
                    ['Fuel & Transport', 'Expense'],
                    ['Tax & Government Fees', 'Expense'],
                    ['Office Supplies', 'Expense'],
                    ['Maintenance & Repairs', 'Expense'],
                    ['Bank Service Fee', 'Expense'],
                    ['Owner Capital / Deposit', 'Income'],
                    ['Owner Drawing / Payout', 'Expense'],
                    ['Sales Revenue', 'Income'],
                    ['Inventory Purchase', 'Expense'],
                    ['Internal Transfer', 'Both'],
                    ['Other', 'Both']
                ];
                for (const [cName, cType] of defaultCats) {
                    await safeExec(`INSERT IGNORE INTO bank_transaction_categories (name, type) VALUES ('${cName}', '${cType}')`);
                }
            }
        } catch (_) {}

        // 2. Add missing columns to existing tables if needed
        await addColumnIfNotExists('paymentmethod', 'HolderName', 'varchar(150) DEFAULT NULL');
        await addColumnIfNotExists('paymentmethod', 'AccountType', "varchar(50) DEFAULT 'Bank'");
        await addColumnIfNotExists('paymentmethod', 'OpeningBalance', 'decimal(15,2) DEFAULT 0.00');
        await addColumnIfNotExists('paymentmethod', 'OpeningBalanceDate', 'date DEFAULT NULL');
        await addColumnIfNotExists('paymentmethod', 'CurrentBalance', 'decimal(15,2) DEFAULT 0.00');
        await addColumnIfNotExists('items', 'lowStockAlertQuantity', 'decimal(15,2) DEFAULT 0.00');
        await addColumnIfNotExists('items', 'image', 'longtext DEFAULT NULL');
        await addColumnIfNotExists('items', 'itemTypeId', 'int(11) DEFAULT NULL');
        await addColumnIfNotExists('items', 'sizeId', 'int(11) DEFAULT NULL');
        await addColumnIfNotExists('items', 'codeId', 'int(11) DEFAULT NULL');

        await addColumnIfNotExists('customers', 'telegramChatId', 'varchar(255) DEFAULT NULL');
        await addColumnIfNotExists('customers', 'salesPersonId', 'int(11) DEFAULT NULL');
        await addColumnIfNotExists('customers', 'salesPersonName', 'varchar(255) DEFAULT NULL');
        await addColumnIfNotExists('customers', 'partnerType', "varchar(20) NOT NULL DEFAULT 'Company'");
        await addColumnIfNotExists('customers', 'contactName', 'varchar(150) DEFAULT NULL');
        await addColumnIfNotExists('customers', 'contactPosition', 'varchar(100) DEFAULT NULL');
        await safeExec("UPDATE customers SET partnerType = 'Personal' WHERE (tin IS NULL OR tin = '' OR tin = '0000000000') AND contactName IS NULL AND partnerType = 'Company'");

        await addColumnIfNotExists('vendors', 'partnerType', "varchar(20) NOT NULL DEFAULT 'Company'");
        await addColumnIfNotExists('vendors', 'contactName', 'varchar(150) DEFAULT NULL');
        await addColumnIfNotExists('vendors', 'contactPosition', 'varchar(100) DEFAULT NULL');
        await safeExec("UPDATE vendors SET partnerType = 'Personal' WHERE (tin IS NULL OR tin = '' OR tin = '0000000000') AND contactName IS NULL AND partnerType = 'Company'");

        await addColumnIfNotExists('proformaitem', 'Discount', 'decimal(10,2) DEFAULT 0.00');
        await addColumnIfNotExists('salesorderitem', 'Discount', 'decimal(10,2) DEFAULT 0.00');

        await addColumnIfNotExists('purchase', 'PaymentMethodId', 'int(11) DEFAULT NULL');
        await addColumnIfNotExists('purchase', 'BankReferenc', 'varchar(100) DEFAULT NULL');
        await addColumnIfNotExists('sales', 'BankReferenc', 'varchar(100) DEFAULT NULL');

        await addColumnIfNotExists('roles', 'permissions', 'longtext DEFAULT NULL');
        await addColumnIfNotExists('settings', 'telegramBotToken', 'varchar(255) DEFAULT NULL');
        await addColumnIfNotExists('settings', 'telegramChatId', 'varchar(255) DEFAULT NULL');
        await addColumnIfNotExists('delivery', 'Type', 'varchar(50) DEFAULT NULL');

        // 3. Ensure all stock & transaction quantity columns support decimals (DECIMAL(15,2))
        await safeExec('ALTER TABLE `quantities` MODIFY COLUMN `onHand` decimal(15,2) DEFAULT 0.00');
        await safeExec('ALTER TABLE `quantities` MODIFY COLUMN `committed` decimal(15,2) DEFAULT 0.00');
        await safeExec('ALTER TABLE `quantities` MODIFY COLUMN `available` decimal(15,2) DEFAULT 0.00');
        await safeExec('ALTER TABLE `transactions` MODIFY COLUMN `quantity` decimal(15,2) DEFAULT 0.00');
        await safeExec('ALTER TABLE `beginning_balances` MODIFY COLUMN `quantity` decimal(15,2) DEFAULT 0.00');
        await safeExec('ALTER TABLE `salesitem` MODIFY COLUMN `Quantity` decimal(15,2) DEFAULT 0.00');
        await safeExec('ALTER TABLE `warehouse_stock` MODIFY COLUMN `onHand` decimal(15,2) DEFAULT 0.00');
    } catch (err) {
        console.error('[DB MIGRATION ERROR]', err.message);
    }
}

function ensureSchemaMigrated() {
    const store = asyncLocalStorage.getStore();
    const key = store?.dbName || '__default__';
    if (!migratedTenants.has(key)) {
        migratedTenants.set(key, runSchemaMigrations());
    }
    return migratedTenants.get(key);
}

module.exports = { ensureSchemaMigrated };

