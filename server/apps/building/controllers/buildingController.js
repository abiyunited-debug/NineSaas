const db = require('../config/db');

// --- BUILDINGS ---
exports.getBuildings = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT b.*, 
                   COUNT(CASE WHEN u.isArchived = 0 THEN u.id END) as totalUnits,
                   COUNT(CASE WHEN u.isArchived = 1 THEN u.id END) as archivedUnits,
                   SUM(CASE WHEN u.isArchived = 0 AND u.status = 'Occupied' THEN 1 ELSE 0 END) as occupiedUnits,
                   SUM(CASE WHEN u.isArchived = 0 AND u.status = 'Available' THEN 1 ELSE 0 END) as availableUnits
            FROM buildings b
            LEFT JOIN units u ON b.id = u.buildingId
            GROUP BY b.id
            ORDER BY b.id DESC
        `);
        res.json(rows);
    } catch (e) {
        console.error('getBuildings error:', e);
        res.status(500).json({ error: e.message });
    }
};

exports.getBuildingById = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM buildings WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Building not found' });
        res.json(rows[0]);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createBuilding = async (req, res) => {
    try {
        const { name, location } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ message: 'Building name is required' });
        }
        const [result] = await db.query(
            'INSERT INTO buildings (name, location) VALUES (?, ?)',
            [name.trim(), location || null]
        );
        res.status(201).json({ id: result.insertId, message: 'Building created successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateBuilding = async (req, res) => {
    try {
        const { name, location } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ message: 'Building name is required' });
        }
        await db.query(
            'UPDATE buildings SET name = ?, location = ? WHERE id = ?',
            [name.trim(), location || null, req.params.id]
        );
        res.json({ message: 'Building updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteBuilding = async (req, res) => {
    try {
        const [[unitCount]] = await db.query('SELECT COUNT(*) as count FROM units WHERE buildingId = ?', [req.params.id]);
        if (unitCount.count > 0) {
            return res.status(400).json({ message: `Cannot delete building with ${unitCount.count} existing units. Please remove the units first.` });
        }
        await db.query('DELETE FROM buildings WHERE id = ?', [req.params.id]);
        res.json({ message: 'Building deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// --- UNIT TYPES ---
exports.getUnitTypes = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT ut.*, COUNT(CASE WHEN u.isArchived = 0 THEN u.id END) as unitCount 
            FROM unit_types ut 
            LEFT JOIN units u ON ut.id = u.unitTypeId 
            GROUP BY ut.id 
            ORDER BY ut.name ASC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createUnitType = async (req, res) => {
    try {
        const { name } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ message: 'Unit type name is required' });
        const [result] = await db.query('INSERT INTO unit_types (name) VALUES (?)', [name.trim()]);
        res.status(201).json({ id: result.insertId, message: 'Unit type created successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateUnitType = async (req, res) => {
    try {
        const { name } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ message: 'Unit type name is required' });
        await db.query('UPDATE unit_types SET name = ? WHERE id = ?', [name.trim(), req.params.id]);
        res.json({ message: 'Unit type updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteUnitType = async (req, res) => {
    try {
        await db.query('DELETE FROM unit_types WHERE id = ?', [req.params.id]);
        res.json({ message: 'Unit type deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// --- UNITS ---
exports.getUnits = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT u.*, 
                   b.name as buildingName, 
                   b.location as buildingLocation,
                   ut.name as unitTypeName,
                   c.id as activeContractId,
                   c.contractNumber,
                   t.companyName as tenantCompanyName,
                   t.contactName as tenantContactName,
                   t.contactPhone as tenantPhone
            FROM units u
            JOIN buildings b ON u.buildingId = b.id
            LEFT JOIN unit_types ut ON u.unitTypeId = ut.id
            LEFT JOIN contracts c ON u.id = c.unitId AND c.status = 'Active'
            LEFT JOIN tenants t ON c.tenantId = t.id
            ORDER BY u.isArchived ASC, b.name ASC, u.name ASC
        `);

        // Also match units leased via normalized contract_units table
        try {
            const [activeCu] = await db.query(`
                SELECT cu.unitId, c.id as activeContractId, c.contractNumber,
                       t.companyName as tenantCompanyName,
                       t.contactName as tenantContactName,
                       t.contactPhone as tenantPhone
                FROM contract_units cu
                JOIN contracts c ON cu.contractId = c.id
                JOIN tenants t ON c.tenantId = t.id
                WHERE c.status = 'Active'
            `);
            const unitToContractMap = new Map();
            activeCu.forEach(mc => {
                unitToContractMap.set(Number(mc.unitId), mc);
            });
            rows.forEach(r => {
                if (!r.activeContractId && unitToContractMap.has(Number(r.id))) {
                    const mc = unitToContractMap.get(Number(r.id));
                    r.activeContractId = mc.activeContractId;
                    r.contractNumber = mc.contractNumber;
                    r.tenantCompanyName = mc.tenantCompanyName;
                    r.tenantContactName = mc.tenantContactName;
                    r.tenantPhone = mc.tenantPhone;
                }
            });
        } catch (_) {}

        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createUnit = async (req, res) => {
    try {
        const { buildingId, name, status, unitTypeId, size, price, isArchived, archiveReason } = req.body;
        if (!buildingId || !name) {
            return res.status(400).json({ message: 'Building and Unit name are required' });
        }
        const [result] = await db.query(
            'INSERT INTO units (buildingId, name, status, unitTypeId, size, price, isArchived, archiveReason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [buildingId, name.trim(), status || 'Available', unitTypeId || null, size || 0, price || 0, isArchived ? 1 : 0, archiveReason || null]
        );
        res.status(201).json({ id: result.insertId, message: 'Unit created successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateUnit = async (req, res) => {
    try {
        const { buildingId, name, status, unitTypeId, size, price, isArchived, archiveReason } = req.body;
        if (!buildingId || !name) {
            return res.status(400).json({ message: 'Building and Unit name are required' });
        }
        await db.query(
            'UPDATE units SET buildingId = ?, name = ?, status = ?, unitTypeId = ?, size = ?, price = ?, isArchived = ?, archiveReason = ? WHERE id = ?',
            [buildingId, name.trim(), status || 'Available', unitTypeId || null, size || 0, price || 0, isArchived ? 1 : 0, archiveReason || null, req.params.id]
        );
        res.json({ message: 'Unit updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.archiveUnit = async (req, res) => {
    try {
        const { reason } = req.body;
        const defaultReason = reason && reason.trim() ? reason.trim() : 'Unit size modified / archived';
        
        const [[activeContract]] = await db.query(
            "SELECT COUNT(*) as count FROM contracts WHERE unitId = ? AND status = 'Active'",
            [req.params.id]
        );

        await db.query(
            "UPDATE units SET isArchived = 1, archivedAt = NOW(), archiveReason = ? WHERE id = ?",
            [defaultReason, req.params.id]
        );

        res.json({ 
            message: 'Unit archived successfully. Historical contracts and invoices are preserved.',
            hasActiveContract: activeContract.count > 0 
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.unarchiveUnit = async (req, res) => {
    try {
        await db.query(
            "UPDATE units SET isArchived = 0, archivedAt = NULL, archiveReason = NULL WHERE id = ?",
            [req.params.id]
        );
        res.json({ message: 'Unit unarchived and restored successfully.' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteUnit = async (req, res) => {
    try {
        const [[contractCount]] = await db.query('SELECT COUNT(*) as count FROM contracts WHERE unitId = ?', [req.params.id]);
        const [[cuCount]] = await db.query('SELECT COUNT(*) as count FROM contract_units WHERE unitId = ?', [req.params.id]).catch(() => [[{ count: 0 }]]);
        if ((contractCount?.count || 0) > 0 || (cuCount?.count || 0) > 0) {
            return res.status(400).json({ 
                message: 'Cannot delete unit with existing contract records. Please use the Archive option instead to preserve historical records.' 
            });
        }
        await db.query('DELETE FROM units WHERE id = ?', [req.params.id]);
        res.json({ message: 'Unit deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
