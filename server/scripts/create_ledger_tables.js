require('dotenv').config();
const mysql = require('mysql2/promise');

async function migrate() {
    let connection;
    try {
        console.log('Connecting to database...');
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'inventoryv8_db'
        });

        console.log('Creating customer_ledger table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS customer_ledger (
                id INT AUTO_INCREMENT PRIMARY KEY,
                CustomerId VARCHAR(50) NOT NULL,
                TransactionType VARCHAR(50) NOT NULL,
                ReferenceId VARCHAR(50) NOT NULL,
                Detail VARCHAR(255) DEFAULT '',
                DebitAmount DECIMAL(15,2) DEFAULT 0.00,
                CreditAmount DECIMAL(15,2) DEFAULT 0.00,
                Amount DECIMAL(15,2) DEFAULT 0.00,
                Flow ENUM('Debit', 'Credit', 'Info') NOT NULL,
                RunningBalance DECIMAL(15,2) NOT NULL,
                TransactionDate DATETIME NOT NULL,
                CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_customer_date (CustomerId, TransactionDate),
                INDEX idx_ref (ReferenceId)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        console.log('Creating vendor_ledger table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS vendor_ledger (
                id INT AUTO_INCREMENT PRIMARY KEY,
                VendorId VARCHAR(50) NOT NULL,
                TransactionType VARCHAR(50) NOT NULL,
                ReferenceId VARCHAR(50) NOT NULL,
                Detail VARCHAR(255) DEFAULT '',
                DebitAmount DECIMAL(15,2) DEFAULT 0.00,
                CreditAmount DECIMAL(15,2) DEFAULT 0.00,
                Amount DECIMAL(15,2) DEFAULT 0.00,
                Flow ENUM('Debit', 'Credit', 'Info') NOT NULL,
                RunningBalance DECIMAL(15,2) NOT NULL,
                TransactionDate DATETIME NOT NULL,
                CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_vendor_date (VendorId, TransactionDate),
                INDEX idx_ref (ReferenceId)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // Check if there is existing data in inventoryv8_db to backfill
        console.log('Backfilling historical customer ledger if existing...');
        const [customers] = await connection.query('SELECT id, name FROM customers');
        for (const customer of customers) {
            const customerId = customer.id;

            const [sales] = await connection.query(`
                SELECT 'Sale' as type, s.ID as refId, s.TotalPrice as amount, s.Date as date, 
                       CONCAT(COALESCE(s.FsNumber, 'Invoice'), ' (Mode: ', COALESCE(pm.name, 'N/A'), ')') as detail, 
                       'Debit' as flow
                FROM sales s
                LEFT JOIN paymentmethod pm ON s.PaymentMethodId = pm.id
                WHERE s.CustomerId = ?
            `, [customerId]);

            const [credits] = await connection.query(`
                SELECT 'Credit Created' as type, id as refId, TotalAmount as amount, CreatedAt as date, CONCAT('Linked to Sale: ', SalesId) as detail, 'Info' as flow
                FROM credit_sales WHERE CustomerId = ?
            `, [customerId]);

            const [payments] = await connection.query(`
                SELECT 'Credit Payment' as type, cp.id as refId, cp.AmountPaid as amount, cp.PaymentDate as date, CONCAT('Ref: ', cp.Notes) as detail, 'Credit' as flow
                FROM credit_payments cp
                JOIN credit_sales cs ON cp.CreditSaleId = cs.id
                WHERE cs.CustomerId = ?
            `, [customerId]);

            const [deposits] = await connection.query(`
                SELECT 'Sale Deposit' as type, sd.id as refId, 
                       (sd.DepositAmount - COALESCE((SELECT SUM(cw.DepositAmount) FROM customer_wallet cw WHERE cw.CustomerId = sd.CustomerId AND cw.Notes LIKE CONCAT('%Auto-wallet overflow%Sale ', sd.SalesId, '%')), 0)) as amount, 
                       sd.DepositDate as date, CONCAT(COALESCE(sd.BankName, ''), ' ', COALESCE(sd.ReferenceNo, '')) as detail, 'Credit' as flow
                FROM sale_deposits sd WHERE sd.CustomerId = ?
            `, [customerId]);

            const [wallets] = await connection.query(`
                SELECT 'Wallet Deposit' as type, id as refId, DepositAmount as amount, DepositDate as date, CONCAT(COALESCE(BankName, ''), ' ', COALESCE(ReferenceNo, '')) as detail, 
                       CASE WHEN Notes LIKE '%Auto-wallet overflow%' THEN 'Info' ELSE 'Credit' END as flow
                FROM customer_wallet WHERE CustomerId = ?
            `, [customerId]);

            const [walletApps] = await connection.query(`
                SELECT 'Wallet Applied' as type, CAST(wa.id AS CHAR) as refId, wa.AmountApplied as amount, wa.AppliedAt as date,
                       CONCAT('Applied to Credit: ', wa.CreditSaleId) as detail, 'Info' as flow
                FROM wallet_applications wa
                JOIN customer_wallet cw ON wa.WalletId = cw.id
                WHERE cw.CustomerId = ?
            `, [customerId]);

            const rawLedger = [...sales, ...credits, ...payments, ...deposits, ...wallets, ...walletApps]
                .map(item => ({
                    ...item,
                    date: item.date ? new Date(item.date) : new Date()
                }))
                .sort((a, b) => new Date(a.date) - new Date(b.date) || String(a.refId).localeCompare(String(b.refId)));

            await connection.query('DELETE FROM customer_ledger WHERE CustomerId = ?', [customerId]);

            let runningBal = 0;
            for (const item of rawLedger) {
                const amt = parseFloat(item.amount || 0);
                let debit = 0;
                let credit = 0;

                if (item.flow === 'Debit') {
                    debit = amt;
                    runningBal += amt;
                } else if (item.flow === 'Credit') {
                    credit = amt;
                    runningBal -= amt;
                }

                await connection.query(`
                    INSERT INTO customer_ledger 
                    (CustomerId, TransactionType, ReferenceId, Detail, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, TransactionDate)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    customerId,
                    item.type,
                    String(item.refId),
                    item.detail || '',
                    debit.toFixed(2),
                    credit.toFixed(2),
                    amt.toFixed(2),
                    item.flow,
                    runningBal.toFixed(2),
                    item.date
                ]);
            }
        }

        console.log('Backfilling historical vendor ledger if existing...');
        const [vendors] = await connection.query('SELECT id, name FROM vendors');
        for (const vendor of vendors) {
            const vendorId = vendor.id;

            const [purchases] = await connection.query(`
                SELECT 'Purchase' as type, p.ID as refId, p.TotalPrice as amount, p.Date as date, 
                       CONCAT(COALESCE(p.FsNumber, 'Invoice'), ' (Mode: ', COALESCE(pm.name, 'N/A'), ')') as detail, 
                       'Debit' as flow
                FROM purchase p
                LEFT JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
                WHERE p.VendorId = ?
            `, [vendorId]);

            const [credits] = await connection.query(`
                SELECT 'Credit Created' as type, id as refId, TotalAmount as amount, CreatedAt as date, CONCAT('Linked to Purchase: ', PurchaseId) as detail, 'Info' as flow
                FROM credit_purchases WHERE VendorId = ?
            `, [vendorId]);

            const [deposits] = await connection.query(`
                SELECT 'Purchase Deposit' as type, pd.id as refId, 
                       (pd.DepositAmount - COALESCE((SELECT SUM(vw.DepositAmount) FROM vendor_wallet vw WHERE vw.VendorId = pd.VendorId AND vw.Notes LIKE CONCAT('%Auto-wallet overflow%Purchase ', pd.PurchaseId, '%')), 0)) as amount, 
                       pd.DepositDate as date, CONCAT(COALESCE(pd.BankName, ''), ' ', COALESCE(pd.ReferenceNo, '')) as detail, 'Credit' as flow
                FROM purchase_deposits pd WHERE pd.VendorId = ?
            `, [vendorId]);

            const [wallets] = await connection.query(`
                SELECT 'Wallet Deposit' as type, id as refId, DepositAmount as amount, DepositDate as date, CONCAT(COALESCE(BankName, ''), ' ', COALESCE(ReferenceNo, '')) as detail, 
                       CASE WHEN Notes LIKE '%Auto-wallet overflow%' THEN 'Info' ELSE 'Credit' END as flow
                FROM vendor_wallet WHERE VendorId = ?
            `, [vendorId]);

            const [walletApps] = await connection.query(`
                SELECT 'Wallet Applied' as type, CAST(wa.id AS CHAR) as refId, wa.AmountApplied as amount, wa.AppliedAt as date,
                       CONCAT('Applied to Credit: ', wa.CreditPurchaseId) as detail, 'Info' as flow
                FROM vendor_wallet_applications wa
                JOIN vendor_wallet vw ON wa.WalletId = vw.id
                WHERE vw.VendorId = ?
            `, [vendorId]);

            const rawLedger = [...purchases, ...credits, ...deposits, ...wallets, ...walletApps]
                .map(item => ({
                    ...item,
                    date: item.date ? new Date(item.date) : new Date()
                }))
                .sort((a, b) => new Date(a.date) - new Date(b.date) || String(a.refId).localeCompare(String(b.refId)));

            await connection.query('DELETE FROM vendor_ledger WHERE VendorId = ?', [vendorId]);

            let runningBal = 0;
            for (const item of rawLedger) {
                const amt = parseFloat(item.amount || 0);
                let debit = 0;
                let credit = 0;

                if (item.flow === 'Debit') {
                    debit = amt;
                    runningBal += amt;
                } else if (item.flow === 'Credit') {
                    credit = amt;
                    runningBal -= amt;
                }

                await connection.query(`
                    INSERT INTO vendor_ledger 
                    (VendorId, TransactionType, ReferenceId, Detail, DebitAmount, CreditAmount, Amount, Flow, RunningBalance, TransactionDate)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    vendorId,
                    item.type,
                    String(item.refId),
                    item.detail || '',
                    debit.toFixed(2),
                    credit.toFixed(2),
                    amt.toFixed(2),
                    item.flow,
                    runningBal.toFixed(2),
                    item.date
                ]);
            }
        }

        console.log('✅ Tables created and synchronized successfully in inventoryv8_db!');
    } catch (err) {
        console.error('Migration error:', err);
    } finally {
        if (connection) await connection.end();
    }
}

migrate();
