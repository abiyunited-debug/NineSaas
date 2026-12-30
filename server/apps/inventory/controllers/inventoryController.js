const db = require('../config/db');
const { ensureSchemaMigrated } = require('../helpers/schemaMigrationHelper');

const MAX_ITEM_IMAGE_BYTES = 500 * 1024; // 500 KB strict limit
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function validateItemImage(image) {
    if (image === undefined || image === null || image === '') return null;
    if (typeof image !== 'string') {
        return 'Invalid image format. Only PNG, JPEG, and WebP images up to 500 KB are allowed.';
    }
    const match = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
        if (image.length < 500 && !image.startsWith('data:')) return null;
        return 'Unsupported image format. Please upload PNG, JPEG, or WebP.';
    }
    const mime = match[1].toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
        return `Unsupported image type (${mime}). Only PNG, JPEG, and WebP are allowed.`;
    }
    const base64Body = match[2].replace(/\s/g, '');
    const padding = base64Body.endsWith('==') ? 2 : base64Body.endsWith('=') ? 1 : 0;
    const byteLength = Math.floor((base64Body.length * 3) / 4) - padding;
    if (byteLength > MAX_ITEM_IMAGE_BYTES) {
        const kb = (byteLength / 1024).toFixed(1);
        return `Image is too large (${kb} KB). Maximum allowed size is 500 KB.`;
    }
    return null;
}

async function nextAtomicId(connection, table, prefix) {
    const conn = connection || db;
    await conn.query('INSERT IGNORE INTO id_sequences (prefix, last_val) VALUES (?, 0)', [prefix]);
    const [[seqRow]] = await conn.query('SELECT last_val FROM id_sequences WHERE prefix = ? FOR UPDATE', [prefix]);
    const [maxRows] = await conn.query(
        `SELECT MAX(CAST(SUBSTRING(id, ?) AS UNSIGNED)) AS maxId FROM \`${table}\``,
        [prefix.length + 1]
    );
    const currentMax = Math.max(Number(seqRow?.last_val || 0), Number(maxRows?.[0]?.maxId || 0));
    const nextVal = currentMax + 1;
    await conn.query('UPDATE id_sequences SET last_val = ? WHERE prefix = ?', [nextVal, prefix]);
    return `${prefix}${nextVal}`;
}

async function guardLookupDelete(res, column, id, label) {
    const [[cnt]] = await db.query(`SELECT COUNT(*) AS c FROM items WHERE \`${column}\` = ?`, [id]);
    if (Number(cnt?.c || 0) > 0) {
        res.status(409).json({ error: `Cannot delete this ${label} because it is currently linked to ${cnt.c} item(s).` });
        return true;
    }
    return false;
}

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
    try {
        if (await guardLookupDelete(res, 'categoryId', req.params.id, 'category')) return;
        await db.query('DELETE FROM categories WHERE id=?', [req.params.id]);
        res.json({ message: 'Category deleted successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
    try {
        if (await guardLookupDelete(res, 'itemTypeId', req.params.id, 'item type')) return;
        await db.query('DELETE FROM itemtypes WHERE id=?', [req.params.id]);
        res.json({ message: 'Item Type deleted successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
    try {
        if (await guardLookupDelete(res, 'modelId', req.params.id, 'model')) return;
        await db.query('DELETE FROM models WHERE id=?', [req.params.id]);
        res.json({ message: 'Model deleted successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
    try {
        if (await guardLookupDelete(res, 'codeId', req.params.id, 'code')) return;
        await db.query('DELETE FROM codes WHERE id=?', [req.params.id]);
        res.json({ message: 'Code deleted successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
    try {
        if (await guardLookupDelete(res, 'sizeId', req.params.id, 'size')) return;
        await db.query('DELETE FROM sizes WHERE id=?', [req.params.id]);
        res.json({ message: 'Size deleted successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
    try {
        if (await guardLookupDelete(res, 'unitId', req.params.id, 'unit')) return;
        await db.query('DELETE FROM units WHERE unitId=?', [req.params.id]);
        res.json({ message: 'Unit deleted successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
    try {
        await ensureSchemaMigrated();
        const [rows] = await db.query(`
            SELECT w.*,
                COALESCE((SELECT COUNT(*) FROM warehouse_stock ws WHERE ws.warehouseId = w.id AND ws.onHand > 0), 0) as skuCount,
                COALESCE((SELECT SUM(ws.onHand) FROM warehouse_stock ws WHERE ws.warehouseId = w.id), 0) as totalUnits,
                COALESCE((SELECT SUM(ws.onHand * COALESCE(NULLIF(i.cost, 0), i.price, 0)) FROM warehouse_stock ws JOIN items i ON ws.itemId = i.id WHERE ws.warehouseId = w.id), 0) as stockValue,
                EXISTS(SELECT 1 FROM bincards b WHERE b.warehouseId = w.id) as hasHistory
            FROM warehouses w
            ORDER BY w.name ASC
        `);
        res.json(rows.map(r => ({ ...r, hasHistory: r.hasHistory === 1 || r.hasHistory === true })));
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createWarehouse = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { name, location, manager, phone } = req.body;
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'Warehouse name is required' });
        const [result] = await db.query('INSERT INTO warehouses (name, location, manager, phone) VALUES (?, ?, ?, ?)', [name.trim(), location || null, manager || null, phone || null]);
        res.status(201).json({ id: result.insertId, message: 'Warehouse created successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.updateWarehouse = async (req, res) => {
    try {
        await ensureSchemaMigrated();
        const { name, location, manager, phone } = req.body;
        await db.query('UPDATE warehouses SET name=?, location=?, manager=?, phone=? WHERE id=?', [name, location || null, manager || null, phone || null, req.params.id]);
        res.json({ message: 'Warehouse updated successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.deleteWarehouse = async (req, res) => {
    try {
        const [[stock]] = await db.query('SELECT COALESCE(SUM(onHand), 0) AS total FROM warehouse_stock WHERE warehouseId = ?', [req.params.id]);
        if (parseFloat(stock?.total || 0) > 0) {
            return res.status(409).json({ error: 'Cannot delete warehouse because it still holds on-hand stock.' });
        }
        const [[hist]] = await db.query('SELECT COUNT(*) AS c FROM bincards WHERE warehouseId = ?', [req.params.id]);
        if (Number(hist?.c || 0) > 0) {
            return res.status(409).json({ error: 'Cannot delete warehouse because it has immutable Bincard movement history.' });
        }
        await db.query('DELETE FROM warehouse_stock WHERE warehouseId = ?', [req.params.id]);
        await db.query('DELETE FROM warehouses WHERE id=?', [req.params.id]);
        res.json({ message: 'Warehouse deleted successfully' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
    try {
        if (await guardLookupDelete(res, 'taxId', req.params.id, 'tax class')) return;
        await db.query('DELETE FROM taxes WHERE id=?', [req.params.id]);
        res.json({ message: 'Tax deleted' });
    } catch (e) { res.status(500).json({ error: e.message }); }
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
            SELECT i.*,
                it.name as itemType,
                c.name as categoryName,
                m.name as modelName,
                u.name as unitName,
                u.unitCode as unitCode,
                t.name as taxName,
                t.amount as taxAmount,
                sz.name as sizeName,
                cd.name as codeName,
                COALESCE(q.onHand, 0) as qtyOnHand,
                COALESCE(q.committed, 0) as qtyCommitted,
                COALESCE(q.available, 0) as qtyAvailable,
                COALESCE(NULLIF(i.cost, 0), pc.avgCost, 0) as effectiveCost,
                (bc.itemId IS NOT NULL OR si.ItemId IS NOT NULL OR pc.ItemId IS NOT NULL OR bb.itemId IS NOT NULL) as hasHistory
            FROM items i
            LEFT JOIN itemtypes it ON i.itemTypeId = it.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN models m ON i.modelId = m.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN sizes sz ON i.sizeId = sz.id
            LEFT JOIN codes cd ON i.codeId = cd.id
            LEFT JOIN taxes t ON i.taxId = t.id
            LEFT JOIN quantities q ON i.id = q.itemsId
            LEFT JOIN (
                SELECT ItemId, AVG(CASE WHEN Price > 0 THEN Price ELSE NULL END) as avgCost
                FROM purchaseitem
                GROUP BY ItemId
            ) pc ON pc.ItemId = i.id
            LEFT JOIN (SELECT DISTINCT itemId FROM bincards) bc ON bc.itemId = i.id
            LEFT JOIN (SELECT DISTINCT ItemId FROM salesitem) si ON si.ItemId = i.id
            LEFT JOIN (SELECT DISTINCT itemId FROM beginning_balances) bb ON bb.itemId = i.id
            ORDER BY CAST(SUBSTRING(i.id, 5) AS UNSIGNED) DESC, i.id DESC
        `);
        const items = rows.map(r => ({
            ...r,
            isService: r.isService === 1 || r.isService === true,
            hasHistory: r.hasHistory === 1 || r.hasHistory === true
        }));
        res.json(items);
    } catch (e) { res.status(500).json({ error: e.message }); }
};

exports.createItem = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const {
            description, unitId, price, cost, categoryId, modelId, taxId,
            isService, itemTypeId, image, sizeId, codeId, lowStockAlertQuantity
        } = req.body;

        const cleanIsService = (isService === true || isService === 1 || String(isService).toLowerCase() === 'true') ? 1 : 0;

        if (!description || !String(description).trim()) {
            return res.status(400).json({ error: 'Item description is required.' });
        }
        if (!unitId || !categoryId || !taxId) {
            return res.status(400).json({ error: 'Unit, Category, and Tax are required fields.' });
        }
        if (!cleanIsService && (!modelId || !codeId)) {
            return res.status(400).json({ error: 'Model and Code/SKU are required for stockable products.' });
        }

        const imgErr = validateItemImage(image);
        if (imgErr) return res.status(400).json({ error: imgErr });

        connection = await db.getConnection();
        await connection.beginTransaction();

        const nextId = await nextAtomicId(connection, 'items', 'ITM-');
        const alertQty = cleanIsService ? 0 : (parseFloat(lowStockAlertQuantity) || 0);
        const cleanCost = parseFloat(cost) || 0;

        await connection.query(
            'INSERT INTO items (id, description, unitId, price, cost, categoryId, modelId, taxId, isService, lowStockAlertQuantity, itemTypeId, image, sizeId, codeId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                nextId,
                String(description).trim(),
                unitId || null,
                parseFloat(price) || 0,
                cleanCost,
                categoryId || null,
                cleanIsService ? (modelId || null) : (modelId || null),
                taxId || null,
                cleanIsService,
                alertQty,
                itemTypeId || null,
                image || null,
                cleanIsService ? null : (sizeId || null),
                cleanIsService ? (codeId || null) : (codeId || null)
            ]
        );

        if (!cleanIsService) {
            await connection.query('INSERT INTO quantities (itemsId, onHand, committed, available) VALUES (?, 0, 0, 0)', [nextId]);
        }

        await connection.commit();
        res.status(201).json({ message: 'Item created successfully', id: nextId });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateItem = async (req, res) => {
    let connection;
    try {
        await ensureSchemaMigrated();
        const itemId = req.params.id;
        const {
            description, unitId, price, cost, categoryId, modelId, taxId,
            isService, itemTypeId, image, sizeId, codeId, lowStockAlertQuantity
        } = req.body;

        const cleanIsService = (isService === true || isService === 1 || String(isService).toLowerCase() === 'true') ? 1 : 0;

        if (!description || !String(description).trim()) {
            return res.status(400).json({ error: 'Item description is required.' });
        }
        if (!unitId || !categoryId || !taxId) {
            return res.status(400).json({ error: 'Unit, Category, and Tax are required fields.' });
        }
        if (!cleanIsService && (!modelId || !codeId)) {
            return res.status(400).json({ error: 'Model and Code/SKU are required for stockable products.' });
        }

        if (image !== undefined) {
            const imgErr = validateItemImage(image);
            if (imgErr) return res.status(400).json({ error: imgErr });
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[existingItem]] = await connection.query('SELECT isService FROM items WHERE id = ? FOR UPDATE', [itemId]);
        if (!existingItem) {
            await connection.rollback();
            return res.status(404).json({ error: 'Item not found.' });
        }

        const wasService = existingItem.isService === 1 || existingItem.isService === true;
        if (!wasService && cleanIsService) {
            const [[q]] = await connection.query('SELECT onHand, committed FROM quantities WHERE itemsId = ? FOR UPDATE', [itemId]);
            if (q && (parseFloat(q.onHand || 0) > 0 || parseFloat(q.committed || 0) > 0)) {
                await connection.rollback();
                return res.status(409).json({ error: 'Cannot convert a product with active on-hand or committed stock into a Service item.' });
            }
            await connection.query('DELETE FROM quantities WHERE itemsId = ?', [itemId]);
        } else if (wasService && !cleanIsService) {
            const [qExists] = await connection.query('SELECT id FROM quantities WHERE itemsId = ?', [itemId]);
            if (qExists.length === 0) {
                await connection.query('INSERT INTO quantities (itemsId, onHand, committed, available) VALUES (?, 0, 0, 0)', [itemId]);
            }
        }

        const alertQty = cleanIsService ? 0 : (parseFloat(lowStockAlertQuantity) || 0);
        const cleanCost = parseFloat(cost) || 0;

        let query = 'UPDATE items SET description=?, unitId=?, price=?, cost=?, categoryId=?, modelId=?, taxId=?, isService=?, lowStockAlertQuantity=?, itemTypeId=?, sizeId=?, codeId=?';
        const params = [
            String(description).trim(),
            unitId || null,
            parseFloat(price) || 0,
            cleanCost,
            categoryId || null,
            modelId || null,
            taxId || null,
            cleanIsService,
            alertQty,
            itemTypeId || null,
            cleanIsService ? null : (sizeId || null),
            codeId || null
        ];

        if (image !== undefined) {
            query += ', image=?';
            params.push(image || null);
        }

        query += ' WHERE id=?';
        params.push(itemId);

        await connection.query(query, params);
        await connection.commit();
        res.json({ message: 'Item updated successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.deleteItem = async (req, res) => {
    let connection;
    try {
        const itemId = req.params.id;
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [[q]] = await connection.query('SELECT onHand, committed FROM quantities WHERE itemsId = ? FOR UPDATE', [itemId]);
        if (q && (parseFloat(q.onHand || 0) > 0 || parseFloat(q.committed || 0) > 0)) {
            await connection.rollback();
            return res.status(409).json({ error: 'Cannot delete item with active on-hand or committed stock.' });
        }

        const [[ws]] = await connection.query('SELECT COALESCE(SUM(onHand), 0) AS total FROM warehouse_stock WHERE itemId = ?', [itemId]);
        if (parseFloat(ws?.total || 0) > 0) {
            await connection.rollback();
            return res.status(409).json({ error: 'Cannot delete item with remaining warehouse stock.' });
        }

        const [[hist]] = await connection.query(`
            SELECT
                (SELECT COUNT(*) FROM bincards WHERE itemId = ?) AS bcCount,
                (SELECT COUNT(*) FROM salesitem WHERE ItemId = ?) AS saleCount,
                (SELECT COUNT(*) FROM purchaseitem WHERE ItemId = ?) AS purCount,
                (SELECT COUNT(*) FROM beginning_balances WHERE itemId = ?) AS begCount
        `, [itemId, itemId, itemId, itemId]);

        if ((hist?.bcCount || 0) > 0 || (hist?.saleCount || 0) > 0 || (hist?.purCount || 0) > 0 || (hist?.begCount || 0) > 0) {
            await connection.rollback();
            return res.status(409).json({ error: 'Cannot delete item because it has existing Bincard, sales, purchase, or opening stock history.' });
        }

        await connection.query('DELETE FROM quantities WHERE itemsId = ?', [itemId]);
        await connection.query('DELETE FROM warehouse_stock WHERE itemId = ?', [itemId]);
        await connection.query('DELETE FROM items WHERE id = ?', [itemId]);

        await connection.commit();
        res.json({ message: 'Item deleted successfully' });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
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
            SELECT q.*,
                i.description as itemDesc,
                i.lowStockAlertQuantity,
                i.isService,
                c.name as categoryName,
                cd.name as codeName,
                u.name as unitName
            FROM quantities q
            LEFT JOIN items i ON q.itemsId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN codes cd ON i.codeId = cd.id
            LEFT JOIN units u ON i.unitId = u.unitId
            WHERE i.isService IS NULL OR i.isService = 0
            ORDER BY i.description ASC
        `);

        const [wsRows] = await db.query(`
            SELECT ws.itemId, ws.warehouseId, ws.onHand, w.name as warehouseName
            FROM warehouse_stock ws
            LEFT JOIN warehouses w ON ws.warehouseId = w.id
        `);

        const wsByItem = new Map();
        for (const ws of wsRows) {
            if (!wsByItem.has(ws.itemId)) wsByItem.set(ws.itemId, {});
            wsByItem.get(ws.itemId)[ws.warehouseId] = parseFloat(ws.onHand || 0);
        }

        const enriched = rows.map(r => ({
            ...r,
            warehouseStock: wsByItem.get(r.itemsId) || {}
        }));

        res.json(enriched);
    } catch (e) { res.status(500).json({ error: e.message }); }
};
exports.createQuantity = async (req, res) => {
    return res.status(403).json({ error: 'Direct quantity creation is disabled. Use Beginning Balances, Adjustments, or Bincard transactions.' });
};
exports.updateQuantity = async (req, res) => {
    return res.status(403).json({ error: 'Direct quantity edits are disabled. Use Stock Adjustments or Warehouse Transfers so all stock changes are audited.' });
};
exports.deleteQuantity = async (req, res) => {
    return res.status(403).json({ error: 'Direct quantity deletion is disabled.' });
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
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [missing] = await connection.query(`
            SELECT bb.id, bb.itemId, bb.quantity, bb.warehouseId, bb.date, i.isService
            FROM beginning_balances bb
            LEFT JOIN items i ON bb.itemId = i.id
            LEFT JOIN bincards b ON b.referenceId = bb.id
            WHERE b.id IS NULL AND (i.isService IS NULL OR i.isService = 0) AND bb.quantity > 0
            FOR UPDATE
        `);

        const [whRows] = await connection.query('SELECT id FROM warehouses LIMIT 1');
        const defaultWhId = whRows.length > 0 ? whRows[0].id : 1;

        let count = 0;
        for (const row of missing) {
            const whId = row.warehouseId || defaultWhId;
            const qty = parseFloat(row.quantity || 0);
            if (qty <= 0) continue;

            // Double-check inside lock
            const [bcCheck] = await connection.query('SELECT id FROM bincards WHERE referenceId = ? LIMIT 1', [row.id]);
            if (bcCheck.length > 0) continue;

            await connection.query(`
                INSERT INTO warehouse_stock (itemId, warehouseId, onHand)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE onHand = onHand + ?
            `, [row.itemId, whId, qty, qty]);

            await connection.query(
                'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, date) VALUES (?, ?, ?, ?, 0, ?)',
                [row.itemId, whId, row.id, qty, row.date || new Date()]
            );
            count++;
        }

        await connection.commit();
        res.json({ message: `Successfully synced ${count} beginning balances to warehouse stock and bincards`, syncedCount: count });
    } catch (e) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: e.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getBeginBalances = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT bb.*, i.description as itemDesc, w.name as warehouseName 
            FROM beginning_balances bb 
            LEFT JOIN items i ON bb.itemId = i.id 
            LEFT JOIN warehouses w ON bb.warehouseId = w.id
            ORDER BY bb.date DESC, bb.id DESC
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

        const nextId = await nextAtomicId(connection, 'beginning_balances', 'BEG-');
        const parsedQty = parseFloat(quantity || 0);

        let targetWh = warehouseId || null;
        if (!targetWh) {
            const [defWh] = await connection.query('SELECT id FROM warehouses LIMIT 1');
            if (defWh.length > 0) targetWh = defWh[0].id;
        }

        // 1. Insert into beginning_balances
        await connection.query('INSERT INTO beginning_balances (id, itemId, quantity, warehouseId) VALUES (?, ?, ?, ?)', 
        [nextId, itemId || null, parsedQty, targetWh]); 

        const nextTId = await nextAtomicId(connection, 'transactions', 'TRA-');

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
            await connection.query('DELETE FROM transactions WHERE tranIDs = ?', [req.params.id]);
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
        const parsedQty = parseFloat(quantity);
        if (!itemId || !fromId || !toId) {
            return res.status(400).json({ error: 'Item, source warehouse, and destination warehouse are required.' });
        }
        if (String(fromId) === String(toId)) {
            return res.status(400).json({ error: 'Source and destination warehouses cannot be the same.' });
        }
        if (isNaN(parsedQty) || parsedQty <= 0) {
            return res.status(400).json({ error: 'Transfer quantity must be greater than zero.' });
        }

        const transferDate = date ? new Date(date) : new Date();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [stockRows] = await connection.query(
            'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ? FOR UPDATE',
            [itemId, fromId]
        );
        const currentStock = stockRows.length > 0 ? parseFloat(stockRows[0].onHand) : 0;
        if (currentStock < parsedQty) {
            const [whInfo] = await connection.query('SELECT name FROM warehouses WHERE id = ?', [fromId]);
            const whName = whInfo.length > 0 ? whInfo[0].name : fromId;
            await connection.rollback();
            return res.status(400).json({ error: `Insufficient stock in source warehouse "${whName}" for item ${itemId}. Available: ${currentStock}, Requested: ${parsedQty}` });
        }

        const nextId = await nextAtomicId(connection, 'warehouse_transfers', 'WTR-');

        await connection.query('INSERT INTO warehouse_transfers (id, date, itemId, fromId, toId, quantity, userId) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [nextId, transferDate, itemId, fromId, toId, parsedQty, userId || req.user?.id || null]);

        // Bincard record (Out from Source) with explicit date
        await connection.query(
            'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId, date) VALUES (?, ?, ?, 0, ?, ?, ?)',
            [itemId, fromId, nextId, parsedQty, userId || req.user?.id || null, transferDate]
        );
        // Bincard record (In to Destination) with explicit date
        await connection.query(
            'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId, date) VALUES (?, ?, ?, ?, 0, ?, ?)',
            [itemId, toId, nextId, parsedQty, userId || req.user?.id || null, transferDate]
        );

        // Update warehouse_stock
        await connection.query(
            'UPDATE warehouse_stock SET onHand = onHand - ? WHERE itemId = ? AND warehouseId = ?',
            [parsedQty, itemId, fromId]
        );
        await connection.query(`
            INSERT INTO warehouse_stock (itemId, warehouseId, onHand)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE onHand = onHand + ?
        `, [itemId, toId, parsedQty, parsedQty]);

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
        const parsedQty = parseFloat(quantity);
        if (!itemId || !warehouseId || !adjustmentType) {
            return res.status(400).json({ error: 'Item, warehouse, and adjustment type are required.' });
        }
        if (isNaN(parsedQty) || parsedQty <= 0) {
            return res.status(400).json({ error: 'Adjustment quantity must be greater than zero.' });
        }

        const finalDate = date || adjustmentDate || new Date();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [stockRows] = await connection.query(
            'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ? FOR UPDATE',
            [itemId, warehouseId]
        );
        const [qRows] = await connection.query(
            'SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE',
            [itemId]
        );

        if (adjustmentType === 'Decrease') {
            const currentStock = stockRows.length > 0 ? parseFloat(stockRows[0].onHand || 0) : 0;
            if (currentStock < parsedQty) {
                const [whInfo] = await connection.query('SELECT name FROM warehouses WHERE id = ?', [warehouseId]);
                const whName = whInfo.length > 0 ? whInfo[0].name : warehouseId;
                await connection.rollback();
                return res.status(400).json({ error: `Cannot decrease stock below zero in warehouse "${whName}". On Hand: ${currentStock}, Requested: ${parsedQty}` });
            }
            const currentAvail = qRows.length > 0 ? parseFloat(qRows[0].available || 0) : 0;
            if (currentAvail < parsedQty) {
                await connection.rollback();
                return res.status(400).json({ error: `Cannot decrease stock below committed orders. Available (uncommitted): ${currentAvail}, Requested Decrease: ${parsedQty}` });
            }
        }

        const nextId = await nextAtomicId(connection, 'adjustments', 'ADJ-');
        const actorId = userId || req.user?.id || null;

        await connection.query(
            'INSERT INTO adjustments (id, date, itemId, warehouseId, adjustmentType, quantity, reason, userId) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [nextId, finalDate, itemId, warehouseId, adjustmentType, parsedQty, reason || null, actorId]
        );

        const qIn = adjustmentType === 'Increase' ? parsedQty : 0;
        const qOut = adjustmentType === 'Decrease' ? parsedQty : 0;
        await connection.query(
            'INSERT INTO bincards (itemId, warehouseId, referenceId, quantityIn, quantityOut, userId, date) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [itemId, warehouseId, nextId, qIn, qOut, actorId, finalDate]
        );

        const change = adjustmentType === 'Increase' ? parsedQty : -parsedQty;
        await connection.query(`
            INSERT INTO warehouse_stock (itemId, warehouseId, onHand)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE onHand = onHand + ?
        `, [itemId, warehouseId, change, change]);

        if (qRows.length > 0) {
            const newOnHand = parseFloat(qRows[0].onHand || 0) + change;
            const newAvailable = parseFloat(qRows[0].available || 0) + change;
            await connection.query('UPDATE quantities SET onHand = ?, available = ? WHERE id = ?', [newOnHand, newAvailable, qRows[0].id]);
        } else {
            await connection.query('INSERT INTO quantities (itemsId, onHand, available, committed) VALUES (?, ?, ?, 0)', [itemId, change, change]);
        }

        const nextTId = await nextAtomicId(connection, 'transactions', 'TRA-');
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

        // 1. Verify Status with FOR UPDATE lock
        if (type === 'Production') {
            const [rows] = await connection.query('SELECT status FROM production_orders WHERE id = ? FOR UPDATE', [id]);
            if (rows.length === 0) throw new Error('Production order not found');
            if (rows[0].status !== 'Requested') throw new Error(`Production order is already ${rows[0].status}`);
        } else if (type === 'Finished Product') {
            const [rows] = await connection.query('SELECT status, targetItemId, producedQty FROM production_orders WHERE id = ? FOR UPDATE', [id]);
            if (rows.length === 0) throw new Error('Production order not found');
            if (rows[0].status !== 'Finished') throw new Error(`Production order is currently '${rows[0].status}'. It must be submitted as 'Finished' by the production department first.`);
        } else {
            const table = type === 'Purchase' ? 'purchase' : 'delivery';
            const [rows] = await connection.query(`SELECT status FROM ${table} WHERE ID = ? FOR UPDATE`, [id]);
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
                    'SELECT onHand FROM warehouse_stock WHERE itemId = ? AND warehouseId = ? FOR UPDATE',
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

            // Global stock (locked)
            const [qRows] = await connection.query('SELECT id, onHand, available, committed FROM quantities WHERE itemsId = ? FOR UPDATE', [itemId]);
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
            await connection.query("UPDATE purchase SET status = 'Processed' WHERE ID = ?", [id]);
        } else if (type === 'Delivery') {
            await connection.query("UPDATE delivery SET status = 'Processed' WHERE ID = ?", [id]);
        } else if (type === 'Production') {
            await connection.query("UPDATE production_orders SET status = 'In Progress' WHERE id = ?", [id]);
        } else if (type === 'Finished Product') {
            await connection.query(`
                UPDATE production_orders 
                SET status = 'Completed', producedQty = ?, targetWarehouseId = ?
                WHERE id = ?
            `, [totalProducedYield, targetWhForFinished, id]);
        }

        // 4. Record unified transaction
        const nextTId = await nextAtomicId(connection, 'transactions', 'TRA-');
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
