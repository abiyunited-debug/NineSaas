import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Box } from 'lucide-react';
import API_URL from '../config';
import { isRootPortal } from '../../../utils/domainUtils';

const LicenseGate = ({ children }) => {
    const [status, setStatus] = useState({ loading: true, expired: false, reason: '', clientName: '', expiresAt: '', systemSignature: '' });
    const [licenseKey, setLicenseKey] = useState('');
    const [activating, setActivating] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const checkStatus = async () => {
        try {
            const res = await axios.get(`${API_URL}/license/status`);
            setStatus({
                loading: false,
                expired: res.data.expired,
                reason: res.data.reason || '',
                clientName: res.data.clientName || '',
                expiresAt: res.data.expiresAt || '',
                systemSignature: res.data.systemSignature || ''
            });
        } catch (e) {
            // If backend isn't responding or fails, treat as loading or error
            setStatus(s => ({ ...s, loading: false }));
        }
    };

    useEffect(() => {
        checkStatus();

        // Setup axios interceptor to block if any request returns 402 Payment Required
        const interceptor = axios.interceptors.response.use(
            response => response,
            error => {
                if (error.response && error.response.status === 402) {
                    setStatus(s => ({
                        ...s,
                        expired: true,
                        reason: error.response.data.message || 'License expired or missing'
                    }));
                }
                return Promise.reject(error);
            }
        );

        return () => {
            axios.interceptors.response.eject(interceptor);
        };
    }, []);

    const handleActivate = async (e) => {
        e.preventDefault();
        if (!licenseKey.trim()) return;
        setActivating(true);
        setErrorMsg('');
        try {
            await axios.post(`${API_URL}/license/activate`, { licenseKey: licenseKey.trim() });
            alert('System activated successfully!');
            window.location.reload();
        } catch (err) {
            setErrorMsg(err.response?.data?.message || 'Activation failed. Please check the license key.');
        } finally {
            setActivating(false);
        }
    };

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

    if (status.loading) {
        return (
            <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', fontFamily: 'Inter, sans-serif' }}>
                <div style={{ textAlign: 'center' }}>
                    <div className="spinner-border text-primary" role="status" style={{ width: '3rem', height: '3rem' }}></div>
                    <p style={{ marginTop: '16px', color: '#64748b', fontWeight: 500 }}>Checking system activation...</p>
                </div>
            </div>
        );
    }

    if (status.expired) {
        return (
            <div className="login-page">
                <div className="login-card" style={{ maxWidth: '500px' }}>
                    <div className="login-header">
                        <div className="login-logo-container">
                            <div className="login-icon">
                                <span style={{ fontSize: '24px', fontWeight: 800, color: '#3b82f6', fontStyle: 'italic', position: 'relative' }}>
                                    S
                                    <Box size={14} color="#1e293b" style={{ position: 'absolute', bottom: -2, left: -4, background: 'white', borderRadius: '2px' }}/>
                                </span>
                            </div>
                            <div className="login-title-group">
                                <h1 className="login-title">Nine</h1>
                                <span className="login-subtitle">Core Management</span>
                            </div>
                        </div>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1e293b', margin: '20px 0 8px 0', textAlign: 'center' }}>🔒 System Locked</h2>
                        <p className="login-welcome" style={{ margin: 0, textAlign: 'center' }}>
                            {status.reason === 'License expired' 
                                ? `Your subscription for "${status.clientName}" expired on ${new Date(status.expiresAt).toLocaleDateString()}.`
                                : 'A valid license key is required to access this system.'}
                        </p>
                    </div>

                    <form onSubmit={handleActivate} className="login-form">
                        <div className="login-input-group">
                            <label>System Hardware Signature</label>
                            <div style={{
                                display: 'flex', background: '#f8fafc', border: '1px solid #e2e8f0',
                                borderRadius: '12px', padding: '10px 14px', alignItems: 'center', justifyContent: 'space-between'
                            }}>
                                <code style={{ color: '#0f172a', fontWeight: 700, fontSize: '0.95rem' }}>{status.systemSignature}</code>
                                <button type="button" onClick={() => {
                                    navigator.clipboard.writeText(status.systemSignature);
                                    alert('Signature copied to clipboard!');
                                }} style={{
                                    background: '#eff6ff', color: '#1d4ed8', border: 'none',
                                    borderRadius: '6px', padding: '4px 10px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer'
                                }}>Copy</button>
                            </div>
                            <small style={{ color: '#64748b', display: 'block', marginTop: '6px', fontSize: '0.75rem' }}>
                                Share this signature with the administrator to receive your activation key.
                            </small>
                        </div>

                        <div className="login-input-group">
                            <label>Enter License Key</label>
                            <textarea
                                value={licenseKey}
                                onChange={e => setLicenseKey(e.target.value)}
                                rows="4"
                                placeholder="Paste your license key here..."
                                className="modern-input"
                                style={{
                                    width: '100%', fontFamily: 'monospace', fontSize: '0.85rem', resize: 'none'
                                }}
                                required
                            />
                        </div>

                        {errorMsg && (
                            <div style={{ color: '#ef4444', textAlign: 'center', marginBottom: '12px', fontSize: '0.9rem' }}>
                                {errorMsg}
                            </div>
                        )}

                        <button className="login-btn-primary" type="submit" disabled={activating}>
                            {activating ? 'Verifying Activation Key...' : 'Activate License'}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    const getDaysRemaining = () => {
        if (!status.expiresAt) return 999;
        const expDate = new Date(status.expiresAt);
        const now = new Date();
        const diffTime = expDate - now;
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    };

    const daysRemaining = getDaysRemaining();
    const showWarning = !status.expired && daysRemaining <= 15 && daysRemaining >= 0;

    return (
        <>
            {showWarning && (
                <div style={{
                    background: '#fffbeb', borderBottom: '1px solid #fde68a', color: '#b45309',
                    padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    gap: '12px', fontSize: '0.88rem', fontWeight: 600, fontFamily: 'Inter, sans-serif',
                    position: 'sticky', top: 0, zIndex: 99999, textAlign: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
                }}>
                    <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <span>
                        System Alert: Your subscription for "{status.clientName}" expires in {daysRemaining} day{daysRemaining === 1 ? '' : 's'} (on {new Date(status.expiresAt).toLocaleDateString()}). Please update your license key to prevent system lock.
                    </span>
                </div>
            )}
            {children}
        </>
    );
};

export default LicenseGate;
