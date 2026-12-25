const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/reportController');

router.get('/daily-attendance', ctrl.getDailyAttendanceReport);
router.get('/monthly-attendance', ctrl.getMonthlyAttendanceReport);
router.get('/tax-pension', ctrl.getTaxAndPensionReport);
router.get('/leave-liability', ctrl.getLeaveLiabilityReport);
router.get('/alerts', ctrl.getAlertsReport);

module.exports = router;
