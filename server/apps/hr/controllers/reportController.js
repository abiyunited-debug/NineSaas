const db = require('../config/db');
const { computeAnnualLeaveEntitlement, toISODate } = require('../helpers/ethiopianLeave');
const { getDailyAttendance } = require('./attendanceController');

// 1. Daily Employee-by-Employee Attendance Report (reuses daily logic directly!)
exports.getDailyAttendanceReport = getDailyAttendance;

// 2. Attendance Summary Report (supports From-To date range, departmentId, employeeId)
exports.getMonthlyAttendanceReport = async (req, res) => {
    try {
        const { fromDate, toDate, departmentId, employeeId } = req.query;
        let start, end, month;
        if (fromDate && toDate) {
            start = String(fromDate).slice(0, 10);
            end = String(toDate).slice(0, 10);
            if (start > end) { const t = start; start = end; end = t; }
            month = start.slice(0, 7);
        } else {
            month = req.query.month || toISODate(new Date()).slice(0, 7);
            const [y, m] = month.split('-').map(Number);
            start = `${y}-${String(m).padStart(2, '0')}-01`;
            end = `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
        }

        const params = [start, end];
        let whereExtra = '';
        if (departmentId) {
            whereExtra += ' AND e.departmentId = ?';
            params.push(Number(departmentId));
        }
        if (employeeId) {
            whereExtra += ' AND e.id = ?';
            params.push(Number(employeeId));
        }

        const [rows] = await db.query(`
            SELECT e.id as employeeId, e.employeeCode, CONCAT(e.firstName, ' ', e.lastName) as employeeName,
                   e.fullNameAm, COALESCE(d.name, '-') as departmentName, COALESCE(s.name, '-') as shiftName,
                   SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 1 ELSE 0 END) as presentDays,
                   SUM(CASE WHEN a.status = 'Half Day' THEN 1 ELSE 0 END) as halfDays,
                   SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as absentDays,
                   SUM(CASE WHEN a.status = 'On Leave' THEN 1 ELSE 0 END) as onLeaveDays,
                   SUM(CASE WHEN a.punctualityStatus = 'Early' THEN 1 ELSE 0 END) as earlyDays,
                   SUM(CASE WHEN a.punctualityStatus IN ('Late', 'Late & Early Leave') OR a.status = 'Late' THEN 1 ELSE 0 END) as lateDays,
                   SUM(CASE WHEN a.punctualityStatus IN ('Early Leave', 'Late & Early Leave') THEN 1 ELSE 0 END) as earlyLeaveDays,
                   COALESCE(SUM(a.workHours), 0) as totalWorkHours,
                   COALESCE(SUM(a.lateMinutes), 0) as totalLateMinutes,
                   COALESCE(SUM(a.earlyLeaveMinutes), 0) as totalEarlyLeaveMinutes,
                   COALESCE(SUM(a.overtimeNormalHrs), 0) as otNormalHrs,
                   COALESCE(SUM(a.overtimeNightHrs), 0) as otNightHrs,
                   COALESCE(SUM(a.overtimeRestHrs), 0) as otRestHrs,
                   COALESCE(SUM(a.overtimeHolidayHrs), 0) as otHolidayHrs
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            LEFT JOIN shifts s ON e.shiftId = s.id
            LEFT JOIN attendance_logs a ON a.employeeId = e.id AND a.attendanceDate BETWEEN ? AND ?
            WHERE e.status != 'Terminated' ${whereExtra}
            GROUP BY e.id
            ORDER BY e.employeeCode ASC
        `, params);

        res.json({ month, periodStart: start, periodEnd: end, rows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// 3. ERCA Income Tax & POESSA Pension Declaration Report (supports From-To date range, departmentId, employeeId)
exports.getTaxAndPensionReport = async (req, res) => {
    try {
        const { month, fromDate, toDate, departmentId, employeeId } = req.query;
        let runs = [];
        if (fromDate && toDate) {
            let start = String(fromDate).slice(0, 10);
            let end = String(toDate).slice(0, 10);
            if (start > end) { const t = start; start = end; end = t; }
            const [r] = await db.query(
                'SELECT * FROM payroll_runs WHERE periodStart <= ? AND periodEnd >= ? ORDER BY periodStart DESC, id DESC',
                [end, start]
            );
            runs = r;
        } else if (month) {
            const [r] = await db.query('SELECT * FROM payroll_runs WHERE payrollMonth = ? ORDER BY id DESC', [month]);
            runs = r;
        } else {
            const [r] = await db.query('SELECT * FROM payroll_runs ORDER BY periodStart DESC, id DESC LIMIT 1');
            runs = r;
        }

        if (runs.length === 0) {
            return res.json({ run: null, runs: [], rows: [] });
        }

        const runIds = runs.map(r => r.id);
        const params = [...runIds];
        let whereExtra = '';
        if (departmentId) {
            whereExtra += ' AND e.departmentId = ?';
            params.push(Number(departmentId));
        }
        if (employeeId) {
            whereExtra += ' AND e.id = ?';
            params.push(Number(employeeId));
        }

        const [rows] = await db.query(`
            SELECT pi.*,
                   pr.payrollCode, pr.periodStart, pr.periodEnd,
                   e.employeeCode, CONCAT(e.firstName, ' ', e.lastName) as employeeName,
                   e.fullNameAm, e.tinNumber, e.pensionNumber, e.pensionExempt,
                   e.hireDate, e.bankName, e.bankAccountNo,
                   COALESCE(d.name, '-') as departmentName,
                   (pi.employeePension + pi.employerPension) as totalPension
            FROM payroll_items pi
            JOIN payroll_runs pr ON pi.payrollRunId = pr.id
            JOIN employees e ON pi.employeeId = e.id
            LEFT JOIN departments d ON e.departmentId = d.id
            WHERE pi.payrollRunId IN (${runIds.map(() => '?').join(',')}) ${whereExtra}
            ORDER BY pr.periodStart DESC, e.employeeCode ASC
        `, params);

        res.json({ run: runs[0], runs, rows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// 4. Leave Balance & Liability Report (Ethiopian Proclamation 1156/2019)
exports.getLeaveLiabilityReport = async (req, res) => {
    try {
        const { fromDate, toDate, departmentId, employeeId } = req.query;
        const year = Number(req.query.year) || (toDate ? Number(String(toDate).slice(0, 4)) : new Date().getFullYear());
        const [[settings]] = await db.query('SELECT workingDaysPerMonth FROM settings LIMIT 1');
        const workingDays = Number(settings?.workingDaysPerMonth) || 26;

        const [leaveTypes] = await db.query('SELECT * FROM leave_types');
        const annualType = leaveTypes.find(l => l.code === 'ANNUAL') || { defaultDays: 16, accrualPerTwoYears: 1 };

        const empParams = [];
        let empWhere = "WHERE e.status != 'Terminated'";
        if (departmentId) {
            empWhere += ' AND e.departmentId = ?';
            empParams.push(Number(departmentId));
        }
        if (employeeId) {
            empWhere += ' AND e.id = ?';
            empParams.push(Number(employeeId));
        }

        const [employees] = await db.query(`
            SELECT e.id, e.employeeCode, CONCAT(e.firstName, ' ', e.lastName) as employeeName,
                   e.hireDate, e.basicSalary, COALESCE(d.name, '-') as departmentName
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            ${empWhere}
            ORDER BY e.employeeCode ASC
        `, empParams);

        let leaveQuery = `
            SELECT lr.employeeId, lt.code, COALESCE(SUM(lr.workingDays), 0) as days
            FROM leave_requests lr
            JOIN leave_types lt ON lr.leaveTypeId = lt.id
            WHERE lr.status = 'Approved'
        `;
        const leaveParams = [];
        if (fromDate && toDate) {
            leaveQuery += ' AND lr.startDate <= ? AND lr.endDate >= ?';
            leaveParams.push(String(toDate).slice(0, 10), String(fromDate).slice(0, 10));
        } else {
            leaveQuery += ' AND lr.fiscalYear = ?';
            leaveParams.push(year);
        }
        leaveQuery += ' GROUP BY lr.employeeId, lt.code';
        const [takenRows] = await db.query(leaveQuery, leaveParams);

        const rows = employees.map(emp => {
            const ent = computeAnnualLeaveEntitlement(emp.hireDate, annualType);
            const annualTaken = Number(takenRows.find(t => t.employeeId === emp.id && t.code === 'ANNUAL')?.days || 0);
            const sickTaken = Number(takenRows.find(t => t.employeeId === emp.id && t.code === 'SICK')?.days || 0);
            const remaining = Math.max(0, ent.entitledDays - annualTaken);
            const dailyWage = Number(emp.basicSalary || 0) / workingDays;
            const leaveLiabilityETB = Math.round(remaining * dailyWage * 100) / 100;

            return {
                employeeCode: emp.employeeCode,
                employeeName: emp.employeeName,
                departmentName: emp.departmentName,
                hireDate: emp.hireDate,
                yearsOfService: ent.yearsOfService,
                annualEntitled: ent.entitledDays,
                annualTaken,
                annualRemaining: remaining,
                sickTaken,
                leaveLiabilityETB
            };
        });

        res.json({ fiscalYear: year, rows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// 5. Probation & Contract Alerts Report
exports.getAlertsReport = async (req, res) => {
    try {
        const { departmentId, employeeId } = req.query;
        const params = [];
        let extra = '';
        if (departmentId) {
            extra += ' AND e.departmentId = ?';
            params.push(Number(departmentId));
        }
        if (employeeId) {
            extra += ' AND e.id = ?';
            params.push(Number(employeeId));
        }

        const [probationAlerts] = await db.query(`
            SELECT e.id, e.employeeCode, CONCAT(e.firstName, ' ', e.lastName) as employeeName,
                   COALESCE(d.name, '-') as departmentName, e.hireDate, e.probationEndDate,
                   DATEDIFF(e.probationEndDate, CURDATE()) as daysLeft
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            WHERE e.status = 'Active' AND e.employmentType = 'Probation' AND e.probationEndDate IS NOT NULL ${extra}
            ORDER BY e.probationEndDate ASC
        `, params);

        const [contractAlerts] = await db.query(`
            SELECT e.id, e.employeeCode, CONCAT(e.firstName, ' ', e.lastName) as employeeName,
                   COALESCE(d.name, '-') as departmentName, e.hireDate, e.contractEndDate,
                   DATEDIFF(e.contractEndDate, CURDATE()) as daysLeft
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            WHERE e.status = 'Active' AND e.contractEndDate IS NOT NULL AND DATEDIFF(e.contractEndDate, CURDATE()) <= 60 ${extra}
            ORDER BY e.contractEndDate ASC
        `, params);

        res.json({ probationAlerts, contractAlerts });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
