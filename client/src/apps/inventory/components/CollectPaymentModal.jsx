import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { X, Banknote, Wallet } from 'lucide-react';
import API_URL from '../config';
import SearchableSelect from '../../../components/SearchableSelect';

const API_SALES = `${API_URL}/sales`;
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CollectPaymentModal = ({
    isOpen,
    onClose,
    initialMode = 'bank', // 'bank' | 'wallet'
    initialCustomerId = '',
    initialCreditId = '',
    editingDeposit = null,
    customers = [],
    customerBalances = [],
    creditSales = [],
    paymentMethods = [],
    onSuccess,
    notify
}) => {
    const [mode, setMode] = useState(initialMode);
    const [customerId, setCustomerId] = useState(initialCustomerId);
    const [creditId, setCreditId] = useState(initialCreditId);
    const [amount, setAmount] = useState('');
    const [paymentMethodId, setPaymentMethodId] = useState('');
    const [referenceNo, setReferenceNo] = useState('');
    const [depositDate, setDepositDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (editingDeposit) {
            setMode('bank');
            setCustomerId(String(editingDeposit.CustomerId || ''));
            setCreditId(String(editingDeposit.AppliedToCreditId || ''));
            setAmount(String(editingDeposit.DepositAmount || ''));
            let pmVal = '';
            try {
                const arr = typeof editingDeposit.PaymentMethodIds === 'string'
                    ? JSON.parse(editingDeposit.PaymentMethodIds)
                    : editingDeposit.PaymentMethodIds;
                if (Array.isArray(arr) && arr.length > 0) pmVal = String(arr[0]);
            } catch (_) {}
            setPaymentMethodId(pmVal);
            setReferenceNo(editingDeposit.ReferenceNo || '');
            setDepositDate(editingDeposit.DepositDate ? new Date(editingDeposit.DepositDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
            setNotes(editingDeposit.Notes || '');
        } else {
            setMode(initialMode || 'bank');
            setCustomerId(String(initialCustomerId || ''));
            setCreditId(String(initialCreditId || ''));
            setAmount('');
            setPaymentMethodId('');
            setReferenceNo('');
            setDepositDate(new Date().toISOString().slice(0, 10));
            setNotes('');
        }
    }, [isOpen, initialMode, initialCustomerId, initialCreditId, editingDeposit]);

    const openCreditsForCustomer = useMemo(() => {
        return (creditSales || []).filter(c => {
            if (c.Status === 'Settled' && (!editingDeposit || String(c.id) !== String(editingDeposit.AppliedToCreditId))) return false;
            if (customerId && String(c.CustomerId) !== String(customerId)) return false;
            return true;
        });
    }, [creditSales, customerId, editingDeposit]);

    const selectedCredit = useMemo(
        () => (creditSales || []).find(c => String(c.id) === String(creditId)),
        [creditSales, creditId]
    );

    const effectiveCustomerId = customerId || selectedCredit?.CustomerId || '';
    const customerBalanceRow = useMemo(
        () => (customerBalances || []).find(b => String(b.id) === String(effectiveCustomerId)),
        [customerBalances, effectiveCustomerId]
    );
    const walletAvailable = parseFloat(customerBalanceRow?.walletBalance || 0);
    const remainingDue = selectedCredit ? parseFloat(selectedCredit.RemainingAmount || 0) : 0;
    const enteredAmt = parseFloat(amount) || 0;
    const overflowPreview = mode === 'bank' && selectedCredit && enteredAmt > remainingDue + 0.009
        ? enteredAmt - remainingDue
        : 0;

    const customerOptions = useMemo(() => customers.map(c => ({
        value: String(c.id),
        label: `${c.name}${c.tin ? ` (${c.tin})` : ''}`,
        searchText: `${c.name} ${c.tin || ''} ${c.phone1 || ''}`
    })), [customers]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving) return;
        if (!selectedCredit && !editingDeposit?.SalesId) {
            return notify && notify('Please select an open credit invoice', 'error');
        }
        if (enteredAmt <= 0) {
            return notify && notify('Amount must be greater than 0', 'error');
        }
        if (mode === 'wallet') {
            if (enteredAmt > walletAvailable + 0.009) {
                return notify && notify(`Amount exceeds available wallet balance (ETB ${fmtETB(walletAvailable)})`, 'error');
            }
            if (enteredAmt > remainingDue + 0.009) {
                return notify && notify(`Amount exceeds remaining invoice balance (ETB ${fmtETB(remainingDue)})`, 'error');
            }
        }

        setSaving(true);
        try {
            if (mode === 'wallet') {
                await axios.post(`${API_SALES}/wallet/apply-balance`, {
                    CustomerId: effectiveCustomerId,
                    CreditSaleId: selectedCredit.id,
                    AmountToApply: enteredAmt
                });
                notify && notify('Customer wallet applied to credit invoice', 'success');
            } else if (editingDeposit) {
                await axios.put(`${API_SALES}/deposits/sale/${editingDeposit.id}`, {
                    SalesId: selectedCredit?.SalesId || editingDeposit.SalesId,
                    CustomerId: effectiveCustomerId,
                    DepositAmount: enteredAmt,
                    PaymentMethodIds: paymentMethodId ? [paymentMethodId] : [],
                    ReferenceNo: referenceNo,
                    DepositDate: depositDate,
                    Notes: notes
                });
                notify && notify('Collection deposit updated', 'success');
            } else {
                const res = await axios.post(`${API_SALES}/deposits/sale`, {
                    SalesId: selectedCredit.SalesId,
                    CustomerId: effectiveCustomerId,
                    DepositAmount: enteredAmt,
                    PaymentMethodIds: paymentMethodId ? [paymentMethodId] : [],
                    ReferenceNo: referenceNo,
                    DepositDate: depositDate,
                    Notes: notes
                });
                notify && notify(res.data?.message || 'Collection recorded', 'success');
            }
            onSuccess && onSuccess();
            onClose();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to record collection', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="modal-overlay" style={{ zIndex: 1250 }}>
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '95vw',
                    maxWidth: 580,
                    background: 'var(--erp-card)',
                    color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.25)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff', fontFamily: 'var(--font-heading)' }}>
                        {editingDeposit ? `Edit Collection · ${editingDeposit.id}` : 'Collect Payment'}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div style={{ padding: '16px 20px' }}>
                        {/* 2-Way Toggle */}
                        {!editingDeposit && (
                            <div style={{ display: 'flex', background: 'var(--erp-card-alt)', border: '1px solid var(--erp-border)', borderRadius: 6, padding: 3, gap: 4, marginBottom: 14 }}>
                                <button
                                    type="button"
                                    onClick={() => setMode('bank')}
                                    style={{
                                        flex: 1, border: 'none', borderRadius: 4, padding: '7px 10px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                                        background: mode === 'bank' ? '#62c9d5' : 'transparent',
                                        color: mode === 'bank' ? '#0f172a' : 'var(--erp-muted)'
                                    }}
                                >
                                    <Banknote size={14} /> Cash / Bank Transfer
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode('wallet')}
                                    style={{
                                        flex: 1, border: 'none', borderRadius: 4, padding: '7px 10px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                                        background: mode === 'wallet' ? '#62c9d5' : 'transparent',
                                        color: mode === 'wallet' ? '#0f172a' : 'var(--erp-muted)'
                                    }}
                                >
                                    <Wallet size={14} /> Apply Customer Wallet
                                </button>
                            </div>
                        )}

                        <div style={{ marginBottom: 12 }}>
                            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Customer</label>
                            <SearchableSelect
                                options={customerOptions}
                                value={String(effectiveCustomerId)}
                                onChange={(val) => { setCustomerId(val); setCreditId(''); }}
                                placeholder="Search Customer..."
                            />
                            {effectiveCustomerId && (
                                <div className="tabular-nums" style={{ fontSize: 11.5, marginTop: 4, color: 'var(--erp-muted)' }}>
                                    Available Wallet: <strong style={{ color: '#16a34a' }}>ETB {fmtETB(walletAvailable)}</strong>
                                </div>
                            )}
                        </div>

                        <div style={{ marginBottom: 12 }}>
                            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Open Credit Invoice *</label>
                            <select
                                className="erp-select"
                                style={{ width: '100%', padding: '8px 10px', fontSize: 12.5, background: 'var(--erp-card)' }}
                                value={creditId}
                                onChange={e => setCreditId(e.target.value)}
                                required
                            >
                                <option value="">Select Open Credit Invoice...</option>
                                {openCreditsForCustomer.map(c => (
                                    <option key={c.id} value={c.id}>
                                        {c.id} · Sale {c.SalesId} · {c.customerName || 'Customer'} — Due: ETB {fmtETB(c.RemainingAmount)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10, marginBottom: 12 }}>
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                    <label style={{ fontSize: 12, fontWeight: 700 }}>Amount (ETB) *</label>
                                    {selectedCredit && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const maxVal = mode === 'wallet' ? Math.min(walletAvailable, remainingDue) : remainingDue;
                                                setAmount(maxVal > 0 ? maxVal.toFixed(2) : '');
                                            }}
                                            style={{ background: 'transparent', border: 'none', color: 'var(--erp-accent-dk)', fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0 }}
                                        >
                                            {mode === 'wallet' ? 'Apply Max' : 'Full Balance'}
                                        </button>
                                    )}
                                </div>
                                <input
                                    type="number"
                                    step="any"
                                    min="0.01"
                                    className="erp-input tabular-nums"
                                    style={{ width: '100%', padding: '8px 10px', fontWeight: 700, background: 'var(--erp-card)' }}
                                    value={amount}
                                    onChange={e => setAmount(e.target.value)}
                                    required
                                />
                            </div>
                            {mode === 'bank' && (
                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Date *</label>
                                    <input
                                        type="date"
                                        className="erp-input"
                                        style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }}
                                        value={depositDate}
                                        onChange={e => setDepositDate(e.target.value)}
                                        required
                                    />
                                </div>
                            )}
                        </div>

                        {overflowPreview > 0 && (
                            <div className="tabular-nums" style={{ padding: '9px 12px', borderRadius: 6, marginBottom: 12, background: 'var(--erp-accent-tint)', border: '1px solid var(--erp-accent)', fontSize: 12, color: 'var(--erp-text)' }}>
                                <strong>Auto-Wallet Split:</strong> ETB <strong>{fmtETB(remainingDue)}</strong> settles {selectedCredit.SalesId}, and the excess <strong>ETB {fmtETB(overflowPreview)}</strong> moves automatically to the customer&apos;s wallet.
                            </div>
                        )}

                        {mode === 'bank' && (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                                    <div>
                                        <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Bank / Cash Account</label>
                                        <select
                                            className="erp-select"
                                            style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }}
                                            value={paymentMethodId}
                                            onChange={e => setPaymentMethodId(e.target.value)}
                                        >
                                            <option value="">Select Account...</option>
                                            {paymentMethods.map(pm => <option key={pm.id} value={pm.id}>{pm.name}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Bank Reference / Slip #</label>
                                        <input
                                            type="text"
                                            className="erp-input"
                                            style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }}
                                            placeholder="FT / Check / Slip #"
                                            value={referenceNo}
                                            onChange={e => setReferenceNo(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Notes</label>
                                    <input
                                        type="text"
                                        className="erp-input"
                                        style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }}
                                        placeholder="Optional remarks..."
                                        value={notes}
                                        onChange={e => setNotes(e.target.value)}
                                    />
                                </div>
                            </>
                        )}
                    </div>

                    <div style={{ padding: '12px 20px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-canvas)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)', padding: '7px 14px' }} onClick={onClose}>Cancel</button>
                        <button type="submit" disabled={saving} style={{ background: '#62c9d5', color: '#0f172a', border: '1px solid #46b0bc', borderRadius: 6, padding: '7px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                            {saving ? 'Saving...' : mode === 'wallet' ? 'Apply Wallet' : editingDeposit ? 'Update Collection' : 'Record Collection'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default CollectPaymentModal;
