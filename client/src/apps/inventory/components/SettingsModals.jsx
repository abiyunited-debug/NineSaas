import React, { useState, useEffect } from 'react';
import { X, Lock, Trash2, AlertTriangle, CheckCircle, XCircle, Printer, Landmark } from 'lucide-react';
import DocumentPrintHeader from './DocumentPrintHeader';

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ───────────────────────────────────────────────────────────────────────────
   1. LIVE A4 PRINT HEADER PREVIEW MODAL
   ─────────────────────────────────────────────────────────────────────────── */
export const PrintHeaderPreviewModal = ({ isOpen, settings, onClose }) => {
    const [docKind, setDocKind] = useState('salesHeader');
    if (!isOpen) return null;

    const docOptions = [
        { key: 'salesHeader', label: 'Sales Invoice' },
        { key: 'purchaseHeader', label: 'Purchase Order' },
        { key: 'orderHeader', label: 'Sales Order' },
        { key: 'proformaHeader', label: 'Proforma' },
        { key: 'deliveryHeader', label: 'Delivery Note' }
    ];

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 740, maxHeight: '90vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Printer size={16} /> Live Print Header Preview
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
                    <div className="erp-seg-group mb-3">
                        {docOptions.map(d => (
                            <button key={d.key} type="button" className={`erp-seg-btn ${docKind === d.key ? 'active' : ''}`} onClick={() => setDocKind(d.key)}>
                                {d.label}
                            </button>
                        ))}
                    </div>

                    {/* Simulated White A4 Sheet */}
                    <div style={{ background: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: 6, padding: '24px 28px', boxShadow: '0 4px 16px rgba(0,0,0,0.08)' }}>
                        <DocumentPrintHeader
                            settings={settings}
                            title={settings[docKind] || 'DOCUMENT'}
                            docId="DOC-0001"
                            subtitle={settings.fiscalYearLabel ? `FY: ${settings.fiscalYearLabel}` : ''}
                        />

                        <div style={{ height: 70, border: '1px dashed #cbd5e1', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 12 }}>
                            Document line items &amp; totals render here
                        </div>

                        {settings.invoiceFooterNote && (
                            <div style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid #e2e8f0', fontSize: 11.5, color: '#475569' }}>
                                {settings.invoiceFooterNote}
                            </div>
                        )}
                    </div>
                </div>

                <div style={{ padding: '12px 20px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="button" className="erp-btn active" onClick={onClose}>Close Preview</button>
                </div>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   2. PAYMENT METHOD DETAIL / EDIT OVERLAY (Preserves Bank Balances & Type)
   ─────────────────────────────────────────────────────────────────────────── */
export const PaymentMethodDetailModal = ({
    pm,
    isCreate = false,
    canEdit,
    canDelete,
    saving,
    onClose,
    onSave,
    onDelete
}) => {
    const [form, setForm] = useState({ id: null, name: '', AccountNo: '', HolderName: '', AccountType: 'Bank', isDefault: false });
    const [confirmDel, setConfirmDel] = useState(false);

    useEffect(() => {
        setConfirmDel(false);
        if (pm) {
            setForm({
                id: pm.id,
                name: pm.name || '',
                AccountNo: pm.AccountNo || '',
                HolderName: pm.HolderName || '',
                AccountType: pm.AccountType || 'Bank',
                isDefault: Boolean(pm.isDefault)
            });
        } else if (isCreate) {
            setForm({ id: null, name: '', AccountNo: '', HolderName: '', AccountType: 'Bank', isDefault: false });
        }
    }, [pm, isCreate]);

    if (!pm && !isCreate) return null;

    const isLocked = Boolean(pm && (pm.isDefault || Number(pm.ledgerCount || 0) > 0));
    const lockReason = pm?.isDefault
        ? 'Default payment method cannot be deleted. Mark another account as default first.'
        : Number(pm?.ledgerCount || 0) > 0
            ? `Delete locked (${pm.ledgerCount} linked ledger entries). Manage balances in Bank & Finance.`
            : null;

    return (
        <div className="modal-overlay" style={{ zIndex: 1220 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 560, background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Landmark size={16} /> {pm ? `Payment Method · ${pm.name}` : 'Add Payment Method'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); if (form.name.trim()) onSave(form); }} style={{ padding: 20 }}>
                    {pm && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: 16 }} className="tabular-nums">
                            <div style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Current Balance</div>
                                <div style={{ fontSize: 15, fontWeight: 800 }}>ETB {fmtETB(pm.CurrentBalance)}</div>
                            </div>
                            <div style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Account Type</div>
                                <div style={{ fontSize: 14, fontWeight: 700 }}>{pm.AccountType || 'Bank'}</div>
                            </div>
                            <div style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Ledger Entries</div>
                                <div style={{ fontSize: 15, fontWeight: 800 }}>{Number(pm.ledgerCount || 0)}</div>
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="erp-field-label">Account / Method Name *</label>
                            <input className="erp-input w-100" required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. CBE Main, Telebirr, Petty Cash" />
                        </div>
                        <div>
                            <label className="erp-field-label">Account Number / Phone</label>
                            <input className="erp-input w-100" value={form.AccountNo} onChange={e => setForm(f => ({ ...f, AccountNo: e.target.value }))} placeholder="1000XXXXXXXX" />
                        </div>
                        <div>
                            <label className="erp-field-label">Account Holder</label>
                            <input className="erp-input w-100" value={form.HolderName} onChange={e => setForm(f => ({ ...f, HolderName: e.target.value }))} placeholder="Company / Custodian" />
                        </div>
                        {isCreate && (
                            <div style={{ gridColumn: '1 / -1' }}>
                                <label className="erp-field-label">Account Type</label>
                                <select className="erp-select w-100" value={form.AccountType} onChange={e => setForm(f => ({ ...f, AccountType: e.target.value }))}>
                                    <option value="Bank">Bank</option>
                                    <option value="Mobile Wallet">Mobile Wallet</option>
                                    <option value="Cash">Cash</option>
                                </select>
                            </div>
                        )}
                    </div>

                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
                        <input type="checkbox" checked={form.isDefault} onChange={e => setForm(f => ({ ...f, isDefault: e.target.checked }))} />
                        <span>Set as Default Payment Method</span>
                    </label>

                    {pm && (
                        <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--erp-muted)' }}>
                            Opening Balance (ETB {fmtETB(pm.OpeningBalance)}) and Account Type are preserved automatically. Edit financial balances in Bank &amp; Finance.
                        </div>
                    )}

                    {lockReason && (
                        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 6, background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)', fontSize: 12 }}>
                            <Lock size={14} style={{ color: '#d97706', flexShrink: 0 }} />
                            <span>{lockReason}</span>
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--erp-border)' }}>
                        <div>
                            {pm && canDelete && !isLocked && (
                                confirmDel ? (
                                    <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                        <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)', borderColor: 'var(--erp-danger)' }} onClick={() => onDelete(pm.id)}>Confirm</button>
                                        <button type="button" className="erp-btn" onClick={() => setConfirmDel(false)}>Cancel</button>
                                    </div>
                                ) : (
                                    <button type="button" className="erp-btn" style={{ color: 'var(--erp-danger)' }} onClick={() => setConfirmDel(true)}>
                                        <Trash2 size={14} /> Delete
                                    </button>
                                )
                            )}
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                            {(isCreate || canEdit) && (
                                <button type="submit" className="erp-btn active" disabled={saving || !form.name.trim()}>
                                    {saving ? 'Saving...' : pm ? 'Save Metadata' : 'Create Method'}
                                </button>
                            )}
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   3. RESTORE DRY-RUN & TYPED-PHRASE CONFIRMATION MODAL ("RESTORE")
   ─────────────────────────────────────────────────────────────────────────── */
export const RestoreConfirmModal = ({ isOpen, dryRunResult, targetModule, restoring, onClose, onConfirm }) => {
    const [phrase, setPhrase] = useState('');
    useEffect(() => { if (isOpen) setPhrase(''); }, [isOpen]);
    if (!isOpen || !dryRunResult) return null;

    const blocked = Boolean(dryRunResult.hasDisallowedTables);
    const canCommit = !blocked && phrase.trim().toUpperCase() === 'RESTORE';

    return (
        <div className="modal-overlay" style={{ zIndex: 1230 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 620, maxHeight: '90vh',
                    background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10,
                    display: 'flex', flexDirection: 'column', overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: blocked ? '#7f1d1d' : '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                        Restore Inspection — Scope: {targetModule}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
                    {blocked && (
                        <div style={{ padding: '10px 12px', borderRadius: 8, marginBottom: 14, background: 'rgba(220,53,69,0.12)', border: '1px solid rgba(220,53,69,0.45)', fontSize: 12.5, color: 'var(--erp-danger)' }}>
                            <strong>Scope Mismatch Blocked:</strong> This backup contains tables outside the selected <code>{targetModule}</code> module ({(dryRunResult.disallowedTables || []).join(', ')}). Select <strong>Full Database</strong> or upload a matching module export.
                        </div>
                    )}

                    <div style={{ border: '1px solid var(--erp-border)', borderRadius: 8, overflow: 'hidden', marginBottom: 14 }}>
                        <table className="table table-sm mb-0 tabular-nums" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                            <thead style={{ background: 'var(--erp-card-alt)', color: 'var(--erp-muted)', fontSize: 11 }}>
                                <tr>
                                    <th style={{ padding: '8px 12px' }}>Table Name</th>
                                    <th style={{ padding: '8px 12px' }} className="text-end">Rows</th>
                                    <th style={{ padding: '8px 12px' }} className="text-end">Scope Check</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(dryRunResult.tables || []).map(tb => (
                                    <tr key={tb.name} style={{ borderTop: '1px solid var(--erp-border)' }}>
                                        <td style={{ padding: '7px 12px', fontWeight: 600 }}>{tb.name}</td>
                                        <td style={{ padding: '7px 12px' }} className="text-end">{tb.rowCount}</td>
                                        <td style={{ padding: '7px 12px' }} className="text-end">
                                            {tb.allowedInTarget ? (
                                                <span style={{ color: '#16a34a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    <CheckCircle size={13} /> Allowed
                                                </span>
                                            ) : (
                                                <span style={{ color: 'var(--erp-danger)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    <XCircle size={13} /> Out of Scope
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {!blocked && (
                        <div>
                            <label className="erp-field-label">
                                Type <strong>RESTORE</strong> to overwrite the tables above:
                            </label>
                            <input
                                className="erp-input w-100"
                                value={phrase}
                                onChange={e => setPhrase(e.target.value)}
                                placeholder="Type RESTORE"
                            />
                        </div>
                    )}
                </div>

                <div style={{ padding: '12px 20px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    {!blocked && (
                        <button type="button" className="erp-btn active" disabled={!canCommit || restoring} onClick={onConfirm}>
                            {restoring ? 'Restoring...' : 'Commit Restore'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

/* ───────────────────────────────────────────────────────────────────────────
   4. PERIOD CLOSE TYPED-PHRASE CONFIRMATION MODAL ("CLOSE PERIOD")
   ─────────────────────────────────────────────────────────────────────────── */
export const PeriodCloseConfirmModal = ({ isOpen, summary, closing, onClose, onConfirm }) => {
    const [phrase, setPhrase] = useState('');
    useEffect(() => { if (isOpen) setPhrase(''); }, [isOpen]);
    if (!isOpen) return null;

    const canCommit = phrase.trim().toUpperCase() === 'CLOSE PERIOD';

    return (
        <div className="modal-overlay" style={{ zIndex: 1230 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw', maxWidth: 540, background: 'var(--erp-card)', color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#7f1d1d', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <AlertTriangle size={17} /> Confirm Period Close
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={19} /></button>
                </div>

                <div style={{ padding: 20 }}>
                    <p style={{ fontSize: 13, marginTop: 0, lineHeight: 1.5 }}>
                        This will archive and clear transactional history (sales, purchases, deliveries, credit ledgers) and seed fresh opening balances on <strong>{summary.closingDate}</strong>
                        {summary.newFiscalYearLabel ? <> for <strong>{summary.newFiscalYearLabel}</strong></> : null}.
                    </p>
                    <ul style={{ fontSize: 12.5, color: 'var(--erp-muted)', paddingLeft: 18, marginBottom: 14 }}>
                        <li>Snapshot items to seed: <strong>{summary.itemCount}</strong> SKUs across <strong>{summary.warehouseCount}</strong> warehouse rows</li>
                        <li>Consolidate Bank Ledger into Opening Balances: <strong>{summary.carryForwardBankBalances ? 'Yes' : 'No'}</strong></li>
                        <li>Clear Production &amp; Ticket tables: <strong>{summary.clearProductionAndTickets ? 'Yes' : 'No'}</strong></li>
                    </ul>

                    <label className="erp-field-label">Type <strong>CLOSE PERIOD</strong> to execute:</label>
                    <input className="erp-input w-100" value={phrase} onChange={e => setPhrase(e.target.value)} placeholder="Type CLOSE PERIOD" />
                </div>

                <div style={{ padding: '12px 20px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    <button
                        type="button"
                        className="erp-btn"
                        disabled={!canCommit || closing}
                        style={{ background: canCommit ? '#dc2626' : 'var(--erp-card)', color: canCommit ? '#fff' : 'var(--erp-muted)', borderColor: '#dc2626' }}
                        onClick={onConfirm}
                    >
                        {closing ? 'Closing Period...' : 'Execute Period Close'}
                    </button>
                </div>
            </div>
        </div>
    );
};
