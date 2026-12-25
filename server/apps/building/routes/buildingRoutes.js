const express = require('express');
const router = express.Router();
const {
    getBuildings, getBuildingById, createBuilding, updateBuilding, deleteBuilding,
    getUnitTypes, createUnitType, updateUnitType, deleteUnitType,
    getUnits, createUnit, updateUnit, deleteUnit,
    archiveUnit, unarchiveUnit
} = require('../controllers/buildingController');

// Buildings
router.get('/', getBuildings);
router.get('/:id', getBuildingById);
router.post('/', createBuilding);
router.put('/:id', updateBuilding);
router.delete('/:id', deleteBuilding);

// Unit Types
router.get('/unit-types/all', getUnitTypes);
router.post('/unit-types', createUnitType);
router.put('/unit-types/:id', updateUnitType);
router.delete('/unit-types/:id', deleteUnitType);

// Units
router.get('/units/all', getUnits);
router.post('/units', createUnit);
router.put('/units/:id', updateUnit);
router.put('/units/:id/archive', archiveUnit);
router.put('/units/:id/unarchive', unarchiveUnit);
router.delete('/units/:id', deleteUnit);

module.exports = router;
