const path = require('path');
const seedInventoryTenant = require('./inventory/seed');
const createInventoryRouter = require('./inventory/mount');
const seedBuildingTenant = require('./building/seed');
const createBuildingRouter = require('./building/mount');
const seedHRTenant = require('./hr/seed');
const createHRRouter = require('./hr/mount');

/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  NINESAAS — PLUG-AND-PLAY MULTI-APP REGISTRY
 *  All business applications are equal first-class plugins:
 *   1. inventory -> Nine Inventory (/api/inv/*)
 *   2. building  -> Nine BMG       (/api/bmg/*)
 *   3. hr        -> Nine HR        (/api/hr/*)
 * ═══════════════════════════════════════════════════════════════════════════
 */
const SAAS_APPS = {
    inventory: {
        id: 'inventory',
        name: 'Nine Inventory',
        shortName: 'Nine Inventory',
        tagline: 'Inventory, Sales, POS, Purchases, Manufacturing, Deliveries & Bank Finance',
        features: [
            'Multi-Warehouse Stock & Bin Cards',
            'Sales Orders, Invoices, Proformas & POS',
            'Production, Deliveries & Bank Cashbook'
        ],
        apiPrefix: '/inv',
        schemaFile: path.join(__dirname, './inventory/schema.sql'),
        seed: seedInventoryTenant,
        mountRoutes: createInventoryRouter,
        badgeColor: '#0369a1',
        badgeBg: '#e0f2fe',
        icon: 'package',
        enabled: true
    },
    building: {
        id: 'building',
        name: 'Nine BMG',
        shortName: 'Nine BMG',
        tagline: 'Properties, Units, Tenants, Lease Contracts, Rent & Utility Billing, SMS & Telegram Alerts',
        features: [
            'Multi-Building Properties, Units & Occupancy Tracking',
            'Bilingual Lease Agreements, Renewals & Terminations',
            'Rent & Utility Invoicing, Due Alerts & SMS/Telegram'
        ],
        apiPrefix: '/bmg',
        schemaFile: path.join(__dirname, './building/schema.sql'),
        seed: seedBuildingTenant,
        mountRoutes: createBuildingRouter,
        badgeColor: '#0f766e',
        badgeBg: '#ccfbf1',
        icon: 'building',
        enabled: true
    },
    hr: {
        id: 'hr',
        name: 'Nine HR',
        shortName: 'Nine HR',
        tagline: 'Ethiopian HR, Labor Law Leave (Proc. 1156/2019), 4-Punch ZKTeco Attendance & 2025 Payroll',
        features: [
            'ZKTeco U350 Local Bridge (.exe) & 4-Punch Attendance',
            'Editable July 2025 Income Tax (Proc. 1395/2025) & POESSA Pension',
            'Ethiopian Labor Law Leave, Shifts & ERCA/Bank Reports'
        ],
        apiPrefix: '/hr',
        schemaFile: path.join(__dirname, './hr/schema.sql'),
        seed: seedHRTenant,
        mountRoutes: createHRRouter,
        badgeColor: '#6d28d9',
        badgeBg: '#ede9fe',
        icon: 'users',
        enabled: true
    }
};

function getAppDefinition(appType) {
    const key = String(appType || 'inventory').trim().toLowerCase();
    return SAAS_APPS[key] || SAAS_APPS.inventory;
}

function isValidAppType(appType) {
    if (!appType) return false;
    const key = String(appType).trim().toLowerCase();
    return Boolean(SAAS_APPS[key] && SAAS_APPS[key].enabled);
}

function getPublicAppsList() {
    return Object.values(SAAS_APPS)
        .filter(app => app.enabled)
        .map(({ id, name, shortName, tagline, features, apiPrefix, badgeColor, badgeBg, icon }) => ({
            id, name, shortName, tagline, features, apiPrefix, badgeColor, badgeBg, icon
        }));
}

function getPluginAppsToMount() {
    return Object.values(SAAS_APPS).filter(app => app.enabled && typeof app.mountRoutes === 'function' && app.apiPrefix);
}

function requireAppType(expectedAppId) {
    return (req, res, next) => {
        if (req.isSuperAdmin) return next();
        const p = req.path || '';
        if (
            p.startsWith('/auth') ||
            p.startsWith('/license') ||
            p.startsWith('/health') ||
            p.startsWith('/telegram') ||
            p.startsWith('/attendance/bridge/ping') ||
            p.startsWith('/attendance/bridge/sync') ||
            p.startsWith('/attendance/bridge/sync-users') ||
            p.startsWith('/attendance/bridge/download')
        ) {
            return next();
        }
        const enabledList = Array.isArray(req.tenant?.enabled_apps) ? req.tenant.enabled_apps : [];
        const tenantApp = String(req.tenant?.app_type || 'inventory').toLowerCase();
        const hasAccess =
            enabledList.includes(expectedAppId) ||
            tenantApp === expectedAppId ||
            tenantApp === 'all' ||
            tenantApp === 'both';
        if (!hasAccess) {
            return res.status(403).json({
                error: `This workspace does not have access to the '${expectedAppId}' application.`,
                code: 'APP_TYPE_MISMATCH'
            });
        }
        next();
    };
}

module.exports = {
    SAAS_APPS,
    getAppDefinition,
    isValidAppType,
    getPublicAppsList,
    getPluginAppsToMount,
    requireAppType
};
