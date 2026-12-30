import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect, lazy, Suspense } from 'react';
import axios from 'axios';
import API_URL from './config';
import LicenseGate from './components/LicenseGate';
import { LanguageProvider } from './context/LanguageContext';
import { isRootPortal, getHostSubdomain } from './utils/domainUtils';
import { getPluginWorkspaceComponent } from './apps/registry';

const Login = lazy(() => import('./pages/Login'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const RegisterCompany = lazy(() => import('./pages/RegisterCompany'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));

const logoutUser = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('app_type');
  localStorage.removeItem('enabled_apps');
  const base = window.location.pathname.startsWith('/nineapp') ? '/nineapp' : '';
  window.location.href = `${base}/login`;
};

function decodeJwtPayload(tokenStr) {
  if (!tokenStr || tokenStr === 'null' || tokenStr === 'undefined') return null;
  try {
    const parts = tokenStr.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
  } catch (_) {
    return null;
  }
}

axios.interceptors.request.use(config => {
  const cleanUrl = String(config.url || '').split('?')[0];
  const isLoginReq = cleanUrl.endsWith('/auth/login');

  if (!isLoginReq) {
    const token = localStorage.getItem('token');
    if (token && token !== 'null' && token !== 'undefined') {
      config.headers['Authorization'] = `Bearer ${token}`;
      config.headers['x-auth-token'] = token;
    }
  }
  const sub = getHostSubdomain() || localStorage.getItem('workspace');
  if (sub && sub !== 'null' && sub !== 'undefined') {
    config.headers['x-tenant-subdomain'] = sub;
  }
  if (!isLoginReq) {
    const activeAppHdr = localStorage.getItem('app_type');
    if (activeAppHdr && activeAppHdr !== 'null' && activeAppHdr !== 'undefined') {
      config.headers['x-app-type'] = activeAppHdr;
    }
  }
  return config;
});

function getLocalTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function isTokenExpiredOrPastDay(tokenStr) {
  if (!tokenStr || tokenStr === 'null' || tokenStr === 'undefined') return false;
  try {
    const parts = tokenStr.split('.');
    if (parts.length !== 3) return true;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload.exp && Date.now() >= payload.exp * 1000) return true;
    if (payload.loginDay && payload.loginDay !== getLocalTodayKey()) return true;
    return false;
  } catch (_) {
    return false;
  }
}

axios.interceptors.response.use(
  res => res,
  err => {
    const status = err.response?.status;
    const code = err.response?.data?.code;
    const shouldLogout =
      status === 401 ||
      code === 'SESSION_EXPIRED' ||
      code === 'ROLE_CHANGED' ||
      code === 'ACCOUNT_SUSPENDED' ||
      code === 'USER_REMOVED';

    if (shouldLogout) {
      const p = window.location.pathname;
      if (!p.includes('/login') && !p.includes('/register') && !p.includes('/superadmin') && p !== '/') {
        const msg = err.response?.data?.message || 'Your session has expired. Please sign in again.';
        try { sessionStorage.setItem('auth_logout_reason', msg); } catch (_) {}
        logoutUser();
      }
    }
    return Promise.reject(err);
  }
);

function getRouterBasename() {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/nineapp')) {
    return '/nineapp';
  }
  return '/';
}

const PageLoader = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: 'var(--text-muted)', fontWeight: 600 }}>
    Loading Nine App...
  </div>
);

function App() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });
  const [token, setToken] = useState(() => {
    const t = localStorage.getItem('token');
    return (t && t !== 'null' && t !== 'undefined') ? t : null;
  });
  const [tenantInfo, setTenantInfo] = useState(null);
  const [appType, setAppType] = useState(() => localStorage.getItem('app_type') || 'inventory');
  const [enabledApps, setEnabledApps] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('enabled_apps') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  });

  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
    localStorage.setItem('theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Client-side daily/expiry session watcher so idle tabs also auto-sign-out at midnight or after 24h
  useEffect(() => {
    const checkSession = () => {
      const t = localStorage.getItem('token');
      const p = window.location.pathname;
      if (t && !p.includes('/login') && !p.includes('/register') && !p.includes('/superadmin') && p !== '/') {
        if (isTokenExpiredOrPastDay(t)) {
          try { sessionStorage.setItem('auth_logout_reason', 'Your daily session has expired. Please sign in again.'); } catch (_) {}
          logoutUser();
        }
      }
    };
    checkSession();
    const timer = setInterval(checkSession, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    axios.get(`${API_URL}/saas/tenant-info`)
      .then(res => {
        if (res.data) {
          setTenantInfo(res.data);
          const activeToken = localStorage.getItem('token');
          const decoded = decodeJwtPayload(activeToken);
          const storedApp = localStorage.getItem('app_type');
          const serverApps = Array.isArray(res.data.enabled_apps) ? res.data.enabled_apps : [];
          const curUser = (() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } })();
          const isAdmin = Boolean(curUser?.role && curUser.role.toLowerCase() === 'admin');

          if (activeToken && decoded) {
            // Authenticated session: bind strictly to the token's appType & accessibleApps (never overwrite with primary app)
            const tokenApp = decoded.appType || storedApp;
            if (tokenApp && (serverApps.length === 0 || serverApps.includes(tokenApp))) {
              setAppType(tokenApp);
              localStorage.setItem('app_type', tokenApp);
            }
            if (isAdmin && serverApps.length > 0) {
              setEnabledApps(serverApps);
              localStorage.setItem('enabled_apps', JSON.stringify(serverApps));
            } else if (Array.isArray(decoded.accessibleApps) && decoded.accessibleApps.length > 0) {
              const scoped = serverApps.length > 0
                ? decoded.accessibleApps.filter(a => serverApps.includes(a))
                : decoded.accessibleApps;
              const finalApps = scoped.length > 0 ? scoped : [tokenApp || 'inventory'];
              setEnabledApps(finalApps);
              localStorage.setItem('enabled_apps', JSON.stringify(finalApps));
            }
          } else {
            // Unauthenticated / login page hydration
            if (!storedApp || (serverApps.length > 0 && !serverApps.includes(storedApp))) {
              if (res.data.app_type) {
                setAppType(res.data.app_type);
                localStorage.setItem('app_type', res.data.app_type);
              }
            }
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleSwitchApp = async (targetApp) => {
    try {
      const res = await axios.post(`${API_URL}/auth/switch-app`, { targetApp });
      if (res.data?.token) {
        localStorage.setItem('token', res.data.token);
        localStorage.setItem('user', JSON.stringify(res.data.user));
        localStorage.setItem('app_type', res.data.app_type || targetApp);
        if (Array.isArray(res.data.enabled_apps)) {
          localStorage.setItem('enabled_apps', JSON.stringify(res.data.enabled_apps));
          setEnabledApps(res.data.enabled_apps);
        }
        setToken(res.data.token);
        setUser(res.data.user);
        setAppType(res.data.app_type || targetApp);
        window.location.href = `${getRouterBasename() === '/' ? '' : getRouterBasename()}/dashboard`;
      }
    } catch (err) {
      alert(err.response?.data?.message || err.response?.data?.error || 'Could not switch application.');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    logoutUser();
  };

  const ActiveWorkspace = getPluginWorkspaceComponent(appType);
  const rootPortal = isRootPortal();

  return (
    <LanguageProvider>
      <Router basename={getRouterBasename()}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/register" element={<RegisterCompany />} />
            <Route path="/superadmin" element={<SuperAdmin />} />
            <Route path="/login" element={<Login />} />
            {rootPortal && !token && <Route path="/" element={<LandingPage />} />}
            <Route
              path="/*"
              element={
                token && user ? (
                  <LicenseGate>
                    <ActiveWorkspace
                      user={user}
                      darkMode={darkMode}
                      toggleDark={() => setDarkMode(d => !d)}
                      onLogout={handleLogout}
                      tenantInfo={tenantInfo}
                      enabledApps={enabledApps}
                      activeApp={appType}
                      onSwitchApp={handleSwitchApp}
                    />
                  </LicenseGate>
                ) : (
                  rootPortal ? <LandingPage /> : <Navigate to="/login" replace />
                )
              }
            />
          </Routes>
        </Suspense>
      </Router>
    </LanguageProvider>
  );
}

export default App;
