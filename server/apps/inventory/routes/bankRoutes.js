const express = require('express');
const router = express.Router();
const bankController = require('../controllers/bankController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

// Accounts
router.get('/accounts', requirePermission('finance', 'view'), bankController.getAccounts);
router.post('/accounts', requirePermission('finance', 'add'), bankController.createAccount);
router.put('/accounts/:id', requirePermission('finance', 'edit'), bankController.updateAccount);
router.delete('/accounts/:id', requirePermission('finance', 'delete'), bankController.deleteAccount);

// Statement / Ledger (supports 'all' consolidated cashbook or specific accountId)
router.get('/ledger/all', requirePermission('finance', 'view'), (req, res, next) => {
    req.params.accountId = 'all';
    return bankController.getBankLedger(req, res, next);
});
router.get('/ledger/:accountId', requirePermission('finance', 'view'), bankController.getBankLedger);
router.put('/ledger/:id/reconcile', requirePermission('finance', 'edit'), bankController.toggleReconcile);
router.post('/ledger/:accountId/recalculate', requirePermission('finance', 'edit'), bankController.recalculateAccountLedger);

// Transactions & Transfers
router.post('/transactions', requirePermission('finance', 'add'), bankController.addTransaction);
router.post('/transfers', requirePermission('finance', 'add'), bankController.addTransfer);
router.delete('/transactions/:id', requirePermission('finance', 'delete'), bankController.deleteTransaction);

// Categories (Dynamic)
router.get('/categories', requirePermission('finance', 'view'), bankController.getCategories);
router.post('/categories', requirePermission('finance', 'add'), bankController.addCategory);
router.put('/categories/:id', requirePermission('finance', 'edit'), bankController.updateCategory);
router.delete('/categories/:id', requirePermission('finance', 'delete'), bankController.deleteCategory);

// Summary & Sync
router.get('/summary', requirePermission('finance', 'view'), bankController.getFinanceSummary);
router.post('/sync-historical', requirePermission('finance', 'edit'), bankController.syncHistoricalRecords);

module.exports = router;
