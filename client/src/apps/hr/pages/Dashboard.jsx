import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Users, UserCheck, Clock, CalendarClock, Wallet, AlertTriangle,
  Calendar, ArrowRight, Building2
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell
} from 'recharts';
import API_URL from '../config';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const PIE_COLORS = ['#62c9d5', '#1a3a3f', '#0284c7', '#0f766e', '#f59e0b', '#6366f1'];

const Dashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API_URL}/dashboard`)
      .then(res => setData(res.data))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '60vh' }}>
        <div className="spinner-border text-primary" />
      </div>
    );
  }

  const m = data?.metrics || {};
  const fmt = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="page-relative-root">
      <div className="content-card" style={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}>
        {/* Header */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 className="page-title mb-0" style={{ fontWeight: 800, fontSize: '1.4rem' }}>HR &amp; Payroll Dashboard</h2>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Today: <strong>{data?.today}</strong> &nbsp;•&nbsp; 🇪🇹 {formatEthiopianDate(new Date())}
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn-modern btn-primary" onClick={() => navigate('/attendance')}>
              <Clock size={14} /> Daily Attendance
            </button>
            <button type="button" className="btn-modern btn-secondary" onClick={() => navigate('/payroll')}>
              <Wallet size={14} /> Run Payroll
            </button>
          </div>
        </div>

        {/* KPI Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '20px' }}>
          <div className="dashboard-card" style={{ padding: '18px', borderTop: '3px solid var(--odoo-primary)', cursor: 'pointer' }} onClick={() => navigate('/employees')}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Active Employees</span>
              <Users size={18} color="var(--odoo-primary-dk)" />
            </div>
            <div style={{ fontSize: 28, fontWeight: 800 }}>{m.activeEmployees || 0}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{m.onProbation || 0} on probation • {m.totalEmployees || 0} total</div>
          </div>

          <div className="dashboard-card" style={{ padding: '18px', borderTop: '3px solid #16a34a', cursor: 'pointer' }} onClick={() => navigate('/attendance')}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Present Today</span>
              <UserCheck size={18} color="#16a34a" />
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#16a34a' }}>{m.presentToday || 0}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{m.lateToday || 0} late • {m.absentToday || 0} absent logged</div>
          </div>

          <div className="dashboard-card" style={{ padding: '18px', borderTop: '3px solid #f59e0b', cursor: 'pointer' }} onClick={() => navigate('/leave')}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Leave Requests</span>
              <CalendarClock size={18} color="#d97706" />
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#d97706' }}>{m.pendingLeaves || 0}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Pending approval • {m.onLeaveToday || 0} on leave today</div>
          </div>

          <div className="dashboard-card" style={{ padding: '18px', borderTop: '3px solid #0284c7', cursor: 'pointer' }} onClick={() => navigate('/payroll')}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Monthly Basic Payroll</span>
              <Wallet size={18} color="#0284c7" />
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#0284c7' }}>ETB {fmt(m.monthlyBasicPayroll)}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Active staff base salary commitment</div>
          </div>
        </div>

        {/* Charts Row */}
        <div className="row g-3 mb-3">
          <div className="col-lg-7">
            <div className="dashboard-card" style={{ padding: '18px', height: '100%' }}>
              <h5 style={{ fontSize: 14, fontWeight: 800, marginBottom: 14 }}>Monthly Payroll Trend (Gross vs Net Pay — ETB)</h5>
              {(data?.payrollTrend || []).length === 0 ? (
                <div className="text-center py-5 text-muted" style={{ fontSize: 13 }}>
                  No payroll runs generated yet. Go to <strong>Payroll</strong> to generate your first monthly run.
                </div>
              ) : (
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer>
                    <BarChart data={data.payrollTrend}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="month" fontSize={11} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="totalGross" name="Gross Pay" fill="#62c9d5" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="totalNetPay" name="Net Pay" fill="#1a3a3f" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="col-lg-5">
            <div className="dashboard-card" style={{ padding: '18px', height: '100%' }}>
              <h5 style={{ fontSize: 14, fontWeight: 800, marginBottom: 14 }}>Staff by Department</h5>
              {(data?.deptBreakdown || []).length === 0 ? (
                <div className="text-center py-5 text-muted" style={{ fontSize: 13 }}>
                  Add employees to see department distribution.
                </div>
              ) : (
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={data.deptBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label>
                        {data.deptBreakdown.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Row: Recent Leaves + Upcoming Ethiopian Holidays */}
        <div className="row g-3">
          <div className="col-lg-7">
            <div className="dashboard-card" style={{ padding: '18px' }}>
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h5 style={{ fontSize: 14, fontWeight: 800, margin: 0 }}>Recent Leave Requests</h5>
                <button type="button" className="btn btn-sm btn-link text-decoration-none fw-bold" onClick={() => navigate('/leave')}>
                  View All <ArrowRight size={13} />
                </button>
              </div>
              {(data?.recentLeaves || []).length === 0 ? (
                <div className="text-muted text-center py-4" style={{ fontSize: 13 }}>No leave requests recorded yet.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Leave Type</th>
                        <th>Dates</th>
                        <th>Days</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentLeaves.map(l => (
                        <tr key={l.id}>
                          <td><strong>{l.employeeName}</strong> <span className="text-muted" style={{ fontSize: 11 }}>({l.employeeCode})</span></td>
                          <td>{l.leaveTypeName}</td>
                          <td style={{ fontSize: 12 }}>{String(l.startDate).slice(0, 10)} → {String(l.endDate).slice(0, 10)}</td>
                          <td><strong>{l.workingDays}</strong></td>
                          <td>
                            <span className={`badge ${l.status === 'Approved' ? 'bg-success' : l.status === 'Pending' ? 'bg-warning text-dark' : 'bg-danger'}`}>
                              {l.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="col-lg-5">
            <div className="dashboard-card" style={{ padding: '18px' }}>
              <h5 style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>
                <Calendar size={15} className="me-1" /> Upcoming Ethiopian Public Holidays
              </h5>
              {(data?.upcomingHolidays || []).length === 0 ? (
                <div className="text-muted text-center py-4" style={{ fontSize: 13 }}>No upcoming holidays configured.</div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {data.upcomingHolidays.map(h => {
                    const iso = String(h.holidayDate).slice(0, 10);
                    return (
                      <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', borderRadius: 10, background: 'var(--bg-color)', border: '1px solid var(--card-border)' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{h.name}</div>
                          {h.nameAm && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{h.nameAm}</div>}
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 700, fontSize: 12 }}>{iso}</div>
                          <div style={{ fontSize: 10.5, color: '#0e7490', fontWeight: 700 }}>🇪🇹 {formatEthiopianDate(iso)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
