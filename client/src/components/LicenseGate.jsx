import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Lock, AlertTriangle } from 'lucide-react';
import API_URL from '../config';

const LicenseGate = ({ children }) => {
    const [lockState, setLockState] = useState({
        locked: false,
        code: '',
        title: '',
        message: '',
        companyName: '',
        expiresAt: null
    });
    const [expiryInfo, setExpiryInfo] = useState({ companyName: '', expiresAt: null });

    useEffect(() => {
        const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
        const isPublicPortalPage =
            pathname.endsWith('/register') ||
            pathname.endsWith('/superadmin') ||
            pathname.endsWith('/welcome') ||
            pathname === '/' ||
            pathname === '/nineapp' ||
            pathname === '/nineapp/';

        if (!isPublicPortalPage) {
            axios.get(`${API_URL}/saas/tenant-info`)
                .then(res => {
                    const data = res.data || {};
                    if (data.isPortal || data.isSuperAdmin) return;
                    if (data.status === 'suspended') {
                        setLockState({
                            locked: true,
                            code: 'TENANT_SUSPENDED',
                            title: 'Workspace Disabled',
                            message: `The workspace "${data.company_name || data.subdomain}" has been disabled by your administrator. Please contact support to reactivate access.`,
                            companyName: data.company_name || '',
                            expiresAt: data.license_expires_at || null
                        });
                    } else if (data.is_expired) {
                        setLockState({
                            locked: true,
                            code: 'TENANT_EXPIRED',
                            title: 'Subscription Expired',
                            message: `The subscription for "${data.company_name || data.subdomain}" expired on ${new Date(data.license_expires_at).toLocaleDateString()}. Please contact your provider to renew.`,
                            companyName: data.company_name || '',
                            expiresAt: data.license_expires_at || null
                        });
                    } else if (data.license_expires_at) {
                        setExpiryInfo({
                            companyName: data.company_name || '',
                            expiresAt: data.license_expires_at
                        });
                    }
                })
                .catch(() => {});
        }

        const interceptor = axios.interceptors.response.use(
            response => response,
            error => {
                const status = error.response?.status;
                const data = error.response?.data || {};
                if (status === 403 && ['TENANT_SUSPENDED', 'TENANT_EXPIRED', 'APP_DISABLED'].includes(data.code)) {
                    setLockState({
                        locked: true,
                        code: data.code,
                        title:
                            data.code === 'TENANT_EXPIRED'
                                ? 'Subscription Expired'
                                : data.code === 'APP_DISABLED'
                                    ? 'Module Disabled'
                                    : 'Workspace Disabled',
                        message: data.error || data.message || 'This workspace is currently unavailable. Please contact your administrator.',
                        companyName: data.company_name || '',
                        expiresAt: data.expires_at || null
                    });
                }
                return Promise.reject(error);
            }
        );

        return () => {
            axios.interceptors.response.eject(interceptor);
        };
    }, []);

    const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
    const isPublicPortalPage =
        pathname.endsWith('/register') ||
        pathname.endsWith('/superadmin') ||
        pathname.endsWith('/welcome') ||
        pathname === '/' ||
        pathname === '/nineapp' ||
        pathname === '/nineapp/';

    if (isPublicPortalPage) {
        return children;
    }

    if (lockState.locked) {
        return (
            <div className="login-page">
                <div className="login-card" style={{ maxWidth: '480px', textAlign: 'center', padding: '36px 28px' }}>
                    <div style={{
                        width: 60, height: 60, borderRadius: '16px', margin: '0 auto 18px',
                        background: '#fee2e2', color: '#dc2626',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <Lock size={28} />
                    </div>
                    <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', margin: '0 0 10px 0' }}>
                        {lockState.title}
                    </h2>
                    <p style={{ color: '#475569', fontSize: '0.95rem', lineHeight: 1.6, margin: '0 0 24px 0' }}>
                        {lockState.message}
                    </p>
                    <button
                        type="button"
                        className="login-btn-primary"
                        onClick={() => window.location.reload()}
                    >
                        Retry Connection
                    </button>
                </div>
            </div>
        );
    }

    const daysRemaining = expiryInfo.expiresAt
        ? Math.ceil((new Date(expiryInfo.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : null;
    const showWarning = daysRemaining !== null && daysRemaining <= 15 && daysRemaining >= 0;

    return (
        <>
            {showWarning && (
                <div style={{
                    background: '#fffbeb', borderBottom: '1px solid #fde68a', color: '#b45309',
                    padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    gap: '10px', fontSize: '0.88rem', fontWeight: 600, fontFamily: 'Inter, sans-serif',
                    position: 'sticky', top: 0, zIndex: 99999, textAlign: 'center'
                }}>
                    <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                    <span>
                        Subscription Notice: "{expiryInfo.companyName}" expires in {daysRemaining} day{daysRemaining === 1 ? '' : 's'} (on {new Date(expiryInfo.expiresAt).toLocaleDateString()}). Please contact your administrator to renew.
                    </span>
                </div>
            )}
            {children}
        </>
    );
};

export default LicenseGate;
