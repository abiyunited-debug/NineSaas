const db = require('../config/db');

async function safeQuery(sql, params = [], defaultRows = []) {
    try {
        const [rows] = await db.query(sql, params);
        return rows;
    } catch (err) {
        console.warn('[DASHBOARD QUERY WARN]', err.message);
        return defaultRows;
    }
}

exports.getDashboardData = async (req, res) => {
    try {
        // Accept optional date range query params; default to current month
        const { from, to } = req.query;

        // If no range provided, default to current month
        const now = new Date();
        const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
        const defaultTo   = now.toISOString().slice(0, 10);

        const startDate = from || defaultFrom;
        const endDate   = to   || defaultTo;

        // Today & yesterday for KPI comparison (always fixed)
        const todayStr     = now.toISOString().slice(0, 10);
        const yesterday    = new Date(now); yesterday.setDate(now.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().slice(0, 10);

        // ── 1. Daily Sales (today vs yesterday for trend badge) ──────────────
        const [todaySales]     = await safeQuery(`SELECT COALESCE(SUM(TotalPrice),0) as total FROM sales WHERE DATE(Date) = ?`, [todayStr], [{ total: 0 }]);
        const [yesterdaySales] = await safeQuery(`SELECT COALESCE(SUM(TotalPrice),0) as total FROM sales WHERE DATE(Date) = ?`, [yesterdayStr], [{ total: 0 }]);

        const todayTotal     = parseFloat(todaySales?.total || 0);
        const yesterdayTotal = parseFloat(yesterdaySales?.total || 0);
        let percentageChange = 0;
        if (yesterdayTotal > 0) {
            percentageChange = ((todayTotal - yesterdayTotal) / yesterdayTotal * 100).toFixed(1);
        } else if (todayTotal > 0) {
            percentageChange = 100;
        }

        // ── 2. Sales trend for selected range (daily points) ─────────────────
        const trendRows = await safeQuery(`
            SELECT DATE(Date) as day, SUM(TotalPrice) as value
            FROM sales
            WHERE DATE(Date) BETWEEN ? AND ?
            GROUP BY DATE(Date)
            ORDER BY day ASC
        `, [startDate, endDate], []);
        const salesTrend = trendRows.map(r => ({
            name: new Date(r.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            value: parseFloat(r.value)
        }));

        // ── 3. Total Sales in range ───────────────────────────────────────────
        const [rangeSales] = await safeQuery(`
            SELECT COALESCE(SUM(TotalPrice), 0) as total, COUNT(DISTINCT ID) as count
            FROM sales
            WHERE DATE(Date) BETWEEN ? AND ?
        `, [startDate, endDate], [{ total: 0, count: 0 }]);

        // ── 4. Top Selling Items in range ────────────────────────────────────
        const topItems = await safeQuery(`
            SELECT 
                i.id,
                i.description as name,
                c.name as category,
                SUM(si.Quantity) as qty,
                SUM(si.TotalPrice) as revenue
            FROM salesitem si
            JOIN sales s ON si.SalesID = s.ID
            JOIN items i ON si.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            WHERE DATE(s.Date) BETWEEN ? AND ?
            GROUP BY i.id, i.description, c.name
            ORDER BY revenue DESC
            LIMIT 8
        `, [startDate, endDate], []);

        // ── 5. Category Breakdown ─────────────────────────────────────────────
        const categoryBreakdown = await safeQuery(`
            SELECT 
                COALESCE(c.name, 'Uncategorized') as name,
                SUM(si.TotalPrice) as value,
                SUM(si.Quantity) as qty
            FROM salesitem si
            JOIN sales s ON si.SalesID = s.ID
            JOIN items i ON si.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            WHERE DATE(s.Date) BETWEEN ? AND ?
            GROUP BY c.id, c.name
            ORDER BY value DESC
            LIMIT 6
        `, [startDate, endDate], []);

        // ── 6. Top Customers in range ─────────────────────────────────────────
        const topCustomers = await safeQuery(`
            SELECT 
                COALESCE(c.name, 'Walk-in') as name,
                COUNT(s.ID) as orders,
                SUM(s.TotalPrice) as revenue
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            WHERE DATE(s.Date) BETWEEN ? AND ?
            GROUP BY s.CustomerId, c.name
            ORDER BY revenue DESC
            LIMIT 6
        `, [startDate, endDate], []);

        // ── 7. Purchasing Overview in range ───────────────────────────────────
        const [purchaseStats] = await safeQuery(`
            SELECT 
                COALESCE(SUM(TotalPrice), 0) as totalValue,
                COUNT(*) as totalPOs
            FROM purchase
            WHERE DATE(Date) BETWEEN ? AND ?
        `, [startDate, endDate], [{ totalValue: 0, totalPOs: 0 }]);

        const purchaseTrend = await safeQuery(`
            SELECT DATE(Date) as day, SUM(TotalPrice) as value
            FROM purchase
            WHERE DATE(Date) BETWEEN ? AND ?
            GROUP BY DATE(Date)
            ORDER BY day ASC
        `, [startDate, endDate], []);

        // ── 8. Inventory Health ───────────────────────────────────────────────
        const [lowStock]   = await safeQuery(`SELECT COUNT(*) as cnt FROM quantities WHERE available > 0 AND available < 5`, [], [{ cnt: 0 }]);
        const [outOfStock] = await safeQuery(`SELECT COUNT(*) as cnt FROM quantities WHERE onHand <= 0`, [], [{ cnt: 0 }]);

        // ── 9. Stock-to-Sales Ratio ───────────────────────────────────────────
        const stockRatioItems = await safeQuery(`
            SELECT 
                i.description as name,
                q.onHand as stock,
                COALESCE(SUM(si.Quantity), 0) as sales
            FROM quantities q
            JOIN items i ON q.itemsId = i.id
            LEFT JOIN salesitem si ON si.ItemId = i.id 
                AND si.SalesID IN (SELECT ID FROM sales WHERE DATE(Date) BETWEEN ? AND ?)
            GROUP BY i.id, i.description, q.onHand
            ORDER BY q.onHand DESC
            LIMIT 5
        `, [startDate, endDate], []);

        // ── 10. Supplier Performance ──────────────────────────────────────────
        const suppliers = await safeQuery(`
            SELECT 
                v.id, v.name,
                COUNT(p.ID) as orderCount,
                SUM(p.TotalPrice) as totalSpent
            FROM vendors v
            LEFT JOIN purchase p ON p.VendorId = v.id
            GROUP BY v.id, v.name
            ORDER BY totalSpent DESC
            LIMIT 5
        `, [], []);

        // ── 11. Recent Activity Feed ──────────────────────────────────────────
        const recentSales = await safeQuery(`
            SELECT s.ID, s.Date, c.name as customerName, s.TotalPrice
            FROM sales s LEFT JOIN customers c ON s.CustomerId = c.id
            ORDER BY s.Date DESC LIMIT 3
        `, [], []);
        const recentPurchases = await safeQuery(`
            SELECT p.ID, p.Date, v.name as vendorName, p.TotalPrice
            FROM purchase p LEFT JOIN vendors v ON p.VendorId = v.id
            ORDER BY p.Date DESC LIMIT 2
        `, [], []);
        const recentDeliveries = await safeQuery(`
            SELECT d.ID, d.Date, d.Status, sld.SalesId, d.Type
            FROM delivery d
            LEFT JOIN salelinkeddelivery sld ON d.ID = sld.DeliveryId
            ORDER BY d.Date DESC LIMIT 2
        `, [], []);

        const activityRaw = [
            ...recentSales.map(r => ({ date: new Date(r.Date), text: `Sale ${r.ID} — ${r.customerName || 'Walk-in'} | ETB ${parseFloat(r.TotalPrice).toLocaleString()}`, iconType: 'sale' })),
            ...recentPurchases.map(r => ({ date: new Date(r.Date), text: `Purchase ${r.ID} from ${r.vendorName || 'Unknown'} | ETB ${parseFloat(r.TotalPrice).toLocaleString()}`, iconType: 'po' })),
            ...recentDeliveries.map(r => ({ 
                date: new Date(r.Date), 
                text: r.Type === 'Standalone' ? `Standalone Delivery ${r.ID} (${r.Status})` : `Delivery ${r.ID} (${r.Status}) for Sale ${r.SalesId}`, 
                iconType: 'item' 
            }))
        ];
        activityRaw.sort((a, b) => b.date - a.date);
        const recentActivity = activityRaw.slice(0, 5).map((r, idx) => ({
            id: idx + 1, text: r.text, time: timeAgo(r.date), iconType: r.iconType
        }));

        // ── 12. Pending Deliveries ────────────────────────────────────────────
        const [pendingDeliveries] = await safeQuery(`SELECT COUNT(*) as cnt FROM delivery WHERE Status != 'Full Delivery'`, [], [{ cnt: 0 }]);

        // ── Safe fallbacks for metric summaries ───────────────────────────────
        const safeRangeSales = rangeSales || { total: 0, count: 0 };
        const safePurchaseStats = purchaseStats || { totalValue: 0, totalPOs: 0 };
        const safeLowStock = lowStock?.cnt || 0;
        const safeOutOfStock = outOfStock?.cnt || 0;
        const safePendingDeliveries = pendingDeliveries?.cnt || 0;

        // ── Build Response ────────────────────────────────────────────────────
        const COLORS = ['#62c9d5', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#3b82f6'];

        res.json({
            period: { from: startDate, to: endDate },
            dailySales: {
                total: `ETB ${todayTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                percentage: `${percentageChange >= 0 ? '+' : ''}${percentageChange}%`,
                trendData: salesTrend.length ? salesTrend : [{ name: 'No Data', value: 0 }]
            },
            rangeSales: {
                total: `ETB ${parseFloat(safeRangeSales.total || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                count: safeRangeSales.count || 0
            },
            topSellingItems: (topItems || []).map(i => ({
                id: i.id,
                name: i.name,
                category: i.category || 'Uncategorized',
                qty: Math.round(i.qty || 0),
                revenue: `ETB ${parseFloat(i.revenue || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                revenueRaw: parseFloat(i.revenue || 0)
            })),
            categoryBreakdown: (categoryBreakdown || []).map((c, idx) => ({
                name: c.name,
                value: parseFloat(c.value || 0),
                qty: parseFloat(c.qty || 0),
                fill: COLORS[idx % COLORS.length]
            })),
            topCustomers: (topCustomers || []).map((c, idx) => ({
                name: c.name,
                orders: c.orders || 0,
                revenue: parseFloat(c.revenue || 0),
                revenueLabel: `ETB ${parseFloat(c.revenue || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                fill: COLORS[idx % COLORS.length]
            })),
            purchasingOverview: {
                totalValue: `ETB ${parseFloat(safePurchaseStats.totalValue || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                newPOs: safePurchaseStats.totalPOs || 0,
                avgLeadTime: '—',
                trendData: (purchaseTrend || []).map((r, i) => ({ 
                    name: new Date(r.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                    value: parseFloat(r.value || 0) 
                }))
            },
            inventoryHealth: { lowStockAlerts: safeLowStock, outOfStockItems: safeOutOfStock },
            stockToSalesRatio: (stockRatioItems || []).map(r => ({
                name: (r.name || '').length > 14 ? (r.name || '').substring(0, 14) + '…' : (r.name || ''),
                stock: parseFloat(r.stock || 0),
                sales: parseFloat(r.sales || 0)
            })),
            supplierWidgets: {
                summaryText: `${(suppliers || []).length} Active Vendors`,
                progressText: `Total this period: ETB ${parseFloat(safePurchaseStats.totalValue || 0).toLocaleString()}`,
                progressValue: Math.min(100, Math.round(((safePurchaseStats.totalPOs || 0) / 20) * 100))
            },
            recentActivity,
            supplierPerformance: (suppliers || []).map((s, idx) => ({
                id: s.id,
                name: s.name,
                leadTime: `${s.orderCount || 0} orders`,
                accuracy: `ETB ${parseFloat(s.totalSpent || 0).toLocaleString()}`,
                status: idx < 2 ? 'good' : 'warning'
            })),
            pendingDeliveries: safePendingDeliveries
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

function timeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}
