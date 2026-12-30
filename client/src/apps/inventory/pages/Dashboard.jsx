import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
    ResponsiveContainer, ComposedChart, Area, Bar, Line,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts';
import {
    RefreshCw, Printer, Calendar, ArrowUpRight, ArrowDownRight,
    AlertTriangle, PackageX, Clock, Truck, Archive, ChevronRight
} from 'lucide-react';
import API_URL from '../config';
import { useLanguage } from '../../../context/LanguageContext';
import DataTableWrapper from '../../../components/DataTableWrapper';
import SearchableSelect from '../../../components/SearchableSelect';
import AnalyticsDrilldownDrawer from '../components/AnalyticsDrilldownDrawer';
import { formatERPDate, useCalendarMode } from '../../../utils/calendarMode';

const fmtETB = (v) => `ETB ${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtShortETB = (v) => {
    const n = Number(v || 0);
    if (Math.abs(n) >= 1_000_000) return `ETB ${(n / 1_000_000).toFixed(2)}M`;
    if (Math.abs(n) >= 1_000) return `ETB ${(n / 1_000).toFixed(1)}k`;
    return `ETB ${n.toFixed(0)}`;
};

const getPresetDates = (preset) => {
    const now = new Date();
    const to = now.toISOString().slice(0, 10);
    let from = to;
    if (preset === '7d') {
        const d = new Date(now); d.setDate(d.getDate() - 6); from = d.toISOString().slice(0, 10);
    } else if (preset === 'month') {
        from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    } else if (preset === '30d') {
        const d = new Date(now); d.setDate(d.getDate() - 29); from = d.toISOString().slice(0, 10);
    } else if (preset === 'quarter') {
        const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
        from = new Date(now.getFullYear(), qStartMonth, 1).toISOString().slice(0, 10);
    } else if (preset === 'year') {
        from = new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
    }
    return { from, to };
};

const Dashboard = () => {
    const { t } = useLanguage();
    const navigate = useNavigate();

    const [preset, setPreset] = useState('month');
    const [fromDate, setFromDate] = useState(() => getPresetDates('month').from);
    const [toDate, setToDate] = useState(() => getPresetDates('month').to);
    const [categoryId, setCategoryId] = useState('');
    const [comparePrev, setComparePrev] = useState(true);
    const [calendarMode, , cycleCalendarMode] = useCalendarMode();
    const [granularity, setGranularity] = useState('daily');
    const [seriesMode, setSeriesMode] = useState('all'); // 'all' | 'sales_profit'

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [lastUpdated, setLastUpdated] = useState('');
    const [drillTarget, setDrillTarget] = useState(null);

    const fetchDashboard = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await axios.get(`${API_URL}/dashboard`, {
                params: {
                    from: fromDate,
                    to: toDate,
                    categoryId: categoryId || undefined,
                    granularity
                }
            });
            setData(res.data);
            setLastUpdated(new Date().toLocaleTimeString());
        } catch (err) {
            setError(err.response?.data?.error || 'Unable to load dashboard analytics.');
        } finally {
            setLoading(false);
        }
    }, [fromDate, toDate, categoryId, granularity]);

    useEffect(() => {
        fetchDashboard();
    }, [fetchDashboard]);

    const applyPreset = (p) => {
        setPreset(p);
        const { from, to } = getPresetDates(p);
        setFromDate(from);
        setToDate(to);
    };

    const fmtDate = (d) => {
        if (!d) return '—';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d);
        return formatERPDate(d, calendarMode);
    };

    const renderDelta = (pct, suffix = '%') => {
        if (!comparePrev) return null;
        const val = Number(pct || 0);
        const cls = val > 0 ? 'erp-delta-up' : val < 0 ? 'erp-delta-down' : 'erp-delta-flat';
        return (
            <span className={`${cls} tabular-nums`} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                {val > 0 ? <ArrowUpRight size={13} /> : val < 0 ? <ArrowDownRight size={13} /> : null}
                {val > 0 ? '+' : ''}{val}{suffix} vs prev
            </span>
        );
    };

    const kpis = data?.kpis || {};
    const strip = data?.summaryStrip || {};
    const alerts = data?.alerts || {};
    const trendSeries = data?.trendSeries || [];
    const topBuyers = data?.topBuyers || [];
    const categoryMargins = data?.categoryMargins || [];
    const recentActivity = data?.recentActivity || [];
    const categories = data?.categories || [];

    const openReportTab = (tabId) => {
        navigate(`/reports?tab=${encodeURIComponent(tabId)}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`);
    };

    return (
        <div className="erp-analytics-page">
            {/* Header */}
            <div className="erp-header-bar">
                <div>
                    <h1 className="erp-page-title">{t('nav.dashboard', 'Executive Dashboard')}</h1>
                    <p className="erp-page-sub tabular-nums">
                        Showing {fmtDate(fromDate)} → {fmtDate(toDate)}
                        {lastUpdated ? ` • Updated ${lastUpdated}` : ''}
                    </p>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2 no-print">
                    <button
                        type="button"
                        className={`erp-btn ${calendarMode !== 'GC' ? 'active' : ''}`}
                        onClick={cycleCalendarMode}
                        title="Switch Date Format (GC / EC / Both)"
                    >
                        <Calendar size={13} /> {calendarMode === 'BOTH' ? 'EC + GC' : calendarMode}
                    </button>
                    <button type="button" className="erp-btn" onClick={fetchDashboard} disabled={loading}>
                        <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
                    </button>
                    <button type="button" className="erp-btn" onClick={() => window.print()}>
                        <Printer size={13} /> Print
                    </button>
                </div>
            </div>

            {/* Compact Filter Bar */}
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
                        <button
                            key={p.id}
                            type="button"
                            className={`erp-preset-btn ${preset === p.id ? 'active' : ''}`}
                            onClick={() => applyPreset(p.id)}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>

                <input
                    type="date"
                    className="erp-input"
                    value={fromDate}
                    onChange={e => { setPreset('custom'); setFromDate(e.target.value); }}
                />
                <span style={{ fontSize: 12, color: 'var(--erp-muted)' }}>to</span>
                <input
                    type="date"
                    className="erp-input"
                    value={toDate}
                    onChange={e => { setPreset('custom'); setToDate(e.target.value); }}
                />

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

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--erp-muted)', marginLeft: 'auto', cursor: 'pointer' }}>
                    <input
                        type="checkbox"
                        checked={comparePrev}
                        onChange={e => setComparePrev(e.target.checked)}
                    />
                    Compare previous period
                </label>
            </div>

            {error && (
                <div className="erp-card" style={{ marginBottom: 14, borderColor: 'var(--erp-danger)', color: 'var(--erp-danger)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{error}</span>
                    <button type="button" className="erp-btn" onClick={fetchDashboard}>Retry</button>
                </div>
            )}

            {/* Row 1: 4 Executive KPI Cards */}
            <div className="erp-grid-4">
                <div className="erp-card">
                    <div className="erp-kpi-label">
                        <span>Net Sales Revenue</span>
                        <span className="tabular-nums">{kpis.invoiceCount || 0} inv</span>
                    </div>
                    <div className="erp-kpi-value">{fmtETB(kpis.netSales)}</div>
                    <div className="erp-kpi-meta">
                        {renderDelta(kpis.netSalesDeltaPct)}
                        {comparePrev && <span className="tabular-nums">Prev: {fmtShortETB(kpis.prevNetSales)}</span>}
                    </div>
                </div>

                <div className="erp-card">
                    <div className="erp-kpi-label">
                        <span>Gross Profit &amp; Margin</span>
                        <span className="tabular-nums" style={{ color: 'var(--erp-accent-dk)', fontWeight: 700 }}>{kpis.grossMarginPct || 0}%</span>
                    </div>
                    <div className="erp-kpi-value">{fmtETB(kpis.grossProfit)}</div>
                    <div className="erp-kpi-meta">
                        {renderDelta(kpis.grossProfitDeltaPct)}
                        {comparePrev && <span className="tabular-nums">Margin: {kpis.grossMarginPointDelta >= 0 ? '+' : ''}{kpis.grossMarginPointDelta || 0} pts</span>}
                    </div>
                </div>

                <div className="erp-card">
                    <div className="erp-kpi-label">
                        <span>Net Bank Cash Flow</span>
                        <span className="tabular-nums">In / Out</span>
                    </div>
                    <div className="erp-kpi-value" style={{ color: (kpis.netCashFlow || 0) >= 0 ? 'var(--erp-success)' : 'var(--erp-danger)' }}>
                        {fmtETB(kpis.netCashFlow)}
                    </div>
                    <div className="erp-kpi-meta tabular-nums">
                        <span>In: {fmtShortETB(kpis.cashIn)} • Out: {fmtShortETB(kpis.cashOut)}</span>
                        {renderDelta(kpis.netCashFlowDeltaPct)}
                    </div>
                </div>

                <div className="erp-card">
                    <div className="erp-kpi-label">
                        <span>Inventory Valuation</span>
                        <span className="tabular-nums">{kpis.totalSkus || 0} SKUs</span>
                    </div>
                    <div className="erp-kpi-value">{fmtETB(kpis.inventoryRetailValue)}</div>
                    <div className="erp-kpi-meta tabular-nums">
                        <span>Cost: {fmtShortETB(kpis.inventoryCostValue)}</span>
                        <span style={{ color: 'var(--erp-success)', fontWeight: 600 }}>Margin: +{fmtShortETB(kpis.unrealizedMargin)}</span>
                    </div>
                </div>
            </div>

            {/* Row 2: 4-Column Clickable Summary Strip */}
            <div className="erp-grid-4">
                <div className="erp-card erp-strip-card" onClick={() => openReportTab('ar_ap_aging')}>
                    <div className="erp-kpi-label">
                        <span>Open Accounts Receivable</span>
                        <ChevronRight size={14} />
                    </div>
                    <div className="erp-kpi-value" style={{ fontSize: 18 }}>{fmtETB(strip.openAR)}</div>
                    <div className="erp-kpi-meta tabular-nums">
                        <span>{strip.openARCount || 0} open credits</span>
                        <span style={{ color: (strip.overdue60AR || 0) > 0 ? 'var(--erp-danger)' : 'var(--erp-muted)', fontWeight: 600 }}>
                            60+d: {fmtShortETB(strip.overdue60AR)}
                        </span>
                    </div>
                </div>

                <div className="erp-card erp-strip-card" onClick={() => openReportTab('ar_ap_aging')}>
                    <div className="erp-kpi-label">
                        <span>Open Accounts Payable</span>
                        <ChevronRight size={14} />
                    </div>
                    <div className="erp-kpi-value" style={{ fontSize: 18 }}>{fmtETB(strip.openAP)}</div>
                    <div className="erp-kpi-meta tabular-nums">
                        <span>{strip.openAPCount || 0} vendor bills</span>
                        <span>60+d: {fmtShortETB(strip.overdue60AP)}</span>
                    </div>
                </div>

                <div className="erp-card erp-strip-card" onClick={() => openReportTab('purchases')}>
                    <div className="erp-kpi-label">
                        <span>Purchasing Spend</span>
                        <ChevronRight size={14} />
                    </div>
                    <div className="erp-kpi-value" style={{ fontSize: 18 }}>{fmtETB(strip.purchasingSpend)}</div>
                    <div className="erp-kpi-meta tabular-nums">
                        <span>{strip.poCount || 0} purchase orders</span>
                        <span>View procurement</span>
                    </div>
                </div>

                <div className="erp-card erp-strip-card" onClick={() => openReportTab('conversion')}>
                    <div className="erp-kpi-label">
                        <span>Proforma Conversion</span>
                        <ChevronRight size={14} />
                    </div>
                    <div className="erp-kpi-value" style={{ fontSize: 18 }}>{strip.proformaConversionRate || 0}%</div>
                    <div className="erp-kpi-meta tabular-nums">
                        <span>{strip.convertedQuotes || 0} / {strip.totalQuotes || 0} converted</span>
                        <span>View pipeline</span>
                    </div>
                </div>
            </div>

            {/* Row 3: 8/4 Split — ComposedChart + Operational Alerts */}
            <div className="erp-grid-8-4">
                <div className="erp-card">
                    <div className="erp-card-header">
                        <div>
                            <h3 className="erp-card-title">Sales, Purchases &amp; Gross Profit Trend</h3>
                            <span className="erp-card-sub">Period financial trajectory (ETB)</span>
                        </div>
                        <div className="d-flex gap-2 no-print">
                            <div className="erp-preset-group">
                                <button type="button" className={`erp-preset-btn ${granularity === 'daily' ? 'active' : ''}`} onClick={() => setGranularity('daily')}>Daily</button>
                                <button type="button" className={`erp-preset-btn ${granularity === 'weekly' ? 'active' : ''}`} onClick={() => setGranularity('weekly')}>Weekly</button>
                            </div>
                            <div className="erp-preset-group">
                                <button type="button" className={`erp-preset-btn ${seriesMode === 'all' ? 'active' : ''}`} onClick={() => setSeriesMode('all')}>All Series</button>
                                <button type="button" className={`erp-preset-btn ${seriesMode === 'sales_profit' ? 'active' : ''}`} onClick={() => setSeriesMode('sales_profit')}>Sales vs Profit</button>
                            </div>
                        </div>
                    </div>

                    <div style={{ width: '100%', height: 290 }}>
                        <ResponsiveContainer>
                            <ComposedChart data={trendSeries.length ? trendSeries : [{ label: 'No Data', sales: 0, purchases: 0, profit: 0 }]}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--erp-border)" />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--erp-muted)' }} />
                                <YAxis tick={{ fontSize: 11, fill: 'var(--erp-muted)' }} tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)} />
                                <Tooltip
                                    formatter={(val) => fmtETB(val)}
                                    contentStyle={{ background: 'var(--erp-card)', border: '1px solid var(--erp-border)', borderRadius: 6, fontSize: 12 }}
                                />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Area type="monotone" dataKey="sales" name="Net Sales" fill="rgba(98, 201, 213, 0.22)" stroke="#62c9d5" strokeWidth={2} />
                                {seriesMode === 'all' && <Bar dataKey="purchases" name="Purchases" fill="#64748b" barSize={16} radius={[3, 3, 0, 0]} />}
                                <Line type="monotone" dataKey="profit" name="Gross Profit" stroke="#28a745" strokeWidth={2.2} dot={false} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="erp-card">
                    <div className="erp-card-header">
                        <div>
                            <h3 className="erp-card-title">Operational Alerts</h3>
                            <span className="erp-card-sub">Click any alert to open report</span>
                        </div>
                    </div>

                    <div className="erp-alert-row" onClick={() => openReportTab('reorder_dead_stock')}>
                        <div className="d-flex align-items-center gap-2">
                            <PackageX size={16} color="var(--erp-danger)" />
                            <div>
                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>Out of Stock (Physical)</div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>On-hand = 0 SKUs</div>
                            </div>
                        </div>
                        <strong className="tabular-nums" style={{ fontSize: 16, color: (alerts.outOfStockCount || 0) > 0 ? 'var(--erp-danger)' : 'var(--erp-success)' }}>
                            {alerts.outOfStockCount || 0}
                        </strong>
                    </div>

                    <div className="erp-alert-row" onClick={() => openReportTab('reorder_dead_stock')}>
                        <div className="d-flex align-items-center gap-2">
                            <AlertTriangle size={16} color="var(--erp-warning)" />
                            <div>
                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>Below Reorder Threshold</div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>At or below item alert qty</div>
                            </div>
                        </div>
                        <strong className="tabular-nums" style={{ fontSize: 16, color: (alerts.belowReorderCount || 0) > 0 ? 'var(--erp-warning)' : 'var(--erp-success)' }}>
                            {alerts.belowReorderCount || 0}
                        </strong>
                    </div>

                    <div className="erp-alert-row" onClick={() => openReportTab('ar_ap_aging')}>
                        <div className="d-flex align-items-center gap-2">
                            <Clock size={16} color="var(--erp-danger)" />
                            <div>
                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>Overdue AR (60+ Days)</div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }} className="tabular-nums">{fmtShortETB(alerts.overdue60ARAmount)}</div>
                            </div>
                        </div>
                        <strong className="tabular-nums" style={{ fontSize: 16, color: (alerts.overdue60ARCount || 0) > 0 ? 'var(--erp-danger)' : 'var(--erp-success)' }}>
                            {alerts.overdue60ARCount || 0}
                        </strong>
                    </div>

                    <div className="erp-alert-row" onClick={() => navigate('/deliveries')}>
                        <div className="d-flex align-items-center gap-2">
                            <Truck size={16} color="var(--erp-warning)" />
                            <div>
                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>Pending / Partial Deliveries</div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }}>Awaiting dispatch completion</div>
                            </div>
                        </div>
                        <strong className="tabular-nums" style={{ fontSize: 16, color: (alerts.pendingDeliveriesCount || 0) > 0 ? 'var(--erp-warning)' : 'var(--erp-success)' }}>
                            {alerts.pendingDeliveriesCount || 0}
                        </strong>
                    </div>

                    <div className="erp-alert-row" onClick={() => openReportTab('reorder_dead_stock')}>
                        <div className="d-flex align-items-center gap-2">
                            <Archive size={16} color="var(--erp-muted)" />
                            <div>
                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>Dead Stock (60+d No Sales)</div>
                                <div style={{ fontSize: 11, color: 'var(--erp-muted)' }} className="tabular-nums">Capital: {fmtShortETB(alerts.deadStockCapital)}</div>
                            </div>
                        </div>
                        <strong className="tabular-nums" style={{ fontSize: 16 }}>{alerts.deadStockCount || 0}</strong>
                    </div>
                </div>
            </div>

            {/* Row 4 (NO Warehouse Stock Chart): 2-Column DataTables — Top Buyers & Category Margin */}
            <div className="erp-grid-2">
                <div className="erp-card">
                    <div className="erp-card-header">
                        <div>
                            <h3 className="erp-card-title">Top Buyers &amp; Margin Contribution</h3>
                            <span className="erp-card-sub">Click a customer row to inspect invoices &amp; credits</span>
                        </div>
                    </div>
                    <DataTableWrapper
                        id="dash-top-buyers"
                        dataKey={`buyers-${fromDate}-${toDate}-${topBuyers.length}`}
                        pageLength={6}
                        order={[[3, 'desc']]}
                        exportTitle="Top_Buyers_Margin"
                        bare
                    >
                        <thead>
                            <tr>
                                <th>Customer</th>
                                <th className="text-end">Invoices</th>
                                <th className="text-end">Units</th>
                                <th className="text-end">Total Spend</th>
                                <th className="text-end">Est. Profit</th>
                                <th className="text-end">Margin %</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {topBuyers.map((b, i) => (
                                <tr
                                    key={`${b.customerId}-${i}`}
                                    style={{ cursor: b.customerId !== 'WALK-IN' ? 'pointer' : 'default' }}
                                    onClick={() => b.customerId !== 'WALK-IN' && setDrillTarget({ type: 'customer', id: b.customerId, label: b.customerName })}
                                >
                                    <td><strong>{b.customerName}</strong></td>
                                    <td className="text-end">{b.invoiceCount}</td>
                                    <td className="text-end">{Number(b.totalUnits).toLocaleString()}</td>
                                    <td className="text-end">{fmtETB(b.totalSpend)}</td>
                                    <td className="text-end" style={{ color: b.estProfit >= 0 ? 'var(--erp-success)' : 'var(--erp-danger)' }}>{fmtETB(b.estProfit)}</td>
                                    <td className="text-end">{b.marginPct}%</td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                </div>

                <div className="erp-card">
                    <div className="erp-card-header">
                        <div>
                            <h3 className="erp-card-title">Category Revenue &amp; Gross Margin</h3>
                            <span className="erp-card-sub">Sales performance by product category</span>
                        </div>
                    </div>
                    <DataTableWrapper
                        id="dash-cat-margin"
                        dataKey={`cat-${fromDate}-${toDate}-${categoryMargins.length}`}
                        pageLength={6}
                        order={[[2, 'desc']]}
                        exportTitle="Category_Revenue_Margin"
                        bare
                    >
                        <thead>
                            <tr>
                                <th>Category</th>
                                <th className="text-end">Units</th>
                                <th className="text-end">Revenue</th>
                                <th className="text-end">COGS</th>
                                <th className="text-end">Gross Profit</th>
                                <th className="text-end">Margin %</th>
                            </tr>
                        </thead>
                        <tbody className="tabular-nums">
                            {categoryMargins.map((c, i) => (
                                <tr key={`${c.categoryId}-${i}`}>
                                    <td><strong>{c.categoryName}</strong></td>
                                    <td className="text-end">{Number(c.unitsSold).toLocaleString()}</td>
                                    <td className="text-end">{fmtETB(c.revenue)}</td>
                                    <td className="text-end">{fmtETB(c.cogs)}</td>
                                    <td className="text-end" style={{ color: c.grossProfit >= 0 ? 'var(--erp-success)' : 'var(--erp-danger)' }}>{fmtETB(c.grossProfit)}</td>
                                    <td className="text-end">{c.marginPct}%</td>
                                </tr>
                            ))}
                        </tbody>
                    </DataTableWrapper>
                </div>
            </div>

            {/* Row 5: Full-Width DataTable — Recent Activity */}
            <div className="erp-card">
                <div className="erp-card-header">
                    <div>
                        <h3 className="erp-card-title">Recent Activity</h3>
                        <span className="erp-card-sub">Latest sales, purchases, and deliveries across the workspace</span>
                    </div>
                </div>
                <DataTableWrapper
                    id="dash-recent-activity"
                    dataKey={`act-${recentActivity.length}-${lastUpdated}`}
                    pageLength={8}
                    order={[]}
                    exportTitle="Recent_Activity"
                    bare
                >
                    <thead>
                        <tr>
                            <th>Type</th>
                            <th>Reference</th>
                            <th>Counterparty / Status</th>
                            <th className="text-end">Amount</th>
                            <th>Date</th>
                        </tr>
                    </thead>
                    <tbody className="tabular-nums">
                        {recentActivity.map((a) => (
                            <tr key={a.id}>
                                <td><strong>{a.type}</strong></td>
                                <td>{a.refId}</td>
                                <td>{a.party}</td>
                                <td className="text-end">{a.amount ? fmtETB(a.amount) : '—'}</td>
                                <td>{fmtDate(a.date)}</td>
                            </tr>
                        ))}
                    </tbody>
                </DataTableWrapper>
            </div>

            <AnalyticsDrilldownDrawer
                target={drillTarget}
                onClose={() => setDrillTarget(null)}
                calendarMode={calendarMode}
            />
        </div>
    );
};

export default Dashboard;
