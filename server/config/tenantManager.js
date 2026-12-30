const mysql = require('mysql2/promise');
const { AsyncLocalStorage } = require('async_hooks');
const dotenv = require('dotenv');

dotenv.config();

// AsyncLocalStorage provides per-request tenant database context across all async controller calls
const asyncLocalStorage = new AsyncLocalStorage();

// Cache of active tenant connection pools: { [dbName]: { pool, lastUsed: timestamp } }
const tenantPools = new Map();

// In-memory cache for fast subdomain-to-tenant lookup: { [subdomain]: { db_name, status, company_name } }
const tenantCache = new Map();

// Master Database connection pool
const cpanelPrefix = process.env.CPANEL_DB_PREFIX || '';
const masterDbName = process.env.MASTER_DB_NAME || `${cpanelPrefix}master_db`;

const masterPool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '',
    database: masterDbName,
    waitForConnections: true,
    connectionLimit: parseInt(process.env.MASTER_CONNECTION_LIMIT || '5', 10),
    maxIdle: 0,
    idleTimeout: 10000,
    queueLimit: 0,
    connectTimeout: 15000
});

// Configure session options for masterPool
masterPool.on('connection', (connection) => {
    connection.query("SET SESSION sql_mode=(SELECT REPLACE(@@sql_mode,'ONLY_FULL_GROUP_BY',''))", () => {});
    connection.query("SET SESSION wait_timeout=15, interactive_timeout=15", () => {});
});

const RETRYABLE_CODES = new Set([
    'ER_TOO_MANY_USER_CONNECTIONS',
    'ER_CON_COUNT_ERROR',
    'ER_USER_LIMIT_REACHED',
    'PROTOCOL_CONNECTION_LOST',
    'ECONNRESET',
    'ETIMEDOUT',
    'EPIPE'
]);

function isRetryableError(err) {
    if (!err) return false;
    if (RETRYABLE_CODES.has(err.code) || err.errno === 1203 || err.errno === 1040) return true;
    const msg = String(err.message || '');
    return /max_user_connections|Too many connections|Connection lost|ECONNRESET/i.test(msg);
}

async function withRetry(fn) {
    let lastErr;
    for (let attempt = 0; attempt < 6; attempt++) {
        try {
            return await fn();
        } catch (err) {
            lastErr = err;
            if (isRetryableError(err)) {
                await new Promise(r => setTimeout(r, 250 * (attempt + 1)));
                continue;
            }
            throw err;
        }
    }
    throw lastErr;
}

/**
 * Get or create a MySQL connection pool for a specific tenant database.
 * Strictly respects cPanel connection limits by keeping pools lean and evicting idle pools.
 */
async function getTenantPool(dbName) {
    if (tenantPools.has(dbName)) {
        const item = tenantPools.get(dbName);
        item.lastUsed = Date.now();
        return item.pool;
    }

    const tenantLimit = parseInt(process.env.TENANT_CONNECTION_LIMIT || '2', 10);

    const pool = mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '',
        database: dbName,
        waitForConnections: true,
        connectionLimit: tenantLimit,
        maxIdle: 0,
        idleTimeout: 10000, // Close idle connections after 10s to free cPanel slots
        queueLimit: 0,
        connectTimeout: 15000
    });

    pool.on('connection', (connection) => {
        connection.query("SET SESSION sql_mode=(SELECT REPLACE(@@sql_mode,'ONLY_FULL_GROUP_BY',''))", () => {});
        connection.query("SET SESSION wait_timeout=15, interactive_timeout=15", () => {});
    });

    // Wrap query & execute with retry logic
    const origQuery = pool.query.bind(pool);
    pool.query = function (...args) {
        return withRetry(() => origQuery(...args));
    };

    const origExecute = pool.execute.bind(pool);
    pool.execute = function (...args) {
        return withRetry(() => origExecute(...args));
    };

    const origGetConnection = pool.getConnection.bind(pool);
    pool.getConnection = async function () {
        return await withRetry(() => origGetConnection());
    };

    tenantPools.set(dbName, {
        pool,
        lastUsed: Date.now()
    });

    return pool;
}

const SYSTEM_SCHEMAS = new Set(['mysql', 'information_schema', 'performance_schema', 'sys']);

/**
 * Validate a database name before any destructive operation (e.g. DROP DATABASE).
 * Prevents dropping master_db or MySQL system schemas.
 */
function validateSafeTenantDbName(dbName) {
    const clean = String(dbName || '').trim();
    if (!/^[a-zA-Z0-9_]{3,64}$/.test(clean)) {
        return { ok: false, reason: `Invalid database name format: '${clean}'` };
    }
    if (clean.toLowerCase() === masterDbName.toLowerCase()) {
        return { ok: false, reason: `Refusing to drop master database '${masterDbName}'.` };
    }
    if (SYSTEM_SCHEMAS.has(clean.toLowerCase())) {
        return { ok: false, reason: `Refusing to drop protected MySQL system schema '${clean}'.` };
    }
    return { ok: true, dbName: clean };
}

/**
 * Close and remove a cached tenant pool so no open handles block DROP DATABASE or leak connections.
 */
async function closeTenantPool(dbName) {
    if (!dbName) return;
    const item = tenantPools.get(dbName);
    if (item) {
        tenantPools.delete(dbName);
        await item.pool.end().catch(() => {});
        console.log(`[TENANT POOL CLOSED] Closed pool for ${dbName}.`);
    }
}

/**
 * Periodically evict idle tenant pools (older than 10 minutes) to avoid connection leaks on cPanel.
 */
setInterval(async () => {
    const now = Date.now();
    const IDLE_THRESHOLD = 10 * 60 * 1000; // 10 minutes

    for (const [dbName, item] of tenantPools.entries()) {
        if (now - item.lastUsed > IDLE_THRESHOLD) {
            try {
                await item.pool.end();
            } catch (_) {}
            tenantPools.delete(dbName);
            console.log(`[TENANT POOL EVICTED] Idle pool for ${dbName} closed.`);
        }
    }
}, 60 * 1000); // Check every minute

let tenantAppsTableReady = false;

async function ensureTenantAppsTable() {
    if (tenantAppsTableReady) return;
    try {
        await masterPool.query(`
            CREATE TABLE IF NOT EXISTS tenant_apps (
                id INT NOT NULL AUTO_INCREMENT,
                tenant_id INT NOT NULL,
                app_type VARCHAR(30) NOT NULL,
                db_name VARCHAR(120) NOT NULL,
                status ENUM('pending','active','disabled') NOT NULL DEFAULT 'active',
                provisioned_at TIMESTAMP NULL DEFAULT NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uk_tenant_app (tenant_id, app_type),
                KEY idx_ta_tenant (tenant_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        await masterPool.query("ALTER TABLE tenant_apps MODIFY COLUMN status ENUM('pending','active','disabled') NOT NULL DEFAULT 'active'").catch(() => {});
        await masterPool.query('ALTER TABLE tenant_apps ADD COLUMN provisioned_at TIMESTAMP NULL DEFAULT NULL').catch(() => {});
        await masterPool.query(`
            INSERT IGNORE INTO tenant_apps (tenant_id, app_type, db_name, status)
            SELECT id, COALESCE(NULLIF(app_type, ''), 'inventory'), db_name, 'active'
            FROM tenants
            WHERE db_name IS NOT NULL AND db_name != ''
        `);
        tenantAppsTableReady = true;
    } catch (err) {
        console.warn('[TENANT_APPS INIT NOTICE]', err.message);
    }
}

async function getTenantAppsMap(tenantId, fallbackAppType = 'inventory', fallbackDbName = null) {
    await ensureTenantAppsTable();
    const apps = {};
    const enabledApps = [];
    try {
        const [rows] = await masterPool.query(
            `SELECT app_type, db_name, status FROM tenant_apps WHERE tenant_id = ? ORDER BY id ASC`,
            [tenantId]
        );
        for (const r of rows) {
            const key = String(r.app_type || '').trim().toLowerCase();
            if (!key || !r.db_name) continue;
            if (r.status === 'active') {
                apps[key] = r.db_name;
                if (!enabledApps.includes(key)) enabledApps.push(key);
            }
        }
    } catch (_) {}

    const primaryKey = String(fallbackAppType || 'inventory').trim().toLowerCase();
    if (!apps[primaryKey] && fallbackDbName) {
        apps[primaryKey] = fallbackDbName;
        if (!enabledApps.includes(primaryKey)) enabledApps.unshift(primaryKey);
    }
    return { apps, enabledApps };
}

/**
 * Invalidate in-memory cache for a tenant when updated/approved/suspended
 */
function invalidateTenantCache(subdomain) {
    if (subdomain) {
        tenantCache.delete(subdomain.toLowerCase());
    } else {
        tenantCache.clear();
    }
}

module.exports = {
    asyncLocalStorage,
    masterPool,
    getTenantPool,
    closeTenantPool,
    validateSafeTenantDbName,
    tenantPools,
    tenantCache,
    invalidateTenantCache,
    ensureTenantAppsTable,
    getTenantAppsMap,
    withRetry,
    isRetryableError,
    cpanelPrefix,
    masterDbName
};

