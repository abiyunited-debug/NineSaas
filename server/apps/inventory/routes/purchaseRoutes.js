const express = require('express');
const router = express.Router();
const purchaseController = require('../controllers/purchaseController');
const vendorCreditController = require('../controllers/vendorCreditController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

router.get('/', purchaseController.getPurchases);
router.post('/', requirePermission('purchases', 'add'), purchaseController.createPurchase);

// --- VENDOR BALANCES, DEPOSITS, WALLET, LEDGER ---
router.get('/vendor-balances/overview', vendorCreditController.getVendorBalances);
router.get('/vendor-ledger/:vendorId', vendorCreditController.getVendorLedger);
router.post('/vendor-ledger/:vendorId/rebuild', requirePermission('purchases', 'edit'), vendorCreditController.rebuildVendorLedger);
router.get('/vendors/:vendorId/statement', vendorCreditController.getVendorLedger);
router.post('/vendors/:vendorId/recalculate-ledger', requirePermission('purchases', 'edit'), vendorCreditController.rebuildVendorLedger);
router.post('/deposits/purchase', requirePermission('purchases', 'add'), vendorCreditController.addPurchaseDeposit);
router.get('/deposits/purchase', vendorCreditController.getPurchaseDeposits);
router.put('/deposits/purchase/:depId', requirePermission('purchases', 'edit'), vendorCreditController.updatePurchaseDeposit);
router.delete('/deposits/purchase/:depId', requirePermission('purchases', 'delete'), vendorCreditController.deletePurchaseDeposit);
router.post('/wallet/vendor', requirePermission('purchases', 'add'), vendorCreditController.addVendorWalletDeposit);
router.get('/wallet/vendor', vendorCreditController.getVendorWalletDeposits);
router.put('/wallet/vendor/:walId', requirePermission('purchases', 'edit'), vendorCreditController.updateVendorWalletDeposit);
router.delete('/wallet/vendor/:walId', requirePermission('purchases', 'delete'), vendorCreditController.deleteVendorWalletDeposit);
router.post('/wallet/apply-balance', requirePermission('purchases', 'add'), vendorCreditController.applyVendorWalletBalance);
router.get('/wallet/balance/summary/:vendorId', vendorCreditController.getVendorWalletSummary);

// --- VENDOR CREDITS ---
router.get('/credits', vendorCreditController.getVendorCredits);
router.get('/credits/summary', vendorCreditController.getVendorCreditSummary);
router.get('/credit/:id', vendorCreditController.getVendorCreditById);

// --- DYNAMIC ID ROUTES (MUST BE AT THE END) ---
router.get('/:id', purchaseController.getPurchaseById);
router.put('/:id', requirePermission('purchases', 'edit'), purchaseController.updatePurchase);
router.delete('/:id', requirePermission('purchases', 'delete'), purchaseController.deletePurchase);

module.exports = router;
