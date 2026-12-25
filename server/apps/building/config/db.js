/**
 * Multi-Tenant Database Bridge for BuildingMGV2 SaaS App.
 * Delegates all db.query / db.execute / db.getConnection calls to the platform's
 * AsyncLocalStorage multi-tenant dbProxy so every company gets complete DB isolation.
 */
module.exports = require('../../../config/db');
