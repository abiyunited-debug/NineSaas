const express = require('express');
const router = express.Router();
const {
    getUtilityBills, getUtilityBillById, createUtilityBill, updateUtilityBill, payUtilityBill, deleteUtilityBill,
    getUtilityTypes, createUtilityType, updateUtilityType, deleteUtilityType
} = require('../controllers/utilityController');

// Utility Types Table Routes
router.get('/types', getUtilityTypes);
router.post('/types', createUtilityType);
router.put('/types/:id', updateUtilityType);
router.delete('/types/:id', deleteUtilityType);

// Utility Bills Routes
router.get('/', getUtilityBills);
router.get('/:id', getUtilityBillById);
router.post('/', createUtilityBill);
router.put('/:id', updateUtilityBill);
router.put('/:id/pay', payUtilityBill);
router.delete('/:id', deleteUtilityBill);

module.exports = router;
