import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { X } from 'lucide-react';
import API_URL from '../config';
import SearchableSelect from '../../../components/SearchableSelect';

const API_SALES = `${API_URL}/sales`;

const TopUpWalletModal = ({
    isOpen,
    onClose,
    initialCustomerId = '',
    customers = [],
    paymentMethods = [],
    onSuccess,
    notify
}) => {
    const [customerId, setCustomerId] = useState(initialCustomerId);
    const [amount, setAmount] = useState('');
    const [paymentMethodId, setPaymentMethodId] = useState('');
    const [referenceNo, setReferenceNo] = useState('');
    const [depositDate, setDepositDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setCustomerId(String(initialCustomerId || ''));
        setAmount('');
        setPaymentMethodId('');
        setReferenceNo('');
        setDepositDate(new Date().toISOString().slice(0, 10));
        setNotes('');
    }, [isOpen, initialCustomerId]);

    const customerOptions = useMemo(() => customers.map(c => ({
        value: String(c.id),
        label: `${c.name}${c.tin ? ` (${c.tin})` : ''}`,
        searchText: `${c.name} ${c.tin || ''} ${c.phone1 || ''}`
    })), [customers]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving) return;
        if (!customerId) return notify && notify('Please select a customer', 'error');
        if (!amount || parseFloat(amount) <= 0) return notify && notify('Deposit amount must be greater than 0', 'error');

        setSaving(true);
        try {
            await axios.post(`${API_SALES}/wallet`, {
                CustomerId: customerId,
                DepositAmount: parseFloat(amount),
                PaymentMethodIds: paymentMethodId ? [paymentMethodId] : [],
                ReferenceNo: referenceNo,
                DepositDate: depositDate,
                Notes: notes
            });
            notify && notify('Customer wallet topped up successfully', 'success');
            onSuccess && onSuccess();
            onClose();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to top up wallet', 'error');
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
                    maxWidth: 520,
                    background: 'var(--erp-card)',
                    color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.25)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff', fontFamily: 'var(--font-heading)' }}>Top Up Customer Wallet</h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div style={{ padding: '16px 20px' }}>
                        <div style={{ marginBottom: 12 }}>
                            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Customer *</label>
                            <SearchableSelect options={customerOptions} value={String(customerId)} onChange={setCustomerId} placeholder="Search Customer..." />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Advance Deposit (ETB) *</label>
                                <input type="number" step="any" min="0.01" className="erp-input tabular-nums" style={{ width: '100%', padding: '8px 10px', fontWeight: 700, background: 'var(--erp-card)' }} value={amount} onChange={e => setAmount(e.target.value)} required />
                            </div>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Deposit Date *</label>
                                <input type="date" className="erp-input" style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }} value={depositDate} onChange={e => setDepositDate(e.target.value)} required />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Bank / Cash Account</label>
                                <select className="erp-select" style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }} value={paymentMethodId} onChange={e => setPaymentMethodId(e.target.value)}>
                                    <option value="">Select Account...</option>
                                    {paymentMethods.map(pm => <option key={pm.id} value={pm.id}>{pm.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Reference / Slip #</label>
                                <input type="text" className="erp-input" style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }} placeholder="Bank Ref #" value={referenceNo} onChange={e => setReferenceNo(e.target.value)} />
                            </div>
                        </div>

                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Notes</label>
                            <input type="text" className="erp-input" style={{ width: '100%', padding: '8px 10px', background: 'var(--erp-card)' }} placeholder="Advance prepayment note..." value={notes} onChange={e => setNotes(e.target.value)} />
                        </div>
                    </div>

                    <div style={{ padding: '12px 20px', borderTop: '1px solid var(--erp-border)', background: 'var(--erp-canvas)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        <button type="button" className="erp-btn" style={{ background: 'var(--erp-card)', padding: '7px 14px' }} onClick={onClose}>Cancel</button>
                        <button type="submit" disabled={saving} style={{ background: '#62c9d5', color: '#0f172a', border: '1px solid #46b0bc', borderRadius: 6, padding: '7px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                            {saving ? 'Saving...' : 'Add Wallet Deposit'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default TopUpWalletModal;
