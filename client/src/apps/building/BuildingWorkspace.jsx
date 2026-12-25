import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, LogOut, Menu, X, Settings as SettingsIcon,
  ChevronDown, Check, Building2, FileText, CreditCard, ShieldCheck,
  Calendar, LayoutList, Table as TableIcon
} from 'lucide-react';
import { hasPermission, hasAnyTabPermission } from './utils/authUtils';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import EthiopianDateBridge from '../../components/EthiopianDateBridge';
import AppSwitcher from '../../components/AppSwitcher';
import { formatEthiopianDate, parseDisplayDateToEthiopian } from '../../utils/ethiopianDate';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const PropertiesPage = lazy(() => import('./pages/Properties'));
const TenantsPage = lazy(() => import('./pages/Tenants'));
const ContractsPage = lazy(() => import('./pages/Contracts'));
const InvoicesPage = lazy(() => import('./pages/Invoices'));
const UsersPage = lazy(() => import('./pages/Users'));
const SettingsPage = lazy(() => import('./pages/Settings'));

const BMG_NAV_ITEMS = [
  { path: '/dashboard', key: 'nav.dashboard', defaultLabel: 'Dashboard', icon: <LayoutDashboard size={14} />, module: 'dashboard' },
  { path: '/properties', key: 'nav.properties', defaultLabel: 'Properties & Units', icon: <Building2 size={14} />, module: 'properties' },
  { path: '/tenants', key: 'nav.tenants', defaultLabel: 'Tenants', icon: <Users size={14} />, module: 'tenants' },
  { path: '/contracts', key: 'nav.contracts', defaultLabel: 'Lease Contracts', icon: <FileText size={14} />, module: 'contracts' },
  { path: '/invoices', key: 'nav.invoices', defaultLabel: 'Invoices & Billing', icon: <CreditCard size={14} />, module: 'invoices' },
  { path: '/users', key: 'nav.users', defaultLabel: 'Users & Access', icon: <ShieldCheck size={14} />, module: 'users' },
  { path: '/settings', key: 'nav.settings', defaultLabel: 'Settings', icon: <SettingsIcon size={14} />, module: 'settings' }
];

const BmgLanguageDropdown = ({ darkMode }) => {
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
        title="Change Language"
      >
        <span>{currentLang.flag}</span>
        <span>{currentLang.native}</span>
        <ChevronDown size={12} />
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute', top: 'calc(100% + 8px)', right: 0, minWidth: '165px',
            background: darkMode ? '#1e293b' : '#ffffff', borderRadius: '12px', padding: '6px',
            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.18)',
            border: darkMode ? '1px solid rgba(51, 65, 85, 0.8)' : '1px solid #e2e8f0', zIndex: 9999
          }}
        >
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
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>{item.flag}</span> {item.native}
                </span>
                {isSelected && <Check size={14} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const BmgLayout = ({ children, user, darkMode, toggleDark, onLogout, tenantInfo, enabledApps = [], activeApp = 'building', onSwitchApp }) => {
  const { t, language } = useLanguage();
  const location = useLocation();
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [mobileTableView, setMobileTableView] = useState(() => localStorage.getItem('mobileTableView') === 'true');

  const isAdmin = user?.role && user.role.toLowerCase() === 'admin';
  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'A';
  const companyTitle = tenantInfo?.company_name || user?.company_name || 'Nine BMG';

  const isModuleAllowed = (module) => {
    if (isAdmin) return true;
    return hasPermission(user, module, 'view') && hasAnyTabPermission(user, module);
  };

  useEffect(() => {
    document.body.classList.toggle('mobile-table-mode', mobileTableView);
    localStorage.setItem('mobileTableView', String(mobileTableView));
  }, [mobileTableView]);

  // Auto-label tables for Mobile Card View + Dual Ethiopian Dates in Date columns
  useEffect(() => {
    const stampMobileTableLabels = () => {
      const tables = document.querySelectorAll('table.table, table.table-custom, table.dataTable');
      tables.forEach(table => {
        const ths = Array.from(table.querySelectorAll('thead th'));
        if (ths.length === 0) return;
        const headers = ths.map(th => (th.innerText || th.textContent || '').replace(/[▲▼↑↓]/g, '').trim());
        const rows = table.querySelectorAll('tbody tr');
        rows.forEach(tr => {
          if (tr.classList.contains('child')) return;
          const tds = Array.from(tr.children).filter(el => el.tagName === 'TD');
          if (tds.length === 1 && tds[0].hasAttribute('colspan')) return;
          tds.forEach((td, idx) => {
            const label = headers[idx] || '';
            if (td.getAttribute('data-label') !== label) td.setAttribute('data-label', label);
            const lowerLabel = label.toLowerCase();
            if (lowerLabel.includes('date') || lowerLabel.includes('due') || lowerLabel.includes('start') || lowerLabel.includes('end') || lowerLabel.includes('日期')) {
              const cellText = (td.innerText || td.textContent || '').trim();
              const ethStr = parseDisplayDateToEthiopian(cellText);
              if (ethStr && td.getAttribute('data-eth-cell') !== ethStr) {
                td.setAttribute('data-eth-cell', ethStr);
              }
            }
          });
        });
      });
    };

    stampMobileTableLabels();
    const timer = setTimeout(stampMobileTableLabels, 300);
    let rafId = null;
    const observer = new MutationObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(stampMobileTableLabels);
    });
    const mainEl = document.querySelector('.app-container') || document.body;
    observer.observe(mainEl, { childList: true, subtree: true });

    return () => {
      clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [location.pathname, language, mobileTableView]);

  const mobileQuickLinks = [
    { path: '/dashboard', label: 'Home', icon: <LayoutDashboard size={19} />, module: 'dashboard' },
    { path: '/properties', label: 'Units', icon: <Building2 size={19} />, module: 'properties' },
    { path: '/contracts', label: 'Leases', icon: <FileText size={19} />, module: 'contracts' },
    { path: '/invoices', label: 'Billing', icon: <CreditCard size={19} />, module: 'invoices' }
  ].filter(i => isModuleAllowed(i.module));

  return (
    <div className="app-container">
      {/* Topbar */}
      <div className="topbar">
        <button type="button" className="topbar-right-btn mobile-only" onClick={() => setSidebarOpen(p => !p)} style={{ marginLeft: 10 }}>
          <Menu size={20} />
        </button>

        <div className="topbar-brand" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AppSwitcher enabledApps={enabledApps} activeApp={activeApp} onSwitchApp={onSwitchApp} />
          <Building2 size={19} color="var(--odoo-primary)" />
          <span style={{ fontWeight: 800, fontSize: '0.98rem', letterSpacing: '-0.02em', maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {companyTitle}
          </span>
        </div>

        <nav className="topbar-nav desktop-only">
          {BMG_NAV_ITEMS.map(item => {
            if (!isModuleAllowed(item.module)) return null;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) => `topbar-nav-item${isActive ? ' active' : ''}`}
              >
                {item.icon}
                {t(item.key, item.defaultLabel)}
              </NavLink>
            );
          })}
        </nav>

        <div className="topbar-right">
          {/* Live Current Date Pill: Gregorian Main + Ethiopian Secondary */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-ethiopian-calendar'))}
            className="eth-topbar-date-pill"
            title="Today in Gregorian (Main) & Ethiopian (Secondary) Calendar — Click to open calendar"
          >
            <Calendar size={13} />
            <span className="greg-main-pill">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            <span className="eth-sub-pill">• {formatEthiopianDate(new Date())}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTableView(p => !p)}
            className="mobile-list-mode-btn mobile-only"
            title={mobileTableView ? 'Switch to Mobile Card View' : 'Switch to Compact Table View'}
          >
            {mobileTableView ? <LayoutList size={14} /> : <TableIcon size={14} />}
            <span>{mobileTableView ? 'Cards' : 'Table'}</span>
          </button>

          <BmgLanguageDropdown darkMode={darkMode} />

          <button
            type="button"
            className={`topbar-right-btn dark-toggle ${darkMode ? 'dark' : 'light'}`}
            onClick={toggleDark}
            style={{ width: 40, height: 22, marginRight: 2 }}
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          />

          <div className="topbar-avatar desktop-only" title={`${user?.firstName || ''} ${user?.lastName || ''} (${user?.role || 'Admin'})`}>
            {initials}
          </div>

          <button type="button" className="topbar-right-btn desktop-only" onClick={onLogout} title="Sign Out">
            <LogOut size={16} />
          </button>
        </div>
      </div>

      {/* Body + Mobile Slide-Out Sidebar */}
      <div className="app-body">
        <aside className={`sidebar${isSidebarOpen ? ' open' : ''}`}>
          <div className="sidebar-header">
            <div className="d-flex align-items-center gap-2">
              <Building2 size={18} color="var(--odoo-primary)" />
              <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--odoo-primary)' }}>{companyTitle}</span>
            </div>
            <button type="button" className="sidebar-close-btn" onClick={() => setSidebarOpen(false)}>
              <X size={20} />
            </button>
          </div>

          <div className="sidebar-nav-list">
            {BMG_NAV_ITEMS.map(item => {
              if (!isModuleAllowed(item.module)) return null;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => `sidebar-item${isActive ? ' active' : ''}`}
                >
                  {item.icon}
                  <span>{t(item.key, item.defaultLabel)}</span>
                </NavLink>
              );
            })}
          </div>

          <div className="sidebar-footer">
            <div className="sidebar-user-name">{user?.firstName} {user?.lastName}</div>
            <button type="button" className="sidebar-logout-btn" onClick={onLogout} title="Sign Out">
              <LogOut size={16} />
            </button>
          </div>
        </aside>
        {isSidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

        <div className="main-content">
          {children}
        </div>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-bottom-nav">
        {mobileQuickLinks.map(item => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => `mobile-bottom-nav-item${isActive ? ' active' : ''}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`mobile-bottom-nav-item${isSidebarOpen ? ' active' : ''}`}
          onClick={() => setSidebarOpen(p => !p)}
        >
          <Menu size={19} />
          <span>Menu</span>
        </button>
      </nav>

      {/* Shared Dual Gregorian + Ethiopian Calendar Bridge */}
      <EthiopianDateBridge />
    </div>
  );
};

const BuildingWorkspace = ({ user, darkMode, toggleDark, onLogout, tenantInfo, enabledApps = [], activeApp = 'building', onSwitchApp }) => {
  const isAdmin = user?.role && user.role.toLowerCase() === 'admin';
  const layoutProps = { user, darkMode, toggleDark, onLogout, tenantInfo, enabledApps, activeApp, onSwitchApp };

  const wrapPage = (Component, moduleName = null, requireAdmin = false) => {
    if (requireAdmin && !isAdmin) {
      return (
        <BmgLayout {...layoutProps}>
          <div style={{ padding: '40px 20px', textAlign: 'center', maxWidth: '600px', margin: '0 auto' }}>
            <div style={{ backgroundColor: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5', padding: '24px', borderRadius: '12px' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>🚫 Access Denied</h2>
              <p style={{ color: '#7f1d1d', margin: 0 }}>Settings is restricted to Admin users.</p>
            </div>
          </div>
        </BmgLayout>
      );
    }

    if (moduleName && !isAdmin && (!hasPermission(user, moduleName, 'view') || !hasAnyTabPermission(user, moduleName))) {
      return (
        <BmgLayout {...layoutProps}>
          <div style={{ padding: '40px 20px', textAlign: 'center', maxWidth: '600px', margin: '0 auto' }}>
            <div style={{ backgroundColor: '#fee2e2', color: '#ef4444', border: '1px solid #fca5a5', padding: '24px', borderRadius: '12px' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>🚫 Access Denied</h2>
              <p style={{ color: '#7f1d1d', margin: 0 }}>You do not have permission to view the {moduleName} module.</p>
            </div>
          </div>
        </BmgLayout>
      );
    }

    return (
      <BmgLayout {...layoutProps}>
        <Suspense fallback={
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
            <div className="spinner-border text-primary" role="status" style={{ width: '2.5rem', height: '2.5rem' }}>
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        }>
          <Component user={user} />
        </Suspense>
      </BmgLayout>
    );
  };

  return (
    <LanguageProvider>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={wrapPage(Dashboard, 'dashboard')} />
        <Route path="/properties" element={wrapPage(PropertiesPage, 'properties')} />
        <Route path="/tenants" element={wrapPage(TenantsPage, 'tenants')} />
        <Route path="/contracts" element={wrapPage(ContractsPage, 'contracts')} />
        <Route path="/invoices" element={wrapPage(InvoicesPage, 'invoices')} />
        <Route path="/users" element={wrapPage(UsersPage, 'users')} />
        <Route path="/settings" element={wrapPage(SettingsPage, 'settings', true)} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </LanguageProvider>
  );
};

export default BuildingWorkspace;
