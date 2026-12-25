const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/payrollController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', requirePermission('payroll', 'view'), ctrl.getPayrollRuns);
router.get('/:id', requirePermission('payroll', 'view'), ctrl.getPayrollRunById);
router.post('/generate', requirePermission('payroll', 'add'), ctrl.generatePayrollRun);
router.put('/items/:itemId', requirePermission('payroll', 'edit'), ctrl.updatePayrollItem);
router.patch('/:id/status', requirePermission('payroll', 'edit'), ctrl.updatePayrollStatus);
router.delete('/:id', requirePermission('payroll', 'delete'), ctrl.deletePayrollRun);

module.exports = router;
