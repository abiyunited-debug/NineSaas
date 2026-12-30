import React, { useState, useMemo } from 'react';
import {
    X, AlertTriangle, CheckCircle2, Link2, Package, Send,
    FileText, ShoppingCart, Receipt, Edit3, Trash2, Lock, MessageSquare
} from 'lucide-react';
import SearchableSelect from '../../../../components/SearchableSelect';
import { formatERPDate } from '../../../../utils/calendarMode';
import { formatETB } from '../../utils/requestMath';

const READINESS_META = {
    ready: { label: 'Ready to Fulfill', color: '#28a745' },
    partial: { label: 'Partial Stock', color: '#d97706' },
    out_of_stock: { label: 'Out of Stock', color: '#dc3545' },
    uncatalogued: { label: 'Uncatalogued SKU', color: '#7c3aed' }
};

const CustomerRequestDetailModal = ({
    request,
    customers = [],
    items = [],
    calendarMode = 'GC',
    canAdd = false,
    canEdit = false,
    canDelete = false,
    busy = false,
    errorMsg = '',
    onClose,
    onEdit,
    onStatusChange,
    onAddFollowUp,
    onLinkCustomer,
    onMapLine,
    onConvertProforma,
    onConvertOrder,
    onConvertSale,
    onDelete
}) => {
    const [linkCustomerId, setLinkCustomerId] = useState('');
    const [mappingLineId, setMappingLineId] = useState(null);
    const [mapItemId, setMapItemId] = useState('');
    const [followUpNote, setFollowUpNote] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(false);

    const customerOptions = useMemo(() =>
        customers.filter(c => c.isActive !== 0).map(c => ({
            value: String(c.id),
            label: `${c.name}${c.phone1 ? ` · ${c.phone1}` : ''}`
        })),
        [customers]
    );

    const itemOptions = useMemo(() =>
        items.map(it => ({
            value: String(it.id),
            label: `${it.description}${it.isService ? ' [SERVICE]' : ` (Avail: ${Number(it.available ?? it.availableQuantity ?? 0)})`}`
        })),
        [items]
    );

    if (!request) return null;

    const isConverted = request.status === 'Converted' || Boolean(request.salesOrderId) || Boolean(request.saleId);
    const isCancelled = request.status === 'Cancelled';
    const isLocked = isConverted || isCancelled;
    const isWalkIn = !request.customerId;
    const reqItems = Array.isArray(request.items) ? request.items : [];
    const followUps = Array.isArray(request.followUps) ? request.followUps : [];

    // Compute exact conversion blockers for Order / Sale
    const blockers = [];
    if (isWalkIn) blockers.push('Walk-in customer is not linked to a CRM customer.');
    const uncataloguedLines = reqItems.filter(it => !it.ItemId);
    if (uncataloguedLines.length > 0) {
        blockers.push(`${uncataloguedLines.length} uncatalogued item${uncataloguedLines.length === 1 ? '' : 's'} must be mapped to a catalog SKU.`);
    }
    reqItems.forEach(it => {
        if (it.ItemId && !it.isService && Number(it.shortageQty || 0) > 0) {
            blockers.push(`Shortage of ${it.shortageQty} units for "${it.itemDescription}" (Avail: ${it.availableQty ?? 0}, Need: ${it.Quantity}).`);
        }
    });

    const readinessInfo = READINESS_META[request.readiness] || READINESS_META.ready;

    const handleSendFollowUp = async (e) => {
        e.preventDefault();
        if (!followUpNote.trim()) return;
        const ok = await onAddFollowUp(request.id, followUpNote.trim());
        if (ok) setFollowUpNote('');
    };

    return (
        <div
            style={{
                position: 'fixed', inset: 0, zIndex: 1050,
                background: 'rgba(15, 23, 42, 0.58)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16
            }}
        >
            <div
                style={{
                    width: '100%', maxWidth: 960, maxHeight: '92vh',
                    background: 'var(--erp-card, var(--card-bg))',
                    borderRadius: 6,
                    border: '1px solid var(--erp-border, var(--card-border))',
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.35)'
                }}
            >
                {/* Header */}
                <div style={{
                    background: '#1a3a3f', color: '#fff', padding: '14px 20px',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span className="font-mono-num" style={{ fontWeight: 700, fontSize: 15.5 }}>
                                {request.requestId || `REQ-${request.id}`}
                            </span>
                            <span style={{ fontSize: 12, color: '#62c9d5', fontWeight: 600 }}>
                                · {request.status}
                            </span>
                            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>
                                · Priority: {request.priority || 'Normal'}
                            </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                            {formatERPDate(request.Date || request.createdAt, calendarMode)} · Recorded by {request.userFullName || request.userName || 'Staff'}
                            {request.proformaId ? ` · Proforma ${request.proformaId}` : ''}
                            {request.salesOrderId ? ` · Order ${request.salesOrderId}` : ''}
                            {request.saleId ? ` · Sale ${request.saleId}` : ''}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {errorMsg && (
                        <div style={{
                            padding: '10px 12px', borderRadius: 6,
                            background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.35)',
                            color: '#dc3545', fontSize: 13
                        }}>
                            {errorMsg}
                        </div>
                    )}

                    {/* Customer & Readiness Summary Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 1fr', gap: 12 }}>
                        <div className="erp-card" style={{ padding: 12 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--erp-muted, var(--text-muted))', textTransform: 'uppercase' }}>
                                Customer {isWalkIn ? '(Walk-in)' : '(CRM Linked)'}
                            </div>
                            <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>
                                {request.resolvedCustomerName || 'Walk-in Customer'}
                            </div>
                            <div className="font-mono-num" style={{ fontSize: 12, color: 'var(--erp-muted, var(--text-muted))', marginTop: 2 }}>
                                {request.resolvedCustomerPhone || 'No phone'}
                                {request.resolvedCustomerTin && request.resolvedCustomerTin !== '0000000000' ? ` · TIN ${request.resolvedCustomerTin}` : ''}
                            </div>
                        </div>

                        <div className="erp-card" style={{ padding: 12 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--erp-muted, var(--text-muted))', textTransform: 'uppercase' }}>
                                Live Stock Readiness
                            </div>
                            <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4, color: readinessInfo.color }}>
                                {readinessInfo.label}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--erp-muted, var(--text-muted))', marginTop: 2 }}>
                                {reqItems.length} line item{reqItems.length === 1 ? '' : 's'}
                            </div>
                        </div>

                        <div className="erp-card" style={{ padding: 12 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--erp-muted, var(--text-muted))', textTransform: 'uppercase' }}>
                                Estimated Value
                            </div>
                            <div className="font-mono-num" style={{ fontWeight: 700, fontSize: 15, marginTop: 4, color: '#0e7490' }}>
                                ETB {formatETB(request.TotalPrice)}
                            </div>
                            <div className="font-mono-num" style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))', marginTop: 2 }}>
                                Sub {formatETB(request.SubPric)} · VAT {formatETB(request.VAT)}
                            </div>
                        </div>
                    </div>

                    {/* Inline Walk-in CRM Linker */}
                    {isWalkIn && !isLocked && canEdit && (
                        <div style={{
                            padding: 12, borderRadius: 6,
                            background: 'rgba(217,119,6,0.08)', border: '1px solid rgba(217,119,6,0.35)',
                            display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#b45309', fontWeight: 600 }}>
                                <Link2 size={15} />
                                <span>Walk-in inquiry — link to an existing CRM customer to unlock Order &amp; Sale conversion:</span>
                            </div>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 320, flex: 1 }}>
                                <div style={{ flex: 1 }}>
                                    <SearchableSelect
                                        options={customerOptions}
                                        value={linkCustomerId}
                                        onChange={setLinkCustomerId}
                                        placeholder="Select CRM customer..."
                                    />
                                </div>
                                <button
                                    type="button"
                                    className="erp-btn active"
                                    disabled={!linkCustomerId || busy}
                                    onClick={async () => {
                                        const ok = await onLinkCustomer(request.id, linkCustomerId);
                                        if (ok) setLinkCustomerId('');
                                    }}
                                >
                                    Link CRM
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Conversion Readiness / Blocker Banner */}
                    {!isLocked && (
                        blockers.length > 0 ? (
                            <div style={{
                                padding: 12, borderRadius: 6,
                                background: 'rgba(220,53,69,0.08)', border: '1px solid rgba(220,53,69,0.3)',
                                fontSize: 12.5
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#dc3545', marginBottom: 4 }}>
                                    <AlertTriangle size={14} /> Order / Sale Conversion Blockers ({blockers.length})
                                </div>
                                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--erp-text, var(--text-dark))' }}>
                                    {blockers.map((b, i) => <li key={i}>{b}</li>)}
                                </ul>
                            </div>
                        ) : (
                            <div style={{
                                padding: '9px 12px', borderRadius: 6,
                                background: 'rgba(40,167,69,0.09)', border: '1px solid rgba(40,167,69,0.35)',
                                fontSize: 12.5, color: '#28a745', display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600
                            }}>
                                <CheckCircle2 size={15} /> All items are catalog-mapped, customer is linked, and stock is available to convert immediately.
                            </div>
                        )
                    )}

                    {/* Line Items Table with Inline SKU Mapping */}
                    <div style={{ border: '1px solid var(--erp-border, var(--card-border))', borderRadius: 6, overflow: 'visible' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                            <thead>
                                <tr style={{ background: 'var(--erp-card-alt, #f8fafc)', borderBottom: '1px solid var(--erp-border, var(--card-border))' }}>
                                    <th style={{ textAlign: 'left', padding: '8px 12px' }}>Item Specification</th>
                                    <th style={{ textAlign: 'center', padding: '8px 8px' }}>Availability</th>
                                    <th style={{ textAlign: 'right', padding: '8px 8px' }}>Qty</th>
                                    <th style={{ textAlign: 'right', padding: '8px 8px' }}>Unit Price</th>
                                    <th style={{ textAlign: 'right', padding: '8px 8px' }}>VAT %</th>
                                    <th style={{ textAlign: 'right', padding: '8px 12px' }}>Line Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reqItems.map((it, idx) => {
                                    const uncat = !it.ItemId;
                                    const isMapping = mappingLineId === it.id;
                                    const lineColor = it.lineReadiness === 'ready'
                                        ? '#28a745'
                                        : it.lineReadiness === 'partial'
                                            ? '#d97706'
                                            : it.lineReadiness === 'uncatalogued'
                                                ? '#7c3aed'
                                                : '#dc3545';
                                    return (
                                        <tr key={it.id || idx} style={{ borderTop: idx === 0 ? 'none' : '1px solid var(--erp-border, var(--card-border))' }}>
                                            <td style={{ padding: '9px 12px' }}>
                                                <div style={{ fontWeight: 600 }}>{it.catalogDescription || it.itemDescription}</div>
                                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))', marginTop: 2 }}>
                                                    {uncat ? 'Uncatalogued custom spec' : (it.isService ? 'Service Item' : 'Catalog Item')}
                                                </div>
                                                {uncat && !isLocked && canEdit && typeof it.id === 'number' && (
                                                    <div style={{ marginTop: 6 }}>
                                                        {!isMapping ? (
                                                            <button
                                                                type="button"
                                                                className="erp-btn"
                                                                style={{ padding: '3px 9px', fontSize: 11.5 }}
                                                                onClick={() => { setMappingLineId(it.id); setMapItemId(''); }}
                                                            >
                                                                <Package size={12} /> Map to Catalog SKU
                                                            </button>
                                                        ) : (
                                                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
                                                                <div style={{ minWidth: 260 }}>
                                                                    <SearchableSelect
                                                                        options={itemOptions}
                                                                        value={mapItemId}
                                                                        onChange={setMapItemId}
                                                                        placeholder="Select catalog SKU..."
                                                                    />
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    className="erp-btn active"
                                                                    style={{ padding: '4px 10px', fontSize: 11.5 }}
                                                                    disabled={!mapItemId || busy}
                                                                    onClick={async () => {
                                                                        const ok = await onMapLine(request.id, it.id, mapItemId);
                                                                        if (ok) { setMappingLineId(null); setMapItemId(''); }
                                                                    }}
                                                                >
                                                                    Save Map
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="erp-btn"
                                                                    style={{ padding: '4px 8px', fontSize: 11.5 }}
                                                                    onClick={() => { setMappingLineId(null); setMapItemId(''); }}
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="font-mono-num" style={{ textAlign: 'center', padding: '9px 8px', fontWeight: 600, color: lineColor }}>
                                                {uncat
                                                    ? 'Unmapped'
                                                    : it.isService
                                                        ? 'Service'
                                                        : `${it.availableQty ?? 0} / ${it.Quantity}`}
                                            </td>
                                            <td className="font-mono-num" style={{ textAlign: 'right', padding: '9px 8px' }}>{it.Quantity}</td>
                                            <td className="font-mono-num" style={{ textAlign: 'right', padding: '9px 8px' }}>{formatETB(it.Price)}</td>
                                            <td className="font-mono-num" style={{ textAlign: 'right', padding: '9px 8px' }}>{Number(it.taxPercentage || 0)}%</td>
                                            <td className="font-mono-num" style={{ textAlign: 'right', padding: '9px 12px', fontWeight: 700 }}>{formatETB(it.TotalPrice)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Immutable Initial Remark + Append-Only Follow-Up Timeline */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 14 }}>
                        <div className="erp-card" style={{ padding: 12 }}>
                            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--erp-muted, var(--text-muted))', textTransform: 'uppercase', marginBottom: 6 }}>
                                Initial Inquiry Remark (Immutable)
                            </div>
                            <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', color: request.initialRemark ? 'inherit' : 'var(--erp-muted, var(--text-muted))' }}>
                                {request.initialRemark || 'No initial remark recorded.'}
                            </div>
                        </div>

                        <div className="erp-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--erp-muted, var(--text-muted))', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <MessageSquare size={13} /> Follow-Up Timeline ({followUps.length})
                            </div>

                            <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {followUps.length === 0 ? (
                                    <div style={{ fontSize: 12.5, color: 'var(--erp-muted, var(--text-muted))' }}>No follow-up notes yet.</div>
                                ) : (
                                    followUps.map(f => (
                                        <div key={f.id} style={{
                                            padding: '7px 9px', borderRadius: 5,
                                            background: 'var(--erp-card-alt, #f8fafc)',
                                            border: '1px solid var(--erp-border, var(--card-border))',
                                            fontSize: 12
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--erp-muted, var(--text-muted))', fontSize: 11, marginBottom: 2 }}>
                                                <strong>{f.authorName}</strong>
                                                <span className="font-mono-num">{formatERPDate(f.createdAt, calendarMode)}</span>
                                            </div>
                                            <div style={{ whiteSpace: 'pre-wrap' }}>{f.note}</div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {canAdd && (
                                <form onSubmit={handleSendFollowUp} style={{ display: 'flex', gap: 6 }}>
                                    <input
                                        type="text"
                                        className="erp-input flex-grow-1"
                                        value={followUpNote}
                                        onChange={(e) => setFollowUpNote(e.target.value)}
                                        placeholder="Append follow-up note..."
                                    />
                                    <button type="submit" className="erp-btn" disabled={!followUpNote.trim() || busy}>
                                        <Send size={13} /> Add
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>

                    {/* Inline Delete Confirm */}
                    {confirmDelete && !isConverted && canDelete && (
                        <div style={{
                            padding: 12, borderRadius: 6,
                            background: 'rgba(220,53,69,0.08)', border: '1px solid rgba(220,53,69,0.35)',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10
                        }}>
                            <span style={{ fontSize: 12.5, color: '#dc3545' }}>
                                Permanently delete inquiry <strong>{request.requestId || `#${request.id}`}</strong>?
                            </span>
                            <div style={{ display: 'flex', gap: 8 }}>
                                <button type="button" className="erp-btn" onClick={() => setConfirmDelete(false)} disabled={busy}>Cancel</button>
                                <button
                                    type="button"
                                    className="erp-btn"
                                    disabled={busy}
                                    style={{ background: '#dc3545', color: '#fff', borderColor: '#dc3545' }}
                                    onClick={() => onDelete(request.id)}
                                >
                                    {busy ? 'Deleting...' : 'Confirm Delete'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer: Lifecycle + 3-Path Guarded Conversion */}
                <div style={{
                    padding: '12px 20px', borderTop: '1px solid var(--erp-border, var(--card-border))',
                    background: 'var(--erp-card-alt, #f8fafc)',
                    display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10
                }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        {!isConverted && canEdit && (
                            <select
                                className="erp-select"
                                value={request.status}
                                disabled={busy}
                                onChange={(e) => onStatusChange(request.id, e.target.value)}
                                style={{ fontSize: 12 }}
                                title="Change request stage"
                            >
                                <option value="Pending">Stage: Pending</option>
                                <option value="Quoted">Stage: Quoted</option>
                                <option value="Cancelled">Stage: Cancelled</option>
                            </select>
                        )}

                        {canEdit && (
                            <button
                                type="button"
                                className="erp-btn"
                                disabled={isConverted || busy}
                                title={isConverted ? 'Converted requests cannot be edited' : 'Edit request'}
                                onClick={() => onEdit(request)}
                            >
                                <Edit3 size={13} /> Edit
                            </button>
                        )}

                        {canDelete && (
                            isConverted || request.proformaId ? (
                                <span style={{ fontSize: 11.5, color: 'var(--erp-muted, var(--text-muted))', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    <Lock size={12} /> Delete locked
                                </span>
                            ) : (
                                !confirmDelete && (
                                    <button
                                        type="button"
                                        className="erp-btn"
                                        style={{ color: '#dc3545', borderColor: 'rgba(220,53,69,0.4)' }}
                                        onClick={() => setConfirmDelete(true)}
                                    >
                                        <Trash2 size={13} /> Delete
                                    </button>
                                )
                            )
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        {!isLocked && canAdd && (
                            <>
                                <button
                                    type="button"
                                    className="erp-btn"
                                    disabled={busy || Boolean(request.proformaId)}
                                    title={request.proformaId ? `Already linked to ${request.proformaId}` : 'Create Proforma from inquiry'}
                                    onClick={() => onConvertProforma(request.id)}
                                >
                                    <FileText size={13} /> {request.proformaId ? `Proforma ${request.proformaId}` : 'Convert to Proforma'}
                                </button>
                                <button
                                    type="button"
                                    className="erp-btn"
                                    disabled={busy || blockers.length > 0}
                                    title={blockers.length > 0 ? blockers[0] : 'Reserve stock and create Sales Order'}
                                    onClick={() => onConvertOrder(request.id)}
                                >
                                    <ShoppingCart size={13} /> Transfer to Order
                                </button>
                                <button
                                    type="button"
                                    className="erp-btn active"
                                    disabled={busy || blockers.length > 0}
                                    title={blockers.length > 0 ? blockers[0] : 'Convert directly to Sales Invoice'}
                                    onClick={() => onConvertSale(request.id)}
                                >
                                    <Receipt size={13} /> Convert to Sale
                                </button>
                            </>
                        )}
                        <button type="button" className="erp-btn" onClick={onClose}>Close</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CustomerRequestDetailModal;
