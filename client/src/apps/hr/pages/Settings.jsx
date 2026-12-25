import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Save, Plus, Trash2, Calculator, RefreshCw, Settings as SettingsIcon, CheckCircle2, Clock } from 'lucide-react';
import API_URL from '../config';

const Settings = () => {
  const [form, setForm] = useState({
    companyName: '',
    address: '',
    tin: '',
    phone: '',
    email: '',
    workingDaysPerMonth: 26,
    workingHoursPerDay: 8,
    lateGraceMinutes: 15,
    lunchLateGraceMinutes: 10,
    earlyArrivalOffsetMinutes: 10,
    earlyLeaveOffsetMinutes: 5,
    overtimeMinOffsetMinutes: 15,
    halfDayThresholdPercent: 58,
    importTimeOffsetMinutes: 0,
    duplicatePunchMinutes: 10,
    flexTimeOffsetEnabled: false,
    lateDeductionMode: 'none',
    lateDaysForDeduction: 3,
    lateDeductionDayValue: 0.5,
    probationDays: 60,
    otNormalRate: 1.5,
    otNightRate: 1.75,
    otRestDayRate: 2.0,
    otHolidayRate: 2.5,
    employeePensionRate: 7,
    employerPensionRate: 11,
    pensionBase: 'basic',
    transportTaxFreeCap: 600,
    taxBracketPreset: 'ethiopia_2025',
    taxBrackets: []
  });
  const [presets, setPresets] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  // Live Tax Simulator
  const [testIncome, setTestIncome] = useState(15000);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    axios.get(`${API_URL}/settings`).then(res => {
      const d = res.data || {};
      setPresets(d.taxPresets || {});
      setForm(prev => ({
        ...prev,
        ...d,
        flexTimeOffsetEnabled: Boolean(Number(d.flexTimeOffsetEnabled || 0)),
        taxBrackets: Array.isArray(d.taxBrackets) ? d.taxBrackets : []
      }));
    });
  }, []);

  const handlePresetChange = (presetKey) => {
    const p = presets[presetKey];
    if (!p) return;
    setForm(prev => ({
      ...prev,
      taxBracketPreset: presetKey,
      taxBrackets: p.brackets.map(b => ({ ...b }))
    }));
  };

  const updateBracket = (idx, field, val) => {
    const updated = [...form.taxBrackets];
    updated[idx] = {
      ...updated[idx],
      [field]: field === 'max' && (val === '' || val === null) ? null : Number(val)
    };
    setForm({ ...form, taxBracketPreset: 'custom', taxBrackets: updated });
  };

  const addBracketRow = () => {
    const last = form.taxBrackets[form.taxBrackets.length - 1];
    const nextMin = last && last.max ? Number(last.max) + 0.01 : 0;
    setForm({
      ...form,
      taxBracketPreset: 'custom',
      taxBrackets: [...form.taxBrackets, { min: nextMin, max: null, rate: 35, deduction: 0 }]
    });
  };

  const removeBracketRow = (idx) => {
    if (form.taxBrackets.length <= 1) return;
    const updated = form.taxBrackets.filter((_, i) => i !== idx);
    setForm({ ...form, taxBracketPreset: 'custom', taxBrackets: updated });
  };

  const handleAutoDeductions = async () => {
    try {
      const res = await axios.post(`${API_URL}/settings/recompute-brackets`, { brackets: form.taxBrackets });
      setForm(prev => ({ ...prev, taxBrackets: res.data.brackets }));
    } catch (err) {
      alert('Failed to recompute deductions');
    }
  };

  const handleTestTax = async () => {
    try {
      const res = await axios.post(`${API_URL}/settings/preview-tax`, {
        taxableIncome: Number(testIncome),
        brackets: form.taxBrackets
      });
      setTestResult(res.data);
    } catch (err) {
      alert('Preview failed');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      await axios.put(`${API_URL}/settings`, form);
      setSavedMsg('All Company, Statutory Tax, Pension & Overtime rules saved!');
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-relative-root">
      <div className="p-4">
        <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div className="hr-page-header-icon"><SettingsIcon size={26} /></div>
            <div>
              <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem', letterSpacing: '-0.02em' }}>
                HR, Attendance Offsets, Tax &amp; Pension Settings
              </h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                Every company attendance offset and Ethiopian statutory payroll rule is 100% editable whenever policies or laws change.
              </p>
            </div>
          </div>
          <button type="button" className="btn-modern btn-primary px-4 shadow-sm" style={{ borderRadius: '10px', height: '40px' }} disabled={saving} onClick={handleSave}>
            <Save size={16} /> {saving ? 'Saving...' : 'Save All Settings'}
          </button>
        </div>

        {savedMsg && (
          <div className="alert alert-success py-2 px-3 d-flex align-items-center gap-2" style={{ fontSize: 13 }}>
            <CheckCircle2 size={16} /> {savedMsg}
          </div>
        )}

        <form onSubmit={handleSave}>
          {/* Section 1: Company Profile */}
          <div className="dashboard-card mb-3" style={{ padding: '18px' }}>
            <h5 style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>1. Company Details</h5>
            <div className="row g-3">
              <div className="col-md-4">
                <label className="form-label fw-bold small">Company Name</label>
                <input className="form-control" value={form.companyName || ''} onChange={e => setForm({ ...form, companyName: e.target.value })} />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-bold small">Company TIN</label>
                <input className="form-control" value={form.tin || ''} onChange={e => setForm({ ...form, tin: e.target.value })} />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-bold small">Phone</label>
                <input className="form-control" value={form.phone || ''} onChange={e => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-bold small">Address</label>
                <input className="form-control" value={form.address || ''} onChange={e => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-bold small">Email</label>
                <input className="form-control" value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>
          </div>

          {/* Section 2: Company Attendance Offsets & Rules (4-Punch, Biometric & Flex/Deduction) */}
          <div className="dashboard-card mb-3" style={{ padding: '18px' }}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div>
                <h5 style={{ fontSize: 14, fontWeight: 800, margin: 0 }}>
                  <Clock size={16} className="me-1" color="var(--odoo-primary-dk)" />
                  2. Company Attendance Offsets &amp; Rules
                </h5>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Customize timing tolerances, biometric device clock offset, duplicate punch filter, flex-time, and late deduction policy for your company.
                </div>
              </div>
            </div>

            <div className="small fw-bold text-uppercase text-muted mb-2">A. Timing &amp; Punctuality Offsets</div>
            <div className="row g-3 mb-3">
              <div className="col-md-4 col-lg-2">
                <label className="form-label fw-bold small">Morning Late Grace (Min)</label>
                <input type="number" min="0" className="form-control" value={form.lateGraceMinutes ?? 15} onChange={e => setForm({ ...form, lateGraceMinutes: Number(e.target.value) })} />
                <div className="form-text">After shift start</div>
              </div>
              <div className="col-md-4 col-lg-2">
                <label className="form-label fw-bold small">Lunch Late Grace (Min)</label>
                <input type="number" min="0" className="form-control" value={form.lunchLateGraceMinutes ?? 10} onChange={e => setForm({ ...form, lunchLateGraceMinutes: Number(e.target.value) })} />
                <div className="form-text">After lunch in</div>
              </div>
              <div className="col-md-4 col-lg-2">
                <label className="form-label fw-bold small">Early Arrival Offset (Min)</label>
                <input type="number" min="0" className="form-control" value={form.earlyArrivalOffsetMinutes ?? 10} onChange={e => setForm({ ...form, earlyArrivalOffsetMinutes: Number(e.target.value) })} />
                <div className="form-text">Min before start = Early</div>
              </div>
              <div className="col-md-4 col-lg-2">
                <label className="form-label fw-bold small">Early Leave Buffer (Min)</label>
                <input type="number" min="0" className="form-control" value={form.earlyLeaveOffsetMinutes ?? 5} onChange={e => setForm({ ...form, earlyLeaveOffsetMinutes: Number(e.target.value) })} />
                <div className="form-text">Grace before out</div>
              </div>
              <div className="col-md-4 col-lg-2">
                <label className="form-label fw-bold small">OT Start Offset (Min)</label>
                <input type="number" min="0" className="form-control" value={form.overtimeMinOffsetMinutes ?? 15} onChange={e => setForm({ ...form, overtimeMinOffsetMinutes: Number(e.target.value) })} />
                <div className="form-text">Min extra to trigger OT</div>
              </div>
              <div className="col-md-4 col-lg-2">
                <label className="form-label fw-bold small">Half-Day Threshold (%)</label>
                <input type="number" min="20" max="90" className="form-control" value={form.halfDayThresholdPercent ?? 58} onChange={e => setForm({ ...form, halfDayThresholdPercent: Number(e.target.value) })} />
                <div className="form-text">≤ % shift = Half Day</div>
              </div>
            </div>

            <div className="small fw-bold text-uppercase text-muted mb-2">B. Biometric / Excel Import Clock Offset</div>
            <div className="row g-3 mb-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label fw-bold small">Import Time Offset (Minutes)</label>
                <input type="number" className="form-control" value={form.importTimeOffsetMinutes ?? 0} onChange={e => setForm({ ...form, importTimeOffsetMinutes: Number(e.target.value) })} />
                <div className="form-text">Shifts imported punch times (e.g. +360m = +6h Habesha → 24h)</div>
              </div>
              <div className="col-md-5">
                <label className="form-label fw-bold small d-block">Quick Clock Offset Presets</label>
                <div className="d-flex flex-wrap gap-2">
                  <button type="button" className={`btn btn-sm ${Number(form.importTimeOffsetMinutes) === 0 ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setForm({ ...form, importTimeOffsetMinutes: 0 })}>
                    0m (Standard EAT)
                  </button>
                  <button type="button" className={`btn btn-sm ${Number(form.importTimeOffsetMinutes) === 180 ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setForm({ ...form, importTimeOffsetMinutes: 180 })}>
                    +3h (UTC → EAT)
                  </button>
                  <button type="button" className={`btn btn-sm ${Number(form.importTimeOffsetMinutes) === 360 ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setForm({ ...form, importTimeOffsetMinutes: 360 })}>
                    +6h (Ethiopian → 24h)
                  </button>
                </div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Duplicate Punch Filter (Min)</label>
                <input type="number" min="0" className="form-control" value={form.duplicatePunchMinutes ?? 10} onChange={e => setForm({ ...form, duplicatePunchMinutes: Number(e.target.value) })} />
                <div className="form-text">Ignore double-scans within X min</div>
              </div>
            </div>

            <div className="small fw-bold text-uppercase text-muted mb-2">C. Flex-Time &amp; Late Payroll Deduction Policy</div>
            <div className="row g-3 align-items-center">
              <div className="col-md-12">
                <label className="d-flex align-items-center gap-2 small fw-bold" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(form.flexTimeOffsetEnabled)}
                    onChange={e => setForm({ ...form, flexTimeOffsetEnabled: e.target.checked })}
                  />
                  Enable Flex-Time Offset (staying extra minutes past shift end automatically offsets same-day late arrival minutes)
                </label>
              </div>
              <div className="col-md-6">
                <label className="form-label fw-bold small">Late / Early-Leave Salary Deduction Mode</label>
                <select className="form-select" value={form.lateDeductionMode || 'none'} onChange={e => setForm({ ...form, lateDeductionMode: e.target.value })}>
                  <option value="none">No Automatic Late Salary Deduction (Track Only)</option>
                  <option value="per_minute">Deduct Exact Late &amp; Early-Leave Minutes (Hourly Rate)</option>
                  <option value="per_n_lates">Convert Every N Late Days into Day(s) Salary Deduction</option>
                </select>
              </div>
              {form.lateDeductionMode === 'per_n_lates' && (
                <>
                  <div className="col-md-3">
                    <label className="form-label fw-bold small">Every N Late Days</label>
                    <input type="number" min="1" className="form-control" value={form.lateDaysForDeduction ?? 3} onChange={e => setForm({ ...form, lateDaysForDeduction: Number(e.target.value) })} />
                    <div className="form-text">e.g. every 3 late days</div>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-bold small">Deduct (Days Salary)</label>
                    <input type="number" step="0.25" min="0" className="form-control" value={form.lateDeductionDayValue ?? 0.5} onChange={e => setForm({ ...form, lateDeductionDayValue: Number(e.target.value) })} />
                    <div className="form-text">e.g. 0.5 or 1.0 day</div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Section 3: Editable Pension, Working Hours & Overtime Multipliers */}
          <div className="dashboard-card mb-3" style={{ padding: '18px' }}>
            <h5 style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>3. Editable Pension, Allowances, Working Days &amp; Overtime Law Rules</h5>
            <div className="row g-3">
              <div className="col-md-3">
                <label className="form-label fw-bold small">Employee Pension (%)</label>
                <input type="number" step="0.01" className="form-control" value={form.employeePensionRate} onChange={e => setForm({ ...form, employeePensionRate: Number(e.target.value) })} />
                <div className="form-text">Default: 7%</div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Employer Pension (%)</label>
                <input type="number" step="0.01" className="form-control" value={form.employerPensionRate} onChange={e => setForm({ ...form, employerPensionRate: Number(e.target.value) })} />
                <div className="form-text">Default: 11%</div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Pension Base</label>
                <select className="form-select" value={form.pensionBase || 'basic'} onChange={e => setForm({ ...form, pensionBase: e.target.value })}>
                  <option value="basic">Basic Salary (Ethiopian Law)</option>
                  <option value="gross">Gross Salary</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Tax-Free Transport Cap (ETB)</label>
                <input type="number" step="1" className="form-control" value={form.transportTaxFreeCap} onChange={e => setForm({ ...form, transportTaxFreeCap: Number(e.target.value) })} />
              </div>

              <div className="col-md-3">
                <label className="form-label fw-bold small">Working Days / Month</label>
                <input type="number" step="0.5" className="form-control" value={form.workingDaysPerMonth} onChange={e => setForm({ ...form, workingDaysPerMonth: Number(e.target.value) })} />
                <div className="form-text">26 days (208 hrs) or 30 days</div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Working Hours / Day</label>
                <input type="number" step="0.5" className="form-control" value={form.workingHoursPerDay} onChange={e => setForm({ ...form, workingHoursPerDay: Number(e.target.value) })} />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Default Probation (Working Days)</label>
                <input type="number" className="form-control" value={form.probationDays} onChange={e => setForm({ ...form, probationDays: Number(e.target.value) })} />
                <div className="form-text">Proc. 1156/2019: 60 days</div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Monthly Standard Hours</label>
                <input type="text" className="form-control" disabled value={`${Number(form.workingDaysPerMonth || 26) * Number(form.workingHoursPerDay || 8)} hrs / month`} />
                <div className="form-text">Auto: Days × Hours/Day</div>
              </div>

              <div className="col-md-3">
                <label className="form-label fw-bold small">Normal OT Multiplier</label>
                <input type="number" step="0.05" className="form-control" value={form.otNormalRate} onChange={e => setForm({ ...form, otNormalRate: Number(e.target.value) })} />
                <div className="form-text">Art. 68: 1.50×</div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Night OT Multiplier (10PM–6AM)</label>
                <input type="number" step="0.05" className="form-control" value={form.otNightRate} onChange={e => setForm({ ...form, otNightRate: Number(e.target.value) })} />
                <div className="form-text">Art. 68: 1.75×</div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Rest Day OT Multiplier</label>
                <input type="number" step="0.05" className="form-control" value={form.otRestDayRate} onChange={e => setForm({ ...form, otRestDayRate: Number(e.target.value) })} />
                <div className="form-text">Art. 68: 2.00×</div>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-bold small">Public Holiday OT Multiplier</label>
                <input type="number" step="0.05" className="form-control" value={form.otHolidayRate} onChange={e => setForm({ ...form, otHolidayRate: Number(e.target.value) })} />
                <div className="form-text">Art. 68: 2.50×</div>
              </div>
            </div>
          </div>

          {/* Section 4: 100% Editable Progressive Income Tax Brackets */}
          <div className="dashboard-card mb-3" style={{ padding: '18px' }}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
              <div>
                <h5 style={{ fontSize: 14, fontWeight: 800, margin: 0 }}>4. Editable Ethiopian Employment Income Tax Brackets</h5>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Edit any threshold, tax rate %, or deduction — or load an official preset in 1 click.
                </div>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {Object.entries(presets).map(([key, p]) => (
                  <button
                    key={key}
                    type="button"
                    className={`btn btn-sm ${form.taxBracketPreset === key ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => handlePresetChange(key)}
                  >
                    Load {key === 'ethiopia_2025' ? 'July 2025 (Proc. 1395/2025)' : 'Legacy 2016'}
                  </button>
                ))}
                <button type="button" className="btn btn-sm btn-outline-info" onClick={handleAutoDeductions} title="Auto-compute continuous progressive deduction column">
                  <RefreshCw size={13} className="me-1" /> Auto-Calc Deductions
                </button>
                <button type="button" className="btn btn-sm btn-outline-success" onClick={addBracketRow}>
                  <Plus size={13} className="me-1" /> Add Bracket
                </button>
              </div>
            </div>

            <div className="table-responsive mb-3">
              <table className="table table-sm table-bordered align-middle mb-0">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Min Taxable Income (ETB)</th>
                    <th>Max Taxable Income (ETB, empty = ∞)</th>
                    <th>Tax Rate (%)</th>
                    <th>Progressive Deduction (ETB)</th>
                    <th style={{ width: 60, textAlign: 'center' }}>Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {form.taxBrackets.map((b, idx) => (
                    <tr key={idx}>
                      <td><strong>{idx + 1}</strong></td>
                      <td>
                        <input type="number" step="0.01" className="form-control form-control-sm" value={b.min ?? 0} onChange={e => updateBracket(idx, 'min', e.target.value)} />
                      </td>
                      <td>
                        <input type="number" step="0.01" placeholder="No Limit (∞)" className="form-control form-control-sm" value={b.max === null || b.max === undefined ? '' : b.max} onChange={e => updateBracket(idx, 'max', e.target.value)} />
                      </td>
                      <td>
                        <input type="number" step="0.1" className="form-control form-control-sm" value={b.rate ?? 0} onChange={e => updateBracket(idx, 'rate', e.target.value)} />
                      </td>
                      <td>
                        <input type="number" step="0.01" className="form-control form-control-sm" value={b.deduction ?? 0} onChange={e => updateBracket(idx, 'deduction', e.target.value)} />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button type="button" className="btn btn-sm btn-light text-danger" onClick={() => removeBracketRow(idx)}>
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Live Tax Test Calculator */}
            <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--bg-color)', border: '1px solid var(--card-border)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}><Calculator size={15} className="me-1" /> Live Tax Tester:</div>
              <input
                type="number"
                className="form-control form-control-sm"
                style={{ width: 160 }}
                value={testIncome}
                onChange={e => setTestIncome(e.target.value)}
                placeholder="Taxable ETB"
              />
              <button type="button" className="btn btn-sm btn-primary" onClick={handleTestTax}>Calculate Tax</button>
              {testResult && (
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0e7490' }}>
                  Taxable ETB {Number(testResult.taxableIncome).toLocaleString()} → Income Tax: <strong>ETB {Number(testResult.incomeTax).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
                </div>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Settings;
