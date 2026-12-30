import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import {
    Landmark, ArrowRightLeft, Plus, Download, Printer, RefreshCw,
    AlertTriangle, CheckCircle, Clock, Lock
} from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { hasPermission, hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';
import { formatERPDate, calendarModeLabel, useCalendarMode } from '../../../utils/calendarMode';
import { printElement } from '../../../utils/printUtils';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';
import DataTableWrapper from '../../../components/DataTableWrapper';
import {
    AccountDetailModal,
    TransactionDetailModal,
    AccountFormModal,
    RecordTransactionModal,
    TransferFundsModal,
    CategoryFormModal
} from '../components/FinanceModals';

const API_FINANCE = `${API_URL}/finance`;
const ALL_FINANCE_TABS = ['Accounts', 'Ledger', 'Reconciliation', 'Categories'];
const fmtETB = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Finance = ({ user: propUser }) => {
    const { t } = useLanguage();
    const user = propUser || (() => {
        try { return JSON.parse(localStorage.getItem('user')); } catch (_) { return null; }
    })();

    const canAdd = hasPermission(user, 'finance', 'add');
    const canEdit = hasPermission(user, 'finance', 'edit');
    const canDelete = hasPermission(user, 'finance', 'delete');

    const tabs = ALL_FINANCE_TABS.filter(tab => hasTabPermission(user, 'finance', tab));
    const [activeTab, setActiveTab] = useState(() => getFirstAllowedTab(user, 'finance', ALL_FINANCE_TABS, 'Accounts'));

    useEffect(() => {
        if (tabs.length > 0 && !tabs.includes(activeTab)) {
            setActiveTab(tabs[0]);
        }
    }, [tabs, activeTab]);

    const [calendarMode, , toggleCalendarMode] = useCalendarMode();

    const fmtDate = useCallback((d) => formatERPDate(d, calendarMode), [calendarMode]);

    // Data state
    const [accounts, setAccounts] = useState([]);
    const [summary, setSummary] = useState(null);
    const [categories, setCategories] = useState([]);
    const [syncing, setSyncing] = useState(false);

    // Tab 1: Accounts filter
    const [accTypeFilter, setAccTypeFilter] = useState('All');

    // Tab 2: Bank Ledger state (supports 'all' Consolidated Cashbook + individual accounts)
    const [selectedAccountId, setSelectedAccountId] = useState('all');
    const [ledgerData, setLedgerData] = useState({
        account: null,
        openingBalance: '0.00',
        totalInflow: '0.00',
        totalOutflow: '0.00',
        netFlow: '0.00',
        reconciledBalance: '0.00',
        pendingCount: 0,
        currentBalance: '0.00',
        transactions: []
    });
    const [ledgerLoading, setLedgerLoading] = useState(false);
    const [filters, setFilters] = useState({ from: '', to: '', type: 'all', category: 'all', reconciled: 'all', search: '' });

    // Tab 3: Reconciliation state
    const [reconAccountId, setReconAccountId] = useState('all');
    const [reconFilter, setReconFilter] = useState('0'); // '0' Pending Only | '1' Reconciled | 'all'
    const [reconData, setReconData] = useState({ transactions: [], currentBalance: '0.00', reconciledBalance: '0.00', pendingCount: 0 });
    const [reconLoading, setReconLoading] = useState(false);

    // Tab 4: Categories filter
    const [catScopeFilter, setCatScopeFilter] = useState('All');

    // Overlays & Modals
    const [detailAccount, setDetailAccount] = useState(null);
    const [detailTx, setDetailTx] = useState(null);
    const [accModal, setAccModal] = useState({ open: false, editing: null, error: '' });
    const [txModal, setTxModal] = useState({ open: false, defaultAccountId: '', error: '' });
    const [transferModal, setTransferModal] = useState({ open: false, prefill: null, error: '' });
    const [catModal, setCatModal] = useState({ open: false, category: null });
    const [saving, setSaving] = useState(false);
    const [notification, setNotification] = useState(null);
    const statementPrintRef = useRef(null);

    const notify = useCallback((message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 4200);
    }, []);

    const fetchCategories = useCallback(async () => {
        try {
            const res = await axios.get(`${API_FINANCE}/categories`);
            setCategories(res.data || []);
        } catch (err) {
            console.error('Failed to load categories:', err);
        }
    }, []);

    const fetchAccountsAndSummary = useCallback(async () => {
        try {
            const [accRes, sumRes] = await Promise.all([
                axios.get(`${API_FINANCE}/accounts`),
                axios.get(`${API_FINANCE}/summary`)
            ]);
            setAccounts(accRes.data || []);
            setSummary(sumRes.data || null);
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to load bank & cash accounts', 'error');
        }
    }, [notify]);

    const fetchLedger = useCallback(async (accId = selectedAccountId) => {
        try {
            setLedgerLoading(true);
            const target = accId || 'all';
            const res = await axios.get(`${API_FINANCE}/ledger/${target}`, { params: filters });
            setLedgerData(res.data);
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to load bank ledger', 'error');
        } finally {
            setLedgerLoading(false);
        }
    }, [selectedAccountId, filters, notify]);

    const fetchReconciliation = useCallback(async () => {
        try {
            setReconLoading(true);
            const res = await axios.get(`${API_FINANCE}/ledger/${reconAccountId || 'all'}`, {
                params: { reconciled: reconFilter }
            });
            setReconData(res.data);
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to load reconciliation ledger', 'error');
        } finally {
            setReconLoading(false);
        }
    }, [reconAccountId, reconFilter, notify]);

    useEffect(() => {
        fetchAccountsAndSummary();
        fetchCategories();
    }, [fetchAccountsAndSummary, fetchCategories]);

    useEffect(() => {
        if (activeTab === 'Ledger') fetchLedger(selectedAccountId);
    }, [activeTab, selectedAccountId, filters.from, filters.to, filters.type, filters.category, filters.reconciled, filters.search, fetchLedger]);

    useEffect(() => {
        if (activeTab === 'Reconciliation') fetchReconciliation();
    }, [activeTab, reconAccountId, reconFilter, fetchReconciliation]);

    const selectedAccountObj = useMemo(
        () => accounts.find(a => String(a.id) === String(selectedAccountId)) || null,
        [accounts, selectedAccountId]
    );

    const reconAccountObj = useMemo(
        () => accounts.find(a => String(a.id) === String(reconAccountId)) || null,
        [accounts, reconAccountId]
    );

    const filteredAccounts = useMemo(() => {
        return (accounts || []).filter(a => {
            if (accTypeFilter === 'All') return true;
            return String(a.AccountType || 'Bank').toLowerCase() === accTypeFilter.toLowerCase();
        });
    }, [accounts, accTypeFilter]);

    const filteredCategories = useMemo(() => {
        return (categories || []).filter(c => {
            if (catScopeFilter === 'All') return true;
            return String(c.type || 'Both').toLowerCase() === catScopeFilter.toLowerCase();
        });
    }, [categories, catScopeFilter]);

    // Handlers
    const refreshAllViews = async () => {
        await Promise.all([
            fetchAccountsAndSummary(),
            fetchCategories(),
            activeTab === 'Ledger' ? fetchLedger(selectedAccountId) : Promise.resolve(),
            activeTab === 'Reconciliation' ? fetchReconciliation() : Promise.resolve()
        ]);
    };

    const handleSaveAccount = async (payload) => {
        setSaving(true);
        setAccModal(m => ({ ...m, error: '' }));
        try {
            if (payload.id) {
                await axios.put(`${API_FINANCE}/accounts/${payload.id}`, payload);
                notify('Account updated successfully');
            } else {
                await axios.post(`${API_FINANCE}/accounts`, payload);
                notify('Account created successfully');
            }
            setAccModal({ open: false, editing: null, error: '' });
            await refreshAllViews();
        } catch (err) {
            const msg = err.response?.data?.error || 'Failed to save account';
            setAccModal(m => ({ ...m, error: msg }));
            notify(msg, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteAccount = async (id) => {
        try {
            await axios.delete(`${API_FINANCE}/accounts/${id}`);
            notify('Account deleted successfully');
            setDetailAccount(null);
            await refreshAllViews();
        } catch (err) {
            notify(err.response?.data?.error || 'Cannot delete account', 'error');
        }
    };

    const handleSaveTx = async (payload) => {
        setSaving(true);
        setTxModal(m => ({ ...m, error: '' }));
        try {
            const res = await axios.post(`${API_FINANCE}/transactions`, payload);
            notify(res.data?.needsReplenishment
                ? 'Entry recorded — Petty Cash is now negative and needs replenishment'
                : 'Transaction recorded successfully');
            setTxModal({ open: false, defaultAccountId: '', error: '' });
            await refreshAllViews();
        } catch (err) {
            const msg = err.response?.data?.error || 'Failed to record transaction';
            setTxModal(m => ({ ...m, error: msg }));
            notify(msg, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSaveTransfer = async (payload) => {
        setSaving(true);
        setTransferModal(m => ({ ...m, error: '' }));
        try {
            await axios.post(`${API_FINANCE}/transfers`, payload);
            notify('Internal fund transfer completed');
            setTransferModal({ open: false, prefill: null, error: '' });
            await refreshAllViews();
        } catch (err) {
            const msg = err.response?.data?.error || 'Transfer failed';
            setTransferModal(m => ({ ...m, error: msg }));
            notify(msg, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleReconcile = async (tx) => {
        try {
            await axios.put(`${API_FINANCE}/ledger/${tx.id}/reconcile`);
            notify(Number(tx.Reconciled) ? 'Marked as Pending' : 'Marked as Reconciled');
            setDetailTx(prev => prev && prev.id === tx.id ? { ...prev, Reconciled: Number(prev.Reconciled) ? 0 : 1 } : prev);
            await refreshAllViews();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to update reconciliation', 'error');
        }
    };

    const handleDeleteTx = async (id) => {
        try {
            await axios.delete(`${API_FINANCE}/transactions/${id}`);
            notify('Transaction deleted & running balance recalculated');
            setDetailTx(null);
            await refreshAllViews();
        } catch (err) {
            notify(err.response?.data?.error || 'Cannot delete transaction', 'error');
        }
    };

    const handleRecalculateLedger = async (accountId = selectedAccountId) => {
        if (!accountId || accountId === 'all') return;
        try {
            const res = await axios.post(`${API_FINANCE}/ledger/${accountId}/recalculate`);
            notify(res.data?.message || 'Ledger recalculated');
            await refreshAllViews();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to recalculate ledger', 'error');
        }
    };

    const handleSyncHistorical = async () => {
        setSyncing(true);
        try {
            const res = await axios.post(`${API_FINANCE}/sync-historical`);
            notify(res.data?.message || 'Historical settlements synced');
            await refreshAllViews();
        } catch (err) {
            notify(err.response?.data?.error || 'Sync failed', 'error');
        } finally {
            setSyncing(false);
        }
    };

    const handleSaveCategory = async ({ id, name, type }) => {
        setSaving(true);
        try {
            if (id) {
                await axios.put(`${API_FINANCE}/categories/${id}`, { name, type });
                notify(`Category "${name}" updated`);
            } else {
                await axios.post(`${API_FINANCE}/categories`, { name, type });
                notify(`Category "${name}" created`);
            }
            setCatModal({ open: false, category: null });
            await refreshAllViews();
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to save category', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleQuickAddCategory = async (name, type = 'Both') => {
        try {
            await axios.post(`${API_FINANCE}/categories`, { name, type });
            await fetchCategories();
            notify(`Category "${name}" added`);
            return true;
        } catch (err) {
            notify(err.response?.data?.error || 'Failed to add category', 'error');
            return false;
        }
    };

    const handleDeleteCategory = async (id) => {
        try {
            await axios.delete(`${API_FINANCE}/categories/${id}`);
            notify('Category deleted');
            setCatModal({ open: false, category: null });
            await refreshAllViews();
        } catch (err) {
            notify(err.response?.data?.error || 'Cannot delete category', 'error');
        }
    };

    const handleExportLedgerExcel = () => {
        const rows = (ledgerData.transactions || []).map(tx => ({
            'Tx Date': fmtDate(tx.TransactionDate),
            Account: tx.AccountName || selectedAccountObj?.name || '',
            Type: tx.TransactionType,
            Reference: tx.ReferenceId || '',
            Category: tx.Category || '',
            Counterparty: tx.CounterpartyName || '',
            Description: tx.Description || '',
            'Money In (ETB)': tx.Flow === 'Debit' ? Number(tx.Amount || 0) : 0,
            'Money Out (ETB)': tx.Flow === 'Credit' ? Number(tx.Amount || 0) : 0,
            'Account Running Bal (ETB)': Number(tx.RunningBalance || 0),
            Status: Number(tx.Reconciled) ? 'Reconciled' : 'Pending'
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Bank Ledger');
        XLSX.writeFile(wb, `Bank_Ledger_${selectedAccountId === 'all' ? 'All_Accounts' : (selectedAccountObj?.name || 'Account').replace(/\s+/g, '_')}.xlsx`);
    };

    const openReplenishModal = (cashAcc) => {
        const bankSource = accounts.find(a => !String(a.AccountType || '').toLowerCase().includes('cash') && parseFloat(a.BookBalance ?? a.CurrentBalance ?? 0) > 0);
        setDetailAccount(null);
        setTransferModal({
            open: true,
            error: '',
            prefill: {
                title: `Replenish ${cashAcc.name}`,
                FromAccountId: bankSource ? String(bankSource.id) : '',
                ToAccountId: String(cashAcc.id),
                Amount: Math.abs(parseFloat(cashAcc.currentBalance ?? cashAcc.BookBalance ?? cashAcc.CurrentBalance ?? 0)).toFixed(2),
                Description: `Petty cash replenishment for ${cashAcc.name}`
            }
        });
    };

    const totalLiq = parseFloat(summary?.totalLiquidity || 0);
    const bankTot = parseFloat(summary?.bankTotal || 0);
    const walletTot = parseFloat(summary?.walletTotal || 0);
    const cashTot = parseFloat(summary?.cashTotal || 0);
    const bankPct = totalLiq > 0 ? Math.round((bankTot / totalLiq) * 100) : 0;
    const negativeCashAlerts = summary?.negativeCashAccounts || [];

    // Reconciliation statement KPIs (for selected account or consolidated)
    const reconBookBal = reconAccountObj
        ? parseFloat(reconAccountObj.BookBalance ?? reconAccountObj.CurrentBalance ?? 0)
        : totalLiq;
    const reconRecBal = reconAccountObj
        ? parseFloat(reconAccountObj.ReconciledBalance || 0)
        : parseFloat(summary?.reconciledTotal || 0);
    const reconVariance = reconBookBal - reconRecBal;
    const reconPendingCnt = reconAccountObj
        ? Number(reconAccountObj.PendingCount || 0)
        : Number(summary?.pendingCount || 0);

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
                        <Landmark size={20} />
                    </div>
                    <div>
                        <h1 className="erp-page-title">{t('finance.title', 'Bank & Cash Finance')}</h1>
                        <p className="erp-page-sub">{t('finance.subtitle', 'Chronological bank ledgers, non-negative balance controls, reconciliation, and internal transfers')}</p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="erp-btn" onClick={toggleCalendarMode} title="Switch Date Format (GC / EC / Both)">
                        {calendarModeLabel(calendarMode)}
                    </button>
                    {canEdit && (
                        <button type="button" className="erp-btn" disabled={syncing} onClick={handleSyncHistorical}>
                            <RefreshCw size={14} className={syncing ? 'spin' : ''} /> {syncing ? 'Syncing...' : 'Sync Settlements'}
                        </button>
                    )}
                    {canAdd && (
                        <>
                            <button type="button" className="erp-btn" onClick={() => setTransferModal({ open: true, prefill: null, error: '' })}>
                                <ArrowRightLeft size={14} /> Transfer Funds
                            </button>
                            <button type="button" className="erp-btn active" onClick={() => setTxModal({ open: true, defaultAccountId: selectedAccountId, error: '' })}>
                                <Plus size={14} /> Record Entry
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Negative Petty Cash Replenishment Banner */}
            {negativeCashAlerts.length > 0 && (
                <div className="no-print" style={{
                    display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                    padding: '10px 16px', marginBottom: 12, borderRadius: 8,
                    background: 'rgba(217,119,6,0.12)', border: '1px solid rgba(217,119,6,0.4)', fontSize: 13
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#d97706' }}>
                        <AlertTriangle size={17} />
                        <span>
                            <strong>Petty Cash Replenishment Needed:</strong>{' '}
                            {negativeCashAlerts.map(a => `${a.name} (-ETB ${fmtETB(a.shortfall)})`).join(', ')}
                        </span>
                    </div>
                    {canAdd && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {negativeCashAlerts.map(a => (
                                <button key={a.id} type="button" className="erp-btn active" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => openReplenishModal(a)}>
                                    <ArrowRightLeft size={13} /> Replenish {a.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Top 4 Clickable KPI Summary Cards */}
            <div className="erp-kpi-strip tabular-nums no-print">
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => { setActiveTab('Accounts'); setAccTypeFilter('All'); }}>
                    <div className="erp-kpi-strip-label">Total Liquidity ({accounts.length} active)</div>
                    <div className="erp-kpi-strip-val">ETB {fmtETB(totalLiq)}</div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>Reconciled: ETB {fmtETB(summary?.reconciledTotal)}</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => { setActiveTab('Accounts'); setAccTypeFilter('Bank'); }}>
                    <div className="erp-kpi-strip-label">Bank Accounts ({summary?.bankCount || 0})</div>
                    <div className="erp-kpi-strip-val">ETB {fmtETB(bankTot)}</div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>{bankPct}% of total liquidity</div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => { setActiveTab('Accounts'); setAccTypeFilter('All'); }}>
                    <div className="erp-kpi-strip-label">Wallets &amp; Petty Cash</div>
                    <div className="erp-kpi-strip-val" style={{ color: cashTot < 0 ? '#d97706' : 'var(--erp-text)' }}>
                        ETB {fmtETB(walletTot + cashTot)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                        Wallet {fmtETB(walletTot)} · Cash {fmtETB(cashTot)}
                    </div>
                </div>
                <div className="erp-kpi-strip-cell erp-strip-card" onClick={() => { setActiveTab('Reconciliation'); setReconFilter('0'); }}>
                    <div className="erp-kpi-strip-label">Pending Reconciliation</div>
                    <div className="erp-kpi-strip-val" style={{ color: Number(summary?.pendingCount || 0) > 0 ? '#d97706' : '#16a34a' }}>
                        {Number(summary?.pendingCount || 0)} entries
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--erp-muted)', marginTop: 2 }}>
                        Variance: ETB {fmtETB(summary?.unreconciledVariance)}
                    </div>
                </div>
            </div>

            {/* Main Card Container */}
            <div className="premium-table-container">
                <div className="no-print mb-3">
                    <ResponsiveTabs activeLabel={activeTab}>
                        {tabs.map(tab => (
                            <button
                                key={tab}
                                type="button"
                                className={`premium-tab-btn ${activeTab === tab ? 'active' : ''}`}
                                onClick={() => setActiveTab(tab)}
                            >
                                {tab === 'Ledger' ? 'Bank Ledger' : tab}
                                {tab === 'Accounts' ? ` (${accounts.length})` : ''}
                                {tab === 'Reconciliation' && Number(summary?.pendingCount || 0) > 0 ? ` (${summary.pendingCount})` : ''}
                                {tab === 'Categories' ? ` (${categories.length})` : ''}
                            </button>
                        ))}
                    </ResponsiveTabs>
                </div>

                {/* ─── TAB 1: ACCOUNTS (DataTableWrapper, No Actions Column) ─── */}
                {activeTab === 'Accounts' && (
                    <>
                        <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                            <div className="erp-seg-group">
                                {['All', 'Bank', 'Mobile Wallet', 'Cash'].map(tp => (
                                    <button
                                        key={tp}
                                        type="button"
                                        className={`erp-seg-btn ${accTypeFilter === tp ? 'active' : ''}`}
                                        onClick={() => setAccTypeFilter(tp)}
                                    >
                                        {tp === 'All' ? 'All Types' : tp}
                                    </button>
                                ))}
                            </div>
                            {canAdd && (
                                <button type="button" className="erp-btn active" onClick={() => setAccModal({ open: true, editing: null, error: '' })}>
                                    <Plus size={14} /> New Account
                                </button>
                            )}
                        </div>

                        <DataTableWrapper
                            id="finance-accounts-dt"
                            dataKey={`acc-${filteredAccounts.length}-${accTypeFilter}-${summary?.totalLiquidity || 0}`}
                            pageLength={15}
                            order={[[0, 'asc']]}
                            exportTitle="Bank_Cash_Accounts"
                        >
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Account &amp; Number</th>
                                    <th>Type</th>
                                    <th>Account Holder</th>
                                    <th className="text-end">Opening Balance</th>
                                    <th className="text-end">Book Balance</th>
                                    <th className="text-end">Reconciled Balance</th>
                                    <th className="text-end">Pending</th>
                                    <th>Guard</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {filteredAccounts.map(acc => {
                                    const bookBal = parseFloat(acc.BookBalance ?? acc.CurrentBalance ?? 0);
                                    const recBal = parseFloat(acc.ReconciledBalance || 0);
                                    const txCnt = Number(acc.transactionCount || 0);
                                    return (
                                        <tr key={acc.id} style={{ cursor: 'pointer' }} onClick={() => setDetailAccount(acc)}>
                                            <td data-order={Number(acc.id)}><span className="erp-id-accent">ACC-{acc.id}</span></td>
                                            <td>
                                                <div style={{ fontWeight: 700 }}>{acc.name}</div>
                                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{acc.AccountNo || 'No account #'}</div>
                                            </td>
                                            <td style={{ fontWeight: 600 }}>{acc.AccountType || 'Bank'}</td>
                                            <td style={{ color: 'var(--erp-muted)' }}>{acc.HolderName || '—'}</td>
                                            <td className="text-end" data-order={Number(acc.OpeningBalance || 0)}>{fmtETB(acc.OpeningBalance)}</td>
                                            <td className="text-end" data-order={bookBal} style={{ fontWeight: 800, color: acc.needsReplenishment ? '#d97706' : bookBal < 0 ? 'var(--erp-danger)' : 'var(--erp-text)' }}>
                                                {fmtETB(bookBal)}
                                                {acc.needsReplenishment && (
                                                    <div style={{ fontSize: 10.5, color: '#d97706', fontWeight: 700 }}>Replenish cash</div>
                                                )}
                                            </td>
                                            <td className="text-end" data-order={recBal} style={{ color: '#16a34a', fontWeight: 600 }}>{fmtETB(recBal)}</td>
                                            <td className="text-end" data-order={Number(acc.PendingCount || 0)} style={{ color: Number(acc.PendingCount || 0) > 0 ? '#d97706' : 'var(--erp-muted)', fontWeight: 600 }}>
                                                {Number(acc.PendingCount || 0)}
                                            </td>
                                            <td>
                                                {txCnt > 0 ? (
                                                    <span style={{ fontSize: 11.5, color: 'var(--erp-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                        <Lock size={12} /> {txCnt}
                                                    </span>
                                                ) : (
                                                    <span style={{ fontSize: 11.5, color: '#16a34a', fontWeight: 600 }}>Unused</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </DataTableWrapper>
                    </>
                )}

                {/* ─── TAB 2: BANK LEDGER (DataTableWrapper, Consolidated or Single Account, No Actions Column) ─── */}
                {activeTab === 'Ledger' && (
                    <>
                        <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                <select
                                    className="erp-select"
                                    style={{ minWidth: 230, fontWeight: 600 }}
                                    value={selectedAccountId}
                                    onChange={e => setSelectedAccountId(e.target.value)}
                                >
                                    <option value="all">All Accounts (Consolidated Cashbook)</option>
                                    {accounts.map(a => (
                                        <option key={a.id} value={String(a.id)}>
                                            {a.name} ({a.AccountType || 'Bank'}) — ETB {fmtETB(a.BookBalance ?? a.CurrentBalance)}
                                        </option>
                                    ))}
                                </select>
                                <input type="date" className="erp-input" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} title="From Date" />
                                <input type="date" className="erp-input" value={filters.to} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} title="To Date" />
                                <select className="erp-select" value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}>
                                    <option value="all">All Types</option>
                                    <option value="Opening Balance">Opening Balance</option>
                                    <option value="Sale">Sale</option>
                                    <option value="Purchase">Purchase</option>
                                    <option value="Sale Deposit">Sale Deposit</option>
                                    <option value="Purchase Deposit">Purchase Deposit</option>
                                    <option value="Customer Payment">Customer Payment</option>
                                    <option value="Vendor Payment">Vendor Payment</option>
                                    <option value="Direct Deposit">Direct Deposit</option>
                                    <option value="Direct Withdrawal">Direct Withdrawal</option>
                                    <option value="Expense">Expense</option>
                                    <option value="Transfer In">Transfer In</option>
                                    <option value="Transfer Out">Transfer Out</option>
                                </select>
                                <select className="erp-select" value={filters.category} onChange={e => setFilters(f => ({ ...f, category: e.target.value }))}>
                                    <option value="all">All Categories</option>
                                    {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                </select>
                                <select className="erp-select" value={filters.reconciled} onChange={e => setFilters(f => ({ ...f, reconciled: e.target.value }))}>
                                    <option value="all">All Status</option>
                                    <option value="1">Reconciled Only</option>
                                    <option value="0">Pending Only</option>
                                </select>
                            </div>

                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {canEdit && selectedAccountId !== 'all' && (
                                    <button type="button" className="erp-btn" onClick={() => handleRecalculateLedger(selectedAccountId)}>
                                        <RefreshCw size={13} /> Recalculate
                                    </button>
                                )}
                                <button type="button" className="erp-btn" onClick={handleExportLedgerExcel}>
                                    <Download size={13} /> Excel
                                </button>
                                <button
                                    type="button"
                                    className="erp-btn active"
                                    onClick={() => statementPrintRef.current && printElement(statementPrintRef.current, `Bank_Ledger_${selectedAccountObj?.name || 'All'}`)}
                                >
                                    <Printer size={13} /> Print Statement
                                </button>
                            </div>
                        </div>

                        {/* Filtered Summary Strip */}
                        <div className="tabular-nums no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10, marginBottom: 14 }}>
                            <div style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Entries</div>
                                <div style={{ fontSize: 15, fontWeight: 800 }}>{(ledgerData.transactions || []).length}</div>
                            </div>
                            <div style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Money In</div>
                                <div style={{ fontSize: 15, fontWeight: 700, color: '#16a34a' }}>+ETB {fmtETB(ledgerData.totalInflow)}</div>
                            </div>
                            <div style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Money Out</div>
                                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--erp-danger)' }}>-ETB {fmtETB(ledgerData.totalOutflow)}</div>
                            </div>
                            <div style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Net Flow</div>
                                <div style={{ fontSize: 15, fontWeight: 700 }}>ETB {fmtETB(ledgerData.netFlow)}</div>
                            </div>
                            <div style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Book / Reconciled Bal</div>
                                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--erp-accent-dk)' }}>ETB {fmtETB(ledgerData.currentBalance)}</div>
                                <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>Rec: {fmtETB(ledgerData.reconciledBalance)}</div>
                            </div>
                        </div>

                        {ledgerLoading ? (
                            <div style={{ padding: 36, textAlign: 'center', color: 'var(--erp-muted)' }}>Loading bank ledger...</div>
                        ) : (
                            <DataTableWrapper
                                id="finance-ledger-dt"
                                dataKey={`led-${selectedAccountId}-${(ledgerData.transactions || []).length}-${filters.from}-${filters.to}-${filters.type}-${filters.category}-${filters.reconciled}-${calendarMode}`}
                                pageLength={25}
                                order={[[0, 'desc']]}
                                exportTitle={`Bank_Ledger_${selectedAccountObj?.name || 'All_Accounts'}`}
                            >
                                <thead>
                                    <tr>
                                        <th>Tx Date</th>
                                        <th>Account</th>
                                        <th>Type &amp; Reference</th>
                                        <th>Category</th>
                                        <th>Counterparty / Memo</th>
                                        <th className="text-end">Money In</th>
                                        <th className="text-end">Money Out</th>
                                        <th className="text-end">Account Running Bal</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody className="tabular-nums">
                                    {(ledgerData.transactions || []).map((tx, idx) => {
                                        const ts = tx.TransactionDate ? new Date(tx.TransactionDate).getTime() : 0;
                                        const sortKey = ts * 100000 + (Number(tx.id) || idx);
                                        const runBal = parseFloat(tx.RunningBalance || 0);
                                        return (
                                            <tr key={tx.id} style={{ cursor: 'pointer' }} onClick={() => setDetailTx(tx)}>
                                                <td data-order={sortKey} style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                                                    {fmtDate(tx.TransactionDate)}
                                                </td>
                                                <td>
                                                    <div style={{ fontWeight: 600 }}>{tx.AccountName || selectedAccountObj?.name || '—'}</div>
                                                    <div style={{ fontSize: 10.5, color: 'var(--erp-muted)' }}>{tx.AccountType || 'Bank'}</div>
                                                </td>
                                                <td>
                                                    <div style={{ fontWeight: 700 }}>{tx.TransactionType}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>
                                                        <span className="erp-id-accent">{tx.ReferenceId || `#${tx.id}`}</span>
                                                    </div>
                                                </td>
                                                <td style={{ fontSize: 12.5 }}>{tx.Category || 'General'}</td>
                                                <td style={{ maxWidth: 230 }}>
                                                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{tx.CounterpartyName || '—'}</div>
                                                    {tx.Description && <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{tx.Description}</div>}
                                                </td>
                                                <td className="text-end" data-order={tx.Flow === 'Debit' ? Number(tx.Amount || 0) : 0} style={{ color: '#16a34a', fontWeight: 700 }}>
                                                    {tx.Flow === 'Debit' ? fmtETB(tx.Amount) : '—'}
                                                </td>
                                                <td className="text-end" data-order={tx.Flow === 'Credit' ? Number(tx.Amount || 0) : 0} style={{ color: 'var(--erp-danger)', fontWeight: 700 }}>
                                                    {tx.Flow === 'Credit' ? fmtETB(tx.Amount) : '—'}
                                                </td>
                                                <td className="text-end" data-order={runBal} style={{ fontWeight: 800, color: runBal < 0 ? 'var(--erp-danger)' : 'var(--erp-text)' }}>
                                                    {fmtETB(runBal)}
                                                </td>
                                                <td>
                                                    <span style={{ fontSize: 11.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, color: Number(tx.Reconciled) ? '#16a34a' : '#d97706' }}>
                                                        {Number(tx.Reconciled) ? <CheckCircle size={12} /> : <Clock size={12} />}
                                                        {Number(tx.Reconciled) ? 'Reconciled' : 'Pending'}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </DataTableWrapper>
                        )}
                        <div className="no-print" style={{ marginTop: 10, fontSize: 11.5, color: 'var(--erp-muted)' }}>
                            Ledger rows are ordered strictly by user-entered Transaction Date (with exact entry timestamps stored in each voucher&apos;s audit trail).
                        </div>
                    </>
                )}

                {/* ─── TAB 3: RECONCILIATION (DataTableWrapper + 1-Click Verify Toggle) ─── */}
                {activeTab === 'Reconciliation' && (
                    <>
                        <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                            <select
                                className="erp-select"
                                style={{ minWidth: 240, fontWeight: 600 }}
                                value={reconAccountId}
                                onChange={e => setReconAccountId(e.target.value)}
                            >
                                <option value="all">All Accounts</option>
                                {accounts.map(a => (
                                    <option key={a.id} value={String(a.id)}>
                                        {a.name} ({a.PendingCount || 0} pending)
                                    </option>
                                ))}
                            </select>

                            <div className="erp-seg-group">
                                {[
                                    { val: '0', label: 'Pending Only' },
                                    { val: '1', label: 'Reconciled' },
                                    { val: 'all', label: 'All Entries' }
                                ].map(opt => (
                                    <button
                                        key={opt.val}
                                        type="button"
                                        className={`erp-seg-btn ${reconFilter === opt.val ? 'active' : ''}`}
                                        onClick={() => setReconFilter(opt.val)}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* 4-Column Statement Strip */}
                        <div className="tabular-nums no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, marginBottom: 14 }}>
                            <div style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Book Balance</div>
                                <div style={{ fontSize: 16, fontWeight: 800 }}>ETB {fmtETB(reconBookBal)}</div>
                            </div>
                            <div style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Reconciled Statement Bal</div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: '#16a34a' }}>ETB {fmtETB(reconRecBal)}</div>
                            </div>
                            <div style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Unreconciled Variance</div>
                                <div style={{ fontSize: 16, fontWeight: 700, color: Math.abs(reconVariance) > 0.005 ? '#d97706' : 'var(--erp-muted)' }}>
                                    ETB {fmtETB(reconVariance)}
                                </div>
                            </div>
                            <div style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--erp-border)', background: 'var(--erp-card-alt)' }}>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Pending Verification</div>
                                <div style={{ fontSize: 16, fontWeight: 800, color: reconPendingCnt > 0 ? '#d97706' : '#16a34a' }}>
                                    {reconPendingCnt} entries
                                </div>
                            </div>
                        </div>

                        {reconLoading ? (
                            <div style={{ padding: 36, textAlign: 'center', color: 'var(--erp-muted)' }}>Loading reconciliation entries...</div>
                        ) : (
                            <DataTableWrapper
                                id="finance-recon-dt"
                                dataKey={`rec-${reconAccountId}-${reconFilter}-${(reconData.transactions || []).length}-${calendarMode}`}
                                pageLength={25}
                                order={[[0, 'desc']]}
                                exportTitle="Bank_Reconciliation"
                            >
                                <thead>
                                    <tr>
                                        <th>Tx Date</th>
                                        <th>Account</th>
                                        <th>Type &amp; Ref</th>
                                        <th>Counterparty / Memo</th>
                                        <th className="text-end">Amount (ETB)</th>
                                        <th className="text-end">Running Bal</th>
                                        <th className="text-end">Verify</th>
                                    </tr>
                                </thead>
                                <tbody className="tabular-nums">
                                    {(reconData.transactions || []).map((tx, idx) => {
                                        const ts = tx.TransactionDate ? new Date(tx.TransactionDate).getTime() : 0;
                                        const sortKey = ts * 100000 + (Number(tx.id) || idx);
                                        const isRec = Number(tx.Reconciled) === 1;
                                        return (
                                            <tr key={tx.id} style={{ cursor: 'pointer' }} onClick={() => setDetailTx(tx)}>
                                                <td data-order={sortKey} style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                                                    {fmtDate(tx.TransactionDate)}
                                                </td>
                                                <td style={{ fontWeight: 600 }}>{tx.AccountName || '—'}</td>
                                                <td>
                                                    <div style={{ fontWeight: 700 }}>{tx.TransactionType}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>{tx.ReferenceId || `#${tx.id}`}</div>
                                                </td>
                                                <td style={{ fontSize: 12.5, color: 'var(--erp-muted)' }}>
                                                    {tx.CounterpartyName || tx.Description || '—'}
                                                </td>
                                                <td className="text-end" data-order={Number(tx.Amount || 0)} style={{ fontWeight: 700, color: tx.Flow === 'Debit' ? '#16a34a' : 'var(--erp-danger)' }}>
                                                    {tx.Flow === 'Debit' ? '+' : '-'}{fmtETB(tx.Amount)}
                                                </td>
                                                <td className="text-end" data-order={Number(tx.RunningBalance || 0)} style={{ fontWeight: 700 }}>
                                                    {fmtETB(tx.RunningBalance)}
                                                </td>
                                                <td className="text-end" onClick={e => e.stopPropagation()}>
                                                    {canEdit ? (
                                                        <button
                                                            type="button"
                                                            className={`erp-btn ${isRec ? '' : 'active'}`}
                                                            style={{ padding: '4px 10px', fontSize: 11.5 }}
                                                            onClick={() => handleToggleReconcile(tx)}
                                                        >
                                                            {isRec ? <><CheckCircle size={12} /> Reconciled</> : 'Mark Verified'}
                                                        </button>
                                                    ) : (
                                                        <span style={{ fontSize: 11.5, color: isRec ? '#16a34a' : '#d97706', fontWeight: 600 }}>
                                                            {isRec ? 'Reconciled' : 'Pending'}
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </DataTableWrapper>
                        )}
                    </>
                )}

                {/* ─── TAB 4: CATEGORIES (DataTableWrapper, No Actions Column) ─── */}
                {activeTab === 'Categories' && (
                    <>
                        <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                            <div className="erp-seg-group">
                                {['All', 'Income', 'Expense', 'Both'].map(sc => (
                                    <button
                                        key={sc}
                                        type="button"
                                        className={`erp-seg-btn ${catScopeFilter === sc ? 'active' : ''}`}
                                        onClick={() => setCatScopeFilter(sc)}
                                    >
                                        {sc === 'All' ? 'All Scopes' : sc}
                                    </button>
                                ))}
                            </div>
                            {canAdd && (
                                <button type="button" className="erp-btn active" onClick={() => setCatModal({ open: true, category: null })}>
                                    <Plus size={14} /> New Category
                                </button>
                            )}
                        </div>

                        <DataTableWrapper
                            id="finance-categories-dt"
                            dataKey={`cat-${filteredCategories.length}-${catScopeFilter}`}
                            pageLength={15}
                            order={[[1, 'asc']]}
                            exportTitle="Finance_Categories"
                        >
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Category Name</th>
                                    <th>Flow Scope</th>
                                    <th className="text-end">Ledger Entries</th>
                                    <th className="text-end">Total Volume (ETB)</th>
                                    <th>Delete Guard</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {filteredCategories.map(cat => (
                                    <tr key={cat.id} style={{ cursor: 'pointer' }} onClick={() => setCatModal({ open: true, category: cat })}>
                                        <td data-order={Number(cat.id)}><span className="erp-id-accent">CAT-{cat.id}</span></td>
                                        <td>
                                            <span style={{ fontWeight: 700 }}>{cat.name}</span>
                                            {cat.isSystem && (
                                                <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--erp-muted)', fontWeight: 600 }}>· System</span>
                                            )}
                                        </td>
                                        <td style={{ fontWeight: 600 }}>{cat.type || 'Both'}</td>
                                        <td className="text-end" data-order={Number(cat.entryCount || 0)} style={{ fontWeight: 700 }}>
                                            {Number(cat.entryCount || 0)}
                                        </td>
                                        <td className="text-end" data-order={Number(cat.totalVolume || 0)}>
                                            {fmtETB(cat.totalVolume)}
                                        </td>
                                        <td>
                                            {cat.isSystem ? (
                                                <span style={{ fontSize: 11.5, color: 'var(--erp-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    <Lock size={12} /> System Protected
                                                </span>
                                            ) : Number(cat.entryCount || 0) > 0 ? (
                                                <span style={{ fontSize: 11.5, color: 'var(--erp-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                    <Lock size={12} /> In Use ({cat.entryCount})
                                                </span>
                                            ) : (
                                                <span style={{ fontSize: 11.5, color: '#16a34a', fontWeight: 600 }}>Deletable</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </>
                )}
            </div>

            {/* Hidden Printable Statement Template */}
            <div style={{ display: 'none' }}>
                <div ref={statementPrintRef} style={{ padding: 20, fontFamily: 'Public Sans, sans-serif', color: '#0f172a' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #1a3a3f', paddingBottom: 10, marginBottom: 14 }}>
                        <div>
                            <h2 style={{ margin: 0 }}>BANK LEDGER STATEMENT</h2>
                            <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>
                                {selectedAccountId === 'all' ? 'All Accounts (Consolidated Cashbook)' : (selectedAccountObj?.name || 'Account')}
                            </div>
                        </div>
                        <div style={{ textAlign: 'right', fontSize: 12 }}>
                            <div><strong>Period:</strong> {filters.from ? fmtDate(filters.from) : 'Start'} — {filters.to ? fmtDate(filters.to) : 'Present'}</div>
                            <div><strong>Book Balance:</strong> ETB {fmtETB(ledgerData.currentBalance)}</div>
                        </div>
                    </div>
                    <table className="print-invoice-table tabular-nums" style={{ width: '100%', fontSize: 11.5 }}>
                        <thead>
                            <tr>
                                <th>Tx Date</th>
                                <th>Account</th>
                                <th>Type / Ref</th>
                                <th>Category / Party</th>
                                <th style={{ textAlign: 'right' }}>Money In</th>
                                <th style={{ textAlign: 'right' }}>Money Out</th>
                                <th style={{ textAlign: 'right' }}>Running Bal</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filters.from && selectedAccountId !== 'all' && (
                                <tr style={{ fontWeight: 700, background: '#f8fafc' }}>
                                    <td colSpan={6}>Opening Balance before {fmtDate(filters.from)}</td>
                                    <td style={{ textAlign: 'right' }}>ETB {fmtETB(ledgerData.openingBalance)}</td>
                                </tr>
                            )}
                            {(ledgerData.transactions || []).map(tx => (
                                <tr key={tx.id}>
                                    <td>{fmtDate(tx.TransactionDate)}</td>
                                    <td>{tx.AccountName || selectedAccountObj?.name || ''}</td>
                                    <td>{tx.TransactionType} {tx.ReferenceId ? `(${tx.ReferenceId})` : ''}</td>
                                    <td>{tx.Category || ''}{tx.CounterpartyName ? ` · ${tx.CounterpartyName}` : ''}</td>
                                    <td style={{ textAlign: 'right' }}>{tx.Flow === 'Debit' ? fmtETB(tx.Amount) : '—'}</td>
                                    <td style={{ textAlign: 'right' }}>{tx.Flow === 'Credit' ? fmtETB(tx.Amount) : '—'}</td>
                                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtETB(tx.RunningBalance)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Overlays & Modals (No Outside-Click Dismissal) */}
            <AccountDetailModal
                account={detailAccount}
                calendarMode={calendarMode}
                canAdd={canAdd}
                canEdit={canEdit}
                canDelete={canDelete}
                onClose={() => setDetailAccount(null)}
                onViewStatement={(acc) => { setDetailAccount(null); setSelectedAccountId(String(acc.id)); setActiveTab('Ledger'); }}
                onRecordEntry={(acc) => { setDetailAccount(null); setTxModal({ open: true, defaultAccountId: String(acc.id), error: '' }); }}
                onTransfer={(acc) => { setDetailAccount(null); setTransferModal({ open: true, prefill: { FromAccountId: String(acc.id) }, error: '' }); }}
                onReplenish={openReplenishModal}
                onRecalculate={(acc) => { setDetailAccount(null); handleRecalculateLedger(acc.id); }}
                onEdit={(acc) => { setDetailAccount(null); setAccModal({ open: true, editing: acc, error: '' }); }}
                onDelete={handleDeleteAccount}
            />

            <TransactionDetailModal
                tx={detailTx}
                accountName={selectedAccountObj?.name || 'Account'}
                calendarMode={calendarMode}
                canEdit={canEdit}
                canDelete={canDelete}
                onClose={() => setDetailTx(null)}
                onToggleReconcile={handleToggleReconcile}
                onDelete={handleDeleteTx}
            />

            <AccountFormModal
                isOpen={accModal.open}
                initialAccount={accModal.editing}
                saving={saving}
                errorMsg={accModal.error}
                onClose={() => setAccModal({ open: false, editing: null, error: '' })}
                onSave={handleSaveAccount}
            />

            <RecordTransactionModal
                isOpen={txModal.open}
                defaultAccountId={txModal.defaultAccountId}
                accounts={accounts}
                categories={categories}
                saving={saving}
                errorMsg={txModal.error}
                onClose={() => setTxModal({ open: false, defaultAccountId: '', error: '' })}
                onSave={handleSaveTx}
                onAddCategory={handleQuickAddCategory}
            />

            <TransferFundsModal
                isOpen={transferModal.open}
                prefill={transferModal.prefill}
                accounts={accounts}
                saving={saving}
                errorMsg={transferModal.error}
                onClose={() => setTransferModal({ open: false, prefill: null, error: '' })}
                onSave={handleSaveTransfer}
            />

            <CategoryFormModal
                isOpen={catModal.open}
                category={catModal.category}
                canEdit={canEdit}
                canDelete={canDelete}
                saving={saving}
                onClose={() => setCatModal({ open: false, category: null })}
                onSave={handleSaveCategory}
                onDelete={handleDeleteCategory}
            />
        </div>
    );
};

export default Finance;
