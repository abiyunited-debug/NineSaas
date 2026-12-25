import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { 
    Landmark, Wallet, DollarSign, ArrowRightLeft, Plus, Download, Printer, 
    RefreshCw, Search, CheckCircle, Clock, Trash2, Edit3, ArrowUpRight, 
    ArrowDownLeft, FileText, Building2, Smartphone, ShieldCheck, ChevronRight,
    Tag
} from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import API_URL from '../config';
import ResponsiveTabs from '../components/ResponsiveTabs';

const API_FINANCE = `${API_URL}/finance`;

const Finance = ({ user }) => {
    const { t, language } = useLanguage();

    const [activeTab, setActiveTab] = useState('Accounts');
    const [accounts, setAccounts] = useState([]);
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);

    // DataTable refs
    const accountsTableRef = useRef(null);
    const dtAccountsRef = useRef(null);
    const ledgerTableRef = useRef(null);
    const dtLedgerRef = useRef(null);

    // Ledger state
    const [selectedAccountId, setSelectedAccountId] = useState('');
    const [selectedTx, setSelectedTx] = useState(null);
    const [showTxDetailModal, setShowTxDetailModal] = useState(false);
    const [ledgerData, setLedgerData] = useState({
        account: null,
        totalInflow: '0.00',
        totalOutflow: '0.00',
        netFlow: '0.00',
        currentBalance: '0.00',
        transactions: []
    });
    const [ledgerLoading, setLedgerLoading] = useState(false);
    const [filters, setFilters] = useState({
        from: '',
        to: '',
        type: 'all',
        category: 'all',
        search: ''
    });

    const selectedAccountObj = accounts.find(a => String(a.id) === String(selectedAccountId));

    // Sorted ledger transactions: Latest transaction on top by default
    const sortedTransactions = useMemo(() => {
        if (!ledgerData.transactions) return [];
        return [...ledgerData.transactions].sort((a, b) => {
            const timeDiff = new Date(b.TransactionDate).getTime() - new Date(a.TransactionDate).getTime();
            if (timeDiff !== 0) return timeDiff;
            return b.id - a.id;
        });
    }, [ledgerData.transactions]);

    // Modals state
    const [showAccountModal, setShowAccountModal] = useState(false);
    const [accountForm, setAccountForm] = useState({
        id: null,
        name: '',
        AccountNo: '',
        HolderName: '',
        AccountType: 'Bank',
        OpeningBalance: '',
        OpeningBalanceDate: new Date().toISOString().split('T')[0]
    });
    const [isSavingAccount, setIsSavingAccount] = useState(false);
    const savingRef = useRef(false);

    const [showTxModal, setShowTxModal] = useState(false);
    const [txForm, setTxForm] = useState({
        PaymentMethodId: '',
        TransactionType: 'Expense',
        Amount: '',
        TransactionDate: new Date().toISOString().split('T')[0],
        Category: 'Operating Expense',
        CounterpartyName: '',
        CounterpartyAccount: '',
        ReferenceId: '',
        Description: ''
    });
    const [isSavingTx, setIsSavingTx] = useState(false);

    const [showTransferModal, setShowTransferModal] = useState(false);
    const [transferForm, setTransferForm] = useState({
        FromAccountId: '',
        ToAccountId: '',
        Amount: '',
        TransactionDate: new Date().toISOString().split('T')[0],
        ReferenceId: '',
        Description: ''
    });
    const [isSavingTransfer, setIsSavingTransfer] = useState(false);

    const [syncingHistory, setSyncingHistory] = useState(false);

    // Dynamic Categories State
    const [categories, setCategories] = useState([]);
    const [showManageCategoriesModal, setShowManageCategoriesModal] = useState(false);
    const [showInlineAddCat, setShowInlineAddCat] = useState(false);
    const [inlineCatName, setInlineCatName] = useState('');
    const [newManageCatName, setNewManageCatName] = useState('');
    const [newManageCatType, setNewManageCatType] = useState('Both');
    const [isSavingCategory, setIsSavingCategory] = useState(false);

    // Fetch dynamic categories
    const fetchCategories = async () => {
        try {
            const res = await axios.get(`${API_FINANCE}/categories`);
            setCategories(res.data || []);
        } catch (err) {
            console.error('Failed to load categories:', err);
        }
    };

    // Fetch accounts and KPI summary
    const fetchAccountsAndSummary = async () => {
        try {
            setLoading(true);
            const [accRes, sumRes] = await Promise.all([
                axios.get(`${API_FINANCE}/accounts`),
                axios.get(`${API_FINANCE}/summary`)
            ]);
            setAccounts(accRes.data || []);
            setSummary(sumRes.data || null);

            // Default selected account for ledger if none selected
            if (!selectedAccountId && accRes.data && accRes.data.length > 0) {
                setSelectedAccountId(accRes.data[0].id);
            }
        } catch (err) {
            console.error('Failed to load accounts & summary:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAccountsAndSummary();
        fetchCategories();
    }, []);

    // Fetch ledger when selected account or filters change
    const fetchLedger = async (accId = selectedAccountId) => {
        if (!accId) return;
        try {
            setLedgerLoading(true);
            const res = await axios.get(`${API_FINANCE}/ledger/${accId}`, {
                params: filters
            });
            setLedgerData(res.data);
        } catch (err) {
            console.error('Failed to load bank ledger:', err);
        } finally {
            setLedgerLoading(false);
        }
    };

    useEffect(() => {
        if (selectedAccountId) {
            fetchLedger(selectedAccountId);
        }
    }, [selectedAccountId, filters.from, filters.to, filters.type, filters.category]);

    // DataTable lifecycle for Bank Accounts
    useEffect(() => {
        if (!accounts || accounts.length === 0 || activeTab !== 'Accounts') return;
        if (window.$ && window.$.fn && window.$.fn.dataTable) {
            window.$.fn.dataTable.ext.errMode = 'none';
        }
        const timer = setTimeout(() => {
            if (accountsTableRef.current && window.$ && window.$.fn && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(accountsTableRef.current)) {
                    try { window.$(accountsTableRef.current).DataTable().destroy(); } catch(e){}
                }
                dtAccountsRef.current = window.$(accountsTableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 10,
                    order: [[0, 'desc']],
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button', exportOptions: { columns: ':visible' } },
                        { extend: 'csv', className: 'custom-dt-button', title: 'Bank_Accounts_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'excel', className: 'custom-dt-button', title: 'Bank_Accounts_Report', exportOptions: { columns: ':visible' } },
                        { extend: 'pdf', className: 'custom-dt-button', title: 'Bank_Accounts_Report', orientation: 'landscape', exportOptions: { columns: ':visible' } },
                        { extend: 'print', className: 'custom-dt-button', exportOptions: { columns: ':visible' } }
                    ],
                    language: { emptyTable: 'No bank or cash accounts found.' },
                    createdRow: (row) => {
                        const api = window.$(row).closest('table').DataTable();
                        window.$(row).find('td').each(function(i) {
                            const headers = api.columns({ visible: true }).header();
                            if (headers[i]) {
                                window.$(this).attr('data-label', headers[i].innerText.trim());
                            }
                        });
                    }
                });
            }
        }, 200);
        return () => {
            clearTimeout(timer);
            if (dtAccountsRef.current) {
                try { dtAccountsRef.current.destroy(false); dtAccountsRef.current = null; } catch(e){}
            }
        };
    }, [accounts, activeTab]);

    // DataTable lifecycle for Bank Ledger Statement (Direct Data Binding like Sales Ledger)
    useEffect(() => {
        if (activeTab !== 'Ledger') return;
        if (window.$ && window.$.fn && window.$.fn.dataTable) {
            window.$.fn.dataTable.ext.errMode = 'none';
        }
        const timer = setTimeout(() => {
            if (ledgerTableRef.current && window.$ && window.$.fn.DataTable) {
                if (window.$.fn.DataTable.isDataTable(ledgerTableRef.current)) {
                    try { window.$(ledgerTableRef.current).DataTable().clear().destroy(); } catch(e){}
                }
                dtLedgerRef.current = window.$(ledgerTableRef.current).DataTable({
                    paging: true,
                    searching: true,
                    pageLength: 25,
                    order: [], // sortedTransactions is already sorted with newest on top
                    destroy: true,
                    responsive: true,
                    dom: 'Blfrtip',
                    lengthMenu: [10, 25, 50, 100],
                    autoWidth: false,
                    buttons: [
                        { extend: 'copy', className: 'custom-dt-button' },
                        { extend: 'csv', className: 'custom-dt-button', title: `Bank_Ledger_${selectedAccountObj?.name || 'Statement'}` },
                        { extend: 'excel', className: 'custom-dt-button', title: `Bank_Ledger_${selectedAccountObj?.name || 'Statement'}` },
                        { extend: 'pdf', className: 'custom-dt-button', title: `Bank_Ledger_${selectedAccountObj?.name || 'Statement'}`, orientation: 'landscape' },
                        { extend: 'print', className: 'custom-dt-button' }
                    ],
                    data: sortedTransactions,
                    columns: [
                        {
                            title: t('Date & Time', 'Date & Time'),
                            data: 'TransactionDate',
                            render: (d) => {
                                const dt = new Date(d);
                                return `<div><div style="font-weight:700">${dt.toLocaleDateString()}</div><div style="font-size:11px;color:#64748b">${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div>`;
                            }
                        },
                        {
                            title: t('Ref / Slip #', 'Ref / Slip #'),
                            data: 'ReferenceId',
                            render: d => `<span style="font-family:monospace;font-weight:700;font-size:0.82rem;color:#2563eb">${d || '—'}</span>`
                        },
                        {
                            title: t('Type & Category', 'Type & Category'),
                            data: null,
                            render: (row) => {
                                const isInflow = row.Flow === 'Debit';
                                const bg = isInflow ? '#dcfce7' : '#fee2e2';
                                const col = isInflow ? '#15803d' : '#dc2626';
                                return `<div><span class="badge" style="background:${bg};color:${col};font-weight:700;font-size:0.75rem;border-radius:6px;padding:3px 8px">${t(row.TransactionType, row.TransactionType)}</span><div style="font-size:11px;color:#64748b;margin-top:2px">${row.Category || 'General'}</div></div>`;
                            }
                        },
                        {
                            title: t('Description & Notes', 'Description & Notes'),
                            data: null,
                            render: (row) => {
                                return `<div><div style="font-weight:600;color:#0f172a">${row.Description || '—'}</div>${row.userName ? `<div style="font-size:11px;color:#64748b">By: ${row.userName}</div>` : ''}</div>`;
                            }
                        },
                        {
                            title: t('Counterparty', 'Counterparty'),
                            data: null,
                            render: (row) => {
                                if (!row.CounterpartyName && !row.CounterpartyAccount) return '<span style="color:#94a3b8">—</span>';
                                return `<div><strong style="color:#0f172a">${row.CounterpartyName || '—'}</strong>${row.CounterpartyAccount ? `<div style="font-size:11px;color:#64748b;font-family:monospace">${t('Acc', 'Acc')}: ${row.CounterpartyAccount}</div>` : ''}</div>`;
                            }
                        },
                        {
                            title: t('Money IN (+)', 'Money IN (+)'),
                            data: null,
                            className: 'text-end',
                            render: (row) => {
                                const isInflow = row.Flow === 'Debit';
                                if (isInflow) {
                                    return `<span style="color:#10b981;font-weight:700">+${parseFloat(row.Amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>`;
                                }
                                return '<span style="color:#cbd5e1">—</span>';
                            }
                        },
                        {
                            title: t('Money OUT (-)', 'Money OUT (-)'),
                            data: null,
                            className: 'text-end',
                            render: (row) => {
                                const isInflow = row.Flow === 'Debit';
                                if (!isInflow) {
                                    return `<span style="color:#ef4444;font-weight:700">-${parseFloat(row.Amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>`;
                                }
                                return '<span style="color:#cbd5e1">—</span>';
                            }
                        },
                        {
                            title: t('Running Balance', 'Running Balance'),
                            data: 'RunningBalance',
                            className: 'text-end',
                            render: (d) => {
                                const num = parseFloat(d || 0);
                                const color = num >= 0 ? '#0f172a' : '#ef4444';
                                return `<span style="font-weight:800;font-size:0.95rem;color:${color}">${num.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>`;
                            }
                        },
                        {
                            title: t('Status', 'Status'),
                            data: 'Reconciled',
                            className: 'text-center',
                            render: (d) => {
                                if (d) {
                                    return `<span class="badge bg-success" style="font-size:0.72rem;padding:4px 8px">${t('Verified', 'Verified')}</span>`;
                                }
                                return `<span class="badge bg-light text-muted border" style="font-size:0.72rem;padding:4px 8px">${t('Pending', 'Pending')}</span>`;
                            }
                        }
                    ],
                    language: { emptyTable: 'No transactions found for this bank account.' },
                    createdRow: (row, data) => {
                        window.$(row).css('cursor', 'pointer');
                        window.$(row).attr('title', 'Click to view transaction details & options');
                        window.$(row).on('click', () => {
                            setSelectedTx(data);
                            setShowTxDetailModal(true);
                        });
                    }
                });
            }
        }, 80);
        return () => {
            clearTimeout(timer);
            if (dtLedgerRef.current) {
                try { dtLedgerRef.current.destroy(false); dtLedgerRef.current = null; } catch(e){}
            }
        };
    }, [sortedTransactions, activeTab, selectedAccountId, language]);

    const handleSearchSubmit = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        fetchLedger(selectedAccountId);
    };

    // Save Account (Create or Update)
    const handleSaveAccount = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        try {
            setIsSavingAccount(true);
            if (accountForm.id) {
                await axios.put(`${API_FINANCE}/accounts/${accountForm.id}`, accountForm);
            } else {
                await axios.post(`${API_FINANCE}/accounts`, accountForm);
            }
            setShowAccountModal(false);
            setAccountForm({ id: null, name: '', AccountNo: '', HolderName: '', AccountType: 'Bank', OpeningBalance: '', OpeningBalanceDate: new Date().toISOString().split('T')[0] });
            await fetchAccountsAndSummary();
            if (selectedAccountId) fetchLedger(selectedAccountId);
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to save account');
        } finally {
            savingRef.current = false;
            setIsSavingAccount(false);
        }
    };

    // Delete Account
    const handleDeleteAccount = async (id, name) => {
        if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return;
        try {
            await axios.delete(`${API_FINANCE}/accounts/${id}`);
            await fetchAccountsAndSummary();
            if (selectedAccountId === id) {
                setSelectedAccountId(accounts[0]?.id || '');
            }
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to delete account');
        }
    };

    // Save Manual Transaction (Deposit, Payout, or Expense)
    const handleSaveTx = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        try {
            setIsSavingTx(true);
            const targetAccId = txForm.PaymentMethodId || selectedAccountId;
            await axios.post(`${API_FINANCE}/transactions`, txForm);
            setShowTxModal(false);
            setTxForm({
                PaymentMethodId: targetAccId,
                TransactionType: 'Expense',
                Amount: '',
                TransactionDate: new Date().toISOString().split('T')[0],
                Category: categories[0]?.name || 'Operating Expense',
                CounterpartyName: '',
                CounterpartyAccount: '',
                ReferenceId: '',
                Description: ''
            });
            if (targetAccId && String(targetAccId) !== String(selectedAccountId)) {
                setSelectedAccountId(targetAccId);
            }
            await fetchAccountsAndSummary();
            await fetchLedger(targetAccId);
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to record transaction');
        } finally {
            savingRef.current = false;
            setIsSavingTx(false);
        }
    };

    // Save Transfer
    const handleSaveTransfer = async (e) => {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        try {
            setIsSavingTransfer(true);
            await axios.post(`${API_FINANCE}/transfers`, transferForm);
            setShowTransferModal(false);
            const relevantAcc = selectedAccountId || transferForm.FromAccountId;
            setTransferForm({
                FromAccountId: '',
                ToAccountId: '',
                Amount: '',
                TransactionDate: new Date().toISOString().split('T')[0],
                ReferenceId: '',
                Description: ''
            });
            await fetchAccountsAndSummary();
            if (relevantAcc) await fetchLedger(relevantAcc);
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to complete fund transfer');
        } finally {
            savingRef.current = false;
            setIsSavingTransfer(false);
        }
    };

    // Toggle Reconciled
    const handleToggleReconciled = async (txId) => {
        try {
            await axios.put(`${API_FINANCE}/ledger/${txId}/reconcile`);
            if (selectedAccountId) await fetchLedger(selectedAccountId);
        } catch (err) {
            alert('Failed to update reconciliation status');
        }
    };

    // Delete Transaction
    const handleDeleteTx = async (txId, type) => {
        if (!window.confirm(`Delete this ${type} transaction permanently? Running balances will be recalculated.`)) return;
        try {
            await axios.delete(`${API_FINANCE}/transactions/${txId}`);
            await fetchAccountsAndSummary();
            if (selectedAccountId) await fetchLedger(selectedAccountId);
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to delete transaction');
        }
    };

    // Sync Historical Sales and Purchases
    const handleSyncHistorical = async () => {
        if (!window.confirm('This will inspect all historical Sales & Purchases that used a payment method and record them into the bank ledger (skipping duplicates). Continue?')) return;
        try {
            setSyncingHistory(true);
            const res = await axios.post(`${API_FINANCE}/sync-historical`);
            alert(res.data.message);
            await fetchAccountsAndSummary();
            if (selectedAccountId) fetchLedger(selectedAccountId);
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to synchronize historical records');
        } finally {
            setSyncingHistory(false);
        }
    };

    // Category Handlers
    const handleInlineAddCategory = async () => {
        if (!inlineCatName.trim() || savingRef.current) return;
        savingRef.current = true;
        try {
            setIsSavingCategory(true);
            const cleanName = inlineCatName.trim();
            await axios.post(`${API_FINANCE}/categories`, {
                name: cleanName,
                type: txForm.TransactionType === 'Direct Deposit' ? 'Income' : 'Expense'
            });
            setInlineCatName('');
            setShowInlineAddCat(false);
            await fetchCategories();
            setTxForm(prev => ({ ...prev, Category: cleanName }));
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to add category');
        } finally {
            savingRef.current = false;
            setIsSavingCategory(false);
        }
    };

    const handleCreateCategoryFromModal = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (!newManageCatName.trim() || savingRef.current) return;
        savingRef.current = true;
        try {
            setIsSavingCategory(true);
            const cleanName = newManageCatName.trim();
            await axios.post(`${API_FINANCE}/categories`, {
                name: cleanName,
                type: newManageCatType || 'Both'
            });
            setNewManageCatName('');
            await fetchCategories();
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to add category');
        } finally {
            savingRef.current = false;
            setIsSavingCategory(false);
        }
    };

    const handleDeleteCategory = async (catId, catName) => {
        if (!window.confirm(`Delete category "${catName}"?`)) return;
        try {
            await axios.delete(`${API_FINANCE}/categories/${catId}`);
            await fetchCategories();
        } catch (err) {
            alert(err.response?.data?.error || 'Failed to delete category');
        }
    };

    // Export to Excel
    const handleExportExcel = () => {
        if (!ledgerData.transactions || ledgerData.transactions.length === 0) {
            alert('No ledger transactions to export');
            return;
        }

        const rows = ledgerData.transactions.map(t => ({
            'Date': new Date(t.TransactionDate).toLocaleString(),
            'Ref ID': t.ReferenceId || '—',
            'Transaction Type': t.TransactionType,
            'Category': t.Category || 'General',
            'Description': t.Description || '',
            'Counterparty': t.CounterpartyName || '',
            'Counterparty Account': t.CounterpartyAccount || '',
            'Money IN (Debit)': t.Flow === 'Debit' ? parseFloat(t.Amount) : 0,
            'Money OUT (Credit)': t.Flow === 'Credit' ? parseFloat(t.Amount) : 0,
            'Running Balance': parseFloat(t.RunningBalance),
            'Reconciled': t.Reconciled ? 'Verified' : 'Pending'
        }));

        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Bank Ledger');
        const filename = `${ledgerData.account?.name || 'Account'}_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`;
        XLSX.writeFile(wb, filename);
    };

    const formatCurrency = (val) => {
        const num = parseFloat(val) || 0;
        return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ETB';
    };

    return (
        <div className="container-fluid py-4 px-md-4">
            {/* Header with Title and Quick Actions */}
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <div className="d-flex align-items-center gap-2">
                        <h2 className="mb-0 fw-800" style={{ letterSpacing: '-0.5px' }}>
                            🏦 {t('Bank & Cash Accounts', 'Bank & Cash Accounts')}
                        </h2>
                        <span className="badge bg-primary px-3 py-1 rounded-pill" style={{ fontSize: '0.8rem' }}>
                            {t('Ledger & Treasury', 'Ledger & Treasury')}
                        </span>
                    </div>
                    <p className="text-muted small mb-0 mt-1">
                        {t('Track bank debit/credit inflows and outflows, transfer funds, and monitor real-time cash balances.', 'Track bank debit/credit inflows and outflows, transfer funds, and monitor real-time cash balances.')}
                    </p>
                </div>

                <div className="d-flex flex-wrap gap-2 align-items-center">
                    <button
                        type="button"
                        className="btn-modern btn-primary d-inline-flex align-items-center gap-2"
                        onClick={() => {
                            setTxForm({
                                PaymentMethodId: selectedAccountId || accounts[0]?.id || '',
                                TransactionType: 'Expense',
                                Amount: '',
                                TransactionDate: new Date().toISOString().split('T')[0],
                                Category: categories[0]?.name || 'Operating Expense',
                                CounterpartyName: '',
                                CounterpartyAccount: '',
                                ReferenceId: '',
                                Description: ''
                            });
                            setShowInlineAddCat(false);
                            setInlineCatName('');
                            setShowTxModal(true);
                        }}
                    >
                        <Plus size={16} /> {t('Record Transaction', 'Record Transaction')}
                    </button>

                    <button
                        type="button"
                        className="btn-modern btn-secondary d-inline-flex align-items-center gap-2"
                        onClick={() => setShowManageCategoriesModal(true)}
                        title="Manage dynamic bank transaction categories"
                    >
                        <Tag size={15} /> {t('Categories', 'Categories')} ({categories.length})
                    </button>

                    <button
                        type="button"
                        className="btn-modern btn-secondary d-inline-flex align-items-center gap-2"
                        onClick={() => {
                            setTransferForm({
                                FromAccountId: selectedAccountId || accounts[0]?.id || '',
                                ToAccountId: accounts.find(a => String(a.id) !== String(selectedAccountId))?.id || '',
                                Amount: '',
                                TransactionDate: new Date().toISOString().split('T')[0],
                                ReferenceId: '',
                                Description: ''
                            });
                            setShowTransferModal(true);
                        }}
                    >
                        <ArrowRightLeft size={15} /> {t('Transfer Funds', 'Transfer Funds')}
                    </button>

                    <button
                        type="button"
                        className="btn-modern btn-secondary d-inline-flex align-items-center gap-2"
                        onClick={() => {
                            setAccountForm({ id: null, name: '', AccountNo: '', HolderName: '', AccountType: 'Bank', OpeningBalance: '', OpeningBalanceDate: new Date().toISOString().split('T')[0] });
                            setShowAccountModal(true);
                        }}
                    >
                        <Landmark size={15} /> {t('Add Account', 'Add Account')}
                    </button>

                    <button
                        type="button"
                        className="btn-modern btn-secondary d-inline-flex align-items-center gap-2"
                        disabled={syncingHistory}
                        onClick={handleSyncHistorical}
                        title="Scan historical sales and purchases to backfill bank ledger"
                    >
                        <RefreshCw size={14} className={syncingHistory ? 'spin' : ''} /> {syncingHistory ? t('Syncing...', 'Syncing...') : t('Sync History', 'Sync History')}
                    </button>
                </div>
            </div>

            {/* KPI Summary Cards */}
            <div className="row g-3 mb-4">
                <div className="col-12 col-sm-6 col-xl-3">
                    <div className="card border-0 shadow-sm p-3 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #3b82f6' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">{t('Total Liquid Funds', 'Total Liquid Funds')}</span>
                            <div style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <DollarSign size={18} />
                            </div>
                        </div>
                        <h3 className="fw-800 mb-1" style={{ color: '#1e293b' }}>
                            {formatCurrency(summary?.totalLiquidity || 0)}
                        </h3>
                        <div className="small text-muted">{accounts.length} {t('Total Accounts Active', 'Total Accounts Active')}</div>
                    </div>
                </div>

                <div className="col-12 col-sm-6 col-xl-3">
                    <div className="card border-0 shadow-sm p-3 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #10b981' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">{t('Bank Accounts', 'Bank Accounts')}</span>
                            <div style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Building2 size={18} />
                            </div>
                        </div>
                        <h3 className="fw-800 mb-1" style={{ color: '#10b981' }}>
                            {formatCurrency(summary?.bankTotal || 0)}
                        </h3>
                        <div className="small text-muted">{t('CBE, Awash, Commercial Banks', 'CBE, Awash, Commercial Banks')}</div>
                    </div>
                </div>

                <div className="col-12 col-sm-6 col-xl-3">
                    <div className="card border-0 shadow-sm p-3 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #8b5cf6' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">{t('Digital Wallets', 'Digital Wallets')}</span>
                            <div style={{ background: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6', width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Smartphone size={18} />
                            </div>
                        </div>
                        <h3 className="fw-800 mb-1" style={{ color: '#8b5cf6' }}>
                            {formatCurrency(summary?.walletTotal || 0)}
                        </h3>
                        <div className="small text-muted">{t('Telebirr, CBE Birr, e-Wallets', 'Telebirr, CBE Birr, e-Wallets')}</div>
                    </div>
                </div>

                <div className="col-12 col-sm-6 col-xl-3">
                    <div className="card border-0 shadow-sm p-3 h-100" style={{ borderRadius: '16px', borderLeft: '4px solid #f59e0b' }}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold text-uppercase">{t('Cash in Hand / Drawer', 'Cash in Hand / Drawer')}</span>
                            <div style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', width: 34, height: 34, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <Wallet size={18} />
                            </div>
                        </div>
                        <h3 className="fw-800 mb-1" style={{ color: '#f59e0b' }}>
                            {formatCurrency(summary?.cashTotal || 0)}
                        </h3>
                        <div className="small text-muted">{t('Physical Tills & Petty Cash', 'Physical Tills & Petty Cash')}</div>
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <ResponsiveTabs activeLabel={activeTab}>
                <button
                    className={`tab-btn ${activeTab === 'Accounts' ? 'active' : ''}`}
                    onClick={() => setActiveTab('Accounts')}
                >
                    <Landmark size={15} /> {t('Accounts Overview', 'Accounts Overview')} ({accounts.length})
                </button>
                <button
                    className={`tab-btn ${activeTab === 'Ledger' ? 'active' : ''}`}
                    onClick={() => setActiveTab('Ledger')}
                >
                    <FileText size={15} /> {t('Bank Ledger Statement', 'Bank Ledger Statement')}
                </button>
            </ResponsiveTabs>

            {/* TAB 1: ACCOUNTS OVERVIEW (DATATABLE) */}
            {activeTab === 'Accounts' && (
                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                    <div className="card-body p-4">
                        <div className="table-responsive">
                            <table ref={accountsTableRef} className="premium-table mb-0" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th style={{ width: '80px' }}>ID</th>
                                        <th>{t('Account / Bank Name', 'Account / Bank Name')}</th>
                                        <th>{t('Type', 'Type')}</th>
                                        <th>{t('Account #', 'Account #')}</th>
                                        <th>{t('Holder Name', 'Holder Name')}</th>
                                        <th className="text-end" style={{ width: '130px', color: '#10b981' }}>{t('Total Inflow (+)', 'Total Inflow (+)')}</th>
                                        <th className="text-end" style={{ width: '130px', color: '#ef4444' }}>{t('Total Outflow (-)', 'Total Outflow (-)')}</th>
                                        <th className="text-end" style={{ width: '150px' }}>{t('Current Balance', 'Current Balance')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {accounts && accounts.map(acc => {
                                        const isBank = (acc.AccountType || '').toLowerCase().includes('bank');
                                        const isWallet = (acc.AccountType || '').toLowerCase().includes('wallet');
                                        const isCash = (acc.AccountType || '').toLowerCase().includes('cash');

                                        return (
                                            <tr 
                                                key={acc.id}
                                                onClick={(e) => {
                                                    if (e.target.closest('.dtr-control') || e.target.closest('a') || e.target.closest('button')) return;
                                                    setAccountForm({
                                                        id: acc.id,
                                                        name: acc.name,
                                                        AccountNo: acc.AccountNo || '',
                                                        HolderName: acc.HolderName || '',
                                                        AccountType: acc.AccountType || 'Bank',
                                                        OpeningBalance: acc.OpeningBalance || 0,
                                                        OpeningBalanceDate: acc.OpeningBalanceDate ? acc.OpeningBalanceDate.slice(0, 10) : ''
                                                    });
                                                    setShowAccountModal(true);
                                                }}
                                                style={{ cursor: 'pointer' }}
                                                title="Click row to view or edit account"
                                            >
                                                <td>
                                                    <span style={{ 
                                                        fontWeight: 700, 
                                                        color: 'var(--odoo-primary)', 
                                                        background: 'rgba(113, 75, 103, 0.08)', 
                                                        padding: '4px 10px', 
                                                        borderRadius: '8px', 
                                                        fontSize: '0.8rem', 
                                                        fontFamily: 'monospace' 
                                                    }}>
                                                        #{acc.id}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="d-flex align-items-center gap-3">
                                                        <div style={{
                                                            width: '36px',
                                                            height: '36px',
                                                            borderRadius: '10px',
                                                            background: isBank ? 'rgba(16, 185, 129, 0.12)' : isWallet ? 'rgba(139, 92, 246, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                                                            color: isBank ? '#10b981' : isWallet ? '#8b5cf6' : '#f59e0b',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            fontWeight: 800,
                                                            flexShrink: 0
                                                        }}>
                                                            {isBank ? <Building2 size={18} /> : isWallet ? <Smartphone size={18} /> : <Wallet size={18} />}
                                                        </div>
                                                        <div>
                                                            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>{acc.name}</div>
                                                            {acc.OpeningBalanceDate && (
                                                                <div className="text-muted" style={{ fontSize: '11px' }}>
                                                                    Since {new Date(acc.OpeningBalanceDate).toLocaleDateString()}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className="badge" style={{
                                                        background: isBank ? '#dcfce7' : isWallet ? '#ede9fe' : '#fef3c7',
                                                        color: isBank ? '#15803d' : isWallet ? '#6d28d9' : '#b45309',
                                                        fontWeight: 700,
                                                        fontSize: '0.75rem',
                                                        padding: '4px 8px'
                                                    }}>
                                                        {acc.AccountType || 'Bank Account'}
                                                    </span>
                                                </td>
                                                <td>
                                                    {acc.AccountNo ? (
                                                        <span style={{ 
                                                            fontFamily: 'monospace', 
                                                            fontWeight: 600, 
                                                            background: '#f1f5f9', 
                                                            color: '#334155', 
                                                            padding: '4px 8px', 
                                                            borderRadius: '6px', 
                                                            fontSize: '0.82rem'
                                                        }}>
                                                            {acc.AccountNo}
                                                        </span>
                                                    ) : (
                                                        <span className="text-muted">—</span>
                                                    )}
                                                </td>
                                                <td>
                                                    <span style={{ fontWeight: 600, color: '#334155' }}>
                                                        {acc.HolderName || '—'}
                                                    </span>
                                                </td>
                                                <td className="text-end">
                                                    <span style={{ color: '#16a34a', fontWeight: 700 }}>
                                                        + {formatCurrency(acc.totalInflow || 0)}
                                                    </span>
                                                </td>
                                                <td className="text-end">
                                                    <span style={{ color: '#dc2626', fontWeight: 700 }}>
                                                        - {formatCurrency(acc.totalOutflow || 0)}
                                                    </span>
                                                </td>
                                                <td className="text-end">
                                                    <span style={{
                                                        fontWeight: 800,
                                                        fontSize: '1rem',
                                                        color: parseFloat(acc.CurrentBalance || 0) >= 0 ? '#10b981' : '#ef4444'
                                                    }}>
                                                        {formatCurrency(acc.CurrentBalance || 0)}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: BANK LEDGER STATEMENT (PHYSICAL LEDGER DATATABLE) */}
            {activeTab === 'Ledger' && (
                <div className="card border-0 shadow-sm" style={{ borderRadius: '16px' }}>
                    <div className="card-header bg-white p-4 border-bottom">
                        <div className="row align-items-center g-3">
                            <div className="col-lg-5 col-md-12">
                                <label className="form-label text-muted small fw-bold mb-1">{t('Select Bank / Cash Account', 'Select Bank / Cash Account')}</label>
                                <select
                                    className="form-select fw-bold"
                                    style={{ fontSize: '0.95rem', borderColor: '#cbd5e1' }}
                                    value={selectedAccountId}
                                    onChange={e => setSelectedAccountId(e.target.value)}
                                >
                                    {accounts.map(a => (
                                        <option key={a.id} value={a.id}>
                                            {a.name} {a.AccountNo ? `(${a.AccountNo})` : ''} — {parseFloat(a.CurrentBalance).toLocaleString()} ETB
                                        </option>
                                    ))}
                                </select>
                                {selectedAccountObj && (
                                    <div className="d-flex align-items-center gap-2 mt-2 text-muted small">
                                        <span>{t('Holder', 'Holder')}: <strong>{selectedAccountObj.HolderName || '—'}</strong></span>
                                        <span>•</span>
                                        <span>{t('Type', 'Type')}: <strong>{t(selectedAccountObj.AccountType || 'Bank', selectedAccountObj.AccountType || 'Bank')}</strong></span>
                                        {selectedAccountObj.AccountNo && (
                                            <>
                                                <span>•</span>
                                                <span className="font-monospace">{t('Acc', 'Acc')}: {selectedAccountObj.AccountNo}</span>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div className="col-lg-7 col-md-12">
                                {selectedAccountObj && (
                                    <div className="row g-2 text-center">
                                        {[
                                            { label: t('Opening Bal', 'Opening Bal'), val: `${formatCurrency(selectedAccountObj.OpeningBalance || 0)}`, color: '#64748b' },
                                            { label: t('Money IN (+)', 'Money IN (+)'), val: `+${formatCurrency(ledgerData.totalInflow || 0)}`, color: '#10b981' },
                                            { label: t('Money OUT (-)', 'Money OUT (-)'), val: `-${formatCurrency(ledgerData.totalOutflow || 0)}`, color: '#ef4444' },
                                            { label: t('Net Flow', 'Net Flow'), val: `${parseFloat(ledgerData.netFlow || 0) >= 0 ? '+' : ''}${formatCurrency(ledgerData.netFlow || 0)}`, color: '#3b82f6' },
                                            { label: t('Current Balance', 'Current Balance'), val: `${formatCurrency(ledgerData.currentBalance || 0)}`, color: parseFloat(ledgerData.currentBalance || 0) >= 0 ? '#10b981' : '#ef4444' }
                                        ].map((s, idx) => (
                                            <div key={idx} className="col" style={{ background: '#f8fafc', padding: '10px 4px', borderRadius: '8px', minWidth: '95px', border: '1px solid #f1f5f9' }}>
                                                <div style={{ fontSize: '10px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>{s.label}</div>
                                                <div style={{ fontSize: '12px', fontWeight: 800, color: s.color, marginTop: '2px' }}>{s.val}</div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="card-body p-4">
                        {/* Filters Bar */}
                        <div className="d-flex flex-wrap align-items-center gap-3 mb-4 p-3 bg-light rounded" style={{ border: '1px solid #f1f5f9' }}>
                            <div>
                                <label className="form-label text-muted small fw-bold mb-1">{t('From Date', 'From Date')}</label>
                                <input
                                    type="date"
                                    className="form-control form-control-sm"
                                    value={filters.from}
                                    onChange={e => setFilters({ ...filters, from: e.target.value })}
                                />
                            </div>

                            <div>
                                <label className="form-label text-muted small fw-bold mb-1">{t('To Date', 'To Date')}</label>
                                <input
                                    type="date"
                                    className="form-control form-control-sm"
                                    value={filters.to}
                                    onChange={e => setFilters({ ...filters, to: e.target.value })}
                                />
                            </div>

                            <div>
                                <label className="form-label text-muted small fw-bold mb-1">{t('Type', 'Type')}</label>
                                <select
                                    className="form-select form-select-sm"
                                    value={filters.type}
                                    onChange={e => setFilters({ ...filters, type: e.target.value })}
                                >
                                    <option value="all">{t('All Types', 'All Types')}</option>
                                    <option value="Sale">{t('Sale (Revenue In)', 'Sale (Revenue In)')}</option>
                                    <option value="Purchase">{t('Purchase (Payment Out)', 'Purchase (Payment Out)')}</option>
                                    <option value="Customer Payment">{t('Customer Payment', 'Customer Payment')}</option>
                                    <option value="Vendor Payment">{t('Vendor Payment', 'Vendor Payment')}</option>
                                    <option value="Transfer In">{t('Transfer In', 'Transfer In')}</option>
                                    <option value="Transfer Out">{t('Transfer Out', 'Transfer Out')}</option>
                                    <option value="Direct Deposit">{t('Direct Deposit', 'Direct Deposit')}</option>
                                    <option value="Expense">{t('Expense', 'Expense')}</option>
                                    <option value="Direct Withdrawal">{t('Direct Withdrawal', 'Direct Withdrawal')}</option>
                                    <option value="Opening Balance">{t('Opening Balance', 'Opening Balance')}</option>
                                </select>
                            </div>

                            <div>
                                <label className="form-label text-muted small fw-bold mb-1">{t('Category', 'Category')}</label>
                                <select
                                    className="form-select form-select-sm"
                                    value={filters.category}
                                    onChange={e => setFilters({ ...filters, category: e.target.value })}
                                >
                                    <option value="all">{t('All Categories', 'All Categories')}</option>
                                    {categories.map(c => (
                                        <option key={c.id || c.name} value={c.name}>{c.name}</option>
                                    ))}
                                </select>
                            </div>

                            {(filters.from || filters.to || filters.type !== 'all' || filters.category !== 'all') && (
                                <div className="d-flex align-items-end" style={{ paddingTop: '22px' }}>
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary btn-sm"
                                        onClick={() => setFilters({ from: '', to: '', type: 'all', category: 'all', search: '' })}
                                    >
                                        {t('Reset Filters', 'Reset Filters')}
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Physical Ledger DataTable */}
                        <div className="table-responsive">
                            <table ref={ledgerTableRef} className="premium-table mb-0 w-100" style={{ fontSize: 13, width: '100%' }}>
                                <thead>
                                    <tr style={{ background: '#f8fafc' }}>
                                        <th style={{ width: '130px' }}>{t('Date & Time', 'Date & Time')}</th>
                                        <th style={{ width: '110px' }}>{t('Ref / Slip #', 'Ref / Slip #')}</th>
                                        <th style={{ width: '140px' }}>{t('Type & Category', 'Type & Category')}</th>
                                        <th>{t('Description & Notes', 'Description & Notes')}</th>
                                        <th>{t('Counterparty', 'Counterparty')}</th>
                                        <th className="text-end" style={{ width: '130px' }}>{t('Money IN (+)', 'Money IN (+)')}</th>
                                        <th className="text-end" style={{ width: '130px' }}>{t('Money OUT (-)', 'Money OUT (-)')}</th>
                                        <th className="text-end" style={{ width: '140px' }}>{t('Running Balance', 'Running Balance')}</th>
                                        <th className="text-center" style={{ width: '90px' }}>{t('Status', 'Status')}</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 1: RECORD MANUAL TRANSACTION (Deposit, Withdrawal, Expense) */}
            {showTxModal && (
                <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: 16 }}>
                    <div className="card border-0 shadow-lg" style={{ width: '100%', maxWidth: 560, borderRadius: 16, overflow: 'hidden' }}>
                        <div className="card-header bg-white p-4 border-bottom d-flex justify-content-between align-items-center">
                            <div>
                                <h5 className="mb-0 fw-800">💳 {t('Record Bank / Cash Transaction', 'Record Bank / Cash Transaction')}</h5>
                                <small className="text-muted">{t('Enter manual deposits, payouts, expenses, or owner drawings', 'Enter manual deposits, payouts, expenses, or owner drawings')}</small>
                            </div>
                            <button type="button" className="btn-close" onClick={() => setShowTxModal(false)}></button>
                        </div>
                        <form onSubmit={handleSaveTx} className="p-4">
                            <div className="row g-3 mb-3">
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Account / Bank *', 'Account / Bank *')}</label>
                                    <select
                                        className="form-select"
                                        required
                                        value={txForm.PaymentMethodId}
                                        onChange={e => setTxForm({ ...txForm, PaymentMethodId: e.target.value })}
                                    >
                                        <option value="">{t('Select Account...', 'Select Account...')}</option>
                                        {accounts.map(a => (
                                            <option key={a.id} value={a.id}>
                                                {a.name} ({parseFloat(a.CurrentBalance).toLocaleString()} ETB)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Transaction Type *', 'Transaction Type *')}</label>
                                    <select
                                        className="form-select"
                                        value={txForm.TransactionType}
                                        onChange={e => setTxForm({ ...txForm, TransactionType: e.target.value })}
                                    >
                                        <option value="Expense">🔴 {t('Operating Expense (Money Out)', 'Operating Expense (Money Out)')}</option>
                                        <option value="Direct Deposit">🟢 {t('Direct Deposit / Inflow (Money In)', 'Direct Deposit / Inflow (Money In)')}</option>
                                        <option value="Direct Withdrawal">🟠 {t('Direct Withdrawal (Money Out)', 'Direct Withdrawal (Money Out)')}</option>
                                    </select>
                                </div>
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Amount (ETB) *', 'Amount (ETB) *')}</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required
                                        className="form-control fw-bold"
                                        placeholder="0.00"
                                        value={txForm.Amount}
                                        onChange={e => setTxForm({ ...txForm, Amount: e.target.value })}
                                    />
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Date *', 'Date *')}</label>
                                    <input
                                        type="date"
                                        required
                                        className="form-control"
                                        value={txForm.TransactionDate}
                                        onChange={e => setTxForm({ ...txForm, TransactionDate: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-md-6">
                                    <div className="d-flex justify-content-between align-items-center mb-1">
                                        <label className="form-label text-muted small fw-bold mb-0">{t('Category', 'Category')}</label>
                                        <div className="d-flex gap-2">
                                            <button
                                                type="button"
                                                className="btn btn-link btn-sm p-0 text-decoration-none fw-bold"
                                                style={{ fontSize: '0.78rem', color: '#2563eb' }}
                                                onClick={() => setShowInlineAddCat(!showInlineAddCat)}
                                            >
                                                {showInlineAddCat ? t('✕ Cancel', '✕ Cancel') : t('+ New Category', '+ New Category')}
                                            </button>
                                        </div>
                                    </div>

                                    {showInlineAddCat && (
                                        <div className="input-group input-group-sm mb-2">
                                            <input
                                                type="text"
                                                className="form-control"
                                                placeholder={t('Enter category name...', 'Enter category name...')}
                                                autoFocus
                                                value={inlineCatName}
                                                onChange={e => setInlineCatName(e.target.value)}
                                                onKeyDown={e => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        handleInlineAddCategory();
                                                    }
                                                }}
                                            />
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                onClick={handleInlineAddCategory}
                                                disabled={!inlineCatName.trim() || isSavingCategory}
                                            >
                                                {isSavingCategory ? '...' : t('Add', 'Add')}
                                            </button>
                                        </div>
                                    )}

                                    <select
                                        className="form-select"
                                        value={txForm.Category}
                                        onChange={e => {
                                            if (e.target.value === '__NEW__') {
                                                setShowInlineAddCat(true);
                                            } else {
                                                setTxForm({ ...txForm, Category: e.target.value });
                                            }
                                        }}
                                    >
                                        {categories.length > 0 ? (
                                            categories.map(c => (
                                                <option key={c.id || c.name} value={c.name}>
                                                    {c.name}
                                                </option>
                                            ))
                                        ) : (
                                            <option value="Operating Expense">Operating Expense</option>
                                        )}
                                        <option value="__NEW__" style={{ color: '#2563eb', fontWeight: 'bold' }}>{t('+ Add New Category...', '+ Add New Category...')}</option>
                                    </select>
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Bank Ref / Slip / Check #', 'Bank Ref / Slip / Check #')}</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="e.g. FT261122..., Slip #104"
                                        value={txForm.ReferenceId}
                                        onChange={e => setTxForm({ ...txForm, ReferenceId: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Counterparty Holder Name', 'Counterparty Holder Name')}</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="e.g. Abebe Kebede / Landlord"
                                        value={txForm.CounterpartyName}
                                        onChange={e => setTxForm({ ...txForm, CounterpartyName: e.target.value })}
                                    />
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Counterparty Account #', 'Counterparty Account #')}</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="e.g. 100023456789"
                                        value={txForm.CounterpartyAccount}
                                        onChange={e => setTxForm({ ...txForm, CounterpartyAccount: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="mb-4">
                                <label className="form-label text-muted small fw-bold">{t('Description / Purpose', 'Description / Purpose')}</label>
                                <textarea
                                    className="form-control"
                                    rows="2"
                                    placeholder={t('Add details, reason, or invoice memo...', 'Add details, reason, or invoice memo...')}
                                    value={txForm.Description}
                                    onChange={e => setTxForm({ ...txForm, Description: e.target.value })}
                                ></textarea>
                            </div>

                            <div className="d-flex justify-content-end gap-2 border-top pt-3">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowTxModal(false)}>
                                    {t('Cancel', 'Cancel')}
                                </button>
                                <button type="submit" disabled={isSavingTx} className="btn-modern btn-primary">
                                    {isSavingTx ? t('Saving...', 'Saving...') : t('Save Transaction', 'Save Transaction')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 2: TRANSFER FUNDS BETWEEN ACCOUNTS */}
            {showTransferModal && (
                <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: 16 }}>
                    <div className="card border-0 shadow-lg" style={{ width: '100%', maxWidth: 520, borderRadius: 16, overflow: 'hidden' }}>
                        <div className="card-header bg-white p-4 border-bottom d-flex justify-content-between align-items-center">
                            <div>
                                <h5 className="mb-0 fw-800">⇄ {t('Internal Fund Transfer', 'Internal Fund Transfer')}</h5>
                                <small className="text-muted">{t('Move money between bank accounts, wallets, or cash drawers', 'Move money between bank accounts, wallets, or cash drawers')}</small>
                            </div>
                            <button type="button" className="btn-close" onClick={() => setShowTransferModal(false)}></button>
                        </div>
                        <form onSubmit={handleSaveTransfer} className="p-4">
                            <div className="mb-3">
                                <label className="form-label text-muted small fw-bold">{t('From Account (Source Outflow) *', 'From Account (Source Outflow) *')}</label>
                                <select
                                    className="form-select"
                                    required
                                    value={transferForm.FromAccountId}
                                    onChange={e => setTransferForm({ ...transferForm, FromAccountId: e.target.value })}
                                >
                                    <option value="">{t('Select Source Account...', 'Select Source Account...')}</option>
                                    {accounts.map(a => (
                                        <option key={a.id} value={a.id}>
                                            {a.name} — {parseFloat(a.CurrentBalance).toLocaleString()} ETB
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="mb-3">
                                <label className="form-label text-muted small fw-bold">{t('To Account (Destination Inflow) *', 'To Account (Destination Inflow) *')}</label>
                                <select
                                    className="form-select"
                                    required
                                    value={transferForm.ToAccountId}
                                    onChange={e => setTransferForm({ ...transferForm, ToAccountId: e.target.value })}
                                >
                                    <option value="">{t('Select Destination Account...', 'Select Destination Account...')}</option>
                                    {accounts.map(a => (
                                        <option key={a.id} value={a.id} disabled={String(a.id) === String(transferForm.FromAccountId)}>
                                            {a.name} {a.AccountNo ? `(${a.AccountNo})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Transfer Amount (ETB) *', 'Transfer Amount (ETB) *')}</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required
                                        className="form-control fw-bold"
                                        placeholder="0.00"
                                        value={transferForm.Amount}
                                        onChange={e => setTransferForm({ ...transferForm, Amount: e.target.value })}
                                    />
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Date *', 'Date *')}</label>
                                    <input
                                        type="date"
                                        required
                                        className="form-control"
                                        value={transferForm.TransactionDate}
                                        onChange={e => setTransferForm({ ...transferForm, TransactionDate: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="mb-3">
                                <label className="form-label text-muted small fw-bold">{t('Transfer Ref / Transaction #', 'Transfer Ref / Transaction #')}</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="e.g. TRF-10293 or Bank Ref"
                                    value={transferForm.ReferenceId}
                                    onChange={e => setTransferForm({ ...transferForm, ReferenceId: e.target.value })}
                                />
                            </div>

                            <div className="mb-4">
                                <label className="form-label text-muted small fw-bold">{t('Reason / Memo', 'Reason / Memo')}</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="e.g. Deposit daily cash into CBE, Telebirr payout"
                                    value={transferForm.Description}
                                    onChange={e => setTransferForm({ ...transferForm, Description: e.target.value })}
                                />
                            </div>

                            <div className="d-flex justify-content-end gap-2 border-top pt-3">
                                <button type="button" className="btn-modern btn-secondary" onClick={() => setShowTransferModal(false)}>
                                    {t('Cancel', 'Cancel')}
                                </button>
                                <button type="submit" disabled={isSavingTransfer} className="btn-modern btn-primary">
                                    {isSavingTransfer ? t('Transferring...', 'Transferring...') : t('Complete Transfer', 'Complete Transfer')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 3: ADD / EDIT BANK ACCOUNT */}
            {showAccountModal && (
                <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: 16 }}>
                    <div className="card border-0 shadow-lg" style={{ width: '100%', maxWidth: 580, borderRadius: 16, overflow: 'hidden' }}>
                        <div className="card-header bg-white p-4 border-bottom d-flex justify-content-between align-items-center">
                            <div>
                                <h5 className="mb-0 fw-800">{accountForm.id ? t('Edit Bank Account', 'Edit Bank Account') : t('Add Bank or Cash Account', 'Add Bank or Cash Account')}</h5>
                                <small className="text-muted">{t('Configure bank details, wallets, or cash registers', 'Configure bank details, wallets, or cash registers')}</small>
                            </div>
                            <button type="button" className="btn-close" onClick={() => setShowAccountModal(false)}></button>
                        </div>
                        <form onSubmit={handleSaveAccount} className="p-4">
                            <div className="mb-3">
                                <label className="form-label text-muted small fw-bold">{t('Method / Bank Name *', 'Method / Bank Name *')}</label>
                                <input
                                    type="text"
                                    required
                                    className="form-control"
                                    placeholder="e.g. CBE Main Branch, Telebirr, Main Cash Drawer"
                                    value={accountForm.name}
                                    onChange={e => setAccountForm({ ...accountForm, name: e.target.value })}
                                />
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Account Type *', 'Account Type *')}</label>
                                    <select
                                        className="form-select"
                                        value={accountForm.AccountType}
                                        onChange={e => setAccountForm({ ...accountForm, AccountType: e.target.value })}
                                    >
                                        <option value="Bank">🏦 {t('Bank Account', 'Bank Account')}</option>
                                        <option value="Digital Wallet">📱 {t('Digital Wallet (Telebirr/CBE Birr)', 'Digital Wallet (Telebirr/CBE Birr)')}</option>
                                        <option value="Cash Drawer">💵 {t('Cash Drawer / Till', 'Cash Drawer / Till')}</option>
                                    </select>
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Account Number', 'Account Number')}</label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="e.g. 100012345678"
                                        value={accountForm.AccountNo}
                                        onChange={e => setAccountForm({ ...accountForm, AccountNo: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="mb-3">
                                <label className="form-label text-muted small fw-bold">{t('Account Holder Name', 'Account Holder Name')}</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="e.g. Enin Trading PLC / Cashier Name"
                                    value={accountForm.HolderName}
                                    onChange={e => setAccountForm({ ...accountForm, HolderName: e.target.value })}
                                />
                            </div>

                            <div className="row g-3 mb-4">
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Opening Balance (ETB)', 'Opening Balance (ETB)')}</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        className="form-control"
                                        placeholder="0.00"
                                        value={accountForm.OpeningBalance}
                                        onChange={e => setAccountForm({ ...accountForm, OpeningBalance: e.target.value })}
                                    />
                                    <small className="text-muted d-block mt-1">{t('Starting balance at system setup', 'Starting balance at system setup')}</small>
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label text-muted small fw-bold">{t('Opening Date', 'Opening Date')}</label>
                                    <input
                                        type="date"
                                        className="form-control"
                                        value={accountForm.OpeningBalanceDate}
                                        onChange={e => setAccountForm({ ...accountForm, OpeningBalanceDate: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="d-flex justify-content-between align-items-center border-top pt-3">
                                <div>
                                    {accountForm.id && (
                                        <div className="d-flex gap-2">
                                            <button
                                                type="button"
                                                className="btn-modern btn-secondary d-inline-flex align-items-center gap-2"
                                                onClick={() => {
                                                    setSelectedAccountId(accountForm.id);
                                                    setShowAccountModal(false);
                                                    setActiveTab('Ledger');
                                                }}
                                                title="View transaction statement for this account"
                                            >
                                                <FileText size={15} /> {t('Statement', 'Statement')}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn-modern btn-danger d-inline-flex align-items-center gap-1"
                                                style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5' }}
                                                onClick={() => {
                                                    setShowAccountModal(false);
                                                    handleDeleteAccount(accountForm.id, accountForm.name);
                                                }}
                                                title="Delete this bank account"
                                            >
                                                <Trash2 size={15} /> {t('Delete', 'Delete')}
                                            </button>
                                        </div>
                                    )}
                                </div>
                                <div className="d-flex gap-2">
                                    <button type="button" className="btn-modern btn-secondary" onClick={() => setShowAccountModal(false)}>
                                        {t('Cancel', 'Cancel')}
                                    </button>
                                    <button type="submit" disabled={isSavingAccount} className="btn-modern btn-primary">
                                        {isSavingAccount ? t('Saving...', 'Saving...') : (accountForm.id ? t('Update Account', 'Update Account') : t('Create Account', 'Create Account'))}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* MODAL 4: MANAGE TRANSACTION CATEGORIES */}
            {showManageCategoriesModal && (
                <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: 16 }}>
                    <div className="card border-0 shadow-lg" style={{ width: '100%', maxWidth: 540, borderRadius: 16, overflow: 'hidden' }}>
                        <div className="card-header bg-white p-4 border-bottom d-flex justify-content-between align-items-center">
                            <div>
                                <h5 className="mb-0 fw-800">🏷️ {t('Bank Transaction Categories', 'Bank Transaction Categories')}</h5>
                                <small className="text-muted">{t('Dynamic categories for income, expense, and ledger tracking', 'Dynamic categories for income, expense, and ledger tracking')}</small>
                            </div>
                            <button type="button" className="btn-close" onClick={() => setShowManageCategoriesModal(false)}></button>
                        </div>
                        <div className="p-4">
                            {/* Add Category Form */}
                            <form onSubmit={handleCreateCategoryFromModal} className="mb-3 p-3 bg-light rounded" style={{ border: '1px dashed #cbd5e1' }}>
                                <label className="form-label text-muted small fw-bold mb-2">{t('Create New Category', 'Create New Category')}</label>
                                <div className="row g-2 align-items-center">
                                    <div className="col-sm-6">
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            placeholder="e.g. Marketing, Delivery, Legal..."
                                            required
                                            value={newManageCatName}
                                            onChange={e => setNewManageCatName(e.target.value)}
                                        />
                                    </div>
                                    <div className="col-sm-3">
                                        <select
                                            className="form-select form-select-sm"
                                            value={newManageCatType}
                                            onChange={e => setNewManageCatType(e.target.value)}
                                        >
                                            <option value="Both">{t('Both', 'Both')}</option>
                                            <option value="Expense">{t('Expense', 'Expense')}</option>
                                            <option value="Income">{t('Income', 'Income')}</option>
                                        </select>
                                    </div>
                                    <div className="col-sm-3">
                                        <button
                                            type="submit"
                                            disabled={!newManageCatName.trim() || isSavingCategory}
                                            className="btn-modern btn-primary btn-sm w-100 py-1"
                                        >
                                            {isSavingCategory ? '...' : `+ ${t('Add', 'Add')}`}
                                        </button>
                                    </div>
                                </div>
                            </form>

                            {/* Existing Categories Table */}
                            <div className="text-muted small fw-bold mb-2 d-flex justify-content-between align-items-center">
                                <span>{t('Existing Categories', 'Existing Categories')} ({categories.length})</span>
                                <span className="small text-muted font-monospace">{t('Click trash to remove custom', 'Click trash to remove custom')}</span>
                            </div>
                            <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #f1f5f9', borderRadius: 8 }}>
                                <table className="table table-sm table-hover mb-0" style={{ fontSize: 13 }}>
                                    <thead className="table-light sticky-top">
                                        <tr>
                                            <th>{t('Category Name', 'Category Name')}</th>
                                            <th style={{ width: 100 }}>{t('Flow', 'Flow')}</th>
                                            <th className="text-end" style={{ width: 60 }}>{t('Action', 'Action')}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {categories.length === 0 ? (
                                            <tr>
                                                <td colSpan="3" className="text-center py-3 text-muted">{t('No categories configured.', 'No categories configured.')}</td>
                                            </tr>
                                        ) : (
                                            categories.map(c => (
                                                <tr key={c.id || c.name}>
                                                    <td className="fw-semibold align-middle">{c.name}</td>
                                                    <td className="align-middle">
                                                        <span className="badge" style={{
                                                            background: c.type === 'Income' ? '#dcfce7' : c.type === 'Expense' ? '#fee2e2' : '#f1f5f9',
                                                            color: c.type === 'Income' ? '#166534' : c.type === 'Expense' ? '#991b1b' : '#475569'
                                                        }}>
                                                            {t(c.type || 'Both', c.type || 'Both')}
                                                        </span>
                                                    </td>
                                                    <td className="text-end align-middle">
                                                        {c.id ? (
                                                            <button
                                                                type="button"
                                                                className="btn btn-outline-danger btn-sm p-1 border-0"
                                                                title={`Delete category "${c.name}"`}
                                                                onClick={() => handleDeleteCategory(c.id, c.name)}
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        ) : null}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <div className="card-footer bg-white p-3 border-top text-end">
                            <button type="button" className="btn-modern btn-secondary" onClick={() => setShowManageCategoriesModal(false)}>
                                {t('Done', 'Done')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* MODAL 5: TRANSACTION DETAILS */}
            {showTxDetailModal && selectedTx && (
                <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: 16 }}>
                    <div className="card border-0 shadow-lg" style={{ width: '100%', maxWidth: 520, borderRadius: 16, overflow: 'hidden' }}>
                        <div className="card-header bg-white p-4 border-bottom d-flex justify-content-between align-items-center">
                            <div>
                                <h5 className="mb-0 fw-800">{t('Transaction Details', 'Transaction Details')}</h5>
                                <small className="text-muted font-monospace">Ref #{selectedTx.ReferenceId || selectedTx.id}</small>
                            </div>
                            <button type="button" className="btn-close" onClick={() => setShowTxDetailModal(false)}></button>
                        </div>
                        <div className="p-4">
                            <div className="d-flex justify-content-between align-items-center mb-3 p-3 rounded" style={{
                                background: selectedTx.Flow === 'Debit' ? '#dcfce7' : '#fee2e2'
                            }}>
                                <div>
                                    <span className="small text-muted fw-bold text-uppercase d-block">{t('Transaction Amount', 'Transaction Amount')}</span>
                                    <h3 className="fw-800 mb-0" style={{
                                        color: selectedTx.Flow === 'Debit' ? '#15803d' : '#b91c1c'
                                    }}>
                                        {selectedTx.Flow === 'Debit' ? '+' : '-'}{formatCurrency(selectedTx.Amount)}
                                    </h3>
                                </div>
                                <span className="badge" style={{
                                    background: selectedTx.Flow === 'Debit' ? '#166534' : '#991b1b',
                                    color: 'white', fontSize: '0.85rem', padding: '6px 12px'
                                }}>
                                    {t(selectedTx.TransactionType, selectedTx.TransactionType)}
                                </span>
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-6">
                                    <span className="text-muted small fw-bold d-block">{t('Date & Time', 'Date & Time')}</span>
                                    <div className="fw-semibold">{new Date(selectedTx.TransactionDate).toLocaleString()}</div>
                                </div>
                                <div className="col-6">
                                    <span className="text-muted small fw-bold d-block">{t('Category', 'Category')}</span>
                                    <div className="fw-semibold">{selectedTx.Category || 'General'}</div>
                                </div>
                                <div className="col-6">
                                    <span className="text-muted small fw-bold d-block">{t('Running Balance After', 'Running Balance After')}</span>
                                    <div className="fw-bold font-monospace" style={{ fontSize: '1rem', color: parseFloat(selectedTx.RunningBalance) >= 0 ? '#10b981' : '#ef4444' }}>
                                        {formatCurrency(selectedTx.RunningBalance)}
                                    </div>
                                </div>
                                <div className="col-6">
                                    <span className="text-muted small fw-bold d-block">{t('Reconciliation', 'Reconciliation')}</span>
                                    <div>
                                        {selectedTx.Reconciled ? (
                                            <span className="badge bg-success">{t('Verified / Reconciled', 'Verified / Reconciled')}</span>
                                        ) : (
                                            <span className="badge bg-secondary">{t('Pending Verification', 'Pending Verification')}</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {(selectedTx.CounterpartyName || selectedTx.CounterpartyAccount) && (
                                <div className="p-3 bg-light rounded mb-3">
                                    <span className="text-muted small fw-bold d-block mb-1">{t('Counterparty (Sender / Receiver)', 'Counterparty (Sender / Receiver)')}</span>
                                    <div className="fw-bold">{selectedTx.CounterpartyName || '—'}</div>
                                    {selectedTx.CounterpartyAccount && (
                                        <div className="small font-monospace text-muted">{t('Acc', 'Acc')}: {selectedTx.CounterpartyAccount}</div>
                                    )}
                                </div>
                            )}

                            {selectedTx.Description && (
                                <div className="mb-3">
                                    <span className="text-muted small fw-bold d-block mb-1">{t('Description / Memo', 'Description / Memo')}</span>
                                    <div className="p-2 border rounded small bg-white">{selectedTx.Description}</div>
                                </div>
                            )}

                            {selectedTx.userName && (
                                <div className="text-muted small">
                                    {t('Recorded by', 'Recorded by')}: <strong>{selectedTx.userName}</strong>
                                </div>
                            )}
                        </div>
                        <div className="card-footer bg-white p-3 border-top d-flex justify-content-between align-items-center">
                            <div className="d-flex gap-2">
                                <button
                                    type="button"
                                    className="btn-modern btn-secondary btn-sm"
                                    onClick={async () => {
                                        await handleToggleReconciled(selectedTx.id);
                                        setSelectedTx(prev => ({ ...prev, Reconciled: prev.Reconciled ? 0 : 1 }));
                                    }}
                                >
                                    {selectedTx.Reconciled ? t('Unmark Reconciled', 'Unmark Reconciled') : t('Mark as Reconciled', 'Mark as Reconciled')}
                                </button>
                                {!['Sale', 'Purchase', 'Customer Payment', 'Vendor Payment'].includes(selectedTx.TransactionType) && (
                                    <button
                                        type="button"
                                        className="btn-modern btn-danger btn-sm"
                                        style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5' }}
                                        onClick={async () => {
                                            setShowTxDetailModal(false);
                                            await handleDeleteTx(selectedTx.id, selectedTx.TransactionType);
                                        }}
                                    >
                                        <Trash2 size={14} /> {t('Delete', 'Delete')}
                                    </button>
                                )}
                            </div>
                            <button type="button" className="btn-modern btn-secondary" onClick={() => setShowTxDetailModal(false)}>
                                {t('Close', 'Close')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Finance;

