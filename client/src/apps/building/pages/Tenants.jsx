import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
    Users, Plus, Edit2, Trash2, Phone, Mail, FileText, CheckCircle, 
    AlertTriangle, Search, RefreshCw, Eye, Building2, Briefcase, Hash,
    X, Printer
} from 'lucide-react';
import API_URL from '../config';
import { printElement } from '../utils/printUtils';

const Tenants = ({ user }) => {
    const [tenants, setTenants] = useState([]);
    const [loading, setLoading] = useState(true);
    const [msg, setMsg] = useState({ text: '', type: '' });
    const [search, setSearch] = useState('');

    // Modal States
    const [showModal, setShowModal] = useState(false);
    const EMPTY_TENANT_FORM = {
        id: null,
        companyName: '',
        companyNameAm: '',
        tin: '',
        contactName: '',
        contactNameAm: '',
        contactPhone: '',
        secondContactName: '',
        secondPhone: '',
        addressEn: '',
        addressAm: '',
        email: '',
        natureOfWork: '',
        repNameAm: '',
        repPoaNo: '',
        repPoaDate: '',
        repAddressAm: ''
    };
    const [formData, setFormData] = useState({ ...EMPTY_TENANT_FORM });

    const [selectedTenant, setSelectedTenant] = useState(null);
    const [showDetailsModal, setShowDetailsModal] = useState(false);

    // DataTables Refs
    const tenantsTableRef = useRef(null);
    const dtTenantsRef = useRef(null);
    const tenantsRef = useRef(tenants);
    tenantsRef.current = tenants;

    const showNotification = (text, type = 'success') => {
        setMsg({ text, type });
        setTimeout(() => setMsg({ text: '', type: '' }), 4000);
    };

    const fetchTenants = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API_URL}/tenants`);
            setTenants(res.data);
        } catch (err) {
            console.error('Failed to load tenants:', err);
            showNotification('Error loading tenants list', 'danger');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTenants();
    }, []);

    const handleSave = async (e) => {
        e.preventDefault();
        try {
            if (formData.id) {
                await axios.put(`${API_URL}/tenants/${formData.id}`, formData);
                showNotification('Tenant profile updated successfully');
            } else {
                await axios.post(`${API_URL}/tenants`, formData);
                showNotification('Tenant registered successfully');
            }
            setShowModal(false);
            setFormData({ ...EMPTY_TENANT_FORM });
            fetchTenants();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to save tenant', 'danger');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this tenant?')) return;
        try {
            await axios.delete(`${API_URL}/tenants/${id}`);
            showNotification('Tenant deleted successfully');
            fetchTenants();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to delete tenant', 'danger');
        }
    };

    const handleViewDetails = async (t) => {
        try {
            const res = await axios.get(`${API_URL}/tenants/${t.id}`);
            setSelectedTenant(res.data);
            setShowDetailsModal(true);
        } catch (err) {
            setSelectedTenant(t);
            setShowDetailsModal(true);
        }
    };

    // DataTable for Tenants Directory
    useEffect(() => {
        if (loading) return;
        const timer = setTimeout(() => {
            if (tenantsTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(tenantsTableRef.current)) {
                    try { window.$(tenantsTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtTenantsRef.current = window.$(tenantsTableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 10,
                    order: [[0, 'asc']],
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Tenants_Directory', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Tenants_Directory', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Tenants_Directory', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No tenants registered yet.' },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function(i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    },
                    rowCallback: (row) => {
                        window.$(row).css('cursor', 'pointer').off('click').on('click', function(e) {
                            if (window.$(e.target).closest('button, a, input, select').length) return;
                            const tId = window.$(this).attr('data-id');
                            const tenant = tenantsRef.current.find(item => String(item.id) === String(tId));
                            if (tenant) {
                                handleViewDetails(tenant);
                            }
                        });
                        window.$(row).off('mouseenter mouseleave')
                            .on('mouseenter', function() { window.$(this).css('background', 'rgba(59, 130, 246, 0.05)'); })
                            .on('mouseleave', function() { window.$(this).css('background', 'transparent'); });
                    }
                });
            }
        }, 150);
        return () => {
            clearTimeout(timer);
            if (dtTenantsRef.current) {
                try { dtTenantsRef.current.destroy(false); dtTenantsRef.current = null; } catch(e){}
            }
        };
    }, [tenants, loading]);

    const totalActiveLeases = tenants.reduce((acc, t) => acc + (parseInt(t.activeContracts) || 0), 0);

    return (
        <div className="container-fluid p-4" style={{ maxWidth: '1440px' }}>
            {/* Header */}
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                <div>
                    <h2 className="fw-800 mb-1 d-flex align-items-center gap-2">
                        <Users className="text-primary" size={28} />
                        Tenants Directory
                    </h2>
                    <p className="text-muted small mb-0">Manage corporate tenants, client profiles, lease histories, and emergency contacts.</p>
                </div>
                <div className="d-flex align-items-center gap-2">
                    <button onClick={fetchTenants} className="btn-modern btn-secondary">
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                    <button 
                        className="btn-modern btn-primary" 
                        onClick={() => {
                            setFormData({ ...EMPTY_TENANT_FORM });
                            setShowModal(true);
                        }}
                    >
                        <Plus size={16} /> Register Tenant
                    </button>
                </div>
            </div>

            {/* Notification alert */}
            {msg.text && (
                <div className={`alert alert-${msg.type} border-0 shadow-sm d-flex align-items-center gap-2 mb-4`} style={{ borderRadius: '12px' }}>
                    {msg.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    <div style={{ flex: 1 }}>{msg.text}</div>
                </div>
            )}

            {/* Metric KPI Cards */}
            <div className="row g-3 mb-4">
                <div className="col-sm-6 col-lg-4">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #3b82f6' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Total Tenants Registered</div>
                                <div className="h3 fw-800 text-dark mb-0 mt-1">{tenants.length}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                <Briefcase size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-4">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #10b981' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Active Tenant Leases</div>
                                <div className="h3 fw-800 text-success mb-0 mt-1">{totalActiveLeases}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                <FileText size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-4">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #f59e0b' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">TIN Registered %</div>
                                <div className="h3 fw-800 text-warning mb-0 mt-1">
                                    {tenants.length > 0 ? Math.round((tenants.filter(t => t.tin).length / tenants.length) * 100) : 0}%
                                </div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#fffbeb', color: '#f59e0b' }}>
                                <Hash size={24} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                <div className="card-body p-4">
                    <div key={`tenants-dt-${tenants.length}`} className="table-responsive">
                        <table ref={tenantsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                            <thead>
                                <tr className="text-muted small text-uppercase">
                                    <th>Company / Tenant Name</th>
                                    <th>TIN Number</th>
                                    <th>Primary Contact</th>
                                    <th>Phone Number</th>
                                    <th>Secondary Contact</th>
                                    <th>Active Contracts</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tenants.map(t => (
                                    <tr 
                                        key={t.id} 
                                        data-id={t.id}
                                        style={{ cursor: 'pointer' }}
                                        onClick={() => handleViewDetails(t)}
                                        title="Click to view details, edit, or delete"
                                    >
                                        <td className="fw-bold text-dark">
                                            <div className="d-flex align-items-center gap-2">
                                                <div className="p-2 rounded-circle bg-light text-primary">
                                                    <Briefcase size={14} />
                                                </div>
                                                <div>
                                                    <div>{t.companyName}</div>
                                                    {t.companyNameAm && (
                                                        <div className="small text-primary fw-semibold">{t.companyNameAm}</div>
                                                    )}
                                                    {t.leasedUnits > 0 && (
                                                        <small className="text-success fw-normal">● Leased Spaces ({t.leasedUnits})</small>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="font-monospace text-muted">{t.tin || '—'}</td>
                                        <td className="fw-semibold text-dark">
                                            <div>{t.contactName}</div>
                                            {t.contactNameAm && (
                                                <small className="text-secondary fw-normal">{t.contactNameAm}</small>
                                            )}
                                        </td>
                                        <td>
                                            <span className="text-primary font-monospace small">
                                                <Phone size={12} className="inline me-1" />{t.contactPhone}
                                            </span>
                                        </td>
                                        <td className="small text-muted">
                                            {t.secondContactName ? (
                                                <div>
                                                    <div>{t.secondContactName}</div>
                                                    <div className="text-muted font-monospace">{t.secondPhone || ''}</div>
                                                </div>
                                            ) : '—'}
                                        </td>
                                        <td>
                                            <span className={`badge ${parseInt(t.activeContracts) > 0 ? 'bg-success-subtle text-success border' : 'bg-light text-muted border'} px-2.5 py-1`}>
                                                {t.activeContracts || 0} Active
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Modal: Add/Edit Tenant */}
            {showModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '720px', maxHeight: '92vh', overflowY: 'auto' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">{formData.id ? 'Edit Tenant Profile (English & Amharic)' : 'Register New Tenant (English & Amharic)'}</h5>
                            <button className="close-btn-premium" onClick={() => setShowModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSave} className="modern-form p-4">
                            <div className="row g-3">
                                <div className="col-12">
                                    <div className="fw-bold text-primary small text-uppercase">1. Company / Tenant Identity (የድርጅቱ / የተከራይ መረጃ)</div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Company / Tenant Name (English) *</label>
                                        <input className="modern-input" value={formData.companyName} onChange={e => setFormData({ ...formData, companyName: e.target.value })} required placeholder="e.g. Habesha Steel Mills Plc" />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">🇪🇹 የድርጅቱ / የተከራይ ስም (Amharic Name)</label>
                                        <input className="modern-input" value={formData.companyNameAm || ''} onChange={e => setFormData({ ...formData, companyNameAm: e.target.value })} placeholder="ምሳሌ፡ ሐበሻ ስቲል ሚልስ ኃ/የተ/የግ/ማህበር" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">TIN Number</label>
                                        <input className="modern-input" value={formData.tin || ''} onChange={e => setFormData({ ...formData, tin: e.target.value })} placeholder="e.g. 0012345678" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">Email Address</label>
                                        <input type="email" className="modern-input" value={formData.email || ''} onChange={e => setFormData({ ...formData, email: e.target.value })} placeholder="e.g. info@company.com" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">Nature of Work / የሥራ ዘርፍ</label>
                                        <input className="modern-input" value={formData.natureOfWork || ''} onChange={e => setFormData({ ...formData, natureOfWork: e.target.value })} placeholder="e.g. Manufacturing / Consultancy" />
                                    </div>
                                </div>

                                <div className="col-12 mt-2">
                                    <div className="border-top pt-2 fw-bold text-primary small text-uppercase">2. General Manager & Address (ዋና ሥራ አስኪያጅ እና አድራሻ)</div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">General Manager / Contact (English) *</label>
                                        <input className="modern-input" value={formData.contactName} onChange={e => setFormData({ ...formData, contactName: e.target.value })} required placeholder="e.g. Ato Nebiyu Krishina" />
                                    </div>
                                </div>
                                <div className="col-md-5">
                                    <div className="form-group">
                                        <label className="form-label">🇪🇹 የዋና ሥራ አስኪያጅ ስም (Amharic GM Name)</label>
                                        <input className="modern-input" value={formData.contactNameAm || ''} onChange={e => setFormData({ ...formData, contactNameAm: e.target.value })} placeholder="ምሳሌ፡ አቶ በለጠ ብርሃኑ እድሪስ" />
                                    </div>
                                </div>
                                <div className="col-md-3">
                                    <div className="form-group">
                                        <label className="form-label">Phone Number *</label>
                                        <input className="modern-input" value={formData.contactPhone} onChange={e => setFormData({ ...formData, contactPhone: e.target.value })} required placeholder="e.g. 0911-210725" />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Address in English (for English Lease Contract)</label>
                                        <input className="modern-input" value={formData.addressEn || ''} onChange={e => setFormData({ ...formData, addressEn: e.target.value })} placeholder="e.g. Addis Ababa, Arada Sub City, Kebele 09, House No 979" />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">🇪🇹 አድራሻ በአማርኛ (ለአማርኛ የቤት ኪራይ ውል)</label>
                                        <input className="modern-input" value={formData.addressAm || ''} onChange={e => setFormData({ ...formData, addressAm: e.target.value })} placeholder="ምሳሌ፡ አዲስ አበባ ቂርቆስ ክ/ከተማ ወረዳ 03 የቤት ቁጥር አዲስ" />
                                    </div>
                                </div>

                                <div className="col-12 mt-2">
                                    <div className="border-top pt-2 fw-bold text-muted small text-uppercase">3. Secondary Contact / Power of Attorney Representative (ወኪል / ተወካይ ካለ)</div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">Representative / 2nd Contact (English)</label>
                                        <input className="modern-input" value={formData.secondContactName || ''} onChange={e => setFormData({ ...formData, secondContactName: e.target.value })} placeholder="e.g. W/ro Meselu Ayele" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">🇪🇹 የተከራይ ወኪል ስም (Amharic Rep Name)</label>
                                        <input className="modern-input" value={formData.repNameAm || ''} onChange={e => setFormData({ ...formData, repNameAm: e.target.value })} placeholder="ምሳሌ፡ ወ/ሮ መሰሉ አየለ መኮንን" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">Representative / 2nd Phone</label>
                                        <input className="modern-input" value={formData.secondPhone || ''} onChange={e => setFormData({ ...formData, secondPhone: e.target.value })} placeholder="e.g. 0932-264656" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">🇪🇹 የውክልና ቁጥር (POA Number)</label>
                                        <input className="modern-input" value={formData.repPoaNo || ''} onChange={e => setFormData({ ...formData, repPoaNo: e.target.value })} placeholder="ምሳሌ፡ ቅ12/ 0025686/1/2018" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">🇪🇹 ውክልና የተሰጠበት ቀን (POA Date)</label>
                                        <input className="modern-input" value={formData.repPoaDate || ''} onChange={e => setFormData({ ...formData, repPoaDate: e.target.value })} placeholder="ምሳሌ፡ 17/02/2015" />
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="form-group">
                                        <label className="form-label">🇪🇹 የወኪል አድራሻ (Rep Address in Amharic)</label>
                                        <input className="modern-input" value={formData.repAddressAm || ''} onChange={e => setFormData({ ...formData, repAddressAm: e.target.value })} placeholder="ምሳሌ፡ አዲስ አበባ የካ ክ/ከተማ ወረዳ 08 የቤት ቁ. 905" />
                                    </div>
                                </div>
                            </div>
                            <div className="d-flex justify-content-end gap-2 mt-4">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary">Save Tenant Profile</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: View Tenant Details & Contracts */}
            {showDetailsModal && selectedTenant && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowDetailsModal(false); }}>
                    <div className="modal-content print-area" style={{ maxWidth: '750px', background: '#fff', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                        {/* Header Actions - Non-printing (InventoryV8 style) */}
                        <div className="no-print d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex align-items-center gap-2">
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowDetailsModal(false); 
                                        setFormData(selectedTenant); 
                                        setShowModal(true); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                </button>
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowDetailsModal(false); 
                                        handleDelete(selectedTenant.id); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                </button>
                                <button 
                                    className="btn-modern btn-primary" 
                                    onClick={() => printElement('tenant-print-area')} 
                                    style={{ padding: '6px 14px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Printer size={14} /> Print Profile
                                </button>
                            </div>
                            <button className="action-btn" style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px 8px' }} onClick={() => setShowDetailsModal(false)}>
                                <X size={20} />
                            </button>
                        </div>

                        {/* Printable / Viewable Container */}
                        <div id="tenant-print-area" className="p-4" style={{ flex: 1, overflowY: 'auto' }}>
                            <div className="d-flex justify-content-between align-items-center mb-4 pb-3 border-bottom">
                                <div>
                                    <h4 className="fw-800 text-dark mb-1">{selectedTenant.companyName}</h4>
                                    <div className="text-muted small">TIN: <strong className="font-monospace text-dark">{selectedTenant.tin || 'Not Registered'}</strong></div>
                                </div>
                                <span className={`badge ${parseInt(selectedTenant.activeContracts) > 0 ? 'bg-success' : 'bg-secondary'} px-3 py-2 fs-6`}>
                                    {selectedTenant.activeContracts || 0} Active Leases
                                </span>
                            </div>

                            <div className="row g-3 p-3 bg-light rounded-3 mb-4">
                                <div className="col-6">
                                    <span className="small text-muted d-block fw-bold text-uppercase">Primary Representative</span>
                                    <strong className="text-dark fs-6">{selectedTenant.contactName}</strong>
                                    <div className="text-primary small font-monospace mt-1"><Phone size={12} className="inline me-1" />{selectedTenant.contactPhone}</div>
                                </div>
                                <div className="col-6">
                                    <span className="small text-muted d-block fw-bold text-uppercase">Secondary / Emergency Contact</span>
                                    <strong className="text-dark fs-6">{selectedTenant.secondContactName || 'None'}</strong>
                                    <div className="text-muted small font-monospace mt-1">{selectedTenant.secondPhone ? <><Phone size={12} className="inline me-1" />{selectedTenant.secondPhone}</> : '—'}</div>
                                </div>
                            </div>

                            <h6 className="fw-bold mb-3 d-flex align-items-center gap-2">
                                <FileText size={16} className="text-primary" /> Lease Contracts History
                            </h6>
                            <div className="table-responsive border rounded-3 overflow-hidden">
                                <table className="table table-sm align-middle mb-0">
                                    <thead className="bg-light text-muted small text-uppercase">
                                        <tr>
                                            <th>Contract #</th>
                                            <th>Space / Unit</th>
                                            <th>Building</th>
                                            <th>Period</th>
                                            <th>Rent (ETB)</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedTenant.contracts && selectedTenant.contracts.length > 0 ? (
                                            selectedTenant.contracts.map(c => (
                                                <tr key={c.id}>
                                                    <td className="fw-bold font-monospace text-primary">{c.contractNumber}</td>
                                                    <td className="fw-semibold">{c.unitName}</td>
                                                    <td>{c.buildingName}</td>
                                                    <td className="small text-muted">
                                                        {new Date(c.startDate).toLocaleDateString()} - {new Date(c.endDate).toLocaleDateString()}
                                                    </td>
                                                    <td className="fw-bold text-dark">ETB {Number(c.unitPrice).toLocaleString()}</td>
                                                    <td>
                                                        <span className={`badge ${c.status === 'Active' ? 'bg-success' : 'bg-secondary'}`}>
                                                            {c.status}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr>
                                                <td colSpan="6" className="text-center py-4 text-muted small">
                                                    No contracts recorded for this tenant yet.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <div className="modal-footer-premium d-flex justify-content-end p-3 no-print" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowDetailsModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Tenants;
