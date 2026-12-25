const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { requirePermission, requireAdmin } = require('../../../middleware/permissionMiddleware');

router.get('/', requirePermission('users', 'view'), userController.getUsers);
router.get('/roles', requirePermission('users', 'view'), userController.getRoles);
router.post('/roles', requireAdmin, userController.createRole);
router.delete('/roles/:id', requireAdmin, userController.deleteRole);
router.put('/roles/:id', requireAdmin, userController.updateRole);
router.post('/', requirePermission('users', 'add'), userController.createUser);
router.put('/:id', requirePermission('users', 'edit'), userController.updateUser);
router.delete('/:id', requirePermission('users', 'delete'), userController.deleteUser);

module.exports = router;
