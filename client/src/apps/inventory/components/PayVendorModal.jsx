import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { X, Banknote, Wallet } from 'lucide-react';
import API_URL from '../config';

const API_PURCHASES = `${API_URL}/purchases`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PayVendorModal = ({
    isOpen,
    onClose,
    initialMode = 'bank',
    initialVendorId = '',
    initialCreditId = '',
    editingDeposit = null,
    vendors = [],
    vendorBalances = [],
    vendorCredits = [],
    paymentMethods = [],
    onSuccess,
    notify
}) => {
    const [mode, setMode] = useState(initialMode); // 'bank' | 'wallet'
    const [vendorId, setVendorId] = useState(initialVendorId);
    const [creditId, setCreditId] = useState(initialCreditId);
    const [amount, setAmount] = useState('');
    const [paymentMethodId, setPaymentMethodId] = useState('');
    const [referenceNo, setReferenceNo] = useState('');
    const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (editingDeposit) {
            setMode('bank');
            setVendorId(editingDeposit.VendorId || '');
            setCreditId(editingDeposit.AppliedToCreditId || '');
            setAmount(String(editingDeposit.DepositAmount || ''));
            let pmId = '';
            try {
                const parsed = typeof editingDeposit.PaymentMethodIds === 'string'
                    ? JSON.parse(editingDeposit.PaymentMethodIds)
                    : editingDeposit.PaymentMethodIds;
                if (Array.isArray(parsed) && parsed.length) pmId = String(parsed[0]);
            } catch (_) {}
            setPaymentMethodId(pmId);
            setReferenceNo(editingDeposit.ReferenceNo || '');
            setPayDate(editingDeposit.DepositDate ? new Date(editingDeposit.DepositDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
            setNotes(editingDeposit.Notes || '');
        } else {
            setMode(initialMode || 'bank');
            setVendorId(initialVendorId || '');
            setCreditId(initialCreditId || '');
            setAmount('');
            setPaymentMethodId(paymentMethods?.[0]?.id ? String(paymentMethods[0].id) : '');
            setReferenceNo('');
            setPayDate(new Date().toISOString().split('T')[0]);
            setNotes('');
        }
    }, [isOpen, initialMode, initialVendorId, initialCreditId, editingDeposit]);

    const openCredits = useMemo(() => {
        return (vendorCredits || []).filter(c => {
            if (editingDeposit && c.id === editingDeposit.AppliedToCreditId) return true;
            if (c.Status === 'Settled') return false;
            if (vendorId && String(c.VendorId) !== String(vendorId)) return false;
            return true;
        });
    }, [vendorCredits, vendorId, editingDeposit]);

    const selectedCredit = useMemo(() => {
        return (vendorCredits || []).find(c => String(c.id) === String(creditId)) || null;
    }, [vendorCredits, creditId]);

    const effectiveVendorId = vendorId || selectedCredit?.VendorId || '';

    const vendorWalletBal = useMemo(() => {
        if (!effectiveVendorId) return 0;
        const b = (vendorBalances || []).find(x => String(x.id) === String(effectiveVendorId));
        return parseFloat(b?.walletBalance || 0);
    }, [vendorBalances, effectiveVendorId]);

    const remainingBal = selectedCredit ? parseFloat(selectedCredit.RemainingAmount || 0) : 0;
    const numAmt = parseFloat(amount) || 0;
    const appliedToCredit = selectedCredit ? Math.min(numAmt, remainingBal) : 0;
    const overflowToWallet = mode === 'bank' && selectedCredit && numAmt > remainingBal ? numAmt - remainingBal : 0;

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedCredit && !editingDeposit) {
            notify && notify('Please select an open AP credit bill', 'error');
            return;
        }
        if (numAmt <= 0) {
            notify && notify('Amount must be greater than 0', 'error');
            return;
        }

        setSubmitting(true);
        try {
            if (mode === 'wallet') {
                if (numAmt > vendorWalletBal + 0.01) {
                    notify && notify('Amount exceeds available vendor wallet balance', 'error');
                    setSubmitting(false);
                    return;
                }
                // Fixed bug: pass CreditPurchaseId: selectedCredit.id (CRP-*, NOT PurchaseId)
                await axios.post(`${API_PURCHASES}/wallet/apply-balance`, {
                    VendorId: effectiveVendorId,
                    CreditPurchaseId: selectedCredit.id,
                    AmountToApply: numAmt
                });
                notify && notify('Vendor wallet balance applied to AP credit', 'success');
            } else {
                const payload = {
                    PurchaseId: selectedCredit?.PurchaseId || editingDeposit?.PurchaseId,
                    VendorId: effectiveVendorId,
                    DepositAmount: numAmt,
                    PaymentMethodIds: paymentMethodId ? [Number(paymentMethodId)] : [],
                    ReferenceNo: referenceNo,
                    DepositDate: payDate,
                    Notes: notes
                };
                if (editingDeposit) {
                    await axios.put(`${API_PURCHASES}/deposits/purchase/${editingDeposit.id}`, payload);
                    notify && notify('Vendor payment updated', 'success');
                } else {
                    await axios.post(`${API_PURCHASES}/deposits/purchase`, payload);
                    notify && notify(
                        overflowToWallet > 0
                            ? `Payment recorded (ETB ${fmtETB(overflowToWallet)} added to vendor wallet)`
                            : 'Vendor payment recorded',
                        'success'
                    );
                }
            }
            onSuccess && onSuccess();
            onClose();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to record vendor payment', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1250 }}>
            <form
                onSubmit={handleSubmit}
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw',
                    maxWidth: 560,
                    background: 'var(--erp-card)',
                    color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>
                        {editingDeposit ? `Edit Vendor Payment (${editingDeposit.id})` : 'Pay Vendor / Settle AP'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                </div>

                <div style={{ padding: '16px 20px' }}>
                    {/* 2-Way Toggle */}
                    {!editingDeposit && (
                        <div className="erp-preset-group" style={{ width: '100%', marginBottom: 14 }}>
                            <button
                                type="button"
                                className={`erp-preset-btn ${mode === 'bank' ? 'active' : ''}`}
                                style={{ flex: 1, padding: '8px 10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                                onClick={() => setMode('bank')}
                            >
                                <Banknote size={14} /> Cash / Bank Transfer
                            </button>
                            <button
                                type="button"
                                className={`erp-preset-btn ${mode === 'wallet' ? 'active' : ''}`}
                                style={{ flex: 1, padding: '8px 10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                                onClick={() => setMode('wallet')}
                            >
                                <Wallet size={14} /> Apply Vendor Wallet
                            </button>
                        </div>
                    )}

                    <div style={{ display: 'grid', gap: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Vendor</label>
                            <select
                                className="erp-select"
                                style={{ width: '100%' }}
                                value={effectiveVendorId}
                                onChange={e => { setVendorId(e.target.value); setCreditId(''); }}
                                disabled={Boolean(editingDeposit)}
                            >
                                <option value="">All Vendors...</option>
                                {(vendors || []).map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                            </select>
                            {effectiveVendorId && (
                                <div className="tabular-nums" style={{ fontSize: 11.5, marginTop: 4, color: '#16a34a', fontWeight: 600 }}>
                                    Available Vendor Wallet: ETB {fmtETB(vendorWalletBal)}
                                </div>
                            )}
                        </div>

                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Open AP Credit Bill</label>
                            <select
                                className="erp-select"
                                style={{ width: '100%' }}
                                value={creditId}
                                onChange={e => {
                                    setCreditId(e.target.value);
                                    const found = (vendorCredits || []).find(c => String(c.id) === String(e.target.value));
                                    if (found && !vendorId) setVendorId(found.VendorId || '');
                                }}
                                required
                                disabled={Boolean(editingDeposit)}
                            >
                                <option value="">Select open AP credit...</option>
                                {openCredits.map(c => (
                                    <option key={c.id} value={c.id}>
                                        {c.id} · {c.PurchaseId} · {c.vendorName || 'Vendor'} — Due ETB {fmtETB(c.RemainingAmount)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Amount (ETB)</label>
                                {selectedCredit && (
                                    <button
                                        type="button"
                                        className="erp-btn"
                                        style={{ fontSize: 11, padding: '2px 8px' }}
                                        onClick={() => {
                                            const maxVal = mode === 'wallet' ? Math.min(remainingBal, vendorWalletBal) : remainingBal;
                                            setAmount(maxVal.toFixed(2));
                                        }}
                                    >
                                        {mode === 'wallet' ? 'Apply Max' : 'Full Balance'} (ETB {fmtETB(mode === 'wallet' ? Math.min(remainingBal, vendorWalletBal) : remainingBal)})
                                    </button>
                                )}
                            </div>
                            <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                className="erp-input tabular-nums"
                                style={{ width: '100%', fontWeight: 700, fontSize: 14 }}
                                value={amount}
                                onChange={e => setAmount(e.target.value)}
                                required
                            />
                        </div>

                        {/* Live Overpayment Auto-Wallet Split Preview */}
                        {overflowToWallet > 0.009 && (
                            <div className="tabular-nums" style={{ padding: '10px 12px', borderRadius: 6, background: 'var(--erp-accent-tint)', border: '1px solid var(--erp-accent)', fontSize: 12 }}>
                                <div style={{ fontWeight: 700, marginBottom: 3 }}>Overpayment Auto-Wallet Split</div>
                                <div>• Applied to AP Credit ({selectedCredit?.id}): <strong>ETB {fmtETB(appliedToCredit)}</strong></div>
                                <div>• Excess credited to Vendor Wallet: <strong>ETB {fmtETB(overflowToWallet)}</strong></div>
                            </div>
                        )}

                        {mode === 'bank' && (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Bank / Cash Account</label>
                                    <select className="erp-select" style={{ width: '100%' }} value={paymentMethodId} onChange={e => setPaymentMethodId(e.target.value)} required>
                                        <option value="">Select account...</option>
                                        {(paymentMethods || [])
                                            .filter(pm => !pm.name.toLowerCase().includes('wallet'))
                                            .map(pm => <option key={pm.id} value={pm.id}>{pm.name}{pm.AccountNo ? ` (${pm.AccountNo})` : ''}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Payment Date</label>
                                    <input type="date" className="erp-input" style={{ width: '100%' }} value={payDate} onChange={e => setPayDate(e.target.value)} required />
                                </div>
                            </div>
                        )}

                        {mode === 'bank' && (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Bank Ref / Slip #</label>
                                    <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="FT / Check #" value={referenceNo} onChange={e => setReferenceNo(e.target.value)} />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Notes</label>
                                    <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="Optional note..." value={notes} onChange={e => setNotes(e.target.value)} />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="erp-btn active" disabled={submitting}>
                        {submitting ? 'Saving...' : mode === 'wallet' ? 'Apply Wallet' : editingDeposit ? 'Update Payment' : 'Record Payment'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default PayVendorModal;
