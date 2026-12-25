/**
 * Ethiopian Employment Income Tax, Pension & Overtime Calculator
 * --------------------------------------------------------------------------
 * 100% driven by editable DB settings (zero hardcoded statutory lock-in).
 * Includes presets for:
 *  - July 2025 Income Tax Amendment Proclamation No. 1395/2025 (Default)
 *  - Legacy 2016 Income Tax Proclamation No. 979/2016
 */

const TAX_PRESETS = {
    ethiopia_2025: {
        label: 'Ethiopia July 2025 (Proclamation No. 1395/2025 — 2,000 ETB Exempt)',
        brackets: [
            { min: 0, max: 2000, rate: 0, deduction: 0 },
            { min: 2000.01, max: 4000, rate: 15, deduction: 300 },
            { min: 4000.01, max: 7000, rate: 20, deduction: 500 },
            { min: 7000.01, max: 10000, rate: 25, deduction: 850 },
            { min: 10000.01, max: 14000, rate: 30, deduction: 1350 },
            { min: 14000.01, max: null, rate: 35, deduction: 2050 }
        ]
    },
    ethiopia_2016: {
        label: 'Ethiopia Legacy 2016 (Proclamation No. 979/2016 — 600 ETB Exempt)',
        brackets: [
            { min: 0, max: 600, rate: 0, deduction: 0 },
            { min: 600.01, max: 1650, rate: 10, deduction: 60 },
            { min: 1650.01, max: 3200, rate: 15, deduction: 142.5 },
            { min: 3200.01, max: 5250, rate: 20, deduction: 302.5 },
            { min: 5250.01, max: 7800, rate: 25, deduction: 565 },
            { min: 7800.01, max: 10900, rate: 30, deduction: 955 },
            { min: 10900.01, max: null, rate: 35, deduction: 1500 }
        ]
    }
};

function parseBrackets(settings) {
    if (settings && settings.taxBracketsJson) {
        try {
            const parsed = typeof settings.taxBracketsJson === 'string'
                ? JSON.parse(settings.taxBracketsJson)
                : settings.taxBracketsJson;
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.map(b => ({
                    min: Number(b.min) || 0,
                    max: b.max === null || b.max === '' || b.max === undefined ? null : Number(b.max),
                    rate: Number(b.rate) || 0,
                    deduction: Number(b.deduction) || 0
                })).sort((a, b) => a.min - b.min);
            }
        } catch (_) {}
    }
    const presetKey = settings?.taxBracketPreset || 'ethiopia_2025';
    return (TAX_PRESETS[presetKey] || TAX_PRESETS.ethiopia_2025).brackets;
}

/**
 * Auto-compute mathematically continuous progressive deduction values for any user-edited brackets
 */
function recomputeBracketDeductions(rawBrackets) {
    const sorted = [...rawBrackets]
        .map(b => ({
            min: Number(b.min) || 0,
            max: b.max === null || b.max === '' || b.max === undefined ? null : Number(b.max),
            rate: Number(b.rate) || 0,
            deduction: 0
        }))
        .sort((a, b) => a.min - b.min);

    let cumulativeTaxAtPrevMax = 0;
    let prevMax = 0;

    return sorted.map((b, idx) => {
        if (idx === 0) {
            const upper = b.max ?? 0;
            cumulativeTaxAtPrevMax = upper * (b.rate / 100);
            prevMax = upper;
            return { ...b, deduction: 0 };
        }
        const rateDec = b.rate / 100;
        const deduction = round2(prevMax * rateDec - cumulativeTaxAtPrevMax);
        const currentMax = b.max;
        if (currentMax !== null) {
            cumulativeTaxAtPrevMax = round2(currentMax * rateDec - deduction);
            prevMax = currentMax;
        }
        return { ...b, deduction: Math.max(0, deduction) };
    });
}

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Calculate monthly Ethiopian Employment Income Tax using active editable brackets
 */
function calculateIncomeTax(taxableIncome, brackets) {
    const income = Math.max(0, Number(taxableIncome) || 0);
    if (income <= 0) return 0;

    const list = Array.isArray(brackets) && brackets.length > 0 ? brackets : TAX_PRESETS.ethiopia_2025.brackets;

    // Match the highest bracket where income >= min (and <= max or max is null)
    let matched = list[0];
    for (const b of list) {
        const withinMax = b.max === null || income <= b.max;
        if (income >= b.min && withinMax) {
            matched = b;
            break;
        }
        if (b.max === null && income >= b.min) {
            matched = b;
        }
    }
    // Fallback to top bracket if income exceeds all max values
    if (matched.max !== null && income > matched.max) {
        matched = list[list.length - 1];
    }

    const tax = income * (Number(matched.rate) / 100) - Number(matched.deduction || 0);
    return round2(Math.max(0, tax));
}

/**
 * Compute full monthly payroll item for a single employee
 */
function computeEmployeePayrollItem({ employee, attendanceSummary = {}, leaveDeductions = {}, manualAdjustments = {}, settings = {} }) {
    const workingDays = Number(settings.workingDaysPerMonth) || 26;
    const hoursPerDay = Number(settings.workingHoursPerDay) || 8;
    const totalMonthlyHours = Math.max(1, workingDays * hoursPerDay);

    const otNormalRate = Number(settings.otNormalRate) || 1.5;
    const otNightRate = Number(settings.otNightRate) || 1.75;
    const otRestRate = Number(settings.otRestDayRate) || 2.0;
    const otHolidayRate = Number(settings.otHolidayRate) || 2.5;

    const empPensionRate = Number(settings.employeePensionRate ?? 7);
    const emprPensionRate = Number(settings.employerPensionRate ?? 11);
    const pensionBase = settings.pensionBase || 'basic';
    const transportTaxFreeCap = Number(settings.transportTaxFreeCap ?? 600);

    const basicSalary = round2(employee.basicSalary);
    const transportAllowance = round2(employee.transportAllowance);
    const housingAllowance = round2(employee.housingAllowance);
    const positionAllowance = round2(employee.positionAllowance);
    const otherTaxableAllowance = round2(employee.otherTaxableAllowance);
    const otherNonTaxableAllowance = round2(employee.otherNonTaxableAllowance);

    // Overtime hours from Attendance
    const overtimeNormalHrs = round2(attendanceSummary.overtimeNormalHrs || 0);
    const overtimeNightHrs = round2(attendanceSummary.overtimeNightHrs || 0);
    const overtimeRestHrs = round2(attendanceSummary.overtimeRestHrs || 0);
    const overtimeHolidayHrs = round2(attendanceSummary.overtimeHolidayHrs || 0);

    const hourlyRate = basicSalary / totalMonthlyHours;
    const overtimePay = round2(
        overtimeNormalHrs * hourlyRate * otNormalRate +
        overtimeNightHrs * hourlyRate * otNightRate +
        overtimeRestHrs * hourlyRate * otRestRate +
        overtimeHolidayHrs * hourlyRate * otHolidayRate
    );

    // Attendance & Leave Deductions (Absent, Unpaid Leave, 50% Sick Leave)
    const absentDays = round2(attendanceSummary.absentDays || 0);
    const unpaidLeaveDays = round2(leaveDeductions.unpaidLeaveDays || 0);
    const halfPayLeaveDays = round2(leaveDeductions.halfPayLeaveDays || 0);

    const dailyRate = basicSalary / workingDays;
    const absenceDeduction = round2(
        (absentDays + unpaidLeaveDays) * dailyRate +
        halfPayLeaveDays * dailyRate * 0.5
    );

    const bonus = round2(manualAdjustments.bonus || 0);
    const loanDeduction = round2(manualAdjustments.loanDeduction || 0);

    // Optional Company Late / Early-Leave Payroll Penalty Policy (from Settings)
    let autoLatePenalty = 0;
    const lateMode = settings.lateDeductionMode || 'none';
    if (lateMode === 'per_minute') {
        const totalPenaltyMins = Number(attendanceSummary.totalLateMinutes || 0) + Number(attendanceSummary.totalEarlyLeaveMinutes || 0);
        autoLatePenalty = round2((totalPenaltyMins / 60) * hourlyRate);
    } else if (lateMode === 'per_n_lates') {
        const nLates = Math.max(1, Number(settings.lateDaysForDeduction || 3));
        const dayVal = Math.max(0, Number(settings.lateDeductionDayValue ?? 0.5));
        const lateDaysCount = Number(attendanceSummary.lateDays || 0);
        const penaltyBlocks = Math.floor(lateDaysCount / nLates);
        autoLatePenalty = round2(penaltyBlocks * dayVal * dailyRate);
    }

    const penaltyDeduction = manualAdjustments.penaltyDeduction !== undefined
        ? round2(manualAdjustments.penaltyDeduction)
        : autoLatePenalty;
    const otherDeduction = round2(manualAdjustments.otherDeduction || 0);

    // Gross Salary (before tax/pension)
    const effectiveBasic = Math.max(0, round2(basicSalary - absenceDeduction));
    const totalAllowances = round2(
        transportAllowance + housingAllowance + positionAllowance + otherTaxableAllowance + otherNonTaxableAllowance
    );
    const grossSalary = round2(effectiveBasic + totalAllowances + overtimePay + bonus);

    // Taxable vs Non-Taxable Transport Allowance
    const taxableTransport = Math.max(0, round2(transportAllowance - transportTaxFreeCap));
    const taxableIncome = round2(
        effectiveBasic + taxableTransport + housingAllowance + positionAllowance + otherTaxableAllowance + overtimePay + bonus
    );

    // Progressive Ethiopian Income Tax (editable brackets)
    const brackets = parseBrackets(settings);
    const incomeTax = calculateIncomeTax(taxableIncome, brackets);

    // Pension (editable % & base; respects employee.pensionExempt)
    let employeePension = 0;
    let employerPension = 0;
    if (!Number(employee.pensionExempt)) {
        const pBaseAmt = pensionBase === 'gross' ? grossSalary : basicSalary;
        employeePension = round2(pBaseAmt * (empPensionRate / 100));
        employerPension = round2(pBaseAmt * (emprPensionRate / 100));
    }

    // Higher-Education Cost Sharing (if set on employee, usually 10% of basic)
    const costSharingPct = Number(employee.costSharingPercent || 0);
    const costSharing = manualAdjustments.costSharing !== undefined
        ? round2(manualAdjustments.costSharing)
        : round2(basicSalary * (costSharingPct / 100));

    const totalDeductions = round2(
        incomeTax + employeePension + costSharing + loanDeduction + penaltyDeduction + otherDeduction
    );
    const netPay = round2(Math.max(0, grossSalary - totalDeductions));

    return {
        employeeId: employee.id,
        basicSalary,
        transportAllowance,
        housingAllowance,
        positionAllowance,
        otherTaxableAllowance,
        otherNonTaxableAllowance,
        overtimeNormalHrs,
        overtimeNightHrs,
        overtimeRestHrs,
        overtimeHolidayHrs,
        overtimePay,
        bonus,
        absentDays,
        unpaidLeaveDays,
        halfPayLeaveDays,
        absenceDeduction,
        grossSalary,
        taxableIncome,
        incomeTax,
        employeePension,
        employerPension,
        costSharing,
        loanDeduction,
        penaltyDeduction,
        otherDeduction,
        totalDeductions,
        netPay
    };
}

module.exports = {
    TAX_PRESETS,
    parseBrackets,
    recomputeBracketDeductions,
    calculateIncomeTax,
    computeEmployeePayrollItem,
    round2
};
