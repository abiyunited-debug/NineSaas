const express = require('express');
const router = express.Router();
const c = require('../controllers/partnerController');

// Vendor Types
router.get('/vendortypes', c.getVendorTypes);
router.post('/vendortypes', c.createVendorType);
router.put('/vendortypes/:id', c.updateVendorType);
router.delete('/vendortypes/:id', c.deleteVendorType);

// Customers
router.get('/customers', c.getCustomers);
router.post('/customers/import', c.importCustomers);
router.post('/customers', c.createCustomer);
router.put('/customers/:id', c.updateCustomer);
router.delete('/customers/:id', c.deleteCustomer);

// Vendors
router.get('/vendors', c.getVendors);
router.post('/vendors/import', c.importVendors);
router.post('/vendors', c.createVendor);
router.put('/vendors/:id', c.updateVendor);
router.delete('/vendors/:id', c.deleteVendor);

module.exports = router;
