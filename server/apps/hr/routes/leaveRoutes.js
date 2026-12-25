const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/leaveController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/types', requirePermission('leave', 'view'), ctrl.getLeaveTypes);
router.post('/types', requirePermission('leave', 'add'), ctrl.createLeaveType);
router.put('/types/:id', requirePermission('leave', 'edit'), ctrl.updateLeaveType);

router.get('/balances', requirePermission('leave', 'view'), ctrl.getLeaveBalances);
router.post('/preview', requirePermission('leave', 'view'), ctrl.previewLeaveCalculation);

router.get('/requests', requirePermission('leave', 'view'), ctrl.getLeaveRequests);
router.post('/requests', requirePermission('leave', 'add'), ctrl.createLeaveRequest);
router.patch('/requests/:id/status', requirePermission('leave', 'edit'), ctrl.updateLeaveStatus);
router.delete('/requests/:id', requirePermission('leave', 'delete'), ctrl.deleteLeaveRequest);

module.exports = router;
