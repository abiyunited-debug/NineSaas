const express = require('express');

/**
 * Mounts all Nine Inventory routes onto an isolated Express router.
 * Mounted by NineSaaS server.js at `/api/inv` (and optional `/api` alias)
 * behind subdomainResolver + licenseMiddleware + authMiddleware + requireAppType('inventory').
 */
function createInventoryRouter() {
    const router = express.Router();

    router.use('/license', require('./routes/licenseRoutes'));
    router.use('/auth', require('./routes/authRoutes'));
    router.use('/users', require('./routes/userRoutes'));
    router.use('/inventory', require('./routes/inventoryRoutes'));
    router.use('/sales', require('./routes/salesRoutes'));
    router.use('/purchases', require('./routes/purchaseRoutes'));
    router.use('/partners', require('./routes/partnerRoutes'));
    router.use('/deliveries', require('./routes/deliveryRoutes'));
    router.use('/orders', require('./routes/orderRoutes'));
    router.use('/proformas', require('./routes/proformaRoutes'));
    router.use('/production', require('./routes/productionRoutes'));
    router.use('/settings', require('./routes/settingsRoutes'));
    router.use('/backup', require('./routes/backupRoutes'));
    router.use('/dashboard', require('./routes/dashboardRoutes'));
    router.use('/tickets', require('./routes/ticketRoutes'));
    router.use('/telegram', require('./routes/telegramRoutes'));
    router.use('/reports', require('./routes/reportRoutes'));
    router.use('/finance', require('./routes/bankRoutes'));

    router.get('/health', (req, res) => {
        res.json({ status: 'ok', app: 'inventory', service: 'Nine Inventory Multi-Tenant API' });
    });

    return router;
}

module.exports = createInventoryRouter;
