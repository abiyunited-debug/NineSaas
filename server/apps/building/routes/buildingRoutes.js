const express = require('express');
const router = express.Router();
const { requirePermission } = require('../../../middleware/permissionMiddleware');
const {
    getBuildings, getBuildingById, createBuilding, updateBuilding, deleteBuilding,
    getUnitTypes, createUnitType, updateUnitType, deleteUnitType,
    getUnits, createUnit, updateUnit, deleteUnit,
    archiveUnit, unarchiveUnit
} = require('../controllers/buildingController');

// Buildings
router.get('/', requirePermission('properties', 'view'), getBuildings);
router.get('/:id', requirePermission('properties', 'view'), getBuildingById);
router.post('/', requirePermission('properties', 'add'), createBuilding);
router.put('/:id', requirePermission('properties', 'edit'), updateBuilding);
router.delete('/:id', requirePermission('properties', 'delete'), deleteBuilding);

// Unit Types
router.get('/unit-types/all', requirePermission('properties', 'view'), getUnitTypes);
router.post('/unit-types', requirePermission('properties', 'add'), createUnitType);
router.put('/unit-types/:id', requirePermission('properties', 'edit'), updateUnitType);
router.delete('/unit-types/:id', requirePermission('properties', 'delete'), deleteUnitType);

// Units
router.get('/units/all', requirePermission('properties', 'view'), getUnits);
router.post('/units', requirePermission('properties', 'add'), createUnit);
router.put('/units/:id', requirePermission('properties', 'edit'), updateUnit);
router.put('/units/:id/archive', requirePermission('properties', 'edit'), archiveUnit);
router.put('/units/:id/unarchive', requirePermission('properties', 'edit'), unarchiveUnit);
router.delete('/units/:id', requirePermission('properties', 'delete'), deleteUnit);

module.exports = router;
