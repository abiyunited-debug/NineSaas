const express = require('express');
const router = express.Router();
const { requirePermission } = require('../../../middleware/permissionMiddleware');
const {
    getInvoices, getInvoiceById, createInvoice, updateInvoice, payInvoice, deleteInvoice,
    notifyDueInvoicesTelegram, notifyDueInvoicesSms
} = require('../controllers/invoiceController');

router.get('/', requirePermission('invoices', 'view'), getInvoices);
router.post('/notify-telegram', requirePermission('invoices', 'edit'), notifyDueInvoicesTelegram);
router.post('/notify-telegram/:id', requirePermission('invoices', 'edit'), notifyDueInvoicesTelegram);
router.post('/notify-sms', requirePermission('invoices', 'edit'), notifyDueInvoicesSms);
router.post('/notify-sms/:id', requirePermission('invoices', 'edit'), notifyDueInvoicesSms);
router.get('/:id', requirePermission('invoices', 'view'), getInvoiceById);
router.post('/', requirePermission('invoices', 'add'), createInvoice);
router.put('/:id', requirePermission('invoices', 'edit'), updateInvoice);
router.put('/:id/pay', requirePermission('invoices', 'edit'), payInvoice);
router.delete('/:id', requirePermission('invoices', 'delete'), deleteInvoice);

module.exports = router;
