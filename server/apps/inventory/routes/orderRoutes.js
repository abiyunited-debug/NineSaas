const express = require('express');
const router = express.Router();
const c = require('../controllers/orderController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', c.getOrders);
router.get('/:id', c.getOrderById);
router.post('/', requirePermission('sales', 'add'), c.createOrder);
router.put('/:id', requirePermission('sales', 'edit'), c.updateOrder);
router.delete('/:id', requirePermission('sales', 'delete'), c.deleteOrder);
router.put('/:id/status', requirePermission('sales', 'edit'), c.updateOrderStatus);

module.exports = router;
