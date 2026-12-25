const express = require('express');
const fs = require('fs');
const path = require('path');

/**
 * Mounts all BuildingMGV2 routes onto an isolated Express router.
 * Mounted by server.js at `/api/bmg` behind subdomainResolver + authMiddleware + requireAppType('building').
 */
function createBuildingRouter() {
    const router = express.Router();

    router.use('/license', require('./routes/licenseRoutes'));
    router.use('/auth', require('./routes/authRoutes'));
    router.use('/users', require('./routes/userRoutes'));
    router.use('/settings', require('./routes/settingsRoutes'));
    router.use('/backup', require('./routes/backupRoutes'));
    router.use('/dashboard', require('./routes/dashboardRoutes'));
    router.use('/buildings', require('./routes/buildingRoutes'));
    router.use('/tenants', require('./routes/tenantRoutes'));
    router.use('/contracts', require('./routes/contractRoutes'));
    router.use('/invoices', require('./routes/invoiceRoutes'));
    router.use('/utilities', require('./routes/utilityRoutes'));
    router.use('/payment-methods', require('./routes/paymentMethodRoutes'));

    if (fs.existsSync(path.join(__dirname, 'routes/telegramRoutes.js'))) {
        router.use('/telegram', require('./routes/telegramRoutes'));
    }

    router.get('/health', (req, res) => {
        res.json({ status: 'ok', app: 'building', service: 'BuildingMGV2 Multi-Tenant API' });
    });

    return router;
}

module.exports = createBuildingRouter;
