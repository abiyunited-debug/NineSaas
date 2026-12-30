const express = require('express');
const router = express.Router();
const salesController = require('../controllers/salesController');
const creditController = require('../controllers/creditController');
const customerRequestController = require('../controllers/customerRequestController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

// Payment Methods
// ── Payment Methods (guarded by settings or finance permissions) ──
const requireSettingsOrFinance = (action) => (req, res, next) => {
    const checkSettings = requirePermission('settings', action);
    const checkFinance = requirePermission('finance', action);
    const fakeRes = {
        status: () => ({ json: () => checkFinance(req, res, next) })
    };
    return checkSettings(req, fakeRes, next);
};

router.get('/payment-methods', salesController.getPaymentMethods);
router.post('/payment-methods', requireSettingsOrFinance('add'), salesController.createPaymentMethod);
router.put('/payment-methods/:id', requireSettingsOrFinance('edit'), salesController.updatePaymentMethod);
router.delete('/payment-methods/:id', requireSettingsOrFinance('delete'), salesController.deletePaymentMethod);

// ── Credit Sales ─────────────────────────────────────────────
router.get('/credit/summary', creditController.getCreditSummary);
router.get('/credit', creditController.getCreditSales);
router.get('/credit/:id', creditController.getCreditSaleById);
router.post('/credit', requirePermission('sales', 'add'), creditController.createCreditSale);

// Credit Payments
router.post('/credit/:id/payment', requirePermission('sales', 'add'), creditController.addCreditPayment);
router.delete('/credit/:id/payment/:payId', requirePermission('sales', 'delete'), creditController.deleteCreditPayment);

// ── Sale Deposits ─────────────────────────────────────────────
router.get('/deposits/sale', creditController.getAllSaleDeposits);
router.get('/deposits/sale/:saleId', creditController.getSaleDeposits);
router.post('/deposits/sale', requirePermission('sales', 'add'), creditController.addSaleDeposit);
router.put('/deposits/sale/:depId', requirePermission('sales', 'edit'), creditController.updateSaleDeposit);
router.delete('/deposits/sale/:depId', requirePermission('sales', 'delete'), creditController.deleteSaleDeposit);

// ── Customer Wallet ───────────────────────────────────────────
router.get('/wallet', creditController.getWallet);
router.get('/wallet/customer/:customerId', creditController.getWalletByCustomer);
router.get('/wallet/balance/summary', creditController.getWalletBalanceSummary);
router.post('/wallet', requirePermission('sales', 'add'), creditController.addWalletDeposit);
router.post('/wallet/apply-balance', requirePermission('sales', 'add'), creditController.applyBalanceToCredit);
router.put('/wallet/:walId', requirePermission('sales', 'edit'), creditController.updateWalletDeposit);
router.post('/wallet/:walId/apply', requirePermission('sales', 'add'), creditController.applyWalletToCredit);
router.delete('/wallet/:walId', requirePermission('sales', 'delete'), creditController.deleteWalletDeposit);

// ── Customer Ledger ───────────────────────────────────────────
router.get('/customer-ledger/:customerId', creditController.getCustomerLedger);
router.post('/customer-ledger/:customerId/rebuild', requirePermission('sales', 'edit'), creditController.rebuildCustomerLedger);
router.get('/customer-balances', creditController.getCustomerBalances);

// ── Customer Requests / Demand Inquiries ─────────────────────
router.get('/inquiries', requirePermission('sales', 'view'), customerRequestController.getCustomerRequests);
router.get('/inquiries/unmet-demand', requirePermission('sales', 'view'), customerRequestController.getUnmetDemand);
router.get('/inquiries/:id', requirePermission('sales', 'view'), customerRequestController.getCustomerRequestById);
router.post('/inquiries', requirePermission('sales', 'add'), customerRequestController.createCustomerRequest);
router.put('/inquiries/:id', requirePermission('sales', 'edit'), customerRequestController.updateCustomerRequest);
router.put('/inquiries/:id/status', requirePermission('sales', 'edit'), customerRequestController.updateCustomerRequestStatus);
router.post('/inquiries/:id/followups', requirePermission('sales', 'add'), customerRequestController.addFollowUp);
router.patch('/inquiries/:id/customer', requirePermission('sales', 'edit'), customerRequestController.linkCustomer);
router.patch('/inquiries/:id/items/:lineId/map', requirePermission('sales', 'edit'), customerRequestController.mapLineToCatalog);
router.post('/inquiries/:id/convert/proforma', requirePermission('sales', 'add'), customerRequestController.convertToProforma);
router.post('/inquiries/:id/convert/order', requirePermission('sales', 'add'), customerRequestController.convertToSalesOrder);
router.post('/inquiries/:id/convert/sale', requirePermission('sales', 'add'), customerRequestController.convertToSale);
router.delete('/inquiries/:id', requirePermission('sales', 'delete'), customerRequestController.deleteCustomerRequest);

// ── Sales ─────────────────────────────────────────────────────
router.get('/', salesController.getSales);
router.get('/:id', salesController.getSaleById);
router.post('/', requirePermission('sales', 'add'), salesController.createSale);
router.put('/:id', requirePermission('sales', 'edit'), salesController.updateSale);
router.delete('/:id', requirePermission('sales', 'delete'), salesController.deleteSale);

module.exports = router;
