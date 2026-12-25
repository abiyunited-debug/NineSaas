const db = require('../config/db');

exports.getSettings = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
        if (rows.length === 0) {
            return res.json({
                companyName: 'ENIN INVENTORY',
                address: 'Addis Ababa, Ethiopia',
                tin: '0043431122',
                phone: '+251 911 123456',
                salesHeader: 'Tax Invoice',
                purchaseHeader: 'Purchase Order',
                orderHeader: 'Sales Order',
                proformaHeader: 'Proforma / Reservation',
                deliveryHeader: 'Delivery Note',
                document_header: null
            });
        }
        res.json(rows[0]);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateSettings = async (req, res) => {
    try {
        const { 
            companyName, address, tin, phone, 
            salesHeader, purchaseHeader, orderHeader, proformaHeader, deliveryHeader, 
            document_header, telegramBotToken, telegramChatId 
        } = req.body;
        const [rows] = await db.query('SELECT id FROM settings LIMIT 1');
        
        if (rows.length > 0) {
            await db.query(
                'UPDATE settings SET companyName=?, address=?, tin=?, phone=?, salesHeader=?, purchaseHeader=?, orderHeader=?, proformaHeader=?, deliveryHeader=?, document_header=?, telegramBotToken=?, telegramChatId=? WHERE id=?',
                [companyName, address, tin, phone, salesHeader, purchaseHeader, orderHeader, proformaHeader, deliveryHeader, document_header, telegramBotToken, telegramChatId, rows[0].id]
            );
        } else {
            await db.query(
                'INSERT INTO settings (companyName, address, tin, phone, salesHeader, purchaseHeader, orderHeader, proformaHeader, deliveryHeader, document_header, telegramBotToken, telegramChatId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [companyName, address, tin, phone, salesHeader, purchaseHeader, orderHeader, proformaHeader, deliveryHeader, document_header, telegramBotToken, telegramChatId]
            );
        }
        res.json({ message: 'Settings updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
