const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/employeeController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', requirePermission('employees', 'view'), ctrl.getEmployees);
router.get('/next-code', requirePermission('employees', 'view'), ctrl.getNextEmployeeCode);
router.post('/', requirePermission('employees', 'add'), ctrl.createEmployee);
router.put('/:id', requirePermission('employees', 'edit'), ctrl.updateEmployee);
router.delete('/:id', requirePermission('employees', 'delete'), ctrl.deleteEmployee);

module.exports = router;
