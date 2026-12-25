const db = require('../config/db');

exports.getTenants = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT t.*, 
                   COUNT(DISTINCT c.id) as totalContracts,
                   SUM(CASE WHEN c.status = 'Active' THEN 1 ELSE 0 END) as activeContracts,
                   COUNT(DISTINCT u.id) as leasedUnits
            FROM tenants t
            LEFT JOIN contracts c ON t.id = c.tenantId
            LEFT JOIN units u ON c.unitId = u.id AND c.status = 'Active'
            GROUP BY t.id
            ORDER BY t.companyName ASC
        `);
        res.json(rows);
    } catch (e) {
        console.error('getTenants error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.getTenantById = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM tenants WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Tenant not found' });
        
        // Fetch tenant's contracts
        const [contracts] = await db.query(`
            SELECT c.*, u.name as unitName, b.name as buildingName 
            FROM contracts c 
            JOIN units u ON c.unitId = u.id 
            JOIN buildings b ON u.buildingId = b.id 
            WHERE c.tenantId = ? 
            ORDER BY c.startDate DESC
        `, [req.params.id]);

        res.json({ ...rows[0], contracts });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createTenant = async (req, res) => {
    try {
        const {
            companyName, companyNameAm, tin, contactName, contactNameAm, contactPhone,
            secondContactName, secondPhone, addressEn, addressAm, email, natureOfWork,
            repNameAm, repPoaNo, repPoaDate, repAddressAm
        } = req.body;
        if (!companyName || !contactName || !contactPhone) {
            return res.status(400).json({ message: 'Company name, contact name, and phone are required.' });
        }
        const [result] = await db.query(
            `INSERT INTO tenants 
             (companyName, companyNameAm, tin, contactName, contactNameAm, contactPhone, secondContactName, secondPhone, addressEn, addressAm, email, natureOfWork, repNameAm, repPoaNo, repPoaDate, repAddressAm)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                companyName.trim(),
                companyNameAm ? companyNameAm.trim() : null,
                tin || null,
                contactName.trim(),
                contactNameAm ? contactNameAm.trim() : null,
                contactPhone.trim(),
                secondContactName || null,
                secondPhone || null,
                addressEn || null,
                addressAm || null,
                email || null,
                natureOfWork || null,
                repNameAm || null,
                repPoaNo || null,
                repPoaDate || null,
                repAddressAm || null
            ]
        );
        res.status(201).json({ id: result.insertId, message: 'Tenant registered successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateTenant = async (req, res) => {
    try {
        const {
            companyName, companyNameAm, tin, contactName, contactNameAm, contactPhone,
            secondContactName, secondPhone, addressEn, addressAm, email, natureOfWork,
            repNameAm, repPoaNo, repPoaDate, repAddressAm
        } = req.body;
        if (!companyName || !contactName || !contactPhone) {
            return res.status(400).json({ message: 'Company name, contact name, and phone are required.' });
        }
        await db.query(
            `UPDATE tenants SET
                companyName = ?, companyNameAm = ?, tin = ?, contactName = ?, contactNameAm = ?, contactPhone = ?,
                secondContactName = ?, secondPhone = ?, addressEn = ?, addressAm = ?, email = ?, natureOfWork = ?,
                repNameAm = ?, repPoaNo = ?, repPoaDate = ?, repAddressAm = ?
             WHERE id = ?`,
            [
                companyName.trim(),
                companyNameAm ? companyNameAm.trim() : null,
                tin || null,
                contactName.trim(),
                contactNameAm ? contactNameAm.trim() : null,
                contactPhone.trim(),
                secondContactName || null,
                secondPhone || null,
                addressEn || null,
                addressAm || null,
                email || null,
                natureOfWork || null,
                repNameAm || null,
                repPoaNo || null,
                repPoaDate || null,
                repAddressAm || null,
                req.params.id
            ]
        );
        res.json({ message: 'Tenant updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteTenant = async (req, res) => {
    try {
        const [[activeContracts]] = await db.query('SELECT COUNT(*) as count FROM contracts WHERE tenantId = ? AND status = "Active"', [req.params.id]);
        if (activeContracts.count > 0) {
            return res.status(400).json({ message: 'Cannot delete tenant with active lease contracts.' });
        }
        await db.query('DELETE FROM tenants WHERE id = ?', [req.params.id]);
        res.json({ message: 'Tenant deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
