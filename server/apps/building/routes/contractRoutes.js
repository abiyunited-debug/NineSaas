const express = require('express');
const router = express.Router();
const {
    getContracts, getContractById, createContract, updateContract, deleteContract,
    renewContract, terminateContract,
    notifyExpiringContractsTelegram
} = require('../controllers/contractController');

router.get('/', getContracts);
router.post('/notify-telegram', notifyExpiringContractsTelegram);
router.post('/notify-telegram/:id', notifyExpiringContractsTelegram);
router.post('/:id/renew', renewContract);
router.post('/:id/terminate', terminateContract);
router.get('/:id', getContractById);
router.post('/', createContract);
router.put('/:id', updateContract);
router.delete('/:id', deleteContract);

module.exports = router;
