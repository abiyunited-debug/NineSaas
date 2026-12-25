const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/payrollController');

router.get('/', ctrl.getPayrollRuns);
router.get('/:id', ctrl.getPayrollRunById);
router.post('/generate', ctrl.generatePayrollRun);
router.put('/items/:itemId', ctrl.updatePayrollItem);
router.patch('/:id/status', ctrl.updatePayrollStatus);
router.delete('/:id', ctrl.deletePayrollRun);

module.exports = router;
