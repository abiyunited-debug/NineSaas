import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
    Building2, Home, Layers, Plus, Edit2, Trash2, CheckCircle, AlertTriangle, 
    Search, Tag, RefreshCw, MapPin, Hash, DollarSign, Maximize2,
    LayoutGrid, List, Users, ArrowRight, Eye, Phone, Check, ShieldAlert, Sparkles, Filter, ChevronRight, User,
    Archive, ArchiveRestore, RotateCcw, Copy, X
} from 'lucide-react';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../utils/authUtils';

const ALL_PROPERTIES_TABS = [
    { id: 'Buildings', label: 'Buildings', icon: <Building2 size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'Units', label: 'Units', icon: <Home size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> },
    { id: 'UnitTypes', label: 'Unit Types', icon: <Layers size={15} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> }
];

const Properties = ({ user }) => {
    const allowedTabs = ALL_PROPERTIES_TABS.filter(tab => hasTabPermission(user, 'properties', tab.id));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'properties', ALL_PROPERTIES_TABS.map(t => t.id), 'Buildings'));

    useEffect(() => {
        if (allowedTabs.length > 0 && !allowedTabs.some(t => t.id === activeTab)) {
            setActiveTab(allowedTabs[0].id);
        }
    }, [allowedTabs, activeTab]);

    // Data States
    const [buildings, setBuildings] = useState([]);
    const [units, setUnits] = useState([]);
    const [unitTypes, setUnitTypes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [msg, setMsg] = useState({ text: '', type: '' });
    const [search, setSearch] = useState('');
    const [filterBuilding, setFilterBuilding] = useState('ALL');
    const [filterStatus, setFilterStatus] = useState('ALL');

    // Visual Showcase / Grid vs Table View Modes
    const [buildingViewMode, setBuildingViewMode] = useState('grid'); // 'grid' | 'table'
    const [unitViewMode, setUnitViewMode] = useState('grid'); // 'grid' | 'table'
    const [buildingSearch, setBuildingSearch] = useState('');
    const [unitSearch, setUnitSearch] = useState('');

    // Modals
    const [showBuildingModal, setShowBuildingModal] = useState(false);
    const [buildingForm, setBuildingForm] = useState({ id: null, name: '', location: '' });

    const [showUnitModal, setShowUnitModal] = useState(false);
    const [unitForm, setUnitForm] = useState({ id: null, buildingId: '', name: '', status: 'Available', unitTypeId: '', size: '', price: '', isArchived: 0, archiveReason: '' });

    // Unit Archive Modal State
    const [archiveTargetUnit, setArchiveTargetUnit] = useState(null);
    const [showArchiveModal, setShowArchiveModal] = useState(false);
    const [archiveReason, setArchiveReason] = useState('Unit size modified / replaced');
    const [createNewAfterArchive, setCreateNewAfterArchive] = useState(false);

    const [showTypeModal, setShowTypeModal] = useState(false);
    const [typeForm, setTypeForm] = useState({ id: null, name: '' });

    // DataTables Refs & Modal View States
    const buildingsTableRef = useRef(null);
    const dtBuildingsRef = useRef(null);
    const unitsTableRef = useRef(null);
    const dtUnitsRef = useRef(null);
    const typesTableRef = useRef(null);
    const dtTypesRef = useRef(null);

    // Detail / View Modals (Like Invoices & Contracts)
    const [selectedBuilding, setSelectedBuilding] = useState(null);
    const [showBuildingDetailsModal, setShowBuildingDetailsModal] = useState(false);

    const [selectedUnit, setSelectedUnit] = useState(null);
    const [showUnitDetailsModal, setShowUnitDetailsModal] = useState(false);

    const [selectedType, setSelectedType] = useState(null);
    const [showTypeDetailsModal, setShowTypeDetailsModal] = useState(false);

    const buildingsRef = useRef(buildings);
    buildingsRef.current = buildings;
    const unitsRef = useRef(units);
    unitsRef.current = units;
    const unitTypesRef = useRef(unitTypes);
    unitTypesRef.current = unitTypes;

    const showNotification = (text, type = 'success') => {
        setMsg({ text, type });
        setTimeout(() => setMsg({ text: '', type: '' }), 4000);
    };

    const fetchAllData = async () => {
        setLoading(true);
        try {
            const [bRes, uRes, utRes] = await Promise.all([
                axios.get(`${API_URL}/buildings`),
                axios.get(`${API_URL}/buildings/units/all`),
                axios.get(`${API_URL}/buildings/unit-types/all`)
            ]);
            setBuildings(bRes.data);
            setUnits(uRes.data);
            setUnitTypes(utRes.data);
        } catch (err) {
            console.error('Failed to load property data:', err);
            showNotification('Error loading property data', 'danger');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAllData();
    }, []);

    // --- Building Handlers ---
    const handleSaveBuilding = async (e) => {
        e.preventDefault();
        try {
            if (buildingForm.id) {
                await axios.put(`${API_URL}/buildings/${buildingForm.id}`, buildingForm);
                showNotification('Building updated successfully');
            } else {
                await axios.post(`${API_URL}/buildings`, buildingForm);
                showNotification('Building created successfully');
            }
            setShowBuildingModal(false);
            setBuildingForm({ id: null, name: '', location: '' });
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to save building', 'danger');
        }
    };

    const handleDeleteBuilding = async (id) => {
        if (!window.confirm('Are you sure you want to delete this building?')) return;
        try {
            await axios.delete(`${API_URL}/buildings/${id}`);
            showNotification('Building deleted successfully');
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to delete building', 'danger');
        }
    };

    // --- Unit Handlers ---
    const handleSaveUnit = async (e) => {
        e.preventDefault();
        try {
            if (unitForm.id) {
                await axios.put(`${API_URL}/buildings/units/${unitForm.id}`, unitForm);
                showNotification('Unit updated successfully');
            } else {
                await axios.post(`${API_URL}/buildings/units`, unitForm);
                showNotification('Unit created successfully');
            }
            setShowUnitModal(false);
            setUnitForm({ id: null, buildingId: '', name: '', status: 'Available', unitTypeId: '', size: '', price: '', isArchived: 0, archiveReason: '' });
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to save unit', 'danger');
        }
    };

    const handleOpenArchiveModal = (unit) => {
        setArchiveTargetUnit(unit);
        setArchiveReason('Unit size modified / replaced');
        setCreateNewAfterArchive(false);
        setShowArchiveModal(true);
    };

    const handleArchiveUnit = async (e) => {
        if (e) e.preventDefault();
        if (!archiveTargetUnit) return;
        try {
            const res = await axios.put(`${API_URL}/buildings/units/${archiveTargetUnit.id}/archive`, {
                reason: archiveReason
            });
            showNotification(res.data?.message || 'Unit archived successfully. Past contracts and invoices are preserved.');
            setShowArchiveModal(false);
            const oldUnit = archiveTargetUnit;
            const shouldDuplicate = createNewAfterArchive;
            setArchiveTargetUnit(null);
            await fetchAllData();

            if (shouldDuplicate) {
                setUnitForm({
                    id: null,
                    buildingId: oldUnit.buildingId,
                    name: `${oldUnit.name} (New Size)`,
                    status: 'Available',
                    unitTypeId: oldUnit.unitTypeId || '',
                    size: '',
                    price: oldUnit.price || '',
                    isArchived: 0,
                    archiveReason: ''
                });
                setShowUnitModal(true);
            }
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to archive unit', 'danger');
        }
    };

    const handleUnarchiveUnit = async (unit) => {
        if (!window.confirm(`Are you sure you want to restore unit "${unit.name}" back to active status?`)) return;
        try {
            const res = await axios.put(`${API_URL}/buildings/units/${unit.id}/unarchive`);
            showNotification(res.data?.message || `Unit "${unit.name}" restored to active inventory`);
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to unarchive unit', 'danger');
        }
    };

    const handleDeleteUnit = async (id) => {
        if (!window.confirm('Are you sure you want to delete this unit?')) return;
        try {
            await axios.delete(`${API_URL}/buildings/units/${id}`);
            showNotification('Unit deleted successfully');
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to delete unit', 'danger');
        }
    };

    // --- Unit Type Handlers ---
    const handleSaveType = async (e) => {
        e.preventDefault();
        try {
            if (typeForm.id) {
                await axios.put(`${API_URL}/buildings/unit-types/${typeForm.id}`, typeForm);
                showNotification('Unit type updated successfully');
            } else {
                await axios.post(`${API_URL}/buildings/unit-types`, typeForm);
                showNotification('Unit type created successfully');
            }
            setShowTypeModal(false);
            setTypeForm({ id: null, name: '' });
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to save unit type', 'danger');
        }
    };

    const handleDeleteType = async (id) => {
        if (!window.confirm('Are you sure you want to delete this unit type?')) return;
        try {
            await axios.delete(`${API_URL}/buildings/unit-types/${id}`);
            showNotification('Unit type deleted successfully');
            fetchAllData();
        } catch (err) {
            showNotification(err.response?.data?.message || 'Failed to delete unit type', 'danger');
        }
    };

    // Filtered Buildings
    const filteredBuildings = buildings.filter(b => {
        if (!buildingSearch) return true;
        const q = buildingSearch.toLowerCase();
        return (b.name && b.name.toLowerCase().includes(q)) || 
               (b.location && b.location.toLowerCase().includes(q));
    });

    // Filtered Units
    const filteredUnits = units.filter(u => {
        const matchesBuilding = filterBuilding === 'ALL' || String(u.buildingId) === String(filterBuilding);
        const matchesStatus = 
            filterStatus === 'ALL' ? !u.isArchived :
            filterStatus === 'Archived' ? !!u.isArchived :
            filterStatus === 'ALL_WITH_ARCHIVED' ? true :
            (!u.isArchived && u.status === filterStatus);

        const matchesSearch = !unitSearch || (
            (u.name && u.name.toLowerCase().includes(unitSearch.toLowerCase())) ||
            (u.buildingName && u.buildingName.toLowerCase().includes(unitSearch.toLowerCase())) ||
            (u.tenantCompanyName && u.tenantCompanyName.toLowerCase().includes(unitSearch.toLowerCase())) ||
            (u.tenantPhone && u.tenantPhone.toLowerCase().includes(unitSearch.toLowerCase())) ||
            (u.unitTypeName && u.unitTypeName.toLowerCase().includes(unitSearch.toLowerCase())) ||
            (u.archiveReason && u.archiveReason.toLowerCase().includes(unitSearch.toLowerCase()))
        );
        return matchesBuilding && matchesStatus && matchesSearch;
    });

    // DataTable: Buildings
    useEffect(() => {
        if (loading || activeTab !== 'Buildings' || buildingViewMode !== 'table') return;
        const timer = setTimeout(() => {
            if (buildingsTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(buildingsTableRef.current)) {
                    try { window.$(buildingsTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtBuildingsRef.current = window.$(buildingsTableRef.current).DataTable({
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
                        { extend: 'csv', className: 'custom-dt-button', title: 'Buildings_List', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Buildings_List', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Buildings_List', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No buildings found.' },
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
                            const bId = window.$(this).attr('data-id');
                            const b = buildingsRef.current.find(item => String(item.id) === String(bId));
                            if (b) {
                                setSelectedBuilding(b);
                                setShowBuildingDetailsModal(true);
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
            if (dtBuildingsRef.current) {
                try { dtBuildingsRef.current.destroy(false); dtBuildingsRef.current = null; } catch(e){}
            }
        };
    }, [buildings, activeTab, buildingViewMode, loading]);

    // DataTable: Units
    useEffect(() => {
        if (loading || activeTab !== 'Units' || unitViewMode !== 'table') return;
        const timer = setTimeout(() => {
            if (unitsTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(unitsTableRef.current)) {
                    try { window.$(unitsTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtUnitsRef.current = window.$(unitsTableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 10,
                    order: [[0, 'desc']],
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Units_List', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Units_List', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Units_List', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No units found.' },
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
                            const uId = window.$(this).attr('data-id');
                            const u = unitsRef.current.find(item => String(item.id) === String(uId));
                            if (u) {
                                setSelectedUnit(u);
                                setShowUnitDetailsModal(true);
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
            if (dtUnitsRef.current) {
                try { dtUnitsRef.current.destroy(false); dtUnitsRef.current = null; } catch(e){}
            }
        };
    }, [units, filterBuilding, filterStatus, activeTab, unitViewMode, loading]);

    // DataTable: Unit Types
    useEffect(() => {
        if (loading || activeTab !== 'UnitTypes') return;
        const timer = setTimeout(() => {
            if (typesTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$(typesTableRef.current).DataTable().destroy) {
                    try { window.$(typesTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtTypesRef.current = window.$(typesTableRef.current).DataTable({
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
                        { extend: 'csv', className: 'custom-dt-button', title: 'Unit_Types_List', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Unit_Types_List', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Unit_Types_List', orientation: 'landscape', download: 'download', exportOptions: { columns: ':visible:not(.no-export)' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible:not(.no-export)' } }
                    ],
                    language: { emptyTable: 'No unit types found.' },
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
                            const t = unitTypesRef.current.find(item => String(item.id) === String(tId));
                            if (t) {
                                setSelectedType(t);
                                setShowTypeDetailsModal(true);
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
            if (dtTypesRef.current) {
                try { dtTypesRef.current.destroy(false); dtTypesRef.current = null; } catch(e){}
            }
        };
    }, [unitTypes, activeTab, loading]);

    const activeUnits = units.filter(u => !u.isArchived);
    const archivedUnitsCount = units.filter(u => u.isArchived).length;
    const totalUnitsCount = activeUnits.length;
    const occupiedCount = activeUnits.filter(u => u.status === 'Occupied').length;
    const availableCount = activeUnits.filter(u => u.status === 'Available').length;
    const occupancyPct = totalUnitsCount > 0 ? Math.round((occupiedCount / totalUnitsCount) * 100) : 0;

    return (
        <div className="container-fluid p-4" style={{ maxWidth: '1440px' }}>
            {/* Header */}
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                <div>
                    <h2 className="fw-800 mb-1 d-flex align-items-center gap-2">
                        <Building2 className="text-primary" size={28} />
                        Property Management
                    </h2>
                    <p className="text-muted small mb-0">Manage buildings, rentable units, spaces, and classifications.</p>
                </div>
                <div className="d-flex align-items-center gap-2">
                    <button onClick={fetchAllData} className="btn-modern btn-secondary">
                        <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                    {activeTab === 'Buildings' && (
                        <button className="btn-modern btn-primary" onClick={() => { setBuildingForm({ id: null, name: '', location: '' }); setShowBuildingModal(true); }}>
                            <Plus size={16} /> Add Building
                        </button>
                    )}
                    {activeTab === 'Units' && (
                        <button className="btn-modern btn-primary" onClick={() => { setUnitForm({ id: null, buildingId: buildings[0]?.id || '', name: '', status: 'Available', unitTypeId: unitTypes[0]?.id || '', size: '', price: '', isArchived: 0, archiveReason: '' }); setShowUnitModal(true); }}>
                            <Plus size={16} /> Add Unit
                        </button>
                    )}
                    {activeTab === 'UnitTypes' && (
                        <button className="btn-modern btn-primary" onClick={() => { setTypeForm({ id: null, name: '' }); setShowTypeModal(true); }}>
                            <Plus size={16} /> Add Unit Type
                        </button>
                    )}
                </div>
            </div>

            {/* Notification alert */}
            {msg.text && (
                <div className={`alert alert-${msg.type} border-0 shadow-sm d-flex align-items-center gap-2 mb-4`} style={{ borderRadius: '12px' }}>
                    {msg.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    <div style={{ flex: 1 }}>{msg.text}</div>
                </div>
            )}

            {/* KPI Cards Row */}
            <div className="row g-3 mb-4">
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #3b82f6' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Total Buildings</div>
                                <div className="h3 fw-800 text-dark mb-0 mt-1">{buildings.length}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                <Building2 size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #10b981' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Occupied Units</div>
                                <div className="h3 fw-800 text-success mb-0 mt-1">{occupiedCount} <small className="text-muted fs-6 fw-normal">/ {totalUnitsCount}</small></div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                <Home size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #f59e0b' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Available Units</div>
                                <div className="h3 fw-800 text-warning mb-0 mt-1">{availableCount}</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#fffbeb', color: '#f59e0b' }}>
                                <Maximize2 size={24} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-sm-6 col-lg-3">
                    <div className="card border-0 shadow-sm p-4" style={{ borderRadius: '16px', borderLeft: '4px solid #8b5cf6' }}>
                        <div className="d-flex justify-content-between align-items-center">
                            <div>
                                <div className="text-muted small fw-bold text-uppercase">Occupancy Rate</div>
                                <div className="h3 fw-800 text-primary mb-0 mt-1">{occupancyPct}%</div>
                            </div>
                            <div className="p-3 rounded-3" style={{ background: '#f5f3ff', color: '#8b5cf6' }}>
                                <Layers size={24} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="mb-4">
                <ResponsiveTabs activeLabel={activeTab}>
                    {allowedTabs.map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                            onClick={() => { setActiveTab(tab.id); setSearch(''); }}
                        >
                            {tab.icon}
                            {tab.label}
                        </button>
                    ))}
                </ResponsiveTabs>
            </div>

            {/* TAB 1: BUILDINGS */}
            {activeTab === 'Buildings' && (
                <div>
                    {/* Controls Bar */}
                    <div className="card border-0 shadow-sm p-3 mb-4" style={{ borderRadius: '16px' }}>
                        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
                            <div className="d-flex align-items-center gap-2 flex-grow-1" style={{ maxWidth: '420px' }}>
                                <div className="input-group">
                                    <span className="input-group-text bg-white border-end-0" style={{ borderRadius: '10px 0 0 10px' }}>
                                        <Search size={16} className="text-muted" />
                                    </span>
                                    <input 
                                        type="text" 
                                        className="form-control border-start-0" 
                                        placeholder="Search building name or address..." 
                                        style={{ borderRadius: '0 10px 10px 0' }}
                                        value={buildingSearch}
                                        onChange={e => setBuildingSearch(e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="d-flex align-items-center gap-2">
                                <span className="text-muted small fw-semibold me-1">View:</span>
                                <div className="btn-group shadow-sm" style={{ borderRadius: '10px', overflow: 'hidden' }}>
                                    <button 
                                        className={`btn btn-sm ${buildingViewMode === 'grid' ? 'btn-primary' : 'btn-light border'}`}
                                        style={{ padding: '6px 14px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                                        onClick={() => setBuildingViewMode('grid')}
                                    >
                                        <LayoutGrid size={15} /> Showcase
                                    </button>
                                    <button 
                                        className={`btn btn-sm ${buildingViewMode === 'table' ? 'btn-primary' : 'btn-light border'}`}
                                        style={{ padding: '6px 14px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                                        onClick={() => setBuildingViewMode('table')}
                                    >
                                        <List size={15} /> Data Table
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Grid Mode: Interactive Building Showcase Cards */}
                    {buildingViewMode === 'grid' && (
                        <div>
                            {filteredBuildings.length === 0 ? (
                                <div className="card border-0 shadow-sm text-center py-5" style={{ borderRadius: '16px' }}>
                                    <div className="card-body">
                                        <div className="p-3 rounded-circle d-inline-flex mb-3" style={{ background: '#f1f5f9', color: '#64748b' }}>
                                            <Building2 size={36} />
                                        </div>
                                        <h5 className="fw-bold text-dark">No Buildings Found</h5>
                                        <p className="text-muted small mb-3">No property records match your search criteria.</p>
                                        {buildingSearch && (
                                            <button className="btn btn-sm btn-outline-secondary me-2" onClick={() => setBuildingSearch('')}>
                                                Clear Search
                                            </button>
                                        )}
                                        <button 
                                            className="btn btn-sm btn-primary" 
                                            onClick={() => { setBuildingForm({ id: null, name: '', location: '' }); setShowBuildingModal(true); }}
                                        >
                                            <Plus size={14} className="me-1" /> Add New Building
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="row g-4">
                                    {filteredBuildings.map(b => {
                                        const bUnits = units.filter(u => u.buildingId === b.id);
                                        const totalBldUnits = b.totalUnits !== undefined ? b.totalUnits : bUnits.length;
                                        const occUnits = b.occupiedUnits !== undefined ? b.occupiedUnits : bUnits.filter(u => u.status === 'Occupied').length;
                                        const availUnits = b.availableUnits !== undefined ? b.availableUnits : bUnits.filter(u => u.status === 'Available').length;
                                        const occRate = totalBldUnits > 0 ? Math.round((occUnits / totalBldUnits) * 100) : 0;
                                        const monthlyRentRoll = bUnits.filter(u => u.status === 'Occupied').reduce((sum, u) => sum + (parseFloat(u.price) || 0), 0);
                                        const potentialRentRoll = bUnits.reduce((sum, u) => sum + (parseFloat(u.price) || 0), 0);

                                        return (
                                            <div key={b.id} className="col-md-6 col-xl-4">
                                                <div 
                                                    className="card border-0 shadow-sm h-100 property-card"
                                                    style={{ 
                                                        borderRadius: '18px', 
                                                        overflow: 'hidden',
                                                        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                                                        border: '1px solid #e2e8f0',
                                                        background: '#ffffff',
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        cursor: 'pointer'
                                                    }}
                                                    onClick={() => { setSelectedBuilding(b); setShowBuildingDetailsModal(true); }}
                                                    title="Click to view building details and manage units"
                                                >
                                                    {/* Top Accent Strip */}
                                                    <div style={{ 
                                                        height: '5px', 
                                                        background: occRate >= 80 
                                                            ? 'linear-gradient(90deg, #10b981, #059669)' 
                                                            : occRate > 0 
                                                            ? 'linear-gradient(90deg, #3b82f6, #0284c7)' 
                                                            : 'linear-gradient(90deg, #94a3b8, #cbd5e1)' 
                                                    }} />

                                                    <div className="card-body p-4 d-flex flex-column flex-grow-1">
                                                        {/* Header: Building Icon, Name, Address & ID Badge */}
                                                        <div className="d-flex justify-content-between align-items-start mb-3 gap-2">
                                                            <div className="d-flex align-items-center gap-3">
                                                                <div 
                                                                    className="rounded-3 p-3 d-flex align-items-center justify-content-center shadow-sm"
                                                                    style={{ 
                                                                        background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', 
                                                                        color: '#ffffff',
                                                                        width: '46px',
                                                                        height: '46px',
                                                                        flexShrink: 0
                                                                    }}
                                                                >
                                                                    <Building2 size={24} />
                                                                </div>
                                                                <div>
                                                                    <h5 className="fw-800 text-dark mb-1">
                                                                        {b.name}
                                                                    </h5>
                                                                    <div className="text-muted small d-flex align-items-center gap-1">
                                                                        <MapPin size={13} className="text-secondary" />
                                                                        <span>{b.location || 'Location not specified'}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <span className="badge bg-light text-muted border px-2 py-1" style={{ borderRadius: '6px', fontSize: '11px' }}>
                                                                #{b.id}
                                                            </span>
                                                        </div>

                                                        {/* Occupancy Rate & Progress Bar */}
                                                        <div className="mb-3 p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                                                            <div className="d-flex justify-content-between align-items-center mb-1.5">
                                                                <span className="small text-muted fw-bold text-uppercase" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>Occupancy Rate</span>
                                                                <span className={`badge fw-bold px-2 py-1 ${occRate >= 80 ? 'bg-success text-white' : occRate > 40 ? 'bg-primary text-white' : 'bg-secondary text-white'}`} style={{ borderRadius: '6px' }}>
                                                                    {occRate}% Occupied
                                                                </span>
                                                            </div>
                                                            <div className="progress" style={{ height: '8px', borderRadius: '4px', background: '#e2e8f0', overflow: 'hidden' }}>
                                                                <div 
                                                                    className="progress-bar bg-success" 
                                                                    role="progressbar" 
                                                                    style={{ width: `${occRate}%` }}
                                                                    title={`Occupied: ${occUnits} units`}
                                                                />
                                                                <div 
                                                                    className="progress-bar bg-warning" 
                                                                    role="progressbar" 
                                                                    style={{ width: `${totalBldUnits > 0 ? (availUnits / totalBldUnits) * 100 : 0}%` }}
                                                                    title={`Available: ${availUnits} units`}
                                                                />
                                                            </div>
                                                        </div>

                                                        {/* Unit Statistics Pills */}
                                                        <div className="row g-2 text-center mb-3">
                                                            <div className="col-4">
                                                                <div className="p-2 rounded-2" style={{ background: '#f1f5f9' }}>
                                                                    <div className="text-muted small" style={{ fontSize: '11px' }}>Total Units</div>
                                                                    <div className="fw-800 fs-6 text-dark">{totalBldUnits}</div>
                                                                </div>
                                                            </div>
                                                            <div className="col-4">
                                                                <div className="p-2 rounded-2" style={{ background: '#ecfdf5', color: '#059669' }}>
                                                                    <div className="small fw-semibold" style={{ fontSize: '11px' }}>Occupied</div>
                                                                    <div className="fw-800 fs-6">{occUnits}</div>
                                                                </div>
                                                            </div>
                                                            <div className="col-4">
                                                                <div className="p-2 rounded-2" style={{ background: '#fffbeb', color: '#b45309' }}>
                                                                    <div className="small fw-semibold" style={{ fontSize: '11px' }}>Available</div>
                                                                    <div className="fw-800 fs-6">{availUnits}</div>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Financial Rent Roll Summary */}
                                                        <div className="p-2.5 rounded-2 d-flex justify-content-between align-items-center mb-3" style={{ background: '#eff6ff', border: '1px solid #dbeafe' }}>
                                                            <div>
                                                                <div className="text-secondary small fw-medium" style={{ fontSize: '11px' }}>Monthly Rent Roll</div>
                                                                <div className="fw-800 text-primary fs-6">ETB {Number(monthlyRentRoll).toLocaleString()}</div>
                                                            </div>
                                                            <div className="text-end text-muted small" style={{ fontSize: '11px' }}>
                                                                <div>Potential Rent:</div>
                                                                <div className="fw-semibold">ETB {Number(potentialRentRoll).toLocaleString()}</div>
                                                            </div>
                                                        </div>

                                                        {/* Unit Spaces Preview Chips */}
                                                        {bUnits.length > 0 && (
                                                            <div className="mb-3">
                                                                <div className="text-muted small mb-1.5 fw-medium" style={{ fontSize: '11px' }}>Spaces / Units Preview:</div>
                                                                <div className="d-flex flex-wrap gap-1">
                                                                    {bUnits.slice(0, 6).map(u => (
                                                                        <span 
                                                                            key={u.id}
                                                                            className={`badge border ${u.status === 'Occupied' ? 'bg-light text-dark' : 'bg-warning-subtle text-warning border-warning-subtle'}`}
                                                                            style={{ borderRadius: '6px', fontSize: '11px', padding: '3px 7px' }}
                                                                            title={`${u.name} (${u.status})`}
                                                                        >
                                                                            <span style={{ 
                                                                                display: 'inline-block', 
                                                                                width: '6px', 
                                                                                height: '6px', 
                                                                                borderRadius: '50%', 
                                                                                marginRight: '4px',
                                                                                background: u.status === 'Occupied' ? '#10b981' : u.status === 'Available' ? '#f59e0b' : '#94a3b8' 
                                                                            }} />
                                                                            {u.name}
                                                                        </span>
                                                                    ))}
                                                                    {bUnits.length > 6 && (
                                                                        <span className="badge bg-light text-muted border" style={{ borderRadius: '6px', fontSize: '11px', padding: '3px 7px' }}>
                                                                            +{bUnits.length - 6} more
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}

                                                        {/* Card Bottom CTA Actions */}
                                                        <div className="mt-auto pt-3 border-top d-flex gap-2" onClick={e => e.stopPropagation()}>
                                                            <button 
                                                                className="btn btn-sm btn-outline-primary d-flex align-items-center justify-content-center gap-1.5 flex-grow-1 fw-bold"
                                                                style={{ borderRadius: '8px', padding: '7px 12px' }}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setFilterBuilding(String(b.id));
                                                                    setActiveTab('Units');
                                                                }}
                                                                title="Manage and explore units in this building"
                                                            >
                                                                <span>Explore Units ({totalBldUnits})</span>
                                                                <ChevronRight size={14} />
                                                            </button>
                                                            <button 
                                                                className="btn btn-sm btn-light border d-flex align-items-center gap-1"
                                                                style={{ borderRadius: '8px', padding: '7px 11px', color: '#0369a1' }}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setUnitForm({ id: null, buildingId: b.id, name: '', status: 'Available', unitTypeId: unitTypes[0]?.id || '', size: '', price: '' });
                                                                    setShowUnitModal(true);
                                                                }}
                                                                title="Add a new unit space to this building"
                                                            >
                                                                <Plus size={14} />
                                                                <span className="small fw-semibold">Unit</span>
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Table Mode: Full Data Table with Export */}
                    {buildingViewMode === 'table' && (
                        <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                            <div className="card-body p-4">
                                <div key={`bldg-dt-${buildings.length}`} className="table-responsive">
                                    <table ref={buildingsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                        <thead>
                                            <tr className="text-muted small text-uppercase">
                                                <th>ID</th>
                                                <th>Building Name</th>
                                                <th>Location / Address</th>
                                                <th>Total Units</th>
                                                <th>Occupied</th>
                                                <th>Available</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {buildings.map(b => (
                                                <tr 
                                                    key={b.id}
                                                    data-id={b.id}
                                                    style={{ cursor: 'pointer' }}
                                                    onClick={() => { setSelectedBuilding(b); setShowBuildingDetailsModal(true); }}
                                                    title="Click to view building details and manage units"
                                                >
                                                    <td className="fw-bold text-secondary">#{b.id}</td>
                                                    <td className="fw-bold text-dark flex items-center gap-2">
                                                        <Building2 size={16} className="text-primary" /> {b.name}
                                                    </td>
                                                    <td className="text-muted small">
                                                        <MapPin size={13} className="me-1 inline" /> {b.location || '—'}
                                                    </td>
                                                    <td><span className="badge bg-light text-dark border px-2 py-1">{b.totalUnits || 0}</span></td>
                                                    <td><span className="badge bg-success-subtle text-success border px-2 py-1">{b.occupiedUnits || 0}</span></td>
                                                    <td><span className="badge bg-warning-subtle text-warning border px-2 py-1">{b.availableUnits || 0}</span></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2: UNITS */}
            {activeTab === 'Units' && (
                <div>
                    {/* Controls & Filter Bar */}
                    <div className="card border-0 shadow-sm p-3 mb-4" style={{ borderRadius: '16px' }}>
                        <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3">
                            {/* Search & Building Filter */}
                            <div className="d-flex flex-wrap align-items-center gap-2 flex-grow-1">
                                <div className="input-group" style={{ minWidth: '220px', maxWidth: '340px' }}>
                                    <span className="input-group-text bg-white border-end-0" style={{ borderRadius: '10px 0 0 10px' }}>
                                        <Search size={16} className="text-muted" />
                                    </span>
                                    <input 
                                        type="text" 
                                        className="form-control border-start-0" 
                                        placeholder="Search unit, tenant, space..." 
                                        style={{ borderRadius: '0 10px 10px 0' }}
                                        value={unitSearch}
                                        onChange={e => setUnitSearch(e.target.value)}
                                    />
                                </div>
                                <select 
                                    className="form-select form-select-sm" 
                                    style={{ width: '180px', borderRadius: '10px', height: '38px' }}
                                    value={filterBuilding}
                                    onChange={e => setFilterBuilding(e.target.value)}
                                >
                                    <option value="ALL">All Buildings ({buildings.length})</option>
                                    {buildings.map(b => (
                                        <option key={b.id} value={b.id}>{b.name}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Status Pills & View Mode */}
                            <div className="d-flex flex-wrap align-items-center gap-2">
                                <div className="btn-group btn-group-sm" style={{ borderRadius: '8px', overflow: 'hidden' }}>
                                    <button 
                                        className={`btn ${filterStatus === 'ALL' ? 'btn-secondary text-white' : 'btn-light border'}`}
                                        onClick={() => setFilterStatus('ALL')}
                                    >
                                        Active ({totalUnitsCount})
                                    </button>
                                    <button 
                                        className={`btn ${filterStatus === 'Available' ? 'btn-warning text-dark fw-bold' : 'btn-light border'}`}
                                        onClick={() => setFilterStatus('Available')}
                                    >
                                        Available ({availableCount})
                                    </button>
                                    <button 
                                        className={`btn ${filterStatus === 'Occupied' ? 'btn-success text-white fw-bold' : 'btn-light border'}`}
                                        onClick={() => setFilterStatus('Occupied')}
                                    >
                                        Occupied ({occupiedCount})
                                    </button>
                                    <button 
                                        className={`btn ${filterStatus === 'Archived' ? 'btn-dark text-white fw-bold' : 'btn-light border text-muted'}`}
                                        onClick={() => setFilterStatus('Archived')}
                                        title="Units archived due to size changes, remodeling, or space restructuring"
                                    >
                                        <Archive size={12} className="me-1 inline" />
                                        Archived ({archivedUnitsCount})
                                    </button>
                                </div>

                                {/* View Mode Switch */}
                                <div className="btn-group btn-group-sm shadow-sm ms-lg-2" style={{ borderRadius: '8px', overflow: 'hidden' }}>
                                    <button 
                                        className={`btn ${unitViewMode === 'grid' ? 'btn-primary' : 'btn-light border'}`}
                                        style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
                                        onClick={() => setUnitViewMode('grid')}
                                    >
                                        <LayoutGrid size={14} /> Showcase
                                    </button>
                                    <button 
                                        className={`btn ${unitViewMode === 'table' ? 'btn-primary' : 'btn-light border'}`}
                                        style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
                                        onClick={() => setUnitViewMode('table')}
                                    >
                                        <List size={14} /> Table
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Grid Mode: Interactive Unit Showcase Cards */}
                    {unitViewMode === 'grid' && (
                        <div>
                            {filteredUnits.length === 0 ? (
                                <div className="card border-0 shadow-sm text-center py-5" style={{ borderRadius: '16px' }}>
                                    <div className="card-body">
                                        <div className="p-3 rounded-circle d-inline-flex mb-3" style={{ background: '#f1f5f9', color: '#64748b' }}>
                                            <Home size={36} />
                                        </div>
                                        <h5 className="fw-bold text-dark">No Units Found</h5>
                                        <p className="text-muted small mb-3">No unit spaces match the selected filters or search terms.</p>
                                        {(unitSearch || filterBuilding !== 'ALL' || filterStatus !== 'ALL') && (
                                            <button 
                                                className="btn btn-sm btn-outline-secondary me-2" 
                                                onClick={() => { setUnitSearch(''); setFilterBuilding('ALL'); setFilterStatus('ALL'); }}
                                            >
                                                Reset Filters
                                            </button>
                                        )}
                                        <button 
                                            className="btn btn-sm btn-primary" 
                                            onClick={() => { setUnitForm({ id: null, buildingId: buildings[0]?.id || '', name: '', status: 'Available', unitTypeId: unitTypes[0]?.id || '', size: '', price: '' }); setShowUnitModal(true); }}
                                        >
                                            <Plus size={14} className="me-1" /> Add New Unit Space
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="row g-3">
                                    {filteredUnits.map(u => (
                                        <div key={u.id} className="col-sm-6 col-lg-4 col-xl-3">
                                            <div 
                                                className="card border-0 shadow-sm h-100 unit-card"
                                                style={{ 
                                                    borderRadius: '16px', 
                                                    overflow: 'hidden',
                                                    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                                                    border: '1px solid #e2e8f0',
                                                    background: '#ffffff',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    cursor: 'pointer'
                                                }}
                                                onClick={() => { setSelectedUnit(u); setShowUnitDetailsModal(true); }}
                                                title="Click to view details and edit unit space"
                                            >
                                                {/* Top Status Accent Line */}
                                                <div style={{ 
                                                    height: '4px', 
                                                    background: u.isArchived 
                                                        ? '#64748b'
                                                        : u.status === 'Occupied' 
                                                        ? '#10b981' 
                                                        : u.status === 'Available' 
                                                        ? '#f59e0b' 
                                                        : u.status === 'Maintenance' 
                                                        ? '#ef4444' 
                                                        : '#8b5cf6' 
                                                }} />

                                                <div className="card-body p-3.5 d-flex flex-column flex-grow-1">
                                                    {/* Unit Name & Status Badge */}
                                                    <div className="d-flex justify-content-between align-items-start mb-2">
                                                        <div>
                                                            <h5 className="fw-800 text-dark mb-0 d-flex align-items-center gap-1.5">
                                                                {u.name}
                                                            </h5>
                                                            <div className="text-muted small mt-0.5 d-flex align-items-center gap-1">
                                                                <Building2 size={12} className="text-primary" />
                                                                <span>{u.buildingName}</span>
                                                            </div>
                                                        </div>
                                                        {u.isArchived ? (
                                                            <span className="badge fw-semibold d-inline-flex align-items-center gap-1 bg-secondary text-white" style={{ borderRadius: '8px', padding: '4px 8px', fontSize: '11px' }}>
                                                                <Archive size={11} /> Archived
                                                            </span>
                                                        ) : (
                                                            <span className={`badge fw-semibold d-inline-flex align-items-center gap-1 ${
                                                                u.status === 'Occupied' ? 'bg-success-subtle text-success border border-success-subtle' :
                                                                u.status === 'Available' ? 'bg-warning-subtle text-warning border border-warning-subtle' :
                                                                u.status === 'Maintenance' ? 'bg-danger-subtle text-danger border border-danger-subtle' :
                                                                'bg-secondary-subtle text-secondary border'
                                                            }`} style={{ borderRadius: '8px', padding: '4px 8px', fontSize: '11px' }}>
                                                                <span style={{ 
                                                                    width: '6px', 
                                                                    height: '6px', 
                                                                    borderRadius: '50%', 
                                                                    background: u.status === 'Occupied' ? '#10b981' : u.status === 'Available' ? '#f59e0b' : '#ef4444' 
                                                                }} />
                                                                {u.status}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Classification & Floor Area Specs */}
                                                    <div className="d-flex align-items-center gap-2 mb-3 mt-1 text-muted small">
                                                        <span className="badge bg-light text-dark border fw-normal" style={{ borderRadius: '6px', fontSize: '11px' }}>
                                                            <Tag size={10} className="me-1 inline" />
                                                            {u.unitTypeName || 'Standard'}
                                                        </span>
                                                        {u.size && (
                                                            <span className="badge bg-light text-secondary border fw-normal" style={{ borderRadius: '6px', fontSize: '11px' }}>
                                                                <Maximize2 size={10} className="me-1 inline" />
                                                                {u.size} m²
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Monthly Rental Price */}
                                                    <div className="p-2.5 rounded-3 mb-3" style={{ background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                                                        <div className="text-muted small fw-medium" style={{ fontSize: '11px' }}>Base Monthly Rental Rate</div>
                                                        <div className="d-flex align-items-baseline gap-1 mt-0.5">
                                                            <span className="fw-800 fs-5 text-primary">ETB {Number(u.price).toLocaleString()}</span>
                                                            <span className="text-muted small" style={{ fontSize: '11px' }}>/ mo</span>
                                                        </div>
                                                    </div>

                                                    {/* Tenant & Occupancy Status Box */}
                                                    <div className="mb-3">
                                                        {u.isArchived ? (
                                                            <div className="p-2.5 rounded-3" style={{ background: '#f8fafc', border: '1px dashed #cbd5e1' }}>
                                                                <div className="d-flex align-items-center gap-1.5 text-secondary small fw-bold mb-1" style={{ fontSize: '11px' }}>
                                                                    <Archive size={12} className="text-secondary" />
                                                                    <span>Archived Space Record</span>
                                                                </div>
                                                                <div className="text-dark small fw-medium text-truncate" title={u.archiveReason || 'Preserved for historical contracts'}>
                                                                    {u.archiveReason || 'Preserved for historical records'}
                                                                </div>
                                                                <div className="text-muted mt-1" style={{ fontSize: '11px' }}>
                                                                    {u.archivedAt ? `Archived: ${new Date(u.archivedAt).toLocaleDateString()}` : 'Archived (Preserved)'}
                                                                </div>
                                                            </div>
                                                        ) : u.status === 'Occupied' ? (
                                                            <div className="p-2.5 rounded-3" style={{ background: '#eff6ff', border: '1px solid #dbeafe' }}>
                                                                <div className="d-flex align-items-center gap-1.5 text-secondary small fw-bold mb-1" style={{ fontSize: '11px' }}>
                                                                    <User size={12} className="text-primary" />
                                                                    <span>Current Tenant</span>
                                                                </div>
                                                                <div className="fw-bold text-dark text-truncate" title={u.tenantCompanyName || u.tenantContactName}>
                                                                    {u.tenantCompanyName || u.tenantContactName || 'Occupied (Contract Active)'}
                                                                </div>
                                                                {u.tenantPhone && (
                                                                    <div className="text-muted small d-flex align-items-center gap-1 mt-0.5" style={{ fontSize: '11px' }}>
                                                                        <Phone size={10} />
                                                                        <span>{u.tenantPhone}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : u.status === 'Available' ? (
                                                            <div className="p-2.5 rounded-3 text-center" style={{ background: '#ecfdf5', border: '1px dashed #a7f3d0' }}>
                                                                <div className="text-success small fw-bold">🟢 Vacant & Available</div>
                                                                <div className="text-muted small" style={{ fontSize: '11px' }}>Ready for new tenant lease</div>
                                                            </div>
                                                        ) : (
                                                            <div className="p-2.5 rounded-3 text-center" style={{ background: '#fffbeb', border: '1px dashed #fde68a' }}>
                                                                <div className="text-warning small fw-bold">⚠️ {u.status}</div>
                                                                <div className="text-muted small" style={{ fontSize: '11px' }}>Not available for leasing</div>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {/* Footer Info */}
                                                    <div className="mt-auto pt-2.5 border-top d-flex justify-content-between align-items-center">
                                                        <span className="text-muted small" style={{ fontSize: '11px' }}>Click card to view & edit</span>
                                                        <span className="text-muted font-monospace small" style={{ fontSize: '11px' }}>#{u.id}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Table Mode: Full Data Table with Export */}
                    {unitViewMode === 'table' && (
                        <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                            <div className="card-body p-4">
                                <div key={`units-dt-${filterBuilding}-${filterStatus}-${filteredUnits.length}`} className="table-responsive">
                                    <table ref={unitsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                        <thead>
                                            <tr className="text-muted small text-uppercase">
                                                <th>Unit Name</th>
                                                <th>Building</th>
                                                <th>Type</th>
                                                <th>Size (sqm)</th>
                                                <th>Rental Price</th>
                                                <th>Status</th>
                                                <th>Current Tenant</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredUnits.map(u => (
                                                <tr 
                                                    key={u.id}
                                                    data-id={u.id}
                                                    style={{ cursor: 'pointer' }}
                                                    onClick={() => { setSelectedUnit(u); setShowUnitDetailsModal(true); }}
                                                    title="Click to view details and edit unit"
                                                >
                                                    <td className="fw-bold text-dark">{u.name}</td>
                                                    <td className="text-muted">{u.buildingName}</td>
                                                    <td><span className="badge bg-light text-dark border">{u.unitTypeName || 'Standard'}</span></td>
                                                    <td>{u.size ? `${u.size} m²` : '—'}</td>
                                                    <td className="fw-bold text-primary">ETB {Number(u.price).toLocaleString()}</td>
                                                    <td>
                                                        {u.isArchived ? (
                                                            <span className="badge bg-secondary d-inline-flex align-items-center gap-1">
                                                                <Archive size={11} /> Archived
                                                            </span>
                                                        ) : (
                                                            <span className={`badge ${u.status === 'Occupied' ? 'bg-success' : u.status === 'Available' ? 'bg-warning text-dark' : 'bg-secondary'}`}>
                                                                {u.status}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="small">
                                                        {u.isArchived ? (
                                                            <div className="text-muted small fst-italic" title={u.archiveReason || 'Preserved archive'}>
                                                                <Archive size={11} className="me-1 inline" /> {u.archiveReason || 'Archived Space'}
                                                            </div>
                                                        ) : u.tenantCompanyName ? (
                                                            <div>
                                                                <span className="fw-bold text-dark">{u.tenantCompanyName}</span>
                                                                <div className="text-muted">{u.tenantPhone}</div>
                                                            </div>
                                                        ) : <span className="text-muted italic">Vacant</span>}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* TAB 3: UNIT TYPES */}
            {activeTab === 'UnitTypes' && (
                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                    <div className="card-body p-4">
                        <div key={`types-dt-${unitTypes.length}`} className="table-responsive" style={{ maxWidth: '800px' }}>
                            <table ref={typesTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr className="text-muted small text-uppercase">
                                        <th>ID</th>
                                        <th>Unit Classification Name</th>
                                        <th>Units Count</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {unitTypes.map(t => (
                                        <tr 
                                            key={t.id}
                                            data-id={t.id}
                                            style={{ cursor: 'pointer' }}
                                            onClick={() => { setSelectedType(t); setShowTypeDetailsModal(true); }}
                                            title="Click to view and edit classification"
                                        >
                                            <td className="fw-bold text-secondary">#{t.id}</td>
                                            <td className="fw-bold text-dark">{t.name}</td>
                                            <td><span className="badge bg-light text-dark border px-2.5 py-1">{t.unitCount || 0} units</span></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Add/Edit Building */}
            {showBuildingModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowBuildingModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '480px' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">{buildingForm.id ? 'Edit Building' : 'Add New Building'}</h5>
                            <button className="close-btn-premium" onClick={() => setShowBuildingModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSaveBuilding} className="modern-form p-4">
                            <div className="form-group mb-3">
                                <label className="form-label">Building Name *</label>
                                <input className="modern-input" value={buildingForm.name} onChange={e => setBuildingForm({ ...buildingForm, name: e.target.value })} required placeholder="e.g. Enin Plaza Tower A" />
                            </div>
                            <div className="form-group mb-4">
                                <label className="form-label">Location / Address</label>
                                <input className="modern-input" value={buildingForm.location || ''} onChange={e => setBuildingForm({ ...buildingForm, location: e.target.value })} placeholder="e.g. Bole Medhanialem, Addis Ababa" />
                            </div>
                            <div className="d-flex justify-content-end gap-2">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowBuildingModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary">Save Building</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Add/Edit Unit */}
            {showUnitModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowUnitModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '540px' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">{unitForm.id ? 'Edit Unit Space' : 'Add New Unit Space'}</h5>
                            <button className="close-btn-premium" onClick={() => setShowUnitModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSaveUnit} className="modern-form p-4">
                            <div className="row g-3">
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Building *</label>
                                        <select className="modern-input" value={unitForm.buildingId} onChange={e => setUnitForm({ ...unitForm, buildingId: e.target.value })} required>
                                            <option value="">Select Building</option>
                                            {buildings.map(b => (
                                                <option key={b.id} value={b.id}>{b.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Unit Number / Name *</label>
                                        <input className="modern-input" value={unitForm.name} onChange={e => setUnitForm({ ...unitForm, name: e.target.value })} required placeholder="e.g. Unit 302, Shop G-05" />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Unit Type</label>
                                        <select className="modern-input" value={unitForm.unitTypeId || ''} onChange={e => setUnitForm({ ...unitForm, unitTypeId: e.target.value })}>
                                            <option value="">Select Classification</option>
                                            {unitTypes.map(ut => (
                                                <option key={ut.id} value={ut.id}>{ut.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Status</label>
                                        <select className="modern-input" value={unitForm.status} onChange={e => setUnitForm({ ...unitForm, status: e.target.value })}>
                                            <option value="Available">Available</option>
                                            <option value="Occupied">Occupied</option>
                                            <option value="Maintenance">Maintenance</option>
                                            <option value="Reserved">Reserved</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Floor Area Size (m²)</label>
                                        <input type="number" step="0.01" className="modern-input" value={unitForm.size || ''} onChange={e => setUnitForm({ ...unitForm, size: e.target.value })} placeholder="e.g. 75.5" />
                                    </div>
                                </div>
                                <div className="col-md-6">
                                    <div className="form-group">
                                        <label className="form-label">Base Monthly Rental Price (ETB) *</label>
                                        <input type="number" step="0.01" className="modern-input" value={unitForm.price || ''} onChange={e => setUnitForm({ ...unitForm, price: e.target.value })} required placeholder="e.g. 35000" />
                                    </div>
                                </div>
                                {unitForm.id && (
                                    <div className="col-12">
                                        <div className="p-2.5 rounded-3 bg-light border d-flex align-items-center justify-content-between">
                                            <div className="small text-muted">
                                                <Archive size={13} className="me-1 inline text-secondary" />
                                                <strong>Unit Resizing or Remodeling?</strong> If this unit's size has fundamentally changed and you wish to preserve prior contract lease terms, consider using the <strong>Archive</strong> option to preserve audit records.
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="d-flex justify-content-end gap-2 mt-4">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowUnitModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary">Save Unit</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Archive Unit Space */}
            {showArchiveModal && archiveTargetUnit && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowArchiveModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '520px', borderRadius: '18px', overflow: 'hidden' }}>
                        <div className="modal-header-premium" style={{ background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)' }}>
                            <div className="d-flex align-items-center gap-2 text-white">
                                <div className="p-2 rounded-3 bg-white bg-opacity-10 text-white">
                                    <Archive size={18} />
                                </div>
                                <div>
                                    <h5 className="modal-title-premium mb-0 text-white">Archive Unit Space</h5>
                                    <small className="text-white-50">Safely preserve history when unit size changes or remodels</small>
                                </div>
                            </div>
                            <button className="close-btn-premium text-white" onClick={() => setShowArchiveModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleArchiveUnit} className="modern-form p-4">
                            {/* Target Unit Summary Card */}
                            <div className="p-3 rounded-3 mb-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                <div className="d-flex justify-content-between align-items-center">
                                    <div>
                                        <span className="fw-800 fs-6 text-dark">{archiveTargetUnit.name}</span>
                                        <div className="text-muted small">{archiveTargetUnit.buildingName} • {archiveTargetUnit.unitTypeName || 'Standard'}</div>
                                    </div>
                                    <div className="text-end">
                                        <span className="badge bg-primary-subtle text-primary border px-2.5 py-1">
                                            Current Size: {archiveTargetUnit.size || 0} m²
                                        </span>
                                        <div className="text-muted small mt-1">ETB {Number(archiveTargetUnit.price).toLocaleString()}/mo</div>
                                    </div>
                                </div>
                            </div>

                            <div className="alert alert-info border-0 d-flex gap-2 p-3 mb-3" style={{ borderRadius: '12px', fontSize: '13px' }}>
                                <Sparkles size={18} className="text-primary flex-shrink-0 mt-0.5" />
                                <div>
                                    <strong>Why Archive?</strong> When unit dimensions increase or decrease (due to partitioning, remodeling, or structural changes), archiving the old unit configuration keeps past contracts and invoices intact while freeing the space from future leasing.
                                </div>
                            </div>

                            <div className="form-group mb-3">
                                <label className="form-label fw-bold">Reason for Archiving *</label>
                                <input 
                                    className="modern-input" 
                                    value={archiveReason} 
                                    onChange={e => setArchiveReason(e.target.value)} 
                                    required 
                                    placeholder="e.g. Unit size modified from 50m² to 75m²" 
                                />
                                {/* Quick suggestion chips */}
                                <div className="d-flex flex-wrap gap-1.5 mt-2">
                                    {[
                                        'Unit size modified / resized',
                                        'Partitioned into smaller units',
                                        'Merged with adjacent unit',
                                        'Building remodeling / renovation'
                                    ].map(reason => (
                                        <button
                                            key={reason}
                                            type="button"
                                            className="btn btn-xs btn-light border text-secondary"
                                            style={{ borderRadius: '6px', fontSize: '11px', padding: '2px 8px' }}
                                            onClick={() => setArchiveReason(reason)}
                                        >
                                            {reason}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Option to create new unit with updated size */}
                            <div className="form-check p-3 rounded-3 mb-4" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                                <input 
                                    className="form-check-input ms-0 me-2" 
                                    type="checkbox" 
                                    id="dupNewSize"
                                    checked={createNewAfterArchive}
                                    onChange={e => setCreateNewAfterArchive(e.target.checked)}
                                />
                                <label className="form-check-label small fw-bold text-dark cursor-pointer" htmlFor="dupNewSize">
                                    Create new unit with updated size immediately after archiving
                                </label>
                                <div className="text-muted small ps-4" style={{ fontSize: '11px' }}>
                                    Pre-fills building & classification so you can quickly enter the new floor area (m²) and rate.
                                </div>
                            </div>

                            <div className="d-flex justify-content-end gap-2">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowArchiveModal(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn-modern btn-dark d-flex align-items-center gap-1.5" style={{ background: '#334155', color: '#fff' }}>
                                    <Archive size={15} /> Archive Unit Space
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Add/Edit Unit Type */}
            {showTypeModal && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowTypeModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '420px' }}>
                        <div className="modal-header-premium">
                            <h5 className="modal-title-premium">{typeForm.id ? 'Edit Classification' : 'Add Unit Classification'}</h5>
                            <button className="close-btn-premium" onClick={() => setShowTypeModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSaveType} className="modern-form p-4">
                            <div className="form-group mb-4">
                                <label className="form-label">Classification Name *</label>
                                <input className="modern-input" value={typeForm.name} onChange={e => setTypeForm({ ...typeForm, name: e.target.value })} required placeholder="e.g. Commercial Studio" />
                            </div>
                            <div className="d-flex justify-content-end gap-2">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowTypeModal(false)}>Cancel</button>
                                <button type="submit" className="btn-modern btn-primary">Save Type</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* Modal: View & Manage Unit Details (Like Invoices & Contracts) */}
            {showUnitDetailsModal && selectedUnit && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowUnitDetailsModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '680px', background: '#fff', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        {/* Header Actions Bar (Like Invoices & Contracts) */}
                        <div className="d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2 align-items-center">
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowUnitDetailsModal(false); 
                                        setUnitForm(selectedUnit); 
                                        setShowUnitModal(true); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                </button>
                                {selectedUnit.isArchived ? (
                                    <button 
                                        className="btn-modern btn-secondary" 
                                        onClick={() => { 
                                            setShowUnitDetailsModal(false); 
                                            handleUnarchiveUnit(selectedUnit); 
                                        }} 
                                        style={{ padding: '6px 14px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <ArchiveRestore size={14} style={{ color: '#059669' }} /> Restore Unit
                                    </button>
                                ) : (
                                    <button 
                                        className="btn-modern btn-secondary" 
                                        onClick={() => { 
                                            setShowUnitDetailsModal(false); 
                                            handleOpenArchiveModal(selectedUnit); 
                                        }} 
                                        style={{ padding: '6px 14px', background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    >
                                        <Archive size={14} style={{ color: '#b45309' }} /> Archive Unit
                                    </button>
                                )}
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowUnitDetailsModal(false); 
                                        handleDeleteUnit(selectedUnit.id); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                </button>
                            </div>
                            <button 
                                className="action-btn" 
                                style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px 8px' }} 
                                onClick={() => setShowUnitDetailsModal(false)}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-4" style={{ overflowY: 'auto', flex: 1 }}>
                            {/* Unit Branding Header */}
                            <div className="d-flex justify-content-between align-items-start pb-3 border-bottom mb-3">
                                <div>
                                    <div className="d-flex align-items-center gap-2">
                                        <h4 className="fw-900 text-dark mb-0">{selectedUnit.name}</h4>
                                        {selectedUnit.isArchived ? (
                                            <span className="badge bg-secondary text-white d-inline-flex align-items-center gap-1" style={{ borderRadius: '6px', fontSize: '12px' }}>
                                                <Archive size={12} /> Archived Space
                                            </span>
                                        ) : (
                                            <span className={`badge ${selectedUnit.status === 'Occupied' ? 'bg-success' : selectedUnit.status === 'Available' ? 'bg-warning text-dark' : 'bg-danger text-white'}`} style={{ borderRadius: '6px', fontSize: '12px' }}>
                                                {selectedUnit.status}
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-muted small mt-1 d-flex align-items-center gap-1">
                                        <Building2 size={14} className="text-primary" />
                                        <span className="fw-semibold">{selectedUnit.buildingName}</span>
                                        <span>•</span>
                                        <span>Classification: <strong>{selectedUnit.unitTypeName || 'Standard'}</strong></span>
                                    </div>
                                </div>
                                <div className="text-end">
                                    <span className="badge bg-light text-secondary border px-2.5 py-1 font-monospace">Unit #{selectedUnit.id}</span>
                                </div>
                            </div>

                            {/* Key Unit Metrics Cards */}
                            <div className="row g-3 mb-4">
                                <div className="col-sm-6">
                                    <div className="p-3 rounded-3" style={{ background: '#eff6ff', border: '1px solid #dbeafe' }}>
                                        <div className="text-secondary small fw-medium" style={{ fontSize: '12px' }}>Monthly Base Rent</div>
                                        <div className="fw-900 fs-4 text-primary mt-1">ETB {Number(selectedUnit.price).toLocaleString()}</div>
                                        <div className="text-muted small mt-0.5">VAT inclusive rental base</div>
                                    </div>
                                </div>
                                <div className="col-sm-6">
                                    <div className="p-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                        <div className="text-secondary small fw-medium" style={{ fontSize: '12px' }}>Floor Area / Size</div>
                                        <div className="fw-900 fs-4 text-dark mt-1">{selectedUnit.size ? `${selectedUnit.size} m²` : '—'}</div>
                                        <div className="text-muted small mt-0.5">
                                            {selectedUnit.size && selectedUnit.price ? `~ETB ${(Number(selectedUnit.price) / Number(selectedUnit.size)).toFixed(2)} / m²` : 'Area specification'}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Status & Occupancy / Archive Details Box */}
                            {selectedUnit.isArchived ? (
                                <div className="p-3 rounded-3 mb-3" style={{ background: '#f8fafc', border: '1px dashed #94a3b8' }}>
                                    <div className="d-flex align-items-center gap-2 text-secondary fw-bold small mb-2">
                                        <Archive size={15} />
                                        <span>Archived Unit Record</span>
                                    </div>
                                    <div className="text-dark fw-semibold mb-1">
                                        Reason: <span className="text-muted fw-normal">{selectedUnit.archiveReason || 'Preserved for historical contract records'}</span>
                                    </div>
                                    <div className="text-muted small">
                                        Archived Date: {selectedUnit.archivedAt ? new Date(selectedUnit.archivedAt).toLocaleDateString() : 'N/A'}
                                    </div>
                                    <div className="small text-muted mt-2 pt-2 border-top">
                                        💡 This space is safely preserved so past invoices and lease contracts maintain intact history. You can click <strong>Restore</strong> anytime to reactivate it.
                                    </div>
                                </div>
                            ) : selectedUnit.status === 'Occupied' ? (
                                <div className="p-3 rounded-3 mb-3" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                                    <div className="d-flex align-items-center gap-2 text-success fw-bold small mb-2">
                                        <User size={15} />
                                        <span>Current Tenant & Lease Details</span>
                                    </div>
                                    <div className="row g-2 text-dark small">
                                        <div className="col-sm-6">
                                            <div className="text-muted">Company / Tenant:</div>
                                            <div className="fw-bold">{selectedUnit.tenantCompanyName || selectedUnit.tenantContactName || 'Contract Active'}</div>
                                        </div>
                                        <div className="col-sm-6">
                                            <div className="text-muted">Phone Number:</div>
                                            <div className="fw-semibold">{selectedUnit.tenantPhone || '—'}</div>
                                        </div>
                                        {selectedUnit.tenantTin && (
                                            <div className="col-sm-6">
                                                <div className="text-muted">Tenant TIN:</div>
                                                <div className="font-monospace fw-semibold">{selectedUnit.tenantTin}</div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : selectedUnit.status === 'Available' ? (
                                <div className="p-3 rounded-3 mb-3 text-center" style={{ background: '#ecfdf5', border: '1px dashed #a7f3d0' }}>
                                    <div className="text-success fw-bold">🟢 Vacant & Available for Lease</div>
                                    <div className="text-muted small mt-1">This space is currently ready to be assigned in new Lease Contracts and Invoices.</div>
                                </div>
                            ) : (
                                <div className="p-3 rounded-3 mb-3 text-center" style={{ background: '#fffbeb', border: '1px dashed #fde68a' }}>
                                    <div className="text-warning fw-bold">⚠️ Under {selectedUnit.status}</div>
                                    <div className="text-muted small mt-1">Space is temporarily not available for leasing.</div>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="modal-footer-premium d-flex justify-content-end p-3" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowUnitDetailsModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: View & Manage Building Details (Like Invoices & Contracts) */}
            {showBuildingDetailsModal && selectedBuilding && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowBuildingDetailsModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '720px', background: '#fff', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        {/* Header Actions Bar */}
                        <div className="d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2 align-items-center">
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowBuildingDetailsModal(false); 
                                        setBuildingForm(selectedBuilding); 
                                        setShowBuildingModal(true); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit Building
                                </button>
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowBuildingDetailsModal(false); 
                                        handleDeleteBuilding(selectedBuilding.id); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                </button>
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowBuildingDetailsModal(false); 
                                        setFilterBuilding(String(selectedBuilding.id)); 
                                        setActiveTab('Units'); 
                                    }} 
                                    style={{ padding: '6px 14px', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <ChevronRight size={14} /> Explore Units
                                </button>
                            </div>
                            <button 
                                className="action-btn" 
                                style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px 8px' }} 
                                onClick={() => setShowBuildingDetailsModal(false)}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-4" style={{ overflowY: 'auto', flex: 1 }}>
                            {/* Building Header */}
                            <div className="d-flex justify-content-between align-items-start pb-3 border-bottom mb-3">
                                <div className="d-flex align-items-center gap-3">
                                    <div 
                                        className="rounded-3 p-3 d-flex align-items-center justify-content-center shadow-sm"
                                        style={{ 
                                            background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', 
                                            color: '#ffffff',
                                            width: '48px',
                                            height: '48px',
                                            flexShrink: 0
                                        }}
                                    >
                                        <Building2 size={24} />
                                    </div>
                                    <div>
                                        <h4 className="fw-900 text-dark mb-0">{selectedBuilding.name}</h4>
                                        <div className="text-muted small mt-0.5 d-flex align-items-center gap-1">
                                            <MapPin size={13} className="text-secondary" />
                                            <span>{selectedBuilding.location || 'Location not specified'}</span>
                                        </div>
                                    </div>
                                </div>
                                <span className="badge bg-light text-secondary border px-2.5 py-1 font-monospace">ID #{selectedBuilding.id}</span>
                            </div>

                            {/* Summary KPI Statistics */}
                            {(() => {
                                const bUnits = units.filter(u => u.buildingId === selectedBuilding.id);
                                const totalBldUnits = selectedBuilding.totalUnits !== undefined ? selectedBuilding.totalUnits : bUnits.length;
                                const occUnits = selectedBuilding.occupiedUnits !== undefined ? selectedBuilding.occupiedUnits : bUnits.filter(u => u.status === 'Occupied').length;
                                const availUnits = selectedBuilding.availableUnits !== undefined ? selectedBuilding.availableUnits : bUnits.filter(u => u.status === 'Available').length;
                                const occRate = totalBldUnits > 0 ? Math.round((occUnits / totalBldUnits) * 100) : 0;
                                const monthlyRentRoll = bUnits.filter(u => u.status === 'Occupied').reduce((sum, u) => sum + (parseFloat(u.price) || 0), 0);

                                return (
                                    <>
                                        <div className="row g-2 text-center mb-3">
                                            <div className="col-4">
                                                <div className="p-3 rounded-3" style={{ background: '#f1f5f9' }}>
                                                    <div className="text-muted small">Total Units</div>
                                                    <div className="fw-900 fs-5 text-dark mt-0.5">{totalBldUnits}</div>
                                                </div>
                                            </div>
                                            <div className="col-4">
                                                <div className="p-3 rounded-3" style={{ background: '#ecfdf5', color: '#059669' }}>
                                                    <div className="small fw-semibold">Occupied</div>
                                                    <div className="fw-900 fs-5 mt-0.5">{occUnits} ({occRate}%)</div>
                                                </div>
                                            </div>
                                            <div className="col-4">
                                                <div className="p-3 rounded-3" style={{ background: '#fffbeb', color: '#b45309' }}>
                                                    <div className="small fw-semibold">Available</div>
                                                    <div className="fw-900 fs-5 mt-0.5">{availUnits}</div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="p-3 rounded-3 mb-4" style={{ background: '#eff6ff', border: '1px solid #dbeafe' }}>
                                            <div className="d-flex justify-content-between align-items-center">
                                                <div>
                                                    <div className="text-secondary small fw-medium">Active Monthly Rent Roll</div>
                                                    <div className="fw-900 fs-5 text-primary mt-0.5">ETB {Number(monthlyRentRoll).toLocaleString()}</div>
                                                </div>
                                                <button 
                                                    className="btn btn-sm btn-primary d-flex align-items-center gap-1"
                                                    style={{ borderRadius: '8px' }}
                                                    onClick={() => {
                                                        setShowBuildingDetailsModal(false);
                                                        setUnitForm({ id: null, buildingId: selectedBuilding.id, name: '', status: 'Available', unitTypeId: unitTypes[0]?.id || '', size: '', price: '' });
                                                        setShowUnitModal(true);
                                                    }}
                                                >
                                                    <Plus size={14} /> Add Unit Space
                                                </button>
                                            </div>
                                        </div>

                                        {/* Spaces inside this building */}
                                        <div className="border rounded-3 p-3" style={{ background: '#ffffff' }}>
                                            <div className="fw-bold small text-muted text-uppercase mb-2">Spaces in this Building ({bUnits.length})</div>
                                            {bUnits.length === 0 ? (
                                                <div className="text-muted small py-2 text-center">No unit spaces added yet.</div>
                                            ) : (
                                                <div className="table-responsive" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                                                    <table className="table table-sm table-hover mb-0">
                                                        <thead>
                                                            <tr className="text-muted small">
                                                                <th>Space Name</th>
                                                                <th>Type</th>
                                                                <th>Size</th>
                                                                <th>Rent</th>
                                                                <th>Status</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {bUnits.map(u => (
                                                                <tr 
                                                                    key={u.id} 
                                                                    style={{ cursor: 'pointer' }}
                                                                    onClick={() => {
                                                                        setShowBuildingDetailsModal(false);
                                                                        setSelectedUnit(u);
                                                                        setShowUnitDetailsModal(true);
                                                                    }}
                                                                    title="Click to view unit details"
                                                                >
                                                                    <td className="fw-bold text-dark">{u.name}</td>
                                                                    <td className="small text-muted">{u.unitTypeName || 'Standard'}</td>
                                                                    <td className="small">{u.size ? `${u.size} m²` : '—'}</td>
                                                                    <td className="small fw-semibold text-primary">ETB {Number(u.price).toLocaleString()}</td>
                                                                    <td>
                                                                        {u.isArchived ? (
                                                                            <span className="badge bg-secondary" style={{ fontSize: '10px' }}>Archived</span>
                                                                        ) : (
                                                                            <span className={`badge ${u.status === 'Occupied' ? 'bg-success' : u.status === 'Available' ? 'bg-warning text-dark' : 'bg-secondary'}`} style={{ fontSize: '10px' }}>
                                                                                {u.status}
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </div>
                                    </>
                                );
                            })()}
                        </div>

                        {/* Modal Footer */}
                        <div className="modal-footer-premium d-flex justify-content-end p-3" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowBuildingDetailsModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: View & Manage Unit Type Details (Like Invoices & Contracts) */}
            {showTypeDetailsModal && selectedType && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowTypeDetailsModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: '500px', background: '#fff', padding: 0, borderRadius: '16px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        {/* Header Actions Bar */}
                        <div className="d-flex justify-content-between align-items-center p-3 border-bottom" style={{ background: '#f8fafc', flexShrink: 0 }}>
                            <div className="d-flex gap-2 align-items-center">
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowTypeDetailsModal(false); 
                                        setTypeForm(selectedType); 
                                        setShowTypeModal(true); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Edit2 size={14} style={{ color: '#f59e0b' }} /> Edit
                                </button>
                                <button 
                                    className="btn-modern btn-secondary" 
                                    onClick={() => { 
                                        setShowTypeDetailsModal(false); 
                                        handleDeleteType(selectedType.id); 
                                    }} 
                                    style={{ padding: '6px 14px', background: 'white', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                    <Trash2 size={14} style={{ color: '#ef4444' }} /> Delete
                                </button>
                            </div>
                            <button 
                                className="action-btn" 
                                style={{ background: 'transparent', color: '#64748b', border: 'none', cursor: 'pointer', fontSize: '18px', padding: '4px 8px' }} 
                                onClick={() => setShowTypeDetailsModal(false)}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-4" style={{ overflowY: 'auto', flex: 1 }}>
                            <div className="d-flex justify-content-between align-items-start pb-3 border-bottom mb-3">
                                <div>
                                    <h4 className="fw-900 text-dark mb-1">{selectedType.name}</h4>
                                    <div className="text-muted small">Unit Classification Category</div>
                                </div>
                                <span className="badge bg-light text-secondary border px-2.5 py-1 font-monospace">ID #{selectedType.id}</span>
                            </div>

                            <div className="p-3 rounded-3 mb-3" style={{ background: '#eff6ff', border: '1px solid #dbeafe' }}>
                                <div className="text-secondary small fw-medium">Assigned Units Count</div>
                                <div className="fw-900 fs-4 text-primary mt-1">{selectedType.unitCount || 0} unit(s)</div>
                                <div className="text-muted small mt-0.5">Spaces currently using this classification</div>
                            </div>

                            {/* Units of this type */}
                            {(() => {
                                const typeUnits = units.filter(u => u.unitTypeId === selectedType.id);
                                return typeUnits.length > 0 ? (
                                    <div className="border rounded-3 p-3">
                                        <div className="fw-bold small text-muted text-uppercase mb-2">Spaces with this Classification ({typeUnits.length})</div>
                                        <div className="d-flex flex-wrap gap-1">
                                            {typeUnits.map(u => (
                                                <span 
                                                    key={u.id}
                                                    className="badge bg-light text-dark border p-2"
                                                    style={{ borderRadius: '6px', cursor: 'pointer' }}
                                                    onClick={() => {
                                                        setShowTypeDetailsModal(false);
                                                        setSelectedUnit(u);
                                                        setShowUnitDetailsModal(true);
                                                    }}
                                                    title="Click to view unit details"
                                                >
                                                    {u.buildingName} - {u.name}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                ) : null;
                            })()}
                        </div>

                        {/* Modal Footer */}
                        <div className="modal-footer-premium d-flex justify-content-end p-3" style={{ borderTop: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowTypeDetailsModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Properties;
