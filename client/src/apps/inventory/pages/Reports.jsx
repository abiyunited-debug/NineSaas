import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import {
    RefreshCw, Printer, Calendar, Lock, TrendingUp, Package, Clock,
    Warehouse, AlertTriangle, Landmark, FileText, ShoppingBag, Receipt, Layers
} from 'lucide-react';
import API_URL from '../config';
import { useLanguage } from '../../../context/LanguageContext';
import { hasTabPermission, getFirstAllowedTab } from '../../../utils/authUtils';
import DataTableWrapper from '../../../components/DataTableWrapper';
import SearchableSelect from '../../../components/SearchableSelect';
import AnalyticsDrilldownDrawer from '../components/AnalyticsDrilldownDrawer';
import { formatEthiopianDate } from '../../../utils/ethiopianDate';

const fmtETB = (v) => `ETB ${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ALL_REPORT_TABS = [
    { id: 'sales', label: 'Sales & Margin', icon: TrendingUp },
    { id: 'top_selling', label: 'Profit by SKU', icon: Package },
    { id: 'ar_ap_aging', label: 'AR / AP Aging', icon: Clock },
    { id: 'valuation', label: 'Stock Valuation', icon: Warehouse },
    { id: 'reorder_dead_stock', label: 'Reorder & Dead Stock', icon: AlertTriangle },
    { id: 'cash_flow', label: 'Cash Flow & Bank', icon: Landmark },
    { id: 'conversion', label: 'Proforma Pipeline', icon: FileText },
    { id: 'purchases', label: 'Purchases', icon: ShoppingBag },
    { id: 'tax', label: 'ERCA Tax & VAT', icon: Receipt },
    { id: 'item_ledger', label: 'Item Ledger Warehouse', icon: Layers },
    { id: 'item_sp_ledger', label: 'Item Ledger', icon: Layers }
];

const getPresetDates = (preset) => {
    const now = new Date();
    const to = now.toISOString().slice(0, 10);
    let from = to;
    if (preset === '7d') { const d = new Date(now); d.setDate(d.getDate() - 6); from = d.toISOString().slice(0, 10); }
    else if (preset === 'month') { from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10); }
    else if (preset === '30d') { const d = new Date(now); d.setDate(d.getDate() - 29); from = d.toISOString().slice(0, 10); }
    else if (preset === 'quarter') { from = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1).toISOString().slice(0, 10); }
    else if (preset === 'year') { from = new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10); }
    return { from, to };
};

const Reports = ({ user: propUser }) => {
    const { t } = useLanguage();
    const [searchParams, setSearchParams] = useSearchParams();

    const user = propUser || (() => {
        try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
    })();

    const allowedTabs = useMemo(
        () => ALL_REPORT_TABS.filter(tab => hasTabPermission(user, 'reports', tab.id)),
        [user]
    );

    const initialTab = (() => {
        const paramTab = searchParams.get('tab');
        if (paramTab && allowedTabs.some(tb => tb.id === paramTab)) return paramTab;
        return getFirstAllowedTab(user, 'reports', ALL_REPORT_TABS.map(tb => tb.id), 'sales');
    })();

    const [activeTab, setActiveTab] = useState(initialTab);
    const [preset, setPreset] = useState('month');
    const [startDate, setStartDate] = useState(() => searchParams.get('from') || getPresetDates('month').from);
    const [endDate, setEndDate] = useState(() => searchParams.get('to') || getPresetDates('month').to);
    const [warehouseId, setWarehouseId] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [calendarMode, setCalendarMode] = useState('GC');

    const [warehouses, setWarehouses] = useState([]);
    const [categories, setCategories] = useState([]);
    const [itemsCatalog, setItemsCatalog] = useState([]);
    const [selectedLedgerItem, setSelectedLedgerItem] = useState('');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [reportData, setReportData] = useState(null);
    const [drillTarget, setDrillTarget] = useState(null);

    // Sync deep-link tab changes
    useEffect(() => {
        const pTab = searchParams.get('tab');
        if (pTab && allowedTabs.some(tb => tb.id === pTab) && pTab !== activeTab) {
            setActiveTab(pTab);
        }
    }, [searchParams, allowedTabs, activeTab]);

    // Load filter dropdown master data once
    useEffect(() => {
        Promise.allSettled([
            axios.get(`${API_URL}/deliveries/warehouses`),
            axios.get(`${API_URL}/inventory/categories`),
            axios.get(`${API_URL}/inventory/items`)
        ]).then(([whRes, catRes, itemRes]) => {
            if (whRes.status === 'fulfilled') setWarehouses(Array.isArray(whRes.value.data) ? whRes.value.data : []);
            if (catRes.status === 'fulfilled') setCategories(Array.isArray(catRes.value.data) ? catRes.value.data : []);
            if (itemRes.status === 'fulfilled') {
                const list = Array.isArray(itemRes.value.data) ? itemRes.value.data : [];
                setItemsCatalog(list);
                if (list.length > 0 && !selectedLedgerItem) setSelectedLedgerItem(String(list[0].id));
            }
        });
    }, []);

    const fetchActiveReport = useCallback(async () => {
        if (!activeTab) return;
        setLoading(true);
        setError('');
        try {
            const commonParams = {
                startDate,
                endDate,
                warehouseId: warehouseId || undefined,
                categoryId: categoryId || undefined
            };
            let res;
            if (activeTab === 'sales') res = await axios.get(`${API_URL}/reports/sales`, { params: commonParams });
            else if (activeTab === 'top_selling') res = await axios.get(`${API_URL}/reports/top-selling`, { params: commonParams });
            else if (activeTab === 'ar_ap_aging') res = await axios.get(`${API_URL}/reports/ar-ap-aging`);
            else if (activeTab === 'valuation') res = await axios.get(`${API_URL}/reports/inventory-valuation`, { params: { warehouseId: warehouseId || undefined, categoryId: categoryId || undefined } });
            else if (activeTab === 'reorder_dead_stock') res = await axios.get(`${API_URL}/reports/reorder-dead-stock`, { params: { categoryId: categoryId || undefined } });
            else if (activeTab === 'cash_flow') res = await axios.get(`${API_URL}/reports/cash-flow`, { params: { startDate, endDate } });
            else if (activeTab === 'conversion') res = await axios.get(`${API_URL}/reports/proforma-conversion`, { params: { startDate, endDate } });
            else if (activeTab === 'purchases') res = await axios.get(`${API_URL}/reports/purchases`, { params: { startDate, endDate } });
            else if (activeTab === 'tax') res = await axios.get(`${API_URL}/reports/tax-compliance`, { params: { startDate, endDate } });
            else if (activeTab === 'item_ledger' || activeTab === 'item_sp_ledger') {
                const bcRes = await axios.get(`${API_URL}/deliveries/bincards`);
                const allRows = Array.isArray(bcRes.data) ? bcRes.data : [];
                const filtered = allRows.filter(r => {
                    if (selectedLedgerItem && String(r.itemId) !== String(selectedLedgerItem)) return false;
                    if (warehouseId && String(r.warehouseId) !== String(warehouseId)) return false;
                    const dt = r.date ? new Date(r.date).toISOString().slice(0, 10) : '';
                    if (dt && (dt < startDate || dt > endDate)) return false;
                    if (activeTab === 'item_sp_ledger') {
                        const ref = String(r.referenceId || '').toUpperCase();
                        if (/^(ADJ-|TRA-|WTR-|PROD-|BEG-)/.test(ref)) return false;
                    }
                    return true;
                });
                res = { data: { rows: filtered } };
            }
            setReportData(res?.data || null);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load report.');
        } finally {
            setLoading(false);
        }
    }, [activeTab, startDate, endDate, warehouseId, categoryId, selectedLedgerItem]);

    useEffect(() => {
        fetchActiveReport();
    }, [fetchActiveReport]);

    const handleTabChange = (tabId) => {
        setActiveTab(tabId);
        setSearchParams({ tab: tabId, from: startDate, to: endDate });
    };

    const applyPreset = (p) => {
        setPreset(p);
        const { from, to } = getPresetDates(p);
        setStartDate(from);
        setEndDate(to);
    };

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return calendarMode === 'EC'
            ? formatEthiopianDate(dt)
            : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    if (allowedTabs.length === 0) {
        return (
            <div className="erp-analytics-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div className="erp-card" style={{ textAlign: 'center', maxWidth: 420, padding: 28 }}>
                    <Lock size={28} color="var(--erp-danger)" style={{ marginBottom: 10 }} />
                    <h3 style={{ margin: '0 0 6px' }}>Access Restricted</h3>
                    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--erp-muted)' }}>
                        You do not have permission to view any report tabs. Contact your administrator.
                    </p>
                </div>
            </div>
        );
    }

    const d = reportData || {};

    return (
        <div className="erp-analytics-page">
            {/* Header */}
            <div className="erp-header-bar">
                <div>
                    <h1 className="erp-page-title">{t('nav.reports', 'Enterprise Reports & Analytics')}</h1>
                    <p className="erp-page-sub tabular-nums">
                        Period: {fmtDate(startDate)} → {fmtDate(endDate)}
                    </p>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2 no-print">
                    <button
                        type="button"
                        className={`erp-btn ${calendarMode === 'EC' ? 'active' : ''}`}
                        onClick={() => setCalendarMode(m => (m === 'GC' ? 'EC' : 'GC'))}
                    >
                        <Calendar size={13} /> {calendarMode}
                    </button>
                    <button type="button" className="erp-btn" onClick={fetchActiveReport} disabled={loading}>
                        <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
                    </button>
                    <button type="button" className="erp-btn" onClick={() => window.print()}>
                        <Printer size={13} /> Print
                    </button>
                </div>
            </div>

            {/* Crisp ERP Folder / Underline Tab Bar */}
            <div className="erp-tabs-bar no-print">
                {allowedTabs.map(tab => {
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            className={`erp-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                            onClick={() => handleTabChange(tab.id)}
                        >
                            <Icon size={14} /> {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Shared Compact Filter Bar */}
            <div className="erp-filter-bar no-print">
                <div className="erp-preset-group">
                    {[
                        { id: 'today', label: 'Today' },
                        { id: '7d', label: '7D' },
                        { id: 'month', label: 'This Month' },
                        { id: '30d', label: '30D' },
                        { id: 'quarter', label: 'Quarter' },
                        { id: 'year', label: 'Year' }
                    ].map(p => (
                        <button key={p.id} type="button" className={`erp-preset-btn ${preset === p.id ? 'active' : ''}`} onClick={() => applyPreset(p.id)}>
                            {p.label}
                        </button>
                    ))}
                </div>

                <input type="date" className="erp-input" value={startDate} onChange={e => { setPreset('custom'); setStartDate(e.target.value); }} />
                <span style={{ fontSize: 12, color: 'var(--erp-muted)' }}>to</span>
                <input type="date" className="erp-input" value={endDate} onChange={e => { setPreset('custom'); setEndDate(e.target.value); }} />

                <select className="erp-select" value={warehouseId} onChange={e => setWarehouseId(e.target.value)}>
                    <option value="">All Warehouses</option>
                    {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>

                <div style={{ minWidth: 200 }}>
                    <SearchableSelect
                        options={[
                            { value: '', label: 'All Categories' },
                            ...categories.map(c => ({ value: String(c.id), label: c.name }))
                        ]}
                        value={String(categoryId)}
                        onChange={(val) => setCategoryId(val || '')}
                        placeholder="Search Categories..."
                    />
                </div>

                {(activeTab === 'item_ledger' || activeTab === 'item_sp_ledger') && (
                    <div style={{ minWidth: 240 }}>
                        <SearchableSelect
                            options={itemsCatalog.map(i => ({ value: String(i.id), label: i.description }))}
                            value={selectedLedgerItem}
                            onChange={(val) => setSelectedLedgerItem(val)}
                            placeholder="Select Item..."
                        />
                    </div>
                )}
            </div>

            {error && (
                <div className="erp-card" style={{ marginBottom: 14, borderColor: 'var(--erp-danger)', color: 'var(--erp-danger)' }}>
                    {error}
                </div>
            )}

            {/* ── TAB 1: SALES & MARGIN ── */}
            {activeTab === 'sales' && (
                <>
                    <div className="erp-grid-4">
                        <div className="erp-card"><div className="erp-kpi-label">Net Sales Revenue</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalRevenue)}</div><div className="erp-kpi-meta tabular-nums">{d.summary?.totalSalesCount || 0} invoices</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Gross Profit</div><div className="erp-kpi-value" style={{ color: 'var(--erp-success)' }}>{fmtETB(d.summary?.grossProfit)}</div><div className="erp-kpi-meta tabular-nums">Margin: {d.summary?.grossMarginPct || 0}%</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Total COGS</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalCogs)}</div><div className="erp-kpi-meta tabular-nums">{Number(d.summary?.totalUnitsSold || 0).toLocaleString()} units sold</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Output VAT / WHT</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalVAT)}</div><div className="erp-kpi-meta tabular-nums">WHT: {fmtETB(d.summary?.totalWithholding)}</div></div>
                    </div>

                    <div className="erp-card" style={{ marginBottom: 14 }}>
                        <div className="erp-card-header"><h3 className="erp-card-title">Sales Invoices &amp; Margin Ledger</h3></div>
                        <DataTableWrapper id="rep-sales-ledger" dataKey={`sales-${startDate}-${endDate}-${(d.sales || []).length}`} pageLength={15} order={[[1, 'desc']]} exportTitle="Sales_Margin_Ledger" bare>
                            <thead>
                                <tr>
                                    <th>Invoice #</th><th>Date</th><th>Customer</th><th>FS #</th><th>Agent</th>
                                    <th className="text-end">Revenue</th><th className="text-end">COGS</th><th className="text-end">Profit</th><th className="text-end">Margin %</th>
                                </tr>
                            </thead>
                            <tbody className="tabular-nums">
                                {(d.sales || []).map(s => (
                                    <tr key={s.ID} style={{ cursor: s.CustomerId ? 'pointer' : 'default' }} onClick={() => s.CustomerId && setDrillTarget({ type: 'customer', id: s.CustomerId, label: s.customerName })}>
                                        <td><strong>{s.ID}</strong></td>
                                        <td>{fmtDate(s.Date)}</td>
                                        <td>{s.customerName}</td>
                                        <td>{s.FsNumber || '—'}</td>
                                        <td>{s.cashierName || '—'}</td>
                                        <td className="text-end">{fmtETB(s.TotalPrice)}</td>
                                        <td className="text-end">{fmtETB(s.totalCogs)}</td>
                                        <td className="text-end" style={{ color: (s.grossProfit || 0) >= 0 ? 'var(--erp-success)' : 'var(--erp-danger)' }}>{fmtETB(s.grossProfit)}</td>
                                        <td className="text-end">{s.marginPct || 0}%</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>

                    <div className="erp-grid-2">
                        <div className="erp-card">
                            <div className="erp-card-header"><h3 className="erp-card-title">Top Buyers (Invoice-Accurate)</h3></div>
                            <DataTableWrapper id="rep-top-buyers" dataKey={`tb-${(d.topCustomers || []).length}-${startDate}`} pageLength={10} order={[[3, 'desc']]} exportTitle="Top_Buyers" bare>
                                <thead><tr><th>Customer</th><th className="text-end">Invoices</th><th className="text-end">Units</th><th className="text-end">Spend</th><th className="text-end">Est. Profit</th><th className="text-end">Margin %</th></tr></thead>
                                <tbody className="tabular-nums">
                                    {(d.topCustomers || []).map((c, idx) => (
                                        <tr key={idx} style={{ cursor: c.customerId !== 'WALK-IN' ? 'pointer' : 'default' }} onClick={() => c.customerId !== 'WALK-IN' && setDrillTarget({ type: 'customer', id: c.customerId, label: c.customerName })}>
                                            <td><strong>{c.customerName}</strong></td>
                                            <td className="text-end">{c.invoiceCount}</td>
                                            <td className="text-end">{Number(c.totalUnitsBought || 0).toLocaleString()}</td>
                                            <td className="text-end">{fmtETB(c.totalSpend)}</td>
                                            <td className="text-end" style={{ color: (c.estProfit || 0) >= 0 ? 'var(--erp-success)' : 'var(--erp-danger)' }}>{fmtETB(c.estProfit)}</td>
                                            <td className="text-end">{c.marginPct || 0}%</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </DataTableWrapper>
                        </div>

                        <div className="erp-card">
                            <div className="erp-card-header"><h3 className="erp-card-title">Top Sales Agents</h3></div>
                            <DataTableWrapper id="rep-top-agents" dataKey={`ag-${(d.topSalesAgents || []).length}-${startDate}`} pageLength={10} order={[[2, 'desc']]} exportTitle="Top_Sales_Agents" bare>
                                <thead><tr><th>Agent</th><th>Role</th><th className="text-end">Deals</th><th className="text-end">Revenue</th></tr></thead>
                                <tbody className="tabular-nums">
                                    {(d.topSalesAgents || []).map((a, idx) => (
                                        <tr key={idx}>
                                            <td><strong>{a.firstName ? `${a.firstName} ${a.lastName || ''}` : a.cashierName}</strong></td>
                                            <td>{a.roleName || '—'}</td>
                                            <td className="text-end">{a.dealsCount}</td>
                                            <td className="text-end">{fmtETB(a.totalRevenueGenerated)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </DataTableWrapper>
                        </div>
                    </div>
                </>
            )}

            {/* ── TAB 2: PROFIT BY SKU ── */}
            {activeTab === 'top_selling' && (
                <div className="erp-card">
                    <div className="erp-card-header"><h3 className="erp-card-title">Profitability by SKU (Click any SKU for stock &amp; history)</h3></div>
                    <DataTableWrapper id="rep-profit-sku" dataKey={`sku-${startDate}-${endDate}-${categoryId}-${(d.items || []).length}`} pageLength={15} order={[[5, 'desc']]} exportTitle="Profit_By_SKU" bare>
                        <thead>
                            <tr>
                                <th>Item</th><th>Category</th><th className="text-end">Sold Qty</th><th className="text-end">Avg Sell</th>
                                <th className="text-end">Unit Cost</th><th className="text-end">Revenue</th><th className="text-end">COGS</th>
                                <th className="text-end">Gross Profit</th><th className="text-end">Margin %</th><th className="text-end">Stock</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {(d.items || []).map(it => (
                                <tr key={it.id} style={{ cursor: 'pointer' }} onClick={() => setDrillTarget({ type: 'sku', id: it.id, label: it.description })}>
                                    <td><strong>{it.description}</strong></td>
                                    <td>{it.categoryName || '—'}</td>
                                    <td className="text-end">{Number(it.totalQuantitySold || 0).toLocaleString()}</td>
                                    <td className="text-end">{fmtETB(it.avgUnitPrice)}</td>
                                    <td className="text-end">{fmtETB(it.unitCost)}</td>
                                    <td className="text-end">{fmtETB(it.totalRevenue)}</td>
                                    <td className="text-end">{fmtETB(it.totalCogs)}</td>
                                    <td className="text-end" style={{ color: (it.grossProfit || 0) >= 0 ? 'var(--erp-success)' : 'var(--erp-danger)', fontWeight: 700 }}>{fmtETB(it.grossProfit)}</td>
                                    <td className="text-end">{it.marginPct || 0}%</td>
                                    <td className="text-end">{Number(it.currentStock || 0).toLocaleString()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                </div>
            )}

            {/* ── TAB 3: AR / AP AGING ── */}
            {activeTab === 'ar_ap_aging' && (
                <>
                    <div className="erp-grid-4">
                        <div className="erp-card"><div className="erp-kpi-label">Total Open AR</div><div className="erp-kpi-value">{fmtETB(d.arSummary?.total)}</div><div className="erp-kpi-meta tabular-nums">60+d Overdue: {fmtETB(d.arSummary?.overdue60Plus)}</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">AR 0–30 / 31–60d</div><div className="erp-kpi-value" style={{ fontSize: 17 }}>{fmtETB(d.arSummary?.b0_30)}</div><div className="erp-kpi-meta tabular-nums">31–60d: {fmtETB(d.arSummary?.b31_60)}</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Total Open AP</div><div className="erp-kpi-value">{fmtETB(d.apSummary?.total)}</div><div className="erp-kpi-meta tabular-nums">60+d Overdue: {fmtETB(d.apSummary?.overdue60Plus)}</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">AP 0–30 / 31–60d</div><div className="erp-kpi-value" style={{ fontSize: 17 }}>{fmtETB(d.apSummary?.b0_30)}</div><div className="erp-kpi-meta tabular-nums">31–60d: {fmtETB(d.apSummary?.b31_60)}</div></div>
                    </div>

                    <div className="erp-grid-2">
                        <div className="erp-card">
                            <div className="erp-card-header"><h3 className="erp-card-title">Accounts Receivable Aging (Customer Credits)</h3></div>
                            <DataTableWrapper id="rep-ar-aging" dataKey={`ar-${(d.arRecords || []).length}`} pageLength={10} order={[[5, 'desc']]} exportTitle="AR_Aging" bare>
                                <thead><tr><th>Credit ID</th><th>Customer</th><th>Sale #</th><th className="text-end">Remaining</th><th>Status</th><th className="text-end">Age (d)</th></tr></thead>
                                <tbody className="tabular-nums">
                                    {(d.arRecords || []).map(r => (
                                        <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setDrillTarget({ type: 'credit', id: r.id, label: `${r.partyName} (${r.id})` })}>
                                            <td><strong>{r.id}</strong></td>
                                            <td>{r.partyName}</td>
                                            <td>{r.SalesId}</td>
                                            <td className="text-end" style={{ color: 'var(--erp-danger)', fontWeight: 700 }}>{fmtETB(r.RemainingAmount)}</td>
                                            <td>{r.Status}</td>
                                            <td className="text-end" style={{ color: Number(r.ageDays) >= 60 ? 'var(--erp-danger)' : 'inherit', fontWeight: Number(r.ageDays) >= 60 ? 700 : 400 }}>{r.ageDays}d</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </DataTableWrapper>
                        </div>

                        <div className="erp-card">
                            <div className="erp-card-header"><h3 className="erp-card-title">Accounts Payable Aging (Vendor Credits)</h3></div>
                            <DataTableWrapper id="rep-ap-aging" dataKey={`ap-${(d.apRecords || []).length}`} pageLength={10} order={[[5, 'desc']]} exportTitle="AP_Aging" bare>
                                <thead><tr><th>Credit ID</th><th>Vendor</th><th>Purchase #</th><th className="text-end">Remaining</th><th>Status</th><th className="text-end">Age (d)</th></tr></thead>
                                <tbody className="tabular-nums">
                                    {(d.apRecords || []).map(r => (
                                        <tr key={r.id}>
                                            <td><strong>{r.id}</strong></td>
                                            <td>{r.partyName}</td>
                                            <td>{r.PurchaseId}</td>
                                            <td className="text-end" style={{ color: 'var(--erp-warning)', fontWeight: 700 }}>{fmtETB(r.RemainingAmount)}</td>
                                            <td>{r.Status}</td>
                                            <td className="text-end">{r.ageDays}d</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </DataTableWrapper>
                        </div>
                    </div>
                </>
            )}

            {/* ── TAB 4: STOCK VALUATION (WITH WAREHOUSE BREAKDOWN) ── */}
            {activeTab === 'valuation' && (
                <>
                    <div className="erp-grid-4">
                        <div className="erp-card"><div className="erp-kpi-label">Cost Basis Valuation</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalCostValuation)}</div><div className="erp-kpi-meta tabular-nums">{d.summary?.totalSKUs || 0} physical SKUs</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Retail Valuation</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalRetailValuation)}</div><div className="erp-kpi-meta tabular-nums">{Number(d.summary?.totalOnHandUnits || 0).toLocaleString()} units on hand</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Unrealized Margin</div><div className="erp-kpi-value" style={{ color: 'var(--erp-success)' }}>{fmtETB(d.summary?.unrealizedMargin)}</div><div className="erp-kpi-meta">Retail minus Cost</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Stock Health</div><div className="erp-kpi-value" style={{ fontSize: 18 }}>{d.summary?.outOfStockCount || 0} OOS / {d.summary?.lowStockCount || 0} Low</div><div className="erp-kpi-meta">Physical items only</div></div>
                    </div>

                    <div className="erp-card" style={{ marginBottom: 14 }}>
                        <div className="erp-card-header"><h3 className="erp-card-title">Warehouse Valuation Breakdown</h3></div>
                        <DataTableWrapper id="rep-wh-val" dataKey={`whv-${(d.warehousesBreakdown || []).length}`} pageLength={10} order={[[3, 'desc']]} exportTitle="Warehouse_Valuation" bare>
                            <thead><tr><th>Warehouse</th><th className="text-end">Units</th><th className="text-end">Cost Basis</th><th className="text-end">Retail Value</th><th className="text-end">Unrealized Margin</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.warehousesBreakdown || []).map(w => (
                                    <tr key={w.id}>
                                        <td><strong>{w.name}</strong></td>
                                        <td className="text-end">{Number(w.totalUnits || 0).toLocaleString()}</td>
                                        <td className="text-end">{fmtETB(w.costValue)}</td>
                                        <td className="text-end">{fmtETB(w.retailValue)}</td>
                                        <td className="text-end" style={{ color: 'var(--erp-success)', fontWeight: 700 }}>{fmtETB((w.retailValue || 0) - (w.costValue || 0))}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>

                    <div className="erp-card">
                        <div className="erp-card-header"><h3 className="erp-card-title">SKU Inventory Valuation</h3></div>
                        <DataTableWrapper id="rep-sku-val" dataKey={`sv-${warehouseId}-${categoryId}-${(d.items || []).length}`} pageLength={15} order={[[5, 'desc']]} exportTitle="SKU_Stock_Valuation" bare>
                            <thead><tr><th>Item</th><th>Category</th><th className="text-end">On Hand</th><th className="text-end">Unit Cost</th><th className="text-end">Cost Value</th><th className="text-end">Retail Value</th><th className="text-end">Unrealized Margin</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.items || []).map(it => (
                                    <tr key={it.id} style={{ cursor: 'pointer' }} onClick={() => setDrillTarget({ type: 'sku', id: it.id, label: it.description })}>
                                        <td><strong>{it.description}</strong></td>
                                        <td>{it.categoryName || '—'}</td>
                                        <td className="text-end">{Number(it.onHand || 0).toLocaleString()}</td>
                                        <td className="text-end">{fmtETB(it.unitCost)}</td>
                                        <td className="text-end">{fmtETB(it.totalCostValuation)}</td>
                                        <td className="text-end">{fmtETB(it.totalRetailValuation)}</td>
                                        <td className="text-end" style={{ color: 'var(--erp-success)' }}>{fmtETB(it.unrealizedMargin)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>
                </>
            )}

            {/* ── TAB 5: REORDER & DEAD STOCK ── */}
            {activeTab === 'reorder_dead_stock' && (
                <>
                    <div className="erp-grid-4">
                        <div className="erp-card"><div className="erp-kpi-label">SKUs Below Reorder</div><div className="erp-kpi-value" style={{ color: 'var(--erp-warning)' }}>{d.summary?.reorderCount || 0}</div><div className="erp-kpi-meta">{d.summary?.outOfStockCount || 0} out of stock</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Est. Replenishment Cost</div><div className="erp-kpi-value">{fmtETB(d.summary?.estimatedReplenishmentCost)}</div><div className="erp-kpi-meta">Based on suggested PO qty</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Dead Stock (60+d)</div><div className="erp-kpi-value">{d.summary?.deadStockCount || 0}</div><div className="erp-kpi-meta">Zero sales in last 60 days</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Tied-Up Cost Capital</div><div className="erp-kpi-value" style={{ color: 'var(--erp-danger)' }}>{fmtETB(d.summary?.deadStockCapital)}</div><div className="erp-kpi-meta">Capital sitting in slow stock</div></div>
                    </div>

                    <div className="erp-card" style={{ marginBottom: 14 }}>
                        <div className="erp-card-header"><h3 className="erp-card-title">Reorder Sheet (Physical SKUs at or Below Alert Threshold)</h3></div>
                        <DataTableWrapper id="rep-reorder" dataKey={`reord-${categoryId}-${(d.reorderItems || []).length}`} pageLength={12} order={[[2, 'asc']]} exportTitle="Reorder_Sheet" bare>
                            <thead><tr><th>Item</th><th>Category</th><th className="text-end">Available</th><th className="text-end">Alert Qty</th><th className="text-end">Suggested PO Qty</th><th className="text-end">Unit Cost</th><th className="text-end">Est. PO Cost</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.reorderItems || []).map(it => (
                                    <tr key={it.id} style={{ cursor: 'pointer' }} onClick={() => setDrillTarget({ type: 'sku', id: it.id, label: it.description })}>
                                        <td><strong>{it.description}</strong></td>
                                        <td>{it.categoryName || '—'}</td>
                                        <td className="text-end" style={{ color: it.available <= 0 ? 'var(--erp-danger)' : 'var(--erp-warning)', fontWeight: 700 }}>{it.available}</td>
                                        <td className="text-end">{it.alertThreshold}</td>
                                        <td className="text-end"><strong>{it.suggestedPoQty}</strong></td>
                                        <td className="text-end">{fmtETB(it.unitCost)}</td>
                                        <td className="text-end">{fmtETB(it.estimatedCost)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>

                    <div className="erp-card">
                        <div className="erp-card-header"><h3 className="erp-card-title">Dead / Slow Stock (60+ Days Zero Sales)</h3></div>
                        <DataTableWrapper id="rep-dead-stock" dataKey={`dead-${categoryId}-${(d.deadStockItems || []).length}`} pageLength={12} order={[[4, 'desc']]} exportTitle="Dead_Stock_60d" bare>
                            <thead><tr><th>Item</th><th>Category</th><th className="text-end">On Hand</th><th className="text-end">Unit Cost</th><th className="text-end">Tied-Up Cost</th><th>Last Sale</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.deadStockItems || []).map(it => (
                                    <tr key={it.id} style={{ cursor: 'pointer' }} onClick={() => setDrillTarget({ type: 'sku', id: it.id, label: it.description })}>
                                        <td><strong>{it.description}</strong></td>
                                        <td>{it.categoryName || '—'}</td>
                                        <td className="text-end">{it.onHand}</td>
                                        <td className="text-end">{fmtETB(it.unitCost)}</td>
                                        <td className="text-end" style={{ color: 'var(--erp-danger)', fontWeight: 700 }}>{fmtETB(it.tiedUpCost)}</td>
                                        <td>{it.lastSaleDate ? fmtDate(it.lastSaleDate) : 'Never Sold'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>
                </>
            )}

            {/* ── TAB 6: CASH FLOW & BANK ── */}
            {activeTab === 'cash_flow' && (
                <>
                    <div className="erp-grid-4">
                        <div className="erp-card"><div className="erp-kpi-label">Total Liquid Balance</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalLiquidBalance)}</div><div className="erp-kpi-meta">Across all accounts</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Period Inflows (+)</div><div className="erp-kpi-value" style={{ color: 'var(--erp-success)' }}>{fmtETB(d.summary?.totalInflow)}</div><div className="erp-kpi-meta">Deposits &amp; sales</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Period Outflows (-)</div><div className="erp-kpi-value" style={{ color: 'var(--erp-danger)' }}>{fmtETB(d.summary?.totalOutflow)}</div><div className="erp-kpi-meta">Purchases &amp; expenses</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Net Cash Flow</div><div className="erp-kpi-value" style={{ color: (d.summary?.netCashFlow || 0) >= 0 ? 'var(--erp-success)' : 'var(--erp-danger)' }}>{fmtETB(d.summary?.netCashFlow)}</div><div className="erp-kpi-meta">Inflows minus Outflows</div></div>
                    </div>

                    <div className="erp-card" style={{ marginBottom: 14 }}>
                        <div className="erp-card-header"><h3 className="erp-card-title">Cash Flow by Bank / Cash Account</h3></div>
                        <DataTableWrapper id="rep-cf-accounts" dataKey={`cfa-${startDate}-${endDate}-${(d.accounts || []).length}`} pageLength={10} order={[[5, 'desc']]} exportTitle="Cash_Flow_By_Account" bare>
                            <thead><tr><th>Account</th><th>Type</th><th className="text-end">Inflow (+)</th><th className="text-end">Outflow (-)</th><th className="text-end">Net Flow</th><th className="text-end">Current Balance</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.accounts || []).map(a => (
                                    <tr key={a.id}>
                                        <td><strong>{a.name}</strong></td>
                                        <td>{a.AccountType || 'Bank'}</td>
                                        <td className="text-end" style={{ color: 'var(--erp-success)' }}>{fmtETB(a.periodInflow)}</td>
                                        <td className="text-end" style={{ color: 'var(--erp-danger)' }}>{fmtETB(a.periodOutflow)}</td>
                                        <td className="text-end">{fmtETB(a.netFlow)}</td>
                                        <td className="text-end"><strong>{fmtETB(a.currentBalance)}</strong></td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>

                    <div className="erp-card">
                        <div className="erp-card-header"><h3 className="erp-card-title">Bank Ledger Transactions</h3></div>
                        <DataTableWrapper id="rep-cf-entries" dataKey={`cfe-${startDate}-${endDate}-${(d.entries || []).length}`} pageLength={15} order={[[0, 'desc']]} exportTitle="Bank_Cash_Flow_Ledger" bare>
                            <thead><tr><th>Date</th><th>Account</th><th>Type</th><th>Ref #</th><th>Counterparty</th><th className="text-end">In (+)</th><th className="text-end">Out (-)</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.entries || []).map(e => (
                                    <tr key={e.id}>
                                        <td>{fmtDate(e.TransactionDate)}</td>
                                        <td>{e.accountName || '—'}</td>
                                        <td>{e.TransactionType}</td>
                                        <td>{e.ReferenceId || '—'}</td>
                                        <td>{e.CounterpartyName || e.Description || '—'}</td>
                                        <td className="text-end" style={{ color: 'var(--erp-success)' }}>{Number(e.CreditAmount) > 0 ? fmtETB(e.CreditAmount) : '—'}</td>
                                        <td className="text-end" style={{ color: 'var(--erp-danger)' }}>{Number(e.DebitAmount) > 0 ? fmtETB(e.DebitAmount) : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>
                </>
            )}

            {/* ── TAB 7: PROFORMA PIPELINE ── */}
            {activeTab === 'conversion' && (
                <>
                    <div className="erp-grid-4">
                        <div className="erp-card"><div className="erp-kpi-label">Total Proformas</div><div className="erp-kpi-value">{d.metrics?.totalCount || 0}</div><div className="erp-kpi-meta">{d.metrics?.pendingCount || 0} pending</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Conversion Rate</div><div className="erp-kpi-value" style={{ color: 'var(--erp-accent-dk)' }}>{d.metrics?.conversionRate || 0}%</div><div className="erp-kpi-meta">{d.metrics?.finalizedToSaleCount || 0} converted to sale</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Total Quoted Value</div><div className="erp-kpi-value">{fmtETB(d.metrics?.totalQuoteValue)}</div><div className="erp-kpi-meta">Pipeline value</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Converted Revenue</div><div className="erp-kpi-value" style={{ color: 'var(--erp-success)' }}>{fmtETB(d.metrics?.convertedRevenue)}</div><div className="erp-kpi-meta">Realized sales</div></div>
                    </div>

                    <div className="erp-card">
                        <div className="erp-card-header"><h3 className="erp-card-title">Proforma Quote-to-Sale Pipeline</h3></div>
                        <DataTableWrapper id="rep-proforma" dataKey={`prf-${startDate}-${endDate}-${(d.proformas || []).length}`} pageLength={15} order={[[1, 'desc']]} exportTitle="Proforma_Conversion" bare>
                            <thead><tr><th>Proforma #</th><th>Date</th><th>Customer</th><th>Type</th><th>Status</th><th className="text-end">Quoted Total</th><th>Converted Sale #</th><th className="text-end">Sale Revenue</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.proformas || []).map(p => (
                                    <tr key={p.ID}>
                                        <td><strong>{p.ID}</strong></td>
                                        <td>{fmtDate(p.Date)}</td>
                                        <td>{p.customerName || '—'}</td>
                                        <td>{p.Type || 'Proforma'}</td>
                                        <td>{p.Status || 'Pending'}</td>
                                        <td className="text-end">{fmtETB(p.TotalPrice)}</td>
                                        <td>{p.convertedSaleId ? <strong>{p.convertedSaleId}</strong> : 'Not Converted'}</td>
                                        <td className="text-end">{p.saleTotal ? fmtETB(p.saleTotal) : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>
                </>
            )}

            {/* ── TAB 8: PURCHASES ── */}
            {activeTab === 'purchases' && (
                <>
                    <div className="erp-grid-4">
                        <div className="erp-card"><div className="erp-kpi-label">Total Purchases Spend</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalSpend)}</div><div className="erp-kpi-meta">{d.summary?.totalPurchaseCount || 0} bills</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Input VAT Paid</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalVAT)}</div><div className="erp-kpi-meta">Claimable input tax</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Taxable Subtotal</div><div className="erp-kpi-value">{fmtETB(d.summary?.totalSubtotal)}</div><div className="erp-kpi-meta">Pre-tax spend</div></div>
                        <div className="erp-card"><div className="erp-kpi-label">Units Procured</div><div className="erp-kpi-value">{Number(d.summary?.totalQuantityPurchased || 0).toLocaleString()}</div><div className="erp-kpi-meta">Total inflow qty</div></div>
                    </div>

                    <div className="erp-card">
                        <div className="erp-card-header"><h3 className="erp-card-title">Purchase Bills Ledger</h3></div>
                        <DataTableWrapper id="rep-purchases" dataKey={`po-${startDate}-${endDate}-${(d.purchases || []).length}`} pageLength={15} order={[[1, 'desc']]} exportTitle="Purchases_Ledger" bare>
                            <thead><tr><th>Purchase #</th><th>Date</th><th>Vendor</th><th>FS #</th><th className="text-end">Subtotal</th><th className="text-end">VAT</th><th className="text-end">Total</th></tr></thead>
                            <tbody className="tabular-nums">
                                {(d.purchases || []).map(p => (
                                    <tr key={p.ID}>
                                        <td><strong>{p.ID}</strong></td>
                                        <td>{fmtDate(p.Date)}</td>
                                        <td>{p.vendorName || '—'}</td>
                                        <td>{p.FsNumber || '—'}</td>
                                        <td className="text-end">{fmtETB(p.SubPric)}</td>
                                        <td className="text-end">{fmtETB(p.VAT)}</td>
                                        <td className="text-end"><strong>{fmtETB(p.TotalPrice)}</strong></td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTableWrapper>
                    </div>
                </>
            )}

            {/* ── TAB 9: ERCA TAX & VAT ── */}
            {activeTab === 'tax' && (
                <div className="erp-grid-4">
                    <div className="erp-card">
                        <div className="erp-kpi-label">Output VAT (15% Sales)</div>
                        <div className="erp-kpi-value">{fmtETB(d.salesTax?.outputVAT)}</div>
                        <div className="erp-kpi-meta tabular-nums">Taxable Sales: {fmtETB(d.salesTax?.taxableSalesSubtotal)} ({d.salesTax?.invoiceCount || 0} inv)</div>
                    </div>
                    <div className="erp-card">
                        <div className="erp-kpi-label">Input VAT (15% Purchases)</div>
                        <div className="erp-kpi-value">{fmtETB(d.purchasesTax?.inputVAT)}</div>
                        <div className="erp-kpi-meta tabular-nums">Taxable Purchases: {fmtETB(d.purchasesTax?.taxablePurchaseSubtotal)} ({d.purchasesTax?.billCount || 0} bills)</div>
                    </div>
                    <div className="erp-card">
                        <div className="erp-kpi-label">{(d.netVATPayable || 0) >= 0 ? 'Net VAT Payable (ERCA)' : 'Net VAT Credit / Refundable'}</div>
                        <div className="erp-kpi-value" style={{ color: (d.netVATPayable || 0) >= 0 ? 'var(--erp-danger)' : 'var(--erp-success)' }}>
                            {fmtETB(Math.abs(d.netVATPayable || 0))}
                        </div>
                        <div className="erp-kpi-meta">Output VAT minus Input VAT</div>
                    </div>
                    <div className="erp-card">
                        <div className="erp-kpi-label">Withholding Tax (2% WHT)</div>
                        <div className="erp-kpi-value">{fmtETB(d.salesTax?.totalWithholdingCollected)}</div>
                        <div className="erp-kpi-meta">Total withheld on sales</div>
                    </div>
                </div>
            )}

            {/* ── TAB 10 & 11: ITEM LEDGER (WAREHOUSE & SALES/PURCHASES) ── */}
            {(activeTab === 'item_ledger' || activeTab === 'item_sp_ledger') && (
                <div className="erp-card">
                    <div className="erp-card-header">
                        <h3 className="erp-card-title">{activeTab === 'item_ledger' ? 'Item Ledger — All Warehouse Bincards' : 'Item Ledger — Sales & Purchases Only'}</h3>
                    </div>
                    <DataTableWrapper id={`rep-${activeTab}`} dataKey={`${activeTab}-${selectedLedgerItem}-${warehouseId}-${startDate}-${endDate}-${(d.rows || []).length}`} pageLength={15} order={[[0, 'desc']]} exportTitle={activeTab} bare>
                        <thead><tr><th>Date</th><th>Ref #</th><th>Item</th><th>Warehouse</th><th className="text-end">Stock IN (+)</th><th className="text-end">Stock OUT (-)</th></tr></thead>
                        <tbody className="tabular-nums">
                            {(d.rows || []).map((r, idx) => (
                                <tr key={r.id || idx}>
                                    <td>{fmtDate(r.date)}</td>
                                    <td><strong>{r.referenceId || '—'}</strong></td>
                                    <td>{r.itemName || r.itemDescription || r.itemId}</td>
                                    <td>{r.warehouseName || r.warehouseId || '—'}</td>
                                    <td className="text-end" style={{ color: 'var(--erp-success)' }}>{Number(r.quantityIn) > 0 ? `+${Number(r.quantityIn).toLocaleString()}` : '—'}</td>
                                    <td className="text-end" style={{ color: 'var(--erp-danger)' }}>{Number(r.quantityOut) > 0 ? `-${Number(r.quantityOut).toLocaleString()}` : '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                </div>
            )}

            <AnalyticsDrilldownDrawer
                target={drillTarget}
                onClose={() => setDrillTarget(null)}
                calendarMode={calendarMode}
            />
        </div>
    );
};

export default Reports;
