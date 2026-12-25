const pool = require('../config/db');

exports.getAllResolutions = async (req, res) => {
    try {
        const query = `
            SELECT tr.*, t.title as ticketTitle, 
                   u.firstName, u.lastName
            FROM ticketresolutions tr
            JOIN tickets t ON tr.ticketId = t.id
            LEFT JOIN users u ON tr.technicianId = u.id
            ORDER BY tr.createdAt DESC
        `;
        const [rows] = await pool.query(query);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

exports.getResolutionById = async (req, res) => {
    try {
        const { id } = req.params;
        const [header] = await pool.query('SELECT * FROM ticketresolutions WHERE id = ?', [id]);
        if (header.length === 0) return res.status(404).json({ error: 'Not found' });
        
        const [items] = await pool.query('SELECT * FROM ticketresolutionitems WHERE resolutionId = ?', [id]);
        res.json({ ...header[0], items });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

const { generateFormattedId } = require('../services/idService');

exports.createResolution = async (req, res) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const { ticketId, technicianId, problemFound, status, items } = req.body;
        
        const resolutionId = await generateFormattedId('ticketresolutions', 'SO');

        await connection.query(
            'INSERT INTO ticketresolutions (id, ticketId, technicianId, problemFound, status) VALUES (?, ?, ?, ?, ?)',
            [resolutionId, ticketId, technicianId, problemFound, status || 'Draft']
        );

        if (items && items.length > 0) {
            for (const item of items) {
                await connection.query(
                    'INSERT INTO ticketresolutionitems (resolutionId, itemId, taskDescription, quantity) VALUES (?, ?, ?, ?)',
                    [resolutionId, item.itemId || null, item.taskDescription, item.quantity || 1]
                );
            }
        }

        // Also update ticket status if needed
        await connection.query('UPDATE tickets SET status = "In Progress" WHERE id = ?', [ticketId]);

        await connection.commit();
        res.status(201).json({ id: resolutionId, message: 'Resolution created' });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ error: error.message });
    } finally {
        connection.release();
    }
};

exports.updateResolution = async (req, res) => {
     const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const { id } = req.params;
        const { technicianId, problemFound, status, items } = req.body;
        
        await connection.query(
            'UPDATE ticketresolutions SET technicianId = ?, problemFound = ?, status = ? WHERE id = ?',
            [technicianId, problemFound, status, id]
        );

        // Simple sync: delete existing items and re-insert
        await connection.query('DELETE FROM ticketresolutionitems WHERE resolutionId = ?', [id]);
        if (items && items.length > 0) {
            for (const item of items) {
                await connection.query(
                    'INSERT INTO ticketresolutionitems (resolutionId, itemId, taskDescription, quantity) VALUES (?, ?, ?, ?)',
                    [id, item.itemId || null, item.taskDescription, item.quantity || 1]
                );
            }
        }

        // If status is completed, update the ticket status
        if (status === 'Completed') {
            const [hdr] = await connection.query('SELECT ticketId FROM ticketresolutions WHERE id = ?', [id]);
            if (hdr.length > 0) {
                await connection.query('UPDATE tickets SET status = "Completed" WHERE id = ?', [hdr[0].ticketId]);
            }
        }

        await connection.commit();
        res.json({ message: 'Resolution updated' });
    } catch (error) {
        if (connection) await connection.rollback();
        res.status(500).json({ error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.markResolutionAsSold = async (req, res) => {
    const { id } = req.params;
    const { SalesId } = req.body;
    try {
        await pool.query(
            'UPDATE ticketresolutions SET status = ?, salesId = ? WHERE id = ?',
            ['Invoiced', SalesId, id]
        );
        res.json({ message: 'Service order marked as sold' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};
