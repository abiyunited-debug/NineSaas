const express = require('express');
const router = express.Router();
const inv = require('../controllers/inventoryController');
const { requirePermission } = require('../../../middleware/permissionMiddleware');

// Categories
router.get('/categories', inv.getCategories);
router.post('/categories/bulk', requirePermission('inventory', 'add'), inv.createCategoriesBulk);
router.post('/categories', requirePermission('inventory', 'add'), inv.createCategory);
router.put('/categories/:id', requirePermission('inventory', 'edit'), inv.updateCategory);
router.delete('/categories/:id', requirePermission('inventory', 'delete'), inv.deleteCategory);

// Item Types
router.get('/itemtypes', inv.getItemTypes);
router.post('/itemtypes/bulk', requirePermission('inventory', 'add'), inv.createItemTypesBulk);
router.post('/itemtypes', requirePermission('inventory', 'add'), inv.createItemType);
router.put('/itemtypes/:id', requirePermission('inventory', 'edit'), inv.updateItemType);
router.delete('/itemtypes/:id', requirePermission('inventory', 'delete'), inv.deleteItemType);

// Models
router.get('/models', inv.getModels);
router.post('/models/bulk', requirePermission('inventory', 'add'), inv.createModelsBulk);
router.post('/models', requirePermission('inventory', 'add'), inv.createModel);
router.put('/models/:id', requirePermission('inventory', 'edit'), inv.updateModel);
router.delete('/models/:id', requirePermission('inventory', 'delete'), inv.deleteModel);

// Sizes
router.get('/sizes', inv.getSizes);
router.post('/sizes/bulk', requirePermission('inventory', 'add'), inv.createSizesBulk);
router.post('/sizes', requirePermission('inventory', 'add'), inv.createSize);
router.put('/sizes/:id', requirePermission('inventory', 'edit'), inv.updateSize);
router.delete('/sizes/:id', requirePermission('inventory', 'delete'), inv.deleteSize);

// Codes
router.get('/codes', inv.getCodes);
router.post('/codes/bulk', requirePermission('inventory', 'add'), inv.createCodesBulk);
router.post('/codes', requirePermission('inventory', 'add'), inv.createCode);
router.put('/codes/:id', requirePermission('inventory', 'edit'), inv.updateCode);
router.delete('/codes/:id', requirePermission('inventory', 'delete'), inv.deleteCode);

// Units
router.get('/units', inv.getUnits);
router.post('/units/bulk', requirePermission('inventory', 'add'), inv.createUnitsBulk);
router.post('/units', requirePermission('inventory', 'add'), inv.createUnit);
router.put('/units/:id', requirePermission('inventory', 'edit'), inv.updateUnit);
router.delete('/units/:id', requirePermission('inventory', 'delete'), inv.deleteUnit);

// Warehouses
router.get('/warehouses', inv.getWarehouses);
router.post('/warehouses', requirePermission('inventory', 'add'), inv.createWarehouse);
router.put('/warehouses/:id', requirePermission('inventory', 'edit'), inv.updateWarehouse);
router.delete('/warehouses/:id', requirePermission('inventory', 'delete'), inv.deleteWarehouse);

// Taxes
router.get('/taxes', inv.getTaxes);
router.post('/taxes/bulk', requirePermission('inventory', 'add'), inv.createTaxesBulk);
router.post('/taxes', requirePermission('inventory', 'add'), inv.createTax);
router.put('/taxes/:id', requirePermission('inventory', 'edit'), inv.updateTax);
router.delete('/taxes/:id', requirePermission('inventory', 'delete'), inv.deleteTax);

// Items
router.get('/items', inv.getItems);
router.post('/items/bulk', requirePermission('inventory', 'add'), inv.createItemsBulk);
router.post('/items/prices/bulk', requirePermission('inventory', 'edit'), inv.updateItemPricesBulk);
router.put('/items/prices/bulk', requirePermission('inventory', 'edit'), inv.updateItemPricesBulk);
router.post('/items', requirePermission('inventory', 'add'), inv.createItem);
router.put('/items/:id', requirePermission('inventory', 'edit'), inv.updateItem);
router.delete('/items/:id', requirePermission('inventory', 'delete'), inv.deleteItem);

// Quantities
router.get('/quantities', inv.getQuantities);
router.post('/quantities', requirePermission('inventory', 'add'), inv.createQuantity);
router.put('/quantities/:id', requirePermission('inventory', 'edit'), inv.updateQuantity);
router.delete('/quantities/:id', requirePermission('inventory', 'delete'), inv.deleteQuantity);

// Beginning Balances
router.get('/beginbalances', inv.getBeginBalances);
router.post('/beginbalances/sync', requirePermission('inventory', 'add'), inv.syncBeginBalances);
router.post('/beginbalances/bulk', requirePermission('inventory', 'add'), inv.createBeginBalancesBulk);
router.post('/beginbalances', requirePermission('inventory', 'add'), inv.createBeginBalance);
router.put('/beginbalances/:id', requirePermission('inventory', 'edit'), inv.updateBeginBalance);
router.delete('/beginbalances/:id', requirePermission('inventory', 'delete'), inv.deleteBeginBalance);

// Transactions
router.get('/transactions', inv.getTransactions);
router.post('/transactions', requirePermission('inventory', 'add'), inv.createTransaction);
router.put('/transactions/:id', requirePermission('inventory', 'edit'), inv.updateTransaction);
router.delete('/transactions/:id', requirePermission('inventory', 'delete'), inv.deleteTransaction);

// Warehouse Transfers
router.get('/transfers', inv.getTransfers);
router.post('/transfers', requirePermission('inventory', 'add'), inv.createTransfer);

// Adjustments
router.get('/adjustments', inv.getAdjustments);
router.post('/adjustments', requirePermission('inventory', 'add'), inv.createAdjustment);

// Bincards
router.get('/bincards', inv.getBincards);
router.post('/bincards/process', requirePermission('inventory', 'add'), inv.processBincardTransaction);

// Pending Orders
router.get('/pending-orders', inv.getPendingOrders);

module.exports = router;
