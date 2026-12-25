const express = require('express');
const router = express.Router();
const {
    getInvoices, getInvoiceById, createInvoice, updateInvoice, payInvoice, deleteInvoice,
    notifyDueInvoicesTelegram, notifyDueInvoicesSms
} = require('../controllers/invoiceController');

router.get('/', getInvoices);
router.post('/notify-telegram', notifyDueInvoicesTelegram);
router.post('/notify-telegram/:id', notifyDueInvoicesTelegram);
router.post('/notify-sms', notifyDueInvoicesSms);
router.post('/notify-sms/:id', notifyDueInvoicesSms);
router.get('/:id', getInvoiceById);
router.post('/', createInvoice);
router.put('/:id', updateInvoice);
router.put('/:id/pay', payInvoice);
router.delete('/:id', deleteInvoice);

module.exports = router;
