import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import { BarChart3, CalendarCheck, Calendar, FileText, ShieldCheck, AlertTriangle, Download } from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import ResponsiveTabs from '../../../components/HrResponsiveTabs';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';
import { saveElementAsPdf } from '../../../utils/printUtils';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayNameCache = new Map();
const ethDateCache = new Map();
const getDayName = (isoDate) => {
  if (!isoDate) return '';
  const key = String(isoDate).slice(0, 10);
  if (dayNameCache.has(key)) return dayNameCache.get(key);
  const dt = new Date(`${key}T00:00:00`);
  const val = isNaN(dt.getTime()) ? '' : WEEKDAY_SHORT[dt.getDay()];
  dayNameCache.set(key, val);
  return val;
};
const formatEthCached = (isoDate) => {
  if (!isoDate) return '';
  const key = String(isoDate).slice(0, 10);
  if (ethDateCache.has(key)) return ethDateCache.get(key);
  const val = formatEthiopianDate(key);
  ethDateCache.set(key, val);
  return val;
};

const renderDateCell = (rawDate) => {
  if (!rawDate) return <span className="text-muted">—</span>;
  const iso = String(rawDate).slice(0, 10);
  const day = getDayName(iso);
  return (
    <div>
      <div className="fw-semibold" style={{ fontSize: 12.5 }}>
        {iso} {day ? `(${day})` : ''}
      </div>
      <div style={{ fontSize: 11, color: '#0e7490' }}>🇪🇹 {formatEthCached(iso)}</div>
    </div>
  );
};

const Reports = () => {
  const todayISO = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState('daily');
  const [fromDate, setFromDate] = useState(todayISO);
  const [toDate, setToDate] = useState(todayISO);
  const [deptFilter, setDeptFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [dailyPage, setDailyPage] = useState(1);

  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [dailyReport, setDailyReport] = useState({ summary: {}, records: [] });
  const [monthlyReport, setMonthlyReport] = useState({ rows: [] });
  const [taxPension, setTaxPension] = useState({ run: null, runs: [], rows: [] });
  const [leaveLiability, setLeaveLiability] = useState({ rows: [] });
  const [alerts, setAlerts] = useState({ probationAlerts: [], contractAlerts: [] });
  const [savingPdf, setSavingPdf] = useState(false);

  useEffect(() => {
    Promise.all([
      axios.get(`${API_URL}/org/departments`).catch(() => ({ data: [] })),
      axios.get(`${API_URL}/employees`).catch(() => ({ data: [] }))
    ]).then(([dRes, eRes]) => {
      setDepartments(dRes.data || []);
      setEmployees(eRes.data || []);
    });
  }, []);

  const filteredEmployeesDropdown = useMemo(() => {
    if (!deptFilter) return employees;
    return employees.filter(e => String(e.departmentId) === String(deptFilter));
  }, [employees, deptFilter]);

  useEffect(() => {
    setDailyPage(1);
  }, [fromDate, toDate, deptFilter, employeeFilter, activeTab]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (fromDate) params.append('fromDate', fromDate);
    if (toDate) params.append('toDate', toDate);
    if (deptFilter) params.append('departmentId', deptFilter);
    if (employeeFilter) params.append('employeeId', employeeFilter);
    if (activeTab === 'daily') {
      params.append('page', String(dailyPage));
      params.append('limit', '500');
    }
    const qs = params.toString();

    if (activeTab === 'daily') {
      axios.get(`${API_URL}/reports/daily-attendance?${qs}`).then(r => setDailyReport(r.data || { summary: {}, records: [] })).catch(() => {});
    } else if (activeTab === 'monthly') {
      axios.get(`${API_URL}/reports/monthly-attendance?${qs}`).then(r => setMonthlyReport(r.data || { rows: [] })).catch(() => {});
    } else if (activeTab === 'erca' || activeTab === 'pension') {
      axios.get(`${API_URL}/reports/tax-pension?${qs}`).then(r => setTaxPension(r.data || { run: null, runs: [], rows: [] })).catch(() => {});
    } else if (activeTab === 'leave') {
      axios.get(`${API_URL}/reports/leave-liability?${qs}`).then(r => setLeaveLiability(r.data || { rows: [] })).catch(() => {});
    } else if (activeTab === 'alerts') {
      axios.get(`${API_URL}/reports/alerts?${qs}`).then(r => setAlerts(r.data || { probationAlerts: [], contractAlerts: [] })).catch(() => {});
    }
  }, [activeTab, fromDate, toDate, deptFilter, employeeFilter, dailyPage]);

  const fmt = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const statusBadge = (st) => {
    const map = {
      Present: 'bg-success',
      'Half Day': 'bg-info text-dark',
      Absent: 'bg-danger',
      'On Leave': 'bg-primary',
      Holiday: 'bg-secondary',
      Weekend: 'bg-light text-dark border'
    };
    return <span className={`badge ${map[st] || 'bg-secondary'}`}>{st || '-'}</span>;
  };

  const punctualityBadge = (p, lateMin = 0, earlyMin = 0) => {
    if (!p) return <span className="text-muted small">—</span>;
    if (p === 'Early') return <span className="badge" style={{ background: '#cffafe', color: '#0e7490', fontWeight: 700 }}>Early</span>;
    if (p === 'On Time') return <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: 700 }}>On Time</span>;
    if (p === 'Late') return <span className="badge bg-warning text-dark" style={{ fontWeight: 700 }}>Late{lateMin > 0 ? ` (${lateMin}m)` : ''}</span>;
    if (p === 'Early Leave') return <span className="badge" style={{ background: '#ffedd5', color: '#c2410c', fontWeight: 700 }}>Early Leave{earlyMin > 0 ? ` (${earlyMin}m)` : ''}</span>;
    if (p === 'Late & Early Leave') return <span className="badge bg-danger" style={{ fontWeight: 700 }}>Late &amp; Early{lateMin || earlyMin ? ` (${lateMin}m/${earlyMin}m)` : ''}</span>;
    return <span className="badge bg-secondary">{p}</span>;
  };

  const tabs = [
    { id: 'daily', label: 'Daily Attendance Report', icon: <CalendarCheck size={15} /> },
    { id: 'monthly', label: 'Attendance Summary', icon: <Calendar size={15} /> },
    { id: 'erca', label: 'ERCA Income Tax', icon: <FileText size={15} /> },
    { id: 'pension', label: 'POESSA Pension', icon: <ShieldCheck size={15} /> },
    { id: 'leave', label: 'Leave Liability', icon: <BarChart3 size={15} /> },
    { id: 'alerts', label: 'Probation & Contracts', icon: <AlertTriangle size={15} /> }
  ];

  const compactCtrlStyle = {
    height: '34px',
    fontSize: '12.5px',
    fontWeight: 600,
    borderRadius: '8px',
    padding: '0 8px'
  };

  // Inline filter controls mounted inside DataTableWrapper right next to Copy / CSV / Excel / PDF / Print
  const filterToolbar = (
    <div className="d-inline-flex flex-wrap align-items-center gap-2 no-print">
      <div className="d-inline-flex align-items-center gap-1">
        <span className="small fw-bold text-muted">From</span>
        <input
          type="date"
          className="form-control form-control-sm"
          style={{ ...compactCtrlStyle, width: 142 }}
          value={fromDate}
          onChange={e => setFromDate(e.target.value)}
        />
      </div>
      <div className="d-inline-flex align-items-center gap-1">
        <span className="small fw-bold text-muted">To</span>
        <input
          type="date"
          className="form-control form-control-sm"
          style={{ ...compactCtrlStyle, width: 142 }}
          value={toDate}
          onChange={e => setToDate(e.target.value)}
        />
      </div>
      <select
        className="form-select form-select-sm"
        style={{ ...compactCtrlStyle, width: 155 }}
        value={deptFilter}
        onChange={e => { setDeptFilter(e.target.value); setEmployeeFilter(''); }}
      >
        <option value="">All Departments</option>
        {departments.map(d => (
          <option key={d.id} value={d.id}>{d.name}</option>
        ))}
      </select>
      <select
        className="form-select form-select-sm"
        style={{ ...compactCtrlStyle, width: 170 }}
        value={employeeFilter}
        onChange={e => setEmployeeFilter(e.target.value)}
      >
        <option value="">All Employees</option>
        {filteredEmployeesDropdown.map(emp => (
          <option key={emp.id} value={emp.id}>{emp.employeeCode} — {emp.firstName} {emp.lastName}</option>
        ))}
      </select>
    </div>
  );

  const periodBannerText = fromDate === toDate
    ? `${fromDate} (${getDayName(fromDate)}) • 🇪🇹 ${formatEthiopianDate(fromDate)}`
    : `${fromDate} (${getDayName(fromDate)}) → ${toDate} (${getDayName(toDate)}) • 🇪🇹 ${formatEthiopianDate(fromDate)} — ${formatEthiopianDate(toDate)}`;

  const s = dailyReport.summary || {};
  const isTwoPunch = dailyReport.attendancePunchMode === '2_punch';

  const activeTabMeta = tabs.find(t => t.id === activeTab) || tabs[0];

  const handleSaveReportPdf = async () => {
    const target = document.getElementById('hr-report-pdf-area');
    if (!target) return;
    setSavingPdf(true);
    try {
      const slug = (activeTabMeta?.label || activeTab).replace(/[^a-zA-Z0-9]+/g, '_');
      const fileName = `${slug}_${fromDate}_to_${toDate}.pdf`;
      await saveElementAsPdf(fileName, target, 'l');
    } catch (err) {
      alert('Failed to generate PDF: ' + (err?.message || 'Unknown error'));
    } finally {
      setSavingPdf(false);
    }
  };

  return (
    <div className="page-relative-root">
      <div className="p-4">
        <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="hr-page-header-icon"><BarChart3 size={26} /></div>
            <div>
              <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem', letterSpacing: '-0.02em' }}>HR, Attendance, Leave &amp; Ethiopian Tax Reports</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                {periodBannerText}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={savingPdf}
            className="btn-modern btn-primary px-4 shadow-sm d-inline-flex align-items-center gap-2"
            style={{ borderRadius: '10px', height: '40px' }}
            onClick={handleSaveReportPdf}
          >
            <Download size={16} /> {savingPdf ? 'Saving PDF...' : 'Save as PDF'}
          </button>
        </div>

        <div className="no-print mb-3">
          <ResponsiveTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
        </div>

        <div id="hr-report-pdf-area" style={{ background: '#fff', borderRadius: 12 }}>
        {/* 1. DAILY EMPLOYEE-BY-EMPLOYEE ATTENDANCE REPORT (4-PUNCH + DUAL STATUS) */}
        {activeTab === 'daily' && (
          <div className="mt-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 p-2 px-3 rounded border" style={{ background: 'var(--bg-color)' }}>
              <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                Attendance Report: {periodBannerText}
              </div>
              <div className="d-flex flex-wrap gap-3 small fw-bold">
                <span>Records: {(dailyReport.records || []).length}</span>
                <span className="text-success">Present: {s.present || 0}</span>
                <span className="text-info">Half Day: {s.halfDay || 0}</span>
                <span className="text-danger">Absent: {s.absent || 0}</span>
                <span className="text-primary">On Leave: {s.onLeave || 0}</span>
                <span style={{ color: '#0e7490' }}>Early: {s.early || 0}</span>
                <span className="text-warning">Late: {s.late || 0}</span>
                <span style={{ color: '#c2410c' }}>Early Leave: {s.earlyLeave || 0}</span>
              </div>
            </div>

            {dailyReport.pagination && dailyReport.pagination.totalPages > 1 && (
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3 p-2 px-3 rounded border no-print" style={{ background: '#eaf8fa', borderColor: '#62c9d5' }}>
                <div className="small fw-bold" style={{ color: '#0e7490' }}>
                  Showing batch {dailyReport.pagination.page} of {dailyReport.pagination.totalPages} ({(dailyReport.records || []).length} of {dailyReport.pagination.totalRecords.toLocaleString()} total records)
                </div>
                <div className="d-flex align-items-center gap-2">
                  <button type="button" className="btn btn-sm btn-outline-primary fw-bold" disabled={dailyPage <= 1} onClick={() => setDailyPage(p => Math.max(1, p - 1))}>
                    ← Previous 500
                  </button>
                  <span className="small fw-bold">Page {dailyPage} / {dailyReport.pagination.totalPages}</span>
                  <button type="button" className="btn btn-sm btn-primary fw-bold" disabled={dailyPage >= dailyReport.pagination.totalPages} onClick={() => setDailyPage(p => Math.min(dailyReport.pagination.totalPages, p + 1))}>
                    Next 500 →
                  </button>
                </div>
              </div>
            )}

            <DataTableWrapper
              id="rep-daily-att"
              exportTitle={`Daily_Attendance_${fromDate}_to_${toDate}`}
              dataKey={`rep-daily-${isTwoPunch ? '2p' : '4p'}-${dailyPage}-${fromDate}-${toDate}-${deptFilter}-${employeeFilter}-${(dailyReport.records || []).length}`}
              toolbarSlot={filterToolbar}
            >
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Emp Code</th>
                  <th>Employee Name</th>
                  <th>Department</th>
                  <th>Shift</th>
                  <th>{isTwoPunch ? 'Check In' : 'Morning In'}</th>
                  {!isTwoPunch && <th>Lunch Out</th>}
                  {!isTwoPunch && <th>Lunch In</th>}
                  <th>{isTwoPunch ? 'Check Out' : 'Evening Out'}</th>
                  <th>Work Hrs</th>
                  <th>OT Hrs</th>
                  <th>Attendance</th>
                  <th>Punctuality</th>
                </tr>
              </thead>
              <tbody>
                {(dailyReport.records || []).map(r => (
                  <tr key={`${r.employeeId}_${r.attendanceDate || fromDate}`}>
                    <td>{renderDateCell(r.attendanceDate || fromDate)}</td>
                    <td><strong>{r.employeeCode}</strong></td>
                    <td><strong>{r.employeeName}</strong></td>
                    <td>{r.departmentName}</td>
                    <td style={{ fontSize: 12 }}>{r.shiftName}</td>
                    <td><code>{r.checkIn || '--:--'}</code></td>
                    {!isTwoPunch && <td><code>{r.lunchOut || '--:--'}</code></td>}
                    {!isTwoPunch && <td><code>{r.lunchIn || '--:--'}</code></td>}
                    <td><code>{r.checkOut || '--:--'}</code></td>
                    <td><strong>{r.workHours}h</strong></td>
                    <td>{r.totalOvertimeHrs}h</td>
                    <td>{statusBadge(r.status)}</td>
                    <td>{punctualityBadge(r.punctualityStatus, r.lateMinutes, r.earlyLeaveMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* 2. ATTENDANCE SUMMARY (CUSTOM FROM - TO RANGE) */}
        {activeTab === 'monthly' && (
          <div className="mt-3">
            <DataTableWrapper
              id="rep-monthly-att"
              exportTitle={`Attendance_Summary_${fromDate}_to_${toDate}`}
              dataKey={`rep-month-${fromDate}-${toDate}-${deptFilter}-${employeeFilter}-${(monthlyReport.rows || []).length}`}
              toolbarSlot={filterToolbar}
            >
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Present</th>
                  <th>Half Day</th>
                  <th>Absent</th>
                  <th>On Leave</th>
                  <th>Early</th>
                  <th>Late</th>
                  <th>Early Leave</th>
                  <th>Work Hrs</th>
                  <th>Late / Early (m)</th>
                  <th>OT 1.5 / 1.75 / 2 / 2.5</th>
                </tr>
              </thead>
              <tbody>
                {(monthlyReport.rows || []).map(r => (
                  <tr key={r.employeeId}>
                    <td><strong>{r.employeeCode}</strong></td>
                    <td><strong>{r.employeeName}</strong></td>
                    <td>{r.departmentName}</td>
                    <td className="text-success fw-bold">{r.presentDays || 0}</td>
                    <td className="text-info fw-bold">{r.halfDays || 0}</td>
                    <td className="text-danger fw-bold">{r.absentDays || 0}</td>
                    <td className="text-primary">{r.onLeaveDays || 0}</td>
                    <td style={{ color: '#0e7490', fontWeight: 700 }}>{r.earlyDays || 0}</td>
                    <td className="text-warning fw-bold">{r.lateDays || 0}</td>
                    <td style={{ color: '#c2410c', fontWeight: 700 }}>{r.earlyLeaveDays || 0}</td>
                    <td>{Number(r.totalWorkHours || 0).toFixed(1)}h</td>
                    <td style={{ fontSize: 12 }}>{r.totalLateMinutes || 0}m / {r.totalEarlyLeaveMinutes || 0}m</td>
                    <td style={{ fontSize: 12 }}>{r.otNormalHrs} / {r.otNightHrs} / {r.otRestHrs} / {r.otHolidayHrs}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* 3. ERCA INCOME TAX DECLARATION */}
        {activeTab === 'erca' && (
          <div className="mt-3">
            <DataTableWrapper
              id="rep-erca-tax"
              exportTitle={`ERCA_Tax_${fromDate}_to_${toDate}`}
              dataKey={`rep-erca-${fromDate}-${toDate}-${deptFilter}-${employeeFilter}-${(taxPension.rows || []).length}`}
              toolbarSlot={filterToolbar}
            >
              <thead>
                <tr>
                  <th>Payroll Period</th>
                  <th>TIN Number</th>
                  <th>Employee Name</th>
                  <th>Department</th>
                  <th>Hire Date</th>
                  <th>Basic Salary</th>
                  <th>Taxable Allowances + OT</th>
                  <th>Taxable Income</th>
                  <th>Income Tax Withheld (ETB)</th>
                </tr>
              </thead>
              <tbody>
                {(taxPension.rows || []).map(r => (
                  <tr key={r.id}>
                    <td>
                      <div className="fw-semibold" style={{ fontSize: 12 }}>{r.payrollCode}</div>
                      <div style={{ fontSize: 11, color: '#0e7490' }}>🇪🇹 {formatEthiopianDate(r.periodStart)} — {formatEthiopianDate(r.periodEnd)}</div>
                    </td>
                    <td><code>{r.tinNumber || '-'}</code></td>
                    <td><strong>{r.employeeName}</strong> {r.fullNameAm ? `(${r.fullNameAm})` : ''}</td>
                    <td>{r.departmentName}</td>
                    <td>{renderDateCell(r.hireDate)}</td>
                    <td>{fmt(r.basicSalary)}</td>
                    <td>{fmt(Number(r.taxableIncome) - Number(r.basicSalary) + Number(r.absenceDeduction))}</td>
                    <td><strong>{fmt(r.taxableIncome)}</strong></td>
                    <td className="text-danger fw-bold">ETB {fmt(r.incomeTax)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* 4. POESSA PENSION CONTRIBUTION DECLARATION */}
        {activeTab === 'pension' && (
          <div className="mt-3">
            <DataTableWrapper
              id="rep-poessa-pension"
              exportTitle={`POESSA_Pension_${fromDate}_to_${toDate}`}
              dataKey={`rep-pen-${fromDate}-${toDate}-${deptFilter}-${employeeFilter}-${(taxPension.rows || []).length}`}
              toolbarSlot={filterToolbar}
            >
              <thead>
                <tr>
                  <th>Payroll Period</th>
                  <th>Pension ID</th>
                  <th>TIN</th>
                  <th>Employee Name</th>
                  <th>Department</th>
                  <th>Basic Salary</th>
                  <th>Employee (7%)</th>
                  <th>Employer (11%)</th>
                  <th>Total Contribution (18%)</th>
                </tr>
              </thead>
              <tbody>
                {(taxPension.rows || []).map(r => (
                  <tr key={r.id}>
                    <td>
                      <div className="fw-semibold" style={{ fontSize: 12 }}>{r.payrollCode}</div>
                      <div style={{ fontSize: 11, color: '#0e7490' }}>🇪🇹 {formatEthiopianDate(r.periodStart)} — {formatEthiopianDate(r.periodEnd)}</div>
                    </td>
                    <td><code>{r.pensionNumber || '-'}</code></td>
                    <td><code>{r.tinNumber || '-'}</code></td>
                    <td><strong>{r.employeeName}</strong> {Number(r.pensionExempt) === 1 && <span className="badge bg-secondary ms-1">Exempt</span>}</td>
                    <td>{r.departmentName}</td>
                    <td>{fmt(r.basicSalary)}</td>
                    <td>{fmt(r.employeePension)}</td>
                    <td>{fmt(r.employerPension)}</td>
                    <td><strong style={{ color: '#0e7490' }}>ETB {fmt(r.totalPension)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* 5. ETHIOPIAN LEAVE BALANCE & LIABILITY */}
        {activeTab === 'leave' && (
          <div className="mt-3">
            <DataTableWrapper
              id="rep-leave-liab"
              exportTitle={`Leave_Liability_${fromDate}_to_${toDate}`}
              dataKey={`rep-leave-${fromDate}-${toDate}-${deptFilter}-${employeeFilter}-${(leaveLiability.rows || []).length}`}
              toolbarSlot={filterToolbar}
            >
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Hire Date</th>
                  <th>Service</th>
                  <th>Annual Entitled</th>
                  <th>Taken</th>
                  <th>Remaining</th>
                  <th>Sick Used</th>
                  <th>Leave Liability (ETB)</th>
                </tr>
              </thead>
              <tbody>
                {(leaveLiability.rows || []).map(r => (
                  <tr key={r.employeeCode}>
                    <td><strong>{r.employeeCode}</strong></td>
                    <td><strong>{r.employeeName}</strong></td>
                    <td>{r.departmentName}</td>
                    <td>{renderDateCell(r.hireDate)}</td>
                    <td>{r.yearsOfService} yrs</td>
                    <td>{r.annualEntitled}</td>
                    <td>{r.annualTaken}</td>
                    <td><strong className="text-success">{r.annualRemaining}</strong></td>
                    <td>{r.sickTaken}</td>
                    <td><strong>ETB {fmt(r.leaveLiabilityETB)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* 6. PROBATION & CONTRACT EXPIRY ALERTS */}
        {activeTab === 'alerts' && (
          <div className="mt-3 d-grid gap-3">
            <DataTableWrapper
              id="rep-probation-alerts"
              exportTitle={`Probation_Alerts_${fromDate}_to_${toDate}`}
              dataKey={`rep-prob-${deptFilter}-${employeeFilter}-${(alerts.probationAlerts || []).length}`}
              toolbarSlot={filterToolbar}
            >
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Emp Code</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Hire Date</th>
                  <th>Expiry / End Date</th>
                  <th>Days Left</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ...(alerts.probationAlerts || []).map(a => ({ ...a, alertType: '60-Day Probation', endDate: a.probationEndDate })),
                  ...(alerts.contractAlerts || []).map(a => ({ ...a, alertType: 'Contract Expiry', endDate: a.contractEndDate }))
                ].map((a, idx) => (
                  <tr key={`${a.alertType}-${a.id}-${idx}`}>
                    <td><span className={`badge ${a.alertType === '60-Day Probation' ? 'bg-info text-dark' : 'bg-warning text-dark'}`}>{a.alertType}</span></td>
                    <td><strong>{a.employeeCode}</strong></td>
                    <td><strong>{a.employeeName}</strong></td>
                    <td>{a.departmentName}</td>
                    <td>{renderDateCell(a.hireDate)}</td>
                    <td>{renderDateCell(a.endDate)}</td>
                    <td><span className={`badge ${a.daysLeft <= 10 ? 'bg-danger' : 'bg-warning text-dark'}`}>{a.daysLeft}d</span></td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};

export default Reports;
