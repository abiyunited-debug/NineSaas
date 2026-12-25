const db = require('../config/db');
const XLSX = require('xlsx');
const { parseWorkingDaysSet, toISODate } = require('../helpers/ethiopianLeave');

function timeToMinutes(hhmm) {
    if (!hhmm) return null;
    const match = String(hhmm).trim().match(/(\d{1,2}):(\d{2})/);
    if (!match) return null;
    return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

function normalizeTime(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number' && val >= 0 && val < 1) {
        const totalMins = Math.round(val * 24 * 60);
        const h = Math.floor(totalMins / 60) % 24;
        const m = totalMins % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    const str = String(val).trim();
    const match = str.match(/(\d{1,2}):(\d{2})/);
    if (!match) return null;
    return `${String(parseInt(match[1], 10)).padStart(2, '0')}:${match[2]}`;
}

function normalizeDate(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number' && val > 25000) {
        const utcDays = Math.floor(val - 25569);
        const dt = new Date(utcDays * 86400 * 1000);
        return toISODate(dt);
    }
    const str = String(val).trim();
    const isoMatch = str.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
        return `${isoMatch[1]}-${String(isoMatch[2]).padStart(2, '0')}-${String(isoMatch[3]).padStart(2, '0')}`;
    }
    const dmyMatch = str.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
        return `${dmyMatch[3]}-${String(dmyMatch[2]).padStart(2, '0')}-${String(dmyMatch[1]).padStart(2, '0')}`;
    }
    const parsed = new Date(str);
    return isNaN(parsed.getTime()) ? null : toISODate(parsed);
}

function minutesToTime(totalMins) {
    if (totalMins === null || totalMins === undefined || isNaN(totalMins)) return null;
    const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function applyTimeOffset(timeStr, offsetMinutes = 0) {
    if (!timeStr) return null;
    const off = Number(offsetMinutes || 0);
    if (!off) return timeStr;
    const mins = timeToMinutes(timeStr);
    if (mins === null) return timeStr;
    return minutesToTime(mins + off);
}

function dedupeSortedPunches(sortedTimes, minGapMinutes = 10) {
    if (!Array.isArray(sortedTimes) || sortedTimes.length <= 1) return sortedTimes;
    const gap = Math.max(0, Number(minGapMinutes || 0));
    if (gap === 0) return sortedTimes;
    const result = [sortedTimes[0]];
    for (let i = 1; i < sortedTimes.length; i++) {
        const prev = timeToMinutes(result[result.length - 1]);
        const curr = timeToMinutes(sortedTimes[i]);
        if (prev === null || curr === null || (curr - prev) >= gap) {
            result.push(sortedTimes[i]);
        }
    }
    return result;
}

/**
 * 4-Punch Shift-Aware Attendance Evaluator & Dual Auto-Status Engine
 * ------------------------------------------------------------------
 * Driven by Shift Schedule AND Company Attendance Offsets (Settings).
 * Inputs: checkIn (Morning In), lunchOut (Lunch Out), lunchIn (Afternoon In), checkOut (Evening Out)
 * Outputs:
 *  - status (Attendance Status): Present | Half Day | Absent | On Leave | Holiday | Weekend
 *  - punctualityStatus (Timing Status): Early | On Time | Late | Early Leave | Late & Early Leave | null
 *  - workHours, lateMinutes, earlyLeaveMinutes, OT hours
 */
function evaluateAttendanceRow({
    dateStr, checkIn, lunchOut, lunchIn, checkOut,
    shift, settings = {}, isHoliday, isOnLeave = false, explicitStatus = null, explicitOT = {}
}) {
    const dt = new Date(`${dateStr}T00:00:00`);
    const dow = dt.getDay(); // 0=Sun..6=Sat
    const workSet = parseWorkingDaysSet(shift?.workingDays || '1,2,3,4,5,6');
    const isWorkingDay = workSet.has(dow);
    const isSatHalfDay = dow === 6 && Number(shift?.saturdayHalfDay) === 1;

    const isTwoPunch = settings?.attendancePunchMode === '2_punch';
    const startTimeStr = shift?.startTime || '08:30';
    const endTimeStr = isSatHalfDay && shift?.saturdayEndTime ? shift.saturdayEndTime : (shift?.endTime || '17:30');
    const tracksLunch = !isTwoPunch && !isSatHalfDay && Number(shift?.trackLunch ?? 1) === 1 && shift?.lunchOutTime && shift?.lunchInTime;

    const schedStart = timeToMinutes(startTimeStr);
    let schedEnd = timeToMinutes(endTimeStr);
    const isOvernight = Boolean(shift?.isOvernight) || (schedEnd < schedStart);
    if (isOvernight && schedEnd < schedStart) schedEnd += 24 * 60;

    const schedLunchOut = tracksLunch ? timeToMinutes(shift.lunchOutTime) : null;
    const schedLunchIn = tracksLunch ? timeToMinutes(shift.lunchInTime) : null;

    // Company-level attendance offsets (with shift-level grace fallback)
    const grace = Math.max(0, Number(shift?.graceMinutes ?? settings?.lateGraceMinutes ?? 15));
    const lunchGrace = Math.max(0, Number(settings?.lunchLateGraceMinutes ?? grace));
    const earlyArrivalOffset = Math.max(0, Number(settings?.earlyArrivalOffsetMinutes ?? 10));
    const earlyLeaveOffset = Math.max(0, Number(settings?.earlyLeaveOffsetMinutes ?? 5));
    const otMinOffset = Math.max(0, Number(settings?.overtimeMinOffsetMinutes ?? 15));
    const halfDayRatio = Math.min(0.9, Math.max(0.2, Number(settings?.halfDayThresholdPercent ?? 58) / 100));
    const flexTimeEnabled = Boolean(Number(settings?.flexTimeOffsetEnabled || 0));

    const breakMins = isSatHalfDay ? 0 : (tracksLunch && schedLunchOut !== null && schedLunchIn !== null
        ? Math.max(0, schedLunchIn - schedLunchOut)
        : Number(shift?.breakMinutes ?? 60));
    const expectedWorkMins = Math.max(60, (schedEnd - schedStart) - breakMins);

    const mIn = timeToMinutes(checkIn);
    const lOut = timeToMinutes(lunchOut);
    const lIn = timeToMinutes(lunchIn);
    let eOut = timeToMinutes(checkOut);
    if (eOut !== null && mIn !== null && eOut < mIn && isOvernight) {
        eOut += 24 * 60;
    }

    const hasMorningPunch = mIn !== null || lOut !== null;
    const hasAfternoonPunch = lIn !== null || eOut !== null;
    const hasAnyPunch = hasMorningPunch || hasAfternoonPunch;

    // 1. Compute Exact Work Hours:
    //    - Full day (Morning In + Evening Out): always deduct shift break (e.g. 60 min) when span > 5h,
    //      treating Lunch Out / Lunch In as recorded log timestamps so missing or short lunch punches
    //      never inflate hours past 8h or wrongly drop a full day to Half Day.
    //    - Morning-only (Morning In + Lunch Out) or Afternoon-only (Lunch In + Evening Out): Half Day session hours.
    let netWorkMins = 0;
    if (mIn !== null && eOut !== null && eOut > mIn) {
        const rawSpan = eOut - mIn;
        const deductBreak = (!isSatHalfDay && breakMins > 0 && rawSpan > 300) ? breakMins : 0;
        netWorkMins = Math.max(0, rawSpan - deductBreak);
    } else if (mIn !== null && lOut !== null && lOut > mIn) {
        netWorkMins = lOut - mIn;
    } else if (lIn !== null && eOut !== null && eOut > lIn) {
        netWorkMins = eOut - lIn;
    }
    const workHours = Math.round((netWorkMins / 60) * 100) / 100;

    // 2. Compute Late Minutes & Early Leave Minutes using Company Offsets
    let lateMinutes = 0;
    let earlyLeaveMinutes = 0;
    let arrivedEarly = false;

    if (hasAnyPunch && isWorkingDay && !isHoliday) {
        // Morning check-in vs shift start + late grace / early arrival offset
        if (mIn !== null) {
            if (mIn > schedStart + grace) {
                lateMinutes += (mIn - schedStart);
            } else if (mIn <= schedStart - earlyArrivalOffset && mIn < schedStart) {
                arrivedEarly = true;
            }
        }

        // Lunch check-out early check (respecting earlyLeaveOffset)
        if (lOut !== null && schedLunchOut !== null && lOut < (schedLunchOut - earlyLeaveOffset)) {
            earlyLeaveMinutes += (schedLunchOut - lOut);
        }

        // Afternoon / Lunch check-in late check (respecting lunchLateGraceMinutes)
        if (lIn !== null && schedLunchIn !== null) {
            if (lIn > schedLunchIn + lunchGrace) {
                lateMinutes += (lIn - schedLunchIn);
            } else if (mIn === null && lIn <= schedLunchIn - earlyArrivalOffset && lIn < schedLunchIn) {
                arrivedEarly = true;
            }
        }

        // Evening check-out early leave check (respecting earlyLeaveOffset)
        if (eOut !== null && eOut < (schedEnd - earlyLeaveOffset)) {
            earlyLeaveMinutes += (schedEnd - eOut);
        }

        // Optional Flex-Time Offset: staying extra past shift end offsets late arrival minutes
        if (flexTimeEnabled && lateMinutes > 0 && eOut !== null && eOut > schedEnd) {
            const extraEveningMins = eOut - schedEnd;
            lateMinutes = Math.max(0, lateMinutes - extraEveningMins);
        }
    }

    // 3. Overtime Hours (explicit OR auto-calculated when extra minutes >= overtimeMinOffsetMinutes)
    let otNormal = Number(explicitOT.overtimeNormalHrs || 0);
    let otNight = Number(explicitOT.overtimeNightHrs || 0);
    let otRest = Number(explicitOT.overtimeRestHrs || 0);
    let otHoliday = Number(explicitOT.overtimeHolidayHrs || 0);

    const hasExplicitOT = (otNormal + otNight + otRest + otHoliday) > 0;
    if (!hasExplicitOT && netWorkMins > 0) {
        if (isHoliday) {
            otHoliday = workHours;
        } else if (!isWorkingDay) {
            otRest = workHours;
        } else if (netWorkMins >= expectedWorkMins + otMinOffset && netWorkMins > expectedWorkMins) {
            const extraHrs = Math.round(((netWorkMins - expectedWorkMins) / 60) * 100) / 100;
            if (Number(shift?.isNightShift) === 1) {
                otNight = extraHrs;
            } else {
                otNormal = extraHrs;
            }
        }
    }

    // 4. Auto-Compute Primary Attendance Status
    const validPrimary = new Set(['Present', 'Half Day', 'Absent', 'On Leave', 'Holiday', 'Weekend']);
    let status = (explicitStatus && validPrimary.has(explicitStatus)) ? explicitStatus : null;

    if (!status) {
        if (hasAnyPunch) {
            const morningOnly = mIn !== null && lOut !== null && lIn === null && eOut === null;
            const afternoonOnly = mIn === null && lOut === null && lIn !== null && eOut !== null;
            const shortDurationHalfDay = !isSatHalfDay && netWorkMins > 0 && netWorkMins <= expectedWorkMins * halfDayRatio;

            if (!isSatHalfDay && (morningOnly || afternoonOnly || shortDurationHalfDay)) {
                status = 'Half Day';
            } else {
                status = 'Present';
            }
        } else if (isOnLeave) {
            status = 'On Leave';
        } else if (isHoliday) {
            status = 'Holiday';
        } else if (!isWorkingDay) {
            status = 'Weekend';
        } else {
            status = 'Absent';
        }
    }

    // 5. Auto-Compute Punctuality / Timing Status (whenever Present or Half Day)
    let punctualityStatus = null;
    if (status === 'Present' || status === 'Half Day') {
        if (lateMinutes > 0 && earlyLeaveMinutes > 0) {
            punctualityStatus = 'Late & Early Leave';
        } else if (lateMinutes > 0) {
            punctualityStatus = 'Late';
        } else if (earlyLeaveMinutes > 0) {
            punctualityStatus = 'Early Leave';
        } else if (arrivedEarly) {
            punctualityStatus = 'Early';
        } else if (hasAnyPunch) {
            punctualityStatus = 'On Time';
        }
    }

    return {
        checkIn: checkIn || null,
        lunchOut: lunchOut || null,
        lunchIn: lunchIn || null,
        checkOut: checkOut || null,
        workHours,
        lateMinutes,
        earlyLeaveMinutes,
        overtimeNormalHrs: otNormal,
        overtimeNightHrs: otNight,
        overtimeRestHrs: otRest,
        overtimeHolidayHrs: otHoliday,
        status,
        punctualityStatus
    };
}

// ─── DAILY / DATE-RANGE ATTENDANCE VIEW ─────────────────────────────────────
exports.getDailyAttendance = async (req, res) => {
    try {
        const today = toISODate(new Date());
        const singleDate = normalizeDate(req.query.date);
        let fromDate = normalizeDate(req.query.fromDate) || singleDate || today;
        let toDate = normalizeDate(req.query.toDate) || singleDate || fromDate;

        if (fromDate > toDate) {
            const tmp = fromDate;
            fromDate = toDate;
            toDate = tmp;
        }

        const datesInRange = [];
        const cursor = new Date(`${fromDate}T00:00:00`);
        const endDt = new Date(`${toDate}T00:00:00`);
        while (cursor <= endDt && datesInRange.length < 366) {
            datesInRange.push(toISODate(cursor));
            cursor.setDate(cursor.getDate() + 1);
        }
        if (datesInRange.length === 0) datesInRange.push(fromDate);
        const actualToDate = datesInRange[datesInRange.length - 1];

        const { departmentId, employeeId, status, punctuality } = req.query;
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(2000, Math.max(50, Number(req.query.limit) || 500));

        let empSql = `
            SELECT e.id, e.employeeCode, e.deviceUserId, e.firstName, e.lastName, e.fullNameAm,
                   d.id as departmentId, d.name as departmentName,
                   p.title as positionTitle,
                   s.id as shiftId, s.name as shiftName, s.startTime, s.endTime,
                   s.trackLunch, s.lunchOutTime, s.lunchInTime,
                   s.workingDays, s.graceMinutes, s.breakMinutes, s.saturdayHalfDay, s.saturdayEndTime
            FROM employees e
            LEFT JOIN departments d ON e.departmentId = d.id
            LEFT JOIN positions p ON e.positionId = p.id
            LEFT JOIN shifts s ON e.shiftId = s.id
            WHERE e.status IN ('Active', 'On Leave')
        `;
        const empParams = [];
        if (departmentId) {
            empSql += ' AND e.departmentId = ?';
            empParams.push(Number(departmentId));
        }
        if (employeeId) {
            empSql += ' AND e.id = ?';
            empParams.push(Number(employeeId));
        }
        empSql += ' ORDER BY e.employeeCode ASC';
        const [employees] = await db.query(empSql, empParams);

        const [logs] = await db.query(
            'SELECT * FROM attendance_logs WHERE attendanceDate BETWEEN ? AND ?',
            [fromDate, actualToDate]
        );
        const logMap = new Map();
        logs.forEach(l => {
            logMap.set(`${l.employeeId}_${toISODate(l.attendanceDate)}`, l);
        });

        const [leaves] = await db.query(`
            SELECT lr.employeeId, lr.startDate, lr.endDate, lt.name as leaveTypeName, lt.nameAm as leaveTypeNameAm
            FROM leave_requests lr
            JOIN leave_types lt ON lr.leaveTypeId = lt.id
            WHERE lr.status = 'Approved' AND lr.startDate <= ? AND lr.endDate >= ?
        `, [actualToDate, fromDate]);

        const leavesByEmp = new Map();
        for (const l of leaves) {
            const arr = leavesByEmp.get(l.employeeId) || [];
            arr.push({
                startISO: toISODate(l.startDate),
                endISO: toISODate(l.endDate),
                leaveTypeName: l.leaveTypeName,
                leaveTypeNameAm: l.leaveTypeNameAm
            });
            leavesByEmp.set(l.employeeId, arr);
        }

        const empWorkSets = new Map();
        for (const emp of employees) {
            empWorkSets.set(emp.id, parseWorkingDaysSet(emp.workingDays || '1,2,3,4,5,6'));
        }

        const [holidays] = await db.query(
            'SELECT holidayDate, name, nameAm FROM public_holidays WHERE holidayDate BETWEEN ? AND ?',
            [fromDate, actualToDate]
        );
        const holidayByDate = new Map();
        holidays.forEach(h => holidayByDate.set(toISODate(h.holidayDate), h));

        let records = [];
        const orderedDates = datesInRange.length > 1 ? [...datesInRange].reverse() : datesInRange;

        for (const dStr of orderedDates) {
            const dow = new Date(`${dStr}T00:00:00`).getDay();
            const holiday = holidayByDate.get(dStr) || null;

            for (const emp of employees) {
                const log = logMap.get(`${emp.id}_${dStr}`);
                const empLeaves = leavesByEmp.get(emp.id);
                const leave = empLeaves ? empLeaves.find(l => dStr >= l.startISO && dStr <= l.endISO) : null;
                const workSet = empWorkSets.get(emp.id);
                const isWorkDay = workSet.has(dow);

                if (log) {
                    const normalizedStatus = log.status === 'Late' ? 'Present' : log.status;
                    const normalizedPunc = log.punctualityStatus || (log.status === 'Late' ? 'Late' : (log.lateMinutes > 0 && log.earlyLeaveMinutes > 0 ? 'Late & Early Leave' : log.lateMinutes > 0 ? 'Late' : log.earlyLeaveMinutes > 0 ? 'Early Leave' : (normalizedStatus === 'Present' || normalizedStatus === 'Half Day' ? 'On Time' : null)));

                    records.push({
                        rowKey: `${emp.id}_${dStr}`,
                        id: log.id,
                        employeeId: emp.id,
                        employeeCode: emp.employeeCode,
                        deviceUserId: emp.deviceUserId,
                        employeeName: `${emp.firstName} ${emp.lastName}`,
                        fullNameAm: emp.fullNameAm,
                        departmentName: emp.departmentName || '-',
                        positionTitle: emp.positionTitle || '-',
                        shiftName: emp.shiftName || 'Default',
                        shiftTime: `${emp.startTime || '08:30'} - ${emp.endTime || '17:30'}`,
                        attendanceDate: dStr,
                        checkIn: log.checkIn,
                        lunchOut: log.lunchOut,
                        lunchIn: log.lunchIn,
                        checkOut: log.checkOut,
                        workHours: Number(log.workHours || 0),
                        lateMinutes: Number(log.lateMinutes || 0),
                        earlyLeaveMinutes: Number(log.earlyLeaveMinutes || 0),
                        overtimeNormalHrs: Number(log.overtimeNormalHrs || 0),
                        overtimeNightHrs: Number(log.overtimeNightHrs || 0),
                        overtimeRestHrs: Number(log.overtimeRestHrs || 0),
                        overtimeHolidayHrs: Number(log.overtimeHolidayHrs || 0),
                        totalOvertimeHrs: Number(log.overtimeNormalHrs || 0) + Number(log.overtimeNightHrs || 0) + Number(log.overtimeRestHrs || 0) + Number(log.overtimeHolidayHrs || 0),
                        status: normalizedStatus,
                        punctualityStatus: normalizedPunc,
                        source: log.source,
                        notes: log.notes || ''
                    });
                    continue;
                }

                let autoStatus = 'Absent';
                let autoNote = 'No check-in recorded';
                if (leave) {
                    autoStatus = 'On Leave';
                    autoNote = `${leave.leaveTypeName}`;
                } else if (holiday) {
                    autoStatus = 'Holiday';
                    autoNote = holiday.name;
                } else if (!isWorkDay) {
                    autoStatus = 'Weekend';
                    autoNote = 'Scheduled shift off-day';
                }

                records.push({
                    rowKey: `${emp.id}_${dStr}`,
                    id: null,
                    employeeId: emp.id,
                    employeeCode: emp.employeeCode,
                    deviceUserId: emp.deviceUserId,
                    employeeName: `${emp.firstName} ${emp.lastName}`,
                    fullNameAm: emp.fullNameAm,
                    departmentName: emp.departmentName || '-',
                    positionTitle: emp.positionTitle || '-',
                    shiftName: emp.shiftName || 'Default',
                    shiftTime: `${emp.startTime || '08:30'} - ${emp.endTime || '17:30'}`,
                    attendanceDate: dStr,
                    checkIn: null,
                    lunchOut: null,
                    lunchIn: null,
                    checkOut: null,
                    workHours: 0,
                    lateMinutes: 0,
                    earlyLeaveMinutes: 0,
                    overtimeNormalHrs: 0,
                    overtimeNightHrs: 0,
                    overtimeRestHrs: 0,
                    overtimeHolidayHrs: 0,
                    totalOvertimeHrs: 0,
                    status: autoStatus,
                    punctualityStatus: null,
                    source: 'Auto',
                    notes: autoNote
                });
            }
        }

        const singleHoliday = datesInRange.length === 1 ? holidayByDate.get(fromDate) : null;
        const summary = {
            date: fromDate,
            fromDate,
            toDate: actualToDate,
            daysCount: datesInRange.length,
            holidayName: singleHoliday ? `${singleHoliday.name}${singleHoliday.nameAm ? ` (${singleHoliday.nameAm})` : ''}` : null,
            totalEmployees: employees.length,
            totalRecords: records.length,
            present: records.filter(r => r.status === 'Present').length,
            halfDay: records.filter(r => r.status === 'Half Day').length,
            absent: records.filter(r => r.status === 'Absent').length,
            onLeave: records.filter(r => r.status === 'On Leave').length,
            holidayOrWeekend: records.filter(r => r.status === 'Holiday' || r.status === 'Weekend').length,
            early: records.filter(r => r.punctualityStatus === 'Early').length,
            onTime: records.filter(r => r.punctualityStatus === 'On Time').length,
            late: records.filter(r => r.punctualityStatus === 'Late' || r.punctualityStatus === 'Late & Early Leave').length,
            earlyLeave: records.filter(r => r.punctualityStatus === 'Early Leave' || r.punctualityStatus === 'Late & Early Leave').length,
            totalOvertimeHrs: Math.round(records.reduce((s, r) => s + r.totalOvertimeHrs, 0) * 100) / 100
        };

        if (status && status !== 'All') {
            records = records.filter(r => r.status === status);
        }
        if (punctuality && punctuality !== 'All') {
            records = records.filter(r => r.punctualityStatus === punctuality);
        }

        const totalRecords = records.length;
        const totalPages = Math.max(1, Math.ceil(totalRecords / limit));
        const safePage = Math.min(page, totalPages);
        const offset = (safePage - 1) * limit;
        const pagedRecords = records.slice(offset, offset + limit);

        const [[settingsRow]] = await db.query('SELECT attendancePunchMode FROM settings LIMIT 1').catch(() => [[{}]]);

        res.json({
            date: fromDate,
            fromDate,
            toDate: actualToDate,
            attendancePunchMode: settingsRow?.attendancePunchMode || '4_punch',
            summary,
            pagination: {
                page: safePage,
                limit,
                totalRecords,
                totalPages
            },
            records: pagedRecords
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── MANUAL DAILY ENTRY (AUTO-COMPUTES STATUS + PUNCTUALITY FROM 4 PUNCHES) ─
exports.saveManualAttendance = async (req, res) => {
    try {
        const b = req.body;
        if (!b.employeeId || !b.attendanceDate) {
            return res.status(400).json({ message: 'Employee and Attendance Date are required' });
        }
        const dateStr = normalizeDate(b.attendanceDate);
        const [[emp]] = await db.query(`
            SELECT e.*, s.startTime, s.endTime, s.trackLunch, s.lunchOutTime, s.lunchInTime,
                   s.breakMinutes, s.graceMinutes, s.workingDays, s.saturdayHalfDay, s.saturdayEndTime,
                   s.isNightShift, s.isOvernight
            FROM employees e
            LEFT JOIN shifts s ON e.shiftId = s.id
            WHERE e.id = ?
        `, [b.employeeId]);
        if (!emp) return res.status(404).json({ message: 'Employee not found' });

        const [holidays] = await db.query('SELECT id FROM public_holidays WHERE holidayDate = ?', [dateStr]);
        const [leaves] = await db.query(
            "SELECT id FROM leave_requests WHERE employeeId = ? AND status = 'Approved' AND ? BETWEEN startDate AND endDate",
            [b.employeeId, dateStr]
        );
        const [[settings]] = await db.query('SELECT * FROM settings LIMIT 1');

        // If status is 'Auto' or empty, auto-calculate from the 4 punches!
        const forcedStatus = (!b.status || b.status === 'Auto') ? null : b.status;

        const computed = evaluateAttendanceRow({
            dateStr,
            checkIn: normalizeTime(b.checkIn),
            lunchOut: normalizeTime(b.lunchOut),
            lunchIn: normalizeTime(b.lunchIn),
            checkOut: normalizeTime(b.checkOut),
            shift: emp,
            settings: settings || {},
            isHoliday: holidays.length > 0,
            isOnLeave: leaves.length > 0,
            explicitStatus: forcedStatus,
            explicitOT: {
                overtimeNormalHrs: b.overtimeNormalHrs,
                overtimeNightHrs: b.overtimeNightHrs,
                overtimeRestHrs: b.overtimeRestHrs,
                overtimeHolidayHrs: b.overtimeHolidayHrs
            }
        });

        await db.query(`
            INSERT INTO attendance_logs (
                employeeId, attendanceDate, checkIn, lunchOut, lunchIn, checkOut,
                workHours, lateMinutes, earlyLeaveMinutes,
                overtimeNormalHrs, overtimeNightHrs, overtimeRestHrs, overtimeHolidayHrs,
                status, punctualityStatus, source, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Manual', ?)
            ON DUPLICATE KEY UPDATE
                checkIn=VALUES(checkIn), lunchOut=VALUES(lunchOut), lunchIn=VALUES(lunchIn), checkOut=VALUES(checkOut),
                workHours=VALUES(workHours), lateMinutes=VALUES(lateMinutes), earlyLeaveMinutes=VALUES(earlyLeaveMinutes),
                overtimeNormalHrs=VALUES(overtimeNormalHrs), overtimeNightHrs=VALUES(overtimeNightHrs),
                overtimeRestHrs=VALUES(overtimeRestHrs), overtimeHolidayHrs=VALUES(overtimeHolidayHrs),
                status=VALUES(status), punctualityStatus=VALUES(punctualityStatus), source='Manual', notes=VALUES(notes)
        `, [
            b.employeeId, dateStr, computed.checkIn, computed.lunchOut, computed.lunchIn, computed.checkOut,
            computed.workHours, computed.lateMinutes, computed.earlyLeaveMinutes,
            computed.overtimeNormalHrs, computed.overtimeNightHrs, computed.overtimeRestHrs, computed.overtimeHolidayHrs,
            computed.status, computed.punctualityStatus, b.notes || null
        ]);

        res.json({ message: 'Attendance record saved', data: computed });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── SMART 4-PUNCH EXCEL / CSV / ZKTECO / HIKVISION IMPORTER ────────────────
exports.importAttendanceRows = async (req, res) => {
    try {
        const { rows = [], fileName = 'attendance_import.xlsx', sourceType = 'Excel Import', defaultDate = null, previewOnly = false } = req.body;
        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({ message: 'No attendance rows found in the uploaded file.' });
        }

        const [employees] = await db.query(`
            SELECT e.*, s.startTime, s.endTime, s.trackLunch, s.lunchOutTime, s.lunchInTime,
                   s.breakMinutes, s.graceMinutes, s.workingDays, s.saturdayHalfDay, s.saturdayEndTime,
                   s.isNightShift, s.isOvernight
            FROM employees e
            LEFT JOIN shifts s ON e.shiftId = s.id
        `);
        const empByCode = new Map();
        const empByDevice = new Map();
        const empByName = new Map();
        employees.forEach(e => {
            if (e.employeeCode) empByCode.set(String(e.employeeCode).trim().toLowerCase(), e);
            if (e.deviceUserId) empByDevice.set(String(e.deviceUserId).trim().toLowerCase(), e);
            empByName.set(`${e.firstName} ${e.lastName}`.trim().toLowerCase(), e);
        });

        const [holidays] = await db.query('SELECT holidayDate FROM public_holidays');
        const holidaySet = new Set(holidays.map(h => toISODate(h.holidayDate)));
        const [[settings]] = await db.query('SELECT * FROM settings LIMIT 1');
        const importOffsetMins = Number(settings?.importTimeOffsetMinutes || 0);
        const dupPunchGapMins = Math.max(0, Number(settings?.duplicatePunchMinutes ?? 10));

        const pick = (obj, patterns) => {
            for (const key of Object.keys(obj)) {
                const cleanKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
                if (patterns.some(p => cleanKey === p || cleanKey.includes(p))) {
                    const v = obj[key];
                    if (v !== undefined && v !== null && String(v).trim() !== '') return v;
                }
            }
            return null;
        };

        const grouped = new Map();
        const unmatched = [];

        for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            const idVal = pick(r, ['employeecode', 'empcode', 'empno', 'deviceuserid', 'acno', 'userid', 'badge', 'pin', 'cardno', 'staffid']);
            const nameVal = pick(r, ['employeename', 'fullname', 'name']);

            let emp = null;
            if (idVal !== null) {
                const key = String(idVal).trim().toLowerCase();
                emp = empByCode.get(key) || empByDevice.get(key);
            }
            if (!emp && nameVal !== null) {
                emp = empByName.get(String(nameVal).trim().toLowerCase());
            }

            if (!emp) {
                unmatched.push({ rowNumber: i + 2, identifier: idVal || nameVal || '(empty)', reason: 'Employee not found by Code, Device ID, or Name' });
                continue;
            }

            const dateTimeVal = pick(r, ['datetime', 'punchtime', 'timestamp', 'clocktime', 'recordtime']);
            const dateStr = normalizeDate(pick(r, ['attendancedate', 'date', 'workdate', 'day'])) || (dateTimeVal ? normalizeDate(dateTimeVal) : null) || normalizeDate(defaultDate);
            if (!dateStr) {
                unmatched.push({ rowNumber: i + 2, identifier: emp.employeeCode, reason: 'Invalid or missing Date' });
                continue;
            }

            // Detect 4 explicit time columns (Morning In, Lunch Out, Lunch In / Afternoon In, Evening Out)
            // Apply company Biometric / Import Time Offset (e.g. +6h Ethiopian Habesha clock or +3h UTC -> EAT)
            const inTime = applyTimeOffset(normalizeTime(pick(r, ['morningin', 'checkin', 'clockin', 'timein', 'firstin', 'in1'])), importOffsetMins);
            const lunchOutTime = applyTimeOffset(normalizeTime(pick(r, ['lunchout', 'breakout', 'morningout', 'out1'])), importOffsetMins);
            const lunchInTime = applyTimeOffset(normalizeTime(pick(r, ['lunchin', 'breakin', 'afternoonin', 'in2'])), importOffsetMins);
            const outTime = applyTimeOffset(normalizeTime(pick(r, ['eveningout', 'checkout', 'clockout', 'timeout', 'lastout', 'out2'])), importOffsetMins);

            const hasExplicitSlots = Boolean(inTime || lunchOutTime || lunchInTime || outTime);
            const rawPunchTime = (!hasExplicitSlots && dateTimeVal) ? normalizeTime(dateTimeVal) : (!hasExplicitSlots ? normalizeTime(pick(r, ['time'])) : null);
            const punchOnlyTime = applyTimeOffset(rawPunchTime, importOffsetMins);

            const explicitStatus = pick(r, ['status', 'attendancestatus']);
            const otNormal = Number(pick(r, ['otnormal', 'overtimenormal', 'normalot', 'ot15']) || 0);
            const otNight = Number(pick(r, ['otnight', 'overtimenight', 'nightot', 'ot175']) || 0);
            const otRest = Number(pick(r, ['otrest', 'overtimerest', 'restot', 'ot20']) || 0);
            const otHoliday = Number(pick(r, ['otholiday', 'overtimeholiday', 'holidayot', 'ot25']) || 0);
            const notes = pick(r, ['notes', 'remark', 'comment']);

            const groupKey = `${emp.id}_${dateStr}`;
            if (!grouped.has(groupKey)) {
                grouped.set(groupKey, {
                    emp,
                    dateStr,
                    times: [],
                    checkIn: inTime,
                    lunchOut: lunchOutTime,
                    lunchIn: lunchInTime,
                    checkOut: outTime,
                    explicitStatus: explicitStatus ? String(explicitStatus).trim() : null,
                    explicitOT: { overtimeNormalHrs: otNormal, overtimeNightHrs: otNight, overtimeRestHrs: otRest, overtimeHolidayHrs: otHoliday },
                    notes: notes ? String(notes).trim() : null
                });
            } else {
                const g = grouped.get(groupKey);
                if (inTime && (!g.checkIn || inTime < g.checkIn)) g.checkIn = inTime;
                if (lunchOutTime) g.lunchOut = lunchOutTime;
                if (lunchInTime) g.lunchIn = lunchInTime;
                if (outTime && (!g.checkOut || outTime > g.checkOut)) g.checkOut = outTime;
                if (otNormal) g.explicitOT.overtimeNormalHrs = otNormal;
                if (otNight) g.explicitOT.overtimeNightHrs = otNight;
                if (otRest) g.explicitOT.overtimeRestHrs = otRest;
                if (otHoliday) g.explicitOT.overtimeHolidayHrs = otHoliday;
                if (explicitStatus) g.explicitStatus = String(explicitStatus).trim();
            }
            if (punchOnlyTime) {
                grouped.get(groupKey).times.push(punchOnlyTime);
            }
        }

        const processed = [];
        let minDate = null, maxDate = null;

        for (const item of grouped.values()) {
            let finalIn = item.checkIn;
            let finalLunchOut = item.lunchOut;
            let finalLunchIn = item.lunchIn;
            let finalOut = item.checkOut;

            // Map raw biometric punches (1, 2, 3, or 4+ punches) cleanly based on company punch mode
            // Debounce accidental double-scans within company duplicatePunchMinutes!
            const isTwoPunchMode = settings?.attendancePunchMode === '2_punch';
            if (item.times.length > 0) {
                const uniqueSorted = dedupeSortedPunches([...new Set(item.times)].sort(), dupPunchGapMins);
                if (isTwoPunchMode) {
                    if (uniqueSorted.length === 1) {
                        if (!finalIn) finalIn = uniqueSorted[0];
                    } else {
                        if (!finalIn) finalIn = uniqueSorted[0];
                        if (!finalOut) finalOut = uniqueSorted[uniqueSorted.length - 1];
                    }
                    finalLunchOut = null;
                    finalLunchIn = null;
                } else if (uniqueSorted.length === 1) {
                    if (!finalIn) finalIn = uniqueSorted[0];
                } else if (uniqueSorted.length === 2) {
                    if (!finalIn) finalIn = uniqueSorted[0];
                    // If 2nd punch is around lunch time (< 13:30) on a 4-punch shift, treat as Lunch Out (Half Day); else Evening Out
                    const secondMins = timeToMinutes(uniqueSorted[1]);
                    const schedLunchIn = timeToMinutes(item.emp.lunchInTime || '13:30');
                    if (Number(item.emp.trackLunch) === 1 && secondMins !== null && schedLunchIn !== null && secondMins <= schedLunchIn && !finalLunchOut) {
                        finalLunchOut = uniqueSorted[1];
                    } else if (!finalOut) {
                        finalOut = uniqueSorted[1];
                    }
                } else if (uniqueSorted.length === 3) {
                    if (!finalIn) finalIn = uniqueSorted[0];
                    if (!finalLunchOut) finalLunchOut = uniqueSorted[1];
                    if (!finalLunchIn) finalLunchIn = uniqueSorted[2];
                } else {
                    if (!finalIn) finalIn = uniqueSorted[0];
                    if (!finalLunchOut) finalLunchOut = uniqueSorted[1];
                    if (!finalLunchIn) finalLunchIn = uniqueSorted[2];
                    if (!finalOut) finalOut = uniqueSorted[uniqueSorted.length - 1];
                }
            }

            // Merge with existing DB record (supports uploading Morning + Lunch + Evening files separately!)
            const [existing] = await db.query(
                'SELECT checkIn, lunchOut, lunchIn, checkOut FROM attendance_logs WHERE employeeId = ? AND attendanceDate = ?',
                [item.emp.id, item.dateStr]
            );
            if (existing.length > 0) {
                const ex = existing[0];
                if (ex.checkIn && (!finalIn || ex.checkIn < finalIn)) finalIn = ex.checkIn;
                if (ex.lunchOut && !finalLunchOut) finalLunchOut = ex.lunchOut;
                if (ex.lunchIn && !finalLunchIn) finalLunchIn = ex.lunchIn;
                if (ex.checkOut && (!finalOut || ex.checkOut > finalOut)) finalOut = ex.checkOut;
            }

            // Always auto-calculate status & punctuality from times unless explicitly marked On Leave / Holiday / Weekend / Absent
            const explicitForced = item.explicitStatus && ['On Leave', 'Holiday', 'Weekend', 'Absent'].includes(item.explicitStatus)
                ? item.explicitStatus
                : null;

            const evaluated = evaluateAttendanceRow({
                dateStr: item.dateStr,
                checkIn: finalIn,
                lunchOut: finalLunchOut,
                lunchIn: finalLunchIn,
                checkOut: finalOut,
                shift: item.emp,
                settings: settings || {},
                isHoliday: holidaySet.has(item.dateStr),
                explicitStatus: explicitForced,
                explicitOT: item.explicitOT
            });

            if (!minDate || item.dateStr < minDate) minDate = item.dateStr;
            if (!maxDate || item.dateStr > maxDate) maxDate = item.dateStr;

            processed.push({
                employeeId: item.emp.id,
                employeeCode: item.emp.employeeCode,
                employeeName: `${item.emp.firstName} ${item.emp.lastName}`,
                attendanceDate: item.dateStr,
                ...evaluated,
                notes: item.notes
            });
        }

        if (previewOnly) {
            return res.json({
                preview: true,
                totalInputRows: rows.length,
                matchedCount: processed.length,
                unmatchedCount: unmatched.length,
                dateFrom: minDate,
                dateTo: maxDate,
                records: processed,
                unmatched
            });
        }

        const [batchRes] = await db.query(
            `INSERT INTO attendance_imports (fileName, sourceType, dateFrom, dateTo, totalRows, importedRows, skippedRows, importedBy)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [fileName, sourceType, minDate, maxDate, rows.length, processed.length, unmatched.length, req.user?.username || 'admin']
        );
        const batchId = batchRes.insertId;

        for (const rec of processed) {
            await db.query(`
                INSERT INTO attendance_logs (
                    employeeId, attendanceDate, checkIn, lunchOut, lunchIn, checkOut,
                    workHours, lateMinutes, earlyLeaveMinutes,
                    overtimeNormalHrs, overtimeNightHrs, overtimeRestHrs, overtimeHolidayHrs,
                    status, punctualityStatus, source, importBatchId, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    checkIn=VALUES(checkIn), lunchOut=VALUES(lunchOut), lunchIn=VALUES(lunchIn), checkOut=VALUES(checkOut),
                    workHours=VALUES(workHours), lateMinutes=VALUES(lateMinutes), earlyLeaveMinutes=VALUES(earlyLeaveMinutes),
                    overtimeNormalHrs=VALUES(overtimeNormalHrs), overtimeNightHrs=VALUES(overtimeNightHrs),
                    overtimeRestHrs=VALUES(overtimeRestHrs), overtimeHolidayHrs=VALUES(overtimeHolidayHrs),
                    status=VALUES(status), punctualityStatus=VALUES(punctualityStatus),
                    source=VALUES(source), importBatchId=VALUES(importBatchId),
                    notes=COALESCE(VALUES(notes), notes)
            `, [
                rec.employeeId, rec.attendanceDate, rec.checkIn, rec.lunchOut, rec.lunchIn, rec.checkOut,
                rec.workHours, rec.lateMinutes, rec.earlyLeaveMinutes,
                rec.overtimeNormalHrs, rec.overtimeNightHrs, rec.overtimeRestHrs, rec.overtimeHolidayHrs,
                rec.status, rec.punctualityStatus, sourceType, batchId, rec.notes
            ]);
        }

        res.status(201).json({
            batchId,
            importedCount: processed.length,
            unmatchedCount: unmatched.length,
            dateFrom: minDate,
            dateTo: maxDate,
            message: `Successfully imported ${processed.length} attendance record(s)!`
        });
    } catch (e) {
        console.error('[ATTENDANCE IMPORT ERROR]', e);
        res.status(500).json({ error: e.message });
    }
};

exports.getImportBatches = async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM attendance_imports ORDER BY id DESC LIMIT 50');
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.rollbackImportBatch = async (req, res) => {
    try {
        const batchId = Number(req.params.id);
        await db.query('DELETE FROM attendance_logs WHERE importBatchId = ?', [batchId]);
        await db.query('DELETE FROM attendance_imports WHERE id = ?', [batchId]);
        res.json({ message: 'Import batch rolled back and attendance records removed.' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.downloadTemplate = async (req, res) => {
    try {
        const [[settings]] = await db.query('SELECT attendancePunchMode FROM settings LIMIT 1').catch(() => [[{}]]);
        const isTwoPunch = settings?.attendancePunchMode === '2_punch';
        const [emps] = await db.query("SELECT employeeCode, deviceUserId, firstName, lastName FROM employees WHERE status='Active' ORDER BY id ASC LIMIT 20");
        const today = toISODate(new Date());
        const makeRow = (code, devId, name) => isTwoPunch
            ? {
                'Employee Code': code,
                'Device User ID': devId,
                'Employee Name': name,
                'Date': today,
                'Check In': '08:30',
                'Check Out': '17:30',
                'OT Normal (1.5x)': 0,
                'OT Night (1.75x)': 0,
                'OT Rest (2.0x)': 0,
                'OT Holiday (2.5x)': 0,
                'Notes': ''
            }
            : {
                'Employee Code': code,
                'Device User ID': devId,
                'Employee Name': name,
                'Date': today,
                'Morning In': '08:30',
                'Lunch Out': '12:30',
                'Lunch In': '13:30',
                'Evening Out': '17:30',
                'OT Normal (1.5x)': 0,
                'OT Night (1.75x)': 0,
                'OT Rest (2.0x)': 0,
                'OT Holiday (2.5x)': 0,
                'Notes': ''
            };
        const sampleRows = emps.length > 0
            ? emps.map(e => makeRow(e.employeeCode, e.deviceUserId || '', `${e.firstName} ${e.lastName}`))
            : [makeRow('EMP-001', '1', 'Sample Employee')];

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(sampleRows);
        XLSX.utils.book_append_sheet(wb, ws, 'DailyAttendance');
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Disposition', 'attachment; filename="HRV1_Attendance_Template.xlsx"');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(buf);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.evaluateAttendanceRow = evaluateAttendanceRow;
exports.applyTimeOffset = applyTimeOffset;
exports.dedupeSortedPunches = dedupeSortedPunches;
