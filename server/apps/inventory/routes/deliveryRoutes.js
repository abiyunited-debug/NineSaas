const express = require('express');
const router = express.Router();
const c = require('../controllers/deliveryController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', c.getDeliveries);
router.get('/deliverable-sales', c.getDeliverableSales);
router.get('/warehouse-stock', c.getWarehouseStock);
router.get('/sale/:saleId', c.getSaleDeliveryStatus);
router.get('/:id', c.getDeliveryById);
router.post('/', requirePermission('deliveries', 'add'), c.createDelivery);
router.post('/:id/return', requirePermission('deliveries', 'edit'), c.returnDelivery);
router.put('/:id/sold', requirePermission('deliveries', 'edit'), c.markAsSold);
router.delete('/:id', requirePermission('deliveries', 'delete'), c.deleteDelivery);

module.exports = router;
