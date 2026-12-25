const pool = require('../config/db');

exports.getAllTickets = async (req, res) => {
    try {
        const query = `
            SELECT t.*, 
                   cu.firstName AS creatorFirstName, cu.lastName AS creatorLastName,
                   au.firstName AS assigneeFirstName, au.lastName AS assigneeLastName,
                   p.name as customerName
            FROM tickets t
            LEFT JOIN users cu ON t.createdBy = cu.id
            LEFT JOIN users au ON t.assignedTo = au.id
            LEFT JOIN customers p ON t.customerId = p.id
            ORDER BY t.created_at DESC
        `;
        const [rows] = await pool.query(query);
        const formatted = rows.map(r => ({
            ...r,
            creatorName: r.createdBy ? `${r.creatorFirstName} ${r.creatorLastName}` : 'System',
            assigneeName: r.assignedTo ? `${r.assigneeFirstName} ${r.assigneeLastName}` : 'Unassigned',
            customerName: r.customerName || 'N/A',
            createdAt: r.created_at,
            updatedAt: r.updated_at
        }));
        res.json(formatted);
    } catch (error) {
        console.error('Error fetching tickets:', error);
        res.status(500).json({ error: error.message });
    }
};

const { sendTelegramNotification } = require('../services/telegramService');

const { generateFormattedId } = require('../services/idService');

exports.createTicket = async (req, res) => {
    const { title, description, status, priority, assignedTo, createdBy, customerId } = req.body;
    try {
        const ticketId = await generateFormattedId('tickets', 'TIK');

        const query = `
            INSERT INTO tickets (id, title, description, status, priority, assignedTo, createdBy, customerId)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        await pool.query(query, [ticketId, title, description || '', status || 'Open', priority || 'Medium', assignedTo || null, createdBy || null, customerId || null]);
        
        // Notify via Telegram
        const notifyText = `🆕 *New ERP Ticket Created* \n\n*ID:* ${ticketId}\n*Title:* ${title}\n*Priority:* ${priority || 'Medium'}\n\nCheck the ERP for details.`;
        sendTelegramNotification(notifyText);

        res.status(201).json({ message: 'Ticket created', id: ticketId });
    } catch (error) {
        console.error('Error creating ticket:', error);
        res.status(500).json({ error: error.message });
    }
};

exports.updateTicket = async (req, res) => {
    const { id } = req.params;
    const { title, description, status, priority, assignedTo, customerId } = req.body;
    try {
        const query = `
            UPDATE tickets 
            SET title = ?, description = ?, status = ?, priority = ?, assignedTo = ?, customerId = ?
            WHERE id = ?
        `;
        await pool.query(query, [title, description || '', status, priority, assignedTo || null, customerId || null, id]);
        res.json({ message: 'Ticket updated' });
    } catch (error) {
        console.error('Error updating ticket:', error);
        res.status(500).json({ error: error.message });
    }
};

exports.deleteTicket = async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query('DELETE FROM Tickets WHERE id = ?', [id]);
        res.json({ message: 'Ticket deleted' });
    } catch (error) {
        console.error('Error deleting ticket:', error);
        res.status(500).json({ error: error.message });
    }
};
