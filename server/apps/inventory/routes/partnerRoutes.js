const express = require('express');
const router = express.Router();
const c = require('../controllers/partnerController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

// Vendor Types
router.get('/vendortypes', requirePermission('partners', 'view'), c.getVendorTypes);
router.post('/vendortypes', requirePermission('partners', 'add'), c.createVendorType);
router.put('/vendortypes/:id', requirePermission('partners', 'edit'), c.updateVendorType);
router.delete('/vendortypes/:id', requirePermission('partners', 'delete'), c.deleteVendorType);

// Customers
router.get('/customers', requirePermission('partners', 'view'), c.getCustomers);
router.get('/customers/:id/activity', requirePermission('partners', 'view'), c.getCustomerActivity);
router.post('/customers/import', requirePermission('partners', 'add'), c.importCustomers);
router.post('/customers', requirePermission('partners', 'add'), c.createCustomer);
router.put('/customers/:id', requirePermission('partners', 'edit'), c.updateCustomer);
router.patch('/customers/:id/archive', requirePermission('partners', 'edit'), c.archiveCustomer);
router.delete('/customers/:id', requirePermission('partners', 'delete'), c.deleteCustomer);

// Vendors
router.get('/vendors', requirePermission('partners', 'view'), c.getVendors);
router.get('/vendors/:id/activity', requirePermission('partners', 'view'), c.getVendorActivity);
router.post('/vendors/import', requirePermission('partners', 'add'), c.importVendors);
router.post('/vendors', requirePermission('partners', 'add'), c.createVendor);
router.put('/vendors/:id', requirePermission('partners', 'edit'), c.updateVendor);
router.patch('/vendors/:id/archive', requirePermission('partners', 'edit'), c.archiveVendor);
router.delete('/vendors/:id', requirePermission('partners', 'delete'), c.deleteVendor);

module.exports = router;
