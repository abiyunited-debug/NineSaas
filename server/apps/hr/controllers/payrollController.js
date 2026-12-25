const db = require('../config/db');
const { computeEmployeePayrollItem, round2 } = require('../helpers/ethiopianPayroll');

function getMonthPeriod(monthStr) {
    const [y, m] = String(monthStr).split('-').map(Number);
    const start = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return { periodStart: start, periodEnd: end };
}

async function recalculateRunTotals(runId) {
    const [[totals]] = await db.query(`
        SELECT COUNT(*) as empCount,
               COALESCE(SUM(grossSalary), 0) as totalGross,
               COALESCE(SUM(incomeTax), 0) as totalTax,
               COALESCE(SUM(employeePension), 0) as totalEmpPen,
               COALESCE(SUM(employerPension), 0) as totalEmprPen,
               COALESCE(SUM(totalDeductions), 0) as totalDed,
               COALESCE(SUM(netPay), 0) as totalNet
        FROM payroll_items WHERE payrollRunId = ?
    `, [runId]);

    await db.query(`
        UPDATE payroll_runs SET
            employeeCount=?, totalGross=?, totalTax=?, totalEmployeePension=?,
            totalEmployerPension=?, totalDeductions=?, totalNetPay=?
        WHERE id=?
    `, [
        totals.empCount || 0,
        round2(totals.totalGross),
        round2(totals.totalTax),
        round2(totals.totalEmpPen),
        round2(totals.totalEmprPen),
        round2(totals.totalDed),
        round2(totals.totalNet),
        runId
    ]);
}

async function ensureFlexiblePayrollRunsIndex() {
    try {
        const [idx] = await db.query(
            `SHOW INDEX FROM payroll_runs WHERE Key_name = 'uk_payroll_month'`
        );
        if (idx && idx.length > 0) {
            await db.query('ALTER TABLE payroll_runs DROP INDEX uk_payroll_month, ADD INDEX idx_payroll_month (payrollMonth)');
        }
    } catch (_) {}
}

exports.getPayrollRuns = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM payroll_runs ORDER BY periodStart DESC, id DESC');
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.getPayrollRunById = async (req, res) => {
    try {
        const [[run]] = await db.query('SELECT * FROM payroll_runs WHERE id = ?', [req.params.id]);
        if (!run) return res.status(404).json({ message: 'Payroll run not found' });

        const [items] = await db.query(`
            SELECT pi.*,
                   e.employeeCode, e.firstName, e.lastName, e.fullNameAm, e.tinNumber,
                   e.pensionNumber, e.pensionExempt, e.bankName, e.bankAccountNo,
                   d.name as departmentName, p.title as positionTitle
            FROM payroll_items pi
            JOIN employees e ON pi.employeeId = e.id
            LEFT JOIN departments d ON e.departmentId = d.id
            LEFT JOIN positions p ON e.positionId = p.id
            WHERE pi.payrollRunId = ?
            ORDER BY e.employeeCode ASC
        `, [req.params.id]);

        res.json({ run, items });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.generatePayrollRun = async (req, res) => {
    try {
        await ensureFlexiblePayrollRunsIndex();

        const {
            payrollMonth: rawMonth,
            periodStart: rawStart,
            periodEnd: rawEnd,
            employeeIds,
            notes = null
        } = req.body || {};

        let periodStart = rawStart ? String(rawStart).slice(0, 10) : '';
        let periodEnd = rawEnd ? String(rawEnd).slice(0, 10) : '';
        let payrollMonth = rawMonth ? String(rawMonth).trim() : '';

        if (periodStart && periodEnd) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
                return res.status(400).json({ message: 'Valid From and To dates (YYYY-MM-DD) are required.' });
            }
            if (periodStart > periodEnd) {
                return res.status(400).json({ message: 'From Date cannot be after To Date.' });
            }
            if (!payrollMonth) {
                payrollMonth = periodStart.slice(0, 7);
            }
        } else if (payrollMonth && /^\d{4}-\d{2}$/.test(payrollMonth)) {
            const period = getMonthPeriod(payrollMonth);
            periodStart = period.periodStart;
            periodEnd = period.periodEnd;
        } else {
            return res.status(400).json({ message: 'Please select a valid From Date and To Date.' });
        }

        const [[settings]] = await db.query('SELECT * FROM settings LIMIT 1');

        let employees = [];
        if (Array.isArray(employeeIds) && employeeIds.length > 0) {
            const cleanIds = employeeIds.map(Number).filter(n => Number.isInteger(n) && n > 0);
            if (cleanIds.length === 0) {
                return res.status(400).json({ message: 'Please select at least one employee.' });
            }
            const placeholders = cleanIds.map(() => '?').join(',');
            const [rows] = await db.query(
                `SELECT * FROM employees WHERE id IN (${placeholders}) ORDER BY employeeCode ASC`,
                cleanIds
            );
            employees = rows;
        } else {
            const [rows] = await db.query(`
                SELECT * FROM employees
                WHERE status IN ('Active', 'On Leave') AND hireDate <= ?
                ORDER BY employeeCode ASC
            `, [periodEnd]);
            employees = rows;
        }

        if (employees.length === 0) {
            return res.status(400).json({ message: 'No eligible employees found for this payroll period.' });
        }

        // Aggregate Attendance OT, Absences & Punctuality for the selected date range
        const [attRows] = await db.query(`
            SELECT employeeId,
                   SUM(CASE WHEN status = 'Absent' THEN 1 WHEN status = 'Half Day' THEN 0.5 ELSE 0 END) as absentDays,
                   SUM(CASE WHEN punctualityStatus IN ('Late', 'Late & Early Leave') OR status = 'Late' THEN 1 ELSE 0 END) as lateDays,
                   COALESCE(SUM(lateMinutes), 0) as totalLateMinutes,
                   COALESCE(SUM(earlyLeaveMinutes), 0) as totalEarlyLeaveMinutes,
                   COALESCE(SUM(overtimeNormalHrs), 0) as overtimeNormalHrs,
                   COALESCE(SUM(overtimeNightHrs), 0) as overtimeNightHrs,
                   COALESCE(SUM(overtimeRestHrs), 0) as overtimeRestHrs,
                   COALESCE(SUM(overtimeHolidayHrs), 0) as overtimeHolidayHrs
            FROM attendance_logs
            WHERE attendanceDate BETWEEN ? AND ?
            GROUP BY employeeId
        `, [periodStart, periodEnd]);
        const attByEmp = new Map();
        attRows.forEach(a => attByEmp.set(a.employeeId, a));

        // Aggregate Approved Leave Deductions (Unpaid Leave + 50%-Paid Sick Leave overlapping this range)
        const [leaveRows] = await db.query(`
            SELECT employeeId,
                   COALESCE(SUM(unpaidDays), 0) as unpaidLeaveDays,
                   COALESCE(SUM(paidDays50), 0) as halfPayLeaveDays
            FROM leave_requests
            WHERE status = 'Approved'
              AND startDate <= ? AND endDate >= ?
            GROUP BY employeeId
        `, [periodEnd, periodStart]);
        const leaveByEmp = new Map();
        leaveRows.forEach(l => leaveByEmp.set(l.employeeId, l));

        const baseCode = `PAY-${payrollMonth.replace('-', '')}`;
        const [sameCodeRows] = await db.query(
            'SELECT COUNT(*) as cnt FROM payroll_runs WHERE payrollCode LIKE ?',
            [`${baseCode}%`]
        );
        const seq = Number(sameCodeRows?.[0]?.cnt || 0);
        const payrollCode = seq === 0 ? baseCode : `${baseCode}-${String(seq + 1).padStart(2, '0')}`;

        const [runRes] = await db.query(
            `INSERT INTO payroll_runs (payrollCode, payrollMonth, periodStart, periodEnd, status, createdBy, notes)
             VALUES (?, ?, ?, ?, 'Draft', ?, ?)`,
            [payrollCode, payrollMonth.slice(0, 7), periodStart, periodEnd, req.user?.username || 'admin', notes]
        );
        const runId = runRes.insertId;

        for (const emp of employees) {
            const calc = computeEmployeePayrollItem({
                employee: emp,
                attendanceSummary: attByEmp.get(emp.id) || {},
                leaveDeductions: leaveByEmp.get(emp.id) || {},
                settings: settings || {}
            });

            await db.query(`
                INSERT INTO payroll_items (
                    payrollRunId, employeeId, basicSalary, transportAllowance, housingAllowance,
                    positionAllowance, otherTaxableAllowance, otherNonTaxableAllowance,
                    overtimeNormalHrs, overtimeNightHrs, overtimeRestHrs, overtimeHolidayHrs, overtimePay,
                    bonus, absentDays, unpaidLeaveDays, halfPayLeaveDays, absenceDeduction,
                    grossSalary, taxableIncome, incomeTax, employeePension, employerPension,
                    costSharing, loanDeduction, penaltyDeduction, otherDeduction, totalDeductions, netPay
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                runId, calc.employeeId, calc.basicSalary, calc.transportAllowance, calc.housingAllowance,
                calc.positionAllowance, calc.otherTaxableAllowance, calc.otherNonTaxableAllowance,
                calc.overtimeNormalHrs, calc.overtimeNightHrs, calc.overtimeRestHrs, calc.overtimeHolidayHrs, calc.overtimePay,
                calc.bonus, calc.absentDays, calc.unpaidLeaveDays, calc.halfPayLeaveDays, calc.absenceDeduction,
                calc.grossSalary, calc.taxableIncome, calc.incomeTax, calc.employeePension, calc.employerPension,
                calc.costSharing, calc.loanDeduction, calc.penaltyDeduction, calc.otherDeduction, calc.totalDeductions, calc.netPay
            ]);
        }

        await recalculateRunTotals(runId);
        res.status(201).json({ id: runId, payrollCode, message: `Payroll run for ${payrollMonth} generated for ${employees.length} employee(s)!` });
    } catch (e) {
        console.error('[GENERATE PAYROLL ERROR]', e);
        res.status(500).json({ error: e.message });
    }
};

exports.updatePayrollItem = async (req, res) => {
    try {
        const itemId = Number(req.params.itemId);
        const [[existing]] = await db.query(`
            SELECT pi.*, pr.status as runStatus, e.pensionExempt, e.costSharingPercent
            FROM payroll_items pi
            JOIN payroll_runs pr ON pi.payrollRunId = pr.id
            JOIN employees e ON pi.employeeId = e.id
            WHERE pi.id = ?
        `, [itemId]);
        if (!existing) return res.status(404).json({ message: 'Payroll item not found' });
        if (existing.runStatus !== 'Draft') {
            return res.status(400).json({ message: 'Cannot edit items in a Finalized or Paid payroll run.' });
        }

        const [[settings]] = await db.query('SELECT * FROM settings LIMIT 1');
        const b = req.body;

        const calc = computeEmployeePayrollItem({
            employee: {
                id: existing.employeeId,
                basicSalary: b.basicSalary !== undefined ? b.basicSalary : existing.basicSalary,
                transportAllowance: b.transportAllowance !== undefined ? b.transportAllowance : existing.transportAllowance,
                housingAllowance: b.housingAllowance !== undefined ? b.housingAllowance : existing.housingAllowance,
                positionAllowance: b.positionAllowance !== undefined ? b.positionAllowance : existing.positionAllowance,
                otherTaxableAllowance: b.otherTaxableAllowance !== undefined ? b.otherTaxableAllowance : existing.otherTaxableAllowance,
                otherNonTaxableAllowance: b.otherNonTaxableAllowance !== undefined ? b.otherNonTaxableAllowance : existing.otherNonTaxableAllowance,
                pensionExempt: existing.pensionExempt,
                costSharingPercent: existing.costSharingPercent
            },
            attendanceSummary: {
                absentDays: b.absentDays !== undefined ? b.absentDays : existing.absentDays,
                overtimeNormalHrs: b.overtimeNormalHrs !== undefined ? b.overtimeNormalHrs : existing.overtimeNormalHrs,
                overtimeNightHrs: b.overtimeNightHrs !== undefined ? b.overtimeNightHrs : existing.overtimeNightHrs,
                overtimeRestHrs: b.overtimeRestHrs !== undefined ? b.overtimeRestHrs : existing.overtimeRestHrs,
                overtimeHolidayHrs: b.overtimeHolidayHrs !== undefined ? b.overtimeHolidayHrs : existing.overtimeHolidayHrs
            },
            leaveDeductions: {
                unpaidLeaveDays: b.unpaidLeaveDays !== undefined ? b.unpaidLeaveDays : existing.unpaidLeaveDays,
                halfPayLeaveDays: b.halfPayLeaveDays !== undefined ? b.halfPayLeaveDays : existing.halfPayLeaveDays
            },
            manualAdjustments: {
                bonus: b.bonus !== undefined ? b.bonus : existing.bonus,
                costSharing: b.costSharing !== undefined ? b.costSharing : existing.costSharing,
                loanDeduction: b.loanDeduction !== undefined ? b.loanDeduction : existing.loanDeduction,
                penaltyDeduction: b.penaltyDeduction !== undefined ? b.penaltyDeduction : existing.penaltyDeduction,
                otherDeduction: b.otherDeduction !== undefined ? b.otherDeduction : existing.otherDeduction
            },
            settings: settings || {}
        });

        await db.query(`
            UPDATE payroll_items SET
                basicSalary=?, transportAllowance=?, housingAllowance=?, positionAllowance=?,
                otherTaxableAllowance=?, otherNonTaxableAllowance=?,
                overtimeNormalHrs=?, overtimeNightHrs=?, overtimeRestHrs=?, overtimeHolidayHrs=?, overtimePay=?,
                bonus=?, absentDays=?, unpaidLeaveDays=?, halfPayLeaveDays=?, absenceDeduction=?,
                grossSalary=?, taxableIncome=?, incomeTax=?, employeePension=?, employerPension=?,
                costSharing=?, loanDeduction=?, penaltyDeduction=?, otherDeduction=?, totalDeductions=?, netPay=?, notes=?
            WHERE id=?
        `, [
            calc.basicSalary, calc.transportAllowance, calc.housingAllowance, calc.positionAllowance,
            calc.otherTaxableAllowance, calc.otherNonTaxableAllowance,
            calc.overtimeNormalHrs, calc.overtimeNightHrs, calc.overtimeRestHrs, calc.overtimeHolidayHrs, calc.overtimePay,
            calc.bonus, calc.absentDays, calc.unpaidLeaveDays, calc.halfPayLeaveDays, calc.absenceDeduction,
            calc.grossSalary, calc.taxableIncome, calc.incomeTax, calc.employeePension, calc.employerPension,
            calc.costSharing, calc.loanDeduction, calc.penaltyDeduction, calc.otherDeduction, calc.totalDeductions, calc.netPay,
            b.notes !== undefined ? b.notes : existing.notes,
            itemId
        ]);

        await recalculateRunTotals(existing.payrollRunId);
        res.json({ message: 'Payroll item recalculated & updated', item: calc });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updatePayrollStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!['Draft', 'Finalized', 'Paid'].includes(status)) {
            return res.status(400).json({ message: 'Invalid payroll status' });
        }
        await db.query(
            'UPDATE payroll_runs SET status=?, finalizedAt=IF(?="Finalized", NOW(), finalizedAt) WHERE id=?',
            [status, status, req.params.id]
        );
        res.json({ message: `Payroll status updated to ${status}` });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deletePayrollRun = async (req, res) => {
    try {
        await db.query('DELETE FROM payroll_items WHERE payrollRunId = ?', [req.params.id]);
        await db.query('DELETE FROM payroll_runs WHERE id = ?', [req.params.id]);
        res.json({ message: 'Payroll run deleted' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
