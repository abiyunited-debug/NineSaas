/**
 * Ethiopian Labor Law (Proclamation No. 1156/2019) Leave & Working-Day Calculator
 * --------------------------------------------------------------------------
 * - Annual Leave (Art. 77): 16 working days for Year 1 + 1 extra day per 2 additional years of service
 * - Sick Leave (Art. 85-86): Rolling 12-month split -> Days 1-30 (100%), Days 31-90 (50%), Days 91-180 (0%)
 * - Excludes Shift Off-Days (Weekends) & Ethiopian Public Holidays when counting working days
 * - Probation End Date (Art. 11): 60 working days from hireDate
 */

function toISODate(d) {
    const dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return null;
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function parseWorkingDaysSet(workingDaysStr = '1,2,3,4,5,6') {
    const nums = String(workingDaysStr || '1,2,3,4,5,6')
        .split(',')
        .map(s => parseInt(s.trim(), 10))
        .filter(n => !isNaN(n) && n >= 0 && n <= 6);
    return new Set(nums.length > 0 ? nums : [1, 2, 3, 4, 5, 6]);
}

/**
 * Count calendar days & working days between startDate and endDate (inclusive)
 * excluding non-working shift days and Ethiopian public holidays.
 */
function calculateLeaveDuration(startDateStr, endDateStr, { workingDaysStr = '1,2,3,4,5,6', holidaySet = new Set(), countsWorkingDaysOnly = true } = {}) {
    const start = new Date(`${String(startDateStr).slice(0, 10)}T00:00:00`);
    const end = new Date(`${String(endDateStr).slice(0, 10)}T00:00:00`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
        return { calendarDays: 0, workingDays: 0, dates: [] };
    }

    const workSet = parseWorkingDaysSet(workingDaysStr);
    let calendarDays = 0;
    let workingDays = 0;
    const dates = [];

    const cur = new Date(start);
    while (cur <= end) {
        const iso = toISODate(cur);
        const dow = cur.getDay(); // 0=Sun..6=Sat
        calendarDays++;
        const isHoliday = holidaySet.has(iso);
        const isWorkDay = workSet.has(dow) && !isHoliday;
        if (!countsWorkingDaysOnly || isWorkDay) {
            workingDays++;
        }
        dates.push({ iso, isWorkDay, isHoliday });
        cur.setDate(cur.getDate() + 1);
    }

    return { calendarDays, workingDays, dates };
}

/**
 * Compute Annual Leave entitlement per Ethiopian Labor Law Art. 77:
 * Base (default 16) + floor(max(0, completedYears - 1) / 2) * accrualPerTwoYears (default 1)
 */
function computeAnnualLeaveEntitlement(hireDateStr, leaveType = {}, referenceDate = new Date()) {
    const baseDays = Number(leaveType.defaultDays ?? 16);
    const extraPerTwoYrs = Number(leaveType.accrualPerTwoYears ?? 1);

    if (!hireDateStr) {
        return { yearsOfService: 0, entitledDays: baseDays };
    }

    const hire = new Date(`${String(hireDateStr).slice(0, 10)}T00:00:00`);
    const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
    if (isNaN(hire.getTime()) || ref < hire) {
        return { yearsOfService: 0, entitledDays: baseDays };
    }

    const msPerYear = 365.25 * 24 * 60 * 60 * 1000;
    const yearsExact = (ref.getTime() - hire.getTime()) / msPerYear;
    const completedYears = Math.floor(yearsExact);
    const additionalIncrements = completedYears >= 2 ? Math.floor((completedYears - 1) / 2) : 0;
    const entitledDays = baseDays + additionalIncrements * extraPerTwoYrs;

    return {
        yearsOfService: Math.round(yearsExact * 10) / 10,
        completedYears,
        entitledDays
    };
}

/**
 * Split requested Sick Leave days into Ethiopian Labor Law Art. 86 tiers:
 * - Tier 1 (Days 1..sickFullPayDays, default 30): 100% Pay
 * - Tier 2 (Next sickHalfPayDays, default 60 -> Days 31..90): 50% Pay
 * - Tier 3 (Next sickUnpaidDays, default 90 -> Days 91..180): 0% Unpaid
 */
function computeSickLeavePaySplit(alreadyUsedIn12Months, requestedDays, leaveType = {}) {
    const fullCap = Number(leaveType.sickFullPayDays ?? 30);
    const halfCap = Number(leaveType.sickHalfPayDays ?? 60);
    const unpaidCap = Number(leaveType.sickUnpaidDays ?? 90);
    const totalMax = fullCap + halfCap + unpaidCap;

    let remaining = Math.max(0, Number(requestedDays) || 0);
    let used = Math.max(0, Number(alreadyUsedIn12Months) || 0);

    let paidDays100 = 0;
    let paidDays50 = 0;
    let unpaidDays = 0;

    // Tier 1: 100% pay
    const avail100 = Math.max(0, fullCap - used);
    if (avail100 > 0 && remaining > 0) {
        paidDays100 = Math.min(remaining, avail100);
        remaining -= paidDays100;
        used += paidDays100;
    }

    // Tier 2: 50% pay
    const avail50 = Math.max(0, (fullCap + halfCap) - used);
    if (avail50 > 0 && remaining > 0) {
        paidDays50 = Math.min(remaining, avail50);
        remaining -= paidDays50;
        used += paidDays50;
    }

    // Tier 3: Unpaid (0%)
    if (remaining > 0) {
        unpaidDays = remaining;
    }

    return {
        paidDays100,
        paidDays50,
        unpaidDays,
        exceedsStatutoryMax: (alreadyUsedIn12Months + requestedDays) > totalMax,
        statutoryMax: totalMax
    };
}

/**
 * Calculate 60 working days Probation End Date (Ethiopian Labor Law Art. 11)
 */
function calculateProbationEndDate(hireDateStr, probationWorkingDays = 60, workingDaysStr = '1,2,3,4,5,6') {
    if (!hireDateStr) return null;
    const cur = new Date(`${String(hireDateStr).slice(0, 10)}T00:00:00`);
    if (isNaN(cur.getTime())) return null;

    const workSet = parseWorkingDaysSet(workingDaysStr);
    let counted = 0;
    const target = Math.max(1, Number(probationWorkingDays) || 60);

    while (counted < target) {
        if (workSet.has(cur.getDay())) {
            counted++;
            if (counted === target) break;
        }
        cur.setDate(cur.getDate() + 1);
    }
    return toISODate(cur);
}

module.exports = {
    toISODate,
    parseWorkingDaysSet,
    calculateLeaveDuration,
    computeAnnualLeaveEntitlement,
    computeSickLeavePaySplit,
    calculateProbationEndDate
};
