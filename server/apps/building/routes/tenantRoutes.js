const express = require('express');
const router = express.Router();
const { requirePermission } = require('../../../middleware/permissionMiddleware');
const {
    getTenants, getTenantById, createTenant, updateTenant, deleteTenant
} = require('../controllers/tenantController');

router.get('/', requirePermission('tenants', 'view'), getTenants);
router.get('/:id', requirePermission('tenants', 'view'), getTenantById);
router.post('/', requirePermission('tenants', 'add'), createTenant);
router.put('/:id', requirePermission('tenants', 'edit'), updateTenant);
router.delete('/:id', requirePermission('tenants', 'delete'), deleteTenant);

module.exports = router;
