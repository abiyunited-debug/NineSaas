const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/sales', requirePermission('reports', 'view'), reportController.getSalesReport);
router.get('/top-selling', requirePermission('reports', 'view'), reportController.getTopSellingReport);
router.get('/proforma-conversion', requirePermission('reports', 'view'), reportController.getProformaConversionReport);
router.get('/purchases', requirePermission('reports', 'view'), reportController.getPurchasesReport);
router.get('/inventory-valuation', requirePermission('reports', 'view'), reportController.getInventoryValuationReport);
router.get('/tax-compliance', requirePermission('reports', 'view'), reportController.getTaxComplianceReport);
router.get('/ar-ap-aging', requirePermission('reports', 'view'), reportController.getArApAgingReport);
router.get('/reorder-dead-stock', requirePermission('reports', 'view'), reportController.getReorderDeadStockReport);
router.get('/cash-flow', requirePermission('reports', 'view'), reportController.getCashFlowReport);

module.exports = router;
