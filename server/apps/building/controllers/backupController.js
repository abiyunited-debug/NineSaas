const db = require('../config/db');

const jsonToCsv = (items) => {
    if (!items || items.length === 0) return '';
    const header = Object.keys(items[0]);
    const csvContent = [
        header.join(','), 
        ...items.map(row => header.map(fieldName => {
            const val = row[fieldName];
            if (val === null || val === undefined) return '';
            const str = String(val).replace(/"/g, '""');
            return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
        }).join(','))
    ].join('\n');
    return csvContent;
};

const MODULE_TABLES = {
    properties: ['buildings', 'unit_types', 'units'],
    tenants: ['tenants'],
    contracts: ['contracts', 'contract_units', 'contract_agreements', 'contract_terminations'],
    billing: ['invoices', 'invoice_units', 'utility_bills', 'utility_types', 'payment_methods'],
    users: ['users', 'roles'],
    settings: ['settings', 'license']
};

exports.exportDatabase = async (req, res) => {
    try {
        const { module: moduleName, format } = req.query;
        const isCsv = format === 'csv';
        let tablesToExport = [];
        
        const [dbNameResult] = await db.query('SELECT DATABASE() as dbName');
        const dbName = dbNameResult[0].dbName;

        if (moduleName && moduleName !== 'full_database' && MODULE_TABLES[moduleName]) {
            tablesToExport = MODULE_TABLES[moduleName];
        } else {
            const [tables] = await db.query('SELECT table_name FROM information_schema.tables WHERE table_schema = ?', [dbName]);
            tablesToExport = tables.map(row => row.table_name || row.TABLE_NAME);
        }
        
        const backupData = {};

        for (const tableName of tablesToExport) {
            try {
                const [tableData] = await db.query(`SELECT * FROM \`${tableName}\``);
                backupData[tableName] = isCsv ? jsonToCsv(tableData) : tableData;
            } catch (err) {
                console.warn(`Skipping table ${tableName}: ${err.message}`);
            }
        }

        res.json({
            backupDate: new Date().toISOString(),
            version: "2.0",
            format: isCsv ? 'csv' : 'json',
            module: moduleName || 'full_database',
            data: backupData
        });
    } catch (e) {
        console.error("Backup Error:", e);
        res.status(500).json({ error: e.message });
    }
};

exports.importDatabase = async (req, res) => {
    let connection;
    try {
        const { data } = req.body;
        
        if (!data || typeof data !== 'object') {
            return res.status(400).json({ error: 'Invalid backup file format. Expected a "data" object.' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();
        await connection.query('SET FOREIGN_KEY_CHECKS = 0');

        for (const [tableName, rows] of Object.entries(data)) {
            if (!Array.isArray(rows) || rows.length === 0) continue;

            await connection.query(`DELETE FROM \`${tableName}\``);

            const columns = Object.keys(rows[0]);
            const placeholders = columns.map(() => '?').join(', ');
            const sql = `INSERT INTO \`${tableName}\` (${columns.map(c => `\`${c}\``).join(', ')}) VALUES (${placeholders})`;

            for (const row of rows) {
                const values = columns.map(col => {
                    const val = row[col];
                    if (val === undefined || val === '') return null;
                    if (typeof val === 'object' && val !== null) return JSON.stringify(val);
                    return val;
                });
                await connection.query(sql, values);
            }
        }

        await connection.query('SET FOREIGN_KEY_CHECKS = 1');
        await connection.commit();
        res.json({ message: 'Backup imported successfully.' });
    } catch (e) {
        if (connection) {
            await connection.query('SET FOREIGN_KEY_CHECKS = 1');
            await connection.rollback();
        }
        console.error("Import Error:", e);
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
