const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { TAX_PRESETS } = require('./helpers/ethiopianPayroll');

/**
 * Seeds a newly provisioned Nine HR tenant database with Ethiopian HR, Leave (Proc. 1156/2019),
 * Shifts (4-punch), Holidays, Editable July 2025 Tax Brackets, Sync Token & Admin user.
 */
async function seedHRTenant(tenantPool, tenantData = {}) {
    const {
        company_name = 'Nine HR',
        owner_name = 'Admin',
        owner_phone = '',
        admin_username = 'admin',
        admin_password_hash
    } = tenantData;

    const nameParts = (owner_name || 'Admin User').trim().split(/\s+/);
    const firstName = nameParts[0] || 'Admin';
    const lastName = nameParts.slice(1).join(' ') || 'User';

    // 1. Roles
    const adminPerms = JSON.stringify({
        dashboard: { view: true },
        employees: { view: true, create: true, edit: true, delete: true, tabs: ['employees', 'departments', 'positions', 'shifts'] },
        leave: { view: true, create: true, edit: true, delete: true, approve: true, tabs: ['requests', 'balances', 'types', 'holidays'] },
        attendance: { view: true, create: true, edit: true, delete: true, import: true, tabs: ['daily', 'import', 'bridge', 'history'] },
        payroll: { view: true, create: true, edit: true, delete: true, finalize: true },
        reports: { view: true },
        users: { view: true, create: true, edit: true, delete: true },
        settings: { view: true, edit: true }
    });
    const hrPerms = JSON.stringify({
        dashboard: { view: true },
        employees: { view: true, create: true, edit: true, tabs: ['employees', 'departments', 'positions', 'shifts'] },
        leave: { view: true, create: true, edit: true, approve: true, tabs: ['requests', 'balances', 'types', 'holidays'] },
        attendance: { view: true, create: true, edit: true, import: true, tabs: ['daily', 'import', 'bridge', 'history'] },
        payroll: { view: true, create: true, edit: true },
        reports: { view: true }
    });

    await tenantPool.query(
        `INSERT INTO roles (roleId, role, permissions) VALUES
         (1, 'Admin', ?), (2, 'HR Manager', ?)
         ON DUPLICATE KEY UPDATE role = VALUES(role), permissions = VALUES(permissions)`,
        [adminPerms, hrPerms]
    );

    // 2. Settings (July 2025 Ethiopian Tax Brackets + Device Sync Token)
    const syncToken = 'hrv1_' + crypto.randomBytes(20).toString('hex');
    await tenantPool.query(
        `INSERT INTO settings (
            id, companyName, address, phone,
            workingDaysPerMonth, workingHoursPerDay, lateGraceMinutes, probationDays,
            otNormalRate, otNightRate, otRestDayRate, otHolidayRate,
            employeePensionRate, employerPensionRate, pensionBase, transportTaxFreeCap,
            taxBracketPreset, taxBracketsJson, deviceSyncToken
        ) VALUES (1, ?, 'Addis Ababa, Ethiopia', ?, 26, 8, 15, 60, 1.50, 1.75, 2.00, 2.50, 7.00, 11.00, 'basic', 600.00, 'ethiopia_2025', ?, ?)
        ON DUPLICATE KEY UPDATE companyName = VALUES(companyName), phone = VALUES(phone)`,
        [company_name, owner_phone || '', JSON.stringify(TAX_PRESETS.ethiopia_2025.brackets), syncToken]
    );

    // 3. Default Shifts (4-punch ready)
    const [[shiftCnt]] = await tenantPool.query('SELECT COUNT(*) as cnt FROM shifts');
    if ((shiftCnt?.cnt || 0) === 0) {
        await tenantPool.query(`
            INSERT INTO shifts (name, startTime, endTime, trackLunch, lunchOutTime, lunchInTime, breakMinutes, graceMinutes, workingDays, saturdayHalfDay, saturdayEndTime, isNightShift, isOvernight, description) VALUES
            ('Regular Office (Mon-Sat Half)', '08:30', '17:30', 1, '12:30', '13:30', 60, 15, '1,2,3,4,5,6', 1, '12:30', 0, 0, 'Mon-Fri 8:30-17:30, Sat 8:30-12:30'),
            ('5-Day Office (Mon-Fri)', '08:30', '17:30', 1, '12:30', '13:30', 60, 15, '1,2,3,4,5', 0, NULL, 0, 0, 'Monday to Friday 8:30 AM - 5:30 PM'),
            ('Night Shift (22:00 - 06:00)', '22:00', '06:00', 0, NULL, NULL, 30, 10, '1,2,3,4,5,6', 0, NULL, 1, 1, 'Overnight shift with 1.75x night OT')
        `);
    }

    // 4. Default Departments
    for (const [name, code] of [['Management', 'MGT'], ['Human Resources', 'HR'], ['Finance & Accounts', 'FIN'], ['Operations', 'OPS'], ['Sales & Marketing', 'SLS']]) {
        await tenantPool.query('INSERT IGNORE INTO departments (name, code) VALUES (?, ?)', [name, code]);
    }

    // 5. Ethiopian Labor Law Leave Types (Proc. 1156/2019)
    const [[ltCnt]] = await tenantPool.query('SELECT COUNT(*) as cnt FROM leave_types');
    if ((ltCnt?.cnt || 0) === 0) {
        await tenantPool.query(`
            INSERT INTO leave_types (code, name, nameAm, defaultDays, accrualPerTwoYears, maxCarryOverYears, payPercent, sickFullPayDays, sickHalfPayDays, sickUnpaidDays, countsWorkingDaysOnly, requiresMedicalCert, genderRestriction, lawReference) VALUES
            ('ANNUAL', 'Annual Leave', 'ዓመታዊ ፈቃድ', 16, 1, 2, 100, 0, 0, 0, 1, 0, 'All', 'Proc. 1156/2019 Art. 77'),
            ('SICK', 'Sick Leave', 'የህመም ፈቃድ', 180, 0, 0, 100, 30, 60, 90, 0, 1, 'All', 'Proc. 1156/2019 Art. 85-86'),
            ('MATERNITY', 'Maternity Leave', 'የወሊድ ፈቃድ', 120, 0, 0, 100, 0, 0, 0, 0, 1, 'Female', 'Proc. 1156/2019 Art. 88'),
            ('PATERNITY', 'Paternity Leave', 'የአባትነት ፈቃድ', 3, 0, 0, 100, 0, 0, 0, 1, 0, 'Male', 'Proc. 1156/2019 Art. 81(2)'),
            ('MARRIAGE', 'Marriage Leave', 'የጋብቻ ፈቃድ', 3, 0, 0, 100, 0, 0, 0, 1, 0, 'All', 'Proc. 1156/2019 Art. 81(1)'),
            ('MOURNING', 'Mourning Leave', 'የሐዘን ፈቃድ', 3, 0, 0, 100, 0, 0, 0, 1, 0, 'All', 'Proc. 1156/2019 Art. 81(1)'),
            ('UNPAID', 'Unpaid Leave', 'ያለ ደመወዝ ፈቃድ', 30, 0, 0, 0, 0, 0, 0, 1, 0, 'All', 'Proc. 1156/2019 Art. 81(3)')
        `);
    }

    // 6. Initial Admin User
    let finalHash = admin_password_hash || 'admin123';
    if (!finalHash.startsWith('$2b$') && !finalHash.startsWith('$2a$')) {
        finalHash = await bcrypt.hash(finalHash, 10);
    }
    await tenantPool.query(
        `INSERT INTO users (firstName, lastName, username, password, roleId)
         VALUES (?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE password = VALUES(password)`,
        [firstName, lastName, admin_username, finalHash]
    );

    console.log(`[PROVISION:HR] Seeded Nine HR workspace for '${company_name}' (admin='${admin_username}').`);
}

module.exports = seedHRTenant;
