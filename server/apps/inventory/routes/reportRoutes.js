const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');

router.get('/sales', reportController.getSalesReport);
router.get('/top-selling', reportController.getTopSellingReport);
router.get('/proforma-conversion', reportController.getProformaConversionReport);
router.get('/purchases', reportController.getPurchasesReport);
router.get('/inventory-valuation', reportController.getInventoryValuationReport);
router.get('/tax-compliance', reportController.getTaxComplianceReport);

module.exports = router;
