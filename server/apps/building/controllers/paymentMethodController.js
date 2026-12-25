const db = require('../config/db');

exports.getPaymentMethods = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM payment_methods ORDER BY id ASC');
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createPaymentMethod = async (req, res) => {
    try {
        const { bankName, accountNo } = req.body;
        if (!bankName || !accountNo) {
            return res.status(400).json({ message: 'Bank name and account number are required' });
        }
        const [result] = await db.query('INSERT INTO payment_methods (bankName, accountNo) VALUES (?, ?)', [bankName.trim(), accountNo.trim()]);
        res.status(201).json({ id: result.insertId, message: 'Payment method created successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updatePaymentMethod = async (req, res) => {
    try {
        const { bankName, accountNo } = req.body;
        if (!bankName || !accountNo) {
            return res.status(400).json({ message: 'Bank name and account number are required' });
        }
        await db.query('UPDATE payment_methods SET bankName = ?, accountNo = ? WHERE id = ?', [bankName.trim(), accountNo.trim(), req.params.id]);
        res.json({ message: 'Payment method updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deletePaymentMethod = async (req, res) => {
    try {
        await db.query('DELETE FROM payment_methods WHERE id = ?', [req.params.id]);
        res.json({ message: 'Payment method deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
