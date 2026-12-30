import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { X, Edit2, Trash2, Archive, RotateCcw, Lock, Phone, MapPin, User, Mail, Printer } from 'lucide-react';
import API_URL from '../config';
import { printElement } from '../../../utils/printUtils';
import { formatERPDate } from '../../../utils/calendarMode';

const API_PARTNERS = `${API_URL}/partners`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PartnerDetailModal = ({
    partner,
    kind = 'customer', // 'customer' | 'vendor'
    onClose,
    onEdit,
    onToggleArchive,
    onDelete,
    canEdit = false,
    canDelete = false,
    calendarMode = 'GC'
}) => {
    const [inlineConfirm, setInlineConfirm] = useState(null); // 'delete' | 'archive' | null
    const [busy, setBusy] = useState(false);
    const [activityData, setActivityData] = useState({ openCreditsCount: 0, deliveriesCount: 0, paymentsCount: 0, lockReasons: [], recentActivity: [] });
    const [loadingActivity, setLoadingActivity] = useState(false);
    const profilePrintRef = useRef(null);

    useEffect(() => {
        if (!partner?.id) return;
        setInlineConfirm(null);
        setLoadingActivity(true);
        const url = kind === 'customer'
            ? `${API_PARTNERS}/customers/${partner.id}/activity`
            : `${API_PARTNERS}/vendors/${partner.id}/activity`;
        axios.get(url)
            .then(res => setActivityData(res.data || { openCreditsCount: 0, deliveriesCount: 0, paymentsCount: 0, lockReasons: [], recentActivity: [] }))
            .catch(() => setActivityData({ openCreditsCount: 0, deliveriesCount: 0, paymentsCount: 0, lockReasons: [], recentActivity: [] }))
            .finally(() => setLoadingActivity(false));
    }, [partner?.id, kind]);

    if (!partner) return null;

    const isCustomer = kind === 'customer';
    const isCompany = (partner.partnerType || 'Company') === 'Company';
    const isActive = partner.isActive !== false;
    const isLocked = Boolean(partner.isLocked || (activityData.lockReasons && activityData.lockReasons.length > 0));
    const canDeleteNow = canDelete && !isLocked;

    const fmtDate = (d) => formatERPDate(d, calendarMode);

    const runAction = async (fn) => {
        setBusy(true);
        try {
            await fn();
            setInlineConfirm(null);
        } finally {
            setBusy(false);
        }
    };

    const lockSummaryParts = [];
    if (isCustomer) {
        if (partner.salesCount > 0) lockSummaryParts.push(`${partner.salesCount} sale invoice${partner.salesCount === 1 ? '' : 's'}`);
        if (activityData.deliveriesCount > 0) lockSummaryParts.push(`${activityData.deliveriesCount} deliver${activityData.deliveriesCount === 1 ? 'y' : 'ies'}`);
        if (partner.arBalance > 0) lockSummaryParts.push(`ETB ${fmtETB(partner.arBalance)} open AR`);
        if (partner.walletBalance > 0) lockSummaryParts.push(`ETB ${fmtETB(partner.walletBalance)} wallet balance`);
    } else {
        if (partner.purchaseCount > 0) lockSummaryParts.push(`${partner.purchaseCount} purchase bill${partner.purchaseCount === 1 ? '' : 's'}`);
        if (activityData.paymentsCount > 0) lockSummaryParts.push(`${activityData.paymentsCount} payment${activityData.paymentsCount === 1 ? '' : 's'}`);
        if (partner.apBalance > 0) lockSummaryParts.push(`ETB ${fmtETB(partner.apBalance)} open AP`);
        if (partner.walletBalance > 0) lockSummaryParts.push(`ETB ${fmtETB(partner.walletBalance)} wallet balance`);
    }
    const lockText = lockSummaryParts.length > 0
        ? lockSummaryParts.join(' · ')
        : (activityData.lockReasons || []).join(' · ') || 'linked financial history';

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                style={{
                    width: '95vw',
                    maxWidth: 780,
                    maxHeight: '92vh',
                    background: 'var(--erp-card)',
                    color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)',
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                {/* Clean Header Matching Screenshot */}
                <div style={{ padding: '18px 24px 14px', borderBottom: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                        <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                            <span className="erp-id-accent">{partner.id}</span>
                            <span style={{ color: 'var(--erp-muted)' }}>·</span>
                            <span style={{ color: 'var(--erp-muted)' }}>{isCustomer ? 'Customer' : 'Vendor'}</span>
                            <span style={{ color: 'var(--erp-muted)' }}>·</span>
                            <span style={{ color: 'var(--erp-muted)' }}>{isCompany ? 'Company Account' : 'Personal Account'}</span>
                            <span style={{ color: 'var(--erp-muted)' }}>·</span>
                            <span style={{ color: isActive ? '#16a34a' : 'var(--erp-danger)', fontWeight: 700 }}>{isActive ? 'Active' : 'Archived'}</span>
                        </div>
                        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--erp-text)', letterSpacing: '-0.01em' }}>
                            {partner.name}
                        </h3>
                        <div className="tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-muted)', marginTop: 3 }}>
                            TIN: <strong style={{ color: 'var(--erp-text)' }}>{partner.tin && partner.tin !== '0000000000' ? partner.tin : '0000000000'}</strong>
                            {isCustomer
                                ? ` · Sales Rep: ${partner.resolvedSalesRep || 'Unassigned'}`
                                : ` · Category: ${partner.vendorTypeName || 'Uncategorized'}`}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--erp-muted)', cursor: 'pointer', padding: 4 }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Printable Body */}
                <div ref={profilePrintRef} style={{ padding: '18px 24px', overflowY: 'auto', flex: 1 }}>
                    {/* 4-Card KPI Strip */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 18 }} className="tabular-nums">
                        <div className="erp-card" style={{ padding: '12px 14px', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>
                                {isCustomer ? 'Total Sales Volume' : 'Total Purchases Volume'}
                            </div>
                            <div style={{ fontSize: 16.5, fontWeight: 800 }}>
                                ETB {fmtETB(isCustomer ? partner.totalSales : partner.totalPurchased)}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                                {isCustomer ? `${partner.salesCount || 0} invoices` : `${partner.purchaseCount || 0} bills`}
                            </div>
                        </div>

                        <div className="erp-card" style={{ padding: '12px 14px', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>
                                {isCustomer ? 'Open AR Credit' : 'Open AP Credit'}
                            </div>
                            <div style={{ fontSize: 16.5, fontWeight: 800, color: (isCustomer ? partner.arBalance : partner.apBalance) > 0 ? '#d97706' : 'var(--erp-text)' }}>
                                ETB {fmtETB(isCustomer ? partner.arBalance : partner.apBalance)}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                                {activityData.openCreditsCount} open record{activityData.openCreditsCount === 1 ? '' : 's'}
                            </div>
                        </div>

                        <div className="erp-card" style={{ padding: '12px 14px', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>
                                {isCustomer ? 'Customer Wallet' : 'Vendor Wallet'}
                            </div>
                            <div style={{ fontSize: 16.5, fontWeight: 800, color: partner.walletBalance > 0 ? '#16a34a' : 'var(--erp-text)' }}>
                                ETB {fmtETB(partner.walletBalance)}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                                Available credit
                            </div>
                        </div>

                        <div className="erp-card" style={{ padding: '12px 14px', background: 'var(--erp-card-alt)' }}>
                            <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 4 }}>
                                {isCustomer ? 'Deliveries Linked' : 'Payments Logged'}
                            </div>
                            <div style={{ fontSize: 16.5, fontWeight: 800 }}>
                                {isCustomer ? activityData.deliveriesCount : activityData.paymentsCount}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                                {isCustomer ? 'Waybills & consignments' : 'Settlement deposits'}
                            </div>
                        </div>
                    </div>

                    {/* 2x2 Contact & Location Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, paddingBottom: 16, marginBottom: 16, borderBottom: '1px solid var(--erp-border)', fontSize: 13 }}>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                            <Phone size={15} color="var(--erp-accent-dk)" style={{ marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 2 }}>Phone Numbers</div>
                                <div className="tabular-nums" style={{ fontWeight: 700 }}>
                                    {partner.phone1 || '—'}
                                    {partner.phone2 && <span style={{ fontWeight: 400, color: 'var(--erp-muted)' }}> / {partner.phone2}</span>}
                                </div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                            <MapPin size={15} color="var(--erp-accent-dk)" style={{ marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 2 }}>Physical Address</div>
                                <div style={{ fontWeight: 600 }}>{partner.address || '—'}</div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                            <User size={15} color="var(--erp-accent-dk)" style={{ marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 2 }}>Primary Contact</div>
                                <div style={{ fontWeight: 600 }}>
                                    {isCompany ? (partner.contactName || '—') : partner.name}
                                    {isCompany && partner.contactPosition && <span style={{ fontWeight: 400, color: 'var(--erp-muted)' }}> · {partner.contactPosition}</span>}
                                </div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                            <Mail size={15} color="var(--erp-accent-dk)" style={{ marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <div style={{ fontSize: 11.5, color: 'var(--erp-muted)', marginBottom: 2 }}>
                                    {isCustomer ? 'Telegram Notification ID' : 'Vendor Category'}
                                </div>
                                <div className="tabular-nums" style={{ fontWeight: 600 }}>
                                    {isCustomer ? (partner.telegramChatId || '—') : (partner.vendorTypeName || 'Uncategorized')}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* RECENT LINKED ACTIVITY */}
                    <div style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Recent Linked Activity</span>
                            <span style={{ fontSize: 11.5, color: 'var(--erp-muted)' }}>Latest {activityData.recentActivity.length} records</span>
                        </div>
                        <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden' }}>
                            <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                                <thead style={{ background: 'var(--erp-card-alt)', borderBottom: '1px solid var(--erp-border)', fontSize: 11, color: 'var(--erp-muted)' }}>
                                    <tr>
                                        <th style={{ padding: '8px 12px' }}>Document</th>
                                        <th style={{ padding: '8px 10px' }}>Date</th>
                                        <th style={{ padding: '8px 10px' }}>Activity</th>
                                        <th style={{ padding: '8px 10px' }}>Status</th>
                                        <th style={{ padding: '8px 12px' }} className="text-end">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loadingActivity ? (
                                        <tr><td colSpan={5} className="text-center text-muted py-3">Loading recent activity...</td></tr>
                                    ) : activityData.recentActivity.length > 0 ? (
                                        activityData.recentActivity.map((act, idx) => (
                                            <tr key={`${act.docId}-${idx}`} style={{ borderBottom: '1px solid var(--erp-border)' }}>
                                                <td style={{ padding: '8px 12px' }}><span className="erp-id-accent">{act.docId}</span></td>
                                                <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', color: 'var(--erp-muted)' }}>{fmtDate(act.date)}</td>
                                                <td style={{ padding: '8px 10px', fontWeight: 500 }}>{act.activity}</td>
                                                <td style={{ padding: '8px 10px', color: act.status === 'Credit' ? '#d97706' : act.status === 'Paid' || act.status === 'Processed' ? '#16a34a' : 'var(--erp-muted)', fontWeight: 600 }}>
                                                    {act.status}
                                                </td>
                                                <td style={{ padding: '8px 12px', fontWeight: 700 }} className="text-end">
                                                    {act.amount !== null ? `ETB ${fmtETB(act.amount)}` : '—'}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr><td colSpan={5} className="text-center text-muted py-3">No linked transactions yet.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Warm Amber Financial Delete Lock Banner */}
                    {isLocked && (
                        <div style={{
                            padding: '10px 14px',
                            borderRadius: 8,
                            background: 'rgba(245, 158, 11, 0.08)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            display: 'flex',
                            gap: 10,
                            alignItems: 'flex-start',
                            fontSize: 12,
                            color: 'var(--erp-text)'
                        }}>
                            <Lock size={15} color="#d97706" style={{ marginTop: 2, flexShrink: 0 }} />
                            <div>
                                <strong style={{ color: '#b45309' }}>Delete locked to protect financial records:</strong> {lockText}. Use <strong>Archive</strong> instead of deleting so invoices, credits, and wallet ledgers remain intact.
                            </div>
                        </div>
                    )}
                </div>

                {/* Inline Confirm Strip */}
                {inlineConfirm && (
                    <div style={{ padding: '10px 24px', background: 'var(--erp-accent-tint)', borderTop: '1px solid var(--erp-accent)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                            {inlineConfirm === 'delete'
                                ? `Permanently delete ${partner.name}? (This partner has no linked transactions.)`
                                : isActive
                                    ? `Archive ${partner.name}? All historical invoices, ledgers, and balances will be preserved.`
                                    : `Reactivate ${partner.name} so it appears in active selectors again?`}
                        </span>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="erp-btn" onClick={() => setInlineConfirm(null)} disabled={busy}>Cancel</button>
                            <button
                                type="button"
                                className="erp-btn active"
                                style={inlineConfirm === 'delete' ? { background: 'var(--erp-danger)', borderColor: 'var(--erp-danger)', color: '#fff' } : undefined}
                                disabled={busy}
                                onClick={() => {
                                    if (inlineConfirm === 'delete') runAction(() => onDelete(partner.id));
                                    else runAction(() => onToggleArchive(partner.id, !isActive));
                                }}
                            >
                                {busy ? 'Saving...' : 'Confirm'}
                            </button>
                        </div>
                    </div>
                )}

                {/* Footer Matching Screenshot */}
                <div style={{ padding: '12px 24px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                        {canEdit && (
                            <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)' }} onClick={() => setInlineConfirm('archive')}>
                                {isActive ? <><Archive size={13} /> Archive</> : <><RotateCcw size={13} /> Reactivate</>}
                            </button>
                        )}
                        {canDeleteNow ? (
                            <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setInlineConfirm('delete')}>
                                <Trash2 size={13} /> Delete
                            </button>
                        ) : isLocked ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--erp-muted)' }}>
                                <Lock size={13} /> Delete locked
                            </span>
                        ) : null}
                    </div>

                    <div style={{ display: 'inline-flex', gap: 8 }}>
                        <button
                            type="button"
                            className="erp-btn"
                            style={{ background: 'var(--erp-card)' }}
                            onClick={() => profilePrintRef.current && printElement(profilePrintRef.current, `${partner.id}_${partner.name}`)}
                        >
                            <Printer size={13} /> Print Profile
                        </button>
                        {canEdit && (
                            <button
                                type="button"
                                className="erp-btn"
                                style={{ background: '#1a3a3f', color: '#fff', borderColor: '#1a3a3f' }}
                                onClick={() => onEdit(partner)}
                            >
                                <Edit2 size={13} /> {isCustomer ? 'Edit Customer' : 'Edit Vendor'}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PartnerDetailModal;
