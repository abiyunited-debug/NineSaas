const express = require('express');
const router = express.Router();
const c = require('../controllers/proformaController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', c.getProformas);
router.get('/:id', c.getProformaById);
router.post('/', requirePermission('sales', 'add'), c.createProforma);
router.put('/:id', requirePermission('sales', 'edit'), c.updateProforma);
router.delete('/:id', requirePermission('sales', 'delete'), c.deleteProforma);
router.put('/:id/status', requirePermission('sales', 'edit'), c.updateProformaStatus);

module.exports = router;
