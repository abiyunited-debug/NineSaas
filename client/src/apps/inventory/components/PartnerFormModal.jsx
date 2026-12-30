import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X } from 'lucide-react';
import API_URL from '../config';

const API_PARTNERS = `${API_URL}/partners`;

const normalizePhonePreview = (raw) => {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.startsWith('251') && digits.length === 12) digits = '0' + digits.slice(3);
    return digits;
};

const PartnerFormModal = ({
    isOpen,
    kind = 'customer', // 'customer' | 'vendor'
    editPartner = null,
    vendorTypes = [],
    usersList = [],
    onClose,
    onSubmit,
    onRefreshVendorTypes,
    saving = false,
    notify
}) => {
    const isCustomer = kind === 'customer';
    const [partnerType, setPartnerType] = useState('Company');
    const [name, setName] = useState('');
    const [tin, setTin] = useState('');
    const [contactName, setContactName] = useState('');
    const [contactPosition, setContactPosition] = useState('');
    const [phone1, setPhone1] = useState('');
    const [phone2, setPhone2] = useState('');
    const [address, setAddress] = useState('');
    const [telegramChatId, setTelegramChatId] = useState('');
    const [salesPersonId, setSalesPersonId] = useState('');
    const [vendorTypeId, setVendorTypeId] = useState('');

    // Inline quick-add vendor type
    const [showQuickVT, setShowQuickVT] = useState(false);
    const [quickVTName, setQuickVTName] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        setShowQuickVT(false);
        setQuickVTName('');
        if (editPartner) {
            setPartnerType(editPartner.partnerType || (editPartner.tin && editPartner.tin !== '0000000000' ? 'Company' : 'Personal'));
            setName(editPartner.name || '');
            setTin(editPartner.tin && editPartner.tin !== '0000000000' ? editPartner.tin : '');
            setContactName(editPartner.contactName || '');
            setContactPosition(editPartner.contactPosition || '');
            setPhone1(editPartner.phone1 || '');
            setPhone2(editPartner.phone2 || '');
            setAddress(editPartner.address || '');
            setTelegramChatId(editPartner.telegramChatId || '');
            setSalesPersonId(editPartner.salesPersonId ? String(editPartner.salesPersonId) : '');
            setVendorTypeId(editPartner.vendorTypeId ? String(editPartner.vendorTypeId) : '');
        } else {
            setPartnerType('Company');
            setName('');
            setTin('');
            setContactName('');
            setContactPosition('');
            setPhone1('');
            setPhone2('');
            setAddress('');
            setTelegramChatId('');
            setSalesPersonId('');
            setVendorTypeId('');
        }
    }, [isOpen, editPartner]);

    const handleQuickAddVT = async () => {
        if (!quickVTName.trim()) return;
        try {
            const res = await axios.post(`${API_PARTNERS}/vendortypes`, { name: quickVTName.trim() });
            await (onRefreshVendorTypes && onRefreshVendorTypes());
            if (res.data?.id) setVendorTypeId(String(res.data.id));
            setShowQuickVT(false);
            setQuickVTName('');
            notify && notify(`Vendor type "${quickVTName.trim()}" added`, 'success');
        } catch (err) {
            notify && notify(err.response?.data?.message || 'Failed to add vendor type', 'error');
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const payload = {
            partnerType,
            name: name.trim(),
            tin: tin.trim(),
            contactName: partnerType === 'Company' ? contactName.trim() : '',
            contactPosition: partnerType === 'Company' ? contactPosition.trim() : '',
            phone1: phone1.trim(),
            phone2: phone2.trim(),
            address: address.trim()
        };
        if (isCustomer) {
            payload.telegramChatId = telegramChatId.trim();
            payload.salesPersonId = salesPersonId ? Number(salesPersonId) : null;
        } else {
            payload.vendorTypeId = vendorTypeId ? Number(vendorTypeId) : null;
        }
        onSubmit(payload);
    };

    if (!isOpen) return null;

    const normPhone1 = normalizePhonePreview(phone1);

    return (
        <div className="modal-overlay" style={{ zIndex: 1230 }}>
            <form
                onSubmit={handleSubmit}
                style={{
                    width: '95vw',
                    maxWidth: 660,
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
                <div style={{ padding: '14px 20px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: '#fff' }}>
                        {editPartner ? `Edit ${isCustomer ? 'Customer' : 'Vendor'} — ${editPartner.id}` : `New ${isCustomer ? 'Customer' : 'Vendor'}`}
                    </h3>
                    <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                </div>

                <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
                    {/* Company vs Personal Toggle */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                        <div className="erp-preset-group">
                            <button type="button" className={`erp-preset-btn ${partnerType === 'Company' ? 'active' : ''}`} onClick={() => setPartnerType('Company')}>
                                Company (TIN Required)
                            </button>
                            <button type="button" className={`erp-preset-btn ${partnerType === 'Personal' ? 'active' : ''}`} onClick={() => setPartnerType('Personal')}>
                                Personal (Phone Required)
                            </button>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 12, marginBottom: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                                {partnerType === 'Company' ? 'Company Name *' : 'Full Name *'}
                            </label>
                            <input type="text" className="erp-input" style={{ width: '100%' }} value={name} onChange={e => setName(e.target.value)} required />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                                TIN (10 digits) {partnerType === 'Company' ? '*' : '(Optional)'}
                            </label>
                            <input
                                type="text"
                                className="erp-input tabular-nums"
                                style={{ width: '100%' }}
                                placeholder={partnerType === 'Company' ? '0012345678' : 'Leave blank for 0000000000'}
                                value={tin}
                                onChange={e => setTin(e.target.value)}
                                required={partnerType === 'Company'}
                            />
                        </div>
                    </div>

                    {partnerType === 'Company' && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Contact Person</label>
                                <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="e.g. Abebe Kebede" value={contactName} onChange={e => setContactName(e.target.value)} />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Contact Position</label>
                                <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="e.g. Procurement Manager" value={contactPosition} onChange={e => setContactPosition(e.target.value)} />
                            </div>
                        </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                                Primary Phone {partnerType === 'Personal' ? '*' : ''}
                            </label>
                            <input
                                type="text"
                                className="erp-input tabular-nums"
                                style={{ width: '100%' }}
                                placeholder="+251 911-22-33-44 or 0911..."
                                value={phone1}
                                onChange={e => setPhone1(e.target.value)}
                                required={partnerType === 'Personal'}
                            />
                            {phone1 && normPhone1 && normPhone1 !== phone1 && (
                                <div className="tabular-nums" style={{ fontSize: 10.5, color: 'var(--erp-muted)', marginTop: 2 }}>
                                    Normalized: {normPhone1}
                                </div>
                            )}
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Secondary Phone</label>
                            <input type="text" className="erp-input tabular-nums" style={{ width: '100%' }} placeholder="Optional" value={phone2} onChange={e => setPhone2(e.target.value)} />
                        </div>
                    </div>

                    <div style={{ marginBottom: 12 }}>
                        <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Address</label>
                        <input type="text" className="erp-input" style={{ width: '100%' }} placeholder="City, Sub-city, Building..." value={address} onChange={e => setAddress(e.target.value)} />
                    </div>

                    {isCustomer ? (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Assigned Sales Rep</label>
                                <select className="erp-select" style={{ width: '100%' }} value={salesPersonId} onChange={e => setSalesPersonId(e.target.value)}>
                                    <option value="">Unassigned</option>
                                    {(usersList || []).map(u => {
                                        const label = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username;
                                        return <option key={u.id} value={u.id}>{label}</option>;
                                    })}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Telegram Chat ID</label>
                                <input type="text" className="erp-input tabular-nums" style={{ width: '100%' }} placeholder="Optional Telegram ID" value={telegramChatId} onChange={e => setTelegramChatId(e.target.value)} />
                            </div>
                        </div>
                    ) : (
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <label style={{ fontSize: 11.5, fontWeight: 700 }}>Vendor Type / Category</label>
                                <button type="button" onClick={() => setShowQuickVT(v => !v)} style={{ background: 'none', border: 'none', padding: 0, fontSize: 11, color: 'var(--erp-accent-dk)', cursor: 'pointer', fontWeight: 700 }}>
                                    + Add Type
                                </button>
                            </div>
                            {showQuickVT && (
                                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                                    <input type="text" className="erp-input" style={{ flex: 1 }} placeholder="New vendor type name..." value={quickVTName} onChange={e => setQuickVTName(e.target.value)} />
                                    <button type="button" className="erp-btn active" onClick={handleQuickAddVT}>Save</button>
                                </div>
                            )}
                            <select className="erp-select" style={{ width: '100%' }} value={vendorTypeId} onChange={e => setVendorTypeId(e.target.value)}>
                                <option value="">Uncategorized</option>
                                {(vendorTypes || []).map(vt => <option key={vt.id} value={vt.id}>{vt.name}</option>)}
                            </select>
                        </div>
                    )}
                </div>

                <div style={{ padding: '12px 20px', background: 'var(--erp-card-alt)', borderTop: '1px solid var(--erp-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
                    <button type="submit" className="erp-btn active" disabled={saving}>
                        {saving ? 'Saving...' : editPartner ? 'Update' : 'Create'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default PartnerFormModal;
