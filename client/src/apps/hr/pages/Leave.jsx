import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  CalendarClock, Plus, CheckCircle2, XCircle, Trash2, Edit2, X, Calendar, Scale, AlertTriangle
} from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import ResponsiveTabs from '../../../components/HrResponsiveTabs';

const Leave = () => {
  const [activeTab, setActiveTab] = useState('requests');
  const [requests, setRequests] = useState([]);
  const [balances, setBalances] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [fiscalYear, setFiscalYear] = useState(new Date().getFullYear());

  // Detail / Approval Modal when clicking a Leave Request row
  const [selectedRequest, setSelectedRequest] = useState(null);

  // Selected Holiday detail modal
  const [selectedHoliday, setSelectedHoliday] = useState(null);

  // New Leave Request Modal
  const [showReqModal, setShowReqModal] = useState(false);
  const [reqForm, setReqForm] = useState({
    employeeId: '', leaveTypeId: '', startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10), reason: '', documentRef: '', autoApprove: true
  });
  const [preview, setPreview] = useState(null);

  // Edit Leave Type Modal
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [editingType, setEditingType] = useState(null);
  const [typeForm, setTypeForm] = useState({
    code: '', name: '', nameAm: '', defaultDays: 16, accrualPerTwoYears: 0, maxCarryOverYears: 2,
    payPercent: 100, sickFullPayDays: 0, sickHalfPayDays: 0, sickUnpaidDays: 0,
    countsWorkingDaysOnly: true, requiresMedicalCert: false, genderRestriction: 'All', lawReference: '', description: ''
  });

  // Add Holiday Modal
  const [showHolModal, setShowHolModal] = useState(false);
  const [holForm, setHolForm] = useState({ name: '', nameAm: '', holidayDate: new Date().toISOString().slice(0, 10), isRecurring: true });

  const loadAll = async () => {
    const [rRes, bRes, tRes, hRes, eRes] = await Promise.all([
      axios.get(`${API_URL}/leave/requests?year=${fiscalYear}`),
      axios.get(`${API_URL}/leave/balances?year=${fiscalYear}`),
      axios.get(`${API_URL}/leave/types`),
      axios.get(`${API_URL}/org/holidays?year=${fiscalYear}`),
      axios.get(`${API_URL}/employees?status=Active`)
    ]);
    setRequests(rRes.data || []);
    setBalances(bRes.data?.balances || []);
    setLeaveTypes(tRes.data || []);
    setHolidays(hRes.data || []);
    setEmployees(eRes.data || []);
  };

  useEffect(() => { loadAll(); }, [fiscalYear]);

  useEffect(() => {
    if (!showReqModal || !reqForm.employeeId || !reqForm.leaveTypeId || !reqForm.startDate || !reqForm.endDate) {
      setPreview(null);
      return;
    }
    axios.post(`${API_URL}/leave/preview`, {
      employeeId: reqForm.employeeId,
      leaveTypeId: reqForm.leaveTypeId,
      startDate: reqForm.startDate,
      endDate: reqForm.endDate
    }).then(res => setPreview(res.data)).catch(() => setPreview(null));
  }, [showReqModal, reqForm.employeeId, reqForm.leaveTypeId, reqForm.startDate, reqForm.endDate]);

  const openNewRequest = () => {
    setReqForm({
      employeeId: employees[0]?.id || '',
      leaveTypeId: leaveTypes[0]?.id || '',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
      reason: '',
      documentRef: '',
      autoApprove: true
    });
    setShowReqModal(true);
  };

  const submitLeaveRequest = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/leave/requests`, reqForm);
      setShowReqModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Failed to save leave request');
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await axios.patch(`${API_URL}/leave/requests/${id}/status`, { status });
      setSelectedRequest(null);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Status update failed');
    }
  };

  const saveLeaveType = async (e) => {
    e.preventDefault();
    try {
      if (editingType) await axios.put(`${API_URL}/leave/types/${editingType.id}`, typeForm);
      else await axios.post(`${API_URL}/leave/types`, typeForm);
      setShowTypeModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Failed to save leave type');
    }
  };

  const saveHoliday = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/org/holidays`, holForm);
      setShowHolModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add holiday');
    }
  };

  const tabs = [
    { id: 'requests', label: `Leave Requests (${requests.length})`, icon: <CalendarClock size={15} /> },
    { id: 'balances', label: `Annual & Sick Balances (${balances.length})`, icon: <Scale size={15} /> },
    { id: 'types', label: `Ethiopian Law Rules (${leaveTypes.length})`, icon: <Edit2 size={15} /> },
    { id: 'holidays', label: `Public Holidays (${holidays.length})`, icon: <Calendar size={15} /> }
  ];

  return (
    <div className="page-relative-root">
      <div className="p-4">
        {/* Exact inventorysaasV9 Page Header */}
        <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="hr-page-header-icon"><CalendarClock size={26} /></div>
            <div>
              <h2 className="page-title mb-0" style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Leave Management (Ethiopian Labor Law)</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                Proclamation No. 1156/2019 — Click any row to view details, approve/reject, or edit rules
              </p>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <select className="form-select shadow-sm" style={{ width: 110, height: '40px', borderRadius: '10px', fontWeight: 700 }} value={fiscalYear} onChange={e => setFiscalYear(Number(e.target.value))}>
              {[fiscalYear - 1, fiscalYear, fiscalYear + 1].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            {activeTab === 'requests' && (
              <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={openNewRequest}><Plus size={16} /> Record Leave</button>
            )}
            {activeTab === 'types' && (
              <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={() => { setEditingType(null); setTypeForm({ code: '', name: '', nameAm: '', defaultDays: 5, accrualPerTwoYears: 0, maxCarryOverYears: 0, payPercent: 100, sickFullPayDays: 0, sickHalfPayDays: 0, sickUnpaidDays: 0, countsWorkingDaysOnly: true, requiresMedicalCert: false, genderRestriction: 'All', lawReference: '', description: '' }); setShowTypeModal(true); }}>
                <Plus size={16} /> Add Leave Type
              </button>
            )}
            {activeTab === 'holidays' && (
              <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={() => setShowHolModal(true)}><Plus size={16} /> Add Holiday</button>
            )}
          </div>
        </div>

        <div className="no-print mb-3">
          <ResponsiveTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
        </div>

        {/* TAB 1: LEAVE REQUESTS (Click row to View / Approve / Reject / Delete) */}
        {activeTab === 'requests' && (
          <div className="mt-3">
            <DataTableWrapper id="hr-leave-requests-table" exportTitle={`Leave_Requests_${fiscalYear}`} dataKey={`lr-${requests.length}-${requests.map(r => r.id + r.status).join(',')}`}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Leave Type</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Working Days</th>
                  <th>Pay Split (100% / 50% / 0%)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {requests.map(r => (
                  <tr key={r.id} className="hr-clickable-row" onClick={() => setSelectedRequest(r)} title="Click to view / approve / manage leave">
                    <td>
                      <strong>{r.firstName} {r.lastName}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.employeeCode} • {r.departmentName || '-'}</div>
                    </td>
                    <td>
                      <strong>{r.leaveTypeName}</strong>
                      {r.leaveTypeNameAm && <div style={{ fontSize: 11, color: '#0e7490' }}>{r.leaveTypeNameAm}</div>}
                    </td>
                    <td>{String(r.startDate).slice(0, 10)}</td>
                    <td>{String(r.endDate).slice(0, 10)}</td>
                    <td><strong>{r.workingDays}</strong> <span className="text-muted small">({r.calendarDays} cal)</span></td>
                    <td style={{ fontSize: 12 }}>
                      <span className="text-success fw-bold">{r.paidDays100}d</span> /{' '}
                      <span className="text-warning fw-bold">{r.paidDays50}d</span> /{' '}
                      <span className="text-danger fw-bold">{r.unpaidDays}d</span>
                    </td>
                    <td>
                      <span className={`badge ${r.status === 'Approved' ? 'bg-success' : r.status === 'Pending' ? 'bg-warning text-dark' : 'bg-danger'}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* TAB 2: LEAVE BALANCES */}
        {activeTab === 'balances' && (
          <div className="mt-3">
            <DataTableWrapper id="hr-leave-balances-table" exportTitle={`Leave_Balances_${fiscalYear}`} dataKey={`lb-${fiscalYear}-${balances.length}`}>
              <thead>
                <tr>
                  <th>Emp Code</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Hire Date</th>
                  <th>Service (Yrs)</th>
                  <th>Annual Entitled</th>
                  <th>Annual Taken</th>
                  <th>Annual Remaining</th>
                  <th>Sick Taken (of 180d)</th>
                </tr>
              </thead>
              <tbody>
                {balances.map(b => (
                  <tr key={b.employeeId}>
                    <td><strong>{b.employeeCode}</strong></td>
                    <td><strong>{b.employeeName}</strong></td>
                    <td>{b.departmentName}</td>
                    <td>{b.hireDate ? String(b.hireDate).slice(0, 10) : '-'}</td>
                    <td>{b.yearsOfService} yrs</td>
                    <td><strong>{b.annualEntitled}</strong> days</td>
                    <td className="text-warning fw-bold">{b.annualTaken}</td>
                    <td><span className="badge bg-success" style={{ fontSize: 12 }}>{b.annualRemaining} days</span></td>
                    <td>{b.sickTaken} / {b.sickMaxStatutory}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* TAB 3: EDITABLE ETHIOPIAN LEAVE LAW TYPES (Click row to edit rule) */}
        {activeTab === 'types' && (
          <div className="mt-3">
            <DataTableWrapper id="hr-leave-types-table" exportTitle="Ethiopian_Leave_Law_Rules" dataKey={`lt-${leaveTypes.length}-${leaveTypes.map(t => t.id + t.defaultDays).join(',')}`}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Leave Name (EN / AM)</th>
                  <th>Base Days</th>
                  <th>Pay Rule</th>
                  <th>Law Reference</th>
                </tr>
              </thead>
              <tbody>
                {leaveTypes.map(lt => (
                  <tr key={lt.id} className="hr-clickable-row" onClick={() => { setEditingType(lt); setTypeForm({ ...lt, countsWorkingDaysOnly: Boolean(lt.countsWorkingDaysOnly), requiresMedicalCert: Boolean(lt.requiresMedicalCert) }); setShowTypeModal(true); }} title="Click to edit statutory rule">
                    <td><code>{lt.code}</code></td>
                    <td>
                      <strong>{lt.name}</strong>
                      {lt.nameAm && <div style={{ fontSize: 11.5, color: '#0e7490' }}>{lt.nameAm}</div>}
                    </td>
                    <td>
                      <strong>{lt.defaultDays} days</strong>
                      {lt.accrualPerTwoYears > 0 && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>+{lt.accrualPerTwoYears} day / 2 yrs</div>}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {lt.code === 'SICK'
                        ? `100%: ${lt.sickFullPayDays}d • 50%: ${lt.sickHalfPayDays}d • 0%: ${lt.sickUnpaidDays}d`
                        : `${lt.payPercent}% Paid`}
                    </td>
                    <td style={{ fontSize: 12 }}>{lt.lawReference || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}

        {/* TAB 4: ETHIOPIAN PUBLIC HOLIDAYS (Click row to view / delete) */}
        {activeTab === 'holidays' && (
          <div className="mt-3">
            <DataTableWrapper id="hr-holidays-table" exportTitle={`Ethiopian_Holidays_${fiscalYear}`} dataKey={`hol-${holidays.length}-${holidays.map(h => h.id).join(',')}`}>
              <thead>
                <tr>
                  <th>Holiday Name</th>
                  <th>Amharic Name</th>
                  <th>Holiday Date</th>
                </tr>
              </thead>
              <tbody>
                {holidays.map(h => (
                  <tr key={h.id} className="hr-clickable-row" onClick={() => setSelectedHoliday(h)} title="Click to view / remove holiday">
                    <td><strong>{h.name}</strong></td>
                    <td>{h.nameAm || '-'}</td>
                    <td>{String(h.holidayDate).slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTableWrapper>
          </div>
        )}
      </div>

      {/* LEAVE REQUEST DETAIL / APPROVE / REJECT / DELETE MODAL */}
      {selectedRequest && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3 className="modal-title">Leave Request #{selectedRequest.id}</h3>
              <button type="button" className="modal-close" onClick={() => setSelectedRequest(null)}><X size={18} /></button>
            </div>
            <div className="mb-3" style={{ fontSize: 13.5, lineHeight: 1.7 }}>
              <div><strong>Employee:</strong> {selectedRequest.firstName} {selectedRequest.lastName} ({selectedRequest.employeeCode})</div>
              <div><strong>Leave Type:</strong> {selectedRequest.leaveTypeName} {selectedRequest.leaveTypeNameAm ? `(${selectedRequest.leaveTypeNameAm})` : ''}</div>
              <div><strong>Dates:</strong> {String(selectedRequest.startDate).slice(0, 10)} → {String(selectedRequest.endDate).slice(0, 10)}</div>
              <div><strong>Duration:</strong> {selectedRequest.workingDays} working day(s) ({selectedRequest.calendarDays} calendar days)</div>
              <div><strong>Pay Split:</strong> 100% Paid: <b>{selectedRequest.paidDays100}d</b> • 50% Paid: <b>{selectedRequest.paidDays50}d</b> • Unpaid: <b>{selectedRequest.unpaidDays}d</b></div>
              <div><strong>Status:</strong> <span className={`badge ${selectedRequest.status === 'Approved' ? 'bg-success' : selectedRequest.status === 'Pending' ? 'bg-warning text-dark' : 'bg-danger'}`}>{selectedRequest.status}</span></div>
              {selectedRequest.reason && <div><strong>Reason / Ref:</strong> {selectedRequest.reason}</div>}
            </div>
            <div className="form-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={async () => { if (window.confirm('Delete this leave record?')) { await axios.delete(`${API_URL}/leave/requests/${selectedRequest.id}`); setSelectedRequest(null); loadAll(); } }}>
                <Trash2 size={14} /> Delete
              </button>
              <div className="d-flex gap-2">
                {selectedRequest.status === 'Pending' && (
                  <>
                    <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={() => handleStatusChange(selectedRequest.id, 'Rejected')}>
                      <XCircle size={14} /> Reject
                    </button>
                    <button type="button" className="btn btn-sm btn-success d-inline-flex align-items-center gap-1" onClick={() => handleStatusChange(selectedRequest.id, 'Approved')}>
                      <CheckCircle2 size={14} /> Approve
                    </button>
                  </>
                )}
                <button type="button" className="btn-modern btn-secondary" onClick={() => setSelectedRequest(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HOLIDAY DETAIL / DELETE MODAL */}
      {selectedHoliday && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3 className="modal-title">Public Holiday</h3>
              <button type="button" className="modal-close" onClick={() => setSelectedHoliday(null)}><X size={18} /></button>
            </div>
            <div className="mb-3" style={{ fontSize: 13.5, lineHeight: 1.7 }}>
              <div><strong>Name:</strong> {selectedHoliday.name}</div>
              {selectedHoliday.nameAm && <div><strong>Amharic:</strong> {selectedHoliday.nameAm}</div>}
              <div><strong>Date:</strong> {String(selectedHoliday.holidayDate).slice(0, 10)}</div>
            </div>
            <div className="form-actions" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1" onClick={async () => { if (window.confirm(`Delete holiday '${selectedHoliday.name}'?`)) { await axios.delete(`${API_URL}/org/holidays/${selectedHoliday.id}`); setSelectedHoliday(null); loadAll(); } }}>
                <Trash2 size={14} /> Delete Holiday
              </button>
              <button type="button" className="btn-modern btn-secondary" onClick={() => setSelectedHoliday(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NEW LEAVE REQUEST */}
      {showReqModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <h3 className="modal-title">Record / Request Employee Leave</h3>
              <button type="button" className="modal-close" onClick={() => setShowReqModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={submitLeaveRequest}>
              <div className="mb-3">
                <label className="form-label small fw-bold">Employee *</label>
                <select className="form-select" required value={reqForm.employeeId} onChange={e => setReqForm({ ...reqForm, employeeId: Number(e.target.value) })}>
                  <option value="">-- Select Employee --</option>
                  {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.employeeCode} — {emp.firstName} {emp.lastName}</option>)}
                </select>
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Leave Type (Ethiopian Law) *</label>
                <select className="form-select" required value={reqForm.leaveTypeId} onChange={e => setReqForm({ ...reqForm, leaveTypeId: Number(e.target.value) })}>
                  <option value="">-- Select Leave Type --</option>
                  {leaveTypes.map(lt => <option key={lt.id} value={lt.id}>{lt.name} {lt.nameAm ? `(${lt.nameAm})` : ''}</option>)}
                </select>
              </div>
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label className="form-label small fw-bold">Start Date *</label>
                  <input type="date" required className="form-control" value={reqForm.startDate} onChange={e => setReqForm({ ...reqForm, startDate: e.target.value })} />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-bold">End Date *</label>
                  <input type="date" required className="form-control" value={reqForm.endDate} onChange={e => setReqForm({ ...reqForm, endDate: e.target.value })} />
                </div>
              </div>

              {preview && (
                <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--odoo-primary-lt)', border: '1px solid var(--odoo-primary)', marginBottom: 14, fontSize: 12.5 }}>
                  <div><strong>Calculated Duration:</strong> {preview.workingDays} working day(s) <span className="text-muted">({preview.calendarDays} calendar days)</span></div>
                  <div className="mt-1">
                    <strong>Payroll Impact:</strong> 100% Paid: <b>{preview.paidDays100}d</b> • 50% Paid: <b>{preview.paidDays50}d</b> • Unpaid: <b>{preview.unpaidDays}d</b>
                  </div>
                  {preview.warning && (
                    <div className="mt-1 text-danger fw-bold"><AlertTriangle size={14} className="me-1" /> {preview.warning}</div>
                  )}
                </div>
              )}

              <div className="mb-3">
                <label className="form-label small fw-bold">Reason / Medical Certificate Ref</label>
                <input className="form-control" placeholder="Notes or medical certificate number" value={reqForm.reason} onChange={e => setReqForm({ ...reqForm, reason: e.target.value })} />
              </div>

              <label className="d-flex align-items-center gap-2 small fw-bold mb-3">
                <input type="checkbox" checked={reqForm.autoApprove} onChange={e => setReqForm({ ...reqForm, autoApprove: e.target.checked })} />
                Approve immediately &amp; sync to Daily Attendance
              </label>

              <div className="form-actions">
                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowReqModal(false)}>Cancel</button>
                <button type="submit" className="btn-modern btn-primary">Save Leave</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT LEAVE TYPE RULE */}
      {showTypeModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 540 }}>
            <div className="modal-header">
              <h3 className="modal-title">{editingType ? `Edit Leave Rule — ${editingType.code}` : 'New Leave Type'}</h3>
              <button type="button" className="modal-close" onClick={() => setShowTypeModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={saveLeaveType}>
              <div className="row g-2 mb-3">
                <div className="col-4">
                  <label className="form-label small fw-bold">Code *</label>
                  <input className="form-control form-control-sm" required disabled={Boolean(editingType)} value={typeForm.code} onChange={e => setTypeForm({ ...typeForm, code: e.target.value })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">Name (English) *</label>
                  <input className="form-control form-control-sm" required value={typeForm.name} onChange={e => setTypeForm({ ...typeForm, name: e.target.value })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">Name (Amharic)</label>
                  <input className="form-control form-control-sm" value={typeForm.nameAm || ''} onChange={e => setTypeForm({ ...typeForm, nameAm: e.target.value })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">Base Days / Year</label>
                  <input type="number" className="form-control form-control-sm" value={typeForm.defaultDays} onChange={e => setTypeForm({ ...typeForm, defaultDays: Number(e.target.value) })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">+Days Every 2 Yrs</label>
                  <input type="number" className="form-control form-control-sm" value={typeForm.accrualPerTwoYears} onChange={e => setTypeForm({ ...typeForm, accrualPerTwoYears: Number(e.target.value) })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">Pay Percent (%)</label>
                  <input type="number" className="form-control form-control-sm" value={typeForm.payPercent} onChange={e => setTypeForm({ ...typeForm, payPercent: Number(e.target.value) })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">Sick 100% Days</label>
                  <input type="number" className="form-control form-control-sm" value={typeForm.sickFullPayDays} onChange={e => setTypeForm({ ...typeForm, sickFullPayDays: Number(e.target.value) })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">Sick 50% Days</label>
                  <input type="number" className="form-control form-control-sm" value={typeForm.sickHalfPayDays} onChange={e => setTypeForm({ ...typeForm, sickHalfPayDays: Number(e.target.value) })} />
                </div>
                <div className="col-4">
                  <label className="form-label small fw-bold">Sick 0% Days</label>
                  <input type="number" className="form-control form-control-sm" value={typeForm.sickUnpaidDays} onChange={e => setTypeForm({ ...typeForm, sickUnpaidDays: Number(e.target.value) })} />
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Law Reference</label>
                <input className="form-control form-control-sm" value={typeForm.lawReference || ''} onChange={e => setTypeForm({ ...typeForm, lawReference: e.target.value })} />
              </div>
              <div className="form-actions">
                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowTypeModal(false)}>Cancel</button>
                <button type="submit" className="btn-modern btn-primary">Save Rule</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD PUBLIC HOLIDAY */}
      {showHolModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 className="modal-title">Add Ethiopian Public Holiday</h3>
              <button type="button" className="modal-close" onClick={() => setShowHolModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={saveHoliday}>
              <div className="mb-3">
                <label className="form-label small fw-bold">Holiday Name (English) *</label>
                <input className="form-control" required value={holForm.name} onChange={e => setHolForm({ ...holForm, name: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Holiday Name (Amharic)</label>
                <input className="form-control" value={holForm.nameAm} onChange={e => setHolForm({ ...holForm, nameAm: e.target.value })} />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-bold">Holiday Date *</label>
                <input type="date" required className="form-control" value={holForm.holidayDate} onChange={e => setHolForm({ ...holForm, holidayDate: e.target.value })} />
              </div>
              <div className="form-actions">
                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowHolModal(false)}>Cancel</button>
                <button type="submit" className="btn-modern btn-primary">Save Holiday</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Leave;
