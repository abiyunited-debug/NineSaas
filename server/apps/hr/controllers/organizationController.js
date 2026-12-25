const db = require('../config/db');

// ─── DEPARTMENTS ────────────────────────────────────────────────────────────
exports.getDepartments = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT d.*, COUNT(e.id) as employeeCount
            FROM departments d
            LEFT JOIN employees e ON e.departmentId = d.id AND e.status != 'Terminated'
            GROUP BY d.id
            ORDER BY d.name ASC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createDepartment = async (req, res) => {
    try {
        const { name, code, description } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ message: 'Department name is required' });
        const [result] = await db.query(
            'INSERT INTO departments (name, code, description) VALUES (?, ?, ?)',
            [name.trim(), code ? code.trim().toUpperCase() : null, description || null]
        );
        res.status(201).json({ id: result.insertId, message: 'Department created' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateDepartment = async (req, res) => {
    try {
        const { name, code, description } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ message: 'Department name is required' });
        await db.query(
            'UPDATE departments SET name=?, code=?, description=? WHERE id=?',
            [name.trim(), code ? code.trim().toUpperCase() : null, description || null, req.params.id]
        );
        res.json({ message: 'Department updated' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteDepartment = async (req, res) => {
    try {
        const [[cnt]] = await db.query('SELECT COUNT(*) as c FROM employees WHERE departmentId = ?', [req.params.id]);
        if (cnt.c > 0) return res.status(400).json({ message: `Cannot delete department with ${cnt.c} assigned employee(s).` });
        await db.query('DELETE FROM departments WHERE id = ?', [req.params.id]);
        res.json({ message: 'Department deleted' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── POSITIONS ──────────────────────────────────────────────────────────────
exports.getPositions = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT p.*, d.name as departmentName, COUNT(e.id) as employeeCount
            FROM positions p
            LEFT JOIN departments d ON p.departmentId = d.id
            LEFT JOIN employees e ON e.positionId = p.id AND e.status != 'Terminated'
            GROUP BY p.id
            ORDER BY p.title ASC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createPosition = async (req, res) => {
    try {
        const { title, departmentId, description } = req.body;
        if (!title || !title.trim()) return res.status(400).json({ message: 'Position title is required' });
        const [result] = await db.query(
            'INSERT INTO positions (title, departmentId, description) VALUES (?, ?, ?)',
            [title.trim(), departmentId || null, description || null]
        );
        res.status(201).json({ id: result.insertId, message: 'Position created' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updatePosition = async (req, res) => {
    try {
        const { title, departmentId, description } = req.body;
        if (!title || !title.trim()) return res.status(400).json({ message: 'Position title is required' });
        await db.query(
            'UPDATE positions SET title=?, departmentId=?, description=? WHERE id=?',
            [title.trim(), departmentId || null, description || null, req.params.id]
        );
        res.json({ message: 'Position updated' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deletePosition = async (req, res) => {
    try {
        await db.query('UPDATE employees SET positionId = NULL WHERE positionId = ?', [req.params.id]);
        await db.query('DELETE FROM positions WHERE id = ?', [req.params.id]);
        res.json({ message: 'Position deleted' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── SHIFTS & BULK EMPLOYEE ASSIGNMENT ──────────────────────────────────────
exports.getShifts = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT s.*, COUNT(e.id) as employeeCount
            FROM shifts s
            LEFT JOIN employees e ON e.shiftId = s.id AND e.status != 'Terminated'
            GROUP BY s.id
            ORDER BY s.id ASC
        `);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createShift = async (req, res) => {
    try {
        const {
            name, startTime = '08:30', endTime = '17:30',
            trackLunch = 1, lunchOutTime = '12:30', lunchInTime = '13:30',
            breakMinutes = 60, graceMinutes = 15,
            workingDays = '1,2,3,4,5,6', saturdayHalfDay = 0, saturdayEndTime = null,
            isNightShift = 0, isOvernight = 0, description = null
        } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ message: 'Shift name is required' });

        const workingDaysStr = Array.isArray(workingDays) ? workingDays.join(',') : String(workingDays || '1,2,3,4,5,6');
        const autoOvernight = isOvernight || (startTime > endTime ? 1 : 0);

        const [result] = await db.query(
            `INSERT INTO shifts (name, startTime, endTime, trackLunch, lunchOutTime, lunchInTime, breakMinutes, graceMinutes, workingDays, saturdayHalfDay, saturdayEndTime, isNightShift, isOvernight, description)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                name.trim(), startTime, endTime,
                trackLunch ? 1 : 0, trackLunch ? (lunchOutTime || '12:30') : null, trackLunch ? (lunchInTime || '13:30') : null,
                Number(breakMinutes) || 0, Number(graceMinutes) || 0, workingDaysStr,
                saturdayHalfDay ? 1 : 0, saturdayHalfDay ? (saturdayEndTime || '12:30') : null,
                isNightShift ? 1 : 0, autoOvernight ? 1 : 0, description
            ]
        );
        res.status(201).json({ id: result.insertId, message: 'Shift created successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateShift = async (req, res) => {
    try {
        const {
            name, startTime = '08:30', endTime = '17:30',
            trackLunch = 1, lunchOutTime = '12:30', lunchInTime = '13:30',
            breakMinutes = 60, graceMinutes = 15,
            workingDays = '1,2,3,4,5,6', saturdayHalfDay = 0, saturdayEndTime = null,
            isNightShift = 0, isOvernight = 0, description = null
        } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ message: 'Shift name is required' });

        const workingDaysStr = Array.isArray(workingDays) ? workingDays.join(',') : String(workingDays || '1,2,3,4,5,6');
        const autoOvernight = isOvernight || (startTime > endTime ? 1 : 0);

        await db.query(
            `UPDATE shifts SET name=?, startTime=?, endTime=?, trackLunch=?, lunchOutTime=?, lunchInTime=?, breakMinutes=?, graceMinutes=?, workingDays=?, saturdayHalfDay=?, saturdayEndTime=?, isNightShift=?, isOvernight=?, description=? WHERE id=?`,
            [
                name.trim(), startTime, endTime,
                trackLunch ? 1 : 0, trackLunch ? (lunchOutTime || '12:30') : null, trackLunch ? (lunchInTime || '13:30') : null,
                Number(breakMinutes) || 0, Number(graceMinutes) || 0, workingDaysStr,
                saturdayHalfDay ? 1 : 0, saturdayHalfDay ? (saturdayEndTime || '12:30') : null,
                isNightShift ? 1 : 0, autoOvernight ? 1 : 0, description, req.params.id
            ]
        );
        res.json({ message: 'Shift updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteShift = async (req, res) => {
    try {
        const [[cnt]] = await db.query('SELECT COUNT(*) as c FROM employees WHERE shiftId = ?', [req.params.id]);
        if (cnt.c > 0) return res.status(400).json({ message: `Cannot delete shift assigned to ${cnt.c} employee(s). Reassign them first.` });
        await db.query('DELETE FROM shifts WHERE id = ?', [req.params.id]);
        res.json({ message: 'Shift deleted' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.assignEmployeesToShift = async (req, res) => {
    try {
        const shiftId = Number(req.params.id);
        const { employeeIds = [] } = req.body;
        if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
            return res.status(400).json({ message: 'Please select at least one employee to assign.' });
        }
        const cleanIds = employeeIds.map(Number).filter(Boolean);
        await db.query(`UPDATE employees SET shiftId = ? WHERE id IN (?)`, [shiftId, cleanIds]);
        res.json({ message: `Assigned ${cleanIds.length} employee(s) to shift successfully.` });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── ETHIOPIAN PUBLIC HOLIDAYS ──────────────────────────────────────────────
exports.getHolidays = async (req, res) => {
    try {
        const { year } = req.query;
        let sql = 'SELECT * FROM public_holidays';
        const params = [];
        if (year) {
            sql += ' WHERE YEAR(holidayDate) = ?';
            params.push(Number(year));
        }
        sql += ' ORDER BY holidayDate ASC';
        const [rows] = await db.query(sql, params);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createHoliday = async (req, res) => {
    try {
        const { name, nameAm, holidayDate, isRecurring = 0, notes = null } = req.body;
        if (!name || !holidayDate) return res.status(400).json({ message: 'Holiday name and date are required' });
        const [result] = await db.query(
            'INSERT INTO public_holidays (name, nameAm, holidayDate, isRecurring, notes) VALUES (?, ?, ?, ?, ?)',
            [name.trim(), nameAm || null, String(holidayDate).slice(0, 10), isRecurring ? 1 : 0, notes]
        );
        res.status(201).json({ id: result.insertId, message: 'Public holiday added' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteHoliday = async (req, res) => {
    try {
        await db.query('DELETE FROM public_holidays WHERE id = ?', [req.params.id]);
        res.json({ message: 'Public holiday deleted' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
