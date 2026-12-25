const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');

// --- CATEGORIES ---
exports.getCategories = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM categories'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createCategory = async (req, res) => {
    try { 
        const name = (req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Category name is required' });
        const [existing] = await db.query('SELECT id FROM categories WHERE name = ?', [name]);
        if (existing.length > 0) return res.status(400).json({ error: 'Category with this name already exists' });
        const [result] = await db.query('INSERT INTO categories (name) VALUES (?)', [name]); 
        res.status(201).json({ id: result.insertId, name, message: 'Category created successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateCategory = async (req, res) => {
    try { 
        const [existing] = await db.query('SELECT id FROM categories WHERE name = ? AND id != ?', [req.body.name, req.params.id]);
        if (existing.length > 0) return res.status(400).json({ error: 'Category with this name already exists' });
        await db.query('UPDATE categories SET name=? WHERE id=?', [req.body.name, req.params.id]); 
        res.json({ message: 'Category updated successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteCategory = async (req, res) => {
    try { await db.query('DELETE FROM categories WHERE id=?', [req.params.id]); res.json({ message: 'Category deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};

// Item Types
exports.getItemTypes = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM itemtypes'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createItemType = async (req, res) => {
    try { await db.query('INSERT INTO itemtypes (name) VALUES (?)', [req.body.name]); res.status(201).json({ message: 'Item Type created successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateItemType = async (req, res) => {
    try { await db.query('UPDATE itemtypes SET name=? WHERE id=?', [req.body.name, req.params.id]); res.json({ message: 'Item Type updated successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteItemType = async (req, res) => {
    try { await db.query('DELETE FROM itemtypes WHERE id=?', [req.params.id]); res.json({ message: 'Item Type deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.createItemTypesBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const item of items) {
            const [existing] = await connection.query('SELECT id FROM itemtypes WHERE name = ?', [item.name]);
            if (existing.length === 0) {
                await connection.query('INSERT INTO itemtypes (name) VALUES (?)', [item.name]);
            }
        }
        await connection.commit();
        res.status(201).json({ message: `${items.length} Item Types imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
exports.createCategoriesBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const item of items) {
            const [existing] = await connection.query('SELECT id FROM categories WHERE name = ?', [item.name]);
            if (existing.length === 0) {
                await connection.query('INSERT INTO categories (name) VALUES (?)', [item.name]);
            }
        }
        await connection.commit();
        res.status(201).json({ message: `${items.length} Categories imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- MODELS ---
exports.getModels = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM models'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createModel = async (req, res) => {
    try { 
        const name = (req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Model name is required' });
        const [existing] = await db.query('SELECT id FROM models WHERE name = ?', [name]);
        if (existing.length > 0) return res.status(400).json({ error: 'Model with this name already exists' });
        const [result] = await db.query('INSERT INTO models (name) VALUES (?)', [name]); 
        res.status(201).json({ id: result.insertId, name, message: 'Model created successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateModel = async (req, res) => {
    try { 
        const [existing] = await db.query('SELECT id FROM models WHERE name = ? AND id != ?', [req.body.name, req.params.id]);
        if (existing.length > 0) return res.status(400).json({ error: 'Model with this name already exists' });
        await db.query('UPDATE models SET name=? WHERE id=?', [req.body.name, req.params.id]); 
        res.json({ message: 'Model updated successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteModel = async (req, res) => {
    try { await db.query('DELETE FROM models WHERE id=?', [req.params.id]); res.json({ message: 'Model deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createModelsBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const item of items) {
            const [existing] = await connection.query('SELECT id FROM models WHERE name = ?', [item.name]);
            if (existing.length === 0) {
                await connection.query('INSERT INTO models (name) VALUES (?)', [item.name]);
            }
        }
        await connection.commit();
        res.status(201).json({ message: `${items.length} Models imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- CODES ---
exports.getCodes = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM codes'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createCode = async (req, res) => {
    try { 
        const name = (req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Code name is required' });
        const [existing] = await db.query('SELECT id FROM codes WHERE name = ?', [name]);
        if (existing.length > 0) return res.status(400).json({ error: 'Code with this name already exists' });
        const [result] = await db.query('INSERT INTO codes (name) VALUES (?)', [name]); 
        res.status(201).json({ id: result.insertId, name, message: 'Code created successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateCode = async (req, res) => {
    try { 
        const [existing] = await db.query('SELECT id FROM codes WHERE name = ? AND id != ?', [req.body.name, req.params.id]);
        if (existing.length > 0) return res.status(400).json({ error: 'Code with this name already exists' });
        await db.query('UPDATE codes SET name=? WHERE id=?', [req.body.name, req.params.id]); 
        res.json({ message: 'Code updated successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteCode = async (req, res) => {
    try { await db.query('DELETE FROM codes WHERE id=?', [req.params.id]); res.json({ message: 'Code deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.createCodesBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const item of items) {
            const [existing] = await connection.query('SELECT id FROM codes WHERE name = ?', [item.name]);
            if (existing.length === 0) {
                await connection.query('INSERT INTO codes (name) VALUES (?)', [item.name]);
            }
        }
        await connection.commit();
        res.status(201).json({ message: `${items.length} Codes imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- SIZES ---
exports.getSizes = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM sizes'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createSize = async (req, res) => {
    try { 
        const name = (req.body.name || '').trim();
        if (!name) return res.status(400).json({ error: 'Size name is required' });
        const [existing] = await db.query('SELECT id FROM sizes WHERE name = ?', [name]);
        if (existing.length > 0) return res.status(400).json({ error: 'Size with this name already exists' });
        const [result] = await db.query('INSERT INTO sizes (name) VALUES (?)', [name]); 
        res.status(201).json({ id: result.insertId, name, message: 'Size created successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateSize = async (req, res) => {
    try { 
        const [existing] = await db.query('SELECT id FROM sizes WHERE name = ? AND id != ?', [req.body.name, req.params.id]);
        if (existing.length > 0) return res.status(400).json({ error: 'Size with this name already exists' });
        await db.query('UPDATE sizes SET name=? WHERE id=?', [req.body.name, req.params.id]); 
        res.json({ message: 'Size updated successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteSize = async (req, res) => {
    try { await db.query('DELETE FROM sizes WHERE id=?', [req.params.id]); res.json({ message: 'Size deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.createSizesBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const item of items) {
            const [existing] = await connection.query('SELECT id FROM sizes WHERE name = ?', [item.name]);
            if (existing.length === 0) {
                await connection.query('INSERT INTO sizes (name) VALUES (?)', [item.name]);
            }
        }
        await connection.commit();
        res.status(201).json({ message: `${items.length} Sizes imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- UNITS ---
exports.getUnits = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM units'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createUnit = async (req, res) => {
    try { 
        const [existing] = await db.query('SELECT unitId FROM units WHERE name = ?', [req.body.name]);
        if (existing.length > 0) return res.status(400).json({ error: 'Unit with this name already exists' });
        await db.query('INSERT INTO units (name, unitCode) VALUES (?, ?)', [req.body.name, req.body.unitCode]); 
        res.status(201).json({ message: 'Unit created successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateUnit = async (req, res) => {
    try { 
        const [existing] = await db.query('SELECT unitId FROM units WHERE name = ? AND unitId != ?', [req.body.name, req.params.id]);
        if (existing.length > 0) return res.status(400).json({ error: 'Unit with this name already exists' });
        await db.query('UPDATE units SET name=?, unitCode=? WHERE unitId=?', [req.body.name, req.body.unitCode, req.params.id]); 
        res.json({ message: 'Unit updated successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteUnit = async (req, res) => {
    try { await db.query('DELETE FROM units WHERE unitId=?', [req.params.id]); res.json({ message: 'Unit deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createUnitsBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const item of items) {
            const [existing] = await connection.query('SELECT unitId FROM units WHERE name = ?', [item.name]);
            if (existing.length === 0) {
                await connection.query('INSERT INTO units (name, unitCode) VALUES (?, ?)', [item.name, item.unitCode]);
            }
        }
        await connection.commit();
        res.status(201).json({ message: `${items.length} Units imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- WAREHOUSES ---
exports.getWarehouses = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM warehouses'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createWarehouse = async (req, res) => {
    try { await db.query('INSERT INTO warehouses (name, location) VALUES (?, ?)', [req.body.name, req.body.location]); res.status(201).json({ message: 'Warehouse created successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateWarehouse = async (req, res) => {
    try { await db.query('UPDATE warehouses SET name=?, location=? WHERE id=?', [req.body.name, req.body.location, req.params.id]); res.json({ message: 'Warehouse updated successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteWarehouse = async (req, res) => {
    try { await db.query('DELETE FROM warehouses WHERE id=?', [req.params.id]); res.json({ message: 'Warehouse deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};

// --- TAXES ---
exports.getTaxes = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM taxes'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createTax = async (req, res) => {
    try { const { name, amount } = req.body; await db.query('INSERT INTO taxes (name, amount) VALUES (?, ?)', [name, amount || 0]); res.status(201).json({ message: 'Tax created' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateTax = async (req, res) => {
    try { const { name, amount } = req.body; await db.query('UPDATE taxes SET name=?, amount=? WHERE id=?', [name, amount || 0, req.params.id]); res.json({ message: 'Tax updated' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteTax = async (req, res) => {
    try { await db.query('DELETE FROM taxes WHERE id=?', [req.params.id]); res.json({ message: 'Tax deleted' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createTaxesBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const item of items) {
            await connection.query('INSERT INTO taxes (name, amount) VALUES (?, ?)', [item.name, item.amount || 0]);
        }
        await connection.commit();
        res.status(201).json({ message: `${items.length} Taxes imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- ITEMS ---
exports.getItems = async (req, res) => {
    try { 
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT i.*, it.name as itemType, c.name as categoryName, m.name as modelName, u.name as unitName, t.name as taxName, t.amount as taxAmount, sz.name as sizeName, cd.name as codeName, COALESCE(q.available, 0) as qtyAvailable
            FROM items i 
            LEFT JOIN itemtypes it ON i.itemTypeId = it.id
            LEFT JOIN categories c ON i.categoryId = c.id 
            LEFT JOIN models m ON i.modelId = m.id 
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN sizes sz ON i.sizeId = sz.id
            LEFT JOIN codes cd ON i.codeId = cd.id
            LEFT JOIN taxes t ON i.taxId = t.id
            LEFT JOIN quantities q ON i.id = q.itemsId
        `); 
        // Ensure isService is explicitly a boolean for the frontend
        const items = rows.map(r => ({
            ...r,
            isService: r.isService === 1 || r.isService === true
        }));
        res.json(items); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createItem = async (req, res) => {
    try { 
        const { description, unitId, price, categoryId, modelId, taxId, isService, itemTypeId, image, sizeId, codeId } = req.body;
        
        if (!unitId || !categoryId || !modelId || !taxId || !codeId) {
            return res.status(400).json({ error: 'Unit, Category, Model, Tax, and Code are required fields for items.' });
        }

        console.log('DEBUG: createItem body:', req.body);
        const [rows] = await db.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM items');
        const nextId = `ITM-${(rows[0].maxId || 0) + 1}`;
        
        const cleanIsService = (isService === true || isService === 1 || String(isService).toLowerCase() === 'true') ? 1 : 0;
        
        await db.query('INSERT INTO items (id, description, unitId, price, categoryId, modelId, taxId, isService, itemTypeId, image, sizeId, codeId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', 
            [nextId, description, unitId || null, price || 0, categoryId || null, modelId || null, taxId || null, cleanIsService, itemTypeId || null, image || null, sizeId || null, codeId || null]
        ); 
        
        // Ensure non-service items have a quantities record
        if (!cleanIsService) {
            await db.query('INSERT INTO quantities (itemsId, onHand, committed, available) VALUES (?, 0, 0, 0)', [nextId]);
        }

        res.status(201).json({ message: 'Item created successfully', id: nextId }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateItem = async (req, res) => {
    try { 
        const { description, unitId, price, categoryId, modelId, taxId, isService, itemTypeId, image, sizeId, codeId } = req.body;
        
        if (!unitId || !categoryId || !modelId || !taxId || !codeId) {
            return res.status(400).json({ error: 'Unit, Category, Model, Tax, and Code are required fields for items.' });
        }

        const cleanIsService = (isService === true || isService === 1 || String(isService).toLowerCase() === 'true') ? 1 : 0;
        
        let query = 'UPDATE items SET description=?, unitId=?, price=?, categoryId=?, modelId=?, taxId=?, isService=?, itemTypeId=?, sizeId=?, codeId=?';
        let params = [description, unitId || null, price || 0, categoryId || null, modelId || null, taxId || null, cleanIsService, itemTypeId || null, sizeId || null, codeId || null];
        
        if (image !== undefined) {
            query += ', image=?';
            params.push(image);
        }
        
        query += ' WHERE id=?';
        params.push(req.params.id);
        
        await db.query(query, params); 
        res.json({ message: 'Item updated successfully' }); 
    } catch (e) { 
        res.status(500).json({ error: e.message }); 
    }
};
exports.deleteItem = async (req, res) => {
    try { await db.query('DELETE FROM items WHERE id=?', [req.params.id]); res.json({ message: 'Item deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createItemsBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        
        const [rows] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM items');
        let currentIdStr = rows[0].maxId || 0;
        
        for (const item of items) {
            currentIdStr++;
            const nextId = `ITM-${currentIdStr}`;
            const cleanIsService = (item.isService === true || item.isService === 1 || String(item.isService).toLowerCase() === 'true') ? 1 : 0;
            
            await connection.query('INSERT INTO items (id, description, unitId, price, categoryId, modelId, taxId, isService, itemTypeId, sizeId, codeId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', 
                [nextId, item.description, item.unitId || null, item.price || 0, item.categoryId || null, item.modelId || null, item.taxId || null, cleanIsService, item.itemTypeId || null, item.sizeId || null, item.codeId || null]
            );
            if (!cleanIsService) {
                await connection.query('INSERT INTO quantities (itemsId, onHand, committed, available) VALUES (?, 0, 0, 0)', [nextId]);
            }
        }
        
        await connection.commit();
        res.status(201).json({ message: `${items.length} Items imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};


exports.updateItemPricesBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Array of price updates required' });
        }
        connection = await db.getConnection();
        await connection.beginTransaction();

        let updatedCount = 0;
        const notFound = [];

        for (const row of items) {
            const rawPrice = row.price !== undefined ? row.price : row.Price;
            if (rawPrice === undefined || rawPrice === null || rawPrice === '') {
                continue;
            }
            const price = parseFloat(String(rawPrice).replace(/[^\d.-]/g, ''));
            if (isNaN(price) || price < 0) {
                continue;
            }

            let result = null;

            // Strategy 1: Match by ID (exact or with/without 'ITM-' prefix)
            const rawId = row.id ?? row.ID ?? row.itemId ?? row.ItemId;
            if (rawId) {
                const idStr = String(rawId).trim();
                const itmPrefixed = idStr.toUpperCase().startsWith('ITM-') ? idStr : ('ITM-' + idStr);
                const stripped = idStr.replace(/^ITM-/i, '');
                const [resId] = await connection.query(
                    'UPDATE items SET price = ? WHERE id = ? OR id = ? OR id = ?',
                    [price, idStr, itmPrefixed, stripped]
                );
                if (resId.affectedRows > 0) {
                    result = resId;
                }
            }

            // Strategy 2: Match by Code (via codes table)
            if (!result) {
                const rawCode = row.code ?? row.Code ?? row.codeName ?? row.CodeName;
                if (rawCode) {
                    const codeStr = String(rawCode).trim();
                    const [resCode] = await connection.query(`
                        UPDATE items i
                        JOIN codes cd ON i.codeId = cd.id
                        SET i.price = ?
                        WHERE LOWER(cd.name) = LOWER(?)
                    `, [price, codeStr]);
                    if (resCode.affectedRows > 0) {
                        result = resCode;
                    }
                }
            }

            // Strategy 3: Match by Description
            if (!result) {
                const rawDesc = row.description ?? row.Description ?? row.desc ?? row.Desc ?? row.name ?? row.Name;
                if (rawDesc) {
                    const descStr = String(rawDesc).trim();
                    const [resDesc] = await connection.query(
                        'UPDATE items SET price = ? WHERE LOWER(description) = LOWER(?)',
                        [price, descStr]
                    );
                    if (resDesc.affectedRows > 0) {
                        result = resDesc;
                    }
                }
            }

            if (result && result.affectedRows > 0) {
                updatedCount += result.affectedRows;
            } else {
                notFound.push(rawId || row.code || row.description || 'Unknown');
            }
        }

        await connection.commit();
        res.json({
            message: `Successfully updated prices for ${updatedCount} item${updatedCount === 1 ? '' : 's'}.${notFound.length > 0 ? ` (${notFound.length} not found)` : ''}`,
            updatedCount,
            notFoundCount: notFound.length,
            notFound
        });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
// --- QUANTITIES ---
exports.getQuantities = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT q.*, i.description as itemDesc
            FROM quantities q 
            LEFT JOIN items i ON q.itemsId = i.id 
        `);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createQuantity = async (req, res) => {
    try { 
        const { itemsId, onHand, committed, available } = req.body;
        await db.query('INSERT INTO quantities (itemsId, onHand, committed, available) VALUES (?, ?, ?, ?)', 
        [itemsId || null, onHand || 0, committed || 0, available || 0]); 
        res.status(201).json({ message: 'Quantity recorded successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateQuantity = async (req, res) => {
    try { 
        const { itemsId, onHand, committed, available } = req.body;
        await db.query('UPDATE quantities SET itemsId=?, onHand=?, committed=?, available=? WHERE id=?', 
        [itemsId || null, onHand || 0, committed || 0, available || 0, req.params.id]); 
        res.json({ message: 'Quantity updated successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteQuantity = async (req, res) => {
    try { await db.query('DELETE FROM quantities WHERE id=?', [req.params.id]); res.json({ message: 'Quantity deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};

// --- BEGIN_BALANCES ---
// Helper to sync any beginning balances to warehouse_stock and bincards
async function syncBeginningBalancesStock(conn = db) {
    try {
        const [missing] = await conn.query(`
            SELECT bb.id, bb.itemId, bb.quantity, bb.warehouseId, bb.date, i.isService
            FROM beginning_balances bb
            LEFT JOIN items i ON bb.itemId = i.id
            LEFT JOIN bincards b ON b.referenceId = bb.id
            WHERE b.id IS NULL AND (i.isService IS NULL OR i.isService = 0) AND bb.quantity > 0
        `);

        if (!missing || missing.length === 0) return 0;

        const [whRows] = await conn.query('SELECT id FROM warehouses LIMIT 1');
        const defaultWhId = whRows.length > 0 ? whRows[0].id : 1;

        let syncedCount = 0;
        for (const row of missing) {
            const whId = row.warehouseId || defaultWhId;
            const qty = parseFloat(row.quantity || 0);
            if (qty <= 0) continue;

            await conn.query(`
                INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
                VALUES (?, ?, ?) 
                ON DUPLICATE KEY UPDATE onHand = onHand + ?
            `, [row.itemId, whId, qty, qty]);

            await conn.query(
                'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, date) VALUES (?, ?, ?, ?, 0, ?)',
                [row.itemId, whId, row.id, qty, row.date || new Date()]
            );
            syncedCount++;
        }
        return syncedCount;
    } catch (err) {
        console.error('Error auto-syncing beginning balances to warehouse stock:', err);
        return 0;
    }
}
exports.syncBeginningBalancesStock = syncBeginningBalancesStock;

exports.syncBeginBalances = async (req, res) => {
    try {
        const count = await syncBeginningBalancesStock(db);
        res.json({ message: `Successfully synced ${count} beginning balances to warehouse stock and bincards`, syncedCount: count });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getBeginBalances = async (req, res) => {
    try {
        await syncBeginningBalancesStock(db);
        const [rows] = await db.query(`
            SELECT bb.*, i.description as itemDesc, w.name as warehouseName 
            FROM beginning_balances bb 
            LEFT JOIN items i ON bb.itemId = i.id 
            LEFT JOIN warehouses w ON bb.warehouseId = w.id
        `);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createBeginBalance = async (req, res) => {
    let connection;
    try { 
        const { itemId, quantity, warehouseId, userId } = req.body;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [bbRows] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM beginning_balances');
        const nextId = `BEG-${(bbRows[0].maxId || 0) + 1}`;
        const parsedQty = parseFloat(quantity || 0);

        let targetWh = warehouseId || null;
        if (!targetWh) {
            const [defWh] = await connection.query('SELECT id FROM warehouses LIMIT 1');
            if (defWh.length > 0) targetWh = defWh[0].id;
        }

        // 1. Insert into beginning_balances
        await connection.query('INSERT INTO beginning_balances (id, itemId, quantity, warehouseId) VALUES (?, ?, ?, ?)', 
        [nextId, itemId || null, parsedQty, targetWh]); 

        const [txRows] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM transactions');
        const nextTId = `TRA-${(txRows[0].maxId || 0) + 1}`;

        // Log transaction for this Beginning Balance
        await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', 
        [nextTId, nextId, parsedQty]);

        // 2. Add logically to quantities table (ONLY for non-service items)
        const [itemData] = await connection.query('SELECT isService FROM items WHERE id = ?', [itemId || null]);
        if (itemData.length > 0 && !itemData[0].isService) {
            const [existing] = await connection.query('SELECT id, onHand, available FROM quantities WHERE itemsId = ?', [itemId || null]);
            
            if (existing.length > 0) {
                const newOnHand = parseFloat(existing[0].onHand || 0) + parsedQty;
                const newAvailable = parseFloat(existing[0].available || 0) + parsedQty;
                await connection.query('UPDATE quantities SET onHand = ?, available = ? WHERE id = ?', [newOnHand, newAvailable, existing[0].id]);
            } else {
                await connection.query('INSERT INTO quantities (itemsId, onHand, available) VALUES (?, ?, ?)', [itemId || null, parsedQty, parsedQty]);
            }

            // 3. Update warehouse_stock & bincards (if warehouseId provided)
            if (targetWh && parsedQty > 0) {
                await connection.query(`
                    INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
                    VALUES (?, ?, ?) 
                    ON DUPLICATE KEY UPDATE onHand = onHand + ?
                `, [itemId, targetWh, parsedQty, parsedQty]);

                await connection.query(
                    'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId) VALUES (?, ?, ?, ?, 0, ?)',
                    [itemId, targetWh, nextId, parsedQty, userId || null]
                );
            }
        }

        await connection.commit();
        res.status(201).json({ message: 'Beginning balance saved and quantities updated successfully' }); 
    } catch (e) { 
        if(connection) await connection.rollback();
        res.status(500).json({ error: e.message }); 
    } finally {
        if(connection) connection.release();
    }
};
exports.updateBeginBalance = async (req, res) => {
    let connection;
    try { 
        const { itemId, quantity, warehouseId, userId } = req.body;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [old] = await connection.query('SELECT itemId, quantity, warehouseId FROM beginning_balances WHERE id=?', [req.params.id]);
        if (old.length === 0) throw new Error("Record not found");
        const oldQty = parseFloat(old[0].quantity || 0);
        const newQty = parseFloat(quantity || 0);
        const oldWh = old[0].warehouseId;
        let newWh = warehouseId || null;
        if (!newWh) {
            const [defWh] = await connection.query('SELECT id FROM warehouses LIMIT 1');
            if (defWh.length > 0) newWh = defWh[0].id;
        }
        const oldItem = old[0].itemId;
        const newItem = itemId || null;

        // Reverse old allocation from quantities table (if it was NOT a service)
        const [oldItemData] = await connection.query('SELECT isService FROM items WHERE id = ?', [oldItem]);
        if (oldItemData.length > 0 && !oldItemData[0].isService) {
            const [oldQ] = await connection.query('SELECT id, onHand, available FROM quantities WHERE itemsId = ?', [oldItem]);
            if (oldQ.length > 0) {
                const revOnHand = Math.max(0, parseFloat(oldQ[0].onHand || 0) - oldQty);
                const revAvail = Math.max(0, parseFloat(oldQ[0].available || 0) - oldQty);
                await connection.query('UPDATE quantities SET onHand = ?, available = ? WHERE id = ?', [revOnHand, revAvail, oldQ[0].id]);
            }
            if (oldWh && oldQty > 0) {
                await connection.query(`
                    UPDATE warehouse_stock 
                    SET onHand = GREATEST(0, onHand - ?) 
                    WHERE itemId = ? AND warehouseId = ?
                `, [oldQty, oldItem, oldWh]);
            }
        }
        
        // Apply new allocation to quantities table (if it is NOT a service)
        const [newItemData] = await connection.query('SELECT isService FROM items WHERE id = ?', [newItem]);
        if (newItemData.length > 0 && !newItemData[0].isService) {
            const [newQ] = await connection.query('SELECT id, onHand, available FROM quantities WHERE itemsId = ?', [newItem]);
            if (newQ.length > 0) {
                const addOnHand = parseFloat(newQ[0].onHand || 0) + newQty;
                const addAvail = parseFloat(newQ[0].available || 0) + newQty;
                await connection.query('UPDATE quantities SET onHand = ?, available = ? WHERE id = ?', [addOnHand, addAvail, newQ[0].id]);
            } else {
                await connection.query('INSERT INTO quantities (itemsId, onHand, available) VALUES (?, ?, ?)', [newItem, newQty, newQty]);
            }

            if (newWh && newQty > 0) {
                await connection.query(`
                    INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
                    VALUES (?, ?, ?) 
                    ON DUPLICATE KEY UPDATE onHand = onHand + ?
                `, [newItem, newWh, newQty, newQty]);
            }

            const [existingBc] = await connection.query('SELECT id FROM bincards WHERE referenceId = ?', [req.params.id]);
            if (existingBc.length > 0) {
                if (newWh && newQty > 0) {
                    await connection.query('UPDATE bincards SET itemId = ?, warehouseId = ?, quantityIn = ?, userId = ? WHERE referenceId = ?',
                        [newItem, newWh, newQty, userId || null, req.params.id]);
                } else {
                    await connection.query('DELETE FROM bincards WHERE referenceId = ?', [req.params.id]);
                }
            } else if (newWh && newQty > 0) {
                await connection.query('INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId) VALUES (?, ?, ?, ?, 0, ?)',
                    [newItem, newWh, req.params.id, newQty, userId || null]);
            }
        }

        await connection.query('UPDATE beginning_balances SET itemId=?, quantity=?, warehouseId=? WHERE id=?', 
        [newItem, newQty, newWh, req.params.id]); 
        
        await connection.commit();
        res.json({ message: 'Beginning balance updated successfully' }); 
    } catch (e) { 
        if(connection) await connection.rollback();
        res.status(500).json({ error: e.message }); 
    } finally {
        if(connection) connection.release();
    }
};
exports.deleteBeginBalance = async (req, res) => {
    let connection;
    try { 
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [existing] = await connection.query('SELECT itemId, quantity, warehouseId FROM beginning_balances WHERE id=?', [req.params.id]);
        if (existing.length > 0) {
            const { itemId, quantity, warehouseId } = existing[0];
            const parsedQty = parseFloat(quantity || 0);
            const [itemData] = await connection.query('SELECT isService FROM items WHERE id = ?', [itemId]);
            if (itemData.length > 0 && !itemData[0].isService) {
                const [q] = await connection.query('SELECT id, onHand, available FROM quantities WHERE itemsId = ?', [itemId]);
                if (q.length > 0) {
                    const newOnHand = Math.max(0, parseFloat(q[0].onHand || 0) - parsedQty);
                    const newAvailable = Math.max(0, parseFloat(q[0].available || 0) - parsedQty);
                    await connection.query('UPDATE quantities SET onHand = ?, available = ? WHERE id = ?', [newOnHand, newAvailable, q[0].id]);
                }
                if (warehouseId && parsedQty > 0) {
                    await connection.query(`
                        UPDATE warehouse_stock 
                        SET onHand = GREATEST(0, onHand - ?) 
                        WHERE itemId = ? AND warehouseId = ?
                    `, [parsedQty, itemId, warehouseId]);
                }
            }
            await connection.query('DELETE FROM bincards WHERE referenceId = ?', [req.params.id]);
        }
        
        await connection.query('DELETE FROM beginning_balances WHERE id=?', [req.params.id]); 

        await connection.commit();
        res.json({ message: 'Beginning balance deleted successfully' }); 
    } catch (e) { 
        if(connection) await connection.rollback();
        res.status(500).json({ error: e.message }); 
    } finally {
        if(connection) connection.release();
    }
};
exports.createBeginBalancesBulk = async (req, res) => {
    let connection;
    try {
        const items = req.body;
        if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Array required' });
        connection = await db.getConnection();
        await connection.beginTransaction();
        
        const [bbRows] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM beginning_balances');
        let currentBBIdStr = bbRows[0].maxId || 0;
        
        const [txRows] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM transactions');
        let currentTxIdStr = txRows[0].maxId || 0;

        const [whRows] = await connection.query('SELECT id FROM warehouses LIMIT 1');
        const defaultWhId = whRows.length > 0 ? whRows[0].id : 1;

        for (const bb of items) {
            currentBBIdStr++;
            currentTxIdStr++;
            const nextId = `BEG-${currentBBIdStr}`;
            const nextTId = `TRA-${currentTxIdStr}`;
            const itemId = bb.itemId;
            const quantity = parseFloat(bb.quantity || 0);
            const warehouseId = bb.warehouseId || defaultWhId;
            const userId = bb.userId || null;

            await connection.query('INSERT INTO beginning_balances (id, itemId, quantity, warehouseId) VALUES (?, ?, ?, ?)', 
                [nextId, itemId || null, quantity, warehouseId]);

            await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', 
                [nextTId, nextId, quantity]);

            const [itemData] = await connection.query('SELECT isService FROM items WHERE id = ?', [itemId || null]);
            if (itemData.length > 0 && !itemData[0].isService) {
                const [existing] = await connection.query('SELECT id, onHand, available FROM quantities WHERE itemsId = ?', [itemId || null]);
                if (existing.length > 0) {
                    const newOnHand = parseFloat(existing[0].onHand || 0) + quantity;
                    const newAvailable = parseFloat(existing[0].available || 0) + quantity;
                    await connection.query('UPDATE quantities SET onHand = ?, available = ? WHERE id = ?', [newOnHand, newAvailable, existing[0].id]);
                } else {
                    await connection.query('INSERT INTO quantities (itemsId, onHand, available) VALUES (?, ?, ?)', [itemId || null, quantity, quantity]);
                }

                if (warehouseId && quantity > 0) {
                    await connection.query(`
                        INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
                        VALUES (?, ?, ?) 
                        ON DUPLICATE KEY UPDATE onHand = onHand + ?
                    `, [itemId, warehouseId, quantity, quantity]);

                    await connection.query(
                        'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId) VALUES (?, ?, ?, ?, 0, ?)',
                        [itemId, warehouseId, nextId, quantity, userId]
                    );
                }
            }
        }
        
        await connection.commit();
        res.status(201).json({ message: `${items.length} Beginning Balances imported successfully` });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- TRANSACTIONS ---
exports.getTransactions = async (req, res) => {
    try { const [rows] = await db.query('SELECT * FROM transactions'); res.json(rows); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createTransaction = async (req, res) => {
    try { 
        const [rows] = await db.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM transactions');
        const nextId = `TRA-${(rows[0].maxId || 0) + 1}`;
        await db.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [nextId, req.body.tranIDs, req.body.quantity || 0]); 
        res.status(201).json({ message: 'Transaction logged successfully' }); 
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateTransaction = async (req, res) => {
    try { await db.query('UPDATE transactions SET tranIDs=?, quantity=? WHERE id=?', [req.body.tranIDs, req.body.quantity || 0, req.params.id]); res.json({ message: 'Transaction updated successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteTransaction = async (req, res) => {
    try { await db.query('DELETE FROM transactions WHERE id=?', [req.params.id]); res.json({ message: 'Transaction deleted successfully' }); } catch (e) { res.status(500).json({ error: e.message }); }
};

// --- WAREHOUSE TRANSFERS ---
exports.getTransfers = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT wt.*, i.description as itemDesc, w_from.name as fromWarehouseName, w_to.name as toWarehouseName, u.username as userName
            FROM warehouse_transfers wt
            LEFT JOIN items i ON wt.itemId = i.id
            LEFT JOIN warehouses w_from ON wt.fromId = w_from.id
            LEFT JOIN warehouses w_to ON wt.toId = w_to.id
            LEFT JOIN users u ON wt.userId = u.id
            ORDER BY wt.date DESC
        `);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.createTransfer = async (req, res) => {
    let connection;
    try {
        const { itemId, fromId, toId, quantity, userId, date } = req.body;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [stockRows] = await connection.query(
            'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ?',
            [itemId, fromId]
        );
        const currentStock = stockRows.length > 0 ? parseFloat(stockRows[0].onHand) : 0;
        if (currentStock < quantity) {
            const [whInfo] = await connection.query('SELECT name FROM warehouses WHERE id = ?', [fromId]);
            const whName = whInfo.length > 0 ? whInfo[0].name : fromId;
            throw new Error(`Insufficient stock in source warehouse "${whName}" for item ${itemId}. Available: ${currentStock}, Requested: ${quantity}`);
        }

        const [rows] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM warehouse_transfers');
        const nextId = `WTR-${(rows[0].maxId || 0) + 1}`;
        
        await connection.query('INSERT INTO warehouse_transfers (id, date, itemId, fromId, toId, quantity, userId) VALUES (?, ?, ?, ?, ?, ?, ?)', 
            [nextId, date || new Date(), itemId, fromId, toId, quantity, userId]);
            
        // [NEW] Bincard record (Out from Source)
        await connection.query(
            'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityOut, userId) VALUES (?, ?, ?, ?, ?)',
            [itemId, fromId, nextId, quantity, userId]
        );
        // [NEW] Bincard record (In to Dest)
        await connection.query(
            'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, userId) VALUES (?, ?, ?, ?, ?)',
            [itemId, toId, nextId, quantity, userId]
        );

        // [NEW] Update warehouse_stock
        await connection.query(`
            UPDATE warehouse_stock SET onHand = onHand - ? WHERE itemId = ? AND warehouseId = ?
        `, [quantity, itemId, fromId]);
        await connection.query(`
            INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
            VALUES (?, ?, ?) 
            ON DUPLICATE KEY UPDATE onHand = onHand + ?
        `, [itemId, toId, quantity, quantity]);

        await connection.commit();
        res.status(201).json({ message: 'Transfer recorded successfully', id: nextId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- ADJUSTMENTS ---
exports.getAdjustments = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT a.*, i.description as itemDesc, w.name as warehouseName, u.username as userName
            FROM adjustments a
            LEFT JOIN items i ON a.itemId = i.id
            LEFT JOIN warehouses w ON a.warehouseId = w.id
            LEFT JOIN users u ON a.userId = u.id
            ORDER BY a.date DESC
        `);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.createAdjustment = async (req, res) => {
    let connection;
    try {
        const { itemId, warehouseId, adjustmentType, quantity, reason, userId, date, adjustmentDate } = req.body;
        const finalDate = date || adjustmentDate || new Date();
        connection = await db.getConnection();
        await connection.beginTransaction();

        if (adjustmentType === 'Decrease') {
            const [stockRows] = await connection.query(
                'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ?',
                [itemId, warehouseId]
            );
            const currentStock = stockRows.length > 0 ? parseFloat(stockRows[0].onHand) : 0;
            if (currentStock < quantity) {
                const [whInfo] = await connection.query('SELECT name FROM warehouses WHERE id = ?', [warehouseId]);
                const whName = whInfo.length > 0 ? whInfo[0].name : warehouseId;
                throw new Error(`Cannot decrease stock below zero in warehouse "${whName}" for item ${itemId}. Available: ${currentStock}, Requested Decrease: ${quantity}`);
            }
        }

        const [rows] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM adjustments');
        const nextId = `ADJ-${(rows[0].maxId || 0) + 1}`;
        
        await connection.query('INSERT INTO adjustments (id, date, itemId, warehouseId, adjustmentType, quantity, reason, userId) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 
            [nextId, finalDate, itemId, warehouseId, adjustmentType, quantity, reason, userId]);

        // [NEW] Bincard record
        const qIn = adjustmentType === 'Increase' ? quantity : 0;
        const qOut = adjustmentType === 'Decrease' ? quantity : 0;
        await connection.query(
            'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId, date) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [itemId, warehouseId, nextId, qIn, qOut, userId, finalDate]
        );

        // [NEW] Update warehouse_stock
        await connection.query(`
            INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
            VALUES (?, ?, ?) 
            ON DUPLICATE KEY UPDATE onHand = onHand + ?
        `, [itemId, warehouseId, (adjustmentType === 'Increase' ? quantity : -quantity), (adjustmentType === 'Increase' ? quantity : -quantity)]);

        // Update global quantities
        const [qRows] = await connection.query('SELECT id, onHand, available FROM quantities WHERE itemsId = ?', [itemId]);
        const change = adjustmentType === 'Increase' ? parseFloat(quantity) : -parseFloat(quantity);
        
        if (qRows.length > 0) {
            const newOnHand = parseFloat(qRows[0].onHand || 0) + change;
            const newAvailable = parseFloat(qRows[0].available || 0) + change;
            await connection.query('UPDATE quantities SET onHand = ?, available = ? WHERE id = ?', [newOnHand, newAvailable, qRows[0].id]);
        } else {
            // Should not happen for items, but just in case
            await connection.query('INSERT INTO quantities (itemsId, onHand, available) VALUES (?, ?, ?)', [itemId, change, change]);
        }

        // Transaction log
        const [txMax] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM transactions');
        const nextTId = `TRA-${(txMax[0].maxId || 0) + 1}`;
        await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [nextTId, nextId, change]);

        await connection.commit();
        res.status(201).json({ message: 'Adjustment recorded successfully', id: nextId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

// --- BINCARDS ---
exports.getBincards = async (req, res) => {
    try {
        await syncBeginningBalancesStock(db);
        const [rows] = await db.query(`
            SELECT b.*, i.description as itemDesc, w.name as warehouseName, u.username as userName,
            sld.SalesId as LinkedSalesId
            FROM bincards b
            LEFT JOIN items i ON b.itemId = i.id
            LEFT JOIN warehouses w ON b.warehouseId = w.id
            LEFT JOIN users u ON b.userId = u.id
            LEFT JOIN salelinkeddelivery sld ON b.referenceId = sld.DeliveryId
            ORDER BY b.date DESC
        `);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.getPendingOrders = async (req, res) => {
    try {
        // Purchases: not yet processed = no bincard entry references this purchase ID
        const [purchases] = await db.query(`
            SELECT p.ID as id, p.Date as date, 'Purchase' as type
            FROM purchase p
            WHERE NOT EXISTS (
                SELECT 1 FROM bincards b WHERE b.referenceId = p.ID
            )
            ORDER BY p.Date DESC
        `);

        // Deliveries: not yet processed = no bincard entry references this delivery ID
        // AND delivery is not in a terminal state (Returned, Sold, Full Delivery)
        const [deliveries] = await db.query(`
            SELECT d.ID as id, d.Date as date, 'Delivery' as type
            FROM delivery d
            WHERE NOT EXISTS (
                SELECT 1 FROM bincards b WHERE b.referenceId = d.ID
            )
            AND (d.status IS NULL OR d.status NOT IN ('Processed', 'Returned', 'Sold'))
            ORDER BY d.Date DESC
        `);

        // Production: Raw Material requests not yet issued = production_orders with status 'Requested'
        const [productions] = await db.query(`
            SELECT po.id as id, po.date as date, 'Production' as type
            FROM production_orders po
            WHERE po.status = 'Requested'
            ORDER BY po.date DESC
        `);

        // Finished Goods: Completed manufacturing runs submitted by production, waiting to be received into warehouse
        const [finishedGoods] = await db.query(`
            SELECT po.id as id, po.date as date, 'Finished Product' as type
            FROM production_orders po
            WHERE po.status = 'Finished'
            ORDER BY po.date DESC
        `);

        const combined = [...purchases, ...deliveries, ...productions, ...finishedGoods].sort((a, b) => new Date(b.date) - new Date(a.date));
        res.json(combined);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.processBincardTransaction = async (req, res) => {
    let connection;
    try {
        const { type, id, items, userId } = req.body; // type: 'Purchase' | 'Delivery' | 'Production' | 'Finished Product'
        if (!type || !id || !items || items.length === 0) {
            return res.status(400).json({ error: 'Missing required processing data' });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        // 1. Verify Status
        if (type === 'Production') {
            const [rows] = await connection.query(`SELECT status FROM production_orders WHERE id = ?`, [id]);
            if (rows.length === 0) throw new Error('Production order not found');
            if (rows[0].status !== 'Requested') throw new Error(`Production order is already ${rows[0].status}`);
        } else if (type === 'Finished Product') {
            const [rows] = await connection.query(`SELECT status, targetItemId, producedQty FROM production_orders WHERE id = ?`, [id]);
            if (rows.length === 0) throw new Error('Production order not found');
            if (rows[0].status !== 'Finished') throw new Error(`Production order is currently '${rows[0].status}'. It must be submitted as 'Finished' by the production department first.`);
        } else {
            const table = type === 'Purchase' ? 'purchase' : 'delivery';
            const [rows] = await connection.query(`SELECT status FROM ${table} WHERE ID = ?`, [id]);
            if (rows.length === 0) throw new Error('Order not found');
            if (rows[0].status === 'Processed') throw new Error('Order is already processed');
        }

        // 2. Process Items
        let targetWhForFinished = null;
        let totalProducedYield = 0;

        for (const item of items) {
            const itemId = item.ItemId;
            const warehouseId = item.warehouseId;
            const qty = parseFloat(item.Quantity || 0);

            if (!warehouseId) throw new Error(`Warehouse is required for item ${itemId}`);
            if (qty <= 0) continue;

            const isInc = type === 'Purchase' || type === 'Finished Product';
            const qIn = isInc ? qty : 0;
            const qOut = isInc ? 0 : qty;

            if (!isInc) {
                const [stockRows] = await connection.query(
                    'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ?',
                    [itemId, warehouseId]
                );
                const currentStock = stockRows.length > 0 ? parseFloat(stockRows[0].onHand) : 0;
                if (currentStock < qty) {
                    const [whInfo] = await connection.query('SELECT name FROM warehouses WHERE id = ?', [warehouseId]);
                    const whName = whInfo.length > 0 ? whInfo[0].name : warehouseId;
                    throw new Error(`Insufficient stock in warehouse "${whName}" for item ${itemId}. Available: ${currentStock}, Requested: ${qty}`);
                }
            }

            if (type === 'Finished Product') {
                targetWhForFinished = warehouseId;
                totalProducedYield += qty;
            }

            // Bincard log reference formatting
            let bincardRef = id;
            if (type === 'Production') bincardRef = `${id}-RAW`;
            else if (type === 'Finished Product') bincardRef = `${id}-FIN`;

            await connection.query(
                'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId) VALUES (?, ?, ?, ?, ?, ?)',
                [itemId, warehouseId, bincardRef, qIn, qOut, userId || null]
            );

            // Warehouse stock
            await connection.query(`
                INSERT INTO warehouse_stock (itemId, warehouseId, onHand) 
                VALUES (?, ?, ?) 
                ON DUPLICATE KEY UPDATE onHand = onHand + ?
            `, [itemId, warehouseId, (isInc ? qty : -qty), (isInc ? qty : -qty)]);

            // Global stock
            const [qRows] = await connection.query('SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ?', [itemId]);
            if (qRows.length > 0) {
                if (type === 'Purchase') {
                    // Purchase: Move from Committed to OnHand (Available was increased at creation)
                    await connection.query(
                        'UPDATE quantities SET onHand = onHand + ?, committed = committed - ? WHERE id = ?',
                        [qty, qty, qRows[0].id]
                    );
                } else if (type === 'Finished Product') {
                    // Finished Product: Increase OnHand and Available
                    await connection.query(
                        'UPDATE quantities SET onHand = onHand + ?, available = available + ? WHERE id = ?',
                        [qty, qty, qRows[0].id]
                    );
                } else if (type === 'Production') {
                    // Production: Decrement onHand and available
                    await connection.query(
                        'UPDATE quantities SET onHand = GREATEST(0, onHand - ?), available = GREATEST(0, available - ?) WHERE id = ?',
                        [qty, qty, qRows[0].id]
                    );
                } else {
                    // Delivery: Move from Committed to Out (OnHand decreases, Committed decreases)
                    const comm = parseFloat(qRows[0].committed || 0);
                    if (comm < qty) {
                        const [info] = await connection.query('SELECT description FROM items WHERE id = ?', [itemId]);
                        throw new Error(`Insufficient committed stock for ${info[0]?.description||itemId}. Expected ${qty}, found ${comm}. Check order linkage.`);
                    }
                    await connection.query(
                        'UPDATE quantities SET onHand = onHand - ?, committed = committed - ? WHERE id = ?',
                        [qty, qty, qRows[0].id]
                    );
                }
            } else {
                if (isInc) {
                    await connection.query(
                        'INSERT INTO quantities (itemsId, onHand, available, committed) VALUES (?, ?, ?, 0)',
                        [itemId, qty, qty]
                    );
                } else {
                    throw new Error(`Inventory missing for ${itemId}`);
                }
            }

            // If Production, record issued quantity & assigned warehouse on the production items
            if (type === 'Production') {
                await connection.query(`
                    UPDATE production_order_items 
                    SET issuedQty = ?, warehouseId = ?
                    WHERE productionOrderId = ? AND itemId = ?
                `, [qty, warehouseId, id, itemId]);
            }
        }

        // 3. Mark processed
        if (type === 'Purchase') {
            await connection.query(`UPDATE purchase SET status = 'Processed' WHERE ID = ?`, [id]);
        } else if (type === 'Production') {
            await connection.query(`UPDATE production_orders SET status = 'In Progress' WHERE id = ?`, [id]);
        } else if (type === 'Finished Product') {
            await connection.query(`
                UPDATE production_orders 
                SET status = 'Completed', producedQty = ?, targetWarehouseId = ?
                WHERE id = ?
            `, [totalProducedYield, targetWhForFinished, id]);
        }

        // 4. Record unified transaction
        const [txMax] = await connection.query('SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) as maxId FROM transactions');
        const nextTId = `TRA-${(txMax[0].maxId || 0) + 1}`;
        const isUnifiedInc = (type === 'Purchase' || type === 'Finished Product');
        const totalQty = items.reduce((sum, i) => sum + parseFloat(i.Quantity||0), 0);
        await connection.query('INSERT INTO transactions (id, tranIDs, quantity) VALUES (?, ?, ?)', [nextTId, id, (isUnifiedInc ? totalQty : -totalQty)]);

        await connection.commit();
        res.json({ message: 'Transaction processed successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};
