const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/leaveController');

router.get('/types', ctrl.getLeaveTypes);
router.post('/types', ctrl.createLeaveType);
router.put('/types/:id', ctrl.updateLeaveType);

router.get('/balances', ctrl.getLeaveBalances);
router.post('/preview', ctrl.previewLeaveCalculation);

router.get('/requests', ctrl.getLeaveRequests);
router.post('/requests', ctrl.createLeaveRequest);
router.patch('/requests/:id/status', ctrl.updateLeaveStatus);
router.delete('/requests/:id', ctrl.deleteLeaveRequest);

module.exports = router;
