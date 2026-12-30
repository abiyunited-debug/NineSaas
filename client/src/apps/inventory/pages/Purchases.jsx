import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import { Plus, ShoppingBag, CreditCard, Scan, X, Trash2, Edit2 } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission } from '../../../utils/authUtils';
import { printElement } from '../../../utils/printUtils';
import { formatERPDate, calendarModeLabel, useCalendarMode } from '../../../utils/calendarMode';
import DocumentPrintHeader from '../components/DocumentPrintHeader';
import { numberToWords } from '../../../utils/numberToWords';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import QRScannerModal from '../components/QRScannerModal';
import PurchaseBillsTable from '../components/PurchaseBillsTable';
import PurchaseVoucherModal from '../components/PurchaseVoucherModal';
import NewPurchaseModal from '../components/NewPurchaseModal';
import VendorAPSection from '../components/VendorAPSection';

const API_PURCHASES = `${API_URL}/purchases`;
const API_INVENTORY = `${API_URL}/inventory`;
const API_PARTNERS = `${API_URL}/partners`;
const API_SALES = `${API_URL}/sales`;
const API_SETTINGS = `${API_URL}/settings`;

const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Purchases = ({ user }) => {
    const { t } = useLanguage();
    const canAdd = hasPermission(user, 'purchases', 'add');
    const canEdit = hasPermission(user, 'purchases', 'edit');
    const canDelete = hasPermission(user, 'purchases', 'delete');
    const isAdmin = user?.role?.toLowerCase() === 'admin';

    const canViewTab = useCallback((tabId) => {
        if (tabId === 'log') {
            return hasTabPermission(user, 'purchases', 'log') ||
                hasTabPermission(user, 'purchases', 'balances') ||
                hasTabPermission(user, 'purchases', 'credits');
        }
        return hasTabPermission(user, 'purchases', tabId);
    }, [user]);

    const ALL_TABS = useMemo(() => [
        { id: 'history', label: t('Purchase Bills', 'Purchase Bills') },
        { id: 'balances', label: t('Vendor Accounts', 'Vendor Accounts') },
        { id: 'credits', label: t('AP Credits & Aging', 'AP Credits & Aging') },
        { id: 'log', label: t('Payments & Wallet Log', 'Payments & Wallet Log') }
    ], [t]);

    const allowedTabs = ALL_TABS.filter(tab => canViewTab(tab.id));
    const [activeTab, setActiveTab] = useState(() => allowedTabs[0]?.id || 'history');

    useEffect(() => {
        if (allowedTabs.length > 0 && !canViewTab(activeTab)) {
            setActiveTab(allowedTabs[0].id);
        }
    }, [user, activeTab, allowedTabs, canViewTab]);

    // Data state
    const [purchases, setPurchases] = useState([]);
    const [vendors, setVendors] = useState([]);
    const [items, setItems] = useState([]);
    const [taxes, setTaxes] = useState([]);
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [settings, setSettings] = useState({});
    const [vendorBalances, setVendorBalances] = useState([]);
    const [vendorCredits, setVendorCredits] = useState([]);
    const [purchaseDeposits, setPurchaseDeposits] = useState([]);
    const [vendorWallets, setVendorWallets] = useState([]);
    const [dateRange, setDateRange] = useState({ from: '', to: '' });

    // Modals & UI state
    const [notification, setNotification] = useState(null);
    const [showPurchaseModal, setShowPurchaseModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editPurchase, setEditPurchase] = useState(null);
    const [selectedPurchase, setSelectedPurchase] = useState(null);
    const [showScanner, setShowScanner] = useState(false);
    const [saving, setSaving] = useState(false);
    const [calendarMode, , toggleCalendarMode] = useCalendarMode();

    // Payment Methods Modal
    const [showPMModal, setShowPMModal] = useState(false);
    const [pmFormData, setPmFormData] = useState({ id: null, name: '', AccountNo: '' });

    const printRef = useRef(null);

    const notify = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3500);
    }, []);

    const fetchAllData = useCallback(async () => {
        try {
            const [purRes, venRes, itmRes, taxRes, pmRes, setRes, balRes, crRes, depRes, walRes] = await Promise.all([
                axios.get(API_PURCHASES),
                axios.get(`${API_PARTNERS}/vendors`),
                axios.get(`${API_INVENTORY}/items`),
                axios.get(`${API_INVENTORY}/taxes`),
                axios.get(`${API_SALES}/payment-methods`),
                axios.get(API_SETTINGS),
                axios.get(`${API_PURCHASES}/vendor-balances/overview`),
                axios.get(`${API_PURCHASES}/credits`),
                axios.get(`${API_PURCHASES}/deposits/purchase`),
                axios.get(`${API_PURCHASES}/wallet/vendor`)
            ]);
            setPurchases(purRes.data || []);
            setVendors(venRes.data || []);
            setItems(itmRes.data || []);
            setTaxes(taxRes.data || []);
            setPaymentMethods(pmRes.data || []);
            setSettings(setRes.data || {});
            setVendorBalances(balRes.data || []);
            setVendorCredits(crRes.data || []);
            setPurchaseDeposits(depRes.data || []);
            setVendorWallets(walRes.data || []);
        } catch (err) {
            notify('Error loading purchases data', 'error');
        }
    }, [notify]);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    // 4-KPI Summary Strip
    const kpis = useMemo(() => {
        const filteredPurchases = (purchases || []).filter(p => {
            const dStr = p.Date ? new Date(p.Date).toISOString().slice(0, 10) : '';
            if (dateRange.from && dStr && dStr < dateRange.from) return false;
            if (dateRange.to && dStr && dStr > dateRange.to) return false;
            return true;
        });
        const periodTotal = filteredPurchases.reduce((s, p) => s + parseFloat(p.TotalPrice || 0), 0);

        let openAP = 0;
        let openCount = 0;
        let overdueAP = 0;
        let overdueCount = 0;
        for (const c of vendorCredits || []) {
            if (c.Status === 'Settled') continue;
            const rem = parseFloat(c.RemainingAmount || 0);
            openAP += rem;
            openCount += 1;
            const days = c.CreatedAt ? Math.floor((Date.now() - new Date(c.CreatedAt).getTime()) / (1000 * 60 * 60 * 24)) : 0;
            if (days >= 30) {
                overdueAP += rem;
                overdueCount += 1;
            }
        }

        let walletAdvances = 0;
        let walletVendors = 0;
        for (const b of vendorBalances || []) {
            const w = parseFloat(b.walletBalance || 0);
            if (w > 0.009) {
                walletAdvances += w;
                walletVendors += 1;
            }
        }

        return { periodTotal, billCount: filteredPurchases.length, openAP, openCount, overdueAP, overdueCount, walletAdvances, walletVendors };
    }, [purchases, vendorCredits, vendorBalances, dateRange]);

    const handleViewPurchase = async (purchaseId) => {
        try {
            const res = await axios.get(`${API_PURCHASES}/${purchaseId}`);
            setSelectedPurchase(res.data);
        } catch (err) {
            notify('Failed to load purchase voucher', 'error');
        }
    };

    const handleEditPurchase = (purchase) => {
        setSelectedPurchase(null);
        setEditPurchase(purchase);
        setIsEditing(true);
        setShowPurchaseModal(true);
    };

    const handleSavePurchase = async (payload) => {
        setSaving(true);
        try {
            const fullPayload = { ...payload, userId: user?.id || null };
            if (isEditing && editPurchase?.ID) {
                await axios.put(`${API_PURCHASES}/${editPurchase.ID}`, fullPayload);
                notify('Purchase updated successfully', 'success');
            } else {
                await axios.post(API_PURCHASES, fullPayload);
                notify('Purchase recorded successfully', 'success');
            }
            setShowPurchaseModal(false);
            setIsEditing(false);
            setEditPurchase(null);
            await fetchAllData();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to save purchase', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDeletePurchase = async (purchaseId) => {
        try {
            await axios.delete(`${API_PURCHASES}/${purchaseId}`);
            notify('Purchase deleted successfully', 'success');
            setSelectedPurchase(null);
            await fetchAllData();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to delete purchase', 'error');
        }
    };

    const handlePrintVoucher = (purchase) => {
        setSelectedPurchase(purchase);
        setTimeout(() => {
            if (printRef.current) {
                printElement(printRef.current, `Purchase Voucher ${purchase.ID}`);
            } else {
                window.print();
            }
        }, 80);
    };

    const handleSavePM = async (e) => {
        e.preventDefault();
        try {
            if (pmFormData.id) {
                await axios.put(`${API_SALES}/payment-methods/${pmFormData.id}`, pmFormData);
                notify('Payment method updated', 'success');
            } else {
                await axios.post(`${API_SALES}/payment-methods`, pmFormData);
                notify('Payment method added', 'success');
            }
            setPmFormData({ id: null, name: '', AccountNo: '' });
            const res = await axios.get(`${API_SALES}/payment-methods`);
            setPaymentMethods(res.data || []);
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to save payment method', 'error');
        }
    };

    const handleDeletePM = async (id) => {
        try {
            await axios.delete(`${API_SALES}/payment-methods/${id}`);
            notify('Payment method deleted', 'success');
            const res = await axios.get(`${API_SALES}/payment-methods`);
            setPaymentMethods(res.data || []);
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to delete payment method', 'error');
        }
    };

    // Calendar mode synced globally via useCalendarMode()

    return (
        <div className="erp-analytics-page" style={{ paddingTop: 12 }}>
            {notification && (
                <div style={{
                    position: 'fixed', top: 64, right: 20, zIndex: 99999, padding: '10px 16px',
                    borderRadius: 8, fontWeight: 600, fontSize: 13, color: '#fff',
                    background: notification.type === 'error' ? '#dc3545' : '#16a34a',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.22)'
                }}>
                    {notification.message}
                </div>
            )}

            {/* Header */}
            <div className="erp-header-bar no-print">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ background: 'var(--erp-accent-tint)', color: 'var(--erp-accent-dk)', padding: 9, borderRadius: 8, border: '1px solid var(--erp-border)' }}>
                        <ShoppingBag size={20} />
                    </div>
                    <div>
                        <h1 className="erp-page-title">{t('purchases.title', 'Purchases & Vendor AP')}</h1>
                        <p className="erp-page-sub">{t('purchases.subtitle', 'Purchase bills, vendor accounts, AP aging, and physical vendor ledger')}</p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="erp-btn" onClick={toggleCalendarMode} title="Switch Date Format (GC / EC / Both)">
                        {calendarModeLabel(calendarMode)}
                    </button>
                    <button type="button" className="erp-btn" onClick={() => setShowScanner(true)}>
                        <Scan size={14} /> Scanner
                    </button>
                    <button type="button" className="erp-btn" onClick={() => { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }}>
                        <CreditCard size={14} /> Payment Methods
                    </button>
                    {canAdd && (
                        <button type="button" className="erp-btn active" onClick={() => { setIsEditing(false); setEditPurchase(null); setShowPurchaseModal(true); }}>
                            <Plus size={14} /> New Purchase
                        </button>
                    )}
                </div>
            </div>

            {/* 4-KPI Divider-Separated Strip */}
            <div className="erp-kpi-strip tabular-nums no-print">
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Period Purchases ({kpis.billCount} bills)</div>
                    <div className="erp-kpi-strip-val">ETB {fmtETB(kpis.periodTotal)}</div>
                </div>
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Open AP Payable ({kpis.openCount} open)</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.openAP > 0 ? 'var(--erp-warning)' : 'var(--erp-text)' }}>ETB {fmtETB(kpis.openAP)}</div>
                </div>
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Overdue AP (30+ Days · {kpis.overdueCount})</div>
                    <div className="erp-kpi-strip-val" style={{ color: kpis.overdueAP > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)' }}>ETB {fmtETB(kpis.overdueAP)}</div>
                </div>
                <div className="erp-kpi-strip-cell">
                    <div className="erp-kpi-strip-label">Vendor Wallet Advances ({kpis.walletVendors} vendors)</div>
                    <div className="erp-kpi-strip-val" style={{ color: '#16a34a' }}>ETB {fmtETB(kpis.walletAdvances)}</div>
                </div>
            </div>

            {/* Main Card Container + 4 Clean Tabs */}
            <div className="premium-table-container">
                <div className="no-print mb-3">
                    <ResponsiveTabs activeLabel={ALL_TABS.find(t => t.id === activeTab)?.label || 'Purchase Bills'}>
                        {allowedTabs.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                className={`premium-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab.id)}
                                style={{ position: 'relative' }}
                            >
                                {tab.label}
                                {tab.id === 'credits' && kpis.openCount > 0 && (
                                    <span style={{ marginLeft: 6, background: '#ef4444', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 10, fontWeight: 800 }}>
                                        {kpis.openCount}
                                    </span>
                                )}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>

                {activeTab === 'history' && canViewTab('history') && (
                    <PurchaseBillsTable
                        purchases={purchases}
                        vendorCredits={vendorCredits}
                        dateRange={dateRange}
                        setDateRange={setDateRange}
                        onRowClick={handleViewPurchase}
                        onNewPurchase={() => { setIsEditing(false); setEditPurchase(null); setShowPurchaseModal(true); }}
                        canAdd={canAdd}
                        calendarMode={calendarMode}
                    />
                )}

                {(activeTab === 'balances' || activeTab === 'credits' || activeTab === 'log') && canViewTab(activeTab) && (
                    <VendorAPSection
                        mode={activeTab === 'balances' ? 'accounts' : activeTab === 'credits' ? 'credits' : 'log'}
                        vendors={vendors}
                        vendorBalances={vendorBalances}
                        vendorCredits={vendorCredits}
                        purchaseDeposits={purchaseDeposits}
                        vendorWallets={vendorWallets}
                        paymentMethods={paymentMethods}
                        canAdd={canAdd}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        isAdmin={isAdmin}
                        onRefreshAll={fetchAllData}
                        notify={notify}
                        calendarMode={calendarMode}
                    />
                )}
            </div>

            {/* Purchase Voucher View Modal */}
            <PurchaseVoucherModal
                purchase={selectedPurchase}
                onClose={() => setSelectedPurchase(null)}
                onEdit={handleEditPurchase}
                onDelete={handleDeletePurchase}
                onPrint={handlePrintVoucher}
                canEdit={canEdit}
                canDelete={canDelete}
                calendarMode={calendarMode}
            />

            {/* New / Edit Purchase Overlay */}
            <NewPurchaseModal
                isOpen={showPurchaseModal}
                onClose={() => { setShowPurchaseModal(false); setIsEditing(false); setEditPurchase(null); }}
                onSubmit={handleSavePurchase}
                isEditing={isEditing}
                editPurchase={editPurchase}
                vendors={vendors}
                vendorBalances={vendorBalances}
                items={items}
                taxes={taxes}
                paymentMethods={paymentMethods}
                onOpenScanner={() => setShowScanner(true)}
                onOpenManagePM={() => { setPmFormData({ id: null, name: '', AccountNo: '' }); setShowPMModal(true); }}
                saving={saving}
            />

            {/* Hidden Printable Purchase Voucher Template */}
            {selectedPurchase && (
                <div style={{ display: 'none' }}>
                    <div ref={printRef} style={{ padding: 24, fontFamily: 'Public Sans, sans-serif', color: '#111' }}>
                        <DocumentPrintHeader
                            settings={settings}
                            title={settings.purchaseHeader || 'PURCHASE VOUCHER'}
                            docId={selectedPurchase.ID}
                            subtitle={`Date: ${selectedPurchase.Date ? formatERPDate(selectedPurchase.Date, calendarMode, '') : ''}`}
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 14 }}>
                            <div>
                                <strong>Vendor:</strong> {selectedPurchase.vendorName || 'Direct Supplier'}<br />
                                <strong>TIN:</strong> {selectedPurchase.vendorTin || '—'}
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <strong>FS #:</strong> {selectedPurchase.FsNumber || '—'} · <strong>MRC:</strong> {selectedPurchase.MRC || '—'}<br />
                                <strong>Ref:</strong> {selectedPurchase.RefNumber || '—'} ({selectedPurchase.SourceType || 'Direct'}{selectedPurchase.SourceRefId ? `: ${selectedPurchase.SourceRefId}` : ''})
                            </div>
                        </div>
                        <table className="print-invoice-table tabular-nums" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 16 }}>
                            <thead>
                                <tr style={{ background: '#e2e8f0' }}>
                                    <th style={{ padding: 8, textAlign: 'center', width: 34 }}>#</th>
                                    <th style={{ padding: 8, textAlign: 'left' }}>Item</th>
                                    <th style={{ padding: 8, textAlign: 'right' }}>Qty</th>
                                    <th style={{ padding: 8, textAlign: 'right' }}>Unit Cost</th>
                                    <th style={{ padding: 8, textAlign: 'right' }}>VAT</th>
                                    <th style={{ padding: 8, textAlign: 'right' }}>Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {(selectedPurchase.items || []).map((it, idx) => (
                                    <tr key={idx}>
                                        <td style={{ padding: 8, textAlign: 'center' }}>{idx + 1}</td>
                                        <td style={{ padding: 8 }}>{it.itemDescription || it.ItemId}</td>
                                        <td style={{ padding: 8, textAlign: 'right' }}>{it.Quantity}</td>
                                        <td style={{ padding: 8, textAlign: 'right' }}>{fmtETB(it.Price)}</td>
                                        <td style={{ padding: 8, textAlign: 'right' }}>{fmtETB(it.VAT)}</td>
                                        <td style={{ padding: 8, textAlign: 'right', fontWeight: 700 }}>{fmtETB(it.TotalPrice)}</td>
                                    </tr>
                                ))}
                                {Array.from({ length: Math.max(0, 4 - (selectedPurchase.items || []).length) }).map((_, emptyIdx) => (
                                    <tr key={`empty-${emptyIdx}`} style={{ height: 34 }}>
                                        <td style={{ padding: 8 }}>&nbsp;</td>
                                        <td style={{ padding: 8 }}>&nbsp;</td>
                                        <td style={{ padding: 8 }}>&nbsp;</td>
                                        <td style={{ padding: 8 }}>&nbsp;</td>
                                        <td style={{ padding: 8 }}>&nbsp;</td>
                                        <td style={{ padding: 8 }}>&nbsp;</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="print-summary-row" style={{ display: 'flex', flexWrap: 'nowrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, fontSize: 12.5 }}>
                            <div style={{ flex: '1 1 0', minWidth: 0 }}>
                                <strong>Amount in Words:</strong><br />
                                {numberToWords(parseFloat(selectedPurchase.TotalPrice || 0))}
                            </div>
                            <div className="print-totals-box" style={{ width: 260, minWidth: 240, flexShrink: 0, marginLeft: 'auto' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>Subtotal:</span><strong>ETB {fmtETB(selectedPurchase.SubPric)}</strong></div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>Input VAT:</span><strong>ETB {fmtETB(selectedPurchase.VAT)}</strong></div>
                                {parseFloat(selectedPurchase.Withholding || 0) > 0 && (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', color: '#dc2626' }}><span>Withholding:</span><strong>-ETB {fmtETB(selectedPurchase.Withholding)}</strong></div>
                                )}
                                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #111', marginTop: 4, paddingTop: 4, fontSize: 14 }}>
                                    <span>Grand Total:</span><strong>ETB {fmtETB(selectedPurchase.TotalPrice)}</strong>
                                </div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, marginTop: 36, paddingTop: 12, fontSize: 12, color: '#334155' }}>
                            <div style={{ flex: 1 }}>
                                <div style={{ borderTop: '1px solid #64748b', paddingTop: 6 }}>Prepared By: <strong>{selectedPurchase.userName || '—'}</strong></div>
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ borderTop: '1px solid #64748b', paddingTop: 6 }}>Approved By</div>
                            </div>
                            <div style={{ flex: 1 }}>
                                <div style={{ borderTop: '1px solid #64748b', paddingTop: 6 }}>Vendor / Received By</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Payment Methods Modal */}
            {showPMModal && (
                <div className="modal-overlay" style={{ zIndex: 1260 }}>
                    <div onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 520, background: 'var(--erp-card)', color: 'var(--erp-text)', border: '1px solid var(--erp-border)', borderRadius: 10, overflow: 'hidden' }}>
                        <div style={{ padding: '12px 18px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#fff' }}>Payment Methods &amp; Bank Accounts</h4>
                            <button type="button" onClick={() => setShowPMModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ padding: 16 }}>
                            <form onSubmit={handleSavePM} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, marginBottom: 14 }}>
                                <input type="text" className="erp-input" placeholder="Method / Bank Name" value={pmFormData.name} onChange={e => setPmFormData(p => ({ ...p, name: e.target.value }))} required />
                                <input type="text" className="erp-input" placeholder="Account # (optional)" value={pmFormData.AccountNo} onChange={e => setPmFormData(p => ({ ...p, AccountNo: e.target.value }))} />
                                <button type="submit" className="erp-btn active">{pmFormData.id ? 'Update' : 'Add'}</button>
                            </form>
                            <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--erp-border)', borderRadius: 6 }}>
                                <table className="table table-sm mb-0" style={{ fontSize: 12.5, color: 'var(--erp-text)' }}>
                                    <tbody>
                                        {(paymentMethods || []).map(pm => (
                                            <tr key={pm.id}>
                                                <td style={{ padding: '7px 10px', fontWeight: 600 }}>{pm.name}</td>
                                                <td style={{ padding: '7px 10px', color: 'var(--erp-muted)' }}>{pm.AccountNo || '—'}</td>
                                                <td style={{ padding: '7px 10px' }} className="text-end">
                                                    {canEdit && <button type="button" className="erp-btn me-1" style={{ padding: '2px 6px' }} onClick={() => setPmFormData({ id: pm.id, name: pm.name, AccountNo: pm.AccountNo || '' })}><Edit2 size={12} /></button>}
                                                    {canDelete && <button type="button" className="erp-btn" style={{ padding: '2px 6px', color: 'var(--erp-danger)' }} onClick={() => handleDeletePM(pm.id)}><Trash2 size={12} /></button>}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <QRScannerModal
                isOpen={showScanner}
                onClose={() => setShowScanner(false)}
                onScan={(code) => {
                    setShowScanner(false);
                    if (String(code).toUpperCase().startsWith('PUR-')) {
                        handleViewPurchase(code);
                    } else {
                        notify(`Scanned: ${code}`, 'success');
                    }
                }}
            />
        </div>
    );
};

export default Purchases;
