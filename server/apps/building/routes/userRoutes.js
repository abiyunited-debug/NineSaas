const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');

router.get('/', userController.getUsers);
router.get('/roles', userController.getRoles);
router.post('/roles', userController.createRole);
router.delete('/roles/:id', userController.deleteRole);
router.put('/roles/:id', userController.updateRole);
router.post('/', userController.createUser);
router.put('/:id', userController.updateUser);
router.delete('/:id', userController.deleteUser);

module.exports = router;
