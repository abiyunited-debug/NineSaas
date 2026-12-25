const express = require('express');
const router = express.Router();
const { requirePermission } = require('../../../middleware/permissionMiddleware');
const {
    getContracts, getContractById, createContract, updateContract, deleteContract,
    renewContract, terminateContract,
    notifyExpiringContractsTelegram
} = require('../controllers/contractController');

router.get('/', requirePermission('contracts', 'view'), getContracts);
router.post('/notify-telegram', requirePermission('contracts', 'edit'), notifyExpiringContractsTelegram);
router.post('/notify-telegram/:id', requirePermission('contracts', 'edit'), notifyExpiringContractsTelegram);
router.post('/:id/renew', requirePermission('contracts', 'edit'), renewContract);
router.post('/:id/terminate', requirePermission('contracts', 'edit'), terminateContract);
router.get('/:id', requirePermission('contracts', 'view'), getContractById);
router.post('/', requirePermission('contracts', 'add'), createContract);
router.put('/:id', requirePermission('contracts', 'edit'), updateContract);
router.delete('/:id', requirePermission('contracts', 'delete'), deleteContract);

module.exports = router;
