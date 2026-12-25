import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, CalendarCheck, CalendarClock, Wallet,
  BarChart3, ShieldCheck, Settings as SettingsIcon, LogOut, Menu, X,
  Calendar, LayoutList, Table as TableIcon
} from 'lucide-react';
import { getLogoUrl } from '../../utils/domainUtils';
import EthiopianDateBridge from '../../components/EthiopianDateBridge';
import AppSwitcher from '../../components/AppSwitcher';
import { formatEthiopianDate, parseDisplayDateToEthiopian } from '../../utils/ethiopianDate';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const EmployeesPage = lazy(() => import('./pages/Employees'));
const AttendancePage = lazy(() => import('./pages/Attendance'));
const LeavePage = lazy(() => import('./pages/Leave'));
const PayrollPage = lazy(() => import('./pages/Payroll'));
const ReportsPage = lazy(() => import('./pages/Reports'));
const UsersPage = lazy(() => import('./pages/Users'));
const SettingsPage = lazy(() => import('./pages/Settings'));

const HR_NAV_ITEMS = [
  { path: '/dashboard', module: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={15} /> },
  { path: '/employees', module: 'employees', label: 'Employees & Shifts', icon: <Users size={15} /> },
  { path: '/attendance', module: 'attendance', label: 'Attendance', icon: <CalendarCheck size={15} /> },
  { path: '/leave', module: 'leave', label: 'Leave (ET Law)', icon: <CalendarClock size={15} /> },
  { path: '/payroll', module: 'payroll', label: 'Payroll', icon: <Wallet size={15} /> },
  { path: '/reports', module: 'reports', label: 'Reports', icon: <BarChart3 size={15} /> },
  { path: '/users', module: 'users', label: 'Users', icon: <ShieldCheck size={15} /> },
  { path: '/settings', module: 'settings', label: 'Settings', icon: <SettingsIcon size={15} /> }
];

const HRWorkspace = ({ user, darkMode, toggleDark, onLogout, tenantInfo, enabledApps = [], activeApp = 'hr', onSwitchApp }) => {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileTableMode, setMobileTableMode] = useState(() => localStorage.getItem('mobile_list_mode') === 'table');

  const isAdmin = Boolean(user?.role && user.role.toLowerCase() === 'admin');
  const isModuleAllowed = (mod) => {
    if (isAdmin) return true;
    const perms = user?.permissions;
    if (!perms) return false;
    if (Array.isArray(perms)) return perms.includes('*') || perms.includes(mod);
    return Boolean(perms[mod]?.view);
  };
  const allowedNavItems = HR_NAV_ITEMS.filter(item => isModuleAllowed(item.module));
  const fallbackPath = allowedNavItems[0]?.path || '/dashboard';
  const wrapHR = (Comp, mod) => {
    if (mod && !isModuleAllowed(mod)) return <Navigate to={fallbackPath} replace />;
    return <Comp user={user} />;
  };

  const companyTitle = tenantInfo?.company_name || user?.company_name || 'Nine HR';
  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'A';

  useEffect(() => {
    document.body.classList.toggle('mobile-table-view', mobileTableMode);
    localStorage.setItem('mobile_list_mode', mobileTableMode ? 'table' : 'card');
  }, [mobileTableMode]);

  useEffect(() => {
    const stampMobileAndDates = () => {
      const tables = document.querySelectorAll('table.premium-table, table.dataTable, table.table-custom');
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
            if (lower.includes('date') && !td.querySelector('[data-eth-rendered]')) {
              const ethStr = parseDisplayDateToEthiopian((td.innerText || td.textContent || '').trim());
              if (ethStr && td.getAttribute('data-eth-cell') !== ethStr) td.setAttribute('data-eth-cell', ethStr);
            }
          });
        });
      });
    };
    stampMobileAndDates();
    const timer = setTimeout(stampMobileAndDates, 300);
    const observer = new MutationObserver(() => requestAnimationFrame(stampMobileAndDates));
    observer.observe(document.querySelector('.app-container') || document.body, { childList: true, subtree: true });
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [location.pathname, mobileTableMode]);

  return (
    <div className="app-container">
      <div className="topbar">
        <button type="button" className="topbar-right-btn mobile-only" onClick={() => setSidebarOpen(p => !p)} style={{ marginLeft: 8 }}>
          <Menu size={20} />
        </button>
        <div className="topbar-brand" style={{ gap: '8px' }}>
          <AppSwitcher enabledApps={enabledApps} activeApp={activeApp} onSwitchApp={onSwitchApp} />
          <img src={getLogoUrl()} alt="Nine HR" style={{ width: 26, height: 26, objectFit: 'contain', background: '#fff', borderRadius: 6, padding: 2 }} />
          <span>{companyTitle}</span>
        </div>

        <nav className="topbar-nav desktop-only">
          {allowedNavItems.map(item => (
            <NavLink key={item.path} to={item.path} className={({ isActive }) => `topbar-nav-item${isActive ? ' active' : ''}`}>
              {item.icon}<span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="topbar-right">
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('open-ethiopian-calendar'))} className="eth-topbar-date-pill">
            <Calendar size={13} />
            <span className="greg-main-pill">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            <span className="eth-sub-pill">• {formatEthiopianDate(new Date())}</span>
          </button>
          <button type="button" onClick={() => setMobileTableMode(p => !p)} className="mobile-list-mode-btn mobile-only">
            {mobileTableMode ? <LayoutList size={14} /> : <TableIcon size={14} />}
            <span>{mobileTableMode ? 'Cards' : 'Table'}</span>
          </button>
          <button type="button" className={`topbar-right-btn dark-toggle ${darkMode ? 'dark' : 'light'}`} onClick={toggleDark} style={{ width: 40, height: 22, marginRight: 2 }} />
          <div className="topbar-user-pill">
            <div className="topbar-avatar">{initials}</div>
            <span className="desktop-only">{user?.firstName} {user?.lastName}</span>
          </div>
          <button type="button" className="topbar-right-btn" title="Logout" onClick={onLogout}><LogOut size={16} /></button>
        </div>
      </div>

      <div className="app-body">
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div className="sidebar-header">
            <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--odoo-primary)' }}>{companyTitle}</span>
            <button type="button" onClick={() => setSidebarOpen(false)} className="sidebar-close-btn"><X size={20} /></button>
          </div>
          <div className="sidebar-nav-list">
            {allowedNavItems.map(item => (
              <NavLink key={item.path} to={item.path} onClick={() => setSidebarOpen(false)} className={({ isActive }) => `sidebar-item${isActive ? ' active' : ''}`}>
                {item.icon}<span>{item.label}</span>
              </NavLink>
            ))}
          </div>
          <div className="sidebar-footer">
            <div className="sidebar-user-name">{user?.firstName} {user?.lastName}</div>
            <button type="button" onClick={onLogout} className="sidebar-logout-btn"><LogOut size={16} /></button>
          </div>
        </aside>
        {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

        <div className="main-content">
          <Suspense fallback={<div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading Nine HR...</div>}>
            <Routes>
              <Route path="/" element={<Navigate to={fallbackPath} replace />} />
              <Route path="/dashboard" element={wrapHR(Dashboard, 'dashboard')} />
              <Route path="/employees" element={wrapHR(EmployeesPage, 'employees')} />
              <Route path="/attendance" element={wrapHR(AttendancePage, 'attendance')} />
              <Route path="/leave" element={wrapHR(LeavePage, 'leave')} />
              <Route path="/payroll" element={wrapHR(PayrollPage, 'payroll')} />
              <Route path="/reports" element={wrapHR(ReportsPage, 'reports')} />
              <Route path="/users" element={wrapHR(UsersPage, 'users')} />
              <Route path="/settings" element={wrapHR(SettingsPage, 'settings')} />
              <Route path="*" element={<Navigate to={fallbackPath} replace />} />
            </Routes>
          </Suspense>
        </div>
      </div>

      <nav className="mobile-bottom-nav">
        {allowedNavItems.slice(0, 4).map(item => (
          <NavLink key={item.path} to={item.path} className={({ isActive }) => `mobile-bottom-nav-item${isActive ? ' active' : ''}`}>
            {item.icon}<span>{item.label.split(' ')[0]}</span>
          </NavLink>
        ))}
        <button type="button" onClick={() => setSidebarOpen(p => !p)} className={`mobile-bottom-nav-item${sidebarOpen ? ' active' : ''}`}>
          <Menu size={19} /><span>Menu</span>
        </button>
      </nav>
      <EthiopianDateBridge />
    </div>
  );
};

export default HRWorkspace;
