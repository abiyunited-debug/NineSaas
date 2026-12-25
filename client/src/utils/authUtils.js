/**
 * Predefined module sub-tabs mapping across the system
 */
export const MODULE_TABS = {
    sales: [
        { id: 'Sales', label: 'Sales / Invoices' },
        { id: 'Sales Orders', label: 'Sales Orders' },
        { id: 'Proformas', label: 'Proformas' },
        { id: 'Credit Sales', label: 'Credit Sales' },
        { id: 'Customer Balances', label: 'Customer Balances' },
        { id: 'Customer Requests', label: 'Customer Requests' }
    ],
    inventory: [
        { id: 'Items', label: 'Items' },
        { id: 'Quantities', label: 'Quantities' },
        { id: 'Adjustments', label: 'Adjustments' },
        { id: 'BeginBalances', label: 'Begin Balances' },
        { id: 'Units', label: 'Units' },
        { id: 'Sizes', label: 'Sizes' },
        { id: 'Codes', label: 'Codes' },
        { id: 'Categories', label: 'Categories' },
        { id: 'Item Types', label: 'Item Types' },
        { id: 'Models', label: 'Models' },
        { id: 'Taxes', label: 'Taxes' }
    ],
    purchases: [
        { id: 'history', label: 'Purchase History' },
        { id: 'balances', label: 'Vendor Balances' },
        { id: 'credits', label: 'Credit Purchases' }
    ],
    production: [
        { id: 'requests', label: 'Raw Material Requests' },
        { id: 'in_progress', label: 'In-Progress Manufacturing' },
        { id: 'history', label: 'Production History' }
    ],
    deliveries: [
        { id: 'history', label: 'Delivery History' },
        { id: 'bincards', label: 'Bincards' },
        { id: 'stock', label: 'Warehouse Stock' },
        { id: 'warehouses', label: 'Warehouses' }
    ],
    partners: [
        { id: 'Customers', label: 'Customers' },
        { id: 'Vendors', label: 'Vendors' },
        { id: 'Vendor Types', label: 'Vendor Types' }
    ],
    finance: [
        { id: 'Accounts', label: 'Bank & Cash Accounts' },
        { id: 'Ledger', label: 'Account Ledger Statement' }
    ],
    reports: [
        { id: 'sales', label: 'Sales & Revenue' },
        { id: 'top_selling', label: 'Top Selling Items' },
        { id: 'conversion', label: 'Proforma Conversion' },
        { id: 'purchases', label: 'Purchases & Procurement' },
        { id: 'valuation', label: 'Inventory Stock Valuation' },
        { id: 'item_ledger', label: 'Item Ledger Warehouse' },
        { id: 'item_sp_ledger', label: 'Item Ledger' },
        { id: 'tax', label: 'VAT & Tax Compliance' }
    ],
    users: [
        { id: 'Users', label: 'Users' },
        { id: 'Roles', label: 'Roles' }
    ],
    settings: [
        { id: 'General', label: 'General' },
        { id: 'PaymentMethods', label: 'Payment Methods' },
        { id: 'Modular', label: 'Modular' },
        { id: 'Telegram', label: 'Telegram' },
        { id: 'Backup', label: 'Backup' },
        { id: 'Licensing', label: 'Licensing' }
    ]
};

/**
 * Checks if the current user has a specific permission for a given module.
 * Admin users automatically have full access to everything.
 *
 * @param {Object} user - The user object containing role and permissions
 * @param {string} module - The module name (e.g., 'inventory', 'sales', 'settings')
 * @param {string} action - The action to check (e.g., 'view', 'add', 'edit', 'delete')
 * @returns {boolean}
 */
export const hasPermission = (user, module, action) => {
    if (!user) return false;
    
    // Admins implicitly have all permissions
    if (user.role && user.role.toLowerCase() === 'admin') {
        return true;
    }

    if (!user.permissions) return false;

    // e.g., user.permissions['inventory']['view']
    const modPermissions = user.permissions[module];
    if (!modPermissions) {
        // Fallback for reports: available if user can view sales, purchases, or dashboard
        if (module === 'reports' && (action === 'view')) {
            return !!(user.permissions?.sales?.view || user.permissions?.purchases?.view || user.permissions?.dashboard?.view);
        }
        // Fallback for finance: available if user can view sales, purchases, or settings
        if (module === 'finance' && (action === 'view')) {
            return !!(user.permissions?.sales?.view || user.permissions?.purchases?.view || user.permissions?.settings?.view || user.permissions?.dashboard?.view);
        }
        return false;
    }

    return !!modPermissions[action];
};

/**
 * Checks if the user is allowed to access a specific tab within a module.
 * If no tab restrictions are explicitly defined for the module, all tabs are allowed.
 *
 * @param {Object} user - The user object
 * @param {string} module - The module name (e.g. 'sales')
 * @param {string} tabId - The tab identifier (e.g. 'Sales Orders')
 * @returns {boolean}
 */
export const hasTabPermission = (user, module, tabId) => {
    if (!user) return false;
    
    // Admins implicitly have access to all tabs
    if (user.role && user.role.toLowerCase() === 'admin') {
        return true;
    }

    // Must have module view permission
    if (!hasPermission(user, module, 'view')) {
        return false;
    }

    if (!user.permissions) return true;

    const modPermissions = user.permissions[module];
    if (!modPermissions) return false;

    const tabs = modPermissions.tabs;
    // If no tab restrictions configured for this module, allow all tabs by default
    if (tabs === undefined || tabs === null) {
        return true;
    }

    // If tabs is an array of allowed tab IDs
    if (Array.isArray(tabs)) {
        return tabs.includes(tabId);
    }

    // If tabs is an object of { [tabId]: boolean }
    if (typeof tabs === 'object') {
        if (typeof tabs[tabId] === 'boolean') {
            return tabs[tabId];
        }
        const hasAnyExplicitTrue = Object.values(tabs).some(v => v === true);
        if (hasAnyExplicitTrue) {
            return false;
        }
    }

    return true;
};

/**
 * Gets the first allowed tab for a user in a module, falling back to defaultTab.
 *
 * @param {Object} user - The user object
 * @param {string} module - The module name
 * @param {Array} allTabs - Array of tab strings or objects with id
 * @param {string} defaultTab - Fallback tab
 * @returns {string}
 */
export const getFirstAllowedTab = (user, module, allTabs, defaultTab) => {
    if (!allTabs || allTabs.length === 0) return defaultTab;

    if (hasTabPermission(user, module, defaultTab)) {
        return defaultTab;
    }

    for (const tab of allTabs) {
        const id = typeof tab === 'string' ? tab : tab.id;
        if (hasTabPermission(user, module, id)) {
            return id;
        }
    }

    return defaultTab;
};

/**
 * Checks if user has permission for at least one tab in the module.
 */
export const hasAnyTabPermission = (user, module) => {
    if (!user) return false;
    if (user.role && user.role.toLowerCase() === 'admin') return true;
    if (!hasPermission(user, module, 'view')) return false;

    const tabDefs = MODULE_TABS[module];
    if (!tabDefs || tabDefs.length === 0) return true;

    return tabDefs.some(tab => hasTabPermission(user, module, tab.id));
};

