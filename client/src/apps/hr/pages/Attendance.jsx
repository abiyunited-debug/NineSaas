import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import {
  CalendarCheck, Upload, Download, X, CheckCircle2, AlertTriangle, History, Users,
  Cpu, Copy, RefreshCw, Eye, EyeOff, Wifi, Trash2, RotateCcw
} from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import ResponsiveTabs from '../../../components/HrResponsiveTabs';
import SearchableSelect from '../../../components/SearchableSelect';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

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

const Attendance = () => {
  const todayISO = new Date().toISOString().slice(0, 10);

  const [activeTab, setActiveTab] = useState('daily');
  const [fromDate, setFromDate] = useState(todayISO);
  const [toDate, setToDate] = useState(todayISO);
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [punctualityFilter, setPunctualityFilter] = useState('All');

  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [dailyData, setDailyData] = useState({ summary: {}, records: [], attendancePunchMode: '4_punch', pagination: { page: 1, limit: 500, totalRecords: 0, totalPages: 1 } });
  const [attPage, setAttPage] = useState(1);
  const [punchMode, setPunchMode] = useState('4_punch');
  const [savingPunchMode, setSavingPunchMode] = useState(false);
  const [batches, setBatches] = useState([]);
  const [bridgeConfig, setBridgeConfig] = useState({ syncToken: '', devices: [], downloadReady: false, downloadSizeBytes: 0 });
  const [machineCommands, setMachineCommands] = useState([]);
  const [showToken, setShowToken] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  // Excel / CSV Import State
  const [importFileName, setImportFileName] = useState('');
  const [rawImportRows, setRawImportRows] = useState([]);
  const [importDefaultDate, setImportDefaultDate] = useState(todayISO);
  const [importPreview, setImportPreview] = useState(null);
  const [importing, setImporting] = useState(false);

  // Manual Edit Modal (Closes ONLY via X or Cancel)
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    employeeId: '', employeeName: '', attendanceDate: '',
    checkIn: '08:30', lunchOut: '12:30', lunchIn: '13:30', checkOut: '17:30',
    status: 'Auto', currentStatus: '', currentPunctuality: '',
    overtimeNormalHrs: 0, overtimeNightHrs: 0, overtimeRestHrs: 0, overtimeHolidayHrs: 0, notes: ''
  });

  const loadAttendance = async (targetPage = attPage) => {
    const params = new URLSearchParams({ fromDate, toDate, page: String(targetPage), limit: '500' });
    if (deptFilter) params.append('departmentId', deptFilter);
    if (employeeFilter) params.append('employeeId', employeeFilter);
    if (statusFilter !== 'All') params.append('status', statusFilter);
    if (punctualityFilter !== 'All') params.append('punctuality', punctualityFilter);
    const res = await axios.get(`${API_URL}/attendance/daily?${params.toString()}`);
    const data = res.data || { summary: {}, records: [] };
    setDailyData(data);
    if (data.attendancePunchMode) {
      setPunchMode(data.attendancePunchMode);
    }
  };

  const togglePunchMode = async () => {
    const nextMode = punchMode === '2_punch' ? '4_punch' : '2_punch';
    setPunchMode(nextMode);
    setSavingPunchMode(true);
    try {
      await axios.patch(`${API_URL}/settings/punch-mode`, { attendancePunchMode: nextMode });
    } catch (err) {
      setPunchMode(punchMode);
      alert(err.response?.data?.error || 'Failed to update punch mode');
    } finally {
      setSavingPunchMode(false);
    }
  };

  const isTwoPunch = punchMode === '2_punch';

  const loadBridge = async () => {
    try {
      const [cfgRes, cmdRes] = await Promise.all([
        axios.get(`${API_URL}/attendance/bridge/config`),
        axios.get(`${API_URL}/attendance/bridge/commands?limit=50`).catch(() => ({ data: { commands: [] } }))
      ]);
      setBridgeConfig(cfgRes.data || { syncToken: '', devices: [], downloadReady: false, downloadSizeBytes: 0 });
      setMachineCommands(cmdRes?.data?.commands || []);
    } catch (_) {}
  };

  const handleRetryCommand = async (id) => {
    try {
      await axios.post(`${API_URL}/attendance/bridge/commands/${id}/retry`);
      loadBridge();
    } catch (err) {
      alert(err.response?.data?.error || 'Retry failed');
    }
  };

  const handleDeleteCommand = async (id) => {
    try {
      await axios.delete(`${API_URL}/attendance/bridge/commands/${id}`);
      loadBridge();
    } catch (_) {}
  };

  const loadMeta = async () => {
    const [dRes, eRes, bRes] = await Promise.all([
      axios.get(`${API_URL}/org/departments`),
      axios.get(`${API_URL}/employees`),
      axios.get(`${API_URL}/attendance/imports`)
    ]);
    setDepartments(dRes.data || []);
    setEmployees(eRes.data || []);
    setBatches(bRes.data || []);
    loadBridge();
  };

  const handleCopyText = (field, value) => {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 2000);
  };

  const handleRegenerateToken = async () => {
    if (!window.confirm('Generate a new Sync Token? Existing local Bridge agents will need the new token pasted in.')) return;
    try {
      const res = await axios.post(`${API_URL}/attendance/bridge/regenerate-token`);
      setBridgeConfig(prev => ({ ...prev, syncToken: res.data.syncToken }));
      alert(res.data.message);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to regenerate token');
    }
  };

  const handleDeleteDevice = async (dev) => {
    if (!window.confirm(`Remove device '${dev.deviceName}' (${dev.ipAddress}) from the monitor list?`)) return;
    try {
      await axios.delete(`${API_URL}/attendance/bridge/devices/${dev.id}`);
      loadBridge();
    } catch (_) {}
  };

  useEffect(() => { loadMeta(); }, []);
  useEffect(() => {
    setAttPage(1);
    loadAttendance(1);
  }, [fromDate, toDate, employeeFilter, deptFilter, statusFilter, punctualityFilter]);
  useEffect(() => {
    if (attPage > 1) loadAttendance(attPage);
  }, [attPage]);

  // Searchable employee dropdown options (filterable by name, Amharic name, code, device ID, department)
  const employeeOptions = useMemo(() => {
    const base = [
      { value: '', label: 'All Employees', sublabel: `${employees.length} total staff`, searchTerms: 'all everyone' }
    ];
    const filteredEmps = deptFilter
      ? employees.filter(e => String(e.departmentId) === String(deptFilter))
      : employees;
    filteredEmps.forEach(emp => {
      base.push({
        value: String(emp.id),
        label: `${emp.firstName} ${emp.lastName}`,
        sublabel: `${emp.departmentName || 'No Dept'} • ${emp.shiftName || 'Default Shift'}`,
        badge: emp.employeeCode,
        searchTerms: `${emp.employeeCode} ${emp.deviceUserId || ''} ${emp.firstName} ${emp.middleName || ''} ${emp.lastName} ${emp.fullNameAm || ''} ${emp.departmentName || ''}`
      });
    });
    return base;
  }, [employees, deptFilter]);

  const setQuickRange = (preset) => {
    const now = new Date();
    const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (preset === 'today') {
      const t = toISO(now);
      setFromDate(t);
      setToDate(t);
    } else if (preset === '7days') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setFromDate(toISO(start));
      setToDate(toISO(now));
    } else if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setFromDate(toISO(start));
      setToDate(toISO(now));
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await axios.get(`${API_URL}/attendance/template`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'HRV1_Attendance_Template.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('Failed to download template');
    }
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setImportPreview(null);

    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
      setRawImportRows(rows);

      setImporting(true);
      const res = await axios.post(`${API_URL}/attendance/import`, {
        rows,
        fileName: file.name,
        sourceType: 'Excel Import',
        defaultDate: importDefaultDate,
        previewOnly: true
      });
      setImportPreview(res.data);
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Could not parse Excel/CSV file');
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmImport = async () => {
    if (rawImportRows.length === 0) return;
    setImporting(true);
    try {
      const res = await axios.post(`${API_URL}/attendance/import`, {
        rows: rawImportRows,
        fileName: importFileName,
        sourceType: 'Excel Import',
        defaultDate: importDefaultDate,
        previewOnly: false
      });
      alert(res.data.message);
      if (res.data.dateFrom) setFromDate(res.data.dateFrom);
      if (res.data.dateTo) setToDate(res.data.dateTo);
      setImportPreview(null);
      setRawImportRows([]);
      setImportFileName('');
      setActiveTab('daily');
      loadMeta();
      loadAttendance();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const openEditRow = (rec) => {
    setEditForm({
      employeeId: rec.employeeId,
      employeeName: `${rec.employeeCode} — ${rec.employeeName}`,
      attendanceDate: rec.attendanceDate || fromDate,
      checkIn: rec.checkIn || '',
      lunchOut: rec.lunchOut || '',
      lunchIn: rec.lunchIn || '',
      checkOut: rec.checkOut || '',
      status: 'Auto',
      currentStatus: rec.status || '',
      currentPunctuality: rec.punctualityStatus || '',
      overtimeNormalHrs: rec.overtimeNormalHrs || 0,
      overtimeNightHrs: rec.overtimeNightHrs || 0,
      overtimeRestHrs: rec.overtimeRestHrs || 0,
      overtimeHolidayHrs: rec.overtimeHolidayHrs || 0,
      notes: rec.notes || ''
    });
    setShowEditModal(true);
  };

  const saveManualEdit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/attendance/manual`, editForm);
      setShowEditModal(false);
      loadAttendance();
    } catch (err) {
      alert(err.response?.data?.message || 'Save failed');
    }
  };

  const rollbackBatch = async (batch) => {
    if (!window.confirm(`Rollback import #${batch.id} (${batch.fileName}) and delete its ${batch.importedRows} attendance rows?`)) return;
    try {
      await axios.delete(`${API_URL}/attendance/imports/${batch.id}`);
      loadMeta();
      loadAttendance();
    } catch (err) {
      alert('Rollback failed');
    }
  };

  const s = dailyData.summary || {};
  const records = dailyData.records || [];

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
    if (p === 'Early') {
      return <span className="badge" style={{ background: '#cffafe', color: '#0e7490', fontWeight: 700 }}>Early</span>;
    }
    if (p === 'On Time') {
      return <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: 700 }}>On Time</span>;
    }
    if (p === 'Late') {
      return (
        <span className="badge bg-warning text-dark" style={{ fontWeight: 700 }}>
          Late{lateMin > 0 ? ` (${lateMin}m)` : ''}
        </span>
      );
    }
    if (p === 'Early Leave') {
      return (
        <span className="badge" style={{ background: '#ffedd5', color: '#c2410c', fontWeight: 700 }}>
          Early Leave{earlyMin > 0 ? ` (${earlyMin}m)` : ''}
        </span>
      );
    }
    if (p === 'Late & Early Leave') {
      return (
        <span className="badge bg-danger" style={{ fontWeight: 700 }}>
          Late &amp; Early{lateMin || earlyMin ? ` (${lateMin}m/${earlyMin}m)` : ''}
        </span>
      );
    }
    return <span className="badge bg-secondary">{p}</span>;
  };

  const largeControlStyle = {
    height: '44px',
    fontSize: '14px',
    fontWeight: 600,
    borderRadius: '10px',
    padding: '8px 12px'
  };

  const tabs = [
    { id: 'daily', label: `Attendance Sheet (${records.length})`, icon: <CalendarCheck size={15} /> },
    { id: 'import', label: 'Import Excel / ZKTeco / CSV', icon: <Upload size={15} /> },
    { id: 'bridge', label: `ZKTeco Bridge (${(bridgeConfig.devices || []).length})`, icon: <Cpu size={15} /> },
    { id: 'history', label: `Import Batches (${batches.length})`, icon: <History size={15} /> }
  ];

  return (
    <div className="page-relative-root">
      <div className="p-4">
        {/* Exact inventorysaasV9 Page Header */}
        <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="hr-page-header-icon"><CalendarCheck size={26} /></div>
            <div>
              <h2 className="page-title mb-0" style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Attendance Register &amp; Excel Importer</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                {isTwoPunch ? '2-punch (Check In / Check Out)' : '4-punch (Morning / Lunch / Evening)'} daily &amp; date-range register, searchable employee filter, and biometric Excel importer (click any row to edit)
              </p>
            </div>
          </div>
          <div className="d-flex align-items-center flex-wrap gap-2">
            <button
              type="button"
              disabled={savingPunchMode}
              className={`btn fw-bold shadow-sm d-inline-flex align-items-center gap-2 ${isTwoPunch ? 'btn-outline-primary' : 'btn-outline-secondary'}`}
              style={{ borderRadius: '10px', height: '40px', fontSize: '13px' }}
              onClick={togglePunchMode}
              title={isTwoPunch ? 'Currently 2-Punch (Lunch hidden). Click to show Lunch Out & Lunch In.' : 'Currently 4-Punch (Lunch shown). Click to hide Lunch Out & Lunch In.'}
            >
              {isTwoPunch ? <Eye size={15} /> : <EyeOff size={15} />}
              {isTwoPunch ? '2-Punch (Show Lunch)' : '4-Punch (Hide Lunch)'}
            </button>
            <button type="button" className="btn-modern btn-secondary shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={handleDownloadTemplate}>
              <Download size={15} /> Excel Template
            </button>
            <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={() => setActiveTab('import')}>
              <Upload size={15} /> Import Daily Excel
            </button>
          </div>
        </div>

        <div className="no-print mb-3">
          <ResponsiveTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
        </div>

        {/* TAB 1: DAILY & DATE-RANGE ATTENDANCE SHEET */}
        {activeTab === 'daily' && (
          <div className="mt-3">
            {/* Upgraded Spacious Filter Card */}
            <div className="dashboard-card mb-3" style={{ padding: '18px 20px' }}>
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0e7490' }}>
                  🇪🇹 {fromDate === toDate
                    ? formatEthiopianDate(fromDate)
                    : `${formatEthiopianDate(fromDate)}  →  ${formatEthiopianDate(toDate)} (${s.daysCount || 1} days)`}
                  {s.holidayName && <span className="badge bg-info text-dark ms-2">Holiday: {s.holidayName}</span>}
                </div>
                <div className="d-flex flex-wrap gap-2">
                  <button type="button" className="btn btn-sm btn-outline-primary fw-bold" onClick={() => setQuickRange('today')}>Today</button>
                  <button type="button" className="btn btn-sm btn-outline-primary fw-bold" onClick={() => setQuickRange('7days')}>Last 7 Days</button>
                  <button type="button" className="btn btn-sm btn-outline-primary fw-bold" onClick={() => setQuickRange('month')}>This Month</button>
                </div>
              </div>

              <div className="row g-3 align-items-end">
                <div className="col-md-6 col-lg-3">
                  <label className="form-label fw-bold" style={{ fontSize: '13px', marginBottom: 6 }}>From Date</label>
                  <input
                    type="date"
                    className="form-control"
                    style={largeControlStyle}
                    value={fromDate}
                    onChange={e => {
                      const val = e.target.value;
                      setFromDate(val);
                      if (val && toDate && val > toDate) setToDate(val);
                    }}
                  />
                </div>

                <div className="col-md-6 col-lg-3">
                  <label className="form-label fw-bold" style={{ fontSize: '13px', marginBottom: 6 }}>To Date</label>
                  <input
                    type="date"
                    className="form-control"
                    style={largeControlStyle}
                    value={toDate}
                    onChange={e => {
                      const val = e.target.value;
                      setToDate(val);
                      if (val && fromDate && val < fromDate) setFromDate(val);
                    }}
                  />
                </div>

                <div className="col-md-12 col-lg-6">
                  <label className="form-label fw-bold" style={{ fontSize: '13px', marginBottom: 6 }}>Employee (Searchable)</label>
                  <SearchableSelect
                    options={employeeOptions}
                    value={employeeFilter}
                    onChange={(val) => setEmployeeFilter(val)}
                    placeholder="All Employees (Search by Name / Code)..."
                    icon={<Users size={16} />}
                    style={{ minHeight: '44px', fontSize: '14px', borderRadius: '10px' }}
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-bold" style={{ fontSize: '13px', marginBottom: 6 }}>Department</label>
                  <select
                    className="form-select"
                    style={largeControlStyle}
                    value={deptFilter}
                    onChange={e => {
                      setDeptFilter(e.target.value);
                      setEmployeeFilter('');
                    }}
                  >
                    <option value="">All Departments</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-bold" style={{ fontSize: '13px', marginBottom: 6 }}>Attendance Status</label>
                  <select
                    className="form-select"
                    style={largeControlStyle}
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                  >
                    <option value="All">All Statuses</option>
                    <option value="Present">Present</option>
                    <option value="Half Day">Half Day</option>
                    <option value="Absent">Absent</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Holiday">Holiday</option>
                    <option value="Weekend">Weekend</option>
                  </select>
                </div>

                <div className="col-md-4">
                  <label className="form-label fw-bold" style={{ fontSize: '13px', marginBottom: 6 }}>Punctuality / Timing</label>
                  <select
                    className="form-select"
                    style={largeControlStyle}
                    value={punctualityFilter}
                    onChange={e => setPunctualityFilter(e.target.value)}
                  >
                    <option value="All">All Timing</option>
                    <option value="Early">Early</option>
                    <option value="On Time">On Time</option>
                    <option value="Late">Late</option>
                    <option value="Early Leave">Early Leave</option>
                    <option value="Late & Early Leave">Late &amp; Early Leave</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Dual-Status KPI Strip (Attendance + Punctuality) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))', gap: 10, marginBottom: 16 }}>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small text-muted fw-bold">{fromDate === toDate ? 'Staff' : 'Records'}</div>
                <div className="fs-5 fw-bold">{fromDate === toDate ? (s.totalEmployees || 0) : (s.totalRecords || 0)}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small text-success fw-bold">Present</div>
                <div className="fs-5 fw-bold text-success">{s.present || 0}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small text-info fw-bold">Half Day</div>
                <div className="fs-5 fw-bold text-info">{s.halfDay || 0}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small text-danger fw-bold">Absent</div>
                <div className="fs-5 fw-bold text-danger">{s.absent || 0}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small text-primary fw-bold">On Leave</div>
                <div className="fs-5 fw-bold text-primary">{s.onLeave || 0}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small fw-bold" style={{ color: '#0e7490' }}>Early</div>
                <div className="fs-5 fw-bold" style={{ color: '#0e7490' }}>{s.early || 0}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small text-warning fw-bold">Late</div>
                <div className="fs-5 fw-bold text-warning">{s.late || 0}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small fw-bold" style={{ color: '#c2410c' }}>Early Leave</div>
                <div className="fs-5 fw-bold" style={{ color: '#c2410c' }}>{s.earlyLeave || 0}</div>
              </div>
              <div className="p-2 px-3 rounded border" style={{ background: 'var(--card-bg)' }}>
                <div className="small fw-bold" style={{ color: '#0f766e' }}>OT Hrs</div>
                <div className="fs-5 fw-bold" style={{ color: '#0f766e' }}>{s.totalOvertimeHrs || 0}h</div>
              </div>
            </div>

            {/* Server-side Batch Pagination Banner when > 500 records */}
            {dailyData.pagination && dailyData.pagination.totalPages > 1 && (
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3 p-2 px-3 rounded border no-print" style={{ background: '#eaf8fa', borderColor: '#62c9d5' }}>
                <div className="small fw-bold" style={{ color: '#0e7490' }}>
                  Showing batch {dailyData.pagination.page} of {dailyData.pagination.totalPages} ({records.length} of {dailyData.pagination.totalRecords.toLocaleString()} total records) — filter by Employee/Department or page through batches for instant speed.
                </div>
                <div className="d-flex align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary fw-bold"
                    disabled={attPage <= 1}
                    onClick={() => { const p = Math.max(1, attPage - 1); setAttPage(p); loadAttendance(p); }}
                  >
                    ← Previous 500
                  </button>
                  <span className="small fw-bold">Page {attPage} / {dailyData.pagination.totalPages}</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary fw-bold"
                    disabled={attPage >= dailyData.pagination.totalPages}
                    onClick={() => { const p = Math.min(dailyData.pagination.totalPages, attPage + 1); setAttPage(p); }}
                  >
                    Next 500 →
                  </button>
                </div>
              </div>
            )}

            {/* Clickable Attendance Table (No Actions column) */}
            <DataTableWrapper
              id="hr-daily-att-table"
              exportTitle={`Attendance_${fromDate}_to_${toDate}`}
              dataKey={`att-${punchMode}-${attPage}-${fromDate}-${toDate}-${employeeFilter}-${deptFilter}-${statusFilter}-${punctualityFilter}-${records.length}`}
            >
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Emp Code</th>
                  <th>Employee</th>
                  <th>Dept &amp; Shift</th>
                  <th>{isTwoPunch ? 'Check In' : 'Morning In'}</th>
                  {!isTwoPunch && <th>Lunch Out</th>}
                  {!isTwoPunch && <th>Lunch In</th>}
                  <th>{isTwoPunch ? 'Check Out' : 'Evening Out'}</th>
                  <th>Work Hrs</th>
                  <th>Attendance</th>
                  <th>Punctuality</th>
                </tr>
              </thead>
              <tbody>
                {records.map(rec => (
                  <tr key={rec.rowKey || `${rec.employeeId}_${rec.attendanceDate}`} className="hr-clickable-row" onClick={() => openEditRow(rec)} title="Click to view / edit 4-punch daily attendance">
                    <td>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <strong>{rec.attendanceDate}</strong>
                        {getDayName(rec.attendanceDate) && (
                          <span
                            className="badge"
                            style={{
                              background: ['Sun', 'Sat'].includes(getDayName(rec.attendanceDate)) ? 'rgba(245, 158, 11, 0.16)' : 'rgba(98, 201, 213, 0.18)',
                              color: ['Sun', 'Sat'].includes(getDayName(rec.attendanceDate)) ? '#b45309' : '#0e7490',
                              fontWeight: 700,
                              fontSize: '11px',
                              padding: '3px 7px',
                              borderRadius: '6px'
                            }}
                          >
                            {getDayName(rec.attendanceDate)}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '10.5px', color: '#0e7490', fontWeight: 700, marginTop: 2 }}>
                        🇪🇹 {formatEthCached(rec.attendanceDate)}
                      </div>
                    </td>
                    <td><span className="hr-code-pill">{rec.employeeCode}</span></td>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <div className="hr-avatar-badge" style={{ width: 32, height: 32, fontSize: '0.78rem' }}>
                          {(rec.employeeName || 'E').trim().charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700 }}>{rec.employeeName}</div>
                          {rec.notes && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{rec.notes}</div>}
                        </div>
                      </div>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      <div className="fw-semibold">{rec.departmentName}</div>
                      <div className="text-muted" style={{ fontSize: 11 }}>{rec.shiftName} ({rec.shiftTime})</div>
                    </td>
                    <td><code>{rec.checkIn || '--:--'}</code></td>
                    {!isTwoPunch && <td><code>{rec.lunchOut || '--:--'}</code></td>}
                    {!isTwoPunch && <td><code>{rec.lunchIn || '--:--'}</code></td>}
                    <td><code>{rec.checkOut || '--:--'}</code></td>
                    <td>
                      <strong>{rec.workHours || 0}h</strong>
                      {rec.totalOvertimeHrs > 0 && (
                        <div style={{ fontSize: 10.5, color: '#0e7490', fontWeight: 700 }}>+{rec.totalOvertimeHrs}h OT</div>
                      )}
                    </td>
                    <td>{statusBadge(rec.status)}</td>
                    <td>{punctualityBadge(rec.punctualityStatus, rec.lateMinutes, rec.earlyLeaveMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* TAB 2: SMART EXCEL / CSV / ZKTECO IMPORTER */}
        {activeTab === 'import' && (
          <div className="mt-3">
            <div className="dashboard-card p-4 mb-3">
              <h5 style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>Upload Daily or Monthly Attendance Excel / CSV (4-Punch Ready)</h5>
              <p className="small text-muted mb-3">
                Supports our 4-punch Excel template (<code>Morning In</code>, <code>Lunch Out</code>, <code>Lunch In</code>, <code>Evening Out</code>) AND raw ZKTeco / Hikvision biometric punch logs (<code>Employee Code</code>, <code>Device User ID / AC-No</code>, <code>Date/Time</code>).
                Both <strong>Attendance Status</strong> (Present / Half Day / Absent / On Leave / Holiday / Weekend) and <strong>Punctuality</strong> (Early / On Time / Late / Early Leave) are calculated automatically!
              </p>

              <div className="row g-3 align-items-end">
                <div className="col-md-4">
                  <label className="form-label fw-bold" style={{ fontSize: '13px' }}>Default Date (if file omits Date column)</label>
                  <input type="date" className="form-control" style={largeControlStyle} value={importDefaultDate} onChange={e => setImportDefaultDate(e.target.value)} />
                </div>
                <div className="col-md-5">
                  <label className="form-label fw-bold" style={{ fontSize: '13px' }}>Choose Excel (.xlsx / .xls) or CSV File</label>
                  <input type="file" accept=".xlsx,.xls,.csv" className="form-control" style={largeControlStyle} onChange={handleFileSelect} />
                </div>
                <div className="col-md-3">
                  <button type="button" className="btn btn-outline-primary w-100 fw-bold" style={{ height: '44px', borderRadius: '10px' }} onClick={handleDownloadTemplate}>
                    <Download size={15} className="me-1" /> Download Template
                  </button>
                </div>
              </div>
            </div>

            {importing && <div className="alert alert-info py-2 small">Processing Excel rows against employee shifts...</div>}

            {importPreview && (
              <div className="dashboard-card p-3">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <div>
                    <h5 className="mb-0" style={{ fontSize: 14, fontWeight: 800 }}>Import Preview — {importFileName}</h5>
                    <div className="small text-muted">
                      Range: <strong>{importPreview.dateFrom || '-'} → {importPreview.dateTo || '-'}</strong> •{' '}
                      <span className="text-success fw-bold">{importPreview.matchedCount} matched</span> •{' '}
                      <span className="text-danger fw-bold">{importPreview.unmatchedCount} unmatched</span>
                    </div>
                  </div>
                  <button type="button" className="btn-modern btn-primary" disabled={importing || importPreview.matchedCount === 0} onClick={handleConfirmImport}>
                    <CheckCircle2 size={15} /> Confirm &amp; Save {importPreview.matchedCount} Record(s)
                  </button>
                </div>

                {importPreview.unmatched?.length > 0 && (
                  <div className="alert alert-warning py-2 small mb-3">
                    <AlertTriangle size={14} className="me-1" />
                    <strong>{importPreview.unmatched.length} row(s) skipped:</strong>{' '}
                    {importPreview.unmatched.slice(0, 5).map(u => `Row ${u.rowNumber} (${u.identifier}: ${u.reason})`).join('; ')}
                  </div>
                )}

                <div className="table-responsive" style={{ maxHeight: 360 }}>
                  <table className="table table-sm table-bordered align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Employee</th>
                        <th>Date</th>
                        <th>Morning In</th>
                        <th>Lunch Out</th>
                        <th>Lunch In</th>
                        <th>Evening Out</th>
                        <th>Hrs</th>
                        <th>Attendance</th>
                        <th>Punctuality</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(importPreview.records || []).map((r, i) => (
                        <tr key={i}>
                          <td><strong>{r.employeeCode}</strong></td>
                          <td>{r.employeeName}</td>
                          <td>
                            {r.attendanceDate}{' '}
                            {getDayName(r.attendanceDate) && (
                              <span className="badge bg-light text-dark border ms-1">{getDayName(r.attendanceDate)}</span>
                            )}
                          </td>
                          <td><code>{r.checkIn || '--:--'}</code></td>
                          <td><code>{r.lunchOut || '--:--'}</code></td>
                          <td><code>{r.lunchIn || '--:--'}</code></td>
                          <td><code>{r.checkOut || '--:--'}</code></td>
                          <td><strong>{r.workHours}h</strong></td>
                          <td>{statusBadge(r.status)}</td>
                          <td>{punctualityBadge(r.punctualityStatus, r.lateMinutes, r.earlyLeaveMinutes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ZKTECO U350 LOCAL BRIDGE AGENT (.EXE) */}
        {activeTab === 'bridge' && (
          <div className="mt-3">
            <div className="row g-3 mb-3">
              {/* Step 1: Download Local Windows Bridge .exe */}
              <div className="col-lg-5">
                <div className="dashboard-card p-4 h-100" style={{ borderTop: '3px solid var(--odoo-primary)' }}>
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <Cpu size={18} color="var(--odoo-primary-dk)" />
                    <h5 className="mb-0" style={{ fontSize: 15, fontWeight: 800 }}>1. Download Local Bridge Agent (Windows)</h5>
                  </div>
                  <p className="small text-muted mb-3">
                    Install this lightweight standalone Windows app on any office PC on the same LAN as your <strong>ZKTeco U350</strong> (port <code>4370</code>). No Node.js installation or router port-forwarding needed!
                  </p>
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                    <a
                      href={`${API_URL}/attendance/bridge/download`}
                      className={`btn-modern btn-primary text-decoration-none ${!bridgeConfig.downloadReady ? 'disabled' : ''}`}
                      style={{ borderRadius: '10px', height: '42px' }}
                    >
                      <Download size={16} /> Download HRV1-ZK-Bridge.exe
                    </a>
                    {bridgeConfig.downloadReady && (
                      <span className="small text-muted fw-semibold">
                        {(bridgeConfig.downloadSizeBytes / (1024 * 1024)).toFixed(1)} MB • Windows 64-bit
                      </span>
                    )}
                  </div>
                  <div className="p-2 px-3 rounded small" style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)' }}>
                    <strong>First-run tip:</strong> If Windows SmartScreen appears, click <em>More info → Run anyway</em>. The agent opens its setup screen automatically at <code>http://localhost:4375</code>.
                  </div>
                </div>
              </div>

              {/* Step 2: Cloud Server URL & Sync Token */}
              <div className="col-lg-7">
                <div className="dashboard-card p-4 h-100" style={{ borderTop: '3px solid #16a34a' }}>
                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                    <div className="d-flex align-items-center gap-2">
                      <Wifi size={18} color="#16a34a" />
                      <h5 className="mb-0" style={{ fontSize: 15, fontWeight: 800 }}>2. Paste These Credentials into the Bridge Agent</h5>
                    </div>
                    <button type="button" className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1" onClick={handleRegenerateToken}>
                      <RefreshCw size={13} /> Regenerate Token
                    </button>
                  </div>
                  <p className="small text-muted mb-3">
                    Each employee&apos;s <strong>Biometric Device ID</strong> (in <em>Employees</em>) is matched automatically, and punches flow into HRV1&apos;s 4-punch &amp; Company Offsets engine.
                  </p>

                  <div className="mb-3">
                    <label className="form-label small fw-bold mb-1">Nine HR Cloud Server URL</label>
                    <div className="input-group">
                      <input type="text" readOnly className="form-control" style={largeControlStyle} value={window.location.origin} />
                      <button type="button" className="btn btn-outline-primary fw-bold" onClick={() => handleCopyText('url', window.location.origin)}>
                        <Copy size={14} className="me-1" /> {copiedField === 'url' ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="form-label small fw-bold mb-1">Company Sync Token (Keep Secret)</label>
                    <div className="input-group">
                      <input
                        type={showToken ? 'text' : 'password'}
                        readOnly
                        className="form-control font-monospace"
                        style={largeControlStyle}
                        value={bridgeConfig.syncToken || ''}
                      />
                      <button type="button" className="btn btn-outline-secondary" onClick={() => setShowToken(p => !p)} title={showToken ? 'Hide token' : 'Show token'}>
                        {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                      <button type="button" className="btn btn-outline-primary fw-bold" onClick={() => handleCopyText('token', bridgeConfig.syncToken)}>
                        <Copy size={14} className="me-1" /> {copiedField === 'token' ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3: Connected Biometric Devices Live Monitor */}
            <div className="premium-table-container">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3 px-1">
                <div>
                  <h5 className="mb-0" style={{ fontSize: 15, fontWeight: 800 }}>3. Connected ZKTeco Devices</h5>
                  <div className="small text-muted">Devices appear here automatically as soon as your local HRV1-ZK-Bridge agent connects or syncs (click any row to remove)</div>
                </div>
                <button type="button" className="btn btn-sm btn-outline-primary fw-bold d-inline-flex align-items-center gap-1" onClick={loadBridge}>
                  <RefreshCw size={14} /> Refresh Status
                </button>
              </div>
              <DataTableWrapper bare id="hr-zk-devices-table" exportTitle="Biometric_Devices" dataKey={`devs-${(bridgeConfig.devices || []).length}-${(bridgeConfig.devices || []).map(d => `${d.id}:${d.lastSyncAt}:${d.lastStatus}`).join('|')}`}>
                <thead>
                  <tr>
                    <th>Device Name</th>
                    <th>LAN IP : Port</th>
                    <th>Model / Serial</th>
                    <th>Status</th>
                    <th>Last Sync</th>
                    <th>Last Records</th>
                  </tr>
                </thead>
                <tbody>
                  {(bridgeConfig.devices || []).map(dev => {
                    const isOnline = dev.lastStatus === 'Online';
                    return (
                      <tr key={dev.id} className="hr-clickable-row" onClick={() => handleDeleteDevice(dev)} title="Click to remove device from monitor list">
                        <td><strong>{dev.deviceName}</strong></td>
                        <td><span className="hr-code-pill">{dev.ipAddress}:{dev.port}</span></td>
                        <td>
                          <div className="fw-semibold">{dev.model || 'ZKTeco U350'}</div>
                          {dev.serialNumber && <div className="small text-muted">{dev.serialNumber}</div>}
                        </td>
                        <td>
                          <span className={`badge ${isOnline ? 'bg-success' : 'bg-danger'}`} style={{ padding: '5px 10px', borderRadius: '8px' }}>
                            {dev.lastStatus || 'Pending'}
                          </span>
                          {dev.lastError && <div className="small text-danger mt-1">{dev.lastError}</div>}
                        </td>
                        <td style={{ fontSize: 12.5 }}>{dev.lastSyncAt ? new Date(dev.lastSyncAt).toLocaleString() : 'Never'}</td>
                        <td><strong>{dev.lastSyncCount || 0}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTableWrapper>
            </div>

            {/* Step 4: Machine User Sync Queue (Add / Remove Employees on ZKTeco) */}
            <div className="premium-table-container mt-3">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3 px-1">
                <div>
                  <h5 className="mb-0" style={{ fontSize: 15, fontWeight: 800 }}>4. Machine User Sync Queue (Add / Remove Employees)</h5>
                  <div className="small text-muted">Commands queued from the <strong>Employees</strong> page are picked up automatically by your local HRV1-ZK-Bridge.exe every ~15 seconds</div>
                </div>
                <button type="button" className="btn btn-sm btn-outline-primary fw-bold d-inline-flex align-items-center gap-1" onClick={loadBridge}>
                  <RefreshCw size={14} /> Refresh Queue
                </button>
              </div>
              <DataTableWrapper bare id="hr-zk-commands-table" exportTitle="Biometric_User_Commands" dataKey={`cmds-${machineCommands.length}-${machineCommands.map(c => `${c.id}:${c.status}`).join('|')}`}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Action</th>
                    <th>Employee / Device ID</th>
                    <th>Target Machine</th>
                    <th>Status</th>
                    <th>Result / Time</th>
                    <th className="no-print">Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {machineCommands.map(cmd => {
                    const isAdd = cmd.commandType === 'ADD_USER';
                    const statusBadge =
                      cmd.status === 'Completed' ? 'bg-success' :
                      cmd.status === 'Failed' ? 'bg-danger' :
                      cmd.status === 'Processing' ? 'bg-info text-dark' :
                      'bg-warning text-dark';
                    return (
                      <tr key={cmd.id}>
                        <td><strong>#{cmd.id}</strong></td>
                        <td>
                          <span className={`badge ${isAdd ? 'bg-primary' : 'bg-danger'}`} style={{ padding: '5px 9px', borderRadius: '8px' }}>
                            {isAdd ? 'Add / Update User' : 'Remove User'}
                          </span>
                        </td>
                        <td>
                          <div className="fw-bold">{cmd.employeeName || cmd.empFullName || '—'}</div>
                          <div className="small text-muted">Device ID: <code>{cmd.deviceUserId}</code> {cmd.employeeCode ? `• ${cmd.employeeCode}` : ''}</div>
                        </td>
                        <td><span className="hr-code-pill">{cmd.targetDeviceIp === 'ALL' ? 'All Devices' : cmd.targetDeviceIp}</span></td>
                        <td>
                          <span className={`badge ${statusBadge}`} style={{ padding: '5px 10px', borderRadius: '8px' }}>
                            {cmd.status}
                          </span>
                        </td>
                        <td style={{ fontSize: 12, maxWidth: 260 }}>
                          {cmd.resultMessage && <div>{cmd.resultMessage}</div>}
                          <div className="text-muted">
                            {cmd.executedAt ? `Done: ${new Date(cmd.executedAt).toLocaleString()}` : `Queued: ${new Date(cmd.createdAt).toLocaleString()}`}
                          </div>
                        </td>
                        <td className="no-print">
                          <div className="d-flex gap-1">
                            {cmd.status === 'Failed' && (
                              <button type="button" className="btn btn-sm btn-outline-primary py-0 px-2" onClick={() => handleRetryCommand(cmd.id)} title="Retry command">
                                <RotateCcw size={13} />
                              </button>
                            )}
                            <button type="button" className="btn btn-sm btn-outline-danger py-0 px-2" onClick={() => handleDeleteCommand(cmd.id)} title="Delete from log">
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTableWrapper>
            </div>
          </div>
        )}

        {/* TAB 4: IMPORT HISTORY & ROLLBACK (Click any row to rollback batch) */}
        {activeTab === 'history' && (
          <div className="mt-3">
            <DataTableWrapper id="hr-att-batches-table" exportTitle="Attendance_Import_Batches" dataKey={`batches-${batches.length}`}>
              <thead>
                <tr>
                  <th>Batch #</th>
                  <th>File Name</th>
                  <th>Date Range</th>
                  <th>Imported / Skipped</th>
                  <th>Imported By</th>
                  <th>Uploaded Date</th>
                </tr>
              </thead>
              <tbody>
                {batches.map(b => (
                  <tr key={b.id} className="hr-clickable-row" onClick={() => rollbackBatch(b)} title="Click to rollback this import batch">
                    <td><strong>#{b.id}</strong></td>
                    <td>{b.fileName}</td>
                    <td>{b.dateFrom ? String(b.dateFrom).slice(0, 10) : '-'} → {b.dateTo ? String(b.dateTo).slice(0, 10) : '-'}</td>
                    <td><span className="text-success fw-bold">{b.importedRows}</span> / <span className="text-danger">{b.skippedRows}</span></td>
                    <td>{b.importedBy || '-'}</td>
                    <td>{b.created_at ? String(b.created_at).slice(0, 10) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}
      </div>

      {/* MANUAL DAILY ATTENDANCE EDIT MODAL (4-Punch + Auto Dual Status — Closes ONLY via X or Cancel) */}
      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 600 }}>
            <div className="modal-header">
              <h3 className="modal-title">Edit Daily Attendance ({isTwoPunch ? '2-Punch' : '4-Punch'})</h3>
              <button type="button" className="modal-close" onClick={() => setShowEditModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={saveManualEdit}>
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <div className="fw-bold" style={{ color: '#0e7490' }}>
                  {editForm.employeeName} — {editForm.attendanceDate} ({getDayName(editForm.attendanceDate)}) • 🇪🇹 {formatEthiopianDate(editForm.attendanceDate)}
                </div>
                <div className="d-flex gap-1 align-items-center">
                  {editForm.currentStatus && statusBadge(editForm.currentStatus)}
                  {editForm.currentPunctuality && punctualityBadge(editForm.currentPunctuality)}
                </div>
              </div>

              <div className="p-3 rounded mb-3" style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)' }}>
                <div className="small fw-bold text-muted text-uppercase mb-2">Daily Check-In / Check-Out Punches</div>
                <div className="row g-2">
                  <div className={isTwoPunch ? 'col-6' : 'col-6 col-sm-3'}>
                    <label className="form-label small fw-bold">{isTwoPunch ? 'Check In' : 'Morning In'}</label>
                    <input type="time" className="form-control" value={editForm.checkIn || ''} onChange={e => setEditForm({ ...editForm, checkIn: e.target.value })} />
                  </div>
                  {!isTwoPunch && (
                    <div className="col-6 col-sm-3">
                      <label className="form-label small fw-bold">Lunch Out</label>
                      <input type="time" className="form-control" value={editForm.lunchOut || ''} onChange={e => setEditForm({ ...editForm, lunchOut: e.target.value })} />
                    </div>
                  )}
                  {!isTwoPunch && (
                    <div className="col-6 col-sm-3">
                      <label className="form-label small fw-bold">Lunch In</label>
                      <input type="time" className="form-control" value={editForm.lunchIn || ''} onChange={e => setEditForm({ ...editForm, lunchIn: e.target.value })} />
                    </div>
                  )}
                  <div className={isTwoPunch ? 'col-6' : 'col-6 col-sm-3'}>
                    <label className="form-label small fw-bold">{isTwoPunch ? 'Check Out' : 'Evening Out'}</label>
                    <input type="time" className="form-control" value={editForm.checkOut || ''} onChange={e => setEditForm({ ...editForm, checkOut: e.target.value })} />
                  </div>
                </div>
              </div>

              <div className="row g-2 mb-3">
                <div className="col-12">
                  <label className="form-label small fw-bold">Attendance Status</label>
                  <select className="form-select" value={editForm.status} onChange={e => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="Auto">Auto-Calculate from Punches &amp; Shift (Recommended)</option>
                    <option value="Present">Manual Override: Present</option>
                    <option value="Half Day">Manual Override: Half Day</option>
                    <option value="Absent">Manual Override: Absent</option>
                    <option value="On Leave">Manual Override: On Leave</option>
                    <option value="Holiday">Manual Override: Holiday</option>
                    <option value="Weekend">Manual Override: Weekend</option>
                  </select>
                  <div className="form-text" style={{ fontSize: 11.5 }}>
                    Punctuality (<strong>Early</strong>, <strong>On Time</strong>, <strong>Late</strong>, <strong>Early Leave</strong>, <strong>Late &amp; Early Leave</strong>) and Work Hours are automatically calculated from your punches against the employee&apos;s shift schedule on Save.
                  </div>
                </div>
                <div className="col-3">
                  <label className="form-label small fw-bold">OT 1.5×</label>
                  <input type="number" step="0.25" className="form-control" value={editForm.overtimeNormalHrs} onChange={e => setEditForm({ ...editForm, overtimeNormalHrs: Number(e.target.value) })} />
                </div>
                <div className="col-3">
                  <label className="form-label small fw-bold">Night 1.75×</label>
                  <input type="number" step="0.25" className="form-control" value={editForm.overtimeNightHrs} onChange={e => setEditForm({ ...editForm, overtimeNightHrs: Number(e.target.value) })} />
                </div>
                <div className="col-3">
                  <label className="form-label small fw-bold">Rest 2.0×</label>
                  <input type="number" step="0.25" className="form-control" value={editForm.overtimeRestHrs} onChange={e => setEditForm({ ...editForm, overtimeRestHrs: Number(e.target.value) })} />
                </div>
                <div className="col-3">
                  <label className="form-label small fw-bold">Hol 2.5×</label>
                  <input type="number" step="0.25" className="form-control" value={editForm.overtimeHolidayHrs} onChange={e => setEditForm({ ...editForm, overtimeHolidayHrs: Number(e.target.value) })} />
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Notes</label>
                <input className="form-control" value={editForm.notes || ''} onChange={e => setEditForm({ ...editForm, notes: e.target.value })} />
              </div>
              <div className="form-actions">
                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowEditModal(false)}>Cancel</button>
                <button type="submit" className="btn-modern btn-primary">Save &amp; Auto-Calculate</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Attendance;
