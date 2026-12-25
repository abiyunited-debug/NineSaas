const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const { toISODate } = require('../helpers/ethiopianLeave');
const {
    evaluateAttendanceRow,
    applyTimeOffset,
    dedupeSortedPunches
} = require('./attendanceController');

const DOWNLOADS_DIR = path.join(__dirname, '..', '..', '..', 'downloads');
const AGENT_EXE_NAME = 'HRV1-ZK-Bridge.exe';

async function ensureSyncToken() {
    const [rows] = await db.query('SELECT id, companyName, deviceSyncToken FROM settings LIMIT 1');
    if (rows.length === 0) return { id: null, companyName: 'Nine HR', token: null };
    let token = rows[0].deviceSyncToken;
    if (!token) {
        token = 'hrv1_' + crypto.randomBytes(20).toString('hex');
        await db.query('UPDATE settings SET deviceSyncToken = ? WHERE id = ?', [token, rows[0].id]);
    }
    return { id: rows[0].id, companyName: rows[0].companyName || 'Nine HR', token };
}

async function verifySyncToken(req) {
    const provided = String(
        req.headers['x-sync-token'] ||
        req.body?.syncToken ||
        req.query?.syncToken ||
        ''
    ).trim();
    if (!provided) return { ok: false, message: 'Missing X-Sync-Token header.' };
    const cfg = await ensureSyncToken();
    if (!cfg.token || provided !== cfg.token) {
        return { ok: false, message: 'Invalid Sync Token. Copy the latest token from HRV1 → Attendance → Biometric Bridge.' };
    }
    return { ok: true, companyName: cfg.companyName };
}

function parseTimestampParts(raw) {
    if (!raw) return { dateStr: null, timeStr: null };
    const s = String(raw).trim();
    // ISO or "YYYY-MM-DD HH:MM:SS"
    const m = s.match(/^(\d{4}-\d{2}-\d{2})[T\s]+(\d{1,2}):(\d{2})/);
    if (m) {
        return {
            dateStr: m[1],
            timeStr: `${String(Number(m[2])).padStart(2, '0')}:${m[3]}`
        };
    }
    const dt = new Date(s);
    if (!isNaN(dt.getTime())) {
        return {
            dateStr: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
            timeStr: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
        };
    }
    return { dateStr: null, timeStr: null };
}

function timeToMinutes(t) {
    if (!t) return null;
    const parts = String(t).split(':').map(Number);
    if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
    return parts[0] * 60 + parts[1];
}

// ─── ADMIN ENDPOINTS (JWT Protected) ────────────────────────────────────────
exports.getBridgeConfig = async (req, res) => {
    try {
        const cfg = await ensureSyncToken();
        const [devices] = await db.query('SELECT * FROM biometric_devices ORDER BY lastSyncAt DESC, id DESC');
        const exePath = path.join(DOWNLOADS_DIR, AGENT_EXE_NAME);
        const downloadReady = fs.existsSync(exePath);
        const downloadSizeBytes = downloadReady ? fs.statSync(exePath).size : 0;

        res.json({
            companyName: cfg.companyName,
            syncToken: cfg.token,
            devices,
            downloadReady,
            downloadFileName: AGENT_EXE_NAME,
            downloadSizeBytes
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.regenerateSyncToken = async (req, res) => {
    try {
        const newToken = 'hrv1_' + crypto.randomBytes(20).toString('hex');
        const [rows] = await db.query('SELECT id FROM settings LIMIT 1');
        if (rows.length > 0) {
            await db.query('UPDATE settings SET deviceSyncToken = ? WHERE id = ?', [newToken, rows[0].id]);
        }
        res.json({ syncToken: newToken, message: 'New Sync Token generated. Update it in your local HRV1-ZK-Bridge agent.' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteBridgeDevice = async (req, res) => {
    try {
        await db.query('DELETE FROM biometric_devices WHERE id = ?', [req.params.id]);
        res.json({ message: 'Device removed from monitor list' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.downloadBridgeAgent = async (req, res) => {
    try {
        const exePath = path.join(DOWNLOADS_DIR, AGENT_EXE_NAME);
        if (!fs.existsSync(exePath)) {
            return res.status(404).json({
                message: 'HRV1-ZK-Bridge.exe has not been built yet. Run `npm run build:exe` inside HRV1/zk-bridge.'
            });
        }
        res.download(exePath, AGENT_EXE_NAME);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// ─── LOCAL BRIDGE AGENT ENDPOINTS (X-Sync-Token Protected) ──────────────────
exports.bridgePing = async (req, res) => {
    try {
        const auth = await verifySyncToken(req);
        if (!auth.ok) return res.status(401).json({ ok: false, message: auth.message });

        const { deviceName, ipAddress, port = 4370, model = 'ZKTeco U350', serialNumber = null, status = 'Online', error = null } = req.body || {};
        if (ipAddress) {
            await db.query(`
                INSERT INTO biometric_devices (deviceName, ipAddress, port, model, serialNumber, lastHeartbeatAt, lastStatus, lastError)
                VALUES (?, ?, ?, ?, ?, NOW(), ?, ?)
                ON DUPLICATE KEY UPDATE
                    deviceName = VALUES(deviceName),
                    model = COALESCE(VALUES(model), model),
                    serialNumber = COALESCE(VALUES(serialNumber), serialNumber),
                    lastHeartbeatAt = NOW(),
                    lastStatus = VALUES(lastStatus),
                    lastError = VALUES(lastError)
            `, [deviceName || `ZKTeco (${ipAddress})`, ipAddress, Number(port) || 4370, model, serialNumber, status, error]);
        }

        res.json({
            ok: true,
            companyName: auth.companyName,
            serverTime: new Date().toISOString()
        });
    } catch (e) {
        res.status(500).json({ ok: false, error: e.message });
    }
};

exports.bridgeSyncPunches = async (req, res) => {
    try {
        const auth = await verifySyncToken(req);
        if (!auth.ok) return res.status(401).json({ ok: false, message: auth.message });

        const {
            deviceName = 'ZKTeco U350',
            ipAddress = '0.0.0.0',
            port = 4370,
            model = 'ZKTeco U350',
            serialNumber = null,
            punches = [],
            batchId: incomingBatchId = null
        } = req.body || {};

        if (!Array.isArray(punches)) {
            return res.status(400).json({ ok: false, message: '`punches` must be an array.' });
        }

        // Record device heartbeat immediately
        await db.query(`
            INSERT INTO biometric_devices (deviceName, ipAddress, port, model, serialNumber, lastHeartbeatAt, lastStatus, lastError)
            VALUES (?, ?, ?, ?, ?, NOW(), 'Online', NULL)
            ON DUPLICATE KEY UPDATE
                deviceName = VALUES(deviceName),
                model = COALESCE(VALUES(model), model),
                serialNumber = COALESCE(VALUES(serialNumber), serialNumber),
                lastHeartbeatAt = NOW(),
                lastStatus = 'Online',
                lastError = NULL
        `, [deviceName, ipAddress, Number(port) || 4370, model, serialNumber]);

        if (punches.length === 0) {
            return res.json({ ok: true, matchedCount: 0, unmatchedCount: 0, message: 'Heartbeat OK (0 new punches).' });
        }

        const [employees] = await db.query(`
            SELECT e.*, s.startTime, s.endTime, s.trackLunch, s.lunchOutTime, s.lunchInTime,
                   s.breakMinutes, s.graceMinutes, s.workingDays, s.saturdayHalfDay, s.saturdayEndTime,
                   s.isNightShift, s.isOvernight
            FROM employees e
            LEFT JOIN shifts s ON e.shiftId = s.id
        `);
        const empByDevice = new Map();
        const empByCode = new Map();
        employees.forEach(e => {
            if (e.deviceUserId) empByDevice.set(String(e.deviceUserId).trim().toLowerCase(), e);
            if (e.employeeCode) empByCode.set(String(e.employeeCode).trim().toLowerCase(), e);
        });

        const [holidays] = await db.query('SELECT holidayDate FROM public_holidays');
        const holidaySet = new Set(holidays.map(h => toISODate(h.holidayDate)));
        const [[settings]] = await db.query('SELECT * FROM settings LIMIT 1');
        const importOffsetMins = Number(settings?.importTimeOffsetMinutes || 0);
        const dupPunchGapMins = Math.max(0, Number(settings?.duplicatePunchMinutes ?? 10));

        const grouped = new Map();
        const unmatchedIds = new Set();

        for (const p of punches) {
            const rawId = String(p.deviceUserId ?? p.userId ?? p.uid ?? '').trim();
            if (!rawId) continue;
            const key = rawId.toLowerCase();
            const emp = empByDevice.get(key) || empByCode.get(key);
            if (!emp) {
                unmatchedIds.add(rawId);
                continue;
            }
            const { dateStr, timeStr } = parseTimestampParts(p.timestamp || p.recordTime || p.time);
            if (!dateStr || !timeStr) continue;

            const shiftedTime = applyTimeOffset(timeStr, importOffsetMins);
            const gKey = `${emp.id}_${dateStr}`;
            if (!grouped.has(gKey)) {
                grouped.set(gKey, { emp, dateStr, times: [] });
            }
            if (shiftedTime) grouped.get(gKey).times.push(shiftedTime);
        }

        const normTime = (t) => (t ? String(t).trim().slice(0, 5) : null);
        const processed = [];
        let skippedExistingCount = 0;
        let minDate = null, maxDate = null;

        for (const item of grouped.values()) {
            // Merge with existing punches in DB for that employee+date
            const [existing] = await db.query(
                'SELECT checkIn, lunchOut, lunchIn, checkOut FROM attendance_logs WHERE employeeId = ? AND attendanceDate = ?',
                [item.emp.id, item.dateStr]
            );
            const allTimes = [...item.times];
            const ex = existing.length > 0 ? existing[0] : null;
            if (ex) {
                if (ex.checkIn) allTimes.push(normTime(ex.checkIn));
                if (ex.lunchOut) allTimes.push(normTime(ex.lunchOut));
                if (ex.lunchIn) allTimes.push(normTime(ex.lunchIn));
                if (ex.checkOut) allTimes.push(normTime(ex.checkOut));
            }

            const uniqueSorted = dedupeSortedPunches([...new Set(allTimes)].sort(), dupPunchGapMins);
            const isTwoPunchMode = settings?.attendancePunchMode === '2_punch';
            let finalIn = null, finalLunchOut = null, finalLunchIn = null, finalOut = null;

            if (isTwoPunchMode) {
                if (uniqueSorted.length === 1) {
                    finalIn = uniqueSorted[0];
                } else if (uniqueSorted.length >= 2) {
                    finalIn = uniqueSorted[0];
                    finalOut = uniqueSorted[uniqueSorted.length - 1];
                }
            } else if (uniqueSorted.length === 1) {
                finalIn = uniqueSorted[0];
            } else if (uniqueSorted.length === 2) {
                finalIn = uniqueSorted[0];
                const secondMins = timeToMinutes(uniqueSorted[1]);
                const schedLunchIn = timeToMinutes(item.emp.lunchInTime || '13:30');
                if (Number(item.emp.trackLunch) === 1 && secondMins !== null && schedLunchIn !== null && secondMins <= schedLunchIn) {
                    finalLunchOut = uniqueSorted[1];
                } else {
                    finalOut = uniqueSorted[1];
                }
            } else if (uniqueSorted.length === 3) {
                finalIn = uniqueSorted[0];
                finalLunchOut = uniqueSorted[1];
                finalOut = uniqueSorted[2];
            } else if (uniqueSorted.length >= 4) {
                finalIn = uniqueSorted[0];
                finalLunchOut = uniqueSorted[1];
                finalLunchIn = uniqueSorted[2];
                finalOut = uniqueSorted[uniqueSorted.length - 1];
            }

            // Skip unchanged employee-day rows so re-imports never duplicate batches or overwrite existing logs
            if (
                ex &&
                normTime(ex.checkIn) === normTime(finalIn) &&
                normTime(ex.lunchOut) === normTime(finalLunchOut) &&
                normTime(ex.lunchIn) === normTime(finalLunchIn) &&
                normTime(ex.checkOut) === normTime(finalOut)
            ) {
                skippedExistingCount++;
                continue;
            }

            const evaluated = evaluateAttendanceRow({
                dateStr: item.dateStr,
                checkIn: finalIn,
                lunchOut: finalLunchOut,
                lunchIn: finalLunchIn,
                checkOut: finalOut,
                shift: item.emp,
                settings: settings || {},
                isHoliday: holidaySet.has(item.dateStr)
            });

            if (!minDate || item.dateStr < minDate) minDate = item.dateStr;
            if (!maxDate || item.dateStr > maxDate) maxDate = item.dateStr;

            processed.push({
                employeeId: item.emp.id,
                attendanceDate: item.dateStr,
                ...evaluated
            });
        }

        let batchId = incomingBatchId ? Number(incomingBatchId) : null;
        if (processed.length > 0) {
            let reusedBatch = false;
            if (batchId) {
                const [updRes] = await db.query(
                    `UPDATE attendance_imports
                     SET dateFrom = CASE WHEN dateFrom IS NULL THEN ? ELSE LEAST(dateFrom, ?) END,
                         dateTo = CASE WHEN dateTo IS NULL THEN ? ELSE GREATEST(dateTo, ?) END,
                         totalRows = totalRows + ?,
                         importedRows = importedRows + ?,
                         skippedRows = skippedRows + ?
                     WHERE id = ?`,
                    [minDate, minDate, maxDate, maxDate, punches.length, processed.length, unmatchedIds.size + skippedExistingCount, batchId]
                );
                reusedBatch = updRes.affectedRows > 0;
            }
            if (!reusedBatch) {
                const [batchRes] = await db.query(
                    `INSERT INTO attendance_imports (fileName, sourceType, dateFrom, dateTo, totalRows, importedRows, skippedRows, importedBy)
                     VALUES (?, 'ZKTeco Bridge', ?, ?, ?, ?, ?, ?)`,
                    [`${deviceName} (${ipAddress})`, minDate, maxDate, punches.length, processed.length, unmatchedIds.size + skippedExistingCount, 'ZK-Bridge']
                );
                batchId = batchRes.insertId;
            }

            for (const rec of processed) {
                await db.query(`
                    INSERT INTO attendance_logs (
                        employeeId, attendanceDate, checkIn, lunchOut, lunchIn, checkOut,
                        workHours, lateMinutes, earlyLeaveMinutes,
                        overtimeNormalHrs, overtimeNightHrs, overtimeRestHrs, overtimeHolidayHrs,
                        status, punctualityStatus, source, importBatchId, notes
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ZKTeco Bridge', ?, ?)
                    ON DUPLICATE KEY UPDATE
                        checkIn=VALUES(checkIn), lunchOut=VALUES(lunchOut), lunchIn=VALUES(lunchIn), checkOut=VALUES(checkOut),
                        workHours=VALUES(workHours), lateMinutes=VALUES(lateMinutes), earlyLeaveMinutes=VALUES(earlyLeaveMinutes),
                        overtimeNormalHrs=VALUES(overtimeNormalHrs), overtimeNightHrs=VALUES(overtimeNightHrs),
                        overtimeRestHrs=VALUES(overtimeRestHrs), overtimeHolidayHrs=VALUES(overtimeHolidayHrs),
                        status=VALUES(status), punctualityStatus=VALUES(punctualityStatus),
                        source='ZKTeco Bridge', importBatchId=VALUES(importBatchId)
                `, [
                    rec.employeeId, rec.attendanceDate, rec.checkIn, rec.lunchOut, rec.lunchIn, rec.checkOut,
                    rec.workHours, rec.lateMinutes, rec.earlyLeaveMinutes,
                    rec.overtimeNormalHrs, rec.overtimeNightHrs, rec.overtimeRestHrs, rec.overtimeHolidayHrs,
                    rec.status, rec.punctualityStatus, batchId, `Synced from ${deviceName}`
                ]);
            }
        }

        await db.query(
            `UPDATE biometric_devices SET lastSyncAt = NOW(), lastSyncCount = ?, lastStatus = 'Online', lastError = NULL WHERE ipAddress = ? AND port = ?`,
            [processed.length, ipAddress, Number(port) || 4370]
        );

        res.json({
            ok: true,
            batchId,
            receivedPunches: punches.length,
            matchedCount: processed.length,
            skippedExistingCount,
            unmatchedCount: unmatchedIds.size,
            unmatchedDeviceIds: [...unmatchedIds].slice(0, 20),
            dateFrom: minDate,
            dateTo: maxDate,
            message: processed.length > 0
                ? `Synced ${processed.length} new/updated daily attendance record(s) from ${deviceName}${skippedExistingCount ? ` (${skippedExistingCount} already existed, skipped)` : ''}.`
                : `All ${skippedExistingCount} daily attendance record(s) from ${deviceName} already exist (0 duplicates added).`
        });
    } catch (e) {
        res.status(500).json({ ok: false, error: e.message });
    }
};


// ─── IMPORT EMPLOYEES FROM ZKTECO MACHINE (Called by HRV1-ZK-Bridge.exe) ─────
exports.bridgeSyncUsers = async (req, res) => {
    try {
        const auth = await verifySyncToken(req);
        if (!auth.ok) return res.status(401).json({ ok: false, message: auth.message });

        const users = Array.isArray(req.body?.users) ? req.body.users : [];
        if (users.length === 0) {
            return res.json({ ok: true, createdCount: 0, skippedCount: 0, totalReceived: 0, message: 'No users found on ZKTeco device.' });
        }

        const [existingEmps] = await db.query('SELECT id, employeeCode, deviceUserId FROM employees');
        const existingDeviceIds = new Set(existingEmps.map(e => String(e.deviceUserId || '').trim()).filter(Boolean));
        const existingCodes = new Set(existingEmps.map(e => String(e.employeeCode || '').trim().toUpperCase()));

        // Pick default shift (first shift if exists) so attendance works immediately
        const [shifts] = await db.query('SELECT id FROM shifts ORDER BY id ASC LIMIT 1');
        const defaultShiftId = shifts[0]?.id || null;

        let nextNum = existingEmps.length + 1;
        const makeNextCode = () => {
            while (true) {
                const code = `EMP-${String(nextNum++).padStart(4, '0')}`;
                if (!existingCodes.has(code)) {
                    existingCodes.add(code);
                    return code;
                }
            }
        };

        const today = toISODate(new Date());
        let createdCount = 0;
        let skippedCount = 0;

        for (const u of users) {
            const devUid = String(u.deviceUserId ?? u.uid ?? '').trim();
            if (!devUid) continue;

            if (existingDeviceIds.has(devUid)) {
                skippedCount++;
                continue;
            }

            const rawName = String(u.name || '').replace(/\0/g, '').trim();
            let firstName = 'Employee';
            let lastName = `#${devUid}`;
            if (rawName) {
                const parts = rawName.split(/\s+/).filter(Boolean);
                firstName = parts[0].slice(0, 95);
                lastName = (parts.slice(1).join(' ') || `#${devUid}`).slice(0, 95);
            }

            const empCode = makeNextCode();
            await db.query(
                `INSERT INTO employees
                 (employeeCode, deviceUserId, firstName, lastName, shiftId, employmentType, hireDate, basicSalary, status, notes)
                 VALUES (?, ?, ?, ?, ?, 'Permanent', ?, 0, 'Active', ?)`,
                [empCode, devUid, firstName, lastName, defaultShiftId, today, 'Imported from ZKTeco biometric device']
            );
            existingDeviceIds.add(devUid);
            createdCount++;
        }

        res.json({
            ok: true,
            createdCount,
            skippedCount,
            totalReceived: users.length,
            message: `Imported ${createdCount} new employee(s) from ZKTeco (${skippedCount} already existed).`
        });
    } catch (e) {
        console.error('[HRV1 BRIDGE SYNC USERS ERROR]', e);
        res.status(500).json({ ok: false, error: e.message });
    }
};

// ─── BIOMETRIC MACHINE USER COMMAND QUEUE (ADD_USER / DELETE_USER) ──────────
async function ensureBiometricCommandsTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS biometric_commands (
            id INT NOT NULL AUTO_INCREMENT,
            commandType ENUM('ADD_USER','DELETE_USER') NOT NULL,
            employeeId INT DEFAULT NULL,
            deviceUserId VARCHAR(32) NOT NULL,
            employeeName VARCHAR(100) DEFAULT NULL,
            userRole INT NOT NULL DEFAULT 0,
            cardNo VARCHAR(32) DEFAULT NULL,
            pinPassword VARCHAR(16) DEFAULT NULL,
            targetDeviceIp VARCHAR(64) NOT NULL DEFAULT 'ALL',
            status ENUM('Pending','Processing','Completed','Failed') NOT NULL DEFAULT 'Pending',
            resultMessage TEXT DEFAULT NULL,
            createdBy INT DEFAULT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            executedAt DATETIME DEFAULT NULL,
            PRIMARY KEY (id),
            KEY idx_bc_status (status),
            KEY idx_bc_emp (employeeId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
}

exports.getMachineCommands = async (req, res) => {
    try {
        await ensureBiometricCommandsTable();
        const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 50));
        const [rows] = await db.query(
            `SELECT bc.*, e.employeeCode, CONCAT(COALESCE(e.firstName,''), ' ', COALESCE(e.lastName,'')) as empFullName
             FROM biometric_commands bc
             LEFT JOIN employees e ON bc.employeeId = e.id
             ORDER BY bc.id DESC
             LIMIT ?`,
            [limit]
        );
        res.json({ commands: rows });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.queueEmployeeMachineCommand = async (req, res) => {
    try {
        await ensureBiometricCommandsTable();
        const {
            commandType,
            employeeId = null,
            deviceUserId: rawDevId,
            employeeName: rawName,
            userRole = 0,
            cardNo = null,
            pinPassword = null,
            targetDeviceIp = 'ALL'
        } = req.body || {};

        const action = String(commandType || '').toUpperCase();
        if (action !== 'ADD_USER' && action !== 'DELETE_USER') {
            return res.status(400).json({ message: 'commandType must be ADD_USER or DELETE_USER.' });
        }

        let devUid = String(rawDevId ?? '').trim();
        let empName = String(rawName ?? '').trim();

        if (employeeId) {
            const [emps] = await db.query(
                'SELECT id, employeeCode, deviceUserId, firstName, middleName, lastName FROM employees WHERE id = ?',
                [employeeId]
            );
            if (emps.length === 0) {
                return res.status(404).json({ message: 'Employee not found.' });
            }
            const emp = emps[0];
            if (!devUid) devUid = String(emp.deviceUserId || '').trim();
            if (!empName) {
                empName = [emp.firstName, emp.lastName].filter(Boolean).join(' ').trim();
            }
        }

        if (!devUid) {
            return res.status(400).json({ message: 'Employee does not have a Biometric Device User ID assigned.' });
        }

        const cleanTarget = String(targetDeviceIp || 'ALL').trim() || 'ALL';

        // Prevent duplicate pending commands for the same action + user + target
        const [dup] = await db.query(
            `SELECT id FROM biometric_commands
             WHERE commandType = ? AND deviceUserId = ? AND targetDeviceIp = ? AND status = 'Pending'
             LIMIT 1`,
            [action, devUid, cleanTarget]
        );
        if (dup.length > 0) {
            return res.json({
                ok: true,
                id: dup[0].id,
                alreadyQueued: true,
                message: `Command already queued (#${dup[0].id}). It will execute on the ZKTeco Bridge within ~15 seconds.`
            });
        }

        const [ins] = await db.query(
            `INSERT INTO biometric_commands
             (commandType, employeeId, deviceUserId, employeeName, userRole, cardNo, pinPassword, targetDeviceIp, status, createdBy)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
            [
                action,
                employeeId || null,
                devUid.slice(0, 32),
                (empName || `User ${devUid}`).slice(0, 100),
                Number(userRole) === 14 ? 14 : 0,
                cardNo ? String(cardNo).trim().slice(0, 32) : null,
                pinPassword ? String(pinPassword).trim().slice(0, 16) : null,
                cleanTarget.slice(0, 64),
                req.user?.id || null
            ]
        );

        res.status(201).json({
            ok: true,
            id: ins.insertId,
            message: action === 'ADD_USER'
                ? `Queued push of ${empName || devUid} (ID: ${devUid}) to ZKTeco machine. Your local Bridge Agent will apply it within ~15 seconds.`
                : `Queued removal of ${empName || devUid} (ID: ${devUid}) from ZKTeco machine. Your local Bridge Agent will apply it within ~15 seconds.`
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.queueBulkPushEmployees = async (req, res) => {
    try {
        await ensureBiometricCommandsTable();
        const targetDeviceIp = String(req.body?.targetDeviceIp || 'ALL').trim() || 'ALL';
        const [emps] = await db.query(
            `SELECT id, deviceUserId, firstName, lastName
             FROM employees
             WHERE status = 'Active' AND deviceUserId IS NOT NULL AND TRIM(deviceUserId) <> ''`
        );

        if (emps.length === 0) {
            return res.status(400).json({ message: 'No active employees with a Biometric Device User ID found.' });
        }

        const [pendingRows] = await db.query(
            `SELECT deviceUserId FROM biometric_commands
             WHERE commandType = 'ADD_USER' AND targetDeviceIp = ? AND status = 'Pending'`,
            [targetDeviceIp]
        );
        const alreadyPending = new Set(pendingRows.map(r => String(r.deviceUserId).trim()));

        let queuedCount = 0;
        let skippedCount = 0;
        for (const emp of emps) {
            const devUid = String(emp.deviceUserId).trim();
            if (alreadyPending.has(devUid)) {
                skippedCount++;
                continue;
            }
            const fullName = [emp.firstName, emp.lastName].filter(Boolean).join(' ').trim() || `User ${devUid}`;
            await db.query(
                `INSERT INTO biometric_commands
                 (commandType, employeeId, deviceUserId, employeeName, userRole, targetDeviceIp, status, createdBy)
                 VALUES ('ADD_USER', ?, ?, ?, 0, ?, 'Pending', ?)`,
                [emp.id, devUid.slice(0, 32), fullName.slice(0, 100), targetDeviceIp.slice(0, 64), req.user?.id || null]
            );
            alreadyPending.add(devUid);
            queuedCount++;
        }

        res.json({
            ok: true,
            queuedCount,
            skippedCount,
            message: `Queued ${queuedCount} active employee(s) to push to ZKTeco machine${skippedCount ? ` (${skippedCount} already pending)` : ''}.`
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.retryMachineCommand = async (req, res) => {
    try {
        await ensureBiometricCommandsTable();
        await db.query(
            `UPDATE biometric_commands SET status = 'Pending', resultMessage = NULL, executedAt = NULL WHERE id = ?`,
            [req.params.id]
        );
        res.json({ ok: true, message: 'Command re-queued for execution.' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.deleteMachineCommand = async (req, res) => {
    try {
        await ensureBiometricCommandsTable();
        await db.query('DELETE FROM biometric_commands WHERE id = ?', [req.params.id]);
        res.json({ ok: true, message: 'Command removed.' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

// Bridge Agent polls pending commands (X-Sync-Token protected)
exports.bridgeGetPendingCommands = async (req, res) => {
    try {
        const auth = await verifySyncToken(req);
        if (!auth.ok) return res.status(401).json({ ok: false, message: auth.message });
        await ensureBiometricCommandsTable();

        // Recover any command stuck in Processing for more than 2 minutes
        await db.query(
            `UPDATE biometric_commands
             SET status = 'Pending'
             WHERE status = 'Processing' AND createdAt < DATE_SUB(NOW(), INTERVAL 2 MINUTE) AND executedAt IS NULL`
        );

        const [rows] = await db.query(
            `SELECT * FROM biometric_commands
             WHERE status = 'Pending'
             ORDER BY id ASC
             LIMIT 20`
        );

        if (rows.length > 0) {
            const ids = rows.map(r => r.id);
            await db.query(
                `UPDATE biometric_commands SET status = 'Processing' WHERE id IN (${ids.map(() => '?').join(',')})`,
                ids
            );
        }

        res.json({ ok: true, commands: rows });
    } catch (e) {
        res.status(500).json({ ok: false, error: e.message });
    }
};

exports.bridgeReportCommandResult = async (req, res) => {
    try {
        const auth = await verifySyncToken(req);
        if (!auth.ok) return res.status(401).json({ ok: false, message: auth.message });
        await ensureBiometricCommandsTable();

        const { status, resultMessage } = req.body || {};
        const finalStatus = status === 'Completed' ? 'Completed' : 'Failed';

        await db.query(
            `UPDATE biometric_commands
             SET status = ?, resultMessage = ?, executedAt = NOW()
             WHERE id = ?`,
            [finalStatus, resultMessage ? String(resultMessage).slice(0, 1000) : null, req.params.id]
        );

        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ ok: false, error: e.message });
    }
};
