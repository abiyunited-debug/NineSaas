import { lazy } from 'react';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  NINESAAS — FRONTEND PLUG-AND-PLAY MULTI-APP REGISTRY
 *  Every business app is an equal lazy-loaded plugin workspace:
 *   - inventory -> Nine Inventory
 *   - building  -> Nine BMG
 *   - hr        -> Nine HR
 * ═══════════════════════════════════════════════════════════════════════════
 */
const InventoryWorkspace = lazy(() => import('./inventory/InventoryWorkspace'));
const BuildingWorkspace = lazy(() => import('./building/BuildingWorkspace'));
const HRWorkspace = lazy(() => import('./hr/HRWorkspace'));

export const SAAS_APP_CATALOG = [
  {
    id: 'inventory',
    name: 'Nine Inventory',
    shortName: 'Nine Inventory',
    tagline: 'Inventory, Sales, POS, Purchases, Manufacturing, Deliveries & Bank Finance',
    features: [
      'Multi-Warehouse Stock & Bin Cards',
      'Sales Orders, Invoices, Proformas & POS',
      'Production, Deliveries & Bank Cashbook'
    ],
    badgeColor: '#0369a1',
    badgeBg: '#e0f2fe',
    icon: 'package'
  },
  {
    id: 'building',
    name: 'Nine BMG',
    shortName: 'Nine BMG',
    tagline: 'Properties, Units, Tenants, Lease Contracts, Rent & Utility Billing, SMS & Telegram Alerts',
    features: [
      'Multi-Building Properties, Units & Occupancy Tracking',
      'Bilingual Lease Agreements, Renewals & Terminations',
      'Rent & Utility Invoicing, Due Alerts & SMS/Telegram'
    ],
    badgeColor: '#0f766e',
    badgeBg: '#ccfbf1',
    icon: 'building'
  },
  {
    id: 'hr',
    name: 'Nine HR',
    shortName: 'Nine HR',
    tagline: 'Ethiopian HR, Labor Law Leave (Proc. 1156/2019), 4-Punch ZKTeco Attendance & 2025 Payroll',
    features: [
      'ZKTeco U350 Local Bridge (.exe) & 4-Punch Attendance',
      'Editable July 2025 Income Tax (Proc. 1395/2025) & POESSA Pension',
      'Ethiopian Labor Law Leave, Shifts & ERCA/Bank Reports'
    ],
    badgeColor: '#6d28d9',
    badgeBg: '#ede9fe',
    icon: 'users'
  }
];

export const PLUGIN_WORKSPACES = {
  inventory: InventoryWorkspace,
  building: BuildingWorkspace,
  hr: HRWorkspace
};

export function getAppMeta(appType, serverApps = null) {
  const key = String(appType || 'inventory').toLowerCase();
  const list = Array.isArray(serverApps) && serverApps.length > 0 ? serverApps : SAAS_APP_CATALOG;
  return list.find(a => a.id === key) || SAAS_APP_CATALOG[0];
}

export function getPluginWorkspaceComponent(appType) {
  const key = String(appType || 'inventory').toLowerCase();
  return PLUGIN_WORKSPACES[key] || InventoryWorkspace;
}
