const db = require('../config/db');

const parseDateRange = (startDate, endDate) => {
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();
    const startStr = start.toISOString().split('T')[0] + ' 00:00:00';
    const endStr = end.toISOString().split('T')[0] + ' 23:59:59';
    return { startStr, endStr };
};

const ITEM_COST_SUBQUERY = `
    SELECT ItemId,
           CASE WHEN SUM(Quantity) > 0 THEN SUM(Price * Quantity) / SUM(Quantity) ELSE 0 END AS unitCost
    FROM purchaseitem
    GROUP BY ItemId
`;

// 1. Sales & Margin Report (Fixed Top Buyers invoice-level aggregation + COGS/Margin)
exports.getSalesReport = async (req, res) => {
    try {
        const { startDate, endDate, customerId, paymentMethodId, userId, categoryId } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        let query = `
            SELECT
                s.ID,
                s.Date,
                s.CustomerId,
                s.userId,
                s.SubPric,
                s.VAT,
                s.Withholding,
                s.TotalPrice,
                s.FsNumber,
                s.RefNumber,
                COALESCE(c.name, 'Walk-in Customer') AS customerName,
                c.tin AS customerTin,
                pm.name AS paymentMethodName,
                u.username AS cashierName,
                u.firstName,
                u.lastName,
                COUNT(si.Id) AS itemCount,
                COALESCE(SUM(si.Quantity), 0) AS totalQuantity,
                COALESCE(SUM(si.Quantity * COALESCE(ic.unitCost, 0)), 0) AS totalCogs
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            LEFT JOIN paymentmethod pm ON s.PaymentMethodId = pm.id
            LEFT JOIN users u ON s.userId = u.id
            LEFT JOIN salesitem si ON si.SalesID = s.ID
            LEFT JOIN items i ON si.ItemId = i.id
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = si.ItemId
            WHERE s.Date BETWEEN ? AND ?
        `;
        const params = [startStr, endStr];

        if (customerId) { query += ' AND s.CustomerId = ?'; params.push(customerId); }
        if (paymentMethodId) { query += ' AND s.PaymentMethodId = ?'; params.push(paymentMethodId); }
        if (userId) { query += ' AND s.userId = ?'; params.push(userId); }
        if (categoryId) { query += ' AND i.categoryId = ?'; params.push(parseInt(categoryId, 10)); }

        query += ' GROUP BY s.ID ORDER BY s.Date DESC';

        const [rawSales] = await db.query(query, params);
        const sales = rawSales.map(s => {
            const rev = parseFloat(s.TotalPrice) || 0;
            const cogs = parseFloat(s.totalCogs) || 0;
            const grossProfit = rev - cogs;
            return {
                ...s,
                totalCogs: cogs,
                grossProfit,
                marginPct: rev > 0 ? Number(((grossProfit / rev) * 100).toFixed(1)) : 0
            };
        });

        const summary = sales.reduce((acc, s) => {
            acc.totalSalesCount += 1;
            acc.totalSubtotal += parseFloat(s.SubPric) || 0;
            acc.totalVAT += parseFloat(s.VAT) || 0;
            acc.totalWithholding += parseFloat(s.Withholding) || 0;
            acc.totalRevenue += parseFloat(s.TotalPrice) || 0;
            acc.totalCogs += parseFloat(s.totalCogs) || 0;
            acc.totalUnitsSold += parseFloat(s.totalQuantity) || 0;
            return acc;
        }, {
            totalSalesCount: 0,
            totalSubtotal: 0,
            totalVAT: 0,
            totalWithholding: 0,
            totalRevenue: 0,
            totalCogs: 0,
            totalUnitsSold: 0
        });
        summary.grossProfit = summary.totalRevenue - summary.totalCogs;
        summary.grossMarginPct = summary.totalRevenue > 0
            ? Number(((summary.grossProfit / summary.totalRevenue) * 100).toFixed(1))
            : 0;

        // FIXED: Aggregate per invoice first so multi-item invoices never duplicate s.TotalPrice
        const [topCustomersRaw] = await db.query(`
            SELECT
                COALESCE(inv.CustomerId, 'WALK-IN') AS customerId,
                COALESCE(c.name, 'Walk-in Customer') AS customerName,
                c.tin AS customerTin,
                c.phone1 AS customerPhone,
                COUNT(inv.ID) AS invoiceCount,
                COALESCE(SUM(inv.invoiceTotal), 0) AS totalSpend,
                COALESCE(SUM(inv.totalUnits), 0) AS totalUnitsBought,
                COALESCE(SUM(inv.invoiceCogs), 0) AS totalCogs
            FROM (
                SELECT
                    s.ID,
                    s.CustomerId,
                    s.TotalPrice AS invoiceTotal,
                    COALESCE(SUM(si.Quantity), 0) AS totalUnits,
                    COALESCE(SUM(si.Quantity * COALESCE(ic.unitCost, 0)), 0) AS invoiceCogs
                FROM sales s
                LEFT JOIN salesitem si ON si.SalesID = s.ID
                LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = si.ItemId
                WHERE s.Date BETWEEN ? AND ?
                GROUP BY s.ID, s.CustomerId, s.TotalPrice
            ) inv
            LEFT JOIN customers c ON inv.CustomerId = c.id
            GROUP BY inv.CustomerId, c.name, c.tin, c.phone1
            ORDER BY totalSpend DESC
            LIMIT 50
        `, [startStr, endStr]);

        const topCustomers = topCustomersRaw.map(c => {
            const spend = parseFloat(c.totalSpend) || 0;
            const cogs = parseFloat(c.totalCogs) || 0;
            const estProfit = spend - cogs;
            return {
                ...c,
                totalSpend: spend,
                totalUnitsBought: parseFloat(c.totalUnitsBought) || 0,
                estProfit,
                marginPct: spend > 0 ? Number(((estProfit / spend) * 100).toFixed(1)) : 0
            };
        });

        const [topSalesAgents] = await db.query(`
            SELECT
                COALESCE(s.userId, 0) AS userId,
                COALESCE(u.username, 'System') AS cashierName,
                u.firstName,
                u.lastName,
                r.role AS roleName,
                COUNT(DISTINCT s.ID) AS dealsCount,
                COALESCE(SUM(s.TotalPrice), 0) AS totalRevenueGenerated
            FROM sales s
            LEFT JOIN users u ON s.userId = u.id
            LEFT JOIN roles r ON u.roleId = r.roleId
            WHERE s.Date BETWEEN ? AND ?
            GROUP BY s.userId, u.username, u.firstName, u.lastName, r.role
            ORDER BY totalRevenueGenerated DESC
        `, [startStr, endStr]);

        const [dailyTrends] = await db.query(`
            SELECT
                DATE(s.Date) AS day,
                COUNT(s.ID) AS count,
                COALESCE(SUM(s.TotalPrice), 0) AS revenue,
                COALESCE(SUM(s.VAT), 0) AS vat
            FROM sales s
            WHERE s.Date BETWEEN ? AND ?
            GROUP BY DATE(s.Date)
            ORDER BY day ASC
        `, [startStr, endStr]);

        res.json({ summary, sales, topCustomers, topSalesAgents, dailyTrends });
    } catch (err) {
        console.error('Error in getSalesReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 2. Profit by SKU (Top Selling Items with COGS & Gross Margin)
exports.getTopSellingReport = async (req, res) => {
    try {
        const { startDate, endDate, limit = 100, categoryId } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        let query = `
            SELECT
                i.id,
                i.description,
                c.name AS categoryName,
                m.name AS modelName,
                u.name AS unitName,
                COALESCE(q.onHand, 0) AS currentStock,
                COALESCE(ic.unitCost, 0) AS unitCost,
                SUM(si.Quantity) AS totalQuantitySold,
                AVG(si.Price) AS avgUnitPrice,
                AVG(si.Discount) AS avgDiscount,
                SUM(si.VAT) AS totalVAT,
                SUM(si.TotalPrice) AS totalRevenue,
                SUM(si.Quantity * COALESCE(ic.unitCost, 0)) AS totalCogs
            FROM salesitem si
            JOIN sales s ON si.SalesID = s.ID
            JOIN items i ON si.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN models m ON i.modelId = m.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN quantities q ON q.itemsId = i.id
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
            WHERE s.Date BETWEEN ? AND ?
        `;
        const params = [startStr, endStr];

        if (categoryId) {
            query += ' AND i.categoryId = ?';
            params.push(parseInt(categoryId, 10));
        }

        query += `
            GROUP BY i.id, i.description, c.name, m.name, u.name, q.onHand, ic.unitCost
            ORDER BY totalRevenue DESC
            LIMIT ?
        `;
        params.push(parseInt(limit, 10) || 100);

        const [rows] = await db.query(query, params);
        const items = rows.map(r => {
            const rev = parseFloat(r.totalRevenue) || 0;
            const cogs = parseFloat(r.totalCogs) || 0;
            const grossProfit = rev - cogs;
            return {
                ...r,
                unitCost: parseFloat(r.unitCost) || 0,
                totalRevenue: rev,
                totalCogs: cogs,
                grossProfit,
                marginPct: rev > 0 ? Number(((grossProfit / rev) * 100).toFixed(1)) : 0
            };
        });

        res.json({ items });
    } catch (err) {
        console.error('Error in getTopSellingReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 3. Proforma to Sales Conversion Pipeline
exports.getProformaConversionReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        const [proformas] = await db.query(`
            SELECT
                p.ID,
                p.Date,
                p.ExpirationDate,
                p.Type,
                p.Status,
                p.SubPric,
                p.VAT,
                p.TotalPrice,
                c.name AS customerName,
                c.tin AS customerTin,
                u.username AS creatorName,
                s.ID AS convertedSaleId,
                s.Date AS saleDate,
                s.TotalPrice AS saleTotal
            FROM proforma p
            LEFT JOIN customers c ON p.CustomerId = c.id
            LEFT JOIN users u ON p.userId = u.id
            LEFT JOIN sales s ON s.TranId = p.ID
            WHERE p.Date BETWEEN ? AND ?
            ORDER BY p.Date DESC
        `, [startStr, endStr]);

        const totalCount = proformas.length;
        const confirmedCount = proformas.filter(p => p.Status === 'Confirmed' || p.convertedSaleId).length;
        const finalizedToSaleCount = proformas.filter(p => !!p.convertedSaleId).length;
        const cancelledCount = proformas.filter(p => p.Status === 'Cancelled').length;
        const pendingCount = proformas.filter(p => (p.Status === 'Pending' || !p.Status) && !p.convertedSaleId).length;

        const totalQuoteValue = proformas.reduce((sum, p) => sum + (parseFloat(p.TotalPrice) || 0), 0);
        const convertedRevenue = proformas.filter(p => !!p.convertedSaleId).reduce((sum, p) => sum + (parseFloat(p.saleTotal) || 0), 0);
        const conversionRate = totalCount > 0 ? Number(((finalizedToSaleCount / totalCount) * 100).toFixed(1)) : 0;

        res.json({
            metrics: {
                totalCount,
                confirmedCount,
                finalizedToSaleCount,
                cancelledCount,
                pendingCount,
                totalQuoteValue,
                convertedRevenue,
                conversionRate
            },
            proformas
        });
    } catch (err) {
        console.error('Error in getProformaConversionReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 4. Procurement & Purchases Report
exports.getPurchasesReport = async (req, res) => {
    try {
        const { startDate, endDate, vendorId } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        let query = `
            SELECT
                p.ID,
                p.Date,
                p.SubPric,
                p.VAT,
                p.TotalPrice,
                p.FsNumber,
                v.name AS vendorName,
                v.tin AS vendorTin,
                pm.name AS paymentMethodName,
                u.username AS purchaserName,
                COUNT(pi.Id) AS itemCount,
                COALESCE(SUM(pi.Quantity), 0) AS totalQuantity
            FROM purchase p
            LEFT JOIN vendors v ON p.VendorId = v.id
            LEFT JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
            LEFT JOIN users u ON p.userId = u.id
            LEFT JOIN purchaseitem pi ON pi.PurchaseId = p.ID
            WHERE p.Date BETWEEN ? AND ?
        `;
        const params = [startStr, endStr];
        if (vendorId) { query += ' AND p.VendorId = ?'; params.push(vendorId); }
        query += ' GROUP BY p.ID ORDER BY p.Date DESC';

        const [purchases] = await db.query(query, params);

        const [topPurchasedItems] = await db.query(`
            SELECT
                i.id,
                i.description,
                c.name AS categoryName,
                SUM(pi.Quantity) AS totalQuantityPurchased,
                AVG(pi.Price) AS avgCost,
                SUM(pi.TotalPrice) AS totalSpend
            FROM purchaseitem pi
            JOIN purchase p ON pi.PurchaseId = p.ID
            JOIN items i ON pi.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            WHERE p.Date BETWEEN ? AND ?
            GROUP BY i.id, i.description, c.name
            ORDER BY totalSpend DESC
            LIMIT 30
        `, [startStr, endStr]);

        const summary = purchases.reduce((acc, p) => {
            acc.totalPurchaseCount += 1;
            acc.totalSpend += parseFloat(p.TotalPrice) || 0;
            acc.totalSubtotal += parseFloat(p.SubPric) || 0;
            acc.totalVAT += parseFloat(p.VAT) || 0;
            acc.totalQuantityPurchased += parseFloat(p.totalQuantity) || 0;
            return acc;
        }, {
            totalPurchaseCount: 0,
            totalSpend: 0,
            totalSubtotal: 0,
            totalVAT: 0,
            totalQuantityPurchased: 0
        });

        res.json({ summary, purchases, topPurchasedItems });
    } catch (err) {
        console.error('Error in getPurchasesReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 5. Inventory Valuation (Cost Basis vs. Retail + Unrealized Margin + Warehouse Filter)
exports.getInventoryValuationReport = async (req, res) => {
    try {
        const { warehouseId, categoryId } = req.query;
        const params = [];
        let extraWhere = '';
        if (categoryId) {
            extraWhere += ' AND i.categoryId = ?';
            params.push(parseInt(categoryId, 10));
        }

        let rows;
        if (warehouseId) {
            const whId = parseInt(warehouseId, 10);
            const [r] = await db.query(`
                SELECT
                    i.id,
                    i.description,
                    c.name AS categoryName,
                    m.name AS modelName,
                    u.name AS unitName,
                    COALESCE(i.price, 0) AS unitPrice,
                    COALESCE(ic.unitCost, 0) AS unitCost,
                    COALESCE(ws.onHand, 0) AS onHand,
                    COALESCE(ws.onHand, 0) AS available,
                    0 AS committed,
                    COALESCE(i.lowStockAlertQuantity, 0) AS alertQty,
                    (COALESCE(ws.onHand, 0) * COALESCE(ic.unitCost, 0)) AS totalCostValuation,
                    (COALESCE(ws.onHand, 0) * COALESCE(i.price, 0)) AS totalRetailValuation
                FROM items i
                LEFT JOIN warehouse_stock ws ON ws.itemId = i.id AND ws.warehouseId = ?
                LEFT JOIN categories c ON i.categoryId = c.id
                LEFT JOIN models m ON i.modelId = m.id
                LEFT JOIN units u ON i.unitId = u.unitId
                LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
                WHERE (i.isService = 0 OR i.isService IS NULL) ${extraWhere}
                ORDER BY totalRetailValuation DESC
            `, [whId, ...params]);
            rows = r;
        } else {
            const [r] = await db.query(`
                SELECT
                    i.id,
                    i.description,
                    c.name AS categoryName,
                    m.name AS modelName,
                    u.name AS unitName,
                    COALESCE(i.price, 0) AS unitPrice,
                    COALESCE(ic.unitCost, 0) AS unitCost,
                    COALESCE(q.onHand, 0) AS onHand,
                    COALESCE(q.available, 0) AS available,
                    COALESCE(q.committed, 0) AS committed,
                    COALESCE(i.lowStockAlertQuantity, 0) AS alertQty,
                    (COALESCE(q.onHand, 0) * COALESCE(ic.unitCost, 0)) AS totalCostValuation,
                    (COALESCE(q.onHand, 0) * COALESCE(i.price, 0)) AS totalRetailValuation
                FROM items i
                LEFT JOIN categories c ON i.categoryId = c.id
                LEFT JOIN models m ON i.modelId = m.id
                LEFT JOIN units u ON i.unitId = u.unitId
                LEFT JOIN quantities q ON q.itemsId = i.id
                LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
                WHERE (i.isService = 0 OR i.isService IS NULL) ${extraWhere}
                ORDER BY totalRetailValuation DESC
            `, params);
            rows = r;
        }

        // Warehouse breakdown summary
        const [warehousesBreakdown] = await db.query(`
            SELECT
                w.id,
                w.name,
                COALESCE(SUM(ws.onHand), 0) AS totalUnits,
                COALESCE(SUM(ws.onHand * COALESCE(ic.unitCost, 0)), 0) AS costValue,
                COALESCE(SUM(ws.onHand * COALESCE(i.price, 0)), 0) AS retailValue
            FROM warehouses w
            LEFT JOIN warehouse_stock ws ON ws.warehouseId = w.id
            LEFT JOIN items i ON ws.itemId = i.id AND (i.isService = 0 OR i.isService IS NULL)
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
            GROUP BY w.id, w.name
            ORDER BY retailValue DESC
        `);

        const items = rows.map(item => {
            const costVal = parseFloat(item.totalCostValuation) || 0;
            const retailVal = parseFloat(item.totalRetailValuation) || 0;
            return {
                ...item,
                totalCostValuation: costVal,
                totalRetailValuation: retailVal,
                unrealizedMargin: retailVal - costVal
            };
        });

        const summary = items.reduce((acc, item) => {
            const thresh = parseFloat(item.alertQty) > 0 ? parseFloat(item.alertQty) : 5;
            acc.totalSKUs += 1;
            acc.totalOnHandUnits += parseFloat(item.onHand) || 0;
            acc.totalCostValuation += item.totalCostValuation;
            acc.totalRetailValuation += item.totalRetailValuation;
            if (parseFloat(item.onHand) <= 0) acc.outOfStockCount += 1;
            else if (parseFloat(item.available) <= thresh) acc.lowStockCount += 1;
            return acc;
        }, {
            totalSKUs: 0,
            totalOnHandUnits: 0,
            totalCostValuation: 0,
            totalRetailValuation: 0,
            outOfStockCount: 0,
            lowStockCount: 0
        });
        summary.unrealizedMargin = summary.totalRetailValuation - summary.totalCostValuation;

        res.json({ summary, items, warehousesBreakdown });
    } catch (err) {
        console.error('Error in getInventoryValuationReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 6. ERCA Tax & VAT Compliance Report
exports.getTaxComplianceReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        const [[salesTax]] = await db.query(`
            SELECT
                COALESCE(SUM(SubPric), 0) AS taxableSalesSubtotal,
                COALESCE(SUM(VAT), 0) AS outputVAT,
                COALESCE(SUM(Withholding), 0) AS totalWithholdingCollected,
                COUNT(ID) AS invoiceCount
            FROM sales
            WHERE Date BETWEEN ? AND ?
        `, [startStr, endStr]);

        const [[purchasesTax]] = await db.query(`
            SELECT
                COALESCE(SUM(SubPric), 0) AS taxablePurchaseSubtotal,
                COALESCE(SUM(VAT), 0) AS inputVAT,
                COUNT(ID) AS billCount
            FROM purchase
            WHERE Date BETWEEN ? AND ?
        `, [startStr, endStr]);

        const outputVAT = parseFloat(salesTax.outputVAT) || 0;
        const inputVAT = parseFloat(purchasesTax.inputVAT) || 0;
        const netVATPayable = outputVAT - inputVAT;

        res.json({
            period: { startDate: startStr, endDate: endStr },
            salesTax: {
                taxableSalesSubtotal: parseFloat(salesTax.taxableSalesSubtotal) || 0,
                outputVAT,
                totalWithholdingCollected: parseFloat(salesTax.totalWithholdingCollected) || 0,
                invoiceCount: Number(salesTax.invoiceCount || 0)
            },
            purchasesTax: {
                taxablePurchaseSubtotal: parseFloat(purchasesTax.taxablePurchaseSubtotal) || 0,
                inputVAT,
                billCount: Number(purchasesTax.billCount || 0)
            },
            netVATPayable
        });
    } catch (err) {
        console.error('Error in getTaxComplianceReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 7. NEW: AR / AP Credit Aging Report (0-30, 31-60, 61-90, 90+ days)
exports.getArApAgingReport = async (req, res) => {
    try {
        const [arRows] = await db.query(`
            SELECT
                cs.id,
                cs.SalesId,
                cs.CustomerId,
                COALESCE(c.name, 'Walk-in Customer') AS partyName,
                c.phone1 AS phone,
                cs.TotalAmount,
                cs.AmountPaid,
                cs.RemainingAmount,
                cs.Status,
                cs.CreatedAt,
                DATEDIFF(NOW(), cs.CreatedAt) AS ageDays
            FROM credit_sales cs
            LEFT JOIN customers c ON cs.CustomerId = c.id
            WHERE cs.Status != 'Settled' AND cs.RemainingAmount > 0
            ORDER BY ageDays DESC
        `);

        const [apRows] = await db.query(`
            SELECT
                cp.id,
                cp.PurchaseId,
                cp.VendorId,
                COALESCE(v.name, 'Unknown Vendor') AS partyName,
                v.phone1 AS phone,
                cp.TotalAmount,
                cp.AmountPaid,
                cp.RemainingAmount,
                cp.Status,
                cp.CreatedAt,
                DATEDIFF(NOW(), cp.CreatedAt) AS ageDays
            FROM credit_purchases cp
            LEFT JOIN vendors v ON cp.VendorId = v.id
            WHERE cp.Status != 'Settled' AND cp.RemainingAmount > 0
            ORDER BY ageDays DESC
        `);

        const bucketize = (rows) => {
            const buckets = { b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0, total: 0, overdue60Plus: 0 };
            for (const r of rows) {
                const amt = parseFloat(r.RemainingAmount) || 0;
                const d = Number(r.ageDays) || 0;
                buckets.total += amt;
                if (d <= 30) buckets.b0_30 += amt;
                else if (d <= 60) buckets.b31_60 += amt;
                else if (d <= 90) { buckets.b61_90 += amt; buckets.overdue60Plus += amt; }
                else { buckets.b90_plus += amt; buckets.overdue60Plus += amt; }
            }
            return buckets;
        };

        res.json({
            arSummary: bucketize(arRows),
            apSummary: bucketize(apRows),
            arRecords: arRows,
            apRecords: apRows
        });
    } catch (err) {
        console.error('Error in getArApAgingReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 8. NEW: Reorder Sheet & Dead / Slow Stock Report (60+ days zero sales)
exports.getReorderDeadStockReport = async (req, res) => {
    try {
        const { categoryId } = req.query;
        const params = [];
        let catClause = '';
        if (categoryId) {
            catClause = ' AND i.categoryId = ?';
            params.push(parseInt(categoryId, 10));
        }

        const [reorderRaw] = await db.query(`
            SELECT
                i.id,
                i.description,
                c.name AS categoryName,
                u.name AS unitName,
                COALESCE(q.onHand, 0) AS onHand,
                COALESCE(q.available, 0) AS available,
                COALESCE(q.committed, 0) AS committed,
                COALESCE(NULLIF(i.lowStockAlertQuantity, 0), 5) AS alertThreshold,
                COALESCE(ic.unitCost, 0) AS unitCost,
                COALESCE(i.price, 0) AS retailPrice
            FROM items i
            LEFT JOIN quantities q ON q.itemsId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
            WHERE (i.isService = 0 OR i.isService IS NULL)
              AND COALESCE(q.available, 0) <= COALESCE(NULLIF(i.lowStockAlertQuantity, 0), 5)
              ${catClause}
            ORDER BY available ASC
        `, params);

        const reorderItems = reorderRaw.map(r => {
            const avail = parseFloat(r.available) || 0;
            const thresh = parseFloat(r.alertThreshold) || 5;
            const suggestedQty = Math.max(thresh * 2 - avail, thresh);
            const unitCost = parseFloat(r.unitCost) || 0;
            return {
                ...r,
                onHand: parseFloat(r.onHand) || 0,
                available: avail,
                alertThreshold: thresh,
                suggestedPoQty: Math.ceil(suggestedQty),
                estimatedCost: Math.ceil(suggestedQty) * unitCost
            };
        });

        const [deadRaw] = await db.query(`
            SELECT
                i.id,
                i.description,
                c.name AS categoryName,
                u.name AS unitName,
                COALESCE(q.onHand, 0) AS onHand,
                COALESCE(ic.unitCost, 0) AS unitCost,
                COALESCE(i.price, 0) AS retailPrice,
                (SELECT MAX(s.Date) FROM salesitem si JOIN sales s ON si.SalesID = s.ID WHERE si.ItemId = i.id) AS lastSaleDate
            FROM items i
            JOIN quantities q ON q.itemsId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN (${ITEM_COST_SUBQUERY}) ic ON ic.ItemId = i.id
            WHERE (i.isService = 0 OR i.isService IS NULL)
              AND COALESCE(q.onHand, 0) > 0
              AND i.id NOT IN (
                  SELECT DISTINCT si.ItemId
                  FROM salesitem si
                  JOIN sales s ON si.SalesID = s.ID
                  WHERE s.Date >= DATE_SUB(NOW(), INTERVAL 60 DAY) AND si.ItemId IS NOT NULL
              )
              ${catClause}
            ORDER BY (COALESCE(q.onHand, 0) * COALESCE(ic.unitCost, 0)) DESC
        `, params);

        const deadStockItems = deadRaw.map(r => {
            const onHand = parseFloat(r.onHand) || 0;
            const unitCost = parseFloat(r.unitCost) || 0;
            return {
                ...r,
                onHand,
                unitCost,
                tiedUpCost: onHand * unitCost,
                tiedUpRetail: onHand * (parseFloat(r.retailPrice) || 0)
            };
        });

        res.json({
            summary: {
                reorderCount: reorderItems.length,
                outOfStockCount: reorderItems.filter(x => x.onHand <= 0).length,
                estimatedReplenishmentCost: reorderItems.reduce((s, x) => s + x.estimatedCost, 0),
                deadStockCount: deadStockItems.length,
                deadStockCapital: deadStockItems.reduce((s, x) => s + x.tiedUpCost, 0)
            },
            reorderItems,
            deadStockItems
        });
    } catch (err) {
        console.error('Error in getReorderDeadStockReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 9. NEW: Cash Flow & Bank Accounts Report
exports.getCashFlowReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        const [accounts] = await db.query(`
            SELECT
                pm.id,
                pm.name,
                pm.AccountNo,
                pm.AccountType,
                COALESCE(pm.CurrentBalance, 0) AS currentBalance,
                COALESCE(SUM(CASE WHEN bl.TransactionDate BETWEEN ? AND ? THEN bl.CreditAmount ELSE 0 END), 0) AS periodInflow,
                COALESCE(SUM(CASE WHEN bl.TransactionDate BETWEEN ? AND ? THEN bl.DebitAmount ELSE 0 END), 0) AS periodOutflow
            FROM paymentmethod pm
            LEFT JOIN bank_ledger bl ON bl.PaymentMethodId = pm.id
            GROUP BY pm.id, pm.name, pm.AccountNo, pm.AccountType, pm.CurrentBalance
            ORDER BY currentBalance DESC
        `, [startStr, endStr, startStr, endStr]);

        const [entries] = await db.query(`
            SELECT
                bl.id,
                bl.TransactionDate,
                bl.TransactionType,
                bl.ReferenceId,
                bl.Category,
                bl.CounterpartyName,
                bl.Description,
                bl.CreditAmount,
                bl.DebitAmount,
                bl.RunningBalance,
                bl.Reconciled,
                pm.name AS accountName
            FROM bank_ledger bl
            LEFT JOIN paymentmethod pm ON bl.PaymentMethodId = pm.id
            WHERE bl.TransactionDate BETWEEN ? AND ?
            ORDER BY bl.TransactionDate DESC, bl.id DESC
            LIMIT 500
        `, [startStr, endStr]);

        const totalInflow = accounts.reduce((s, a) => s + (parseFloat(a.periodInflow) || 0), 0);
        const totalOutflow = accounts.reduce((s, a) => s + (parseFloat(a.periodOutflow) || 0), 0);
        const totalLiquidBalance = accounts.reduce((s, a) => s + (parseFloat(a.currentBalance) || 0), 0);

        res.json({
            summary: {
                totalLiquidBalance,
                totalInflow,
                totalOutflow,
                netCashFlow: totalInflow - totalOutflow
            },
            accounts: accounts.map(a => ({
                ...a,
                currentBalance: parseFloat(a.currentBalance) || 0,
                periodInflow: parseFloat(a.periodInflow) || 0,
                periodOutflow: parseFloat(a.periodOutflow) || 0,
                netFlow: (parseFloat(a.periodInflow) || 0) - (parseFloat(a.periodOutflow) || 0)
            })),
            entries
        });
    } catch (err) {
        console.error('Error in getCashFlowReport:', err);
        res.status(500).json({ error: err.message });
    }
};
