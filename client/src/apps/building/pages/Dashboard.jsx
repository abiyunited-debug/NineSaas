import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { 
    Building2, Home, Users, FileText, CheckCircle2, AlertTriangle, 
    Clock, DollarSign, RefreshCw, ArrowUpRight, TrendingUp, Maximize2, Zap,
    Calendar, Bell, ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import API_URL from '../config';

const Dashboard = ({ user }) => {
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [invoiceViewTab, setInvoiceViewTab] = useState('upcoming');

    const fetchDashboard = async () => {
        setLoading(true);
        setError(null);
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${API_URL}/dashboard`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setData(res.data);
            // Default to 'upcoming' if there are invoices due soon, else 'recent'
            if (res.data?.upcomingDueInvoices?.length > 0) {
                setInvoiceViewTab('upcoming');
            } else {
                setInvoiceViewTab('recent');
            }
        } catch (err) {
            console.error('Failed to load dashboard:', err);
            setError('Could not load building metrics');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDashboard();
    }, []);

    const m = data?.metrics || {
        totalBuildings: 0,
        totalUnits: 0,
        occupiedUnits: 0,
        availableUnits: 0,
        occupancyRate: 0,
        totalTenants: 0,
        activeContracts: 0,
        expiringSoon: 0,
        totalInvoiced: 0,
        totalCollected: 0,
        totalPending: 0,
        unpaidUtilities: 0,
        nextPayment: null,
        nextDueDate: null,
        dueSoonCount: 0,
        overdueCount: 0,
        dueSoonAmount: 0,
        systemStatus: 'Online'
    };

    const recentInvoices = data?.recentInvoices || [];
    const expiringContracts = data?.expiringContracts || [];
    const upcomingDueInvoices = data?.upcomingDueInvoices || [];

    const displayedInvoices = invoiceViewTab === 'upcoming' 
        ? (upcomingDueInvoices.length > 0 ? upcomingDueInvoices : recentInvoices)
        : recentInvoices;

    return (
        <div className="container-fluid p-4" style={{ maxWidth: '1440px' }}>
            {/* Header */}
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                <div>
                    <h2 className="fw-800 mb-1 d-flex align-items-center gap-2">
                        <Building2 className="text-primary" size={28} />
                        Nine PMG Dashboard
                    </h2>
                    <p className="text-muted small mb-0">Overview of property portfolio, tenant occupancy, and rental revenues.</p>
                </div>
                <div className="d-flex align-items-center gap-2">
                    <button onClick={fetchDashboard} disabled={loading} className="btn-modern btn-secondary">
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh Metrics
                    </button>
                    <button onClick={() => navigate('/invoices')} className="btn-modern btn-primary">
                        <FileText size={15} /> Billing Hub
                    </button>
                </div>
            </div>

            {error && (
                <div className="alert alert-danger border-0 shadow-sm d-flex align-items-center gap-2 mb-4" style={{ borderRadius: '12px' }}>
                    <AlertTriangle size={18} />
                    <div>{error}</div>
                </div>
            )}

            {/* Next Payment Due Alert Banner */}
            {(m.dueSoonCount > 0 || m.overdueCount > 0) && (
                <div 
                    className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 p-3 mb-4 rounded-3 shadow-sm"
                    style={{ 
                        background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', 
                        border: '1px solid #fde68a',
                        borderLeft: '5px solid #f59e0b'
                    }}
                >
                    <div className="d-flex align-items-center gap-3">
                        <div className="p-2 rounded-circle" style={{ background: '#fef3c7', color: '#b45309' }}>
                            <Bell size={24} />
                        </div>
                        <div>
                            <div className="fw-bold text-dark fs-6 d-flex align-items-center gap-2">
                                <span>⚠️ Payment Due Date Alert: {m.dueSoonCount} Invoice{m.dueSoonCount > 1 ? 's' : ''} Due Within 15 Days {m.overdueCount > 0 ? `(${m.overdueCount} Overdue)` : ''}!</span>
                            </div>
                            <div className="small text-muted">
                                {m.nextPayment?.dueDate ? (
                                    <span>Next scheduled payment due: <strong>{new Date(m.nextPayment.dueDate).toLocaleDateString()}</strong> ({m.nextPayment.daysUntilDue < 0 ? `${Math.abs(m.nextPayment.daysUntilDue)}d Overdue!` : m.nextPayment.daysUntilDue === 0 ? 'Due Today!' : `${m.nextPayment.daysUntilDue} days remaining`}) for <strong>{m.nextPayment.tenantName}</strong> (ETB {Number(m.nextPayment.total).toLocaleString()}).</span>
                                ) : (
                                    <span>Follow up with tenants for timely collection.</span>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                        <button 
                            className="btn btn-sm btn-warning d-flex align-items-center gap-1.5 fw-bold text-dark shadow-sm"
                            style={{ borderRadius: '8px', padding: '7px 15px', background: '#f59e0b', border: 'none' }}
                            onClick={() => navigate('/invoices')}
                        >
                            Open Invoices <ArrowRight size={15} />
                        </button>
                    </div>
                </div>
            )}

            {/* Top Row: Primary Portfolio KPIs */}
            <div className="row g-3 mb-4">
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #3b82f6' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">Properties</span>
                            <div className="p-2.5 rounded-3" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                <Building2 size={22} />
                            </div>
                        </div>
                        <div className="h3 fw-800 text-dark mb-1">{m.totalBuildings} <span className="fs-6 text-muted fw-normal">Buildings</span></div>
                        <div className="small text-muted">{m.totalUnits} total rentable spaces</div>
                    </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #10b981' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">Occupancy Rate</span>
                            <div className="p-2.5 rounded-3" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                <TrendingUp size={22} />
                            </div>
                        </div>
                        <div className="h3 fw-800 text-success mb-1">{m.occupancyRate}%</div>
                        <div className="small text-muted">{m.occupiedUnits} occupied / {m.availableUnits} available</div>
                        <div className="progress mt-2" style={{ height: '6px' }}>
                            <div className="progress-bar bg-success" style={{ width: `${m.occupancyRate}%` }}></div>
                        </div>
                    </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #8b5cf6' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">Active Leases</span>
                            <div className="p-2.5 rounded-3" style={{ background: '#f5f3ff', color: '#8b5cf6' }}>
                                <Users size={22} />
                            </div>
                        </div>
                        <div className="h3 fw-800 text-purple mb-1">{m.activeContracts}</div>
                        <div className="small text-muted">{m.totalTenants} corporate tenants</div>
                    </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #ef4444' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">Expiring in 30 Days</span>
                            <div className="p-2.5 rounded-3" style={{ background: '#fef2f2', color: '#ef4444' }}>
                                <Clock size={22} />
                            </div>
                        </div>
                        <div className="h3 fw-800 text-danger mb-1">{m.expiringSoon}</div>
                        <div className="small text-danger fw-semibold">Action required for renewals</div>
                    </div>
                </div>
            </div>

            {/* Second Row: Financial Overview KPIs + Next Payment Due Date */}
            <div className="row g-3 mb-4">
                <div className="col-sm-6 col-xl-3">
                    <div className="card border-0 shadow-sm p-4 h-100" style={{ borderRadius: '16px', background: 'linear-gradient(135deg, #eff6ff 0%, #ffffff 100%)', borderLeft: '4px solid #3b82f6' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="small text-muted text-uppercase fw-bold">Total Invoiced</span>
                            <div className="p-2 rounded-3" style={{ background: '#dbeafe', color: '#2563eb' }}>
                                <FileText size={18} />
                            </div>
                        </div>
                        <div className="h4 fw-900 text-primary mt-1 mb-1">ETB {Number(m.totalInvoiced).toLocaleString()}</div>
                        <div className="small text-muted">Cumulative rent billing</div>
                    </div>
                </div>

                <div className="col-sm-6 col-xl-3">
                    <div className="card border-0 shadow-sm p-4 h-100" style={{ borderRadius: '16px', background: 'linear-gradient(135deg, #ecfdf5 0%, #ffffff 100%)', borderLeft: '4px solid #10b981' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="small text-muted text-uppercase fw-bold">Rent Collected</span>
                            <div className="p-2 rounded-3" style={{ background: '#d1fae5', color: '#059669' }}>
                                <CheckCircle2 size={18} />
                            </div>
                        </div>
                        <div className="h4 fw-900 text-success mt-1 mb-1">ETB {Number(m.totalCollected).toLocaleString()}</div>
                        <div className="small text-muted">Paid revenue received</div>
                    </div>
                </div>

                <div className="col-sm-6 col-xl-3">
                    <div className="card border-0 shadow-sm p-4 h-100" style={{ borderRadius: '16px', background: 'linear-gradient(135deg, #fef2f2 0%, #ffffff 100%)', borderLeft: '4px solid #ef4444' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="small text-muted text-uppercase fw-bold">Outstanding Rent</span>
                            <div className="p-2 rounded-3" style={{ background: '#fee2e2', color: '#dc2626' }}>
                                <DollarSign size={18} />
                            </div>
                        </div>
                        <div className="h4 fw-900 text-danger mt-1 mb-1">ETB {Number(m.totalPending).toLocaleString()}</div>
                        <div className="small text-muted">Uncollected tenant arrears</div>
                    </div>
                </div>

                {/* Next Payment Due Date Spotlight Card */}
                <div className="col-sm-6 col-xl-3">
                    <div 
                        className="card border-0 shadow-sm p-4 h-100" 
                        style={{ 
                            borderRadius: '16px', 
                            background: m.nextPayment?.daysUntilDue < 0 
                                ? 'linear-gradient(135deg, #fff1f2 0%, #ffffff 100%)' 
                                : 'linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)', 
                            borderLeft: m.nextPayment?.daysUntilDue < 0 ? '4px solid #ef4444' : '4px solid #f59e0b',
                            cursor: 'pointer'
                        }}
                        onClick={() => navigate('/invoices')}
                        title="Click to view due invoices in Billing Hub"
                    >
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="small text-muted text-uppercase fw-bold">Next Payment Due</span>
                            <div className="p-2 rounded-3" style={{ 
                                background: m.nextPayment?.daysUntilDue < 0 ? '#fee2e2' : '#fef3c7', 
                                color: m.nextPayment?.daysUntilDue < 0 ? '#dc2626' : '#d97706' 
                            }}>
                                <Calendar size={18} />
                            </div>
                        </div>

                        {m.nextPayment ? (
                            <div>
                                <div className="d-flex align-items-baseline gap-2 mt-1 mb-1 flex-wrap">
                                    <span className="h4 fw-900 text-dark mb-0">
                                        {m.nextPayment.dueDate ? new Date(m.nextPayment.dueDate).toLocaleDateString() : '—'}
                                    </span>
                                    {m.nextPayment.daysUntilDue !== null && (
                                        m.nextPayment.daysUntilDue < 0 ? (
                                            <span className="badge bg-danger text-white px-2 py-0.5 fw-bold small">
                                                ⛔ {Math.abs(m.nextPayment.daysUntilDue)}d Overdue
                                            </span>
                                        ) : m.nextPayment.daysUntilDue === 0 ? (
                                            <span className="badge bg-warning text-dark px-2 py-0.5 fw-bold small">
                                                🚨 Due Today
                                            </span>
                                        ) : m.nextPayment.daysUntilDue <= 15 ? (
                                            <span className="badge bg-warning-subtle text-warning border border-warning px-2 py-0.5 fw-bold small">
                                                ⏳ {m.nextPayment.daysUntilDue}d left
                                            </span>
                                        ) : (
                                            <span className="badge bg-light text-secondary border px-2 py-0.5 small">
                                                {m.nextPayment.daysUntilDue}d left
                                            </span>
                                        )
                                    )}
                                </div>
                                <div className="small text-truncate text-muted">
                                    <strong>ETB {Number(m.nextPayment.total).toLocaleString()}</strong> • {m.nextPayment.tenantName}
                                </div>
                            </div>
                        ) : (
                            <div>
                                <div className="h5 fw-800 text-success mt-1 mb-1">All Settled ✓</div>
                                <div className="small text-muted">No pending due dates</div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Third Row: Tables & Quick Links */}
            <div className="row g-4">
                {/* Expiring Leases Alert Table */}
                <div className="col-lg-6">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '16px' }}>
                        <div className="card-header bg-white border-0 pt-4 px-4 pb-2 d-flex justify-content-between align-items-center">
                            <h5 className="fw-800 mb-0 d-flex align-items-center gap-2">
                                <Clock size={18} className="text-danger" />
                                Leases Expiring Soon
                            </h5>
                            <button onClick={() => navigate('/contracts')} className="btn btn-sm btn-link text-primary fw-bold text-decoration-none">
                                View Contracts →
                            </button>
                        </div>
                        <div className="card-body p-4 pt-2">
                            <div className="table-responsive">
                                <table className="table table-hover align-middle mb-0">
                                    <thead>
                                        <tr className="text-muted small text-uppercase">
                                            <th>Tenant</th>
                                            <th>Space</th>
                                            <th>End Date</th>
                                            <th>Term</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {expiringContracts.length > 0 ? expiringContracts.map(c => (
                                            <tr key={c.id}>
                                                <td className="fw-bold text-dark">
                                                    <div>{c.tenantName}</div>
                                                    <small className="text-muted">{c.tenantPhone}</small>
                                                </td>
                                                <td>
                                                    <div className="fw-semibold text-dark">{c.unitName}</div>
                                                    <small className="text-muted">{c.buildingName}</small>
                                                </td>
                                                <td className="small text-muted">{new Date(c.endDate).toLocaleDateString()}</td>
                                                <td>
                                                    <span className="badge bg-danger-subtle text-danger border px-2 py-1">
                                                        ⚠️ {c.daysRemaining} days left
                                                    </span>
                                                </td>
                                            </tr>
                                        )) : (
                                            <tr>
                                                <td colSpan="4" className="text-center py-4 text-muted small">
                                                    No contracts expiring within the next 30 days.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Invoices with Due Date & Countdown */}
                <div className="col-lg-6">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '16px' }}>
                        <div className="card-header bg-white border-0 pt-4 px-4 pb-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <div className="d-flex align-items-center gap-2">
                                <FileText size={18} className="text-primary" />
                                <div className="btn-group btn-group-sm" role="group">
                                    <button 
                                        type="button" 
                                        className={`btn fw-bold ${invoiceViewTab === 'upcoming' ? 'btn-primary' : 'btn-outline-secondary'}`}
                                        style={{ borderRadius: '8px 0 0 8px' }}
                                        onClick={() => setInvoiceViewTab('upcoming')}
                                    >
                                        Due Soon ({upcomingDueInvoices.length})
                                    </button>
                                    <button 
                                        type="button" 
                                        className={`btn fw-bold ${invoiceViewTab === 'recent' ? 'btn-primary' : 'btn-outline-secondary'}`}
                                        style={{ borderRadius: '0 8px 8px 0' }}
                                        onClick={() => setInvoiceViewTab('recent')}
                                    >
                                        Recent Invoices
                                    </button>
                                </div>
                            </div>
                            <button onClick={() => navigate('/invoices')} className="btn btn-sm btn-link text-primary fw-bold text-decoration-none">
                                View All Invoices →
                            </button>
                        </div>
                        <div className="card-body p-4 pt-2">
                            <div className="table-responsive">
                                <table className="table table-hover align-middle mb-0">
                                    <thead>
                                        <tr className="text-muted small text-uppercase">
                                            <th>Invoice #</th>
                                            <th>Tenant</th>
                                            <th>Due Date</th>
                                            <th>Due In</th>
                                            <th>Total (ETB)</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {displayedInvoices.length > 0 ? displayedInvoices.map(inv => (
                                            <tr 
                                                key={inv.id} 
                                                style={{ cursor: 'pointer' }}
                                                onClick={() => navigate('/invoices')}
                                                title="Click to view in Billing Hub"
                                            >
                                                <td className="fw-bold font-monospace text-primary">{inv.invoiceNumber}</td>
                                                <td className="fw-bold text-dark">
                                                    <div>{inv.tenantName}</div>
                                                    <small className="text-muted">{inv.unitName} • {inv.buildingName}</small>
                                                </td>
                                                <td className="small">
                                                    {inv.dueDate ? (
                                                        <span className="fw-semibold text-dark">{new Date(inv.dueDate).toLocaleDateString()}</span>
                                                    ) : (
                                                        <span className="text-muted">—</span>
                                                    )}
                                                </td>
                                                <td>
                                                    {inv.status === 'Cancelled' ? (
                                                        <span className="badge bg-secondary-subtle text-secondary border px-2 py-0.5">
                                                            Cancelled
                                                        </span>
                                                    ) : inv.daysUntilDue !== null && inv.daysUntilDue !== undefined ? (
                                                        inv.daysUntilDue < 0 ? (
                                                            <span className="badge bg-danger text-white px-2 py-0.5 fw-bold">
                                                                ⛔ {Math.abs(inv.daysUntilDue)}d Overdue
                                                            </span>
                                                        ) : inv.daysUntilDue === 0 ? (
                                                            <span className="badge bg-warning text-dark px-2 py-0.5 fw-bold">
                                                                🚨 Today
                                                            </span>
                                                        ) : inv.daysUntilDue <= 15 ? (
                                                            <span className="badge bg-warning-subtle text-warning border border-warning px-2 py-0.5 fw-bold">
                                                                ⏳ {inv.daysUntilDue}d left
                                                            </span>
                                                        ) : (
                                                            <span className="badge bg-light text-secondary border px-2 py-0.5">
                                                                {inv.daysUntilDue}d left
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span className="text-muted small">—</span>
                                                    )}
                                                </td>
                                                <td className="fw-bold text-dark">ETB {Number(inv.total).toLocaleString()}</td>
                                                <td>
                                                    <span className={`badge ${inv.status === 'Paid' ? 'bg-success' : 'bg-danger'} px-2 py-0.5`}>
                                                        {inv.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        )) : (
                                            <tr>
                                                <td colSpan="6" className="text-center py-4 text-muted small">
                                                    {invoiceViewTab === 'upcoming' ? 'No invoices due within the next 15 days.' : 'No invoices issued yet.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
