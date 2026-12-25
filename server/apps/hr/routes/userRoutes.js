const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/userController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', requirePermission('users', 'view'), ctrl.getUsers);
router.post('/', requirePermission('users', 'add'), ctrl.createUser);
router.put('/:id', requirePermission('users', 'edit'), ctrl.updateUser);
router.delete('/:id', requirePermission('users', 'delete'), ctrl.deleteUser);
router.get('/roles', requirePermission('users', 'view'), ctrl.getRoles);

module.exports = router;
