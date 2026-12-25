const db = require('../config/db');

exports.getUtilityBills = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT ub.*, 
                   u.name as unitName, 
                   b.name as buildingName,
                   t.companyName as tenantCompanyName,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone,
                   pm.bankName as paymentMethodName,
                   pm.accountNo as paymentMethodAccount
            FROM utility_bills ub
            JOIN units u ON ub.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON ub.tenantId = t.id
            LEFT JOIN payment_methods pm ON ub.paymentMethodId = pm.id
            ORDER BY ub.id DESC
        `);
        res.json(rows);
    } catch (e) {
        console.error('getUtilityBills error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.getUtilityBillById = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT ub.*, 
                   u.name as unitName, 
                   b.name as buildingName,
                   b.location as buildingLocation,
                   t.companyName as tenantCompanyName,
                   t.tin as tenantTin,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone,
                   pm.bankName as paymentMethodName,
                   pm.accountNo as paymentMethodAccount
            FROM utility_bills ub
            JOIN units u ON ub.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON ub.tenantId = t.id
            LEFT JOIN payment_methods pm ON ub.paymentMethodId = pm.id
            WHERE ub.id = ?
        `, [req.params.id]);

        if (rows.length === 0) return res.status(404).json({ message: 'Utility bill not found' });
        res.json(rows[0]);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createUtilityBill = async (req, res) => {
    try {
        const { unitId, tenantId, utilityType, amount, billDate, status, paymentMethodId, reference } = req.body;
        if (!unitId || !tenantId || !amount || !billDate) {
            return res.status(400).json({ message: 'Unit, Tenant, Amount, and Bill Date are required.' });
        }

        const [[maxRow]] = await db.query('SELECT MAX(id) as maxId FROM utility_bills');
        const nextId = (maxRow?.maxId || 0) + 1;
        const billNumber = `UTL-${nextId}`;

        const [result] = await db.query(`
            INSERT INTO utility_bills 
            (billNumber, unitId, tenantId, utilityType, amount, billDate, status, paymentMethodId, reference) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            billNumber,
            unitId,
            tenantId,
            utilityType || 'Electricity',
            parseFloat(amount) || 0,
            billDate,
            status || 'Unpaid',
            paymentMethodId || null,
            reference || null
        ]);

        res.status(201).json({ id: result.insertId, billNumber, message: 'Utility bill recorded successfully' });
    } catch (e) {
        console.error('createUtilityBill error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.updateUtilityBill = async (req, res) => {
    try {
        const { unitId, tenantId, utilityType, amount, billDate, status, paymentMethodId, reference } = req.body;
        await db.query(`
            UPDATE utility_bills 
            SET unitId = ?, tenantId = ?, utilityType = ?, amount = ?, billDate = ?, status = ?, paymentMethodId = ?, reference = ?
            WHERE id = ?
        `, [
            unitId,
            tenantId,
            utilityType || 'Electricity',
            parseFloat(amount) || 0,
            billDate,
            status || 'Unpaid',
            paymentMethodId || null,
            reference || null,
            req.params.id
        ]);
        res.json({ message: 'Utility bill updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.payUtilityBill = async (req, res) => {
    try {
        const { paymentMethodId, reference } = req.body;
        await db.query(`
            UPDATE utility_bills 
            SET status = 'Paid', paymentMethodId = ?, reference = ?
            WHERE id = ?
        `, [paymentMethodId || null, reference || null, req.params.id]);
        res.json({ message: 'Utility bill marked as Paid successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteUtilityBill = async (req, res) => {
    try {
        await db.query('DELETE FROM utility_bills WHERE id = ?', [req.params.id]);
        res.json({ message: 'Utility bill deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// --- UTILITY TYPES TABLE CRUD ---
exports.getUtilityTypes = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT ut.*, COUNT(ub.id) as billCount
            FROM utility_types ut
            LEFT JOIN utility_bills ub ON ub.utilityType = ut.name
            GROUP BY ut.id
            ORDER BY ut.name ASC
        `);
        res.json(rows);
    } catch (e) {
        console.error('getUtilityTypes error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.createUtilityType = async (req, res) => {
    try {
        const { name, description } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ message: 'Utility type name is required.' });
        }
        const cleanName = name.trim();
        const [existing] = await db.query('SELECT id FROM utility_types WHERE LOWER(name) = LOWER(?)', [cleanName]);
        if (existing.length > 0) {
            return res.status(400).json({ message: `Utility type "${cleanName}" already exists.` });
        }
        const [result] = await db.query(
            'INSERT INTO utility_types (name, description) VALUES (?, ?)',
            [cleanName, description ? description.trim() : null]
        );
        res.status(201).json({
            id: result.insertId,
            name: cleanName,
            description: description ? description.trim() : null,
            message: 'Utility type added successfully'
        });
    } catch (e) {
        console.error('createUtilityType error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.updateUtilityType = async (req, res) => {
    try {
        const { name, description } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ message: 'Utility type name is required.' });
        }
        const cleanName = name.trim();
        const [[oldRow]] = await db.query('SELECT * FROM utility_types WHERE id = ?', [req.params.id]);
        if (!oldRow) {
            return res.status(404).json({ message: 'Utility type not found.' });
        }

        const [dup] = await db.query(
            'SELECT id FROM utility_types WHERE LOWER(name) = LOWER(?) AND id != ?',
            [cleanName, req.params.id]
        );
        if (dup.length > 0) {
            return res.status(400).json({ message: `Utility type "${cleanName}" already exists.` });
        }

        await db.query(
            'UPDATE utility_types SET name = ?, description = ? WHERE id = ?',
            [cleanName, description ? description.trim() : null, req.params.id]
        );

        // Keep existing utility bills synced if the utility type name was renamed
        if (oldRow.name !== cleanName) {
            await db.query('UPDATE utility_bills SET utilityType = ? WHERE utilityType = ?', [cleanName, oldRow.name]);
        }

        res.json({ id: Number(req.params.id), name: cleanName, message: 'Utility type updated successfully' });
    } catch (e) {
        console.error('updateUtilityType error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.deleteUtilityType = async (req, res) => {
    try {
        const [[utRow]] = await db.query('SELECT * FROM utility_types WHERE id = ?', [req.params.id]);
        if (!utRow) {
            return res.status(404).json({ message: 'Utility type not found.' });
        }
        const [[used]] = await db.query('SELECT COUNT(*) as count FROM utility_bills WHERE utilityType = ?', [utRow.name]);
        if ((used?.count || 0) > 0) {
            return res.status(400).json({
                message: `Cannot delete "${utRow.name}" because it is used by ${used.count} utility bill(s).`
            });
        }
        await db.query('DELETE FROM utility_types WHERE id = ?', [req.params.id]);
        res.json({ message: 'Utility type deleted successfully' });
    } catch (e) {
        console.error('deleteUtilityType error:', e);
        res.status(500).json({ error: e.message });
    }
};
