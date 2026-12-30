import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { Users, Plus, Upload, Download, X, Trash2, Lock, RotateCcw } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';
import { calendarModeLabel, useCalendarMode } from '../../../utils/calendarMode';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import DataTableWrapper from '../../../components/DataTableWrapper';
import PartnerDetailModal from '../components/PartnerDetailModal';
import PartnerFormModal from '../components/PartnerFormModal';
import PartnerImportModal from '../components/PartnerImportModal';

const API = `${API_URL}/partners`;
const ALL_PARTNER_TABS = ['Customers', 'Vendors', 'Vendor Types'];
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Partners = ({ user: propUser }) => {
    const { t } = useLanguage();
    const user = propUser || (() => {
        try { return JSON.parse(localStorage.getItem('user')); } catch (_) { return null; }
    })();

    const canAdd = hasPermission(user, 'partners', 'add');
    const canEdit = hasPermission(user, 'partners', 'edit');
    const canDelete = hasPermission(user, 'partners', 'delete');

    const tabs = ALL_PARTNER_TABS.filter(tab => hasTabPermission(user, 'partners', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'partners', ALL_PARTNER_TABS, 'Customers'));

    useEffect(() => {
        if (tabs.length > 0 && !tabs.includes(activeTab)) {
            setActiveTab(tabs[0]);
        }
    }, [tabs, activeTab]);

    // Data state
    const [customers, setCustomers] = useState([]);
    const [vendors, setVendors] = useState([]);
    const [vendorTypes, setVendorTypes] = useState([]);
    const [usersList, setUsersList] = useState([]);

    // Filters
    const [statusFilter, setStatusFilter] = useState('Active'); // Active | Archived | All
    const [typeFilter, setTypeFilter] = useState('All'); // All | Company | Personal
    const [vtFilter, setVtFilter] = useState('');
    const [calendarMode, , toggleCalendarMode] = useCalendarMode();

    // Overlays
    const [selectedPartner, setSelectedPartner] = useState(null); // { kind, data }
    const [formState, setFormState] = useState({ open: false, kind: 'customer', editPartner: null });
    const [importState, setImportState] = useState({ open: false, kind: 'customer' });
    const [vtModal, setVtModal] = useState({ open: false, editing: null, name: '', confirmDel: false });
    const [saving, setSaving] = useState(false);
    const [notification, setNotification] = useState(null);

    const notify = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3800);
    }, []);

    const fetchAll = useCallback(async () => {
        try {
            const [cusRes, venRes, vtRes, usrRes] = await Promise.all([
                axios.get(`${API}/customers`),
                axios.get(`${API}/vendors`),
                axios.get(`${API}/vendortypes`),
                axios.get(`${API_URL}/users/lookup`).catch(() => ({ data: [] }))
            ]);
            setCustomers(cusRes.data || []);
            setVendors(venRes.data || []);
            setVendorTypes(vtRes.data || []);
            setUsersList(usrRes.data || []);
        } catch (err) {
            notify('Error loading partners directory', 'error');
        }
    }, [notify]);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    // 4-KPI Strip
    const kpis = useMemo(() => {
        const activeCus = (customers || []).filter(c => c.isActive !== false).length;
        const activeVen = (vendors || []).filter(v => v.isActive !== false).length;
        const totalAR = (customers || []).reduce((s, c) => s + parseFloat(c.arBalance || 0), 0);
        const totalAP = (vendors || []).reduce((s, v) => s + parseFloat(v.apBalance || 0), 0);
        return { activeCus, totalCus: customers.length, activeVen, totalVen: vendors.length, totalAR, totalAP };
    }, [customers, vendors]);

    // Filtered lists
    const filteredCustomers = useMemo(() => {
        return (customers || []).filter(c => {
            const act = c.isActive !== false;
            if (statusFilter === 'Active' && !act) return false;
            if (statusFilter === 'Archived' && act) return false;
            const pType = c.partnerType || 'Company';
            if (typeFilter !== 'All' && pType !== typeFilter) return false;
            return true;
        });
    }, [customers, statusFilter, typeFilter]);

    const filteredVendors = useMemo(() => {
        return (vendors || []).filter(v => {
            const act = v.isActive !== false;
            if (statusFilter === 'Active' && !act) return false;
            if (statusFilter === 'Archived' && act) return false;
            const pType = v.partnerType || 'Company';
            if (typeFilter !== 'All' && pType !== typeFilter) return false;
            if (vtFilter && String(v.vendorTypeId || '') !== String(vtFilter)) return false;
            return true;
        });
    }, [vendors, statusFilter, typeFilter, vtFilter]);

    // CRUD Handlers
    const handleSavePartner = async (payload) => {
        setSaving(true);
        try {
            const isCus = formState.kind === 'customer';
            const base = isCus ? `${API}/customers` : `${API}/vendors`;
            if (formState.editPartner?.id) {
                await axios.put(`${base}/${formState.editPartner.id}`, payload);
                notify(`${isCus ? 'Customer' : 'Vendor'} updated`, 'success');
            } else {
                await axios.post(base, payload);
                notify(`${isCus ? 'Customer' : 'Vendor'} created`, 'success');
            }
            setFormState({ open: false, kind: 'customer', editPartner: null });
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to save partner', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleArchive = async (kind, id, nextActive) => {
        try {
            const base = kind === 'customer' ? `${API}/customers` : `${API}/vendors`;
            const res = await axios.patch(`${base}/${id}/archive`, { isActive: nextActive });
            notify(res.data?.message || (nextActive ? 'Reactivated' : 'Archived'), 'success');
            setSelectedPartner(null);
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to update archive status', 'error');
        }
    };

    const handleDeletePartner = async (kind, id) => {
        try {
            const base = kind === 'customer' ? `${API}/customers` : `${API}/vendors`;
            await axios.delete(`${base}/${id}`);
            notify(`${kind === 'customer' ? 'Customer' : 'Vendor'} deleted`, 'success');
            setSelectedPartner(null);
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Cannot delete partner', 'error');
        }
    };

    // Vendor Type Handlers
    const handleSaveVT = async (e) => {
        e.preventDefault();
        if (!vtModal.name.trim()) return;
        setSaving(true);
        try {
            if (vtModal.editing?.id) {
                await axios.put(`${API}/vendortypes/${vtModal.editing.id}`, { name: vtModal.name.trim() });
                notify('Vendor type updated', 'success');
            } else {
                await axios.post(`${API}/vendortypes`, { name: vtModal.name.trim() });
                notify('Vendor type created', 'success');
            }
            setVtModal({ open: false, editing: null, name: '', confirmDel: false });
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to save vendor type', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteVT = async () => {
        if (!vtModal.editing?.id) return;
        setSaving(true);
        try {
            await axios.delete(`${API}/vendortypes/${vtModal.editing.id}`);
            notify('Vendor type deleted', 'success');
            setVtModal({ open: false, editing: null, name: '', confirmDel: false });
            await fetchAll();
        } catch (err) {
            notify(err.response?.data?.message || 'Cannot delete vendor type', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleExportExcel = () => {
        const isCus = activeTab === 'Customers';
        const list = isCus ? filteredCustomers : filteredVendors;
        const rows = isCus
            ? list.map(c => ({
                ID: c.id,
                Status: c.isActive !== false ? 'Active' : 'Archived',
                Type: c.partnerType || 'Company',
                'Customer Name': c.name || '',
                'Contact Name': c.contactName || '',
                'Contact Position': c.contactPosition || '',
                TIN: c.tin || '',
                'Phone 1': c.phone1 || '',
                'Phone 2': c.phone2 || '',
                Address: c.address || '',
                'Sales Rep': c.resolvedSalesRep || '',
                'Open AR': Number(c.arBalance || 0),
                Wallet: Number(c.walletBalance || 0)
            }))
            : list.map(v => ({
                ID: v.id,
                Status: v.isActive !== false ? 'Active' : 'Archived',
                Type: v.partnerType || 'Company',
                'Vendor Name': v.name || '',
                'Vendor Type': v.vendorTypeName || '',
                'Contact Name': v.contactName || '',
                TIN: v.tin || '',
                'Phone 1': v.phone1 || '',
                'Phone 2': v.phone2 || '',
                Address: v.address || '',
                'Open AP': Number(v.apBalance || 0),
                Wallet: Number(v.walletBalance || 0)
            }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, isCus ? 'Customers' : 'Vendors');
        XLSX.writeFile(wb, `NineInventory_${isCus ? 'Customers' : 'Vendors'}.xlsx`);
    };

    const openPrimaryNew = () => {
        if (activeTab === 'Customers') setFormState({ open: true, kind: 'customer', editPartner: null });
        else if (activeTab === 'Vendors') setFormState({ open: true, kind: 'vendor', editPartner: null });
        else setVtModal({ open: true, editing: null, name: '', confirmDel: false });
    };

    return (
        <div className="erp-analytics-page" style={{ paddingTop: 12 }}>
            {notification && (
                <div style={{
                    position: 'fixed', top: 64, right: 20, zIndex: 99999, padding: '10px 16px',
                    borderRadius: 8, fontWeight: 600, fontSize: 13, color: '#fff',
                    background: notification.type === 'error' ? '#dc3545' : '#16a34a',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.22)'
                }}>
                    {notification.message}
                </div>
            )}

            {/* Header */}
            <div className="erp-header-bar no-print">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ background: 'var(--erp-accent-tint)', color: 'var(--erp-accent-dk)', padding: 9, borderRadius: 8, border: '1px solid var(--erp-border)' }}>
                        <Users size={20} />
                    </div>
                    <div>
                        <h1 className="erp-page-title">{t('partners.title', 'Partners Directory')}</h1>
                        <p className="erp-page-sub">{t('partners.subtitle', 'Customers, suppliers, vendor categories, and financial archive controls')}</p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="erp-btn" onClick={toggleCalendarMode} title="Switch Date Format (GC / EC / Both)">
                        {calendarModeLabel(calendarMode)}
                    </button>
                    {activeTab !== 'Vendor Types' && (
                        <>
                            {canAdd && (
                                <button type="button" className="erp-btn" onClick={() => setImportState({ open: true, kind: activeTab === 'Customers' ? 'customer' : 'vendor' })}>
                                    <Upload size={14} /> Import
                                </button>
                            )}
                            <button type="button" className="erp-btn" onClick={handleExportExcel}>
                                <Download size={14} /> Excel
                            </button>
                        </>
                    )}
                    {canAdd && (
                        <button type="button" className="erp-btn active" onClick={openPrimaryNew}>
                            <Plus size={14} /> {activeTab === 'Customers' ? 'New Customer' : activeTab === 'Vendors' ? 'New Vendor' : 'New Vendor Type'}
                        </button>
                    )}
                </div>
            </div>

            {/* 4-KPI Divider Strip */}
            <div className="erp-kpi-strip tabular-nums no-print">
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('Customers')}>
                    <div className="erp-kpi-strip-label">Active Customers ({kpis.totalCus} total)</div>
                    <div className="erp-kpi-strip-val">{kpis.activeCus}</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('Customers')}>
                    <div className="erp-kpi-strip-label">Total Customer AR Open</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.totalAR > 0 ? 'var(--erp-warning)' : 'var(--erp-text)' }}>ETB {fmtETB(kpis.totalAR)}</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('Vendors')}>
                    <div className="erp-kpi-strip-label">Active Vendors ({kpis.totalVen} total)</div>
                    <div className="erp-kpi-strip-val">{kpis.activeVen}</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => setActiveTab('Vendors')}>
                    <div className="erp-kpi-strip-label">Total Vendor AP Open</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.totalAP > 0 ? 'var(--erp-danger)' : 'var(--erp-text)' }}>ETB {fmtETB(kpis.totalAP)}</div>
                </div>
            </div>

            {/* Main Card Container */}
            <div className="premium-table-container">
                <div className="no-print mb-3">
                    <ResponsiveTabs activeLabel={activeTab}>
                        {tabs.map(tab => (
                            <button
                                key={tab}
                                type="button"
                                className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab)}
                            >
                                {t(tab, tab)}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>

                {/* Shared Filter Bar for Customers & Vendors */}
                {activeTab !== 'Vendor Types' && (
                    <div className="erp-filter-bar" style={{ marginBottom: 10 }}>
                        <div className="erp-preset-group">
                            {['Active', 'Archived', 'All'].map(st => (
                                <button key={st} type="button" className={`erp-preset-btn ${statusFilter === st ? 'active' : ''}`} onClick={() => setStatusFilter(st)}>
                                    {st}
                                </button>
                            ))}
                        </div>

                        <div className="erp-preset-group">
                            {['All', 'Company', 'Personal'].map(tp => (
                                <button key={tp} type="button" className={`erp-preset-btn ${typeFilter === tp ? 'active' : ''}`} onClick={() => setTypeFilter(tp)}>
                                    {tp === 'All' ? 'All Types' : tp}
                                </button>
                            ))}
                        </div>

                        {activeTab === 'Vendors' && (
                            <select className="erp-select" value={vtFilter} onChange={e => setVtFilter(e.target.value)}>
                                <option value="">All Vendor Categories</option>
                                {(vendorTypes || []).map(vt => <option key={vt.id} value={vt.id}>{vt.name}</option>)}
                            </select>
                        )}

                        {(statusFilter !== 'Active' || typeFilter !== 'All' || vtFilter) && (
                            <button type="button" className="erp-btn" onClick={() => { setStatusFilter('Active'); setTypeFilter('All'); setVtFilter(''); }}>
                                <RotateCcw size={13} /> Reset
                            </button>
                        )}
                    </div>
                )}

                {/* TAB 1: CUSTOMERS (DataTableWrapper, No Actions Column — Row Click opens Detail Overlay) */}
                {activeTab === 'Customers' && (
                    <DataTableWrapper
                        id="partners-customers-dt"
                        dataKey={`cus-${statusFilter}-${typeFilter}-${filteredCustomers.length}`}
                        pageLength={15}
                        order={[[1, 'asc']]}
                        exportTitle="Customers_Directory"
                    >
                        <thead>
                            <tr>
                                <th>ID · Status</th>
                                <th>Customer · Contact</th>
                                <th>Type · TIN</th>
                                <th>Phones</th>
                                <th>Sales Rep</th>
                                <th className="text-end">Open AR (ETB)</th>
                                <th className="text-end">Wallet (ETB)</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {filteredCustomers.map(c => (
                                <tr key={c.id} style={{ cursor: 'pointer', opacity: c.isActive === false ? 0.65 : 1 }} onClick={() => setSelectedPartner({ kind: 'customer', data: c })}>
                                    <td>
                                        <div className="erp-id-accent">{c.id}</div>
                                        <div style={{ fontSize: 10.5, color: c.isActive !== false ? '#16a34a' : 'var(--erp-muted)', fontWeight: 600 }}>
                                            {c.isActive !== false ? 'Active' : 'Archived'}
                                        </div>
                                    </td>
                                    <td>
                                        <div style={{ fontWeight: 600 }}>{c.name}</div>
                                        {c.contactName && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{c.contactName}{c.contactPosition ? ` · ${c.contactPosition}` : ''}</div>}
                                    </td>
                                    <td>
                                        <div>{c.partnerType || 'Company'}</div>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{c.tin && c.tin !== '0000000000' ? `TIN ${c.tin}` : 'No TIN'}</div>
                                    </td>
                                    <td>
                                        <div>{c.phone1 || '—'}</div>
                                        {c.phone2 && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{c.phone2}</div>}
                                    </td>
                                    <td>{c.resolvedSalesRep || '—'}</td>
                                    <td className="text-end" data-order={c.arBalance} style={{ fontWeight: 700, color: c.arBalance > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>
                                        {fmtETB(c.arBalance)}
                                    </td>
                                    <td className="text-end" data-order={c.walletBalance} style={{ fontWeight: 700, color: c.walletBalance > 0 ? '#16a34a' : 'var(--erp-muted)' }}>
                                        {fmtETB(c.walletBalance)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                )}

                {/* TAB 2: VENDORS (DataTableWrapper, No Actions Column — Row Click opens Detail Overlay) */}
                {activeTab === 'Vendors' && (
                    <DataTableWrapper
                        id="partners-vendors-dt"
                        dataKey={`ven-${statusFilter}-${typeFilter}-${vtFilter}-${filteredVendors.length}`}
                        pageLength={15}
                        order={[[1, 'asc']]}
                        exportTitle="Vendors_Directory"
                    >
                        <thead>
                            <tr>
                                <th>ID · Status</th>
                                <th>Vendor · Contact</th>
                                <th>Category · TIN</th>
                                <th>Phones</th>
                                <th>Address</th>
                                <th className="text-end">Open AP (ETB)</th>
                                <th className="text-end">Wallet (ETB)</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {filteredVendors.map(v => (
                                <tr key={v.id} style={{ cursor: 'pointer', opacity: v.isActive === false ? 0.65 : 1 }} onClick={() => setSelectedPartner({ kind: 'vendor', data: v })}>
                                    <td>
                                        <div className="erp-id-accent">{v.id}</div>
                                        <div style={{ fontSize: 10.5, color: v.isActive !== false ? '#16a34a' : 'var(--erp-muted)', fontWeight: 600 }}>
                                            {v.isActive !== false ? 'Active' : 'Archived'}
                                        </div>
                                    </td>
                                    <td>
                                        <div style={{ fontWeight: 600 }}>{v.name}</div>
                                        {v.contactName && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{v.contactName}{v.contactPosition ? ` · ${v.contactPosition}` : ''}</div>}
                                    </td>
                                    <td>
                                        <div>{v.vendorTypeName || v.partnerType || 'Company'}</div>
                                        <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{v.tin && v.tin !== '0000000000' ? `TIN ${v.tin}` : 'No TIN'}</div>
                                    </td>
                                    <td>
                                        <div>{v.phone1 || '—'}</div>
                                        {v.phone2 && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{v.phone2}</div>}
                                    </td>
                                    <td style={{ fontSize: 12, color: 'var(--erp-muted)' }}>{v.address || '—'}</td>
                                    <td className="text-end" data-order={v.apBalance} style={{ fontWeight: 700, color: v.apBalance > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>
                                        {fmtETB(v.apBalance)}
                                    </td>
                                    <td className="text-end" data-order={v.walletBalance} style={{ fontWeight: 700, color: v.walletBalance > 0 ? '#16a34a' : 'var(--erp-muted)' }}>
                                        {fmtETB(v.walletBalance)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                )}

                {/* TAB 3: VENDOR TYPES (DataTableWrapper, No Actions Column — Row Click opens Detail/Edit Overlay) */}
                {activeTab === 'Vendor Types' && (
                    <DataTableWrapper
                        id="partners-vt-dt"
                        dataKey={`vt-${vendorTypes.length}`}
                        pageLength={15}
                        order={[[1, 'asc']]}
                        exportTitle="Vendor_Types"
                    >
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Vendor Type Name</th>
                                <th className="text-end">Linked Vendors</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {(vendorTypes || []).map(vt => (
                                <tr key={vt.id} style={{ cursor: 'pointer' }} onClick={() => setVtModal({ open: true, editing: vt, name: vt.name || '', confirmDel: false })}>
                                    <td><span className="erp-id-accent">VT-{vt.id}</span></td>
                                    <td style={{ fontWeight: 600 }}>{vt.name}</td>
                                    <td className="text-end" data-order={Number(vt.vendorCount || 0)} style={{ fontWeight: 700 }}>
                                        {Number(vt.vendorCount || 0)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                )}
            </div>

            {/* Partner Detail Overlay */}
            <PartnerDetailModal
                partner={selectedPartner?.data || null}
                kind={selectedPartner?.kind || 'customer'}
                calendarMode={calendarMode}
                onClose={() => setSelectedPartner(null)}
                onEdit={(p) => {
                    const k = selectedPartner.kind;
                    setSelectedPartner(null);
                    setFormState({ open: true, kind: k, editPartner: p });
                }}
                onToggleArchive={(id, nextAct) => handleToggleArchive(selectedPartner.kind, id, nextAct)}
                onDelete={(id) => handleDeletePartner(selectedPartner.kind, id)}
                canEdit={canEdit}
                canDelete={canDelete}
            />

            {/* Create / Edit Partner Overlay */}
            <PartnerFormModal
                isOpen={formState.open}
                kind={formState.kind}
                editPartner={formState.editPartner}
                vendorTypes={vendorTypes}
                usersList={usersList}
                onClose={() => setFormState({ open: false, kind: 'customer', editPartner: null })}
                onSubmit={handleSavePartner}
                onRefreshVendorTypes={fetchAll}
                saving={saving}
                notify={notify}
            />

            {/* Bulk Import Overlay */}
            <PartnerImportModal
                isOpen={importState.open}
                kind={importState.kind}
                onClose={() => setImportState({ open: false, kind: 'customer' })}
                onSuccess={fetchAll}
                notify={notify}
            />

            {/* Vendor Type Detail / Edit Overlay (No outside-click close) */}
            {vtModal.open && (
                <div className="modal-overlay" style={{ zIndex: 1240 }}>
                    <form
                        onSubmit={handleSaveVT}
                        style={{
                            width: '95vw',
                            maxWidth: 440,
                            background: 'var(--erp-card)',
                            color: 'var(--erp-text)',
                            border: '1px solid var(--erp-border)',
                            borderRadius: 10,
                            overflow: 'hidden'
                        }}
                    >
                        <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                                {vtModal.editing ? `Vendor Type · VT-${vtModal.editing.id}` : 'New Vendor Type'}
                            </h3>
                            <button type="button" onClick={() => setVtModal({ open: false, editing: null, name: '', confirmDel: false })} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: '16px 20px' }}>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Category Name *</label>
                            <input type="text" className="erp-input" style={{ width: '100%' }} value={vtModal.name} onChange={e => setVtModal(p => ({ ...p, name: e.target.value }))} required autoFocus />
                        </div>
                        <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div>
                                {vtModal.editing && canDelete && (
                                    Number(vtModal.editing.vendorCount || 0) > 0 ? (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--erp-muted)' }}>
                                            <Lock size={12} /> Linked to {vtModal.editing.vendorCount} vendor(s)
                                        </span>
                                    ) : vtModal.confirmDel ? (
                                        <div style={{ display: 'inline-flex', gap: 5 }}>
                                            <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)', fontSize: 11 }} disabled={saving} onClick={handleDeleteVT}>Confirm Delete</button>
                                            <button type="button" className="erp-btn" style={{ fontSize: 11 }} onClick={() => setVtModal(p => ({ ...p, confirmDel: false }))}>Cancel</button>
                                        </div>
                                    ) : (
                                        <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setVtModal(p => ({ ...p, confirmDel: true }))}>
                                            <Trash2 size={13} /> Delete
                                        </button>
                                    )
                                )}
                            </div>
                            <div style={{ display: 'inline-flex', gap: 8 }}>
                                <button type="button" className="erp-btn" onClick={() => setVtModal({ open: false, editing: null, name: '', confirmDel: false })}>Cancel</button>
                                {((vtModal.editing && canEdit) || (!vtModal.editing && canAdd)) && (
                                    <button type="submit" className="erp-btn active" disabled={saving}>
                                        {saving ? 'Saving...' : vtModal.editing ? 'Update' : 'Create'}
                                    </button>
                                )}
                            </div>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default Partners;
