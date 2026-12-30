const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', requirePermission('dashboard', 'view'), dashboardController.getDashboardData);
router.get('/drilldown', requirePermission('dashboard', 'view'), dashboardController.getDrilldownData);

module.exports = router;
