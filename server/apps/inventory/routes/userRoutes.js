const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { requirePermission, requireAdmin } = require('../../../middleware/permissionMiddleware');

// Minimal authenticated lookup for salesperson / assignee dropdowns (no users:view needed)
router.get('/lookup', userController.getUserLookup);

// Roles
router.get('/roles', requirePermission('users', 'view'), userController.getRoles);
router.post('/roles', requireAdmin, userController.createRole);
router.put('/roles/:id', requireAdmin, userController.updateRole);
router.delete('/roles/:id', requireAdmin, userController.deleteRole);

// Users
router.get('/', requirePermission('users', 'view'), userController.getUsers);
router.get('/:id/audit-summary', requirePermission('users', 'view'), userController.getUserAuditSummary);
router.post('/', requirePermission('users', 'add'), userController.createUser);
router.put('/:id', requirePermission('users', 'edit'), userController.updateUser);
router.patch('/:id/status', requirePermission('users', 'edit'), userController.toggleUserStatus);
router.delete('/:id', requirePermission('users', 'delete'), userController.deleteUser);

module.exports = router;
