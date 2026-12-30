const express = require('express');
const router = express.Router();
const c = require('../controllers/deliveryController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', c.getDeliveries);
router.get('/deliverable-sales', c.getDeliverableSales);
router.get('/warehouse-stock', c.getWarehouseStock);

// Unified 4-Type Bincard Queue, Production Stock Slips, Process & History
router.get('/bincard/queue', c.getBincardQueue);
router.get('/bincard/history', c.getBincardHistory);
router.post('/bincard/process', requirePermission('deliveries', 'add'), c.processUnifiedBincard);
router.post('/production-orders', requirePermission('deliveries', 'add'), c.createProductionStockOrder);

router.get('/sale/:saleId', c.getSaleDeliveryStatus);
router.get('/:id', c.getDeliveryById);
router.post('/', requirePermission('deliveries', 'add'), c.createDelivery);
router.post('/:id/return', requirePermission('deliveries', 'edit'), c.returnDelivery);
router.post('/:id/convert-to-sale', requirePermission('deliveries', 'edit'), c.convertDeliveryToSale);
router.put('/:id/sold', requirePermission('deliveries', 'edit'), c.markAsSold);
router.delete('/:id', requirePermission('deliveries', 'delete'), c.deleteDelivery);

module.exports = router;
