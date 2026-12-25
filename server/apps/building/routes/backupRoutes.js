const express = require('express');
const router = express.Router();
const backupController = require('../controllers/backupController');

router.get('/export', backupController.exportDatabase);
router.post('/import', backupController.importDatabase);

module.exports = router;
