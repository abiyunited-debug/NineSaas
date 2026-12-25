const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/settingsController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', ctrl.getSettings);
router.put('/', requirePermission('settings', 'edit'), ctrl.updateSettings);
router.patch('/punch-mode', requirePermission('settings', 'edit'), ctrl.updatePunchMode);
router.post('/recompute-brackets', requirePermission('settings', 'edit'), ctrl.recomputeTaxBrackets);
router.post('/preview-tax', requirePermission('settings', 'view'), ctrl.previewTaxCalculation);

module.exports = router;
