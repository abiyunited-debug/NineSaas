const db = require('../config/db');
const {
    calculateLeaveDuration,
    computeAnnualLeaveEntitlement,
    computeSickLeavePaySplit
} = require('../helpers/ethiopianLeave');

async function getHolidaySet() {
    const [rows] = await db.query('SELECT holidayDate FROM public_holidays');
    const set = new Set();
    rows.forEach(r => {
        if (r.holidayDate) {
            const d = r.holidayDate instanceof Date ? r.holidayDate.toISOString().slice(0, 10) : String(r.holidayDate).slice(0, 10);
            set.add(d);
        }
    });
    return set;
}

// ─── LEAVE TYPES (EDITABLE ETHIOPIAN LABOR LAW RULES) ───────────────────────
exports.getLeaveTypes = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM leave_types ORDER BY id ASC');
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createLeaveType = async (req, res) => {
    try {
        const b = req.body;
        if (!b.code || !b.name) return res.status(400).json({ message: 'Leave code and name are required' });
        const [result] = await db.query(
            `INSERT INTO leave_types (
                code, name, nameAm, defaultDays, accrualPerTwoYears, maxCarryOverYears,
                payPercent, sickFullPayDays, sickHalfPayDays, sickUnpaidDays,
                countsWorkingDaysOnly, requiresMedicalCert, genderRestriction, lawReference, description, isActive
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                b.code.trim().toUpperCase(),
                b.name.trim(),
                b.nameAm || null,
                Number(b.defaultDays) || 0,
                Number(b.accrualPerTwoYears) || 0,
                Number(b.maxCarryOverYears) || 0,
                Number(b.payPercent ?? 100),
                Number(b.sickFullPayDays) || 0,
                Number(b.sickHalfPayDays) || 0,
                Number(b.sickUnpaidDays) || 0,
                b.countsWorkingDaysOnly !== false ? 1 : 0,
                b.requiresMedicalCert ? 1 : 0,
                b.genderRestriction || 'All',
                b.lawReference || null,
                b.description || null,
                b.isActive !== false ? 1 : 0
            ]
        );
        res.status(201).json({ id: result.insertId, message: 'Leave type created' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateLeaveType = async (req, res) => {
    try {
        const b = req.body;
        await db.query(
            `UPDATE leave_types SET
                name=?, nameAm=?, defaultDays=?, accrualPerTwoYears=?, maxCarryOverYears=?,
                payPercent=?, sickFullPayDays=?, sickHalfPayDays=?, sickUnpaidDays=?,
                countsWorkingDaysOnly=?, requiresMedicalCert=?, genderRestriction=?, lawReference=?, description=?, isActive=?
             WHERE id=?`,
            [
                b.name.trim(),
                b.nameAm || null,
                Number(b.defaultDays) || 0,
                Number(b.accrualPerTwoYears) || 0,
                Number(b.maxCarryOverYears) || 0,
                Number(b.payPercent ?? 100),
                Number(b.sickFullPayDays) || 0,
                Number(b.sickHalfPayDays) || 0,
                Number(b.sickUnpaidDays) || 0,
                b.countsWorkingDaysOnly !== false ? 1 : 0,
                b.requiresMedicalCert ? 1 : 0,
                b.genderRestriction || 'All',
                b.lawReference || null,
                b.description || null,
                b.isActive !== false ? 1 : 0,
                req.params.id
            ]
        );
        res.json({ message: 'Leave type updated' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── LEAVE BALANCES (ETHIOPIAN PROCLAMATION 1156/2019) ──────────────────────
exports.getLeaveBalances = async (req, res) => {
    try {
        const year = Number(req.query.year) || new Date().getFullYear();

        const [employees] = await db.query(`
            SELECT e.id, e.employeeCode, e.firstName, e.lastName, e.fullNameAm, e.gender, e.hireDate, e.status,
                   d.name as departmentName
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            WHERE e.status != 'Terminated'
            ORDER BY e.firstName ASC
        `);

        const [leaveTypes] = await db.query('SELECT * FROM leave_types');
        const annualType = leaveTypes.find(l => l.code === 'ANNUAL') || { defaultDays: 16, accrualPerTwoYears: 1 };
        const sickType = leaveTypes.find(l => l.code === 'SICK') || { sickFullPayDays: 30, sickHalfPayDays: 60, sickUnpaidDays: 90 };

        const [requests] = await db.query(`
            SELECT lr.employeeId, lr.status, lr.workingDays, lr.paidDays100, lr.paidDays50, lr.unpaidDays, lt.code
            FROM leave_requests lr
            JOIN leave_types lt ON lr.leaveTypeId = lt.id
            WHERE lr.fiscalYear = ? AND lr.status IN ('Approved', 'Pending')
        `, [year]);

        const balances = employees.map(emp => {
            const annualInfo = computeAnnualLeaveEntitlement(emp.hireDate, annualType);
            const empReqs = requests.filter(r => r.employeeId === emp.id);

            const annualTaken = empReqs
                .filter(r => r.code === 'ANNUAL' && r.status === 'Approved')
                .reduce((s, r) => s + Number(r.workingDays || 0), 0);
            const annualPending = empReqs
                .filter(r => r.code === 'ANNUAL' && r.status === 'Pending')
                .reduce((s, r) => s + Number(r.workingDays || 0), 0);

            const sickTaken = empReqs
                .filter(r => r.code === 'SICK' && r.status === 'Approved')
                .reduce((s, r) => s + Number(r.workingDays || 0), 0);
            const otherTaken = empReqs
                .filter(r => r.code !== 'ANNUAL' && r.code !== 'SICK' && r.status === 'Approved')
                .reduce((s, r) => s + Number(r.workingDays || 0), 0);

            return {
                employeeId: emp.id,
                employeeCode: emp.employeeCode,
                employeeName: `${emp.firstName} ${emp.lastName}`,
                fullNameAm: emp.fullNameAm,
                departmentName: emp.departmentName || '-',
                hireDate: emp.hireDate,
                yearsOfService: annualInfo.yearsOfService,
                annualEntitled: annualInfo.entitledDays,
                annualTaken,
                annualPending,
                annualRemaining: Math.max(0, annualInfo.entitledDays - annualTaken),
                sickTaken,
                sickMaxStatutory: (sickType.sickFullPayDays || 30) + (sickType.sickHalfPayDays || 60) + (sickType.sickUnpaidDays || 90),
                otherTaken,
                fiscalYear: year
            };
        });

        res.json({ fiscalYear: year, balances });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── LEAVE REQUESTS & APPROVAL WORKFLOW ─────────────────────────────────────
exports.getLeaveRequests = async (req, res) => {
    try {
        const { status, employeeId, year } = req.query;
        let sql = `
            SELECT lr.*,
                   e.employeeCode, e.firstName, e.lastName, e.fullNameAm, e.gender,
                   d.name as departmentName,
                   lt.code as leaveCode, lt.name as leaveTypeName, lt.nameAm as leaveTypeNameAm,
                   lt.payPercent, lt.lawReference
            FROM leave_requests lr
            JOIN employees e ON lr.employeeId = e.id
            LEFT JOIN departments d ON e.departmentId = d.id
            JOIN leave_types lt ON lr.leaveTypeId = lt.id
            WHERE 1=1
        `;
        const params = [];
        if (status && status !== 'All') {
            sql += ' AND lr.status = ?';
            params.push(status);
        }
        if (employeeId) {
            sql += ' AND lr.employeeId = ?';
            params.push(Number(employeeId));
        }
        if (year) {
            sql += ' AND lr.fiscalYear = ?';
            params.push(Number(year));
        }
        sql += ' ORDER BY lr.id DESC';
        const [rows] = await db.query(sql, params);
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.previewLeaveCalculation = async (req, res) => {
    try {
        const { employeeId, leaveTypeId, startDate, endDate } = req.body;
        if (!employeeId || !leaveTypeId || !startDate || !endDate) {
            return res.status(400).json({ message: 'Employee, leave type, start date, and end date are required' });
        }

        const [[emp]] = await db.query(`
            SELECT e.*, s.workingDays as shiftWorkingDays
            FROM employees e
            LEFT JOIN shifts s ON e.shiftId = s.id
            WHERE e.id = ?
        `, [employeeId]);
        const [[lt]] = await db.query('SELECT * FROM leave_types WHERE id = ?', [leaveTypeId]);
        if (!emp || !lt) return res.status(404).json({ message: 'Employee or Leave Type not found' });

        const holidaySet = await getHolidaySet();
        const duration = calculateLeaveDuration(startDate, endDate, {
            workingDaysStr: emp.shiftWorkingDays || '1,2,3,4,5,6',
            holidaySet,
            countsWorkingDaysOnly: Boolean(lt.countsWorkingDaysOnly)
        });

        let paidDays100 = 0;
        let paidDays50 = 0;
        let unpaidDays = 0;
        let warning = '';

        const fiscalYear = new Date(startDate).getFullYear();

        if (lt.code === 'SICK') {
            const [[usedRow]] = await db.query(`
                SELECT COALESCE(SUM(workingDays), 0) as used
                FROM leave_requests
                WHERE employeeId = ? AND leaveTypeId = ? AND status = 'Approved'
                  AND startDate >= DATE_SUB(?, INTERVAL 12 MONTH)
            `, [employeeId, leaveTypeId, startDate]);
            const split = computeSickLeavePaySplit(Number(usedRow?.used || 0), duration.workingDays, lt);
            paidDays100 = split.paidDays100;
            paidDays50 = split.paidDays50;
            unpaidDays = split.unpaidDays;
            if (split.exceedsStatutoryMax) {
                warning = `Exceeds statutory 6-month (${split.statutoryMax} days) sick leave cap in 12 months.`;
            }
        } else if (Number(lt.payPercent) >= 100) {
            paidDays100 = duration.workingDays;
        } else if (Number(lt.payPercent) === 50) {
            paidDays50 = duration.workingDays;
        } else {
            unpaidDays = duration.workingDays;
        }

        if (lt.code === 'ANNUAL') {
            const ent = computeAnnualLeaveEntitlement(emp.hireDate, lt);
            const [[usedRow]] = await db.query(`
                SELECT COALESCE(SUM(workingDays), 0) as used
                FROM leave_requests
                WHERE employeeId = ? AND leaveTypeId = ? AND fiscalYear = ? AND status = 'Approved'
            `, [employeeId, leaveTypeId, fiscalYear]);
            const remaining = Math.max(0, ent.entitledDays - Number(usedRow?.used || 0));
            if (duration.workingDays > remaining) {
                warning = `Requested ${duration.workingDays} working day(s) exceeds remaining Annual Leave balance (${remaining} days remaining of ${ent.entitledDays}).`;
            }
        }

        if (lt.genderRestriction !== 'All' && emp.gender !== lt.genderRestriction) {
            warning = `${lt.name} is restricted to ${lt.genderRestriction} employees under Ethiopian Labor Law.`;
        }

        res.json({
            calendarDays: duration.calendarDays,
            workingDays: duration.workingDays,
            paidDays100,
            paidDays50,
            unpaidDays,
            warning
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.createLeaveRequest = async (req, res) => {
    try {
        const { employeeId, leaveTypeId, startDate, endDate, reason, documentRef, autoApprove = false } = req.body;
        if (!employeeId || !leaveTypeId || !startDate || !endDate) {
            return res.status(400).json({ message: 'Employee, leave type, start date, and end date are required.' });
        }

        const [[emp]] = await db.query(`
            SELECT e.*, s.workingDays as shiftWorkingDays
            FROM employees e
            LEFT JOIN shifts s ON e.shiftId = s.id
            WHERE e.id = ?
        `, [employeeId]);
        const [[lt]] = await db.query('SELECT * FROM leave_types WHERE id = ?', [leaveTypeId]);
        if (!emp || !lt) return res.status(404).json({ message: 'Employee or Leave Type not found' });

        const holidaySet = await getHolidaySet();
        const duration = calculateLeaveDuration(startDate, endDate, {
            workingDaysStr: emp.shiftWorkingDays || '1,2,3,4,5,6',
            holidaySet,
            countsWorkingDaysOnly: Boolean(lt.countsWorkingDaysOnly)
        });

        if (duration.calendarDays <= 0) {
            return res.status(400).json({ message: 'End Date must be on or after Start Date.' });
        }

        let paidDays100 = 0, paidDays50 = 0, unpaidDays = 0;
        if (lt.code === 'SICK') {
            const [[usedRow]] = await db.query(`
                SELECT COALESCE(SUM(workingDays), 0) as used
                FROM leave_requests
                WHERE employeeId = ? AND leaveTypeId = ? AND status = 'Approved'
                  AND startDate >= DATE_SUB(?, INTERVAL 12 MONTH)
            `, [employeeId, leaveTypeId, startDate]);
            const split = computeSickLeavePaySplit(Number(usedRow?.used || 0), duration.workingDays, lt);
            paidDays100 = split.paidDays100;
            paidDays50 = split.paidDays50;
            unpaidDays = split.unpaidDays;
        } else if (Number(lt.payPercent) >= 100) {
            paidDays100 = duration.workingDays;
        } else if (Number(lt.payPercent) === 50) {
            paidDays50 = duration.workingDays;
        } else {
            unpaidDays = duration.workingDays;
        }

        const fiscalYear = new Date(startDate).getFullYear();
        const status = autoApprove ? 'Approved' : 'Pending';
        const approver = autoApprove ? (req.user?.username || 'admin') : null;

        const [result] = await db.query(`
            INSERT INTO leave_requests (
                employeeId, leaveTypeId, fiscalYear, startDate, endDate,
                calendarDays, workingDays, paidDays100, paidDays50, unpaidDays,
                reason, documentRef, status, approvedBy, approvedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            employeeId, leaveTypeId, fiscalYear,
            String(startDate).slice(0, 10), String(endDate).slice(0, 10),
            duration.calendarDays, duration.workingDays,
            paidDays100, paidDays50, unpaidDays,
            reason || null, documentRef || null,
            status, approver, autoApprove ? new Date() : null
        ]);

        if (autoApprove) {
            await syncApprovedLeaveToAttendance(employeeId, lt.name, duration.dates);
        }

        res.status(201).json({ id: result.insertId, status, message: `Leave request ${autoApprove ? 'created and approved' : 'submitted'}!` });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

async function syncApprovedLeaveToAttendance(employeeId, leaveTypeName, datesList) {
    for (const d of datesList) {
        if (!d.isWorkDay) continue;
        await db.query(`
            INSERT INTO attendance_logs (employeeId, attendanceDate, status, source, notes)
            VALUES (?, ?, 'On Leave', 'Leave Approval', ?)
            ON DUPLICATE KEY UPDATE status = 'On Leave', notes = VALUES(notes)
        `, [employeeId, d.iso, `Approved: ${leaveTypeName}`]);
    }
}

exports.updateLeaveStatus = async (req, res) => {
    try {
        const { status, rejectionReason = null } = req.body;
        if (!['Approved', 'Rejected', 'Cancelled'].includes(status)) {
            return res.status(400).json({ message: 'Invalid status' });
        }

        const [[lr]] = await db.query(`
            SELECT lr.*, lt.name as leaveTypeName, lt.countsWorkingDaysOnly, s.workingDays as shiftWorkingDays
            FROM leave_requests lr
            JOIN leave_types lt ON lr.leaveTypeId = lt.id
            JOIN employees e ON lr.employeeId = e.id
            LEFT JOIN shifts s ON e.shiftId = s.id
            WHERE lr.id = ?
        `, [req.params.id]);
        if (!lr) return res.status(404).json({ message: 'Leave request not found' });

        await db.query(
            'UPDATE leave_requests SET status=?, approvedBy=?, approvedAt=NOW(), rejectionReason=? WHERE id=?',
            [status, req.user?.username || 'admin', rejectionReason, req.params.id]
        );

        if (status === 'Approved') {
            const holidaySet = await getHolidaySet();
            const duration = calculateLeaveDuration(lr.startDate, lr.endDate, {
                workingDaysStr: lr.shiftWorkingDays || '1,2,3,4,5,6',
                holidaySet,
                countsWorkingDaysOnly: Boolean(lr.countsWorkingDaysOnly)
            });
            await syncApprovedLeaveToAttendance(lr.employeeId, lr.leaveTypeName, duration.dates);
        }

        res.json({ message: `Leave request marked as ${status}` });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteLeaveRequest = async (req, res) => {
    try {
        await db.query('DELETE FROM leave_requests WHERE id = ?', [req.params.id]);
        res.json({ message: 'Leave request deleted' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
