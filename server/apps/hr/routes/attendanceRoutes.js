const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/attendanceController');
const bridge = require('../controllers/bridgeController');

router.get('/daily', ctrl.getDailyAttendance);
router.post('/manual', ctrl.saveManualAttendance);
router.post('/import', ctrl.importAttendanceRows);
router.get('/imports', ctrl.getImportBatches);
router.delete('/imports/:id', ctrl.rollbackImportBatch);
router.get('/template', ctrl.downloadTemplate);

// ZKTeco Local Bridge Agent routes
router.get('/bridge/config', bridge.getBridgeConfig);
router.post('/bridge/regenerate-token', bridge.regenerateSyncToken);
router.delete('/bridge/devices/:id', bridge.deleteBridgeDevice);
router.get('/bridge/download', bridge.downloadBridgeAgent);
router.post('/bridge/ping', bridge.bridgePing);
router.post('/bridge/sync', bridge.bridgeSyncPunches);
router.post('/bridge/sync-users', bridge.bridgeSyncUsers);

// Biometric Machine User Command Queue (Admin JWT + Bridge X-Sync-Token)
router.get('/bridge/commands', bridge.getMachineCommands);
router.post('/bridge/commands', bridge.queueEmployeeMachineCommand);
router.post('/bridge/commands/bulk-push', bridge.queueBulkPushEmployees);
router.post('/bridge/commands/:id/retry', bridge.retryMachineCommand);
router.delete('/bridge/commands/:id', bridge.deleteMachineCommand);
router.get('/bridge/commands/pending', bridge.bridgeGetPendingCommands);
router.post('/bridge/commands/:id/result', bridge.bridgeReportCommandResult);

module.exports = router;
