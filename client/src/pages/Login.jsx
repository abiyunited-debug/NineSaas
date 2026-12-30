import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, Lock, EyeOff, Eye, Box, Building2, Layers } from 'lucide-react';

import API_URL from '../config';
import { getHostSubdomain, getLogoUrl } from '../utils/domainUtils';
import { getAppMeta } from '../apps/registry';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [workspace, setWorkspace] = useState(() => getHostSubdomain() || localStorage.getItem('workspace') || '');
    const [selectedApp, setSelectedApp] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [sessionNotice, setSessionNotice] = useState('');
    const [tenantInfo, setTenantInfo] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        try {
            const reason = sessionStorage.getItem('auth_logout_reason');
            if (reason) {
                setSessionNotice(reason);
                sessionStorage.removeItem('auth_logout_reason');
            }
        } catch (_) {}
        const sub = getHostSubdomain();
        if (sub) {
            setWorkspace(sub);
            localStorage.setItem('workspace', sub);
        }
        axios.get(`${API_URL}/saas/tenant-info`)
            .then(res => setTenantInfo(res.data))
            .catch(() => {});
    }, []);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        try {
            const payload = { username, password, workspace };
            if (selectedApp) payload.appType = selectedApp;
            const res = await axios.post(`${API_URL}/auth/login`, payload);
            const resolvedApp = res.data.app_type || tenantInfo?.app_type || 'inventory';
            const resolvedEnabledApps = Array.isArray(res.data.enabled_apps) && res.data.enabled_apps.length > 0
                ? res.data.enabled_apps
                : [resolvedApp];
            localStorage.setItem('token', res.data.token);
            localStorage.setItem('user', JSON.stringify(res.data.user));
            localStorage.setItem('app_type', resolvedApp);
            localStorage.setItem('enabled_apps', JSON.stringify(resolvedEnabledApps));
            if (res.data.workspace) {
                localStorage.setItem('workspace', res.data.workspace);
                document.cookie = `tenant_subdomain=${encodeURIComponent(res.data.workspace)}; path=/; max-age=604800`;
            }
            navigate('/dashboard');
            window.location.reload();
        } catch (err) {
            setError(err.response?.data?.message || err.response?.data?.error || 'Login failed');
        }
    };

    return (
        <div className="login-page">
            <div className="login-card">
                <div className="login-header">
                    <div className="login-logo-container">
                        <div className="login-icon">
                            <img
                                src={getLogoUrl()}
                                alt="Logo"
                                style={{ width: '42px', height: '42px', objectFit: 'contain' }}
                            />
                        </div>
                        <div className="login-title-group">
                            <h1 className="login-title">
                                {tenantInfo?.company_name || 'Nine Inventory'}
                            </h1>
                            <span className="login-subtitle">
                                {tenantInfo?.subdomain
                                    ? `${tenantInfo.subdomain} • ${tenantInfo.app_name || getAppMeta(tenantInfo.app_type).shortName}`
                                    : 'Core Cloud Platform'}
                            </span>
                        </div>
                    </div>
                    <p className="login-welcome">
                        {tenantInfo?.company_name 
                            ? `Welcome to ${tenantInfo.company_name}! Sign in to continue.`
                            : 'Welcome! Please enter your details to sign in.'
                        }
                    </p>
                </div>

                {sessionNotice && (
                    <div style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: '10px', padding: '10px 12px', textAlign: 'center', marginBottom: '14px', fontSize: '0.85rem', fontWeight: 600 }}>
                        {sessionNotice}
                    </div>
                )}
                {error && <div style={{ color: '#ef4444', textAlign: 'center', marginBottom: '16px', fontSize: '0.9rem' }}>{error}</div>}

                <form onSubmit={handleLogin} className="login-form">
                    {(tenantInfo?.isPortal || !tenantInfo?.subdomain) && (
                        <div className="login-input-group">
                            <label>Company Workspace (Optional)</label>
                            <div className="login-input-wrapper">
                                <Building2 size={18} className="login-input-icon" />
                                <input 
                                    type="text" 
                                    placeholder="e.g. abc (or leave empty for auto-detect)" 
                                    value={workspace} 
                                    onChange={e => setWorkspace(e.target.value)} 
                                />
                            </div>
                        </div>
                    )}

                    <div className="login-input-group">
                        <label>Email / Username</label>
                        <div className="login-input-wrapper">
                            <Mail size={18} className="login-input-icon" />
                            <input 
                                type="text" 
                                placeholder="admin" 
                                value={username} 
                                onChange={e => setUsername(e.target.value)} 
                                required 
                            />
                        </div>
                    </div>

                    <div className="login-input-group">
                        <label>Password</label>
                        <div className="login-input-wrapper">
                            <Lock size={18} className="login-input-icon" />
                            <input 
                                type={showPassword ? "text" : "password"} 
                                placeholder="Enter your password" 
                                value={password} 
                                onChange={e => setPassword(e.target.value)} 
                                required 
                            />
                            <button type="button" className="login-input-action" onClick={() => setShowPassword(!showPassword)}>
                                {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                            </button>
                        </div>
                    </div>

                    {Array.isArray(tenantInfo?.enabled_apps) && tenantInfo.enabled_apps.length > 1 && (
                        <div className="login-input-group">
                            <label>Workspace App</label>
                            <div className="login-input-wrapper">
                                <Layers size={18} className="login-input-icon" />
                                <select
                                    value={selectedApp}
                                    onChange={e => setSelectedApp(e.target.value)}
                                    style={{
                                        width: '100%', padding: '10px 12px 10px 38px',
                                        border: 'none', background: 'transparent',
                                        color: 'inherit', fontSize: '0.92rem', outline: 'none'
                                    }}
                                >
                                    <option value="">Auto-detect my assigned app</option>
                                    {tenantInfo.enabled_apps.map(appId => (
                                        <option key={appId} value={appId}>
                                            {getAppMeta(appId)?.shortName || appId}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    )}

                    <button className="login-btn-primary" type="submit">Sign In</button>
                </form>
            </div>
        </div>
    );
};

export default Login;
