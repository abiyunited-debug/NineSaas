const express = require('express');
const router = express.Router();
const backupController = require('../controllers/backupController');
const { requireAdmin } = require('../../../middleware/permissionMiddleware');

router.get('/export', requireAdmin, backupController.exportDatabase);
router.post('/import', requireAdmin, backupController.importDatabase);
router.get('/history', requireAdmin, backupController.getBackupHistory);
router.get('/stats', requireAdmin, backupController.getBackupStats);

module.exports = router;
