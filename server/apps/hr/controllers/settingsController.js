const db = require('../config/db');
const { TAX_PRESETS, parseBrackets, recomputeBracketDeductions, calculateIncomeTax } = require('../helpers/ethiopianPayroll');

async function ensurePunchModeColumn() {
    try {
        const [cols] = await db.query("SHOW COLUMNS FROM settings LIKE 'attendancePunchMode'");
        if (!cols || cols.length === 0) {
            await db.query("ALTER TABLE settings ADD COLUMN attendancePunchMode ENUM('2_punch','4_punch') NOT NULL DEFAULT '4_punch' AFTER duplicatePunchMinutes");
        }
    } catch (_) {}
}

exports.getSettings = async (req, res) => {
    try {
        await ensurePunchModeColumn();
        const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
        const cfg = rows[0] || {};
        const taxBrackets = parseBrackets(cfg);
        res.json({
            ...cfg,
            attendancePunchMode: cfg.attendancePunchMode || '4_punch',
            taxBrackets,
            taxPresets: TAX_PRESETS
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updatePunchMode = async (req, res) => {
    try {
        await ensurePunchModeColumn();
        const mode = req.body?.attendancePunchMode === '2_punch' ? '2_punch' : '4_punch';
        const [rows] = await db.query('SELECT id FROM settings LIMIT 1');
        if (rows.length > 0) {
            await db.query('UPDATE settings SET attendancePunchMode = ? WHERE id = ?', [mode, rows[0].id]);
        }
        res.json({ ok: true, attendancePunchMode: mode });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.updateSettings = async (req, res) => {
    try {
        const b = req.body;
        let bracketsJson = null;
        if (Array.isArray(b.taxBrackets) && b.taxBrackets.length > 0) {
            bracketsJson = JSON.stringify(b.taxBrackets);
        } else if (b.taxBracketsJson) {
            bracketsJson = typeof b.taxBracketsJson === 'string' ? b.taxBracketsJson : JSON.stringify(b.taxBracketsJson);
        }

        const [rows] = await db.query('SELECT id FROM settings LIMIT 1');
        if (rows.length > 0) {
            await db.query(`
                UPDATE settings SET
                    companyName=?, address=?, tin=?, phone=?, email=?,
                    workingDaysPerMonth=?, workingHoursPerDay=?,
                    lateGraceMinutes=?, lunchLateGraceMinutes=?, earlyArrivalOffsetMinutes=?,
                    earlyLeaveOffsetMinutes=?, overtimeMinOffsetMinutes=?, halfDayThresholdPercent=?,
                    importTimeOffsetMinutes=?, duplicatePunchMinutes=?, flexTimeOffsetEnabled=?,
                    lateDeductionMode=?, lateDaysForDeduction=?, lateDeductionDayValue=?,
                    probationDays=?,
                    otNormalRate=?, otNightRate=?, otRestDayRate=?, otHolidayRate=?,
                    employeePensionRate=?, employerPensionRate=?, pensionBase=?, transportTaxFreeCap=?,
                    taxBracketPreset=?, taxBracketsJson=?
                WHERE id=?
            `, [
                b.companyName || 'Nine HR',
                b.address || '',
                b.tin || '',
                b.phone || '',
                b.email || '',
                Number(b.workingDaysPerMonth) || 26,
                Number(b.workingHoursPerDay) || 8,
                Math.max(0, Number(b.lateGraceMinutes ?? 15)),
                Math.max(0, Number(b.lunchLateGraceMinutes ?? 10)),
                Math.max(0, Number(b.earlyArrivalOffsetMinutes ?? 10)),
                Math.max(0, Number(b.earlyLeaveOffsetMinutes ?? 5)),
                Math.max(0, Number(b.overtimeMinOffsetMinutes ?? 15)),
                Math.min(90, Math.max(20, Number(b.halfDayThresholdPercent ?? 58))),
                Number(b.importTimeOffsetMinutes ?? 0),
                Math.max(0, Number(b.duplicatePunchMinutes ?? 10)),
                b.flexTimeOffsetEnabled ? 1 : 0,
                ['none', 'per_minute', 'per_n_lates'].includes(b.lateDeductionMode) ? b.lateDeductionMode : 'none',
                Math.max(1, Number(b.lateDaysForDeduction ?? 3)),
                Math.max(0, Number(b.lateDeductionDayValue ?? 0.5)),
                Number(b.probationDays) || 60,
                Number(b.otNormalRate) || 1.5,
                Number(b.otNightRate) || 1.75,
                Number(b.otRestDayRate) || 2.0,
                Number(b.otHolidayRate) || 2.5,
                Number(b.employeePensionRate ?? 7),
                Number(b.employerPensionRate ?? 11),
                b.pensionBase || 'basic',
                Number(b.transportTaxFreeCap ?? 600),
                b.taxBracketPreset || 'custom',
                bracketsJson,
                rows[0].id
            ]);
        }
        res.json({ message: 'HR & Statutory Payroll settings saved successfully!' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.recomputeTaxBrackets = async (req, res) => {
    try {
        const { brackets = [] } = req.body;
        const computed = recomputeBracketDeductions(brackets);
        res.json({ brackets: computed });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

exports.previewTaxCalculation = async (req, res) => {
    try {
        const { taxableIncome = 0, brackets } = req.body;
        const [rows] = await db.query('SELECT * FROM settings LIMIT 1');
        const activeBrackets = Array.isArray(brackets) && brackets.length > 0 ? brackets : parseBrackets(rows[0]);
        const tax = calculateIncomeTax(taxableIncome, activeBrackets);
        res.json({ taxableIncome: Number(taxableIncome), incomeTax: tax });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};
