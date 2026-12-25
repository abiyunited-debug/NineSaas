const express = require('express');
const router = express.Router();
const ticketController = require('../controllers/ticketController');
const resolutionController = require('../controllers/ticketResolutionController');

router.get('/', ticketController.getAllTickets);
router.post('/', ticketController.createTicket);
router.put('/:id', ticketController.updateTicket);
router.delete('/:id', ticketController.deleteTicket);

// Stage 2: Resolutions (Service Orders)
router.get('/resolutions/all', resolutionController.getAllResolutions);
router.get('/resolutions/:id', resolutionController.getResolutionById);
router.post('/resolutions', resolutionController.createResolution);
router.put('/resolutions/:id', resolutionController.updateResolution);
router.put('/resolutions/:id/sold', resolutionController.markResolutionAsSold);

module.exports = router;
