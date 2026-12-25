const express = require('express');
const router = express.Router();
const productionController = require('../controllers/productionController');

// Metrics
router.get('/metrics', productionController.getProductionMetrics);

// Production Orders CRUD
router.get('/', productionController.getProductionOrders);
router.get('/:id', productionController.getProductionOrderById);
router.post('/', productionController.createProductionOrder);
router.put('/:id', productionController.updateProductionOrder);

// Workflow Actions
router.post('/:id/issue', productionController.issueRawMaterials);
router.post('/:id/finish', productionController.finishProduction);
router.post('/:id/complete', productionController.completeProduction);
router.delete('/:id', productionController.cancelProductionOrder);

module.exports = router;
