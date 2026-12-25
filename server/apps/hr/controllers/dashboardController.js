const db = require('../config/db');
const { toISODate } = require('../helpers/ethiopianLeave');

exports.getDashboardSummary = async (req, res) => {
    try {
        const today = toISODate(new Date());

        const [[empCounts]] = await db.query(`
            SELECT COUNT(*) as total,
                   SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active,
                   SUM(CASE WHEN status = 'On Leave' THEN 1 ELSE 0 END) as onLeaveStatus,
                   SUM(CASE WHEN employmentType = 'Probation' AND status = 'Active' THEN 1 ELSE 0 END) as onProbation,
                   COALESCE(SUM(CASE WHEN status IN ('Active','On Leave') THEN basicSalary ELSE 0 END), 0) as monthlyBasicPayroll
            FROM employees
        `);

        const [[todayStats]] = await db.query(`
            SELECT
                SUM(CASE WHEN status IN ('Present', 'Half Day', 'Late') THEN 1 ELSE 0 END) as presentToday,
                SUM(CASE WHEN punctualityStatus IN ('Late', 'Late & Early Leave') OR status = 'Late' THEN 1 ELSE 0 END) as lateToday,
                SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as absentToday
            FROM attendance_logs
            WHERE attendanceDate = ?
        `, [today]);

        const [[pendingLeaves]] = await db.query("SELECT COUNT(*) as cnt FROM leave_requests WHERE status = 'Pending'");
        const [[activeLeavesToday]] = await db.query(
            "SELECT COUNT(*) as cnt FROM leave_requests WHERE status = 'Approved' AND ? BETWEEN startDate AND endDate",
            [today]
        );

        const [deptBreakdown] = await db.query(`
            SELECT COALESCE(d.name, 'Unassigned') as name, COUNT(e.id) as value
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            WHERE e.status != 'Terminated'
            GROUP BY d.id
            ORDER BY value DESC
        `);

        const [payrollTrend] = await db.query(`
            SELECT payrollMonth as month, totalGross, totalNetPay, totalTax, (totalEmployeePension + totalEmployerPension) as totalPension
            FROM payroll_runs
            ORDER BY payrollMonth DESC
            LIMIT 6
        `);

        const [upcomingHolidays] = await db.query(
            'SELECT * FROM public_holidays WHERE holidayDate >= ? ORDER BY holidayDate ASC LIMIT 5',
            [today]
        );

        const [recentLeaves] = await db.query(`
            SELECT lr.id, lr.startDate, lr.endDate, lr.workingDays, lr.status,
                   CONCAT(e.firstName, ' ', e.lastName) as employeeName, e.employeeCode,
                   lt.name as leaveTypeName
            FROM leave_requests lr
            JOIN employees e ON lr.employeeId = e.id
            JOIN leave_types lt ON lr.leaveTypeId = lt.id
            ORDER BY lr.id DESC
            LIMIT 6
        `);

        res.json({
            today,
            metrics: {
                totalEmployees: Number(empCounts?.total || 0),
                activeEmployees: Number(empCounts?.active || 0),
                onProbation: Number(empCounts?.onProbation || 0),
                monthlyBasicPayroll: Number(empCounts?.monthlyBasicPayroll || 0),
                presentToday: Number(todayStats?.presentToday || 0),
                lateToday: Number(todayStats?.lateToday || 0),
                absentToday: Number(todayStats?.absentToday || 0),
                onLeaveToday: Number(activeLeavesToday?.cnt || 0),
                pendingLeaves: Number(pendingLeaves?.cnt || 0)
            },
            deptBreakdown,
            payrollTrend: payrollTrend.reverse(),
            upcomingHolidays,
            recentLeaves
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
