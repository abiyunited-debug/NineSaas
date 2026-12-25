const db = require('../config/db');
const { calculateProbationEndDate } = require('../helpers/ethiopianLeave');

exports.getEmployees = async (req, res) => {
    try {
        const { status, departmentId, shiftId } = req.query;
        let sql = `
            SELECT e.*,
                   d.name as departmentName,
                   p.title as positionTitle,
                   s.name as shiftName,
                   s.startTime as shiftStartTime,
                   s.endTime as shiftEndTime,
                   s.workingDays as shiftWorkingDays
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            LEFT JOIN positions p ON e.positionId = p.id
            LEFT JOIN shifts s ON e.shiftId = s.id
            WHERE 1=1
        `;
        const params = [];
        if (status && status !== 'All') {
            sql += ' AND e.status = ?';
            params.push(status);
        }
        if (departmentId) {
            sql += ' AND e.departmentId = ?';
            params.push(Number(departmentId));
        }
        if (shiftId) {
            sql += ' AND e.shiftId = ?';
            params.push(Number(shiftId));
        }
        sql += ' ORDER BY e.id DESC';
        const [rows] = await db.query(sql, params);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getNextEmployeeCode = async (req, res) => {
    try {
        const [[row]] = await db.query('SELECT MAX(id) as maxId FROM employees');
        const nextNum = (row?.maxId || 0) + 1;
        res.json({ nextCode: `EMP-${String(nextNum).padStart(3, '0')}`, nextDeviceUserId: String(nextNum) });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createEmployee = async (req, res) => {
    try {
        const b = req.body;
        if (!b.firstName || !b.lastName || !b.hireDate) {
            return res.status(400).json({ message: 'First Name, Last Name, and Hire Date are required.' });
        }

        // Auto-generate employeeCode if omitted
        let empCode = b.employeeCode ? b.employeeCode.trim() : '';
        if (!empCode) {
            const [[row]] = await db.query('SELECT MAX(id) as maxId FROM employees');
            empCode = `EMP-${String((row?.maxId || 0) + 1).padStart(3, '0')}`;
        }

        // Auto-calculate 60-working-day probation end date (Ethiopian Labor Law Art. 11)
        const [[cfg]] = await db.query('SELECT probationDays FROM settings LIMIT 1');
        let shiftWorkDays = '1,2,3,4,5,6';
        if (b.shiftId) {
            const [[sh]] = await db.query('SELECT workingDays FROM shifts WHERE id = ?', [b.shiftId]);
            if (sh?.workingDays) shiftWorkDays = sh.workingDays;
        }
        const probationEndDate = b.probationEndDate || calculateProbationEndDate(b.hireDate, cfg?.probationDays || 60, shiftWorkDays);

        const [result] = await db.query(`
            INSERT INTO employees (
                employeeCode, deviceUserId, firstName, middleName, lastName, fullNameAm,
                gender, dateOfBirth, phone, email, address,
                nationalId, tinNumber, pensionNumber, pensionExempt,
                bankName, bankAccountNo, emergencyContactName, emergencyContactPhone,
                departmentId, positionId, shiftId, employmentType, hireDate, probationEndDate, contractEndDate,
                basicSalary, transportAllowance, housingAllowance, positionAllowance,
                otherTaxableAllowance, otherNonTaxableAllowance, costSharingPercent, status, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            empCode,
            b.deviceUserId ? String(b.deviceUserId).trim() : null,
            b.firstName.trim(),
            b.middleName ? b.middleName.trim() : null,
            b.lastName.trim(),
            b.fullNameAm ? b.fullNameAm.trim() : null,
            b.gender || 'Male',
            b.dateOfBirth || null,
            b.phone || null,
            b.email || null,
            b.address || null,
            b.nationalId || null,
            b.tinNumber || null,
            b.pensionNumber || null,
            b.pensionExempt ? 1 : 0,
            b.bankName || null,
            b.bankAccountNo || null,
            b.emergencyContactName || null,
            b.emergencyContactPhone || null,
            b.departmentId || null,
            b.positionId || null,
            b.shiftId || 1,
            b.employmentType || 'Permanent',
            String(b.hireDate).slice(0, 10),
            probationEndDate ? String(probationEndDate).slice(0, 10) : null,
            b.contractEndDate ? String(b.contractEndDate).slice(0, 10) : null,
            Number(b.basicSalary) || 0,
            Number(b.transportAllowance) || 0,
            Number(b.housingAllowance) || 0,
            Number(b.positionAllowance) || 0,
            Number(b.otherTaxableAllowance) || 0,
            Number(b.otherNonTaxableAllowance) || 0,
            Number(b.costSharingPercent) || 0,
            b.status || 'Active',
            b.notes || null
        ]);

        res.status(201).json({ id: result.insertId, employeeCode: empCode, message: 'Employee registered successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateEmployee = async (req, res) => {
    try {
        const b = req.body;
        if (!b.firstName || !b.lastName || !b.hireDate) {
            return res.status(400).json({ message: 'First Name, Last Name, and Hire Date are required.' });
        }

        await db.query(`
            UPDATE employees SET
                employeeCode=?, deviceUserId=?, firstName=?, middleName=?, lastName=?, fullNameAm=?,
                gender=?, dateOfBirth=?, phone=?, email=?, address=?,
                nationalId=?, tinNumber=?, pensionNumber=?, pensionExempt=?,
                bankName=?, bankAccountNo=?, emergencyContactName=?, emergencyContactPhone=?,
                departmentId=?, positionId=?, shiftId=?, employmentType=?, hireDate=?, probationEndDate=?, contractEndDate=?,
                basicSalary=?, transportAllowance=?, housingAllowance=?, positionAllowance=?,
                otherTaxableAllowance=?, otherNonTaxableAllowance=?, costSharingPercent=?, status=?, notes=?
            WHERE id=?
        `, [
            b.employeeCode.trim(),
            b.deviceUserId ? String(b.deviceUserId).trim() : null,
            b.firstName.trim(),
            b.middleName ? b.middleName.trim() : null,
            b.lastName.trim(),
            b.fullNameAm ? b.fullNameAm.trim() : null,
            b.gender || 'Male',
            b.dateOfBirth ? String(b.dateOfBirth).slice(0, 10) : null,
            b.phone || null,
            b.email || null,
            b.address || null,
            b.nationalId || null,
            b.tinNumber || null,
            b.pensionNumber || null,
            b.pensionExempt ? 1 : 0,
            b.bankName || null,
            b.bankAccountNo || null,
            b.emergencyContactName || null,
            b.emergencyContactPhone || null,
            b.departmentId || null,
            b.positionId || null,
            b.shiftId || null,
            b.employmentType || 'Permanent',
            String(b.hireDate).slice(0, 10),
            b.probationEndDate ? String(b.probationEndDate).slice(0, 10) : null,
            b.contractEndDate ? String(b.contractEndDate).slice(0, 10) : null,
            Number(b.basicSalary) || 0,
            Number(b.transportAllowance) || 0,
            Number(b.housingAllowance) || 0,
            Number(b.positionAllowance) || 0,
            Number(b.otherTaxableAllowance) || 0,
            Number(b.otherNonTaxableAllowance) || 0,
            Number(b.costSharingPercent) || 0,
            b.status || 'Active',
            b.notes || null,
            req.params.id
        ]);

        res.json({ message: 'Employee updated successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteEmployee = async (req, res) => {
    try {
        await db.query('DELETE FROM employees WHERE id = ?', [req.params.id]);
        res.json({ message: 'Employee deleted successfully' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
