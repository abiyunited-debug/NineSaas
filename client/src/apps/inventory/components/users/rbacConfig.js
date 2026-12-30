import { MODULE_TABS } from '../../../../utils/authUtils';

export const ERP_MODULES = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'inventory', label: 'Inventory & Stock' },
    { key: 'sales', label: 'Sales & Invoicing' },
    { key: 'purchases', label: 'Purchases & AP' },
    { key: 'deliveries', label: 'Deliveries & Bincard' },
    { key: 'production', label: 'Production' },
    { key: 'partners', label: 'Partners (Customers/Vendors)' },
    { key: 'finance', label: 'Bank & Cash Finance' },
    { key: 'reports', label: 'Reports & Analytics' },
    { key: 'users', label: 'Users & Roles' },
    { key: 'settings', label: 'System Settings' }
];

export const isAdminRoleName = (name) => String(name || '').trim().toLowerCase() === 'admin';

export function parseRolePermissions(raw) {
    if (!raw) return {};
    if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
    if (typeof raw === 'string') {
        try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
        } catch (_) {}
    }
    return {};
}

export function buildEmptyPermissions() {
    const perms = {};
    for (const m of ERP_MODULES) {
        perms[m.key] = { view: false, add: false, edit: false, delete: false };
    }
    return perms;
}

export function buildFullPermissions() {
    const perms = {};
    for (const m of ERP_MODULES) {
        perms[m.key] = { view: true, add: true, edit: true, delete: true };
    }
    return perms;
}

export function summarizeRole(roleObj) {
    if (isAdminRoleName(roleObj?.role)) {
        return {
            viewCount: ERP_MODULES.length,
            writeCount: ERP_MODULES.length,
            deleteCount: ERP_MODULES.length,
            tabSummary: 'Full System Access'
        };
    }
    const perms = parseRolePermissions(roleObj?.permissions);
    let viewCount = 0;
    let writeCount = 0;
    let deleteCount = 0;
    let restrictedTabs = 0;

    for (const m of ERP_MODULES) {
        const mp = perms[m.key];
        if (!mp) continue;
        if (mp.view) viewCount += 1;
        if (mp.add || mp.edit) writeCount += 1;
        if (mp.delete) deleteCount += 1;
        const allTabs = MODULE_TABS[m.key];
        if (mp.view && allTabs && Array.isArray(mp.tabs) && mp.tabs.length < allTabs.length) {
            restrictedTabs += 1;
        }
    }

    return {
        viewCount,
        writeCount,
        deleteCount,
        tabSummary: restrictedTabs > 0 ? `${restrictedTabs} module(s) tab-scoped` : (viewCount > 0 ? 'All tabs in allowed modules' : 'No access')
    };
}

const makePreset = (entries) => {
    const base = buildEmptyPermissions();
    for (const [key, cfg] of Object.entries(entries)) {
        base[key] = {
            view: Boolean(cfg.view || cfg.add || cfg.edit || cfg.delete),
            add: Boolean(cfg.add),
            edit: Boolean(cfg.edit),
            delete: Boolean(cfg.delete),
            ...(cfg.tabs ? { tabs: cfg.tabs } : {})
        };
    }
    return base;
};

export const ROLE_PRESETS = [
    {
        id: 'branch_manager',
        label: 'Branch Manager',
        permissions: makePreset({
            dashboard: { view: true },
            inventory: { view: true, add: true, edit: true },
            sales: { view: true, add: true, edit: true },
            purchases: { view: true, add: true, edit: true },
            deliveries: { view: true, add: true, edit: true },
            production: { view: true, add: true, edit: true },
            partners: { view: true, add: true, edit: true },
            finance: { view: true, add: true, edit: true },
            reports: { view: true },
            users: { view: true }
        })
    },
    {
        id: 'finance_treasury',
        label: 'Finance & Treasury',
        permissions: makePreset({
            dashboard: { view: true },
            sales: { view: true, tabs: ['Sales', 'Credit & Balances'] },
            purchases: { view: true, tabs: ['history', 'balances', 'credits', 'log'] },
            partners: { view: true },
            finance: { view: true, add: true, edit: true, delete: true },
            reports: { view: true, tabs: ['sales', 'ar_ap_aging', 'cash_flow', 'tax'] }
        })
    },
    {
        id: 'sales_rep',
        label: 'Sales Representative',
        permissions: makePreset({
            dashboard: { view: true },
            inventory: { view: true, tabs: ['Items', 'Quantities'] },
            sales: { view: true, add: true, edit: true },
            deliveries: { view: true, add: true, tabs: ['history'] },
            partners: { view: true, add: true, edit: true, tabs: ['Customers'] }
        })
    },
    {
        id: 'storekeeper',
        label: 'Storekeeper / Bincard',
        permissions: makePreset({
            inventory: { view: true, add: true, edit: true },
            deliveries: { view: true, add: true, edit: true },
            production: { view: true, add: true, edit: true },
            purchases: { view: true, tabs: ['history'] }
        })
    },
    {
        id: 'auditor',
        label: 'Read-Only Auditor',
        permissions: makePreset({
            dashboard: { view: true },
            inventory: { view: true },
            sales: { view: true },
            purchases: { view: true },
            deliveries: { view: true },
            production: { view: true },
            partners: { view: true },
            finance: { view: true },
            reports: { view: true },
            users: { view: true }
        })
    },
    {
        id: 'clear',
        label: 'Clear All',
        permissions: buildEmptyPermissions()
    }
];

export const PASSWORD_RULES = [
    { id: 'len', label: '8+ characters', test: (p) => (p || '').length >= 8 },
    { id: 'upper', label: 'Uppercase letter (A-Z)', test: (p) => /[A-Z]/.test(p || '') },
    { id: 'lower', label: 'Lowercase letter (a-z)', test: (p) => /[a-z]/.test(p || '') },
    { id: 'num', label: 'Number (0-9)', test: (p) => /\d/.test(p || '') },
    { id: 'sym', label: 'Special character', test: (p) => /[^A-Za-z0-9]/.test(p || '') }
];
