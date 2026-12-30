import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Link, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, LogOut, Menu, X, Package, Factory, ShoppingCart, ShoppingBag,
  Contact, Truck, Settings as SettingsIcon, ChevronDown, Check, BarChart3, Landmark,
  LayoutList, Table as TableIcon, Calendar
} from 'lucide-react';
import { hasPermission, hasAnyTabPermission } from '../../utils/authUtils';
import { useLanguage } from '../../context/LanguageContext';
import { getLogoUrl } from '../../utils/domainUtils';
import EthiopianDateBridge from '../../components/EthiopianDateBridge';
import AppSwitcher from '../../components/AppSwitcher';
import { formatEthiopianDate, parseDisplayDateToEthiopian } from '../../utils/ethiopianDate';
import { useCalendarMode } from '../../utils/calendarMode';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const UsersPage = lazy(() => import('./pages/Users'));
const InventoryPage = lazy(() => import('./pages/Inventory'));
const ProductionPage = lazy(() => import('./pages/Production'));
const SalesPage = lazy(() => import('./pages/Sales'));
const PurchasesPage = lazy(() => import('./pages/Purchases'));
const DeliveriesPage = lazy(() => import('./pages/Deliveries'));
const ReportsPage = lazy(() => import('./pages/Reports'));
const PartnersPage = lazy(() => import('./pages/Partners'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const FinancePage = lazy(() => import('./pages/Finance'));

const NAV_GROUPS = [
  { type: 'single', path: '/dashboard', key: 'nav.dashboard', defaultLabel: 'Dashboard', icon: <LayoutDashboard size={14} />, module: 'dashboard' },
  {
    type: 'dropdown', label: 'Operations', key: 'nav.operations', icon: <Package size={14} />,
    children: [
      { path: '/inventory', key: 'nav.inventory', defaultLabel: 'Inventory', icon: <Package size={14} />, module: 'inventory' },
      { path: '/production', key: 'nav.production', defaultLabel: 'Production', icon: <Factory size={14} />, module: 'production' },
      { path: '/deliveries', key: 'nav.deliveries', defaultLabel: 'Deliveries', icon: <Truck size={14} />, module: 'deliveries' }
    ]
  },
  {
    type: 'dropdown', label: 'Commercial', key: 'nav.commercial', icon: <ShoppingCart size={14} />,
    children: [
      { path: '/sales', key: 'nav.sales', defaultLabel: 'Sales', icon: <ShoppingCart size={14} />, module: 'sales' },
      { path: '/purchases', key: 'nav.purchases', defaultLabel: 'Purchases', icon: <ShoppingBag size={14} />, module: 'purchases' },
      { path: '/partners', key: 'nav.partners', defaultLabel: 'Partners', icon: <Contact size={14} />, module: 'partners' },
      { path: '/finance', key: 'nav.finance', defaultLabel: 'Bank & Cash', icon: <Landmark size={14} />, module: 'finance' }
    ]
  },
  { type: 'single', path: '/reports', key: 'nav.reports', defaultLabel: 'Reports', icon: <BarChart3 size={14} />, module: 'reports' },
  {
    type: 'dropdown', label: 'Administration', key: 'nav.admin', icon: <SettingsIcon size={14} />,
    children: [
      { path: '/users', key: 'nav.users', defaultLabel: 'Users & Access', icon: <Users size={14} />, module: 'users' },
      { path: '/settings', key: 'nav.settings', defaultLabel: 'Settings', icon: <SettingsIcon size={14} />, module: 'settings' }
    ]
  }
];

const LanguageDropdown = ({ darkMode }) => {
  const { language, changeLanguage } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const languages = [
    { code: 'en', label: 'English', native: 'English', flag: '🇬🇧' },
    { code: 'zh', label: 'Chinese', native: '简体中文', flag: '🇨🇳' }
  ];
  const currentLang = languages.find(l => l.code === language) || languages[0];

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={dropdownRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        style={{
          display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 11px',
          borderRadius: '20px', fontSize: '12px', fontWeight: 700,
          background: darkMode ? 'rgba(30, 41, 59, 0.7)' : 'rgba(255, 255, 255, 0.85)',
          border: darkMode ? '1px solid rgba(71, 85, 105, 0.5)' : '1px solid rgba(203, 213, 225, 0.7)',
          color: darkMode ? '#f8fafc' : '#1e293b', cursor: 'pointer'
        }}
      >
        <span>{currentLang.flag}</span>
        <span>{currentLang.native}</span>
        <ChevronDown size={12} />
      </button>
      {isOpen && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0, minWidth: '165px',
          background: darkMode ? '#1e293b' : '#ffffff', borderRadius: '12px', padding: '6px',
          boxShadow: '0 14px 32px rgba(0, 0, 0, 0.18)',
          border: darkMode ? '1px solid rgba(51, 65, 85, 0.8)' : '1px solid #e2e8f0', zIndex: 9999
        }}>
          {languages.map(item => {
            const isSelected = item.code === language;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => { changeLanguage(item.code); setIsOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  width: '100%', padding: '8px 10px', borderRadius: '8px',
                  background: isSelected ? (darkMode ? '#0f172a' : '#eaf8fa') : 'transparent',
                  border: 'none', cursor: 'pointer',
                  color: isSelected ? 'var(--odoo-primary-dk)' : (darkMode ? '#e2e8f0' : '#1e293b'),
                  fontSize: '13px', fontWeight: isSelected ? 700 : 600
                }}
              >
                <span>{item.flag} {item.native}</span>
                {isSelected && <Check size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const InventoryWorkspace = ({ user, darkMode, toggleDark, onLogout, tenantInfo, enabledApps = [], activeApp = 'inventory', onSwitchApp }) => {
  const { t, language } = useLanguage();
  const location = useLocation();
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [calendarMode, setCalendarMode] = useCalendarMode();
  const [openGroup, setOpenGroup] = useState(null);
  const [mobileTableView, setMobileTableView] = useState(() => localStorage.getItem('mobile_list_mode') === 'table');
  const navRef = useRef(null);

  const isAdmin = user?.role && user.role.toLowerCase() === 'admin';
  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || '?';
  const companyTitle = tenantInfo?.company_name || user?.company_name || 'Nine Inventory';

  const isModuleAllowed = (module) => {
    if (isAdmin) return true;
    return hasPermission(user, module, 'view') && hasAnyTabPermission(user, module);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) setOpenGroup(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('mobile-table-view', mobileTableView);
    localStorage.setItem('mobile_list_mode', mobileTableView ? 'table' : 'card');
  }, [mobileTableView]);

  useEffect(() => {
    const stampMobileTableLabels = () => {
      const tables = document.querySelectorAll('table.premium-table, table.dataTable, table.table-custom, .modal-overlay table.table-borderless');
      tables.forEach(table => {
        const ths = table.querySelectorAll('thead tr:first-child th');
        if (!ths.length) return;
        const headers = Array.from(ths).map(th => (th.innerText || th.textContent || '').replace(/\s+/g, ' ').trim());
        table.querySelectorAll('tbody tr').forEach(tr => {
          if (tr.classList.contains('child')) return;
          tr.querySelectorAll('td').forEach((td, idx) => {
            if (td.classList.contains('dataTables_empty')) { td.setAttribute('data-empty', 'true'); return; }
            const label = headers[idx] || '';
            if (td.getAttribute('data-label') !== label) td.setAttribute('data-label', label);
            const lower = label.toLowerCase();
            if (lower.includes('date') || lower === 'due') {
              const ethStr = parseDisplayDateToEthiopian((td.innerText || td.textContent || '').trim());
              if (ethStr && td.getAttribute('data-eth-cell') !== ethStr) td.setAttribute('data-eth-cell', ethStr);
            }
          });
        });
      });
    };
    stampMobileTableLabels();
    const timer = setTimeout(stampMobileTableLabels, 300);
    const observer = new MutationObserver(() => requestAnimationFrame(stampMobileTableLabels));
    observer.observe(document.querySelector('.app-container') || document.body, { childList: true, subtree: true });
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [location.pathname, language, mobileTableView]);

  const quickItems = [
    { path: '/dashboard', key: 'nav.dashboard', label: 'Dashboard', icon: <LayoutDashboard size={19} />, module: 'dashboard' },
    { path: '/sales', key: 'nav.sales', label: 'Sales', icon: <ShoppingCart size={19} />, module: 'sales' },
    { path: '/inventory', key: 'nav.inventory', label: 'Inventory', icon: <Package size={19} />, module: 'inventory' },
    { path: '/finance', key: 'nav.finance', label: 'Bank', icon: <Landmark size={19} />, module: 'finance' }
  ].filter(item => isModuleAllowed(item.module));

  const wrap = (Comp, mod) => {
    if (mod && !isModuleAllowed(mod)) return <Navigate to="/dashboard" replace />;
    return <Comp user={user} />;
  };

  return (
    <div className="app-container">
      <div className="topbar">
        <button type="button" className="topbar-right-btn mobile-only" onClick={() => setSidebarOpen(p => !p)} style={{ marginLeft: 10 }}>
          <Menu size={20} />
        </button>
        <div className="topbar-brand" style={{ gap: '8px' }}>
          <AppSwitcher enabledApps={enabledApps} activeApp={activeApp} onSwitchApp={onSwitchApp} />
          <img src={getLogoUrl()} alt="Nine Inventory" style={{ width: 26, height: 26, objectFit: 'contain', background: '#fff', borderRadius: 6, padding: 2 }} />
          <span>{companyTitle}</span>
        </div>

        <nav ref={navRef} className="topbar-nav desktop-only">
          {NAV_GROUPS.map(group => {
            if (group.type === 'single') {
              if (!isModuleAllowed(group.module)) return null;
              return (
                <NavLink key={group.path} to={group.path} className={({ isActive }) => `topbar-nav-item${isActive ? ' active' : ''}`} onClick={() => setOpenGroup(null)}>
                  {group.icon} {t(group.key, group.defaultLabel)}
                </NavLink>
              );
            }
            const allowedChildren = group.children.filter(c => isModuleAllowed(c.module));
            if (!allowedChildren.length) return null;
            const isGroupActive = allowedChildren.some(c => location.pathname === c.path);
            const isDropdownOpen = openGroup === group.label;
            return (
              <div key={group.label} className="topbar-dropdown">
                <button type="button" className={`topbar-nav-item${isGroupActive ? ' active' : ''}`} onClick={() => setOpenGroup(isDropdownOpen ? null : group.label)}>
                  {group.icon} {t(group.key, group.label)}
                  <ChevronDown size={12} style={{ transform: isDropdownOpen ? 'rotate(180deg)' : 'none', opacity: 0.7 }} />
                </button>
                {isDropdownOpen && (
                  <div className="topbar-dropdown-menu">
                    {allowedChildren.map(item => (
                      <Link key={item.path} to={item.path} className={`topbar-dropdown-item${location.pathname === item.path ? ' active' : ''}`} onClick={() => setOpenGroup(null)}>
                        {item.icon} {t(item.key, item.defaultLabel)}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="topbar-right">
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-ethiopian-calendar'))} className="eth-topbar-date-pill">
            <Calendar size={13} />
            {(calendarMode === 'GC' || calendarMode === 'BOTH') && (
              <span className="greg-main-pill">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            )}
            {(calendarMode === 'EC' || calendarMode === 'BOTH') && (
              <span className="eth-sub-pill">{calendarMode === 'BOTH' ? '• ' : ''}{formatEthiopianDate(new Date())}</span>
            )}
          </button>
          <select
            aria-label="Date display format"
            title="Choose date display format (Gregorian, Ethiopian, or Both)"
            value={calendarMode}
            onChange={(e) => setCalendarMode(e.target.value)}
            style={{
              height: 26,
              padding: '0 6px',
              borderRadius: 5,
              border: '1px solid rgba(255,255,255,0.22)',
              background: 'rgba(255,255,255,0.1)',
              color: '#ffffff',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              outline: 'none'
            }}
          >
            <option value="GC" style={{ color: '#0f172a' }}>GC</option>
            <option value="EC" style={{ color: '#0f172a' }}>EC</option>
            <option value="BOTH" style={{ color: '#0f172a' }}>Both</option>
          </select>
          <button type="button" onClick={() => setMobileTableView(p => !p)} className="mobile-list-mode-btn mobile-only">
            {mobileTableView ? <LayoutList size={14} /> : <TableIcon size={14} />}
            <span>{mobileTableView ? 'Cards' : 'Table'}</span>
          </button>
          <LanguageDropdown darkMode={darkMode} />
          <button type="button" className={`topbar-right-btn dark-toggle ${darkMode ? 'dark' : 'light'}`} onClick={toggleDark} style={{ width: 40, height: 22, marginRight: 2 }} />
          <div className="topbar-user-pill">
            <div className="topbar-avatar">{initials}</div>
            <span className="desktop-only">{user?.firstName} {user?.lastName}</span>
          </div>
          <button type="button" className="topbar-right-btn" title="Logout" onClick={onLogout}><LogOut size={16} /></button>
        </div>
      </div>

      <div className="app-body">
        <aside className={`sidebar ${isSidebarOpen ? 'open' : ''}`}>
          <div className="sidebar-header">
            <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--odoo-primary)' }}>{companyTitle}</span>
            <button type="button" onClick={() => setSidebarOpen(false)} className="sidebar-close-btn"><X size={20} /></button>
          </div>
          <div className="sidebar-nav-list">
            {NAV_GROUPS.map(group => {
              if (group.type === 'single') {
                if (!isModuleAllowed(group.module)) return null;
                return (
                  <Link key={group.path} to={group.path} className={`sidebar-item${location.pathname === group.path ? ' active' : ''}`} onClick={() => setSidebarOpen(false)}>
                    {group.icon} <span>{t(group.key, group.defaultLabel)}</span>
                  </Link>
                );
              }
              const allowed = group.children.filter(c => isModuleAllowed(c.module));
              if (!allowed.length) return null;
              return (
                <div key={group.label} className="sidebar-group">
                  <div className="sidebar-group-title">{t(group.key, group.label)}</div>
                  {allowed.map(item => (
                    <Link key={item.path} to={item.path} className={`sidebar-item${location.pathname === item.path ? ' active' : ''}`} onClick={() => setSidebarOpen(false)}>
                      {item.icon} <span>{t(item.key, item.defaultLabel)}</span>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="sidebar-footer">
            <div className="sidebar-user-name">{user?.firstName} {user?.lastName}</div>
            <button type="button" onClick={onLogout} className="sidebar-logout-btn"><LogOut size={16} /></button>
          </div>
        </aside>
        {isSidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

        <div className="main-content">
          <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading Nine Inventory...</div>}>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={wrap(Dashboard, 'dashboard')} />
              <Route path="/inventory" element={wrap(InventoryPage, 'inventory')} />
              <Route path="/production" element={wrap(ProductionPage, 'production')} />
              <Route path="/sales" element={wrap(SalesPage, 'sales')} />
              <Route path="/purchases" element={wrap(PurchasesPage, 'purchases')} />
              <Route path="/deliveries" element={wrap(DeliveriesPage, 'deliveries')} />
              <Route path="/partners" element={wrap(PartnersPage, 'partners')} />
              <Route path="/finance" element={wrap(FinancePage, 'finance')} />
              <Route path="/reports" element={wrap(ReportsPage, 'reports')} />
              <Route path="/users" element={wrap(UsersPage, 'users')} />
              <Route path="/settings" element={wrap(SettingsPage, 'settings')} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Suspense>
        </div>
      </div>

      <nav className="mobile-bottom-nav">
        {quickItems.map(item => (
          <Link key={item.path} to={item.path} className={`mobile-bottom-nav-item${location.pathname === item.path ? ' active' : ''}`}>
            {item.icon}<span>{t(item.key, item.label)}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setSidebarOpen(p => !p)} className={`mobile-bottom-nav-item${isSidebarOpen ? ' active' : ''}`}>
          <Menu size={19} /><span>Menu</span>
        </button>
      </nav>
      <EthiopianDateBridge />
    </div>
  );
};

export default InventoryWorkspace;
