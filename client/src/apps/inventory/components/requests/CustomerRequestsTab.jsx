import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import {
    Plus, Download, RefreshCw, Inbox, CheckCircle2, AlertTriangle, TrendingUp, X
} from 'lucide-react';
import API_URL from '../../config';
import DataTableWrapper from '../../../../components/DataTableWrapper';
import { formatERPDate } from '../../../../utils/calendarMode';
import { formatETB } from '../../utils/requestMath';
import CustomerRequestFormModal from './CustomerRequestFormModal';
import CustomerRequestDetailModal from './CustomerRequestDetailModal';

const API_SALES = `${API_URL}/sales`;
const API_INVENTORY = `${API_URL}/inventory`;

const READINESS_LABELS = {
    ready: { label: 'Ready to Fulfill', color: '#28a745' },
    partial: { label: 'Partial Stock', color: '#d97706' },
    out_of_stock: { label: 'Out of Stock', color: '#dc3545' },
    uncatalogued: { label: 'Uncatalogued', color: '#7c3aed' }
};

const PRIORITY_COLORS = {
    Urgent: '#dc3545',
    High: '#d97706',
    Normal: 'var(--erp-text, var(--text-dark))',
    Low: 'var(--erp-muted, var(--text-muted))'
};

const CustomerRequestsTab = ({
    customers = [],
    items = [],
    warehouses: warehousesProp = [],
    calendarMode = 'GC',
    canAdd = false,
    canEdit = false,
    canDelete = false,
    onDocumentCreated,
    onPendingCountChange,
    openCreateTrigger = 0
}) => {
    const [subView, setSubView] = useState('queue'); // 'queue' | 'unmet'
    const [requests, setRequests] = useState([]);
    const [unmetDemand, setUnmetDemand] = useState([]);
    const [fetchedWarehouses, setFetchedWarehouses] = useState([]);
    const [loading, setLoading] = useState(false);

    const warehouses = warehousesProp.length > 0 ? warehousesProp : fetchedWarehouses;

    useEffect(() => {
        if (warehousesProp.length > 0) return;
        axios.get(`${API_INVENTORY}/warehouses`)
            .then(res => setFetchedWarehouses(Array.isArray(res.data) ? res.data : []))
            .catch(() => {});
    }, [warehousesProp.length]);

    // Filters
    const [statusFilter, setStatusFilter] = useState('all'); // all | open | ready | Converted | Cancelled
    const [readinessFilter, setReadinessFilter] = useState('all');
    const [priorityFilter, setPriorityFilter] = useState('all');
    const [warehouseFilter, setWarehouseFilter] = useState('');
    const [demandRequestIdsFilter, setDemandRequestIdsFilter] = useState(null); // array of requestIds when drilling down from Unmet Demand

    // Modals
    const [selectedRequestId, setSelectedRequestId] = useState(null);
    const [formModal, setFormModal] = useState({ open: false, editing: null, error: '' });
    const [detailError, setDetailError] = useState('');
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState(null);

    const showToast = useCallback((type, text) => setToast({ type, text }), []);

    useEffect(() => {
        if (!toast) return undefined;
        const t = setTimeout(() => setToast(null), 5000);
        return () => clearTimeout(t);
    }, [toast]);

    const fetchAll = useCallback(async (whId = warehouseFilter) => {
        setLoading(true);
        try {
            const q = whId ? `?warehouseId=${encodeURIComponent(whId)}` : '';
            const [reqRes, unmetRes] = await Promise.all([
                axios.get(`${API_SALES}/inquiries${q}`),
                axios.get(`${API_SALES}/inquiries/unmet-demand${q}`)
            ]);
            const list = Array.isArray(reqRes.data) ? reqRes.data : [];
            setRequests(list);
            setUnmetDemand(Array.isArray(unmetRes.data) ? unmetRes.data : []);
            if (onPendingCountChange) {
                onPendingCountChange(list.filter(r => r.status === 'Pending' || r.status === 'Quoted').length);
            }
        } catch (err) {
            showToast('error', err.response?.data?.error || 'Failed to load customer requests.');
        } finally {
            setLoading(false);
        }
    }, [warehouseFilter, showToast]);

    useEffect(() => {
        fetchAll(warehouseFilter);
    }, [warehouseFilter, fetchAll]);

    useEffect(() => {
        if (openCreateTrigger > 0 && canAdd) {
            setFormModal({ open: true, editing: null, error: '' });
        }
    }, [openCreateTrigger, canAdd]);

    const selectedRequest = useMemo(
        () => requests.find(r => Number(r.id) === Number(selectedRequestId)) || null,
        [requests, selectedRequestId]
    );

    // 4 KPI Summary Metrics
    const kpis = useMemo(() => {
        const open = requests.filter(r => r.status === 'Pending' || r.status === 'Quoted');
        const openValue = open.reduce((s, r) => s + Number(r.TotalPrice || 0), 0);
        const readyNow = open.filter(r => r.readiness === 'ready').length;
        const unmetCount = open.filter(r => r.readiness !== 'ready').length;
        const converted = requests.filter(r => r.status === 'Converted').length;
        const convRate = requests.length > 0 ? Math.round((converted / requests.length) * 100) : 0;
        return { openCount: open.length, openValue, readyNow, unmetCount, converted, convRate };
    }, [requests]);

    const filteredRequests = useMemo(() => {
        return requests.filter(r => {
            if (Array.isArray(demandRequestIdsFilter) && demandRequestIdsFilter.length > 0) {
                if (!demandRequestIdsFilter.includes(r.requestId)) return false;
            }
            if (statusFilter === 'open' && !['Pending', 'Quoted'].includes(r.status)) return false;
            if (statusFilter === 'ready' && !(['Pending', 'Quoted'].includes(r.status) && r.readiness === 'ready')) return false;
            if (statusFilter === 'Converted' && r.status !== 'Converted') return false;
            if (statusFilter === 'Cancelled' && r.status !== 'Cancelled') return false;
            if (readinessFilter !== 'all' && r.readiness !== readinessFilter) return false;
            if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false;
            return true;
        });
    }, [requests, statusFilter, readinessFilter, priorityFilter, demandRequestIdsFilter]);

    // CSV Export (pure client-side, safely quoted)
    const exportCsv = () => {
        const headers = ['Request ID', 'Date', 'Customer', 'Phone', 'Items', 'Readiness', 'Priority', 'Est. Total (ETB)', 'Status', 'Linked Ref'];
        const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = filteredRequests.map(r => [
            r.requestId || `REQ-${r.id}`,
            formatERPDate(r.Date || r.createdAt, calendarMode),
            r.resolvedCustomerName || 'Walk-in Customer',
            r.resolvedCustomerPhone || '',
            (r.items || []).map(it => `${it.itemDescription} x${it.Quantity}`).join('; '),
            READINESS_LABELS[r.readiness]?.label || r.readiness,
            r.priority || 'Normal',
            Number(r.TotalPrice || 0).toFixed(2),
            r.status,
            r.saleId || r.salesOrderId || r.proformaId || ''
        ].map(csvEsc).join(','));

        const blob = new Blob([[headers.map(csvEsc).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `customer_requests_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // CRUD & Conversion Handlers
    const handleSaveForm = async (payload, editId) => {
        setBusy(true);
        setFormModal(s => ({ ...s, error: '' }));
        try {
            if (editId) {
                await axios.put(`${API_SALES}/inquiries/${editId}`, payload);
                showToast('success', 'Customer request updated.');
            } else {
                const res = await axios.post(`${API_SALES}/inquiries`, payload);
                showToast('success', `Recorded ${res.data?.requestId || 'customer request'}.`);
            }
            setFormModal({ open: false, editing: null, error: '' });
            await fetchAll();
        } catch (err) {
            setFormModal(s => ({ ...s, error: err.response?.data?.error || 'Failed to save request.' }));
        } finally {
            setBusy(false);
        }
    };

    const handleStatusChange = async (id, nextStatus) => {
        setBusy(true);
        setDetailError('');
        try {
            await axios.put(`${API_SALES}/inquiries/${id}/status`, { status: nextStatus });
            showToast('success', `Status updated to ${nextStatus}.`);
            await fetchAll();
        } catch (err) {
            setDetailError(err.response?.data?.error || 'Failed to update status.');
        } finally {
            setBusy(false);
        }
    };

    const handleAddFollowUp = async (id, note) => {
        setBusy(true);
        setDetailError('');
        try {
            await axios.post(`${API_SALES}/inquiries/${id}/followups`, { note });
            await fetchAll();
            return true;
        } catch (err) {
            setDetailError(err.response?.data?.error || 'Failed to add follow-up.');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const handleLinkCustomer = async (id, customerId) => {
        setBusy(true);
        setDetailError('');
        try {
            await axios.patch(`${API_SALES}/inquiries/${id}/customer`, { customerId });
            showToast('success', 'Linked walk-in request to CRM customer.');
            await fetchAll();
            return true;
        } catch (err) {
            setDetailError(err.response?.data?.error || 'Failed to link customer.');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const handleMapLine = async (id, lineId, itemId) => {
        setBusy(true);
        setDetailError('');
        try {
            await axios.patch(`${API_SALES}/inquiries/${id}/items/${lineId}/map`, { ItemId: itemId, refreshPrice: true });
            showToast('success', 'Mapped custom item to catalog SKU.');
            await fetchAll();
            return true;
        } catch (err) {
            setDetailError(err.response?.data?.error || 'Failed to map SKU.');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const handleConvert = async (type, id) => {
        setBusy(true);
        setDetailError('');
        try {
            const res = await axios.post(`${API_SALES}/inquiries/${id}/convert/${type}`, {});
            showToast('success', res.data?.message || 'Converted successfully.');
            await fetchAll();
            if (onDocumentCreated) onDocumentCreated(type, res.data);
        } catch (err) {
            const blockers = err.response?.data?.blockers;
            setDetailError(
                Array.isArray(blockers) && blockers.length > 0
                    ? blockers.join(' • ')
                    : (err.response?.data?.error || 'Conversion failed.')
            );
        } finally {
            setBusy(false);
        }
    };

    const handleDelete = async (id) => {
        setBusy(true);
        setDetailError('');
        try {
            await axios.delete(`${API_SALES}/inquiries/${id}`);
            showToast('success', 'Customer request deleted.');
            setSelectedRequestId(null);
            await fetchAll();
        } catch (err) {
            setDetailError(err.response?.data?.error || 'Failed to delete request.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Toast Banner */}
            {toast && (
                <div style={{
                    padding: '9px 14px', borderRadius: 6,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13,
                    background: toast.type === 'error' ? 'rgba(220,53,69,0.1)' : 'rgba(40,167,69,0.1)',
                    border: `1px solid ${toast.type === 'error' ? 'rgba(220,53,69,0.35)' : 'rgba(40,167,69,0.35)'}`,
                    color: toast.type === 'error' ? '#dc3545' : '#28a745'
                }}>
                    <span>{toast.text}</span>
                    <button type="button" onClick={() => setToast(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}>
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* 4 Clickable KPI Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
                <div
                    className="erp-card"
                    onClick={() => { setSubView('queue'); setStatusFilter('open'); setReadinessFilter('all'); setDemandRequestIdsFilter(null); }}
                    style={{ padding: '12px 15px', cursor: 'pointer' }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--erp-muted, var(--text-muted))' }}>
                        <span>Open Customer Inquiries</span>
                        <Inbox size={15} style={{ color: '#0e7490' }} />
                    </div>
                    <div className="font-mono-num" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{kpis.openCount}</div>
                    <div className="font-mono-num" style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))' }}>
                        ETB {formatETB(kpis.openValue)} pipeline
                    </div>
                </div>

                <div
                    className="erp-card"
                    onClick={() => { setSubView('queue'); setStatusFilter('ready'); setReadinessFilter('all'); setDemandRequestIdsFilter(null); }}
                    style={{ padding: '12px 15px', cursor: 'pointer' }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--erp-muted, var(--text-muted))' }}>
                        <span>Ready to Fulfill Now</span>
                        <CheckCircle2 size={15} style={{ color: '#28a745' }} />
                    </div>
                    <div className="font-mono-num" style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: '#28a745' }}>{kpis.readyNow}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))' }}>All SKUs mapped &amp; in stock</div>
                </div>

                <div
                    className="erp-card"
                    onClick={() => { setSubView('unmet'); setDemandRequestIdsFilter(null); }}
                    style={{ padding: '12px 15px', cursor: 'pointer' }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--erp-muted, var(--text-muted))' }}>
                        <span>Unmet / Blocked Demand</span>
                        <AlertTriangle size={15} style={{ color: kpis.unmetCount > 0 ? '#d97706' : 'var(--erp-muted, var(--text-muted))' }} />
                    </div>
                    <div className="font-mono-num" style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: kpis.unmetCount > 0 ? '#d97706' : 'inherit' }}>
                        {kpis.unmetCount}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))' }}>{unmetDemand.length} SKU / spec shortages</div>
                </div>

                <div
                    className="erp-card"
                    onClick={() => { setSubView('queue'); setStatusFilter('Converted'); setReadinessFilter('all'); setDemandRequestIdsFilter(null); }}
                    style={{ padding: '12px 15px', cursor: 'pointer' }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--erp-muted, var(--text-muted))' }}>
                        <span>Converted Inquiries</span>
                        <TrendingUp size={15} style={{ color: '#0e7490' }} />
                    </div>
                    <div className="font-mono-num" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{kpis.converted}</div>
                    <div className="font-mono-num" style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))' }}>{kpis.convRate}% conversion rate</div>
                </div>
            </div>

            {/* Sub-View Switcher + Warehouse Stock Check + Primary Actions */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div className="erp-seg-group">
                    <button
                        type="button"
                        className={`erp-seg-btn ${subView === 'queue' ? 'active' : ''}`}
                        onClick={() => setSubView('queue')}
                    >
                        Requests Queue ({requests.length})
                    </button>
                    <button
                        type="button"
                        className={`erp-seg-btn ${subView === 'unmet' ? 'active' : ''}`}
                        onClick={() => setSubView('unmet')}
                    >
                        Unmet Demand ({unmetDemand.length})
                    </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <select
                        className="erp-select"
                        value={warehouseFilter}
                        onChange={(e) => setWarehouseFilter(e.target.value)}
                        title="Check stock readiness against warehouse"
                        style={{ fontSize: 12.5 }}
                    >
                        <option value="">Stock Check: All Warehouses</option>
                        {warehouses.map(w => (
                            <option key={w.id} value={String(w.id)}>Warehouse: {w.name}</option>
                        ))}
                    </select>

                    <button type="button" className="erp-btn" onClick={() => fetchAll()} disabled={loading}>
                        <RefreshCw size={13} /> Refresh
                    </button>

                    {subView === 'queue' && (
                        <button type="button" className="erp-btn" onClick={exportCsv}>
                            <Download size={13} /> CSV
                        </button>
                    )}

                    {canAdd && (
                        <button
                            type="button"
                            className="erp-btn active"
                            onClick={() => setFormModal({ open: true, editing: null, error: '' })}
                        >
                            <Plus size={14} /> New Request
                        </button>
                    )}
                </div>
            </div>

            {/* SUB-VIEW 1: REQUESTS QUEUE */}
            {subView === 'queue' && (
                <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                        <div className="erp-seg-group">
                            {[
                                { id: 'all', label: 'All' },
                                { id: 'open', label: 'Open' },
                                { id: 'ready', label: 'Ready Now' },
                                { id: 'Converted', label: 'Converted' },
                                { id: 'Cancelled', label: 'Cancelled' }
                            ].map(s => (
                                <button
                                    key={s.id}
                                    type="button"
                                    className={`erp-seg-btn ${statusFilter === s.id ? 'active' : ''}`}
                                    onClick={() => { setStatusFilter(s.id); setDemandRequestIdsFilter(null); }}
                                >
                                    {s.label}
                                </button>
                            ))}
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                            {Array.isArray(demandRequestIdsFilter) && demandRequestIdsFilter.length > 0 && (
                                <button
                                    type="button"
                                    className="erp-btn"
                                    onClick={() => setDemandRequestIdsFilter(null)}
                                    style={{ fontSize: 12, color: '#0e7490' }}
                                >
                                    Filtered to {demandRequestIdsFilter.length} waiting request(s) <X size={12} />
                                </button>
                            )}

                            <select className="erp-select" value={readinessFilter} onChange={(e) => setReadinessFilter(e.target.value)} style={{ fontSize: 12.5 }}>
                                <option value="all">All Readiness</option>
                                <option value="ready">Ready to Fulfill</option>
                                <option value="partial">Partial Stock</option>
                                <option value="out_of_stock">Out of Stock</option>
                                <option value="uncatalogued">Uncatalogued</option>
                            </select>

                            <select className="erp-select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} style={{ fontSize: 12.5 }}>
                                <option value="all">All Priorities</option>
                                <option value="Urgent">Urgent</option>
                                <option value="High">High</option>
                                <option value="Normal">Normal</option>
                                <option value="Low">Low</option>
                            </select>
                        </div>
                    </div>

                    <DataTableWrapper
                        id="customer-requests-dt"
                        dataKey={`cr-q-${filteredRequests.length}-${statusFilter}-${readinessFilter}-${priorityFilter}-${warehouseFilter}-${calendarMode}-${demandRequestIdsFilter?.length || 0}`}
                        pageLength={15}
                        order={[[0, 'desc']]}
                    >
                        <thead>
                            <tr>
                                <th>Request # &amp; Date</th>
                                <th>Customer</th>
                                <th>Requested Items</th>
                                <th>Stock Readiness</th>
                                <th>Priority</th>
                                <th style={{ textAlign: 'right' }}>Est. Total (ETB)</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRequests.map(r => {
                                const rItems = Array.isArray(r.items) ? r.items : [];
                                const firstItem = rItems[0];
                                const extraCount = Math.max(0, rItems.length - 1);
                                const uncatCount = rItems.filter(it => !it.ItemId).length;
                                const rInfo = READINESS_LABELS[r.readiness] || READINESS_LABELS.ready;
                                const linkedRef = r.saleId || r.salesOrderId || r.proformaId || '';

                                return (
                                    <tr
                                        key={r.id}
                                        onClick={() => { setDetailError(''); setSelectedRequestId(r.id); }}
                                        style={{ cursor: 'pointer' }}
                                        title="Click to inspect, resolve, or convert request"
                                    >
                                        <td data-order={r.id}>
                                            <div className="font-mono-num" style={{ fontWeight: 700, color: '#0e7490' }}>
                                                {r.requestId || `REQ-${r.id}`}
                                            </div>
                                            <div className="font-mono-num" style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))' }}>
                                                {formatERPDate(r.Date || r.createdAt, calendarMode)}
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 600 }}>
                                                {r.resolvedCustomerName || 'Walk-in Customer'}
                                                {!r.customerId && (
                                                    <span style={{ marginLeft: 6, fontSize: 11, color: '#b45309', fontWeight: 600 }}>Walk-in</span>
                                                )}
                                            </div>
                                            <div className="font-mono-num" style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))' }}>
                                                {r.resolvedCustomerPhone || '—'}
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 500 }}>
                                                {firstItem ? (firstItem.catalogDescription || firstItem.itemDescription) : (r.itemDescription || '—')}
                                                {extraCount > 0 && (
                                                    <span style={{ marginLeft: 6, fontSize: 11.5, color: '#0e7490', fontWeight: 600 }}>
                                                        +{extraCount} more
                                                    </span>
                                                )}
                                            </div>
                                            {uncatCount > 0 && (
                                                <div style={{ fontSize: 11, color: '#7c3aed' }}>
                                                    {uncatCount} uncatalogued spec{uncatCount === 1 ? '' : 's'}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            <span style={{ fontWeight: 600, fontSize: 12, color: rInfo.color }}>
                                                {rInfo.label}
                                            </span>
                                        </td>
                                        <td>
                                            <span style={{ fontWeight: 600, fontSize: 12, color: PRIORITY_COLORS[r.priority] || 'inherit' }}>
                                                {r.priority || 'Normal'}
                                            </span>
                                        </td>
                                        <td className="font-mono-num" data-order={Number(r.TotalPrice || 0)} style={{ textAlign: 'right', fontWeight: 700 }}>
                                            {formatETB(r.TotalPrice)}
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 600, fontSize: 12.5 }}>{r.status}</div>
                                            {linkedRef && (
                                                <div className="font-mono-num" style={{ fontSize: 11, color: '#0e7490' }}>
                                                    {linkedRef}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </DataTableWrapper>
                </>
            )}

            {/* SUB-VIEW 2: UNMET DEMAND (FOR PURCHASING) */}
            {subView === 'unmet' && (
                <DataTableWrapper
                    id="customer-unmet-demand-dt"
                    dataKey={`cr-u-${unmetDemand.length}-${warehouseFilter}-${calendarMode}`}
                    pageLength={15}
                    order={[[4, 'desc']]}
                >
                    <thead>
                        <tr>
                            <th>Item / Custom Spec</th>
                            <th style={{ textAlign: 'center' }}>Waiting Requests</th>
                            <th style={{ textAlign: 'right' }}>Total Requested</th>
                            <th style={{ textAlign: 'right' }}>Available Now</th>
                            <th style={{ textAlign: 'right' }}>Net Shortage</th>
                            <th style={{ textAlign: 'right' }}>Est. Demand Value (ETB)</th>
                            <th>Highest Priority</th>
                        </tr>
                    </thead>
                    <tbody>
                        {unmetDemand.map(row => (
                            <tr
                                key={row.key}
                                onClick={() => {
                                    setDemandRequestIdsFilter(row.requestIds || []);
                                    setStatusFilter('open');
                                    setReadinessFilter('all');
                                    setSubView('queue');
                                }}
                                style={{ cursor: 'pointer' }}
                                title="Click to view waiting customer requests for this item"
                            >
                                <td>
                                    <div style={{ fontWeight: 600 }}>{row.itemDescription}</div>
                                    <div style={{ fontSize: 11.5, color: row.isUncatalogued ? '#7c3aed' : 'var(--erp-muted, var(--text-muted))' }}>
                                        {row.isUncatalogued ? 'Uncatalogued custom demand' : 'Catalog Item'}
                                        {row.earliestDate ? ` · Since ${formatERPDate(row.earliestDate, calendarMode)}` : ''}
                                    </div>
                                </td>
                                <td className="font-mono-num" style={{ textAlign: 'center', fontWeight: 700, color: '#0e7490' }}>
                                    {row.waitingRequestCount}
                                </td>
                                <td className="font-mono-num" style={{ textAlign: 'right' }}>{row.totalRequestedQty}</td>
                                <td className="font-mono-num" style={{ textAlign: 'right', color: 'var(--erp-muted, var(--text-muted))' }}>
                                    {row.isUncatalogued ? '—' : row.availableQty}
                                </td>
                                <td className="font-mono-num" data-order={Number(row.netShortageQty || 0)} style={{ textAlign: 'right', fontWeight: 700, color: '#dc3545' }}>
                                    {row.netShortageQty}
                                </td>
                                <td className="font-mono-num" data-order={Number(row.estimatedValue || 0)} style={{ textAlign: 'right', fontWeight: 600 }}>
                                    {formatETB(row.estimatedValue)}
                                </td>
                                <td>
                                    <span style={{ fontWeight: 600, fontSize: 12, color: PRIORITY_COLORS[row.highestPriority] || 'inherit' }}>
                                        {row.highestPriority}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </DataTableWrapper>
            )}

            {/* New / Edit Modal */}
            <CustomerRequestFormModal
                isOpen={formModal.open}
                editingRequest={formModal.editing}
                customers={customers}
                items={items}
                warehouses={warehouses}
                saving={busy}
                errorMsg={formModal.error}
                onClose={() => setFormModal({ open: false, editing: null, error: '' })}
                onSubmit={handleSaveForm}
            />

            {/* 360° Request Detail Overlay */}
            <CustomerRequestDetailModal
                request={selectedRequest}
                customers={customers}
                items={items}
                calendarMode={calendarMode}
                canAdd={canAdd}
                canEdit={canEdit}
                canDelete={canDelete}
                busy={busy}
                errorMsg={detailError}
                onClose={() => { setSelectedRequestId(null); setDetailError(''); }}
                onEdit={(req) => { setSelectedRequestId(null); setFormModal({ open: true, editing: req, error: '' }); }}
                onStatusChange={handleStatusChange}
                onAddFollowUp={handleAddFollowUp}
                onLinkCustomer={handleLinkCustomer}
                onMapLine={handleMapLine}
                onConvertProforma={(id) => handleConvert('proforma', id)}
                onConvertOrder={(id) => handleConvert('order', id)}
                onConvertSale={(id) => handleConvert('sale', id)}
                onDelete={handleDelete}
            />
        </div>
    );
};

export default CustomerRequestsTab;
