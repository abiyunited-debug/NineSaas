const express = require('express');

/**
 * Mounts all Nine HR routes onto an isolated Express router.
 * Mounted by NineSaaS server.js at `/api/hr` behind subdomainResolver + licenseMiddleware + authMiddleware + requireAppType('hr').
 */
function createHRRouter() {
    const router = express.Router();

    router.use('/auth', require('./routes/authRoutes'));
    router.use('/dashboard', require('./routes/dashboardRoutes'));
    router.use('/org', require('./routes/organizationRoutes'));
    router.use('/employees', require('./routes/employeeRoutes'));
    router.use('/leave', require('./routes/leaveRoutes'));
    router.use('/attendance', require('./routes/attendanceRoutes'));
    router.use('/payroll', require('./routes/payrollRoutes'));
    router.use('/reports', require('./routes/reportRoutes'));
    router.use('/users', require('./routes/userRoutes'));
    router.use('/settings', require('./routes/settingsRoutes'));

    router.get('/health', (req, res) => {
        res.json({ status: 'ok', app: 'hr', service: 'Nine HR Multi-Tenant API' });
    });

    return router;
}

module.exports = createHRRouter;
