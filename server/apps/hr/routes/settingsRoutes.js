const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/settingsController');

router.get('/', ctrl.getSettings);
router.put('/', ctrl.updateSettings);
router.patch('/punch-mode', ctrl.updatePunchMode);
router.post('/recompute-brackets', ctrl.recomputeTaxBrackets);
router.post('/preview-tax', ctrl.previewTaxCalculation);

module.exports = router;
