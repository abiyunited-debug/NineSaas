const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

router.post('/login', authController.login);
router.get('/me', authController.getMe);
router.post('/switch-app', authController.switchApp);
router.get('/tenant-app-roles', authController.getTenantAppRoles);

module.exports = router;
