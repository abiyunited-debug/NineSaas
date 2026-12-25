const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/organizationController');

router.get('/departments', ctrl.getDepartments);
router.post('/departments', ctrl.createDepartment);
router.put('/departments/:id', ctrl.updateDepartment);
router.delete('/departments/:id', ctrl.deleteDepartment);

router.get('/positions', ctrl.getPositions);
router.post('/positions', ctrl.createPosition);
router.put('/positions/:id', ctrl.updatePosition);
router.delete('/positions/:id', ctrl.deletePosition);

router.get('/shifts', ctrl.getShifts);
router.post('/shifts', ctrl.createShift);
router.put('/shifts/:id', ctrl.updateShift);
router.delete('/shifts/:id', ctrl.deleteShift);
router.post('/shifts/:id/assign', ctrl.assignEmployeesToShift);

router.get('/holidays', ctrl.getHolidays);
router.post('/holidays', ctrl.createHoliday);
router.delete('/holidays/:id', ctrl.deleteHoliday);

module.exports = router;
