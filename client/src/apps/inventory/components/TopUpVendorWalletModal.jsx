import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X } from 'lucide-react';
import API_URL from '../config';

const API_PURCHASES = `${API_URL}/purchases`;

const TopUpVendorWalletModal = ({
    isOpen,
    onClose,
    initialVendorId = '',
    vendors = [],
    paymentMethods = [],
    onSuccess,
    notify
}) => {
    const [vendorId, setVendorId] = useState(initialVendorId);
    const [amount, setAmount] = useState('');
    const [paymentMethodId, setPaymentMethodId] = useState('');
    const [referenceNo, setReferenceNo] = useState('');
    const [depositDate, setDepositDate] = useState(new Date().toISOString().split('T')[0]);
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setVendorId(initialVendorId || '');
        setAmount('');
        setPaymentMethodId(paymentMethods?.[0]?.id ? String(paymentMethods[0].id) : '');
        setReferenceNo('');
        setDepositDate(new Date().toISOString().split('T')[0]);
        setNotes('');
    }, [isOpen, initialVendorId]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!vendorId) {
            notify && notify('Please select a vendor', 'error');
            return;
        }
        const amt = parseFloat(amount);
        if (!amt || amt <= 0) {
            notify && notify('Amount must be greater than 0', 'error');
            return;
        }
        setSubmitting(true);
        try {
            await axios.post(`${API_PURCHASES}/wallet/vendor`, {
                VendorId: vendorId,
                DepositAmount: amt,
                PaymentMethodIds: paymentMethodId ? [Number(paymentMethodId)] : [],
                ReferenceNo: referenceNo,
                DepositDate: depositDate,
                Notes: notes
            });
            notify && notify('Vendor wallet advance deposit recorded', 'success');
            onSuccess && onSuccess();
            onClose();
        } catch (err) {
            notify && notify(err.response?.data?.error || 'Failed to record vendor wallet deposit', 'error');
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
                    maxWidth: 480,
                    background: 'var(--erp-card)',
                    color: 'var(--erp-text)',
                    border: '1px solid var(--erp-border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
                }}
            >
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#fff' }}>Top Up Vendor Wallet (Advance)</h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                </div>

                <div style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Vendor</label>
                        <select className="erp-select" style={{ width: '100%' }} value={vendorId} onChange={e => setVendorId(e.target.value)} required>
                            <option value="">Select vendor...</option>
                            {(vendors || []).map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                        </select>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Advance Amount (ETB)</label>
                            <input type="number" step="0.01" min="0.01" className="erp-input tabular-nums" style={{ width: '100%', fontWeight: 700 }} value={amount} onChange={e => setAmount(e.target.value)} required />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Date</label>
                            <input type="date" className="erp-input" style={{ width: '100%' }} value={depositDate} onChange={e => setDepositDate(e.target.value)} required />
                        </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Bank / Cash Account</label>
                            <select className="erp-select" style={{ width: '100%' }} value={paymentMethodId} onChange={e => setPaymentMethodId(e.target.value)}>
                                <option value="">Select account...</option>
                                {(paymentMethods || [])
                                    .filter(pm => !pm.name.toLowerCase().includes('wallet'))
                                    .map(pm => <option key={pm.id} value={pm.id}>{pm.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Bank Ref / Slip #</label>
                            <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="FT / Check #" value={referenceNo} onChange={e => setReferenceNo(e.target.value)} />
                        </div>
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Notes</label>
                        <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="Advance payment note..." value={notes} onChange={e => setNotes(e.target.value)} />
                    </div>
                </div>

                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="erp-btn active" disabled={submitting}>
                        {submitting ? 'Saving...' : 'Save Advance Deposit'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default TopUpVendorWalletModal;
