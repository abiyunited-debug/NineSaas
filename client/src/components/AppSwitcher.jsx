import React, { useState, useRef, useEffect } from 'react';
import { LayoutGrid, Package, Building2, Users, Check, Loader2 } from 'lucide-react';

const APP_META = {
  inventory: {
    id: 'inventory',
    name: 'Nine Inventory',
    subtitle: 'Stock, Sales, Purchases & Finance',
    color: '#0369a1',
    bg: '#e0f2fe',
    icon: Package
  },
  building: {
    id: 'building',
    name: 'Nine BMG',
    subtitle: 'Properties, Leases & Rent Billing',
    color: '#0f766e',
    bg: '#ccfbf1',
    icon: Building2
  },
  hr: {
    id: 'hr',
    name: 'Nine HR',
    subtitle: 'Attendance, Leave & Payroll',
    color: '#6d28d9',
    bg: '#ede9fe',
    icon: Users
  }
};

const AppSwitcher = ({ enabledApps = [], activeApp = 'inventory', onSwitchApp }) => {
  const [open, setOpen] = useState(false);
  const [switchingTo, setSwitchingTo] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const validApps = (Array.isArray(enabledApps) ? enabledApps : [])
    .map(id => APP_META[String(id || '').toLowerCase()])
    .filter(Boolean);

  if (validApps.length <= 1 || typeof onSwitchApp !== 'function') {
    return null;
  }

  const handleSelect = async (appId) => {
    if (appId === activeApp) {
      setOpen(false);
      return;
    }
    setSwitchingTo(appId);
    try {
      await onSwitchApp(appId);
      setOpen(false);
    } finally {
      setSwitchingTo(null);
    }
  };

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <button
        type="button"
        onClick={() => setOpen(p => !p)}
        className="topbar-right-btn"
        title="Switch Nine App"
        style={{
          width: 34,
          height: 34,
          borderRadius: 9,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: open ? 'rgba(98, 201, 213, 0.22)' : 'rgba(255, 255, 255, 0.08)',
          border: '1px solid rgba(255, 255, 255, 0.16)',
          color: 'inherit'
        }}
      >
        <LayoutGrid size={16} />
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            minWidth: 255,
            background: 'var(--card-bg, #ffffff)',
            color: 'var(--text-color, #0f172a)',
            border: '1px solid var(--border-color, #e2e8f0)',
            borderRadius: 14,
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.18)',
            padding: 8,
            zIndex: 2000
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted, #64748b)', padding: '6px 10px 4px' }}>
            Switch Application
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {validApps.map(app => {
              const Icon = app.icon;
              const isCurrent = app.id === activeApp;
              const isBusy = switchingTo === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  disabled={Boolean(switchingTo)}
                  onClick={() => handleSelect(app.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    width: '100%',
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: 10,
                    border: isCurrent ? `1px solid ${app.color}44` : '1px solid transparent',
                    background: isCurrent ? `${app.bg}` : 'transparent',
                    cursor: 'pointer',
                    color: 'inherit'
                  }}
                >
                  <div style={{ width: 34, height: 34, borderRadius: 9, background: app.bg, color: app.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {isBusy ? <Loader2 size={16} className="spin" /> : <Icon size={17} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: isCurrent ? app.color : 'inherit' }}>{app.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted, #64748b)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {app.subtitle}
                    </div>
                  </div>
                  {isCurrent && <Check size={15} color={app.color} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default AppSwitcher;
