import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Plus, Edit2, Trash2, CheckCircle, AlertTriangle, LifeBuoy, X, Settings2, Clock, Check, AlertCircle, ArrowRight, User as UserIcon, List, Eye, Settings, ChevronUp, ChevronDown, Tag, History, Package, Box, FileDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';

const API_BASE = `${API_URL}/tickets`;
const API_DEPS = API_URL;

const SearchableSelect = ({ options, value, onChange, placeholder, isDisabled, className }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
    const wrapperRef = useRef(null);

    useEffect(() => {
        function handleClickOutside(event) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target) && !event.target.closest('.searchable-select-dropdown')) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [wrapperRef]);

    const handleToggle = () => {
        if (!isDisabled) {
            if (!isOpen && wrapperRef.current) {
                const rect = wrapperRef.current.getBoundingClientRect();
                setCoords({
                    top: rect.bottom + window.scrollY,
                    left: rect.left + window.scrollX,
                    width: rect.width
                });
            }
            setIsOpen(!isOpen);
        }
    };

    const filteredOptions = options.filter(opt => 
        (opt.label || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const selectedOption = options.find(opt => opt.value === value);

    const dropdown = isOpen && createPortal(
        <div 
            className="searchable-select-dropdown shadow-lg"
            style={{
                position: 'absolute',
                top: coords.top + 4,
                left: coords.left,
                width: Math.max(coords.width, 220),
                zIndex: 99999,
                background: 'white',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                overflow: 'hidden',
                boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
                animation: 'fadeIn 0.1s ease-out'
            }}
            onClick={e => e.stopPropagation()}
        >
            <div style={{ padding: '8px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                <input 
                    type="text" 
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #e2e8f0', borderRadius: '6px', outline: 'none', fontSize: '13px', color: '#334155' }}
                    placeholder="Search..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    autoFocus
                />
            </div>
            <div className="searchable-select-options" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                {filteredOptions.length > 0 ? (
                    filteredOptions.map(opt => (
                        <div 
                            key={opt.value} 
                            style={{
                                padding: '10px 12px', cursor: 'pointer', fontSize: '13px', transition: 'all 0.2s',
                                background: opt.value === value ? '#eff6ff' : 'transparent',
                                color: opt.value === value ? '#3b82f6' : '#334155',
                                fontWeight: opt.value === value ? '600' : '400'
                            }}
                            className="select-item-opt"
                            onClick={() => {
                                onChange(opt.value);
                                setIsOpen(false);
                                setSearchTerm('');
                            }}
                            onMouseEnter={(e) => { if(opt.value !== value) e.target.style.background = '#f1f5f9'; }}
                            onMouseLeave={(e) => { if(opt.value !== value) e.target.style.background = 'transparent'; }}
                        >
                            {opt.label}
                        </div>
                    ))
                ) : (
                    <div style={{ padding: '15px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>No results found</div>
                )}
            </div>
            <style>{` @keyframes fadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } } `}</style>
        </div>,
        document.body
    );

    return (
        <div ref={wrapperRef} className={`searchable-select-container ${className || ''}`} style={{ position: 'relative', width: '100%' }}>
            <div 
                className={`searchable-select-trigger ${isDisabled ? 'disabled' : ''}`}
                onClick={handleToggle}
                style={{ 
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', 
                    cursor: isDisabled ? 'not-allowed' : 'pointer', minHeight: '38px', padding: '6px 12px',
                    background: isDisabled ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(0,0,0,0.15)', borderRadius: '8px', transition: 'all 0.2s', color: 'inherit'
                }}
            >
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '13px' }}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <span style={{ fontSize: '10px', color: '#94a3b8', display: 'flex', alignItems: 'center' }}>
                    {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </span>
            </div>
            {dropdown}
        </div>
    );
};

const TicketsPage = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('Queue'); // Queue or ServiceOrders

    const [tickets, setTickets] = useState([]);
    const [resolutions, setResolutions] = useState([]);
    const [usersList, setUsersList] = useState([]);
    const [itemsList, setItemsList] = useState([]);
    const [customersList, setCustomersList] = useState([]);
    
    // Modal & Data States
    const [showTicketModal, setShowTicketModal] = useState(false);
    const [showResModal, setShowResModal] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);
    const [ticketFormData, setTicketFormData] = useState({});
    const [resFormData, setResFormData] = useState({ items: [] });
    
    const [notification, setNotification] = useState(null);
    const [dateRange, setDateRange] = useState({ from: '', to: '' });
    const [showColSelector, setShowColSelector] = useState(false);
    const [visibleCols, setVisibleCols] = useState({
        id: true, date: true, customer: true, title: true, priority: true, status: true, owner: true
    });
    const [visibleResCols, setVisibleResCols] = useState({
        id: true, ticket: true, technician: true, status: true, date: true
    });

    const tableRef = useRef(null);
    const resTableRef = useRef(null);
    const dtQueueRef = useRef(null);
    const dtResRef = useRef(null);

    const showNotify = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    const loadData = async () => {
        try {
            const [uR, iR, tR, rR, cR] = await Promise.allSettled([
                axios.get(`${API_DEPS}/users/lookup`),
                axios.get(`${API_DEPS}/inventory/items`),
                axios.get(API_BASE),
                axios.get(`${API_BASE}/resolutions/all`),
                axios.get(`${API_DEPS}/partners/customers`)
            ]);

            if (uR.status === 'fulfilled') setUsersList(uR.value.data);
            if (iR.status === 'fulfilled') setItemsList(iR.value.data);
            if (tR.status === 'fulfilled') setTickets(tR.value.data);
            if (rR.status === 'fulfilled') setResolutions(rR.value.data);
            if (cR.status === 'fulfilled') setCustomersList(cR.value.data);
        } catch (e) { console.error('Error loading ticket data:', e); }
    };

    useEffect(() => { loadData(); }, []);

    const filteredTickets = tickets.filter(t => {
        if (!dateRange.from && !dateRange.to) return true;
        const d = new Date(t.created_at);
        const from = dateRange.from ? new Date(dateRange.from) : null;
        const to = dateRange.to ? new Date(dateRange.to) : null;
        if (from) from.setHours(0,0,0,0);
        if (to) to.setHours(23,59,59,999);
        return (!from || d >= from) && (!to || d <= to);
    });

    const filteredResolutions = resolutions.filter(r => {
        if (!dateRange.from && !dateRange.to) return true;
        const d = new Date(r.createdAt);
        const from = dateRange.from ? new Date(dateRange.from) : null;
        const to = dateRange.to ? new Date(dateRange.to) : null;
        if (from) from.setHours(0,0,0,0);
        if (to) to.setHours(23,59,59,999);
        return (!from || d >= from) && (!to || d <= to);
    });

    // DataTable Init for Queue
    useEffect(() => {
        if (activeTab !== 'Queue') return;
        const t = setTimeout(() => {
            if (tableRef.current && window.$ && window.$.fn.DataTable) {
                dtQueueRef.current = window.$(tableRef.current).DataTable({ 
                    destroy: true,
                    order: [[0, 'desc']], 
                    responsive: true, 
                    dom: 'Blfrtip',
                    pageLength: 10,
                    data: filteredTickets,
                    columns: [
                        { data: 'id', render: d => `<span class="fw-bold">${d}</span>`, visible: visibleCols.id },
                        { 
                            data: 'createdAt', 
                            visible: visibleCols.date,
                            render: d => new Date(d).toLocaleDateString()
                        },
                        { data: 'customerName', visible: visibleCols.customer },
                        { data: 'title', visible: visibleCols.title },
                        { 
                            data: 'priority', 
                            visible: visibleCols.priority,
                            render: d => `<span style="color: ${d === 'High' ? '#ef4444' : '#f59e0b'}; font-weight: 800">${d}</span>`
                        },
                        { 
                            data: 'status', 
                            visible: visibleCols.status,
                            render: d => {
                                const bg = d === 'Open' ? '#fee2e2' : d === 'In Progress' ? '#fef3c7' : d === 'Completed' ? '#dcfce7' : '#f1f5f9';
                                const co = d === 'Open' ? '#ef4444' : d === 'In Progress' ? '#d97706' : d === 'Completed' ? '#16a34a' : '#64748b';
                                return `<span class="badge" style="background: ${bg}; color: ${co}; font-weight: 800">${d}</span>`;
                            }
                        },
                        { data: 'creatorName', visible: visibleCols.owner }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').off('click').on('click', () => {
                            setTicketFormData(data);
                            setShowTicketModal(true);
                        });
                    }
                });
            }
        }, 100);
        return () => {
            clearTimeout(t);
            if (dtQueueRef.current) {
                try { dtQueueRef.current.destroy(); } catch (e) {}
                dtQueueRef.current = null;
            }
        };
    }, [filteredTickets, activeTab, visibleCols]);

    // DataTable Init for Resolutions
    useEffect(() => {
        if (activeTab !== 'ServiceOrders') return;
        const t = setTimeout(() => {
            if (resTableRef.current && window.$ && window.$.fn.DataTable) {
                dtResRef.current = window.$(resTableRef.current).DataTable({ 
                    destroy: true,
                    order: [[0, 'desc']], 
                    responsive: true, 
                    dom: 'Blfrtip',
                    data: filteredResolutions,
                    columns: [
                        { data: 'id', render: d => `<span class="fw-bold text-primary">${d}</span>`, visible: visibleResCols.id },
                        { 
                            data: null, 
                            visible: visibleResCols.ticket,
                            render: (d, t, r) => `${r.ticketId}: ${r.ticketTitle}`
                        },
                        { 
                            data: null, 
                            visible: visibleResCols.technician,
                            render: (d, t, r) => `${r.firstName} ${r.lastName}`
                        },
                        { 
                            data: 'status', 
                            visible: visibleResCols.status,
                            render: d => {
                                const bg = d === 'Completed' ? '#dcfce7' : d === 'Invoiced' ? '#e0f2fe' : '#fef3c7';
                                const co = d === 'Completed' ? '#16a34a' : d === 'Invoiced' ? '#0284c7' : '#d97706';
                                return `<span class="badge" style="background: ${bg}; color: ${co}; font-weight: 800">${d}</span>`;
                            }
                        },
                        { 
                            data: 'createdAt', 
                            visible: visibleResCols.date,
                            render: d => new Date(d).toLocaleDateString()
                        }
                    ],
                    rowCallback: (row, data) => {
                        window.$(row).css('cursor', 'pointer').off('click').on('click', () => {
                            openEditRes(data.id);
                        });
                    }
                });
            }
        }, 100);
        return () => {
            clearTimeout(t);
            if (dtResRef.current) {
                try { dtResRef.current.destroy(); } catch (e) {}
                dtResRef.current = null;
            }
        };
    }, [filteredResolutions, activeTab, visibleResCols]);

    // --- Ticket Handlers ---
    const handleTicketSave = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            if (ticketFormData.id) {
                await axios.put(`${API_BASE}/${ticketFormData.id}`, ticketFormData);
            } else {
                await axios.post(API_BASE, { ...ticketFormData, createdBy: user.id });
            }
            setShowTicketModal(false);
            setTicketFormData({}); // Clear form data
            showNotify('Ticket processed successfully');
            // Slight delay before re-fetch to ensure database commit
            setTimeout(() => loadData(), 200);
        } catch (e) { 
            console.error('Save error:', e);
            showNotify('Error saving ticket', 'error'); 
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const startResolution = (ticket) => {
        setResFormData({
            ticketId: ticket.id,
            ticketTitle: ticket.title,
            problemFound: '',
            status: 'Draft',
            items: [{ itemId: '', taskDescription: '', quantity: 1 }]
        });
        setShowResModal(true);
    };

    const handleStartNewFix = () => {
        setResFormData({
            ticketId: '',
            ticketTitle: '',
            problemFound: '',
            status: 'Draft',
            items: [{ itemId: '', taskDescription: '', quantity: 1 }]
        });
        setShowResModal(true);
    };

    // --- Resolution Handlers ---
    const addResItem = () => setResFormData(prev => ({ ...prev, items: [...prev.items, { itemId: '', taskDescription: '', quantity: 1 }] }));
    const removeResItem = (idx) => setResFormData(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
    const handleResItemChange = (idx, field, val) => {
        const newItems = [...resFormData.items];
        newItems[idx][field] = val;
        setResFormData(prev => ({ ...prev, items: newItems }));
    };

    const handleResSave = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            const payload = { ...resFormData, technicianId: resFormData.technicianId || user.id };
            if (resFormData.id) await axios.put(`${API_BASE}/resolutions/${resFormData.id}`, payload);
            else await axios.post(`${API_BASE}/resolutions`, payload);
            setShowResModal(false);
            showNotify('Service Order saved');
            setTimeout(() => loadData(), 200);
        } catch (e) { 
            console.error('Resolution save error:', e);
            showNotify('Error saving Service Order', 'error'); 
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const openEditRes = async (resId) => {
        try {
            const res = await axios.get(`${API_BASE}/resolutions/${resId}`);
            setResFormData(res.data);
            setShowResModal(true);
        } catch (e) { showNotify('Error loading resolution', 'error'); }
    };

    return (
        <div className="page-relative-root">
            {notification && (
                <div style={{ position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999, background: notification.type === 'success' ? '#10b981' : '#ef4444', color: 'white', padding: '12px 24px', borderRadius: '30px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)' }}>
                    {notification.type === 'success' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                    {notification.message}
                </div>
            )}

            <div className="p-4">
                {/* DASHBOARD HEADER */}
                <div className="d-flex justify-content-between align-items-center mb-4 no-print">
                    <div className="d-flex align-items-center gap-3">
                        <div style={{ background: 'var(--odoo-primary)', color: 'white', width: '50px', height: '50px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 20px -5px var(--odoo-primary-shadow)' }}>
                            <LifeBuoy size={26} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>Tickets</h2>
                            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: 0 }}>Support Queue & Resolutions</p>
                        </div>
                    </div>
                    
                    <div className="d-flex gap-2">
                        {activeTab === 'Queue' ? (
                            <button className="btn-modern btn-primary px-4 py-2 shadow-sm" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} onClick={() => { setTicketFormData({}); setShowTicketModal(true); }}>
                                 <Plus size={18} /> New Ticket
                            </button>
                        ) : (
                            <button className="btn-modern btn-primary px-4 py-2 shadow-sm" style={{ borderRadius: '12px', background: 'linear-gradient(135deg, var(--odoo-primary), var(--odoo-primary-dk))', border: 'none' }} onClick={handleStartNewFix}>
                                 <Plus size={18} /> Start New Fix
                            </button>
                        )}
                    </div>
                </div>

                <div className="premium-table-container">
                    <div className="no-print d-flex justify-content-between align-items-center mb-4 px-2">
                        <ResponsiveTabs activeLabel={activeTab}>

                            {[
                                { id: 'Queue', label: 'Ticket Queue', icon: <History size={16} /> },
                                { id: 'ServiceOrders', label: 'Service Orders', icon: <Settings2 size={16} /> }
                            ].map(tab => (
                                <button key={tab.id} 
                                    className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                    onClick={() => setActiveTab(tab.id)}
                                >
                                    {tab.icon} {tab.label}
                                </button>
                            ))}
                        
</ResponsiveTabs>

                        <div className="d-flex gap-3 align-items-center">
                            <div className="d-flex gap-2 align-items-center">
                                <div className="position-relative">
                                    <input type="date" className="modern-input py-1 px-3" value={dateRange.from} onChange={e => setDateRange(prev => ({ ...prev, from: e.target.value }))} style={{ fontSize: '12px', width: '130px' }} />
                                    <label className="premium-label position-absolute" style={{ top: '-18px', left: '0', opacity: 0.7 }}>From</label>
                                </div>
                                <div className="position-relative">
                                    <input type="date" className="modern-input py-1 px-3" value={dateRange.to} onChange={e => setDateRange(prev => ({ ...prev, to: e.target.value }))} style={{ fontSize: '12px', width: '130px' }} />
                                    <label className="premium-label position-absolute" style={{ top: '-18px', left: '0', opacity: 0.7 }}>To</label>
                                </div>
                                {(dateRange.from || dateRange.to) && <button className="btn-modern btn-secondary p-1 px-3" onClick={() => setDateRange({ from: '', to: '' })} style={{ fontSize: '11px' }}>✕ Clear</button>}
                            </div>
                            <div className="border-start ps-3 position-relative">
                                <button className="btn-modern btn-secondary" onClick={() => setShowColSelector(!showColSelector)}>
                                    <Tag size={16} /> Cols
                                </button>
                                {showColSelector && (
                                    <div className="glass-panel shadow-lg" style={{ position: 'absolute', top: '100%', right: 0, zIndex: 1000, width: '220px', padding: '16px', marginTop: '8px', border: '1px solid rgba(0,0,0,0.1)' }}>
                                        <h5 className="premium-label mb-3">Adjust Visibility</h5>
                                        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                            {activeTab === 'Queue' ? Object.keys(visibleCols).map(col => (
                                                <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', cursor: 'pointer', fontSize: '12px' }}>
                                                    <input type="checkbox" checked={visibleCols[col]} onChange={() => setVisibleCols(prev => ({ ...prev, [col]: !prev[col] }))} />
                                                    {col.toUpperCase()}
                                                </label>
                                            )) : Object.keys(visibleResCols).map(col => (
                                                <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', cursor: 'pointer', fontSize: '12px' }}>
                                                    <input type="checkbox" checked={visibleResCols[col]} onChange={() => setVisibleResCols(prev => ({ ...prev, [col]: !prev[col] }))} />
                                                    {col.toUpperCase()}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>



                {/* STAGE 1: TICKET QUEUE TABLE */}
                <div key="ticket-queue-table" className={activeTab === 'Queue' ? '' : 'd-none'} style={{ display: activeTab === 'Queue' ? 'block' : 'none' }}>
                    <table ref={tableRef} className="premium-table" style={{ width: '100%' }}>
                        <thead><tr><th>ID</th><th>Date</th><th>Customer</th><th>Subject</th><th>Priority</th><th>Status</th><th>Owner</th></tr></thead>
                        <tbody></tbody>
                    </table>
                </div>

                {/* STAGE 2: SERVICE ORDERS TABLE */}
                <div key="service-orders-table" className={activeTab === 'ServiceOrders' ? '' : 'd-none'} style={{ display: activeTab === 'ServiceOrders' ? 'block' : 'none' }}>
                    <table ref={resTableRef} className="premium-table" style={{ width: '100%' }}>
                        <thead><tr><th>Order ID</th><th>Ticket</th><th>Technician</th><th>Status</th><th>Date</th></tr></thead>
                        <tbody></tbody>
                    </table>
                </div>
            </div>
        </div>

            {/* STAGE 1: TICKET MODAL */}
            {showTicketModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '600px' }}>
                        <div className="modal-header-premium">
                             <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6' }}><LifeBuoy size={24} /></div>
                                <div><h3 className="modal-title-premium">{ticketFormData.id ? `View Ticket ${ticketFormData.id}` : 'Create Support Request'}</h3></div>
                            </div>
                            <button className="close-btn-premium" onClick={() => setShowTicketModal(false)}><X size={24} /></button>
                        </div>
                        <div className="modal-body-scroll p-4">
                            <form id="tForm" onSubmit={handleTicketSave} className="row g-4">
                                <div className="col-12">
                                    <label className="form-label">Related Customer / Partner</label>
                                    <SearchableSelect
                                        options={[
                                            { value: '', label: '(Internal / General)' },
                                            ...customersList.map(c => {
                                                const phones = [c.phone1, c.phone2].filter(Boolean).join(' / ');
                                                return {
                                                    value: c.id,
                                                    label: `${c.name}${phones ? ` - 📞 ${phones}` : ''}${c.tin ? ` (TIN: ${c.tin})` : ''}`
                                                };
                                            })
                                        ]}
                                        value={ticketFormData.customerId || ''}
                                        onChange={val => setTicketFormData({ ...ticketFormData, customerId: val })}
                                        placeholder="(Internal / General)"
                                        isDisabled={!!ticketFormData.id}
                                    />
                                </div>
                                <div className="col-12"><label className="form-label">Title / Problem</label><input className="modern-input fw-bold" value={ticketFormData.title || ''} onChange={e => setTicketFormData({...ticketFormData, title: e.target.value})} required readOnly={!!ticketFormData.id} /></div>
                                <div className="col-12"><label className="form-label">Description</label><textarea className="modern-input" value={ticketFormData.description || ''} onChange={e => setTicketFormData({...ticketFormData, description: e.target.value})} style={{ minHeight: '100px' }} readOnly={!!ticketFormData.id}></textarea></div>
                                <div className="col-md-6"><label className="form-label">Priority</label><select className="modern-input" value={ticketFormData.priority || 'Medium'} onChange={e => setTicketFormData({...ticketFormData, priority: e.target.value})} disabled={!!ticketFormData.id}><option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option></select></div>
                            </form>
                        </div>
                        <div className="modal-footer-premium text-end gap-2 d-flex justify-content-end">
                            <button className="btn-modern btn-secondary px-4" onClick={() => setShowTicketModal(false)}>Close</button>
                            {!ticketFormData.id && <button form="tForm" disabled={isSaving} className="btn-modern btn-primary px-4">{isSaving ? 'Saving...' : 'Create Ticket'}</button>}
                            {ticketFormData.id && ticketFormData.status === 'Open' && <button className="btn-modern btn-primary" onClick={() => { setShowTicketModal(false); startResolution(ticketFormData); }}>Convert to Service Order <ArrowRight size={14} /></button>}
                        </div>
                    </div>
                </div>
            )}

            {/* STAGE 2: RESOLUTION / SERVICE ORDER MODAL (LIKE SALES ORDER) */}
            {showResModal && (
                <div className="modal-overlay">
                    <div className="modal-content premium-modal animate-slide-up" style={{ maxWidth: '900px' }}>
                        <div className="modal-header-premium">
                             <div className="d-flex align-items-center gap-3">
                                <div className="modal-icon-box" style={{ background: '#f59e0b1a', color: '#f59e0b' }}><Settings size={24} /></div>
                                <div>
                                    <h3 className="modal-title-premium">Service Order {resFormData.id ? resFormData.id : '(Draft)'}</h3>
                                    <p className="modal-subtitle-premium">{resFormData.ticketId ? `Ref: Ticket ${resFormData.ticketId}` : 'Create resolution for an open ticket'}</p>
                                </div>
                            </div>
                            <button className="close-btn-premium" onClick={() => setShowResModal(false)}><X size={24} /></button>
                        </div>
                        <div className="modal-body-scroll p-4 pb-0">
                            <form id="resForm" onSubmit={handleResSave}>
                                {/* Cards Removed */}

                                {/* Cards Removed */}

                                <div className="so-lines-header d-flex justify-content-between align-items-center pt-3 mt-4" style={{ borderTop: '1px solid #e2e8f0' }}>
                                    <h5 className="mb-0 fw-bold"><List size={16} /> Resolution Items & Tasks</h5>
                                    <button type="button" className="btn-modern btn-secondary p-1 px-3" onClick={addResItem}><Plus size={14} /> Add Line</button>
                                </div>
                                <div className="table-responsive mt-3" style={{ background: '#f8fafc', borderRadius: '12px', padding: '10px' }}>
                                    <table className="table table-borderless align-middle mb-0">
                                        <thead><tr style={{ fontSize: '12px', color: '#94a3b8' }}><th>Item / Part</th><th>Action / Task Description</th><th style={{ width: '100px' }}>Qty</th><th style={{ width: '50px' }}></th></tr></thead>
                                        <tbody>
                                            {resFormData.items.map((line, idx) => (
                                                <tr key={idx}>
                                                    <td>
                                                        <select className="modern-input" value={line.itemId || ''} onChange={e => handleResItemChange(idx, 'itemId', e.target.value)}>
                                                            <option value="">(Service Task Only)</option>
                                                            {itemsList.map(i => <option key={i.id} value={i.id}>{i.description}</option>)}
                                                        </select>
                                                    </td>
                                                    <td><input className="modern-input" value={line.taskDescription || ''} onChange={e => handleResItemChange(idx, 'taskDescription', e.target.value)} placeholder="Action performed..." /></td>
                                                    <td><input type="number" className="modern-input" value={line.quantity || 1} onChange={e => handleResItemChange(idx, 'quantity', e.target.value)} min="1" /></td>
                                                    <td><button type="button" className="btn text-danger p-0" onClick={() => removeResItem(idx)}><Trash2 size={16} /></button></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </form>
                        </div>
                        <div className="modal-footer-premium text-end p-4 d-flex justify-content-between">
                            <div>
                                {resFormData.status === 'Invoiced' && (
                                    <button type="button" className="btn-modern btn-secondary" disabled style={{ background: '#f1f5f9', color: '#94a3b8' }}>
                                        <CheckCircle size={16} /> Invoiced
                                    </button>
                                )}
                                {resFormData.status === 'Completed' && (
                                     <button type="button" className="btn-modern btn-primary" style={{ background: '#10b981' }} 
                                        onClick={() => navigate('/sales', { 
                                            state: { 
                                                resRef: resFormData.id, 
                                                items: resFormData.items,
                                                customerId: tickets.find(t => t.id === resFormData.ticketId)?.customerId
                                            } 
                                        })}>
                                        Go To Sales <ArrowRight size={16} />
                                    </button>
                                )}
                            </div>
                            <div className="d-flex gap-2">
                                <button className="btn-modern btn-secondary px-4" onClick={() => setShowResModal(false)}>Discard</button>
                                <button form="resForm" disabled={isSaving} className="btn-modern btn-primary px-5 shadow-sm" style={{ background: '#f59e0b', border: 'none', opacity: isSaving ? 0.65 : 1 }}>{isSaving ? 'Processing...' : 'Process Order'}</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
};

export default TicketsPage;
