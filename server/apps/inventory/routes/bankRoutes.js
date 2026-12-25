const express = require('express');
const router = express.Router();
const bankController = require('../controllers/bankController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

// Accounts
router.get('/accounts', bankController.getAccounts);
router.post('/accounts', requirePermission('settings', 'add'), bankController.createAccount);
router.put('/accounts/:id', requirePermission('settings', 'edit'), bankController.updateAccount);
router.delete('/accounts/:id', requirePermission('settings', 'delete'), bankController.deleteAccount);

// Statement / Ledger
router.get('/ledger/:accountId', bankController.getBankLedger);
router.put('/ledger/:id/reconcile', bankController.toggleReconcile);

// Transactions & Transfers
router.post('/transactions', bankController.addTransaction);
router.post('/transfers', bankController.addTransfer);
router.delete('/transactions/:id', bankController.deleteTransaction);

// Categories (Dynamic)
router.get('/categories', bankController.getCategories);
router.post('/categories', bankController.addCategory);
router.delete('/categories/:id', bankController.deleteCategory);

// Summary & Sync
router.get('/summary', bankController.getFinanceSummary);
router.post('/sync-historical', requirePermission('settings', 'edit'), bankController.syncHistoricalRecords);

module.exports = router;

