/**
 * Predefined module sub-tabs mapping across the system
 */
export const MODULE_TABS = {
    dashboard: [
        { id: 'Overview', label: 'Overview' }
    ],
    properties: [
        { id: 'Buildings', label: 'Buildings' },
        { id: 'Units', label: 'Units' },
        { id: 'UnitTypes', label: 'Unit Types' }
    ],
    tenants: [
        { id: 'Tenants', label: 'Tenants Directory' }
    ],
    contracts: [
        { id: 'Contracts', label: 'Lease Contracts' }
    ],
    invoices: [
        { id: 'Invoices', label: 'Rent Invoices' },
        { id: 'UtilityBills', label: 'Utility Bills' }
    ],
    users: [
        { id: 'Users', label: 'Users' },
        { id: 'Roles', label: 'Roles' }
    ],
    settings: [
        { id: 'General', label: 'General Config' },
        { id: 'ContractTemplate', label: 'Lease Contract Template' },
        { id: 'PaymentMethods', label: 'Payment Methods' },
        { id: 'Modular', label: 'Modular Backup' },
        { id: 'Telegram', label: 'Telegram Notifications' },
        { id: 'Licensing', label: 'System Subscription' }
    ]
};

/**
 * Checks if the current user has a specific permission for a given module.
 * Admin users automatically have full access to everything.
 */
export const hasPermission = (user, module, action) => {
    if (!user) return false;
    
    // Admins implicitly have all permissions
    if (user.role && user.role.toLowerCase() === 'admin') {
        return true;
    }

    if (!user.permissions) return false;

    const modPermissions = user.permissions[module];
    if (!modPermissions) {
        return false;
    }

    return !!modPermissions[action];
};

/**
 * Checks if the user is allowed to access a specific tab within a module.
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
    if (tabs === undefined || tabs === null) {
        return true;
    }

    if (Array.isArray(tabs)) {
        return tabs.includes(tabId);
    }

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
