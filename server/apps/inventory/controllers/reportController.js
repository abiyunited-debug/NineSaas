const db = require('../config/db');

// Helper to sanitize dates
const parseDateRange = (startDate, endDate) => {
    let start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    let end = endDate ? new Date(endDate) : new Date();
    
    // Format YYYY-MM-DD
    const startStr = start.toISOString().split('T')[0] + ' 00:00:00';
    const endStr = end.toISOString().split('T')[0] + ' 23:59:59';
    return { startStr, endStr };
};

// 1. Sales Summary & Detailed Report (With Customer & Sales Agent Performance)
exports.getSalesReport = async (req, res) => {
    try {
        const { startDate, endDate, customerId, paymentMethodId, userId } = req.query;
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
                COALESCE(c.name, 'Walk-in Customer') as customerName,
                c.tin as customerTin,
                pm.name as paymentMethodName,
                u.username as cashierName,
                u.firstName,
                u.lastName,
                COUNT(si.id) as itemCount,
                SUM(si.Quantity) as totalQuantity
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            LEFT JOIN paymentmethod pm ON s.PaymentMethodId = pm.id
            LEFT JOIN users u ON s.userId = u.id
            LEFT JOIN salesitem si ON si.SalesID = s.ID
            WHERE s.Date BETWEEN ? AND ?
        `;
        const params = [startStr, endStr];

        if (customerId) {
            query += ` AND s.CustomerId = ?`;
            params.push(customerId);
        }
        if (paymentMethodId) {
            query += ` AND s.PaymentMethodId = ?`;
            params.push(paymentMethodId);
        }
        if (userId) {
            query += ` AND s.userId = ?`;
            params.push(userId);
        }

        query += ` GROUP BY s.ID ORDER BY s.Date DESC`;

        const [sales] = await db.query(query, params);

        // Calculate KPI summaries
        const summary = sales.reduce((acc, s) => {
            acc.totalSalesCount += 1;
            acc.totalSubtotal += parseFloat(s.SubPric) || 0;
            acc.totalVAT += parseFloat(s.VAT) || 0;
            acc.totalWithholding += parseFloat(s.Withholding) || 0;
            acc.totalRevenue += parseFloat(s.TotalPrice) || 0;
            acc.totalUnitsSold += parseFloat(s.totalQuantity) || 0;
            return acc;
        }, {
            totalSalesCount: 0,
            totalSubtotal: 0,
            totalVAT: 0,
            totalWithholding: 0,
            totalRevenue: 0,
            totalUnitsSold: 0
        });

        // Top Buyers (Customers ranked by revenue)
        const [topCustomers] = await db.query(`
            SELECT 
                COALESCE(s.CustomerId, 'WALK-IN') as customerId,
                COALESCE(c.name, 'Walk-in Customer') as customerName,
                c.tin as customerTin,
                c.phone1 as customerPhone,
                COUNT(DISTINCT s.ID) as invoiceCount,
                SUM(s.TotalPrice) as totalSpend,
                SUM(si.Quantity) as totalUnitsBought
            FROM sales s
            LEFT JOIN customers c ON s.CustomerId = c.id
            LEFT JOIN salesitem si ON si.SalesID = s.ID
            WHERE s.Date BETWEEN ? AND ?
            GROUP BY s.CustomerId, c.name, c.tin, c.phone1
            ORDER BY totalSpend DESC
            LIMIT 15
        `, [startStr, endStr]);

        // Top Sales Agents / Cashiers
        const [topSalesAgents] = await db.query(`
            SELECT 
                COALESCE(s.userId, 0) as userId,
                COALESCE(u.username, 'System') as cashierName,
                u.firstName,
                u.lastName,
                r.role as roleName,
                COUNT(DISTINCT s.ID) as dealsCount,
                SUM(s.TotalPrice) as totalRevenueGenerated
            FROM sales s
            LEFT JOIN users u ON s.userId = u.id
            LEFT JOIN roles r ON u.roleId = r.roleId
            WHERE s.Date BETWEEN ? AND ?
            GROUP BY s.userId, u.username, u.firstName, u.lastName, r.role
            ORDER BY totalRevenueGenerated DESC
        `, [startStr, endStr]);

        // Daily trend
        const [dailyTrends] = await db.query(`
            SELECT 
                DATE(s.Date) as day, 
                COUNT(s.ID) as count,
                SUM(s.TotalPrice) as revenue,
                SUM(s.VAT) as vat
            FROM sales s
            WHERE s.Date BETWEEN ? AND ?
            GROUP BY DATE(s.Date)
            ORDER BY day ASC
        `, [startStr, endStr]);

        res.json({
            summary,
            sales,
            topCustomers,
            topSalesAgents,
            dailyTrends
        });
    } catch (err) {
        console.error('Error in getSalesReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 2. Top Selling Items (Best Sellers)
exports.getTopSellingReport = async (req, res) => {
    try {
        const { startDate, endDate, limit = 20, categoryId } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        let query = `
            SELECT 
                i.id,
                i.description,
                c.name as categoryName,
                m.name as modelName,
                u.name as unitName,
                COALESCE(q.onHand, 0) as currentStock,
                SUM(si.Quantity) as totalQuantitySold,
                AVG(si.Price) as avgUnitPrice,
                AVG(si.Discount) as avgDiscount,
                SUM(si.VAT) as totalVAT,
                SUM(si.TotalPrice) as totalRevenue
            FROM salesitem si
            JOIN sales s ON si.SalesID = s.ID
            JOIN items i ON si.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN models m ON i.modelId = m.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN quantities q ON q.itemsId = i.id
            WHERE s.Date BETWEEN ? AND ?
        `;
        const params = [startStr, endStr];

        if (categoryId) {
            query += ` AND i.categoryId = ?`;
            params.push(categoryId);
        }

        query += `
            GROUP BY i.id, i.description, c.name, m.name, u.name, q.onHand
            ORDER BY totalRevenue DESC
            LIMIT ?
        `;
        params.push(parseInt(limit, 10));

        const [items] = await db.query(query, params);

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

        // Fetch proformas in range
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
                c.name as customerName,
                c.tin as customerTin,
                u.username as creatorName,
                -- Check if converted into sales
                s.ID as convertedSaleId,
                s.Date as saleDate,
                s.TotalPrice as saleTotal
            FROM proforma p
            LEFT JOIN customers c ON p.CustomerId = c.id
            LEFT JOIN users u ON p.userId = u.id
            LEFT JOIN sales s ON s.TranId = p.ID
            WHERE p.Date BETWEEN ? AND ?
            ORDER BY p.Date DESC
        `, [startStr, endStr]);

        // Status counts & conversion KPIs
        const totalCount = proformas.length;
        const confirmedCount = proformas.filter(p => p.Status === 'Confirmed' || p.convertedSaleId).length;
        const finalizedToSaleCount = proformas.filter(p => !!p.convertedSaleId).length;
        const cancelledCount = proformas.filter(p => p.Status === 'Cancelled').length;
        const pendingCount = proformas.filter(p => (p.Status === 'Pending' || !p.Status) && !p.convertedSaleId).length;

        const totalQuoteValue = proformas.reduce((sum, p) => sum + (parseFloat(p.TotalPrice) || 0), 0);
        const convertedRevenue = proformas.filter(p => !!p.convertedSaleId).reduce((sum, p) => sum + (parseFloat(p.saleTotal) || 0), 0);
        const conversionRate = totalCount > 0 ? ((finalizedToSaleCount / totalCount) * 100).toFixed(1) : 0;

        res.json({
            metrics: {
                totalCount,
                confirmedCount,
                finalizedToSaleCount,
                cancelledCount,
                pendingCount,
                totalQuoteValue,
                convertedRevenue,
                conversionRate: parseFloat(conversionRate)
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
                v.name as vendorName,
                v.tin as vendorTin,
                pm.name as paymentMethodName,
                u.username as purchaserName,
                COUNT(pi.id) as itemCount,
                SUM(pi.Quantity) as totalQuantity
            FROM purchase p
            LEFT JOIN vendors v ON p.VendorId = v.id
            LEFT JOIN paymentmethod pm ON p.PaymentMethodId = pm.id
            LEFT JOIN users u ON p.userId = u.id
            LEFT JOIN purchaseitem pi ON pi.PurchaseId = p.ID
            WHERE p.Date BETWEEN ? AND ?
        `;
        const params = [startStr, endStr];

        if (vendorId) {
            query += ` AND p.VendorId = ?`;
            params.push(vendorId);
        }

        query += ` GROUP BY p.ID ORDER BY p.Date DESC`;

        const [purchases] = await db.query(query, params);

        // Top purchased items
        const [topPurchasedItems] = await db.query(`
            SELECT 
                i.id,
                i.description,
                c.name as categoryName,
                SUM(pi.Quantity) as totalQuantityPurchased,
                AVG(pi.Price) as avgCost,
                SUM(pi.TotalPrice) as totalSpend
            FROM purchaseitem pi
            JOIN purchase p ON pi.PurchaseId = p.ID
            JOIN items i ON pi.ItemId = i.id
            LEFT JOIN categories c ON i.categoryId = c.id
            WHERE p.Date BETWEEN ? AND ?
            GROUP BY i.id, i.description, c.name
            ORDER BY totalSpend DESC
            LIMIT 15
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

        res.json({
            summary,
            purchases,
            topPurchasedItems
        });
    } catch (err) {
        console.error('Error in getPurchasesReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 5. Inventory Valuation & Stock Health Report
exports.getInventoryValuationReport = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT 
                i.id,
                i.description,
                c.name as categoryName,
                m.name as modelName,
                u.name as unitName,
                COALESCE(i.price, 0) as unitPrice,
                COALESCE(q.onHand, 0) as onHand,
                COALESCE(q.available, 0) as available,
                COALESCE(q.committed, 0) as committed,
                (COALESCE(q.onHand, 0) * COALESCE(i.price, 0)) as totalRetailValuation
            FROM items i
            LEFT JOIN categories c ON i.categoryId = c.id
            LEFT JOIN models m ON i.modelId = m.id
            LEFT JOIN units u ON i.unitId = u.unitId
            LEFT JOIN quantities q ON q.itemsId = i.id
            WHERE i.isService = 0 OR i.isService IS NULL
            ORDER BY totalRetailValuation DESC
        `);

        const summary = rows.reduce((acc, item) => {
            acc.totalSKUs += 1;
            acc.totalOnHandUnits += parseFloat(item.onHand) || 0;
            acc.totalRetailValuation += parseFloat(item.totalRetailValuation) || 0;
            if (item.onHand <= 0) acc.outOfStockCount += 1;
            else if (item.available < 5) acc.lowStockCount += 1;
            return acc;
        }, {
            totalSKUs: 0,
            totalOnHandUnits: 0,
            totalRetailValuation: 0,
            outOfStockCount: 0,
            lowStockCount: 0
        });

        res.json({
            summary,
            items: rows
        });
    } catch (err) {
        console.error('Error in getInventoryValuationReport:', err);
        res.status(500).json({ error: err.message });
    }
};

// 6. Tax & Compliance Report (Output VAT vs Input VAT & Withholding)
exports.getTaxComplianceReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const { startStr, endStr } = parseDateRange(startDate, endDate);

        // Sales Tax (Output VAT & Withholding)
        const [[salesTax]] = await db.query(`
            SELECT 
                COALESCE(SUM(SubPric), 0) as taxableSalesSubtotal,
                COALESCE(SUM(VAT), 0) as outputVAT,
                COALESCE(SUM(Withholding), 0) as totalWithholdingCollected,
                COUNT(ID) as invoiceCount
            FROM sales
            WHERE Date BETWEEN ? AND ?
        `, [startStr, endStr]);

        // Purchases Tax (Input VAT)
        const [[purchasesTax]] = await db.query(`
            SELECT 
                COALESCE(SUM(SubPric), 0) as taxablePurchaseSubtotal,
                COALESCE(SUM(VAT), 0) as inputVAT,
                COUNT(ID) as billCount
            FROM purchase
            WHERE Date BETWEEN ? AND ?
        `, [startStr, endStr]);

        const outputVAT = parseFloat(salesTax.outputVAT) || 0;
        const inputVAT = parseFloat(purchasesTax.inputVAT) || 0;
        const netVATPayable = outputVAT - inputVAT;

        res.json({
            period: { startDate: startStr, endDate: endStr },
            salesTax: {
                taxableSalesSubtotal: parseFloat(salesTax.taxableSalesSubtotal),
                outputVAT,
                totalWithholdingCollected: parseFloat(salesTax.totalWithholdingCollected),
                invoiceCount: salesTax.invoiceCount
            },
            purchasesTax: {
                taxablePurchaseSubtotal: parseFloat(purchasesTax.taxablePurchaseSubtotal),
                inputVAT,
                billCount: purchasesTax.billCount
            },
            netVATPayable
        });
    } catch (err) {
        console.error('Error in getTaxComplianceReport:', err);
        res.status(500).json({ error: err.message });
    }
};
