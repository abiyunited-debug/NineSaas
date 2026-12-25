import React, { useEffect, useState } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import {
  Wallet, Plus, Eye, Trash2, CheckCircle2, Printer, Download, Edit2, X, ArrowLeft
} from 'lucide-react';
import API_URL from '../config';
import DataTableWrapper from '../../../components/DataTableWrapper';
import { printElement } from '../../../utils/printUtils';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const getCurrentMonthBounds = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${y}-${String(m).padStart(2, '0')}-01`,
    to: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  };
};

const Payroll = () => {
  const [runs, setRuns] = useState([]);
  const [selectedRun, setSelectedRun] = useState(null); // { run, items }
  const [settings, setSettings] = useState({});
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);

  // Generate Modal
  const defaultBounds = getCurrentMonthBounds();
  const [showGenModal, setShowGenModal] = useState(false);
  const [genFromDate, setGenFromDate] = useState(defaultBounds.from);
  const [genToDate, setGenToDate] = useState(defaultBounds.to);
  const [genNotes, setGenNotes] = useState('');
  const [genDeptFilter, setGenDeptFilter] = useState('');
  const [genSearch, setGenSearch] = useState('');
  const [selectedEmpIds, setSelectedEmpIds] = useState([]);
  const [generating, setGenerating] = useState(false);

  // Adjust Item Modal
  const [showAdjModal, setShowAdjModal] = useState(false);
  const [adjItem, setAdjItem] = useState(null);

  // Payslip Modal
  const [payslipItem, setPayslipItem] = useState(null);

  const loadRuns = async () => {
    const [rRes, sRes, eRes, dRes] = await Promise.all([
      axios.get(`${API_URL}/payroll`),
      axios.get(`${API_URL}/settings`),
      axios.get(`${API_URL}/employees`).catch(() => ({ data: [] })),
      axios.get(`${API_URL}/org/departments`).catch(() => ({ data: [] }))
    ]);
    setRuns(rRes.data || []);
    setSettings(sRes.data || {});
    setEmployees(eRes.data || []);
    setDepartments(dRes.data || []);
  };

  useEffect(() => { loadRuns(); }, []);

  const eligibleEmployees = employees.filter(e => e.status === 'Active' || e.status === 'On Leave');
  const filteredGenEmployees = eligibleEmployees.filter(e => {
    if (genDeptFilter && String(e.departmentId) !== String(genDeptFilter)) return false;
    if (genSearch.trim()) {
      const q = genSearch.trim().toLowerCase();
      const haystack = `${e.employeeCode || ''} ${e.firstName || ''} ${e.middleName || ''} ${e.lastName || ''} ${e.departmentName || ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const openGenerateModal = () => {
    const bounds = getCurrentMonthBounds();
    setGenFromDate(bounds.from);
    setGenToDate(bounds.to);
    setGenNotes('');
    setGenDeptFilter('');
    setGenSearch('');
    setSelectedEmpIds(eligibleEmployees.map(e => e.id));
    setShowGenModal(true);
  };

  const toggleSelectEmp = (empId) => {
    setSelectedEmpIds(prev => prev.includes(empId) ? prev.filter(id => id !== empId) : [...prev, empId]);
  };

  const selectAllFiltered = () => {
    const ids = filteredGenEmployees.map(e => e.id);
    setSelectedEmpIds(prev => Array.from(new Set([...prev, ...ids])));
  };

  const clearFilteredSelection = () => {
    const removeSet = new Set(filteredGenEmployees.map(e => e.id));
    setSelectedEmpIds(prev => prev.filter(id => !removeSet.has(id)));
  };

  const openRunDetail = async (id) => {
    const res = await axios.get(`${API_URL}/payroll/${id}`);
    setSelectedRun(res.data);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!genFromDate || !genToDate) {
      alert('Please select both From Date and To Date.');
      return;
    }
    if (genFromDate > genToDate) {
      alert('From Date cannot be after To Date.');
      return;
    }
    if (selectedEmpIds.length === 0) {
      alert('Please select at least one employee to include in this payroll run.');
      return;
    }
    setGenerating(true);
    try {
      const res = await axios.post(`${API_URL}/payroll/generate`, {
        periodStart: genFromDate,
        periodEnd: genToDate,
        payrollMonth: genFromDate.slice(0, 7),
        employeeIds: selectedEmpIds,
        notes: genNotes
      });
      setShowGenModal(false);
      setGenNotes('');
      await loadRuns();
      await openRunDetail(res.data.id);
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Payroll generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleStatusUpdate = async (id, status) => {
    if (!window.confirm(`Mark this payroll run as ${status}?`)) return;
    await axios.patch(`${API_URL}/payroll/${id}/status`, { status });
    await loadRuns();
    if (selectedRun?.run?.id === id) await openRunDetail(id);
  };

  const handleDeleteRun = async (run) => {
    if (!window.confirm(`Delete payroll run ${run.payrollCode} (${run.payrollMonth})?`)) return;
    await axios.delete(`${API_URL}/payroll/${run.id}`);
    if (selectedRun?.run?.id === run.id) setSelectedRun(null);
    loadRuns();
  };

  const saveAdjustment = async (e) => {
    e.preventDefault();
    try {
      await axios.put(`${API_URL}/payroll/items/${adjItem.id}`, adjItem);
      setShowAdjModal(false);
      await openRunDetail(selectedRun.run.id);
      loadRuns();
    } catch (err) {
      alert(err.response?.data?.message || 'Recalculation failed');
    }
  };

  const exportBankSheet = () => {
    if (!selectedRun) return;
    const rows = selectedRun.items.map((it, idx) => ({
      'No.': idx + 1,
      'Emp Code': it.employeeCode,
      'Employee Name': `${it.firstName} ${it.lastName}`,
      'Bank Name': it.bankName || '',
      'Bank Account No': it.bankAccountNo || '',
      'Net Pay (ETB)': Number(it.netPay)
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'BankTransfer');
    XLSX.writeFile(wb, `Bank_Salary_Transfer_${selectedRun.run.payrollMonth}.xlsx`);
  };

  const fmt = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ─── VIEW 2: PAYROLL RUN DETAILS ──────────────────────────────────────────
  if (selectedRun) {
    const { run, items } = selectedRun;
    return (
      <div className="page-relative-root">
        <div className="p-4">
          <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
            <div className="d-flex align-items-center gap-3">
              <button type="button" className="btn-modern btn-secondary" style={{ width: 42, height: 42, padding: 0, justifyContent: 'center', borderRadius: 12 }} onClick={() => setSelectedRun(null)}><ArrowLeft size={18} /></button>
              <div>
                <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.35rem', letterSpacing: '-0.02em' }}>
                  Payroll Sheet: {run.payrollCode} ({run.payrollMonth})
                </h2>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                  Period: {String(run.periodStart).slice(0, 10)} → {String(run.periodEnd).slice(0, 10)}
                  {' '}(<span style={{ color: '#0e7490', fontWeight: 600 }}>🇪🇹 {formatEthiopianDate(run.periodStart)} — {formatEthiopianDate(run.periodEnd)}</span>)
                  {' '}• Status: <strong>{run.status}</strong>
                </p>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn-modern btn-secondary shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={exportBankSheet}>
                <Download size={15} /> Bank Transfer Excel
              </button>
              {run.status === 'Draft' && (
                <>
                  <button type="button" className="btn btn-outline-danger fw-bold d-inline-flex align-items-center gap-1" style={{ borderRadius: '10px', height: '40px' }} onClick={() => handleDeleteRun(run)}>
                    <Trash2 size={15} /> Delete Run
                  </button>
                  <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={() => handleStatusUpdate(run.id, 'Finalized')}>
                    <CheckCircle2 size={15} /> Finalize Payroll
                  </button>
                </>
              )}
              {run.status === 'Finalized' && (
                <button type="button" className="btn btn-success fw-bold" style={{ borderRadius: '10px', height: '40px' }} onClick={() => handleStatusUpdate(run.id, 'Paid')}>
                  <CheckCircle2 size={15} className="me-1" /> Mark as Paid
                </button>
              )}
            </div>
          </div>

          {/* Payroll Totals Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 20 }}>
            <div className="dashboard-card" style={{ padding: '14px 16px' }}>
              <div className="small text-muted fw-bold">Gross Payroll</div>
              <div className="fw-bold fs-6">ETB {fmt(run.totalGross)}</div>
            </div>
            <div className="dashboard-card" style={{ padding: '14px 16px' }}>
              <div className="small text-danger fw-bold">Income Tax (ERCA)</div>
              <div className="fw-bold fs-6 text-danger">ETB {fmt(run.totalTax)}</div>
            </div>
            <div className="dashboard-card" style={{ padding: '14px 16px' }}>
              <div className="small fw-bold" style={{ color: '#0e7490' }}>Emp Pension ({settings.employeePensionRate ?? 7}%)</div>
              <div className="fw-bold fs-6" style={{ color: '#0e7490' }}>ETB {fmt(run.totalEmployeePension)}</div>
            </div>
            <div className="dashboard-card" style={{ padding: '14px 16px' }}>
              <div className="small text-muted fw-bold">Empr Pension ({settings.employerPensionRate ?? 11}%)</div>
              <div className="fw-bold fs-6">ETB {fmt(run.totalEmployerPension)}</div>
            </div>
            <div className="dashboard-card" style={{ padding: '14px 16px', background: 'var(--odoo-primary-lt)', borderColor: 'var(--odoo-primary)' }}>
              <div className="small fw-bold" style={{ color: '#0e7490' }}>Total Net Pay</div>
              <div className="fw-bold fs-5" style={{ color: '#0e7490' }}>ETB {fmt(run.totalNetPay)}</div>
            </div>
          </div>

          <DataTableWrapper id="hr-payroll-items-table" exportTitle={`Payroll_Sheet_${run.payrollMonth}`} dataKey={`pi-${run.id}-${items.map(i => `${i.id}:${i.netPay}`).join('|')}`}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Employee</th>
                <th>Basic</th>
                <th>Allowances</th>
                <th>OT + Bonus</th>
                <th>Abs/Leave Ded.</th>
                <th>Taxable</th>
                <th>Income Tax</th>
                <th>Pension (7%)</th>
                <th>Other Ded.</th>
                <th>Net Pay</th>
              </tr>
            </thead>
            <tbody>
              {items.map(it => {
                const totalAllow = Number(it.transportAllowance) + Number(it.housingAllowance) + Number(it.positionAllowance) + Number(it.otherTaxableAllowance) + Number(it.otherNonTaxableAllowance);
                const otherDed = Number(it.costSharing) + Number(it.loanDeduction) + Number(it.penaltyDeduction) + Number(it.otherDeduction);
                return (
                  <tr key={it.id} className="hr-clickable-row" onClick={() => setPayslipItem(it)} title="Click to view payslip or adjust amounts">
                    <td><span className="hr-code-pill">{it.employeeCode}</span></td>
                    <td>
                      <div className="fw-bold">{it.firstName} {it.lastName}</div>
                      <div className="small text-muted">{it.departmentName || '—'}</div>
                    </td>
                    <td>{fmt(it.basicSalary)}</td>
                    <td>{fmt(totalAllow)}</td>
                    <td className="text-success">{fmt(Number(it.overtimePay) + Number(it.bonus))}</td>
                    <td className="text-danger">{Number(it.absenceDeduction) > 0 ? `-${fmt(it.absenceDeduction)}` : '0.00'}</td>
                    <td>{fmt(it.taxableIncome)}</td>
                    <td className="text-danger fw-bold">{fmt(it.incomeTax)}</td>
                    <td>{fmt(it.employeePension)}</td>
                    <td>{fmt(otherDed)}</td>
                    <td><strong style={{ color: '#0e7490' }}>ETB {fmt(it.netPay)}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </DataTableWrapper>
        </div>

        {/* ADJUST PAYROLL ITEM MODAL */}
        {showAdjModal && adjItem && (
          <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: 540 }}>
              <div className="modal-header">
                <h3 className="modal-title">Adjust Payroll — {adjItem.firstName} {adjItem.lastName}</h3>
                <button type="button" className="modal-close" onClick={() => setShowAdjModal(false)}><X size={18} /></button>
              </div>
              <form onSubmit={saveAdjustment}>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-bold">Bonus / Commission (ETB)</label>
                    <input type="number" step="0.01" className="form-control form-control-sm" value={adjItem.bonus} onChange={e => setAdjItem({ ...adjItem, bonus: Number(e.target.value) })} />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-bold">Absent Days</label>
                    <input type="number" step="0.5" className="form-control form-control-sm" value={adjItem.absentDays} onChange={e => setAdjItem({ ...adjItem, absentDays: Number(e.target.value) })} />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-bold">Loan / Salary Advance Ded. (ETB)</label>
                    <input type="number" step="0.01" className="form-control form-control-sm" value={adjItem.loanDeduction} onChange={e => setAdjItem({ ...adjItem, loanDeduction: Number(e.target.value) })} />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-bold">Cost Sharing (ETB)</label>
                    <input type="number" step="0.01" className="form-control form-control-sm" value={adjItem.costSharing} onChange={e => setAdjItem({ ...adjItem, costSharing: Number(e.target.value) })} />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-bold">Penalty Deduction (ETB)</label>
                    <input type="number" step="0.01" className="form-control form-control-sm" value={adjItem.penaltyDeduction} onChange={e => setAdjItem({ ...adjItem, penaltyDeduction: Number(e.target.value) })} />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-bold">Other Deduction (ETB)</label>
                    <input type="number" step="0.01" className="form-control form-control-sm" value={adjItem.otherDeduction} onChange={e => setAdjItem({ ...adjItem, otherDeduction: Number(e.target.value) })} />
                  </div>
                </div>
                <div className="small text-muted mb-3">
                  Income Tax &amp; Pension will automatically recalculate using your active Settings brackets.
                </div>
                <div className="form-actions">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setShowAdjModal(false)}>Cancel</button>
                  <button type="submit" className="btn-modern btn-primary">Recalculate &amp; Save</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PRINTABLE EMPLOYEE PAYSLIP MODAL */}
        {payslipItem && (
          <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: 640 }}>
              <div className="modal-header">
                <h3 className="modal-title">Employee Payslip — {run.payrollMonth}</h3>
                <button type="button" className="modal-close" onClick={() => setPayslipItem(null)}><X size={18} /></button>
              </div>

              <div id="hr-payslip-print-area" style={{ padding: '16px', background: '#fff', color: '#0f172a', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                <div className="d-flex justify-content-between align-items-start border-bottom pb-2 mb-3">
                  <div>
                    <h4 style={{ margin: 0, fontWeight: 800 }}>{settings.companyName || 'Nine HR'}</h4>
                    <div style={{ fontSize: 12, color: '#64748b' }}>{settings.address} {settings.tin ? `• TIN: ${settings.tin}` : ''}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 800, fontSize: 15 }}>PAYSLIP ({run.payrollMonth})</div>
                    <div style={{ fontSize: 11.5, color: '#0e7490' }}>🇪🇹 {formatEthiopianDate(run.periodEnd)}</div>
                  </div>
                </div>

                <div className="row g-2 mb-3" style={{ fontSize: 12.5 }}>
                  <div className="col-6"><strong>Employee:</strong> {payslipItem.firstName} {payslipItem.lastName} ({payslipItem.employeeCode})</div>
                  <div className="col-6"><strong>Department:</strong> {payslipItem.departmentName || '-'} / {payslipItem.positionTitle || '-'}</div>
                  <div className="col-6"><strong>TIN / Pension ID:</strong> {payslipItem.tinNumber || '-'} / {payslipItem.pensionNumber || '-'}</div>
                  <div className="col-6"><strong>Bank Account:</strong> {payslipItem.bankName || '-'} {payslipItem.bankAccountNo || ''}</div>
                </div>

                <div className="row g-3">
                  <div className="col-6">
                    <table className="table table-sm table-bordered mb-0" style={{ fontSize: 12 }}>
                      <thead><tr><th colSpan={2} className="bg-light">Earnings (ETB)</th></tr></thead>
                      <tbody>
                        <tr><td>Basic Salary</td><td className="text-end">{fmt(payslipItem.basicSalary)}</td></tr>
                        <tr><td>Transport Allowance</td><td className="text-end">{fmt(payslipItem.transportAllowance)}</td></tr>
                        <tr><td>Housing &amp; Position Allow.</td><td className="text-end">{fmt(Number(payslipItem.housingAllowance) + Number(payslipItem.positionAllowance))}</td></tr>
                        <tr><td>Overtime Pay</td><td className="text-end">{fmt(payslipItem.overtimePay)}</td></tr>
                        <tr><td>Bonus / Other Allow.</td><td className="text-end">{fmt(Number(payslipItem.bonus) + Number(payslipItem.otherTaxableAllowance) + Number(payslipItem.otherNonTaxableAllowance))}</td></tr>
                        <tr><td>Absence / Unpaid Leave</td><td className="text-end text-danger">-{fmt(payslipItem.absenceDeduction)}</td></tr>
                        <tr className="fw-bold table-light"><td>Gross Salary</td><td className="text-end">{fmt(payslipItem.grossSalary)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="col-6">
                    <table className="table table-sm table-bordered mb-0" style={{ fontSize: 12 }}>
                      <thead><tr><th colSpan={2} className="bg-light">Deductions (ETB)</th></tr></thead>
                      <tbody>
                        <tr><td>Employment Income Tax</td><td className="text-end">{fmt(payslipItem.incomeTax)}</td></tr>
                        <tr><td>Employee Pension ({settings.employeePensionRate ?? 7}%)</td><td className="text-end">{fmt(payslipItem.employeePension)}</td></tr>
                        <tr><td>Cost Sharing</td><td className="text-end">{fmt(payslipItem.costSharing)}</td></tr>
                        <tr><td>Loan / Advance</td><td className="text-end">{fmt(payslipItem.loanDeduction)}</td></tr>
                        <tr><td>Penalty / Other</td><td className="text-end">{fmt(Number(payslipItem.penaltyDeduction) + Number(payslipItem.otherDeduction))}</td></tr>
                        <tr className="fw-bold table-light"><td>Total Deductions</td><td className="text-end text-danger">{fmt(payslipItem.totalDeductions)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="d-flex justify-content-between align-items-center mt-3 p-2 px-3 rounded" style={{ background: '#eaf8fa', border: '1px solid #62c9d5' }}>
                  <div style={{ fontSize: 12 }}>Employer Pension ({settings.employerPensionRate ?? 11}%): <strong>ETB {fmt(payslipItem.employerPension)}</strong></div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#1a3a3f' }}>NET PAY: ETB {fmt(payslipItem.netPay)}</div>
                </div>
              </div>

              <div className="form-actions mt-3" style={{ justifyContent: run.status === 'Draft' ? 'space-between' : 'flex-end', flexWrap: 'wrap', gap: 8 }}>
                {run.status === 'Draft' && (
                  <button type="button" className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1" onClick={() => { const cur = payslipItem; setPayslipItem(null); setAdjItem({ ...cur }); setShowAdjModal(true); }}>
                    <Edit2 size={14} /> Adjust Bonus / Deductions
                  </button>
                )}
                <div className="d-flex gap-2">
                  <button type="button" className="btn-modern btn-secondary" onClick={() => setPayslipItem(null)}>Close</button>
                  <button type="button" className="btn-modern btn-primary" onClick={() => printElement('hr-payslip-print-area', `Payslip-${payslipItem.employeeCode}-${run.payrollMonth}`)}>
                    <Printer size={15} /> Print Payslip
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── VIEW 1: PAYROLL RUNS LIST ────────────────────────────────────────────
  return (
    <div className="page-relative-root">
      <div className="p-4">
        <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="hr-page-header-icon"><Wallet size={26} /></div>
            <div>
              <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem', letterSpacing: '-0.02em' }}>
                Ethiopian Payroll Runs
              </h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                Auto-calculates Editable Ethiopian Income Tax, Pension ({settings.employeePensionRate ?? 7}% / {settings.employerPensionRate ?? 11}%), Attendance OT &amp; Leave Deductions
              </p>
            </div>
          </div>
          <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} onClick={openGenerateModal}>
            <Plus size={16} /> Generate Payroll
          </button>
        </div>

        <DataTableWrapper id="hr-payroll-runs-table" exportTitle="Payroll_Runs" dataKey={`runs-${runs.length}-${runs.map(r => r.id + r.status + r.totalNetPay).join('|')}`}>
          <thead>
            <tr>
              <th>Code</th>
              <th>Period (From — To)</th>
              <th>Staff</th>
              <th>Total Gross</th>
              <th>Income Tax</th>
              <th>Total Pension (7%+11%)</th>
              <th>Total Net Pay</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {runs.map(r => (
              <tr key={r.id} className="hr-clickable-row" onClick={() => openRunDetail(r.id)} title="Click to open payroll sheet">
                <td><span className="hr-code-pill">{r.payrollCode}</span></td>
                <td>
                  <div className="fw-bold">{String(r.periodStart || '').slice(0, 10)} → {String(r.periodEnd || '').slice(0, 10)}</div>
                  <div style={{ fontSize: 11.5, color: '#0e7490' }}>🇪🇹 {formatEthiopianDate(r.periodStart)} — {formatEthiopianDate(r.periodEnd)}</div>
                </td>
                <td>{r.employeeCount}</td>
                <td>ETB {fmt(r.totalGross)}</td>
                <td className="text-danger">ETB {fmt(r.totalTax)}</td>
                <td>ETB {fmt(Number(r.totalEmployeePension) + Number(r.totalEmployerPension))}</td>
                <td><strong style={{ color: '#0e7490' }}>ETB {fmt(r.totalNetPay)}</strong></td>
                <td>
                  <span className={`badge ${r.status === 'Paid' ? 'bg-success' : r.status === 'Finalized' ? 'bg-primary' : 'bg-warning text-dark'}`} style={{ padding: '5px 10px', borderRadius: '8px' }}>
                    {r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTableWrapper>
      </div>

      {/* GENERATE PAYROLL MODAL */}
      {showGenModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <h3 className="modal-title">Generate Payroll Run</h3>
              <button type="button" className="modal-close" onClick={() => setShowGenModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleGenerate}>
              <div className="row g-2 mb-2">
                <div className="col-md-6">
                  <label className="form-label small fw-bold">From Date *</label>
                  <input type="date" required className="form-control" value={genFromDate} onChange={e => setGenFromDate(e.target.value)} />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-bold">To Date *</label>
                  <input type="date" required className="form-control" value={genToDate} onChange={e => setGenToDate(e.target.value)} />
                </div>
              </div>
              {genFromDate && genToDate && (
                <div className="small fw-semibold mb-3" style={{ color: '#0e7490' }}>
                  🇪🇹 Ethiopian Period: {formatEthiopianDate(genFromDate)} — {formatEthiopianDate(genToDate)}
                </div>
              )}

              <div className="mb-3">
                <label className="form-label small fw-bold">Notes (Optional)</label>
                <input className="form-control form-control-sm" placeholder="e.g. Hidar 2019 Salary / Sales Dept" value={genNotes} onChange={e => setGenNotes(e.target.value)} />
              </div>

              <div className="mb-3">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                  <label className="form-label small fw-bold mb-0">
                    Select Employees ({selectedEmpIds.length} / {eligibleEmployees.length} selected)
                  </label>
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-primary py-0 px-2" onClick={selectAllFiltered}>Select All</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary py-0 px-2" onClick={clearFilteredSelection}>Clear</button>
                  </div>
                </div>

                <div className="row g-2 mb-2">
                  <div className="col-md-6">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Search employee name or code..."
                      value={genSearch}
                      onChange={e => setGenSearch(e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <select className="form-select form-select-sm" value={genDeptFilter} onChange={e => setGenDeptFilter(e.target.value)}>
                      <option value="">All Departments</option>
                      {departments.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: 10, background: '#f8fafc' }}>
                  {filteredGenEmployees.length === 0 ? (
                    <div className="p-3 text-center small text-muted">No matching active employees.</div>
                  ) : (
                    filteredGenEmployees.map(emp => {
                      const checked = selectedEmpIds.includes(emp.id);
                      return (
                        <label
                          key={emp.id}
                          className="d-flex align-items-center justify-content-between gap-2 px-3 py-2 border-bottom mb-0"
                          style={{ cursor: 'pointer', background: checked ? '#eaf8fa' : 'transparent', fontSize: 13 }}
                        >
                          <div className="d-flex align-items-center gap-2">
                            <input
                              type="checkbox"
                              className="form-check-input mt-0"
                              checked={checked}
                              onChange={() => toggleSelectEmp(emp.id)}
                            />
                            <span className="hr-code-pill">{emp.employeeCode}</span>
                            <span className="fw-semibold">{emp.firstName} {emp.lastName}</span>
                            {emp.departmentName && <span className="small text-muted">({emp.departmentName})</span>}
                          </div>
                          <span className="small fw-bold" style={{ color: '#0e7490' }}>ETB {fmt(emp.basicSalary)}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="small text-muted mb-3">
                Calculates Attendance OT &amp; Absences, Approved Unpaid/50% Sick Leaves within the selected date range, and applies your Tax Brackets &amp; Pension % from Settings.
              </div>
              <div className="form-actions">
                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowGenModal(false)}>Cancel</button>
                <button type="submit" disabled={generating || selectedEmpIds.length === 0} className="btn-modern btn-primary">
                  {generating ? 'Generating...' : `Generate Payroll (${selectedEmpIds.length})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Payroll;
