const db = require('../config/db');

exports.getDashboardData = async (req, res) => {
    try {
        const [[buildingCount]] = await db.query('SELECT COUNT(*) as count FROM buildings');
        const [[unitStats]] = await db.query(`
            SELECT 
                COUNT(CASE WHEN isArchived = 0 THEN 1 END) as totalUnits,
                COUNT(CASE WHEN isArchived = 1 THEN 1 END) as archivedUnits,
                SUM(CASE WHEN isArchived = 0 AND status = 'Occupied' THEN 1 ELSE 0 END) as occupiedUnits,
                SUM(CASE WHEN isArchived = 0 AND status = 'Available' THEN 1 ELSE 0 END) as availableUnits,
                SUM(CASE WHEN isArchived = 0 AND status = 'Maintenance' THEN 1 ELSE 0 END) as maintenanceUnits
            FROM units
        `);
        const [[tenantCount]] = await db.query('SELECT COUNT(*) as count FROM tenants');
        const [[contractStats]] = await db.query(`
            SELECT 
                COUNT(*) as totalContracts,
                SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as activeContracts,
                SUM(CASE WHEN status = 'Active' AND DATEDIFF(endDate, CURDATE()) <= 30 AND DATEDIFF(endDate, CURDATE()) >= 0 THEN 1 ELSE 0 END) as expiringSoon
            FROM contracts
        `);
        const [[invoiceStats]] = await db.query(`
            SELECT 
                COUNT(*) as totalInvoices,
                SUM(total) as totalInvoiced,
                SUM(CASE WHEN status = 'Paid' THEN total ELSE 0 END) as totalCollected,
                SUM(CASE WHEN status = 'Unpaid' THEN total ELSE 0 END) as totalPending
            FROM invoices
        `);
        const [[utilityStats]] = await db.query(`
            SELECT 
                COUNT(*) as totalUtilityBills,
                SUM(amount) as totalAmount,
                SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END) as paidAmount,
                SUM(CASE WHEN status = 'Unpaid' THEN amount ELSE 0 END) as unpaidAmount
            FROM utility_bills
        `);

        // Next Payment Due summary & stats (<= 15 days or overdue, excluding superseded Paid installments)
        const [[duePaymentStats]] = await db.query(`
            SELECT 
                MIN(CASE WHEN i.dueDate >= CURDATE() THEN i.dueDate END) as nextDueDate,
                MIN(CASE WHEN i.dueDate < CURDATE() THEN i.dueDate END) as oldestOverdueDate,
                COUNT(CASE WHEN DATEDIFF(i.dueDate, CURDATE()) <= 15 THEN 1 END) as dueSoonCount,
                COUNT(CASE WHEN DATEDIFF(i.dueDate, CURDATE()) < 0 THEN 1 END) as overdueCount,
                SUM(CASE WHEN DATEDIFF(i.dueDate, CURDATE()) <= 15 THEN i.total ELSE 0 END) as dueSoonAmount
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            WHERE i.status != 'Cancelled'
              AND i.dueDate IS NOT NULL
              AND NOT (
                  i.status = 'Paid' AND (
                      c.renewedToContractId IS NOT NULL
                      OR EXISTS (
                          SELECT 1 FROM invoices i2
                          WHERE i2.contractId = i.contractId
                            AND i2.status != 'Cancelled'
                            AND i2.id != i.id
                            AND (i2.dueDate > i.dueDate OR (i2.dueDate = i.dueDate AND i2.id > i.id))
                      )
                  )
              )
        `);

        // Next single payment due (nearest upcoming or overdue)
        const [nextPaymentRows] = await db.query(`
            SELECT i.id, i.invoiceNumber, i.dueDate, i.total, i.month, i.status,
                   DATEDIFF(i.dueDate, CURDATE()) as daysUntilDue,
                   t.companyName as tenantName, t.contactPhone as tenantPhone,
                   u.name as unitName, b.name as buildingName
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            WHERE i.status != 'Cancelled'
              AND i.dueDate IS NOT NULL
              AND NOT (
                  i.status = 'Paid' AND (
                      c.renewedToContractId IS NOT NULL
                      OR EXISTS (
                          SELECT 1 FROM invoices i2
                          WHERE i2.contractId = i.contractId
                            AND i2.status != 'Cancelled'
                            AND i2.id != i.id
                            AND (i2.dueDate > i.dueDate OR (i2.dueDate = i.dueDate AND i2.id > i.id))
                      )
                  )
              )
            ORDER BY 
                CASE WHEN i.dueDate >= CURDATE() THEN 0 ELSE 1 END,
                i.dueDate ASC
            LIMIT 1
        `);

        // Invoices Due Soon (next 15 days or overdue)
        const [upcomingDueInvoices] = await db.query(`
            SELECT i.id, i.invoiceNumber, i.month, i.dueDate, i.total, i.status,
                   DATEDIFF(i.dueDate, CURDATE()) as daysUntilDue,
                   t.companyName as tenantName, t.contactPhone as tenantPhone,
                   u.name as unitName, b.name as buildingName
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            WHERE i.status != 'Cancelled'
              AND i.dueDate IS NOT NULL
              AND DATEDIFF(i.dueDate, CURDATE()) <= 15
              AND NOT (
                  i.status = 'Paid' AND (
                      c.renewedToContractId IS NOT NULL
                      OR EXISTS (
                          SELECT 1 FROM invoices i2
                          WHERE i2.contractId = i.contractId
                            AND i2.status != 'Cancelled'
                            AND i2.id != i.id
                            AND (i2.dueDate > i.dueDate OR (i2.dueDate = i.dueDate AND i2.id > i.id))
                      )
                  )
              )
            ORDER BY i.dueDate ASC
            LIMIT 5
        `);

        // Recent Invoices (including dueDate & daysUntilDue)
        const [recentInvoices] = await db.query(`
            SELECT i.id, i.invoiceNumber, i.month, i.dueDate, i.total, i.status, i.invoiceDate,
                   DATEDIFF(i.dueDate, CURDATE()) as daysUntilDue,
                   t.companyName as tenantName, u.name as unitName, b.name as buildingName
            FROM invoices i
            JOIN contracts c ON i.contractId = c.id
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            ORDER BY i.id DESC
            LIMIT 5
        `);

        // Expiring Contracts List
        const [expiringContracts] = await db.query(`
            SELECT c.id, c.contractNumber, c.endDate, c.unitPrice,
                   DATEDIFF(c.endDate, CURDATE()) as daysRemaining,
                   t.companyName as tenantName, t.contactPhone as tenantPhone,
                   u.name as unitName, b.name as buildingName
            FROM contracts c
            JOIN units u ON c.unitId = u.id
            JOIN buildings b ON u.buildingId = b.id
            JOIN tenants t ON c.tenantId = t.id
            WHERE c.status = 'Active' AND DATEDIFF(c.endDate, CURDATE()) <= 30
            ORDER BY c.endDate ASC
            LIMIT 5
        `);

        const totalUnits = unitStats?.totalUnits || 0;
        const occupiedUnits = unitStats?.occupiedUnits || 0;
        const occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0;

        res.json({
            metrics: {
                totalBuildings: buildingCount?.count || 0,
                totalUnits,
                occupiedUnits,
                availableUnits: unitStats?.availableUnits || 0,
                maintenanceUnits: unitStats?.maintenanceUnits || 0,
                occupancyRate,
                totalTenants: tenantCount?.count || 0,
                activeContracts: contractStats?.activeContracts || 0,
                expiringSoon: contractStats?.expiringSoon || 0,
                totalInvoiced: invoiceStats?.totalInvoiced || 0,
                totalCollected: invoiceStats?.totalCollected || 0,
                totalPending: invoiceStats?.totalPending || 0,
                unpaidUtilities: utilityStats?.unpaidAmount || 0,
                // Next Payment Due metrics
                nextPayment: nextPaymentRows.length > 0 ? nextPaymentRows[0] : null,
                nextDueDate: duePaymentStats?.nextDueDate || null,
                dueSoonCount: Number(duePaymentStats?.dueSoonCount || 0),
                overdueCount: Number(duePaymentStats?.overdueCount || 0),
                dueSoonAmount: Number(duePaymentStats?.dueSoonAmount || 0),
                systemStatus: 'Online'
            },
            recentInvoices,
            expiringContracts,
            upcomingDueInvoices
        });
    } catch (e) {
        console.error('Dashboard data error:', e);
        res.status(500).json({ error: e.message });
    }
};
