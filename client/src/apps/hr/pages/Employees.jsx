import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Users, Plus, Edit2, Trash2, X, Building2, Briefcase, Clock, UserPlus, Check, Cpu, UserMinus
} from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import ResponsiveTabs from '../../../components/HrResponsiveTabs';

const WEEKDAYS = [
  { num: 1, label: 'Mon' },
  { num: 2, label: 'Tue' },
  { num: 3, label: 'Wed' },
  { num: 4, label: 'Thu' },
  { num: 5, label: 'Fri' },
  { num: 6, label: 'Sat' },
  { num: 0, label: 'Sun' }
];

const EMPTY_EMP = {
  employeeCode: '', deviceUserId: '', firstName: '', middleName: '', lastName: '', fullNameAm: '',
  gender: 'Male', dateOfBirth: '', phone: '', email: '', address: '',
  nationalId: '', tinNumber: '', pensionNumber: '', pensionExempt: false,
  bankName: '', bankAccountNo: '', emergencyContactName: '', emergencyContactPhone: '',
  departmentId: '', positionId: '', shiftId: '', employmentType: 'Permanent',
  hireDate: new Date().toISOString().slice(0, 10), probationEndDate: '', contractEndDate: '',
  basicSalary: 0, transportAllowance: 0, housingAllowance: 0, positionAllowance: 0,
  otherTaxableAllowance: 0, otherNonTaxableAllowance: 0, costSharingPercent: 0, status: 'Active', notes: ''
};

const EMPTY_SHIFT = {
  name: '', startTime: '08:30', endTime: '17:30',
  trackLunch: true, lunchOutTime: '12:30', lunchInTime: '13:30',
  breakMinutes: 60, graceMinutes: 15,
  workingDays: [1, 2, 3, 4, 5, 6], saturdayHalfDay: true, saturdayEndTime: '12:30',
  isNightShift: false, isOvernight: false, description: ''
};

const Employees = () => {
  const [activeTab, setActiveTab] = useState('employees');
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [positions, setPositions] = useState([]);
  const [shifts, setShifts] = useState([]);

  // Modals (ALL modals close ONLY via X or Cancel!)
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [empForm, setEmpForm] = useState(EMPTY_EMP);

  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [shiftForm, setShiftForm] = useState(EMPTY_SHIFT);

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignShiftTarget, setAssignShiftTarget] = useState(null);
  const [selectedEmpIds, setSelectedEmpIds] = useState([]);
  const [assignDeptFilter, setAssignDeptFilter] = useState('');

  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '' });

  const [showPosModal, setShowPosModal] = useState(false);
  const [editingPos, setEditingPos] = useState(null);
  const [posForm, setPosForm] = useState({ title: '', departmentId: '', description: '' });

  // ZKTeco Biometric Machine Sync State
  const [bridgeDevices, setBridgeDevices] = useState([]);
  const [machineTargetIp, setMachineTargetIp] = useState('ALL');
  const [machineRole, setMachineRole] = useState(0);
  const [machineCardNo, setMachineCardNo] = useState('');
  const [machinePin, setMachinePin] = useState('');
  const [machineSyncMsg, setMachineSyncMsg] = useState(null);
  const [machineSyncLoading, setMachineSyncLoading] = useState(false);
  const [syncToMachineOnSave, setSyncToMachineOnSave] = useState(false);
  const [removeFromMachineOnTerminate, setRemoveFromMachineOnTerminate] = useState(false);

  const loadAll = async () => {
    const [eRes, dRes, pRes, sRes, bRes] = await Promise.all([
      axios.get(`${API_URL}/employees`),
      axios.get(`${API_URL}/org/departments`),
      axios.get(`${API_URL}/org/positions`),
      axios.get(`${API_URL}/org/shifts`),
      axios.get(`${API_URL}/attendance/bridge/config`).catch(() => ({ data: { devices: [] } }))
    ]);
    setEmployees(eRes.data || []);
    setDepartments(dRes.data || []);
    setPositions(pRes.data || []);
    setShifts(sRes.data || []);
    setBridgeDevices(bRes?.data?.devices || []);
  };

  useEffect(() => { loadAll(); }, []);

  // ─── EMPLOYEE HANDLERS ────────────────────────────────────────────────────
  const openNewEmployee = async () => {
    setEditingEmp(null);
    let nextCode = 'EMP-001', nextDev = '1';
    try {
      const res = await axios.get(`${API_URL}/employees/next-code`);
      nextCode = res.data.nextCode;
      nextDev = res.data.nextDeviceUserId;
    } catch (_) {}
    setEmpForm({
      ...EMPTY_EMP,
      employeeCode: nextCode,
      deviceUserId: nextDev,
      departmentId: departments[0]?.id || '',
      shiftId: shifts[0]?.id || ''
    });
    setMachineTargetIp('ALL');
    setMachineRole(0);
    setMachineCardNo('');
    setMachinePin('');
    setMachineSyncMsg(null);
    setSyncToMachineOnSave(false);
    setRemoveFromMachineOnTerminate(false);
    setShowEmpModal(true);
  };

  const openEditEmployee = (emp) => {
    setEditingEmp(emp);
    setEmpForm({
      ...EMPTY_EMP,
      ...emp,
      dateOfBirth: emp.dateOfBirth ? String(emp.dateOfBirth).slice(0, 10) : '',
      hireDate: emp.hireDate ? String(emp.hireDate).slice(0, 10) : '',
      probationEndDate: emp.probationEndDate ? String(emp.probationEndDate).slice(0, 10) : '',
      contractEndDate: emp.contractEndDate ? String(emp.contractEndDate).slice(0, 10) : '',
      departmentId: emp.departmentId || '',
      positionId: emp.positionId || '',
      shiftId: emp.shiftId || '',
      pensionExempt: Boolean(emp.pensionExempt)
    });
    setMachineTargetIp('ALL');
    setMachineRole(0);
    setMachineCardNo('');
    setMachinePin('');
    setMachineSyncMsg(null);
    setSyncToMachineOnSave(false);
    setRemoveFromMachineOnTerminate(false);
    setShowEmpModal(true);
  };

  const queueMachineCommand = async (commandType) => {
    const devUid = String(empForm.deviceUserId || editingEmp?.deviceUserId || '').trim();
    const fullName = [empForm.firstName || editingEmp?.firstName, empForm.lastName || editingEmp?.lastName].filter(Boolean).join(' ').trim();
    if (!devUid) {
      setMachineSyncMsg({ ok: false, text: 'Assign a Biometric Device User ID first before syncing to the ZKTeco machine.' });
      return;
    }
    if (commandType === 'DELETE_USER') {
      const confirmed = window.confirm(
        `Remove '${fullName || devUid}' (Device ID: ${devUid}) and their fingerprints from the ZKTeco machine?\n\nTheir employee record and historical attendance in Nine HR will NOT be deleted.`
      );
      if (!confirmed) return;
    }
    setMachineSyncLoading(true);
    setMachineSyncMsg(null);
    try {
      const res = await axios.post(`${API_URL}/attendance/bridge/commands`, {
        commandType,
        employeeId: editingEmp?.id || null,
        deviceUserId: devUid,
        employeeName: fullName,
        userRole: Number(machineRole) || 0,
        cardNo: machineCardNo || null,
        pinPassword: machinePin || null,
        targetDeviceIp: machineTargetIp || 'ALL'
      });
      setMachineSyncMsg({ ok: true, text: res.data?.message || 'Command queued for ZKTeco Bridge.' });
    } catch (err) {
      setMachineSyncMsg({ ok: false, text: err.response?.data?.message || err.response?.data?.error || 'Failed to queue machine command.' });
    } finally {
      setMachineSyncLoading(false);
    }
  };

  const bulkPushActiveToMachine = async () => {
    const activeWithId = employees.filter(e => e.status === 'Active' && String(e.deviceUserId || '').trim());
    if (activeWithId.length === 0) {
      alert('No active employees with a Biometric Device User ID found.');
      return;
    }
    if (!window.confirm(`Queue all ${activeWithId.length} active employee(s) with a Device ID to be pushed to your connected ZKTeco machine(s)?\n\nExisting users on the machine will be updated without losing enrolled fingerprints.`)) {
      return;
    }
    try {
      const res = await axios.post(`${API_URL}/attendance/bridge/commands/bulk-push`, { targetDeviceIp: 'ALL' });
      alert(res.data?.message || 'Bulk push queued!');
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Bulk push failed');
    }
  };

  const saveEmployee = async (e) => {
    e.preventDefault();
    try {
      let savedId = editingEmp?.id || null;
      if (editingEmp) {
        await axios.put(`${API_URL}/employees/${editingEmp.id}`, empForm);
      } else {
        const res = await axios.post(`${API_URL}/employees`, empForm);
        savedId = res.data?.id || null;
      }

      const devUid = String(empForm.deviceUserId || '').trim();
      const fullName = [empForm.firstName, empForm.lastName].filter(Boolean).join(' ').trim();
      if (!editingEmp && syncToMachineOnSave && devUid) {
        try {
          await axios.post(`${API_URL}/attendance/bridge/commands`, {
            commandType: 'ADD_USER',
            employeeId: savedId,
            deviceUserId: devUid,
            employeeName: fullName,
            userRole: Number(machineRole) || 0,
            cardNo: machineCardNo || null,
            pinPassword: machinePin || null,
            targetDeviceIp: machineTargetIp || 'ALL'
          });
        } catch (_) {}
      } else if (editingEmp && removeFromMachineOnTerminate && (empForm.status === 'Terminated' || empForm.status === 'Resigned') && devUid) {
        try {
          await axios.post(`${API_URL}/attendance/bridge/commands`, {
            commandType: 'DELETE_USER',
            employeeId: savedId,
            deviceUserId: devUid,
            employeeName: fullName,
            targetDeviceIp: 'ALL'
          });
        } catch (_) {}
      }

      setShowEmpModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Failed to save employee');
    }
  };

  const deleteEmployee = async (emp) => {
    if (!window.confirm(`Delete employee '${emp.firstName} ${emp.lastName}' (${emp.employeeCode})?`)) return;
    try {
      await axios.delete(`${API_URL}/employees/${emp.id}`);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Delete failed');
    }
  };

  // ─── SHIFT HANDLERS ───────────────────────────────────────────────────────
  const openNewShift = () => {
    setEditingShift(null);
    setShiftForm(EMPTY_SHIFT);
    setShowShiftModal(true);
  };

  const openEditShift = (sh) => {
    setEditingShift(sh);
    const wdArr = String(sh.workingDays || '1,2,3,4,5,6').split(',').map(Number).filter(n => !isNaN(n));
    setShiftForm({
      ...sh,
      workingDays: wdArr,
      trackLunch: sh.trackLunch !== undefined ? Boolean(Number(sh.trackLunch)) : true,
      lunchOutTime: sh.lunchOutTime || '12:30',
      lunchInTime: sh.lunchInTime || '13:30',
      saturdayHalfDay: Boolean(sh.saturdayHalfDay),
      isNightShift: Boolean(sh.isNightShift),
      isOvernight: Boolean(sh.isOvernight),
      saturdayEndTime: sh.saturdayEndTime || '12:30'
    });
    setShowShiftModal(true);
  };

  const toggleWorkDay = (dayNum) => {
    setShiftForm(prev => {
      const exists = prev.workingDays.includes(dayNum);
      return {
        ...prev,
        workingDays: exists ? prev.workingDays.filter(d => d !== dayNum) : [...prev.workingDays, dayNum]
      };
    });
  };

  const saveShift = async (e) => {
    e.preventDefault();
    try {
      if (editingShift) {
        await axios.put(`${API_URL}/org/shifts/${editingShift.id}`, shiftForm);
      } else {
        await axios.post(`${API_URL}/org/shifts`, shiftForm);
      }
      setShowShiftModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Failed to save shift');
    }
  };

  const deleteShift = async (sh) => {
    if (!window.confirm(`Delete shift '${sh.name}'?`)) return;
    try {
      await axios.delete(`${API_URL}/org/shifts/${sh.id}`);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Delete failed');
    }
  };

  const openAssignShift = (sh) => {
    setAssignShiftTarget(sh);
    setAssignDeptFilter('');
    setSelectedEmpIds(employees.filter(e => e.shiftId === sh.id && e.status !== 'Terminated').map(e => e.id));
    setShowAssignModal(true);
  };

  const submitAssignShift = async () => {
    if (!assignShiftTarget || selectedEmpIds.length === 0) {
      alert('Please select at least one employee.');
      return;
    }
    try {
      await axios.post(`${API_URL}/org/shifts/${assignShiftTarget.id}/assign`, { employeeIds: selectedEmpIds });
      setShowAssignModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Assignment failed');
    }
  };

  // ─── DEPT & POSITION HANDLERS ─────────────────────────────────────────────
  const saveDept = async (e) => {
    e.preventDefault();
    try {
      if (editingDept) await axios.put(`${API_URL}/org/departments/${editingDept.id}`, deptForm);
      else await axios.post(`${API_URL}/org/departments`, deptForm);
      setShowDeptModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Save failed');
    }
  };

  const savePos = async (e) => {
    e.preventDefault();
    try {
      if (editingPos) await axios.put(`${API_URL}/org/positions/${editingPos.id}`, posForm);
      else await axios.post(`${API_URL}/org/positions`, posForm);
      setShowPosModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Save failed');
    }
  };

  const fmtWorkDays = (str) => {
    const set = new Set(String(str || '').split(',').map(Number));
    return WEEKDAYS.filter(w => set.has(w.num)).map(w => w.label).join(', ');
  };

  const tabs = [
    { id: 'employees', label: `Employees (${employees.length})`, icon: <Users size={15} /> },
    { id: 'shifts', label: `Shifts & Assignment (${shifts.length})`, icon: <Clock size={15} /> },
    { id: 'departments', label: `Departments (${departments.length})`, icon: <Building2 size={15} /> },
    { id: 'positions', label: `Positions (${positions.length})`, icon: <Briefcase size={15} /> }
  ];

  const assignableEmployees = employees.filter(e =>
    e.status !== 'Terminated' && (!assignDeptFilter || String(e.departmentId) === String(assignDeptFilter))
  );

  return (
    <div className="page-relative-root">
      <div className="p-4">
        {/* Exact inventorysaasV9 Page Header */}
        <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="hr-page-header-icon"><Users size={26} /></div>
            <div>
              <h2 className="page-title mb-0" style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Employees, Shifts &amp; Organization</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>Manage staff records, biometric Device IDs, work shifts, and bulk shift assignments</p>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            {activeTab === 'employees' && (
              <>
                <button type="button" className="btn btn-outline-primary fw-bold px-3 shadow-sm d-inline-flex align-items-center gap-2" style={{ borderRadius: '10px', height: '40px' }} onClick={bulkPushActiveToMachine} title="Queue all active employees with a Device ID to be pushed to ZKTeco">
                  <Cpu size={16} /> Push Active to Machine
                </button>
                <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={openNewEmployee}><Plus size={16} /> Add Employee</button>
              </>
            )}
            {activeTab === 'shifts' && (
              <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={openNewShift}><Plus size={16} /> Create Shift</button>
            )}
            {activeTab === 'departments' && (
              <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={() => { setEditingDept(null); setDeptForm({ name: '', code: '', description: '' }); setShowDeptModal(true); }}>
                <Plus size={16} /> Add Department
              </button>
            )}
            {activeTab === 'positions' && (
              <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={() => { setEditingPos(null); setPosForm({ title: '', departmentId: departments[0]?.id || '', description: '' }); setShowPosModal(true); }}>
                <Plus size={16} /> Add Position
              </button>
            )}
          </div>
        </div>

        {/* Exact inventorysaasV9 Premium Table Container */}
        <div className="premium-table-container">
          <div className="no-print mb-3 px-1">
            <ResponsiveTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
          </div>

          {/* TAB 1: EMPLOYEES (Click any row/card to View & Edit — no Actions column) */}
          {activeTab === 'employees' && (
            <DataTableWrapper bare id="hr-employees-table" exportTitle="Employees_Directory" dataKey={`emps-${employees.length}-${employees.map(e => `${e.id}:${e.shiftId}:${e.basicSalary}:${e.status}`).join('|')}`}>
              <thead>
                <tr>
                  <th>Emp Code</th>
                  <th>Device ID</th>
                  <th>Employee Name</th>
                  <th>Department &amp; Position</th>
                  <th>Assigned Shift</th>
                  <th>Hire Date</th>
                  <th>Basic Salary</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {employees.map(emp => {
                  const initials = `${(emp.firstName || 'E')[0]}${(emp.lastName || '')[0] || ''}`.toUpperCase();
                  return (
                    <tr key={emp.id} className="hr-clickable-row" onClick={() => openEditEmployee(emp)} title="Click to view / edit employee">
                      <td><span className="hr-code-pill">{emp.employeeCode}</span></td>
                      <td><code>{emp.deviceUserId || '—'}</code></td>
                      <td>
                        <div className="d-flex align-items-center gap-3">
                          <div className="hr-avatar-badge">{initials}</div>
                          <div>
                            <div style={{ fontWeight: 700 }}>{emp.firstName} {emp.middleName ? `${emp.middleName} ` : ''}{emp.lastName}</div>
                            {emp.fullNameAm && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{emp.fullNameAm}</div>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{emp.departmentName || '—'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{emp.positionTitle || '—'}</div>
                      </td>
                      <td>
                        <span className="badge" style={{ background: 'var(--odoo-primary-lt)', color: '#0e7490', fontWeight: 700, padding: '5px 10px', borderRadius: '8px' }}>
                          {emp.shiftName || 'Unassigned'}
                        </span>
                      </td>
                      <td>{emp.hireDate ? String(emp.hireDate).slice(0, 10) : '—'}</td>
                      <td><strong>ETB {Number(emp.basicSalary || 0).toLocaleString()}</strong></td>
                      <td>
                        <span className={`badge ${emp.status === 'Active' ? 'bg-success' : emp.status === 'On Leave' ? 'bg-warning text-dark' : 'bg-secondary'}`} style={{ padding: '5px 10px', borderRadius: '8px' }}>
                          {emp.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTableWrapper>
          )}

          {/* TAB 2: SHIFTS & BULK ASSIGNMENT (Click any row/card to Edit or Assign Staff) */}
          {activeTab === 'shifts' && (
            <DataTableWrapper bare id="hr-shifts-table" exportTitle="Work_Shifts" dataKey={`shifts-${shifts.length}-${shifts.map(s => `${s.id}:${s.employeeCount}:${s.startTime}:${s.lunchOutTime}:${s.lunchInTime}:${s.trackLunch}`).join('|')}`}>
              <thead>
                <tr>
                  <th>Shift Name</th>
                  <th>Schedule</th>
                  <th>Working Days</th>
                  <th>Grace / Break</th>
                  <th>Rules</th>
                  <th>Assigned Staff</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map(sh => (
                  <tr key={sh.id} className="hr-clickable-row" onClick={() => openEditShift(sh)} title="Click to edit shift or assign staff">
                    <td>
                      <strong>{sh.name}</strong>
                      {sh.description && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{sh.description}</div>}
                    </td>
                    <td>
                      <strong>{sh.startTime} – {sh.endTime}</strong>
                      {Number(sh.trackLunch ?? 1) === 1 && (
                        <div style={{ fontSize: 11, color: '#0f766e', fontWeight: 600 }}>
                          Lunch: {sh.lunchOutTime || '12:30'} – {sh.lunchInTime || '13:30'} (4-Punch)
                        </div>
                      )}
                      {Number(sh.saturdayHalfDay) === 1 && (
                        <div style={{ fontSize: 11, color: '#0e7490' }}>Sat Half-Day: {sh.startTime} – {sh.saturdayEndTime || '12:30'}</div>
                      )}
                    </td>
                    <td style={{ fontSize: 12 }}>{fmtWorkDays(sh.workingDays)}</td>
                    <td style={{ fontSize: 12 }}>{sh.graceMinutes}m grace • {sh.breakMinutes}m break</td>
                    <td>
                      {Number(sh.isNightShift) === 1 && <span className="badge bg-dark me-1">Night (1.75× OT)</span>}
                      {Number(sh.isOvernight) === 1 && <span className="badge bg-info text-dark">Overnight</span>}
                      {Number(sh.isNightShift) === 0 && Number(sh.isOvernight) === 0 && <span className="badge bg-light text-dark border">Day Shift</span>}
                    </td>
                    <td><span className="hr-code-pill">{sh.employeeCount || 0} staff</span></td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          )}

          {/* TAB 3: DEPARTMENTS */}
          {activeTab === 'departments' && (
            <DataTableWrapper bare id="hr-depts-table" exportTitle="Departments" dataKey={`depts-${departments.length}-${departments.map(d => d.id + d.name).join('|')}`}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Department Name</th>
                  <th>Description</th>
                  <th>Employees</th>
                </tr>
              </thead>
              <tbody>
                {departments.map(d => (
                  <tr key={d.id} className="hr-clickable-row" onClick={() => { setEditingDept(d); setDeptForm({ name: d.name, code: d.code || '', description: d.description || '' }); setShowDeptModal(true); }} title="Click to view / edit department">
                    <td><span className="hr-code-pill">{d.code || '—'}</span></td>
                    <td><strong>{d.name}</strong></td>
                    <td>{d.description || '—'}</td>
                    <td><strong>{d.employeeCount || 0}</strong></td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          )}

          {/* TAB 4: POSITIONS */}
          {activeTab === 'positions' && (
            <DataTableWrapper bare id="hr-positions-table" exportTitle="Job_Positions" dataKey={`pos-${positions.length}-${positions.map(p => p.id + p.title).join('|')}`}>
              <thead>
                <tr>
                  <th>Job Title</th>
                  <th>Department</th>
                  <th>Employees</th>
                </tr>
              </thead>
              <tbody>
                {positions.map(p => (
                  <tr key={p.id} className="hr-clickable-row" onClick={() => { setEditingPos(p); setPosForm({ title: p.title, departmentId: p.departmentId || '', description: p.description || '' }); setShowPosModal(true); }} title="Click to view / edit position">
                    <td><strong>{p.title}</strong></td>
                    <td>{p.departmentName || '—'}</td>
                    <td><strong>{p.employeeCount || 0}</strong></td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          )}
        </div>
      </div>

      {/* ─── MODAL 1: ADD / EDIT EMPLOYEE (Closes ONLY via X or Cancel) ─── */}
      {showEmpModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 840, maxHeight: '92vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3 className="modal-title">{editingEmp ? `Edit Employee — ${editingEmp.employeeCode}` : 'Register New Employee'}</h3>
              <button type="button" className="modal-close" onClick={() => setShowEmpModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={saveEmployee}>
              <h6 className="fw-bold text-uppercase small text-muted mb-2">1. Personal &amp; Identification Info</h6>
              <div className="row g-2 mb-3">
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Employee Code *</label>
                  <input className="form-control form-control-sm" required value={empForm.employeeCode} onChange={e => setEmpForm({ ...empForm, employeeCode: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Biometric Device ID</label>
                  <input className="form-control form-control-sm" placeholder="ZKTeco / Hikvision ID" value={empForm.deviceUserId || ''} onChange={e => setEmpForm({ ...empForm, deviceUserId: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Gender</label>
                  <select className="form-select form-select-sm" value={empForm.gender} onChange={e => setEmpForm({ ...empForm, gender: e.target.value })}>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Status</label>
                  <select className="form-select form-select-sm" value={empForm.status} onChange={e => setEmpForm({ ...empForm, status: e.target.value })}>
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Suspended">Suspended</option>
                    <option value="Terminated">Terminated</option>
                  </select>
                </div>

                <div className="col-md-4">
                  <label className="form-label small fw-bold">First Name *</label>
                  <input className="form-control form-control-sm" required value={empForm.firstName} onChange={e => setEmpForm({ ...empForm, firstName: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Father / Middle Name</label>
                  <input className="form-control form-control-sm" value={empForm.middleName || ''} onChange={e => setEmpForm({ ...empForm, middleName: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Last Name *</label>
                  <input className="form-control form-control-sm" required value={empForm.lastName} onChange={e => setEmpForm({ ...empForm, lastName: e.target.value })} />
                </div>

                <div className="col-md-4">
                  <label className="form-label small fw-bold">Full Name (Amharic / ሙሉ ስም)</label>
                  <input className="form-control form-control-sm" placeholder="አበበ ከበደ" value={empForm.fullNameAm || ''} onChange={e => setEmpForm({ ...empForm, fullNameAm: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Phone</label>
                  <input className="form-control form-control-sm" value={empForm.phone || ''} onChange={e => setEmpForm({ ...empForm, phone: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Date of Birth</label>
                  <input type="date" className="form-control form-control-sm" value={empForm.dateOfBirth || ''} onChange={e => setEmpForm({ ...empForm, dateOfBirth: e.target.value })} />
                </div>

                <div className="col-md-4">
                  <label className="form-label small fw-bold">National / Fayda ID</label>
                  <input className="form-control form-control-sm" value={empForm.nationalId || ''} onChange={e => setEmpForm({ ...empForm, nationalId: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">TIN Number</label>
                  <input className="form-control form-control-sm" value={empForm.tinNumber || ''} onChange={e => setEmpForm({ ...empForm, tinNumber: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Pension Number (POESSA)</label>
                  <input className="form-control form-control-sm" value={empForm.pensionNumber || ''} onChange={e => setEmpForm({ ...empForm, pensionNumber: e.target.value })} />
                </div>
              </div>

              <h6 className="fw-bold text-uppercase small text-muted mb-2">2. Employment, Shift &amp; Contract</h6>
              <div className="row g-2 mb-3">
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Department</label>
                  <select className="form-select form-select-sm" value={empForm.departmentId || ''} onChange={e => setEmpForm({ ...empForm, departmentId: e.target.value })}>
                    <option value="">-- Select Department --</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Job Position</label>
                  <select className="form-select form-select-sm" value={empForm.positionId || ''} onChange={e => setEmpForm({ ...empForm, positionId: e.target.value })}>
                    <option value="">-- Select Position --</option>
                    {positions.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Assigned Work Shift *</label>
                  <select className="form-select form-select-sm" value={empForm.shiftId || ''} onChange={e => setEmpForm({ ...empForm, shiftId: e.target.value })}>
                    <option value="">-- Select Shift --</option>
                    {shifts.map(s => <option key={s.id} value={s.id}>{s.name} ({s.startTime}–{s.endTime})</option>)}
                  </select>
                </div>

                <div className="col-md-3">
                  <label className="form-label small fw-bold">Employment Type</label>
                  <select className="form-select form-select-sm" value={empForm.employmentType} onChange={e => setEmpForm({ ...empForm, employmentType: e.target.value })}>
                    <option value="Permanent">Permanent</option>
                    <option value="Probation">Probation (60 Days)</option>
                    <option value="Contract">Contract</option>
                    <option value="Temporary">Temporary</option>
                  </select>
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Hire Date *</label>
                  <input type="date" required className="form-control form-control-sm" value={empForm.hireDate || ''} onChange={e => setEmpForm({ ...empForm, hireDate: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Probation End (Auto 60d)</label>
                  <input type="date" className="form-control form-control-sm" value={empForm.probationEndDate || ''} onChange={e => setEmpForm({ ...empForm, probationEndDate: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Contract End Date</label>
                  <input type="date" className="form-control form-control-sm" value={empForm.contractEndDate || ''} onChange={e => setEmpForm({ ...empForm, contractEndDate: e.target.value })} />
                </div>
              </div>

              <h6 className="fw-bold text-uppercase small text-muted mb-2">3. Salary, Allowances &amp; Bank Details (ETB)</h6>
              <div className="row g-2 mb-3">
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Basic Salary (ETB) *</label>
                  <input type="number" step="0.01" required className="form-control form-control-sm" value={empForm.basicSalary} onChange={e => setEmpForm({ ...empForm, basicSalary: Number(e.target.value) })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Transport Allowance</label>
                  <input type="number" step="0.01" className="form-control form-control-sm" value={empForm.transportAllowance} onChange={e => setEmpForm({ ...empForm, transportAllowance: Number(e.target.value) })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Housing Allowance</label>
                  <input type="number" step="0.01" className="form-control form-control-sm" value={empForm.housingAllowance} onChange={e => setEmpForm({ ...empForm, housingAllowance: Number(e.target.value) })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Position Allowance</label>
                  <input type="number" step="0.01" className="form-control form-control-sm" value={empForm.positionAllowance} onChange={e => setEmpForm({ ...empForm, positionAllowance: Number(e.target.value) })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Other Taxable</label>
                  <input type="number" step="0.01" className="form-control form-control-sm" value={empForm.otherTaxableAllowance} onChange={e => setEmpForm({ ...empForm, otherTaxableAllowance: Number(e.target.value) })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Other Non-Taxable</label>
                  <input type="number" step="0.01" className="form-control form-control-sm" value={empForm.otherNonTaxableAllowance} onChange={e => setEmpForm({ ...empForm, otherNonTaxableAllowance: Number(e.target.value) })} />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">Cost Sharing (%)</label>
                  <input type="number" step="0.5" className="form-control form-control-sm" value={empForm.costSharingPercent} onChange={e => setEmpForm({ ...empForm, costSharingPercent: Number(e.target.value) })} />
                </div>
                <div className="col-md-3 d-flex align-items-end pb-1">
                  <label className="form-check-label small fw-bold d-flex align-items-center gap-2">
                    <input type="checkbox" className="form-check-input mt-0" checked={empForm.pensionExempt} onChange={e => setEmpForm({ ...empForm, pensionExempt: e.target.checked })} />
                    Pension Exempt
                  </label>
                </div>

                <div className="col-md-6">
                  <label className="form-label small fw-bold">Bank Name (e.g. CBE, Dashen, Awash)</label>
                  <input className="form-control form-control-sm" value={empForm.bankName || ''} onChange={e => setEmpForm({ ...empForm, bankName: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-bold">Bank Account No</label>
                  <input className="form-control form-control-sm" value={empForm.bankAccountNo || ''} onChange={e => setEmpForm({ ...empForm, bankAccountNo: e.target.value })} />
                </div>
              </div>

              <h6 className="fw-bold text-uppercase small text-muted mb-2 d-flex align-items-center gap-2">
                <Cpu size={14} /> 4. ZKTeco Biometric Machine Sync
              </h6>
              <div className="p-3 mb-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div className="row g-2 align-items-end">
                  <div className="col-md-4">
                    <label className="form-label small fw-bold">Target Machine</label>
                    <select className="form-select form-select-sm" value={machineTargetIp} onChange={e => setMachineTargetIp(e.target.value)}>
                      <option value="ALL">All Connected Devices</option>
                      {bridgeDevices.map(d => (
                        <option key={d.id} value={d.ipAddress}>{d.deviceName} ({d.ipAddress})</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-bold">Device Role</label>
                    <select className="form-select form-select-sm" value={machineRole} onChange={e => setMachineRole(Number(e.target.value))}>
                      <option value={0}>Normal User</option>
                      <option value={14}>Admin</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-bold">RFID Card No (Opt.)</label>
                    <input type="number" className="form-control form-control-sm" placeholder="Optional" value={machineCardNo} onChange={e => setMachineCardNo(e.target.value)} />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-bold">PIN Password (Opt.)</label>
                    <input className="form-control form-control-sm" maxLength={8} placeholder="Optional" value={machinePin} onChange={e => setMachinePin(e.target.value)} />
                  </div>
                </div>

                {editingEmp ? (
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3">
                    <div className="d-flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={machineSyncLoading}
                        className="btn btn-sm btn-primary fw-bold d-inline-flex align-items-center gap-1"
                        onClick={() => queueMachineCommand('ADD_USER')}
                      >
                        <UserPlus size={14} /> {machineSyncLoading ? 'Queuing...' : 'Push / Update on Machine'}
                      </button>
                      <button
                        type="button"
                        disabled={machineSyncLoading}
                        className="btn btn-sm btn-outline-danger fw-bold d-inline-flex align-items-center gap-1"
                        onClick={() => queueMachineCommand('DELETE_USER')}
                      >
                        <UserMinus size={14} /> Remove from Machine
                      </button>
                    </div>
                    {(empForm.status === 'Terminated' || empForm.status === 'Resigned') && (
                      <label className="form-check-label small fw-bold text-danger d-flex align-items-center gap-2">
                        <input type="checkbox" className="form-check-input mt-0" checked={removeFromMachineOnTerminate} onChange={e => setRemoveFromMachineOnTerminate(e.target.checked)} />
                        Also remove from ZKTeco on Save
                      </label>
                    )}
                  </div>
                ) : (
                  <div className="mt-2">
                    <label className="form-check-label small fw-bold d-flex align-items-center gap-2">
                      <input type="checkbox" className="form-check-input mt-0" checked={syncToMachineOnSave} onChange={e => setSyncToMachineOnSave(e.target.checked)} />
                      Automatically queue push to ZKTeco machine when saving this employee
                    </label>
                  </div>
                )}

                {machineSyncMsg && (
                  <div className={`alert py-2 px-3 mt-2 mb-0 small fw-semibold ${machineSyncMsg.ok ? 'alert-success' : 'alert-danger'}`}>
                    {machineSyncMsg.text}
                  </div>
                )}
              </div>

              <div className="form-actions" style={{ justifyContent: editingEmp ? 'space-between' : 'flex-end' }}>
                {editingEmp && (
                  <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={async () => { await deleteEmployee(editingEmp); setShowEmpModal(false); }}>
                    <Trash2 size={14} /> Delete Employee
                  </button>
                )}
                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowEmpModal(false)}>Cancel</button>
                  <button type="submit" className="btn-modern btn-primary">{editingEmp ? 'Update Employee' : 'Save Employee'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: CREATE / EDIT SHIFT ─── */}
      {showShiftModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 580 }}>
            <div className="modal-header">
              <h3 className="modal-title">{editingShift ? 'Edit Work Shift' : 'Create New Work Shift'}</h3>
              <button type="button" className="modal-close" onClick={() => setShowShiftModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={saveShift}>
              <div className="mb-3">
                <label className="form-label small fw-bold">Shift Name *</label>
                <input className="form-control" required placeholder="e.g. Regular Office / Factory Night Shift" value={shiftForm.name} onChange={e => setShiftForm({ ...shiftForm, name: e.target.value })} />
              </div>
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label className="form-label small fw-bold">Start Time *</label>
                  <input type="time" className="form-control" required value={shiftForm.startTime} onChange={e => setShiftForm({ ...shiftForm, startTime: e.target.value })} />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-bold">End Time *</label>
                  <input type="time" className="form-control" required value={shiftForm.endTime} onChange={e => setShiftForm({ ...shiftForm, endTime: e.target.value })} />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-bold">Break Duration (Minutes)</label>
                  <input type="number" className="form-control" value={shiftForm.breakMinutes} onChange={e => setShiftForm({ ...shiftForm, breakMinutes: Number(e.target.value) })} />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-bold">Late Grace Period (Minutes)</label>
                  <input type="number" className="form-control" value={shiftForm.graceMinutes} onChange={e => setShiftForm({ ...shiftForm, graceMinutes: Number(e.target.value) })} />
                </div>
              </div>

              <div className="p-3 rounded mb-3" style={{ background: 'var(--bg-color)', border: '1px solid var(--card-border)' }}>
                <label className="d-flex align-items-center gap-2 small fw-bold mb-2">
                  <input
                    type="checkbox"
                    checked={Boolean(shiftForm.trackLunch)}
                    onChange={e => setShiftForm({ ...shiftForm, trackLunch: e.target.checked })}
                  />
                  Track Lunch Break Check-Out &amp; Check-In (4-Punch Daily Attendance)
                </label>
                {shiftForm.trackLunch && (
                  <div className="row g-2 mt-1">
                    <div className="col-6">
                      <label className="form-label small fw-bold">Lunch Out Time</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={shiftForm.lunchOutTime || '12:30'}
                        onChange={e => setShiftForm({ ...shiftForm, lunchOutTime: e.target.value })}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-bold">Lunch / Afternoon In Time</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={shiftForm.lunchInTime || '13:30'}
                        onChange={e => setShiftForm({ ...shiftForm, lunchInTime: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mb-3">
                <label className="form-label small fw-bold d-block">Working Days</label>
                <div className="d-flex flex-wrap gap-2">
                  {WEEKDAYS.map(w => {
                    const checked = shiftForm.workingDays.includes(w.num);
                    return (
                      <button
                        key={w.num}
                        type="button"
                        onClick={() => toggleWorkDay(w.num)}
                        className={`btn btn-sm ${checked ? 'btn-primary' : 'btn-outline-secondary'}`}
                        style={{ minWidth: 52, fontWeight: 700 }}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="row g-2 mb-3 align-items-center">
                <div className="col-6">
                  <label className="d-flex align-items-center gap-2 small fw-bold">
                    <input type="checkbox" checked={shiftForm.saturdayHalfDay} onChange={e => setShiftForm({ ...shiftForm, saturdayHalfDay: e.target.checked })} />
                    Saturday Half-Day
                  </label>
                </div>
                {shiftForm.saturdayHalfDay && (
                  <div className="col-6">
                    <label className="form-label small fw-bold">Saturday End Time</label>
                    <input type="time" className="form-control form-control-sm" value={shiftForm.saturdayEndTime || '12:30'} onChange={e => setShiftForm({ ...shiftForm, saturdayEndTime: e.target.value })} />
                  </div>
                )}
              </div>

              <div className="d-flex flex-wrap gap-3 mb-3">
                <label className="d-flex align-items-center gap-2 small fw-bold">
                  <input type="checkbox" checked={shiftForm.isNightShift} onChange={e => setShiftForm({ ...shiftForm, isNightShift: e.target.checked })} />
                  Night Shift (1.75× Night OT)
                </label>
                <label className="d-flex align-items-center gap-2 small fw-bold">
                  <input type="checkbox" checked={shiftForm.isOvernight} onChange={e => setShiftForm({ ...shiftForm, isOvernight: e.target.checked })} />
                  Overnight (Crosses Midnight)
                </label>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-bold">Description</label>
                <input className="form-control form-control-sm" value={shiftForm.description || ''} onChange={e => setShiftForm({ ...shiftForm, description: e.target.value })} />
              </div>

              <div className="form-actions" style={{ justifyContent: editingShift ? 'space-between' : 'flex-end', flexWrap: 'wrap', gap: 8 }}>
                {editingShift && (
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1" onClick={() => { setShowShiftModal(false); openAssignShift(editingShift); }}>
                      <UserPlus size={14} /> Assign Staff
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={async () => { await deleteShift(editingShift); setShowShiftModal(false); }}>
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                )}
                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowShiftModal(false)}>Cancel</button>
                  <button type="submit" className="btn-modern btn-primary">{editingShift ? 'Update Shift' : 'Create Shift'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: BULK ASSIGN EMPLOYEES TO SHIFT ─── */}
      {showAssignModal && assignShiftTarget && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 560, maxHeight: '88vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3 className="modal-title">Assign Employees → {assignShiftTarget.name}</h3>
              <button type="button" className="modal-close" onClick={() => setShowAssignModal(false)}><X size={18} /></button>
            </div>

            <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
              <select className="form-select form-select-sm" style={{ maxWidth: 230 }} value={assignDeptFilter} onChange={e => setAssignDeptFilter(e.target.value)}>
                <option value="">All Departments</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setSelectedEmpIds(assignableEmployees.map(e => e.id))}>Select Shown</button>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setSelectedEmpIds([])}>Clear</button>
              </div>
            </div>

            <div style={{ maxHeight: 340, overflowY: 'auto', border: '1px solid var(--card-border)', borderRadius: 10, padding: 8 }}>
              {assignableEmployees.length === 0 ? (
                <div className="text-center text-muted py-4 small">No active employees found.</div>
              ) : (
                assignableEmployees.map(emp => {
                  const checked = selectedEmpIds.includes(emp.id);
                  return (
                    <label key={emp.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, cursor: 'pointer', background: checked ? 'var(--odoo-primary-lt)' : 'transparent', marginBottom: 4 }}>
                      <div className="d-flex align-items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSelectedEmpIds(prev => checked ? prev.filter(id => id !== emp.id) : [...prev, emp.id])}
                        />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{emp.firstName} {emp.lastName} <span className="text-muted">({emp.employeeCode})</span></div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{emp.departmentName || '-'} • Current: {emp.shiftName || 'None'}</div>
                        </div>
                      </div>
                      {checked && <Check size={15} color="#0e7490" />}
                    </label>
                  );
                })
              )}
            </div>

            <div className="form-actions mt-3">
              <button type="button" className="btn-modern btn-secondary" onClick={() => setShowAssignModal(false)}>Cancel</button>
              <button type="button" className="btn-modern btn-primary" onClick={submitAssignShift}>
                Assign {selectedEmpIds.length} Employee(s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL 4: DEPARTMENT ─── */}
      {showDeptModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 className="modal-title">{editingDept ? 'Edit Department' : 'New Department'}</h3>
              <button type="button" className="modal-close" onClick={() => setShowDeptModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={saveDept}>
              <div className="mb-3">
                <label className="form-label small fw-bold">Department Name *</label>
                <input className="form-control" required value={deptForm.name} onChange={e => setDeptForm({ ...deptForm, name: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Code</label>
                <input className="form-control" placeholder="e.g. FIN" value={deptForm.code} onChange={e => setDeptForm({ ...deptForm, code: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Description</label>
                <input className="form-control" value={deptForm.description} onChange={e => setDeptForm({ ...deptForm, description: e.target.value })} />
              </div>
              <div className="form-actions" style={{ justifyContent: editingDept ? 'space-between' : 'flex-end' }}>
                {editingDept && (
                  <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={async () => { if (window.confirm(`Delete department '${editingDept.name}'?`)) { try { await axios.delete(`${API_URL}/org/departments/${editingDept.id}`); setShowDeptModal(false); loadAll(); } catch (err) { alert(err.response?.data?.message || 'Delete failed'); } } }}>
                    <Trash2 size={14} /> Delete
                  </button>
                )}
                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowDeptModal(false)}>Cancel</button>
                  <button type="submit" className="btn-modern btn-primary">Save</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 5: POSITION ─── */}
      {showPosModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 className="modal-title">{editingPos ? 'Edit Position' : 'New Position'}</h3>
              <button type="button" className="modal-close" onClick={() => setShowPosModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={savePos}>
              <div className="mb-3">
                <label className="form-label small fw-bold">Position Title *</label>
                <input className="form-control" required value={posForm.title} onChange={e => setPosForm({ ...posForm, title: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Department</label>
                <select className="form-select" value={posForm.departmentId} onChange={e => setPosForm({ ...posForm, departmentId: e.target.value })}>
                  <option value="">-- Any Department --</option>
                  {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="form-actions" style={{ justifyContent: editingPos ? 'space-between' : 'flex-end' }}>
                {editingPos && (
                  <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={async () => { if (window.confirm(`Delete position '${editingPos.title}'?`)) { await axios.delete(`${API_URL}/org/positions/${editingPos.id}`); setShowPosModal(false); loadAll(); } }}>
                    <Trash2 size={14} /> Delete
                  </button>
                )}
                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowPosModal(false)}>Cancel</button>
                  <button type="submit" className="btn-modern btn-primary">Save</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Employees;
