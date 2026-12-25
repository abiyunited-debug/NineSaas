const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');

const normalizeTin = (rawTin) => {
    let tin = (rawTin || '').toString().trim();
    if (!tin) return '0000000000';
    if (/^\d{9,10}$/.test(tin)) return tin.padStart(10, '0');
    return tin;
};

const normalizePartnerType = (rawType, tin) => {
    const t = (rawType || '').toString().trim().toLowerCase();
    if (t === 'personal' || t === 'individual') return 'Personal';
    if (t === 'company' || t === 'business') return 'Company';
    return tin && tin !== '0000000000' ? 'Company' : 'Personal';
};

// ─── Vendor Types ────────────────────────────────────────────────
exports.getVendorTypes = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM vendor_types');
        res.json(rows);
    } catch (e) { res.status(500).json({ message: 'Server error' }); }
};

exports.createVendorType = async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ message: 'Name is required' });
        await db.query('INSERT INTO vendor_types (name) VALUES (?)', [name]);
        res.status(201).json({ message: 'Vendor type created' });
    } catch (e) { res.status(500).json({ message: 'Server error' }); }
};

exports.updateVendorType = async (req, res) => {
    try {
        const { name } = req.body;
        await db.query('UPDATE vendor_types SET name=? WHERE id=?', [name, req.params.id]);
        res.json({ message: 'Vendor type updated' });
    } catch (e) { res.status(500).json({ message: 'Server error' }); }
};

exports.deleteVendorType = async (req, res) => {
    try {
        await db.query('DELETE FROM vendor_types WHERE id=?', [req.params.id]);
        res.json({ message: 'Vendor type deleted' });
    } catch (e) { res.status(500).json({ message: 'Server error' }); }
};

// ─── Customers ───────────────────────────────────────────────────
exports.getCustomers = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT c.*, u.username as salesPersonUsername, u.firstName as salesPersonFirstName, u.lastName as salesPersonLastName, r.role as salesPersonRole
            FROM customers c
            LEFT JOIN users u ON c.salesPersonId = u.id
            LEFT JOIN roles r ON u.roleId = r.roleId
            ORDER BY c.name ASC
        `);
        res.json(rows);
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.createCustomer = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        let { partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, telegramChatId, salesPersonId, salesPersonName } = req.body;
        if (!name || !name.toString().trim()) return res.status(400).json({ message: 'Customer name is required' });
        name = name.toString().trim();
        tin = normalizeTin(tin);
        partnerType = normalizePartnerType(partnerType, tin);
        phone1 = (phone1 || '').toString().trim();
        phone2 = (phone2 || '').toString().trim();

        if (phone1 && !/^\d+$/.test(phone1)) return res.status(400).json({ message: 'Phone1 must contain numbers only' });
        if (phone2 && !/^\d+$/.test(phone2)) return res.status(400).json({ message: 'Phone2 must contain numbers only' });

        if (partnerType === 'Company') {
            if (!/^\d{10}$/.test(tin) || tin === '0000000000') {
                return res.status(400).json({ message: 'Company customer must have a valid 10-digit unique TIN (cannot be 0000000000)' });
            }
            const [existingTin] = await db.query('SELECT id, name FROM customers WHERE tin = ?', [tin]);
            if (existingTin.length > 0) {
                return res.status(400).json({
                    message: `Customer TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
            contactName = (contactName || '').toString().trim() || null;
            contactPosition = (contactPosition || '').toString().trim() || null;
        } else {
            if (!phone1) {
                return res.status(400).json({ message: 'Personal customer must have a unique Primary Phone number' });
            }
            if (!/^\d{10}$/.test(tin)) {
                return res.status(400).json({ message: 'TIN must be exactly 10 digits (or leave blank for 0000000000)' });
            }
            const [existingPhone] = await db.query(
                "SELECT id, name FROM customers WHERE partnerType = 'Personal' AND phone1 = ?",
                [phone1]
            );
            if (existingPhone.length > 0) {
                return res.status(400).json({
                    message: `Phone '${phone1}' is already registered to Personal customer ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
            if (tin !== '0000000000') {
                const [existingTin] = await db.query('SELECT id, name FROM customers WHERE tin = ?', [tin]);
                if (existingTin.length > 0) {
                    return res.status(400).json({
                        message: `Customer TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                    });
                }
            }
            contactName = null;
            contactPosition = null;
        }

        const [[{ maxId }]] = await db.query("SELECT MAX(CAST(SUBSTRING(id, 4) AS UNSIGNED)) AS maxId FROM customers");
        const nextNum = (maxId || 0) + 1;
        const id = `CUS${String(nextNum).padStart(4, '0')}`;

        await db.query(
            'INSERT INTO customers (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, telegramChatId, salesPersonId, salesPersonName) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [id, partnerType, name, contactName, contactPosition, tin, phone1 || null, phone2 || null, address || null, telegramChatId || null, salesPersonId || null, salesPersonName || null]
        );
        res.status(201).json({ message: 'Customer created', id });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.updateCustomer = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        let { partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, telegramChatId, salesPersonId, salesPersonName } = req.body;
        if (!name || !name.toString().trim()) return res.status(400).json({ message: 'Customer name is required' });
        name = name.toString().trim();
        tin = normalizeTin(tin);
        partnerType = normalizePartnerType(partnerType, tin);
        phone1 = (phone1 || '').toString().trim();
        phone2 = (phone2 || '').toString().trim();

        if (phone1 && !/^\d+$/.test(phone1)) return res.status(400).json({ message: 'Phone1 must contain numbers only' });
        if (phone2 && !/^\d+$/.test(phone2)) return res.status(400).json({ message: 'Phone2 must contain numbers only' });

        if (partnerType === 'Company') {
            if (!/^\d{10}$/.test(tin) || tin === '0000000000') {
                return res.status(400).json({ message: 'Company customer must have a valid 10-digit unique TIN (cannot be 0000000000)' });
            }
            const [existingTin] = await db.query('SELECT id, name FROM customers WHERE tin = ? AND id != ?', [tin, req.params.id]);
            if (existingTin.length > 0) {
                return res.status(400).json({
                    message: `Customer TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
            contactName = (contactName || '').toString().trim() || null;
            contactPosition = (contactPosition || '').toString().trim() || null;
        } else {
            if (!phone1) {
                return res.status(400).json({ message: 'Personal customer must have a unique Primary Phone number' });
            }
            if (!/^\d{10}$/.test(tin)) {
                return res.status(400).json({ message: 'TIN must be exactly 10 digits (or leave blank for 0000000000)' });
            }
            const [existingPhone] = await db.query(
                "SELECT id, name FROM customers WHERE partnerType = 'Personal' AND phone1 = ? AND id != ?",
                [phone1, req.params.id]
            );
            if (existingPhone.length > 0) {
                return res.status(400).json({
                    message: `Phone '${phone1}' is already registered to Personal customer ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
            if (tin !== '0000000000') {
                const [existingTin] = await db.query('SELECT id, name FROM customers WHERE tin = ? AND id != ?', [tin, req.params.id]);
                if (existingTin.length > 0) {
                    return res.status(400).json({
                        message: `Customer TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                    });
                }
            }
            contactName = null;
            contactPosition = null;
        }

        await db.query(
            'UPDATE customers SET partnerType=?, name=?, contactName=?, contactPosition=?, tin=?, phone1=?, phone2=?, address=?, telegramChatId=?, salesPersonId=?, salesPersonName=? WHERE id=?',
            [partnerType, name, contactName, contactPosition, tin, phone1 || null, phone2 || null, address || null, telegramChatId || null, salesPersonId || null, salesPersonName || null, req.params.id]
        );
        res.json({ message: 'Customer updated' });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.deleteCustomer = async (req, res) => {
    try {
        await db.query('DELETE FROM customers WHERE id=?', [req.params.id]);
        res.json({ message: 'Customer deleted' });
    } catch (e) { res.status(500).json({ message: 'Server error' }); }
};

// ─── Vendors ─────────────────────────────────────────────────────
exports.getVendors = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(
            `SELECT v.*, vt.name AS vendorTypeName 
             FROM vendors v LEFT JOIN vendor_types vt ON v.vendorTypeId = vt.id`
        );
        res.json(rows);
    } catch (e) { res.status(500).json({ message: 'Server error' }); }
};

exports.createVendor = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        let { partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, vendorTypeId } = req.body;
        if (!name || !name.toString().trim()) return res.status(400).json({ message: 'Vendor name is required' });
        name = name.toString().trim();
        tin = normalizeTin(tin);
        partnerType = normalizePartnerType(partnerType, tin);
        phone1 = (phone1 || '').toString().trim();
        phone2 = (phone2 || '').toString().trim();

        if (phone1 && !/^\d+$/.test(phone1)) return res.status(400).json({ message: 'Phone1 must contain numbers only' });
        if (phone2 && !/^\d+$/.test(phone2)) return res.status(400).json({ message: 'Phone2 must contain numbers only' });

        if (partnerType === 'Company') {
            if (!/^\d{10}$/.test(tin) || tin === '0000000000') {
                return res.status(400).json({ message: 'Company vendor must have a valid 10-digit unique TIN (cannot be 0000000000)' });
            }
            const [existingTin] = await db.query('SELECT id, name FROM vendors WHERE tin = ?', [tin]);
            if (existingTin.length > 0) {
                return res.status(400).json({
                    message: `Vendor TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
            contactName = (contactName || '').toString().trim() || null;
            contactPosition = (contactPosition || '').toString().trim() || null;
        } else {
            if (!phone1) {
                return res.status(400).json({ message: 'Personal vendor must have a unique Primary Phone number' });
            }
            if (!/^\d{10}$/.test(tin)) {
                return res.status(400).json({ message: 'TIN must be exactly 10 digits (or leave blank for 0000000000)' });
            }
            const [existingPhone] = await db.query(
                "SELECT id, name FROM vendors WHERE partnerType = 'Personal' AND phone1 = ?",
                [phone1]
            );
            if (existingPhone.length > 0) {
                return res.status(400).json({
                    message: `Phone '${phone1}' is already registered to Personal vendor ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
            if (tin !== '0000000000') {
                const [existingTin] = await db.query('SELECT id, name FROM vendors WHERE tin = ?', [tin]);
                if (existingTin.length > 0) {
                    return res.status(400).json({
                        message: `Vendor TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                    });
                }
            }
            contactName = null;
            contactPosition = null;
        }

        const [[{ maxId }]] = await db.query("SELECT MAX(CAST(SUBSTRING(id, 4) AS UNSIGNED)) AS maxId FROM vendors");
        const nextNum = (maxId || 0) + 1;
        const id = `VEN${String(nextNum).padStart(4, '0')}`;

        await db.query(
            'INSERT INTO vendors (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, vendorTypeId) VALUES (?,?,?,?,?,?,?,?,?,?)',
            [id, partnerType, name, contactName, contactPosition, tin, phone1 || null, phone2 || null, address || null, vendorTypeId || null]
        );
        res.status(201).json({ message: 'Vendor created', id });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.updateVendor = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        let { partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, vendorTypeId } = req.body;
        if (!name || !name.toString().trim()) return res.status(400).json({ message: 'Vendor name is required' });
        name = name.toString().trim();
        tin = normalizeTin(tin);
        partnerType = normalizePartnerType(partnerType, tin);
        phone1 = (phone1 || '').toString().trim();
        phone2 = (phone2 || '').toString().trim();

        if (phone1 && !/^\d+$/.test(phone1)) return res.status(400).json({ message: 'Phone1 must contain numbers only' });
        if (phone2 && !/^\d+$/.test(phone2)) return res.status(400).json({ message: 'Phone2 must contain numbers only' });

        if (partnerType === 'Company') {
            if (!/^\d{10}$/.test(tin) || tin === '0000000000') {
                return res.status(400).json({ message: 'Company vendor must have a valid 10-digit unique TIN (cannot be 0000000000)' });
            }
            const [existingTin] = await db.query('SELECT id, name FROM vendors WHERE tin = ? AND id != ?', [tin, req.params.id]);
            if (existingTin.length > 0) {
                return res.status(400).json({
                    message: `Vendor TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                });
            }
            contactName = (contactName || '').toString().trim() || null;
            contactPosition = (contactPosition || '').toString().trim() || null;
        } else {
            if (!phone1) {
                return res.status(400).json({ message: 'Personal vendor must have a unique Primary Phone number' });
            }
            if (!/^\d{10}$/.test(tin)) {
                return res.status(400).json({ message: 'TIN must be exactly 10 digits (or leave blank for 0000000000)' });
            }
            const [existingPhone] = await db.query(
                "SELECT id, name FROM vendors WHERE partnerType = 'Personal' AND phone1 = ? AND id != ?",
                [phone1, req.params.id]
            );
            if (existingPhone.length > 0) {
                return res.status(400).json({
                    message: `Phone '${phone1}' is already registered to Personal vendor ${existingPhone[0].name} (${existingPhone[0].id}). Duplicate Personal phone is not allowed.`
                });
            }
            if (tin !== '0000000000') {
                const [existingTin] = await db.query('SELECT id, name FROM vendors WHERE tin = ? AND id != ?', [tin, req.params.id]);
                if (existingTin.length > 0) {
                    return res.status(400).json({
                        message: `Vendor TIN '${tin}' is already registered to ${existingTin[0].name} (${existingTin[0].id}). Duplicate TIN is not allowed.`
                    });
                }
            }
            contactName = null;
            contactPosition = null;
        }

        await db.query(
            'UPDATE vendors SET partnerType=?, name=?, contactName=?, contactPosition=?, tin=?, phone1=?, phone2=?, address=?, vendorTypeId=? WHERE id=?',
            [partnerType, name, contactName, contactPosition, tin, phone1 || null, phone2 || null, address || null, vendorTypeId || null, req.params.id]
        );
        res.json({ message: 'Vendor updated' });
    } catch (e) { res.status(500).json({ message: 'Server error', error: e.message }); }
};

exports.deleteVendor = async (req, res) => {
    try {
        await db.query('DELETE FROM vendors WHERE id=?', [req.params.id]);
        res.json({ message: 'Vendor deleted' });
    } catch (e) { res.status(500).json({ message: 'Server error' }); }
};

// ─── Bulk Import: Customers ──────────────────────────────────────
exports.importCustomers = async (req, res) => {
    await ensureSchemaMigrated();
    const connection = await db.getConnection();
    try {
        const { customers } = req.body;
        if (!Array.isArray(customers) || customers.length === 0) {
            return res.status(400).json({ message: 'No customer data provided for import' });
        }

        await connection.beginTransaction();

        const [[{ maxId }]] = await connection.query(
            "SELECT MAX(CAST(SUBSTRING(id, 4) AS UNSIGNED)) AS maxId FROM customers"
        );
        let currentNum = (maxId || 0);

        const [users] = await connection.query("SELECT id, username, firstName, lastName FROM users");
        const userMap = new Map();
        users.forEach(u => {
            if (u.username) userMap.set(u.username.toLowerCase(), u);
            const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim().toLowerCase();
            if (fullName) userMap.set(fullName, u);
        });

        const [existingTins] = await connection.query(
            "SELECT id, name, tin FROM customers WHERE tin IS NOT NULL AND tin != '0000000000'"
        );
        const existingTinMap = new Map();
        existingTins.forEach(c => existingTinMap.set(c.tin, c));

        const [existingPersonalPhones] = await connection.query(
            "SELECT id, name, phone1 FROM customers WHERE partnerType = 'Personal' AND phone1 IS NOT NULL AND phone1 != ''"
        );
        const existingPersonalPhoneMap = new Map();
        existingPersonalPhones.forEach(c => existingPersonalPhoneMap.set(c.phone1, c));

        const batchTinMap = new Map();
        const batchPersonalPhoneMap = new Map();
        const inserted = [];
        const errors = [];

        for (let i = 0; i < customers.length; i++) {
            const row = customers[i];
            const rowNum = i + 1;
            const name = (row.name || row.Name || row['Customer Name'] || row['Company Name'] || row['customer_name'] || '').toString().trim();
            const tin = normalizeTin(row.tin || row.TIN || row['Tin'] || row['Tax ID']);
            const partnerType = normalizePartnerType(row.partnerType || row.Type || row['Partner Type'] || row['Customer Type'], tin);

            let phone1 = (row.phone1 || row['Phone 1'] || row['phone'] || row['Phone'] || '').toString().trim();
            let phone2 = (row.phone2 || row['Phone 2'] || '').toString().trim();
            if (phone1 && !/^\d+$/.test(phone1)) phone1 = phone1.replace(/\D/g, '');
            if (phone2 && !/^\d+$/.test(phone2)) phone2 = phone2.replace(/\D/g, '');

            if (!name) {
                errors.push(`Row ${rowNum}: Name is required`);
                continue;
            }
            if (!/^\d{10}$/.test(tin)) {
                errors.push(`Row ${rowNum} (${name}): TIN must be 10 digits (got: '${tin}')`);
                continue;
            }

            if (partnerType === 'Company') {
                if (tin === '0000000000') {
                    errors.push(`Row ${rowNum} (${name}): Company requires a non-zero 10-digit TIN`);
                    continue;
                }
            } else {
                if (!phone1) {
                    errors.push(`Row ${rowNum} (${name}): Personal customer requires a Primary Phone`);
                    continue;
                }
                if (existingPersonalPhoneMap.has(phone1)) {
                    const existing = existingPersonalPhoneMap.get(phone1);
                    errors.push(`Row ${rowNum} (${name}): Phone '${phone1}' is already registered to Personal customer '${existing.name}' (${existing.id})`);
                    continue;
                }
                if (batchPersonalPhoneMap.has(phone1)) {
                    errors.push(`Row ${rowNum} (${name}): Duplicate Personal phone '${phone1}' already appeared in Row ${batchPersonalPhoneMap.get(phone1)}`);
                    continue;
                }
                batchPersonalPhoneMap.set(phone1, rowNum);
                existingPersonalPhoneMap.set(phone1, { id: 'New', name });
            }

            if (tin !== '0000000000') {
                if (existingTinMap.has(tin)) {
                    const existing = existingTinMap.get(tin);
                    errors.push(`Row ${rowNum} (${name}): TIN '${tin}' is already registered to existing customer '${existing.name}' (${existing.id})`);
                    continue;
                }
                if (batchTinMap.has(tin)) {
                    const prevRow = batchTinMap.get(tin);
                    errors.push(`Row ${rowNum} (${name}): Duplicate TIN '${tin}' already appeared in Row ${prevRow} of this file`);
                    continue;
                }
                batchTinMap.set(tin, rowNum);
                existingTinMap.set(tin, { id: 'New', name });
            }

            const contactName = partnerType === 'Company' ? ((row.contactName || row['Contact Name'] || row['Contact Person'] || '').toString().trim() || null) : null;
            const contactPosition = partnerType === 'Company' ? ((row.contactPosition || row['Contact Position'] || row['Position'] || '').toString().trim() || null) : null;
            let address = (row.address || row['Address'] || '').toString().trim();
            let telegramChatId = (row.telegramChatId || row['Telegram ID'] || row['Telegram'] || row['telegramChatId'] || '').toString().trim();

            let salesPersonId = row.salesPersonId || null;
            let salesPersonName = row.salesPersonName || row['Sales Rep'] || row['Assigned Sales Rep'] || row['Salesperson'] || null;

            if (salesPersonName && !salesPersonId) {
                const matchedUser = userMap.get(salesPersonName.toString().trim().toLowerCase());
                if (matchedUser) {
                    salesPersonId = matchedUser.id;
                    salesPersonName = `${matchedUser.firstName || ''} ${matchedUser.lastName || ''}`.trim() || matchedUser.username;
                }
            }

            currentNum++;
            const id = `CUS${String(currentNum).padStart(4, '0')}`;

            await connection.query(
                `INSERT INTO customers (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, telegramChatId, salesPersonId, salesPersonName)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [id, partnerType, name, contactName, contactPosition, tin, phone1 || null, phone2 || null, address || null, telegramChatId || null, salesPersonId, salesPersonName]
            );
            inserted.push(id);
        }

        if (errors.length > 0 && inserted.length === 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Validation failed for all rows', errors });
        }

        await connection.commit();
        res.status(200).json({
            message: `Successfully imported ${inserted.length} customer${inserted.length === 1 ? '' : 's'}.${errors.length > 0 ? ` (${errors.length} skipped due to duplicates or invalid data)` : ''}`,
            count: inserted.length,
            errors
        });
    } catch (e) {
        await connection.rollback();
        console.error('Customer Import Error:', e);
        res.status(500).json({ message: 'Failed to import customers', error: e.message });
    } finally {
        connection.release();
    }
};

// ─── Bulk Import: Vendors ────────────────────────────────────────
exports.importVendors = async (req, res) => {
    await ensureSchemaMigrated();
    const connection = await db.getConnection();
    try {
        const { vendors } = req.body;
        if (!Array.isArray(vendors) || vendors.length === 0) {
            return res.status(400).json({ message: 'No vendor data provided for import' });
        }

        await connection.beginTransaction();

        const [[{ maxId }]] = await connection.query(
            "SELECT MAX(CAST(SUBSTRING(id, 4) AS UNSIGNED)) AS maxId FROM vendors"
        );
        let currentNum = (maxId || 0);

        const [existingTypes] = await connection.query("SELECT * FROM vendor_types");
        const typeMap = new Map();
        existingTypes.forEach(vt => typeMap.set(vt.name.toLowerCase().trim(), vt.id));

        const [existingTins] = await connection.query(
            "SELECT id, name, tin FROM vendors WHERE tin IS NOT NULL AND tin != '0000000000'"
        );
        const existingTinMap = new Map();
        existingTins.forEach(v => existingTinMap.set(v.tin, v));

        const [existingPersonalPhones] = await connection.query(
            "SELECT id, name, phone1 FROM vendors WHERE partnerType = 'Personal' AND phone1 IS NOT NULL AND phone1 != ''"
        );
        const existingPersonalPhoneMap = new Map();
        existingPersonalPhones.forEach(v => existingPersonalPhoneMap.set(v.phone1, v));

        const batchTinMap = new Map();
        const batchPersonalPhoneMap = new Map();
        const inserted = [];
        const errors = [];

        for (let i = 0; i < vendors.length; i++) {
            const row = vendors[i];
            const rowNum = i + 1;
            const name = (row.name || row.Name || row['Vendor Name'] || row['Company Name'] || row['vendor_name'] || '').toString().trim();
            const tin = normalizeTin(row.tin || row.TIN || row['Tin'] || row['Tax ID']);
            const partnerType = normalizePartnerType(row.partnerType || row.Type || row['Partner Type'], tin);

            let phone1 = (row.phone1 || row['Phone 1'] || row['phone'] || row['Phone'] || '').toString().trim();
            let phone2 = (row.phone2 || row['Phone 2'] || '').toString().trim();
            if (phone1 && !/^\d+$/.test(phone1)) phone1 = phone1.replace(/\D/g, '');
            if (phone2 && !/^\d+$/.test(phone2)) phone2 = phone2.replace(/\D/g, '');

            if (!name) {
                errors.push(`Row ${rowNum}: Name is required`);
                continue;
            }
            if (!/^\d{10}$/.test(tin)) {
                errors.push(`Row ${rowNum} (${name}): TIN must be exactly 10 digits (got: '${tin}')`);
                continue;
            }

            if (partnerType === 'Company') {
                if (tin === '0000000000') {
                    errors.push(`Row ${rowNum} (${name}): Company vendor requires a non-zero 10-digit TIN`);
                    continue;
                }
            } else {
                if (!phone1) {
                    errors.push(`Row ${rowNum} (${name}): Personal vendor requires a Primary Phone`);
                    continue;
                }
                if (existingPersonalPhoneMap.has(phone1)) {
                    const existing = existingPersonalPhoneMap.get(phone1);
                    errors.push(`Row ${rowNum} (${name}): Phone '${phone1}' is already registered to Personal vendor '${existing.name}' (${existing.id})`);
                    continue;
                }
                if (batchPersonalPhoneMap.has(phone1)) {
                    errors.push(`Row ${rowNum} (${name}): Duplicate Personal phone '${phone1}' already appeared in Row ${batchPersonalPhoneMap.get(phone1)}`);
                    continue;
                }
                batchPersonalPhoneMap.set(phone1, rowNum);
                existingPersonalPhoneMap.set(phone1, { id: 'New', name });
            }

            if (tin !== '0000000000') {
                if (existingTinMap.has(tin)) {
                    const existing = existingTinMap.get(tin);
                    errors.push(`Row ${rowNum} (${name}): TIN '${tin}' is already registered to existing vendor '${existing.name}' (${existing.id})`);
                    continue;
                }
                if (batchTinMap.has(tin)) {
                    const prevRow = batchTinMap.get(tin);
                    errors.push(`Row ${rowNum} (${name}): Duplicate TIN '${tin}' already appeared in Row ${prevRow} of this file`);
                    continue;
                }
                batchTinMap.set(tin, rowNum);
                existingTinMap.set(tin, { id: 'New', name });
            }

            const contactName = partnerType === 'Company' ? ((row.contactName || row['Contact Name'] || row['Contact Person'] || '').toString().trim() || null) : null;
            const contactPosition = partnerType === 'Company' ? ((row.contactPosition || row['Contact Position'] || row['Position'] || '').toString().trim() || null) : null;
            let address = (row.address || row['Address'] || '').toString().trim();
            let rawType = (row.vendorTypeName || row['Vendor Type'] || row['Category'] || '').toString().trim();

            let vendorTypeId = row.vendorTypeId || null;
            if (!vendorTypeId && rawType) {
                const lowerType = rawType.toLowerCase();
                if (typeMap.has(lowerType)) {
                    vendorTypeId = typeMap.get(lowerType);
                } else {
                    const [vtResult] = await connection.query('INSERT INTO vendor_types (name) VALUES (?)', [rawType]);
                    vendorTypeId = vtResult.insertId;
                    typeMap.set(lowerType, vendorTypeId);
                }
            }

            currentNum++;
            const id = `VEN${String(currentNum).padStart(4, '0')}`;

            await connection.query(
                `INSERT INTO vendors (id, partnerType, name, contactName, contactPosition, tin, phone1, phone2, address, vendorTypeId)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [id, partnerType, name, contactName, contactPosition, tin, phone1 || null, phone2 || null, address || null, vendorTypeId]
            );
            inserted.push(id);
        }

        if (errors.length > 0 && inserted.length === 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Validation failed for all rows', errors });
        }

        await connection.commit();
        res.status(200).json({
            message: `Successfully imported ${inserted.length} vendor${inserted.length === 1 ? '' : 's'}.${errors.length > 0 ? ` (${errors.length} skipped due to duplicates or invalid data)` : ''}`,
            count: inserted.length,
            errors
        });
    } catch (e) {
        await connection.rollback();
        console.error('Vendor Import Error:', e);
        res.status(500).json({ message: 'Failed to import vendors', error: e.message });
    } finally {
        connection.release();
    }
};
