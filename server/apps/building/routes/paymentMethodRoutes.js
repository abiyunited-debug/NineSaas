const express = require('express');
const router = express.Router();
const {
    getPaymentMethods, createPaymentMethod, updatePaymentMethod, deletePaymentMethod
} = require('../controllers/paymentMethodController');

router.get('/', getPaymentMethods);
router.post('/', createPaymentMethod);
router.put('/:id', updatePaymentMethod);
router.delete('/:id', deletePaymentMethod);

module.exports = router;
