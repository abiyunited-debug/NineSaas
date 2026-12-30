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

function getPreviousPeriod(startStr, endStr) {
    const start = new Date(`${startStr}T00:00:00Z`);
    const end = new Date(`${endStr}T00:00:00Z`);
    const spanDays = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1);
    const prevEnd = new Date(start.getTime() - 24 * 60 * 60 * 1000);
    const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 24 * 60 * 60 * 1000);
    return {
        prevStart: prevStart.toISOString().slice(0, 10),
        prevEnd: prevEnd.toISOString().slice(0, 10)
    };
}

function calcPctDelta(current, previous) {
    const c = parseFloat(current) || 0;
    const p = parseFloat(previous) || 0;
    if (p === 0) return c === 0 ? 0 : 100;
    return Number((((c - p) / Math.abs(p)) * 100).toFixed(1));
}

// Weighted average unit cost per item derived from purchaseitem history
const ITEM_COST_SUBQUERY = `
    SELECT ItemId,
           CASE WHEN SUM(Quantity) > 0 THEN SUM(Price * Quantity) / SUM(Quantity) ELSE 0 END AS unitCost
    FROM purchaseitem
    GROUP BY ItemId
`;

exports.getDashboardData = async (req, res) => {
    try {
        const { from, to, categoryId, granularity = 'daily' } = req.query;
        const now = new Date();
        const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
        const defaultTo = now.toISOString().slice(0, 10);

        const startDate = from || defaultFrom;
        const endDate = to || defaultTo;
        const { prevStart, prevEnd } = getPreviousPeriod(startDate, endDate);
        const catFilter = categoryId ? parseInt(categoryId, 10) : null;

        // ── 1. Sales, COGS, Gross Profit (Current & Previous Period) ─────────
        async function fetchPeriodSalesProfit(sDate, eDate) {
            const params = [sDate, eDate];
            let catClause = '';
            if (catFilter) {
                catClause = ' AND i.categoryId = ?';
                params.push(catFilter);
            }
            const [row] = await safeQuery(`
                SELECT
                    COUNT(DISTINCT s.ID) AS invoiceCount,
                    COALESCE(SUM(si.TotalPrice), 0) AS netSales,
                    COALESCE(SUM(si.Quantity), 0) AS totalUnits,
                    COALESCE(SUM(si.Quantity * COALESCE(ic.unitCost, 0)), 0) AS totalCogs
                FROM salesitem si
                JOIN sales s ON si.SalesID = s.ID
                LEFT JOIN items i ON si.ItemId = i.id
                LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = si.ItemId
                WHERE DATE(s.Date) BETWEEN ? AND ? ${catClause}
            `, params, [{ invoiceCount: 0, netSales: 0, totalUnits: 0, totalCogs: 0 }]);

            const netSales = parseFloat(row?.netSales || 0);
            const totalCogs = parseFloat(row?.totalCogs || 0);
            const grossProfit = netSales - totalCogs;
            const grossMarginPct = netSales > 0 ? Number(((grossProfit / netSales) * 100).toFixed(1)) : 0;
            return {
                invoiceCount: Number(row?.invoiceCount || 0),
                netSales,
                totalUnits: parseFloat(row?.totalUnits || 0),
                totalCogs,
                grossProfit,
                grossMarginPct
            };
        }

        const [curSales, prevSales] = await Promise.all([
            fetchPeriodSalesProfit(startDate, endDate),
            fetchPeriodSalesProfit(prevStart, prevEnd)
        ]);

        // ── 2. Net Bank Cash Flow (Current & Previous Period) ────────────────
        async function fetchBankFlow(sDate, eDate) {
            const [row] = await safeQuery(`
                SELECT
                    COALESCE(SUM(CreditAmount), 0) AS cashIn,
                    COALESCE(SUM(DebitAmount), 0) AS cashOut
                FROM bank_ledger
                WHERE DATE(TransactionDate) BETWEEN ? AND ?
                  AND TransactionType NOT IN ('Transfer In', 'Transfer Out', 'Opening Balance')
            `, [sDate, eDate], [{ cashIn: 0, cashOut: 0 }]);
            const cashIn = parseFloat(row?.cashIn || 0);
            const cashOut = parseFloat(row?.cashOut || 0);
            return { cashIn, cashOut, netCashFlow: cashIn - cashOut };
        }

        const [curBank, prevBank] = await Promise.all([
            fetchBankFlow(startDate, endDate),
            fetchBankFlow(prevStart, prevEnd)
        ]);

        // ── 3. Inventory Valuation (Cost vs. Retail + Unrealized Margin) ─────
        const valParams = [];
        let valCatClause = '';
        if (catFilter) {
            valCatClause = ' AND i.categoryId = ?';
            valParams.push(catFilter);
        }
        const [invVal] = await safeQuery(`
            SELECT
                COUNT(DISTINCT i.id) AS totalSkus,
                COALESCE(SUM(COALESCE(q.onHand, 0)), 0) AS totalOnHand,
                COALESCE(SUM(COALESCE(q.onHand, 0) * COALESCE(ic.unitCost, 0)), 0) AS costValue,
                COALESCE(SUM(COALESCE(q.onHand, 0) * COALESCE(i.price, 0)), 0) AS retailValue
            FROM items i
            LEFT JOIN quantities q ON q.itemsId = i.id
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
            WHERE (i.isService = 0 OR i.isService IS NULL) ${valCatClause}
        `, valParams, [{ totalSkus: 0, totalOnHand: 0, costValue: 0, retailValue: 0 }]);

        const costValue = parseFloat(invVal?.costValue || 0);
        const retailValue = parseFloat(invVal?.retailValue || 0);
        const unrealizedMargin = retailValue - costValue;
        const unrealizedMarginPct = retailValue > 0 ? Number(((unrealizedMargin / retailValue) * 100).toFixed(1)) : 0;

        // ── 4. Open AR / AP, Purchasing Spend, Proforma Conversion ───────────
        const [arRow] = await safeQuery(`
            SELECT
                COALESCE(SUM(RemainingAmount), 0) AS openAR,
                COUNT(*) AS openARCount,
                COALESCE(SUM(CASE WHEN DATEDIFF(NOW(), CreatedAt) >= 60 THEN RemainingAmount ELSE 0 END), 0) AS overdue60AR,
                SUM(CASE WHEN DATEDIFF(NOW(), CreatedAt) >= 60 THEN 1 ELSE 0 END) AS overdue60Count
            FROM credit_sales
            WHERE Status != 'Settled' AND RemainingAmount > 0
        `, [], [{ openAR: 0, openARCount: 0, overdue60AR: 0, overdue60Count: 0 }]);

        const [apRow] = await safeQuery(`
            SELECT
                COALESCE(SUM(RemainingAmount), 0) AS openAP,
                COUNT(*) AS openAPCount,
                COALESCE(SUM(CASE WHEN DATEDIFF(NOW(), CreatedAt) >= 60 THEN RemainingAmount ELSE 0 END), 0) AS overdue60AP
            FROM credit_purchases
            WHERE Status != 'Settled' AND RemainingAmount > 0
        `, [], [{ openAP: 0, openAPCount: 0, overdue60AP: 0 }]);

        const [poRow] = await safeQuery(`
            SELECT COALESCE(SUM(TotalPrice), 0) AS totalSpend, COUNT(*) AS poCount
            FROM purchase
            WHERE DATE(Date) BETWEEN ? AND ?
        `, [startDate, endDate], [{ totalSpend: 0, poCount: 0 }]);

        const [prfRow] = await safeQuery(`
            SELECT
                COUNT(DISTINCT p.ID) AS totalQuotes,
                COUNT(DISTINCT s.ID) AS convertedQuotes
            FROM proforma p
            LEFT JOIN sales s ON s.TranId = p.ID
            WHERE DATE(p.Date) BETWEEN ? AND ?
        `, [startDate, endDate], [{ totalQuotes: 0, convertedQuotes: 0 }]);

        const totalQuotes = Number(prfRow?.totalQuotes || 0);
        const convertedQuotes = Number(prfRow?.convertedQuotes || 0);
        const proformaConversionRate = totalQuotes > 0 ? Number(((convertedQuotes / totalQuotes) * 100).toFixed(1)) : 0;

        // ── 5. ComposedChart Series (Sales, Purchases, Gross Profit) ─────────
        const isWeekly = granularity === 'weekly';
        const dateBucketExpr = isWeekly
            ? `DATE_FORMAT(DATE_SUB(DATE(s.Date), INTERVAL WEEKDAY(s.Date) DAY), '%Y-%m-%d')`
            : `DATE_FORMAT(DATE(s.Date), '%Y-%m-%d')`;
        const poBucketExpr = isWeekly
            ? `DATE_FORMAT(DATE_SUB(DATE(p.Date), INTERVAL WEEKDAY(p.Date) DAY), '%Y-%m-%d')`
            : `DATE_FORMAT(DATE(p.Date), '%Y-%m-%d')`;

        const sTrendParams = [startDate, endDate];
        let sTrendCat = '';
        if (catFilter) {
            sTrendCat = ' AND i.categoryId = ?';
            sTrendParams.push(catFilter);
        }
        const salesSeriesRows = await safeQuery(`
            SELECT
                ${dateBucketExpr} AS bucket,
                COALESCE(SUM(si.TotalPrice), 0) AS sales,
                COALESCE(SUM(si.TotalPrice - (si.Quantity * COALESCE(ic.unitCost, 0))), 0) AS profit
            FROM salesitem si
            JOIN sales s ON si.SalesID = s.ID
            LEFT JOIN items i ON si.ItemId = i.id
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = si.ItemId
            WHERE DATE(s.Date) BETWEEN ? AND ? ${sTrendCat}
            GROUP BY bucket
            ORDER BY bucket ASC
        `, sTrendParams, []);

        const purchaseSeriesRows = await safeQuery(`
            SELECT
                ${poBucketExpr} AS bucket,
                COALESCE(SUM(p.TotalPrice), 0) AS purchases
            FROM purchase p
            WHERE DATE(p.Date) BETWEEN ? AND ?
            GROUP BY bucket
            ORDER BY bucket ASC
        `, [startDate, endDate], []);

        const seriesMap = new Map();
        for (const r of salesSeriesRows) {
            seriesMap.set(r.bucket, {
                date: r.bucket,
                label: new Date(`${r.bucket}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                sales: parseFloat(r.sales || 0),
                purchases: 0,
                profit: parseFloat(r.profit || 0)
            });
        }
        for (const r of purchaseSeriesRows) {
            const existing = seriesMap.get(r.bucket) || {
                date: r.bucket,
                label: new Date(`${r.bucket}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                sales: 0,
                purchases: 0,
                profit: 0
            };
            existing.purchases = parseFloat(r.purchases || 0);
            seriesMap.set(r.bucket, existing);
        }
        const trendSeries = Array.from(seriesMap.values()).sort((a, b) => a.date.localeCompare(b.date));

        // ── 6. Accurate Physical Operational Alerts ──────────────────────────
        const [stockAlerts] = await safeQuery(`
            SELECT
                SUM(CASE WHEN COALESCE(q.onHand, 0) <= 0 THEN 1 ELSE 0 END) AS outOfStockCount,
                SUM(CASE WHEN COALESCE(q.onHand, 0) > 0 AND COALESCE(q.available, 0) <= COALESCE(NULLIF(i.lowStockAlertQuantity, 0), 5) THEN 1 ELSE 0 END) AS belowReorderCount
            FROM items i
            LEFT JOIN quantities q ON q.itemsId = i.id
            WHERE (i.isService = 0 OR i.isService IS NULL)
        `, [], [{ outOfStockCount: 0, belowReorderCount: 0 }]);

        const [pendingDelRow] = await safeQuery(`
            SELECT COUNT(*) AS cnt FROM delivery WHERE Status IS NULL OR Status NOT IN ('Full Delivery', 'Returned')
        `, [], [{ cnt: 0 }]);

        const [deadStockRow] = await safeQuery(`
            SELECT
                COUNT(*) AS deadCount,
                COALESCE(SUM(COALESCE(q.onHand, 0) * COALESCE(ic.unitCost, 0)), 0) AS deadCapital
            FROM items i
            JOIN quantities q ON q.itemsId = i.id
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
            WHERE (i.isService = 0 OR i.isService IS NULL)
              AND COALESCE(q.onHand, 0) > 0
              AND i.id NOT IN (
                  SELECT DISTINCT si.ItemId
                  FROM salesitem si
                  JOIN sales s ON si.SalesID = s.ID
                  WHERE s.Date >= DATE_SUB(NOW(), INTERVAL 60 DAY) AND si.ItemId IS NOT NULL
              )
        `, [], [{ deadCount: 0, deadCapital: 0 }]);

        // ── 7. Top Buyers & Margin Contribution (Invoice-safe, no multiplication) ─
        const topBuyers = await safeQuery(`
            SELECT
                COALESCE(inv.CustomerId, 'WALK-IN') AS customerId,
                COALESCE(c.name, 'Walk-in Customer') AS customerName,
                COUNT(inv.ID) AS invoiceCount,
                COALESCE(SUM(inv.totalUnits), 0) AS totalUnits,
                COALESCE(SUM(inv.invoiceTotal), 0) AS totalSpend,
                COALESCE(SUM(inv.invoiceProfit), 0) AS estProfit
            FROM (
                SELECT
                    s.ID,
                    s.CustomerId,
                    s.TotalPrice AS invoiceTotal,
                    COALESCE(SUM(si.Quantity), 0) AS totalUnits,
                    COALESCE(SUM(si.TotalPrice - (si.Quantity * COALESCE(ic.unitCost, 0))), 0) AS invoiceProfit
                FROM sales s
                LEFT JOIN salesitem si ON si.SalesID = s.ID
                LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = si.ItemId
                WHERE DATE(s.Date) BETWEEN ? AND ?
                GROUP BY s.ID, s.CustomerId, s.TotalPrice
            ) inv
            LEFT JOIN customers c ON inv.CustomerId = c.id
            GROUP BY inv.CustomerId, c.name
            ORDER BY totalSpend DESC
            LIMIT 25
        `, [startDate, endDate], []);

        // ── 8. Category Revenue & Gross Margin ───────────────────────────────
        const categoryMargins = await safeQuery(`
            SELECT
                COALESCE(c.id, 0) AS categoryId,
                COALESCE(c.name, 'Uncategorized') AS categoryName,
                COUNT(DISTINCT s.ID) AS invoiceCount,
                COALESCE(SUM(si.Quantity), 0) AS unitsSold,
                COALESCE(SUM(si.TotalPrice), 0) AS revenue,
                COALESCE(SUM(si.Quantity * COALESCE(ic.unitCost, 0)), 0) AS cogs
            FROM salesitem si
            JOIN sales s ON si.SalesID = s.ID
            JOIN items i ON si.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
            WHERE DATE(s.Date) BETWEEN ? AND ?
            GROUP BY c.id, c.name
            ORDER BY revenue DESC
        `, [startDate, endDate], []);

        // ── 9. Recent Activity Feed ──────────────────────────────────────────
        const recentSales = await safeQuery(`
            SELECT s.ID AS refId, s.Date AS date, COALESCE(c.name, 'Walk-in') AS party, s.TotalPrice AS amount, 'Sale' AS type
            FROM sales s LEFT JOIN customers c ON s.CustomerId = c.id
            ORDER BY s.Date DESC LIMIT 10
        `, [], []);
        const recentPurchases = await safeQuery(`
            SELECT p.ID AS refId, p.Date AS date, COALESCE(v.name, 'Vendor') AS party, p.TotalPrice AS amount, 'Purchase' AS type
            FROM purchase p LEFT JOIN vendors v ON p.VendorId = v.id
            ORDER BY p.Date DESC LIMIT 8
        `, [], []);
        const recentDeliveries = await safeQuery(`
            SELECT d.ID AS refId, d.Date AS date, COALESCE(d.Status, 'Pending') AS party, 0 AS amount, 'Delivery' AS type
            FROM delivery d
            ORDER BY d.Date DESC LIMIT 6
        `, [], []);

        const recentActivity = [...recentSales, ...recentPurchases, ...recentDeliveries]
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 20)
            .map((r, idx) => ({
                id: idx + 1,
                type: r.type,
                refId: r.refId,
                party: r.party,
                amount: parseFloat(r.amount || 0),
                date: r.date
            }));

        // Categories list for filter dropdown
        const categories = await safeQuery(`SELECT id, name FROM categories ORDER BY name ASC`, [], []);

        res.json({
            period: { from: startDate, to: endDate, prevFrom: prevStart, prevTo: prevEnd },
            kpis: {
                netSales: curSales.netSales,
                prevNetSales: prevSales.netSales,
                netSalesDeltaPct: calcPctDelta(curSales.netSales, prevSales.netSales),
                invoiceCount: curSales.invoiceCount,
                grossProfit: curSales.grossProfit,
                prevGrossProfit: prevSales.grossProfit,
                grossProfitDeltaPct: calcPctDelta(curSales.grossProfit, prevSales.grossProfit),
                grossMarginPct: curSales.grossMarginPct,
                prevGrossMarginPct: prevSales.grossMarginPct,
                grossMarginPointDelta: Number((curSales.grossMarginPct - prevSales.grossMarginPct).toFixed(1)),
                cashIn: curBank.cashIn,
                cashOut: curBank.cashOut,
                netCashFlow: curBank.netCashFlow,
                prevNetCashFlow: prevBank.netCashFlow,
                netCashFlowDeltaPct: calcPctDelta(curBank.netCashFlow, prevBank.netCashFlow),
                inventoryCostValue: costValue,
                inventoryRetailValue: retailValue,
                unrealizedMargin,
                unrealizedMarginPct,
                totalSkus: Number(invVal?.totalSkus || 0)
            },
            summaryStrip: {
                openAR: parseFloat(arRow?.openAR || 0),
                openARCount: Number(arRow?.openARCount || 0),
                overdue60AR: parseFloat(arRow?.overdue60AR || 0),
                overdue60ARCount: Number(arRow?.overdue60Count || 0),
                openAP: parseFloat(apRow?.openAP || 0),
                openAPCount: Number(apRow?.openAPCount || 0),
                overdue60AP: parseFloat(apRow?.overdue60AP || 0),
                purchasingSpend: parseFloat(poRow?.totalSpend || 0),
                poCount: Number(poRow?.poCount || 0),
                totalQuotes,
                convertedQuotes,
                proformaConversionRate
            },
            alerts: {
                outOfStockCount: Number(stockAlerts?.outOfStockCount || 0),
                belowReorderCount: Number(stockAlerts?.belowReorderCount || 0),
                overdue60ARCount: Number(arRow?.overdue60Count || 0),
                overdue60ARAmount: parseFloat(arRow?.overdue60AR || 0),
                pendingDeliveriesCount: Number(pendingDelRow?.cnt || 0),
                deadStockCount: Number(deadStockRow?.deadCount || 0),
                deadStockCapital: parseFloat(deadStockRow?.deadCapital || 0)
            },
            trendSeries,
            topBuyers: topBuyers.map(b => {
                const spend = parseFloat(b.totalSpend || 0);
                const profit = parseFloat(b.estProfit || 0);
                return {
                    customerId: b.customerId,
                    customerName: b.customerName,
                    invoiceCount: Number(b.invoiceCount || 0),
                    totalUnits: parseFloat(b.totalUnits || 0),
                    totalSpend: spend,
                    estProfit: profit,
                    marginPct: spend > 0 ? Number(((profit / spend) * 100).toFixed(1)) : 0
                };
            }),
            categoryMargins: categoryMargins.map(c => {
                const rev = parseFloat(c.revenue || 0);
                const cogs = parseFloat(c.cogs || 0);
                const profit = rev - cogs;
                return {
                    categoryId: c.categoryId,
                    categoryName: c.categoryName,
                    invoiceCount: Number(c.invoiceCount || 0),
                    unitsSold: parseFloat(c.unitsSold || 0),
                    revenue: rev,
                    cogs,
                    grossProfit: profit,
                    marginPct: rev > 0 ? Number(((profit / rev) * 100).toFixed(1)) : 0
                };
            }),
            recentActivity,
            categories
        });
    } catch (err) {
        console.error('[DASHBOARD ERROR]', err);
        res.status(500).json({ error: err.message });
    }
};

exports.getDrilldownData = async (req, res) => {
    try {
        const { type, id } = req.query;
        if (!type || !id) {
            return res.status(400).json({ error: 'type and id are required' });
        }

        if (type === 'customer') {
            const [[customer]] = await db.query(
                'SELECT id, name, tin, phone1, address FROM customers WHERE id = ? LIMIT 1',
                [id]
            );
            const [invoices] = await db.query(
                'SELECT ID, Date, TotalPrice, VAT, FsNumber FROM sales WHERE CustomerId = ? ORDER BY Date DESC LIMIT 15',
                [id]
            );
            const [credits] = await db.query(
                'SELECT id, SalesId, TotalAmount, AmountPaid, RemainingAmount, Status, CreatedAt FROM credit_sales WHERE CustomerId = ? ORDER BY CreatedAt DESC LIMIT 10',
                [id]
            );
            return res.json({ type: 'customer', entity: customer || { id, name: 'Walk-in Customer' }, invoices, credits });
        }

        if (type === 'sku') {
            const [[item]] = await db.query(`
                SELECT i.id, i.description, i.price, i.lowStockAlertQuantity,
                       c.name AS categoryName, m.name AS modelName, u.name AS unitName,
                       COALESCE(q.onHand, 0) AS onHand, COALESCE(q.available, 0) AS available, COALESCE(q.committed, 0) AS committed
                FROM items i
                LEFT JOIN categories c ON i.categoryId = c.id
                LEFT JOIN models m ON i.modelId = m.id
                LEFT JOIN units u ON i.unitId = u.unitId
                LEFT JOIN quantities q ON q.itemsId = i.id
                WHERE i.id = ? LIMIT 1
            `, [id]);
            const [warehouseStock] = await db.query(`
                SELECT w.name AS warehouseName, COALESCE(ws.onHand, 0) AS onHand
                FROM warehouse_stock ws
                JOIN warehouses w ON ws.warehouseId = w.id
                WHERE ws.itemId = ?
                ORDER BY ws.onHand DESC
            `, [id]);
            const [recentSales] = await db.query(`
                SELECT s.ID, s.Date, si.Quantity, si.Price, si.TotalPrice
                FROM salesitem si
                JOIN sales s ON si.SalesID = s.ID
                WHERE si.ItemId = ?
                ORDER BY s.Date DESC LIMIT 10
            `, [id]);
            return res.json({ type: 'sku', entity: item || { id }, warehouseStock, recentSales });
        }

        if (type === 'credit') {
            const [[credit]] = await db.query(`
                SELECT cs.*, c.name AS customerName
                FROM credit_sales cs
                LEFT JOIN customers c ON cs.CustomerId = c.id
                WHERE cs.id = ? LIMIT 1
            `, [id]);
            const [payments] = await db.query(`
                SELECT id, AmountPaid, PaymentDate, Notes
                FROM credit_payments
                WHERE CreditSaleId = ?
                ORDER BY PaymentDate DESC
            `, [id]);
            return res.json({ type: 'credit', entity: credit || { id }, payments });
        }

        return res.status(400).json({ error: 'Unsupported drilldown type' });
    } catch (err) {
        console.error('[DRILLDOWN ERROR]', err);
        res.status(500).json({ error: err.message });
    }
};
