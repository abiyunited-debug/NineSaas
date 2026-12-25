const { asyncLocalStorage, masterPool } = require('./tenantManager');

/**
 * Dynamic Multi-Tenant Database Proxy.
 * 
 * Automatically resolves the active request's tenant database pool via AsyncLocalStorage.
 * If running outside an active tenant request, falls back to masterPool.
 * 
 * Every controller calling db.query(), db.execute(), or db.getConnection()
 * seamlessly executes against the caller's company database without modifying controller code!
 */
const dbProxy = new Proxy({}, {
    get(target, prop) {
        const store = asyncLocalStorage.getStore();
        const activePool = (store && store.db) ? store.db : masterPool;

        const val = activePool[prop];
        if (typeof val === 'function') {
            return val.bind(activePool);
        }
        return val;
    }
});

module.exports = dbProxy;
