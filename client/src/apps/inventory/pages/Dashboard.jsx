import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import {
    TrendingUp, TrendingDown, AlertTriangle, ShoppingCart, ShoppingBag,
    Package, Truck, Activity, Box, RefreshCw, Calendar, Users, Tag
} from 'lucide-react';
import {
    LineChart, Line, XAxis, Tooltip, ResponsiveContainer, YAxis,
    BarChart, Bar, CartesianGrid, AreaChart, Area,
    PieChart, Pie, Cell, Legend
} from 'recharts';
import API_URL from '../config';
import { useLanguage } from '../../../context/LanguageContext';

// ─── Helpers ────────────────────────────────────────────────────────────────
const fmt = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtE = n => `ETB ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ─── Preset date ranges ──────────────────────────────────────────────────────
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10); };
const yearStart = () => { const d = new Date(); return new Date(d.getFullYear(), 0, 1).toISOString().slice(0, 10); };

const PRESETS = [
    { label: 'Today', from: () => today(), to: () => today() },
    { label: 'Last 7 Days', from: () => daysAgo(6), to: () => today() },
    { label: 'This Month', from: () => monthStart(), to: () => today() },
    { label: 'Last 30 Days', from: () => daysAgo(29), to: () => today() },
    { label: 'This Year', from: () => yearStart(), to: () => today() },
    { label: 'Custom', from: null, to: null },
];

// ─── KPI Card ────────────────────────────────────────────────────────────────
const KpiCard = ({ icon: Icon, label, value, sub, color, trend }) => {
    const trendUp = parseFloat(trend) >= 0;
    return (
        <div style={{
            background: '#fff', border: '1px solid #e8e8e8', borderRadius: '16px',
            padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '10px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.04)', position: 'relative', overflow: 'hidden',
            transition: 'box-shadow 0.2s, transform 0.2s'
        }}
            onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 8px 28px rgba(0,0,0,0.1)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
            onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 2px 12px rgba(0,0,0,0.04)'; e.currentTarget.style.transform = 'translateY(0)'; }}
        >
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: color, borderRadius: '16px 0 0 16px' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</div>
                    <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#1e293b', lineHeight: 1.15, marginTop: '4px' }}>{value}</div>
                </div>
                <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={21} style={{ color }} />
                </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                {trend !== undefined && (
                    <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: '3px',
                        background: trendUp ? '#dcfce7' : '#fee2e2',
                        color: trendUp ? '#16a34a' : '#dc2626',
                        borderRadius: '20px', padding: '2px 9px', fontWeight: 700, fontSize: '11px'
                    }}>
                        {trendUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                        {trend}
                    </span>
                )}
                {sub && <span style={{ color: '#94a3b8', fontSize: '11.5px' }}>{sub}</span>}
            </div>
        </div>
    );
};

// ─── Panel wrapper ────────────────────────────────────────────────────────────
const Panel = ({ children, style = {} }) => (
    <div style={{
        background: '#fff', border: '1px solid #e8e8e8', borderRadius: '16px',
        padding: '22px', boxShadow: '0 2px 12px rgba(0,0,0,0.04)', ...style
    }}>
        {children}
    </div>
);

// ─── Section Header ───────────────────────────────────────────────────────────
const SH = ({ title, subtitle }) => (
    <div style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b' }}>{title}</div>
        {subtitle && <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>{subtitle}</div>}
    </div>
);

// ─── Custom Donut label ───────────────────────────────────────────────────────
const DonutLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
    if (percent < 0.06) return null;
    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.6;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    return (
        <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" style={{ fontSize: '11px', fontWeight: 700 }}>
            {`${(percent * 100).toFixed(0)}%`}
        </text>
    );
};

// ─── Activity icon map ────────────────────────────────────────────────────────
const activityMeta = {
    po: { icon: ShoppingBag, bg: '#f0f4ff', color: '#4f46e5' },
    sale: { icon: ShoppingCart, bg: '#f0fdf4', color: '#16a34a' },
    item: { icon: Truck, bg: '#fef9ec', color: '#d97706' },
};

// ─── Main Dashboard ───────────────────────────────────────────────────────────
const Dashboard = () => {
    const { t } = useLanguage();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [preset, setPreset] = useState(2); // Default: This Month
    const [customFrom, setCustomFrom] = useState(daysAgo(29));
    const [customTo, setCustomTo] = useState(today());
    const [now, setNow] = useState(new Date());

    const getRange = useCallback(() => {
        const p = PRESETS[preset];
        if (p.from) return { from: p.from(), to: p.to() };
        return { from: customFrom, to: customTo };
    }, [preset, customFrom, customTo]);

    const fetchData = useCallback(async (showRefresh = false) => {
        if (showRefresh) setRefreshing(true);
        const { from, to } = getRange();
        try {
            const res = await axios.get(`${API_URL}/dashboard`, { params: { from, to } });
            // Guard: ensure response is valid JSON object with required dashboard properties
            if (res.data && typeof res.data === 'object' && res.data.rangeSales && res.data.dailySales) {
                setData(res.data);
                setError(null);
            } else if (res.data && res.data.message) {
                setError(res.data.message);
                setData(null);
            } else {
                setError('Invalid or incomplete data received from backend API.');
                setData(null);
            }
            setNow(new Date());
        } catch (err) {
            console.error('Failed to fetch dashboard data', err);
            const msg = err.response?.data?.message || err.message || 'Unable to connect to backend API';
            setError(msg);
            setData(null);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [getRange]);

    useEffect(() => { fetchData(); }, [fetchData]);

    if (loading) return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '70vh', gap: '14px', color: '#94a3b8' }}>
            <div style={{ width: '38px', height: '38px', border: '3px solid #e2e8f0', borderTopColor: '#62c9d5', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
            <span style={{ fontSize: '13px' }}>Loading dashboard…</span>
        </div>
    );

    if (!data || error) return (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: '#ef4444' }}>
            <AlertTriangle size={38} style={{ marginBottom: '12px' }} />
            <div style={{ fontSize: '16px', fontWeight: 700, marginBottom: '6px' }}>Dashboard Data Unavailable</div>
            <div style={{ fontSize: '13px', color: '#64748b', maxWidth: '420px', margin: '0 auto 18px auto' }}>
                {error || 'Failed to load dashboard data. Please verify that the backend server is running on port 5008.'}
            </div>
            <button onClick={() => { setLoading(true); fetchData(true); }}
                style={{ padding: '8px 18px', borderRadius: '8px', background: '#0891b2', color: '#fff', border: 'none', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                Retry Connection
            </button>
        </div>
    );

    const isCustom = preset === PRESETS.length - 1;
    const { from: rangeFrom, to: rangeTo } = getRange();

    return (
        <div style={{ padding: '20px 24px', maxWidth: '1800px', margin: '0 auto' }}>

            {/* ── Page Header ──────────────────────────── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                    <h1 style={{ fontSize: '21px', fontWeight: 800, color: '#1e293b', margin: 0 }}>{t('dashboard.title', 'Dashboard')}</h1>
                    <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '3px' }}>
                        {t('dashboard.lastUpdated', 'Last updated')}: {now.toLocaleTimeString()} &nbsp;·&nbsp; {t('dashboard.showing', 'Showing')}: {rangeFrom} → {rangeTo}
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button onClick={() => fetchData(true)} disabled={refreshing}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#fff', color: '#475569', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
                        <RefreshCw size={13} style={{ animation: refreshing ? 'spin 0.7s linear infinite' : 'none' }} />
                        {t('Refresh', 'Refresh')}
                    </button>
                </div>
            </div>

            {/* ── Period Selector ───────────────────────── */}
            <Panel style={{ marginBottom: '18px', padding: '14px 18px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <Calendar size={15} style={{ color: '#62c9d5', flexShrink: 0 }} />
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{t('dashboard.period', 'Period')}:</span>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {PRESETS.map((p, i) => (
                            <button key={p.label} onClick={() => setPreset(i)}
                                style={{
                                    padding: '5px 13px', borderRadius: '8px', border: '1px solid',
                                    borderColor: preset === i ? '#62c9d5' : '#e2e8f0',
                                    background: preset === i ? '#62c9d518' : '#fff',
                                    color: preset === i ? '#0891b2' : '#64748b',
                                    fontSize: '12px', fontWeight: preset === i ? 700 : 500, cursor: 'pointer',
                                    transition: 'all 0.15s'
                                }}>
                                {t(p.label, p.label)}
                            </button>
                        ))}
                    </div>
                    {isCustom && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)}
                                style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px', color: '#374151' }} />
                            <span style={{ color: '#94a3b8', fontSize: '12px' }}>→</span>
                            <input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)}
                                style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px', color: '#374151' }} />
                            <button onClick={() => fetchData()} style={{ padding: '5px 14px', borderRadius: '8px', background: '#62c9d5', color: '#fff', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>{t('dashboard.apply', 'Apply')}</button>
                        </div>
                    )}
                </div>
            </Panel>

            {/* ── KPI Row ───────────────────────────────── */}
            <div className="dashboard-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                <KpiCard icon={ShoppingCart} label={t('dashboard.periodSales', 'Period Sales')} value={data?.rangeSales?.total ?? 'ETB 0.00'} sub={`${data?.rangeSales?.count ?? 0} invoices`} color="#62c9d5" />
                <KpiCard icon={ShoppingCart} label={t('dashboard.todaysSales', "Today's Sales")} value={data?.dailySales?.total ?? 'ETB 0.00'} trend={data?.dailySales?.percentage ?? '+0%'} sub={t('dashboard.vsYesterday', 'vs yesterday')} color="#3b82f6" />
                <KpiCard icon={ShoppingBag} label={t('dashboard.purchases', 'Purchases')} value={data?.purchasingOverview?.totalValue ?? 'ETB 0.00'} sub={`${data?.purchasingOverview?.newPOs ?? 0} POs`} color="#8b5cf6" />
                <KpiCard icon={Truck} label={t('dashboard.pendingDeliveries', 'Pending Deliveries')} value={data?.pendingDeliveries ?? 0} sub={t('dashboard.awaitingDispatch', 'awaiting dispatch')} color={(data?.pendingDeliveries ?? 0) > 0 ? '#f59e0b' : '#10b981'} />
                <KpiCard icon={AlertTriangle} label={t('dashboard.lowStockAlerts', 'Low Stock Alerts')} value={data?.inventoryHealth?.lowStockAlerts ?? 0} sub="available < 5" color={(data?.inventoryHealth?.lowStockAlerts ?? 0) > 0 ? '#f59e0b' : '#10b981'} />
                <KpiCard icon={Package} label={t('dashboard.outOfStock', 'Out of Stock')} value={data?.inventoryHealth?.outOfStockItems ?? 0} sub="on-hand = 0" color={(data?.inventoryHealth?.outOfStockItems ?? 0) > 0 ? '#ef4444' : '#10b981'} />
            </div>

            {/* ── Row 2: Sales Trend Line Chart ─────────── */}
            <Panel style={{ marginBottom: '18px' }}>
                <SH title={t('dashboard.salesTrend', 'Sales Revenue Trend')} subtitle={`${t('dashboard.dailyBreakdown', 'Daily breakdown')} — ${rangeFrom} to ${rangeTo}`} />
                <div style={{ height: '220px' }}>
                    {(data?.dailySales?.trendData || []).length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data?.dailySales?.trendData || []} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#62c9d5" stopOpacity={0.25} />
                                        <stop offset="95%" stopColor="#62c9d5" stopOpacity={0.01} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                                <Tooltip
                                    contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '10px', fontSize: '12px', color: '#fff' }}
                                    formatter={v => [fmtE(v), 'Revenue']}
                                />
                                <Area type="monotone" dataKey="value" stroke="#62c9d5" strokeWidth={2.5} fill="url(#salesGrad)" dot={{ r: 3, fill: '#62c9d5', strokeWidth: 0 }} activeDot={{ r: 5 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    ) : (
                        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '13px' }}>
                            No sales data for this period.
                        </div>
                    )}
                </div>
            </Panel>

            {/* ── Row 3: Category Donut + Top Items ──────── */}
            <div className="dashboard-row-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '16px', marginBottom: '18px' }}>
                {/* Category Donut */}
                <Panel>
                    <SH title={t('dashboard.salesByCategory', 'Sales by Category')} subtitle={t('dashboard.revenueBreakdown', 'Revenue breakdown')} />
                    {(data?.categoryBreakdown || []).length > 0 ? (
                        <div style={{ height: '240px' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={data?.categoryBreakdown || []} cx="50%" cy="50%"
                                        innerRadius={60} outerRadius={90}
                                        dataKey="value" labelLine={false} label={DonutLabel}
                                    >
                                        {(data?.categoryBreakdown || []).map((entry, idx) => (
                                            <Cell key={idx} fill={entry.fill} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '10px', fontSize: '12px', color: '#fff' }}
                                        formatter={v => [fmtE(v), 'Revenue']}
                                    />
                                    <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <div style={{ padding: '40px', textAlign: 'center', color: '#cbd5e1', fontSize: '13px' }}>No category data for this period.</div>
                    )}
                </Panel>

                {/* Top Selling Items */}
                <Panel>
                    <SH title={t('dashboard.topSellingItems', 'Top Selling Items')} subtitle={`${t('dashboard.byRevenue', 'By revenue')} — ${rangeFrom} to ${rangeTo}`} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', maxHeight: '260px', overflowY: 'auto' }}>
                        {(data?.topSellingItems || []).length > 0 ? (data.topSellingItems || []).map((item, idx) => {
                            const maxRev = (data.topSellingItems[0]?.revenueRaw) || 1;
                            const pct = Math.round(((item.revenueRaw || 0) / maxRev) * 100);
                            return (
                                <div key={item.id || idx} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '9px 12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                                    <div style={{
                                        width: '28px', height: '28px', borderRadius: '8px', flexShrink: 0,
                                        background: `hsl(${(idx * 47) % 360}, 65%, 92%)`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        color: `hsl(${(idx * 47) % 360}, 55%, 40%)`, fontSize: '12px', fontWeight: 800
                                    }}>
                                        {idx + 1}
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: 600, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</div>
                                        <div style={{ height: '4px', background: '#e2e8f0', borderRadius: '4px', marginTop: '5px', overflow: 'hidden' }}>
                                            <div style={{ height: '100%', width: `${pct}%`, background: `hsl(${(idx * 47) % 360}, 60%, 55%)`, borderRadius: '4px', transition: 'width 0.6s ease' }} />
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b' }}>{item.revenue}</div>
                                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>qty: {item.qty}</div>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div style={{ padding: '32px', textAlign: 'center', color: '#cbd5e1' }}>
                                <Box size={28} style={{ marginBottom: '8px', opacity: 0.5 }} />
                                <div style={{ fontSize: '13px' }}>No sales in this period.</div>
                            </div>
                        )}
                    </div>
                </Panel>
            </div>

            {/* ── Row 4: Top Customers + Vendor Perf + Activity ── */}
            <div className="dashboard-row-3col" style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr 1fr', gap: '16px', marginBottom: '18px' }}>

                {/* Top Customers */}
                <Panel>
                    <SH title={t('dashboard.topCustomers', 'Top Customers')} subtitle={t('dashboard.byRevenueInPeriod', 'By revenue in period')} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {(data?.topCustomers || []).length > 0 ? (data.topCustomers || []).map((c, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '10px', background: '#f8fafc' }}>
                                <div style={{
                                    width: '32px', height: '32px', borderRadius: '10px', flexShrink: 0,
                                    background: c.fill + '25', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: c.fill, fontSize: '13px', fontWeight: 800
                                }}>
                                    <Users size={15} />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>{c.orders} order{c.orders !== 1 ? 's' : ''}</div>
                                </div>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', flexShrink: 0 }}>{c.revenueLabel}</div>
                            </div>
                        )) : (
                            <div style={{ padding: '28px', textAlign: 'center', color: '#cbd5e1', fontSize: '13px' }}>No customer data for this period.</div>
                        )}
                    </div>
                </Panel>

                {/* Vendor Performance */}
                <Panel>
                    <SH title={t('dashboard.vendorPerformance', 'Vendor Performance')} subtitle={t('dashboard.ordersSpending', 'Orders & spending')} />
                    <div>
                        <div style={{ display: 'flex', fontSize: '11px', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', padding: '0 4px 8px', borderBottom: '1px solid #f1f5f9', marginBottom: '4px' }}>
                            <span style={{ flex: 2 }}>Vendor</span>
                            <span style={{ flex: 1 }}>Orders</span>
                            <span style={{ flex: 1 }}>Total Spend</span>
                            <span style={{ width: '28px' }}></span>
                        </div>
                        {(data?.supplierPerformance || []).length > 0 ? (data.supplierPerformance || []).map((s, i) => (
                            <div key={s.id || i} style={{ display: 'flex', alignItems: 'center', padding: '9px 4px', borderBottom: '1px solid #f8fafc' }}>
                                <div style={{ flex: 2, display: 'flex', alignItems: 'center', gap: '9px', overflow: 'hidden' }}>
                                    <div style={{
                                        width: '28px', height: '28px', borderRadius: '8px', flexShrink: 0,
                                        background: `hsl(${(i * 61) % 360}, 60%, 92%)`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '11px', fontWeight: 700, color: `hsl(${(i * 61) % 360}, 50%, 40%)`
                                    }}>
                                        {s.name[0]?.toUpperCase()}
                                    </div>
                                    <span style={{ fontSize: '13px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                                </div>
                                <div style={{ flex: 1, fontSize: '13px', color: '#64748b' }}>{s.leadTime}</div>
                                <div style={{ flex: 1, fontSize: '12px', fontWeight: 700, color: '#1e293b' }}>{s.accuracy}</div>
                                <div style={{ width: '28px', display: 'flex', justifyContent: 'flex-end' }}>
                                    <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '50%', background: s.status === 'good' ? '#10b981' : '#f59e0b' }} />
                                </div>
                            </div>
                        )) : (
                            <div style={{ padding: '24px', textAlign: 'center', color: '#cbd5e1', fontSize: '13px' }}>No vendor data yet.</div>
                        )}
                    </div>
                </Panel>

                {/* Recent Activity */}
                <Panel>
                    <SH title={t('dashboard.recentActivity', 'Recent Activity')} subtitle={t('dashboard.liveFeed', 'Live transaction feed')} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {(data?.recentActivity || []).length > 0 ? (data.recentActivity || []).map((act, i) => {
                            const meta = activityMeta[act.iconType] || activityMeta.item;
                            const Icon = meta.icon;
                            return (
                                <div key={act.id || i} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                                    <div style={{ width: '32px', height: '32px', borderRadius: '9px', flexShrink: 0, background: meta.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Icon size={15} style={{ color: meta.color }} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '12.5px', color: '#1e293b', fontWeight: 500, lineHeight: '1.4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{act.text}</div>
                                        <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>{act.time}</div>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div style={{ padding: '24px', textAlign: 'center', color: '#cbd5e1', fontSize: '13px' }}>No recent activity.</div>
                        )}
                    </div>
                </Panel>
            </div>

            {/* ── Row 5: Stock vs Sales Bar Chart ─────────── */}
            <Panel>
                <SH title={t('dashboard.stockVsSales', 'Stock vs Sales')} subtitle={t('dashboard.stockVsSalesSub', 'Top items — on-hand vs sold in period')} />
                <div style={{ height: '220px' }}>
                    {(data?.stockToSalesRatio || []).length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data?.stockToSalesRatio || []} margin={{ top: 4, right: 10, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                                <Tooltip
                                    contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
                                    cursor={{ fill: 'rgba(98,201,213,0.06)' }}
                                    formatter={(v, n) => [fmt(v), n === 'stock' ? 'On Hand' : 'Sold']}
                                />
                                <Bar dataKey="stock" fill="#62c9d5" radius={[5, 5, 0, 0]} barSize={18} name="stock" />
                                <Bar dataKey="sales" fill="#8b5cf6" radius={[5, 5, 0, 0]} barSize={18} name="sales" />
                            </BarChart>
                        </ResponsiveContainer>
                    ) : (
                        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '13px' }}>
                            No stock/sales data available.
                        </div>
                    )}
                </div>
                <div style={{ display: 'flex', gap: '16px', marginTop: '10px' }}>
                    {[['#62c9d5', t('dashboard.onHand', 'On Hand')], ['#8b5cf6', t('dashboard.soldInPeriod', 'Sold in Period')]].map(([c, l]) => (
                        <div key={l} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#64748b' }}>
                            <div style={{ width: '10px', height: '10px', borderRadius: '3px', background: c }} />
                            {l}
                        </div>
                    ))}
                </div>
            </Panel>
        </div>
    );
};

export default Dashboard;
