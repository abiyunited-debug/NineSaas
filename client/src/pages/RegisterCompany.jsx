import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2, Package, Users, Layers, Globe, User, Mail, Phone, Lock,
  CheckCircle2, AlertCircle, ArrowRight, ArrowLeft, Loader2, Sparkles
} from 'lucide-react';
import axios from 'axios';
import API_URL from '../config';
import { formatSubdomainDisplay, getTenantUrl, getLogoUrl } from '../utils/domainUtils';
import { SAAS_APP_CATALOG, getAppMeta } from '../apps/registry';

const renderAppIcon = (iconName, size = 18) => {
  if (iconName === 'building') return <Building2 size={size} />;
  if (iconName === 'package') return <Package size={size} />;
  if (iconName === 'users') return <Users size={size} />;
  return <Layers size={size} />;
};

const RegisterCompany = () => {
  const logoSrc = getLogoUrl();
  const [searchParams] = useSearchParams();
  const initialApp = (searchParams.get('app') || 'inventory').toLowerCase();

  const [apps, setApps] = useState(SAAS_APP_CATALOG);
  const [formData, setFormData] = useState({
    app_type: SAAS_APP_CATALOG.some(a => a.id === initialApp) ? initialApp : 'inventory',
    company_name: '',
    subdomain: '',
    owner_name: '',
    owner_email: '',
    owner_phone: '',
    admin_username: 'admin',
    admin_password: '',
    plan: 'standard'
  });

  const [subdomainStatus, setSubdomainStatus] = useState({ checking: false, available: null, reason: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successData, setSuccessData] = useState(null);

  // Load registered SaaS apps dynamically from backend registry
  useEffect(() => {
    axios.get(`${API_URL}/saas/apps`)
      .then(res => {
        if (Array.isArray(res.data?.apps) && res.data.apps.length > 0) {
          setApps(res.data.apps);
          if (res.data.apps.some(a => a.id === initialApp)) {
            setFormData(prev => ({ ...prev, app_type: initialApp }));
          }
        }
      })
      .catch(() => {});
  }, [initialApp]);

  // Debounced check for subdomain availability
  useEffect(() => {
    const sub = formData.subdomain.trim().toLowerCase();
    if (!sub || sub.length < 3) {
      setSubdomainStatus({ checking: false, available: null, reason: '' });
      return;
    }

    setSubdomainStatus({ checking: true, available: null, reason: '' });
    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(`${API_URL}/saas/check-subdomain/${sub}`);
        setSubdomainStatus({
          checking: false,
          available: res.data.available,
          reason: res.data.reason || ''
        });
      } catch (err) {
        setSubdomainStatus({ checking: false, available: false, reason: 'Check failed' });
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [formData.subdomain]);

  const handleSubdomainChange = (e) => {
    const clean = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
    setFormData({ ...formData, subdomain: clean });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (subdomainStatus.available === false) {
      setError('Please choose an available subdomain before submitting.');
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/saas/register`, formData);
      if (!res.data || typeof res.data !== 'object' || !res.data.success) {
        setError('Backend API not reached (received HTML instead of JSON). In cPanel -> Setup Node.js App, click Save/Restart to link /api to Node.js.');
        return;
      }
      setSuccessData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const selectedAppMeta = getAppMeta(formData.app_type, apps);

  if (successData) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div className="dashboard-card" style={{ maxWidth: '580px', width: '100%', padding: '40px', borderTop: '4px solid var(--odoo-primary)', textAlign: 'center' }}>
          <div style={{ width: '64px', height: '64px', background: 'var(--odoo-primary-lt)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
            <CheckCircle2 size={36} color="var(--odoo-primary-dk)" />
          </div>

          <h2 style={{ fontSize: '24px', fontWeight: 800, color: '#1a3a3f', marginBottom: '10px' }}>
            Registration Submitted!
          </h2>

          <p style={{ color: 'var(--text-muted)', fontSize: '14.5px', lineHeight: '1.6', marginBottom: '24px' }}>
            Thank you for registering <b>{formData.company_name}</b> for <b>{selectedAppMeta.shortName}</b>. Your isolated database and workspace are being prepared.
          </p>

          <div style={{ background: 'var(--bg-color)', border: '1px solid #e0e0e0', padding: '16px 20px', borderRadius: '8px', marginBottom: '20px', textAlign: 'left' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>Your Reserved Workspace URL:</div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#1a3a3f' }}>
              <a href={getTenantUrl(formData.subdomain)} target="_blank" rel="noreferrer" style={{ color: 'var(--odoo-primary-dk)', textDecoration: 'none' }}>
                {getTenantUrl(formData.subdomain)}
              </a>
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '6px' }}>
              Application: <b>{selectedAppMeta.name}</b> • Admin Username: <b>{formData.admin_username}</b>
            </div>
          </div>

          <div style={{ background: 'var(--odoo-primary-lt)', border: '1px solid var(--odoo-primary)', padding: '14px 18px', borderRadius: '8px', color: '#1a3a3f', fontSize: '13px', marginBottom: '28px', textAlign: 'left' }}>
            ℹ️ <b>Next Steps:</b> An administrator will review and activate your workspace database. Once approved, you can log in directly at your company subdomain.
          </div>

          <Link
            to="/"
            className="btn-modern btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 26px', textDecoration: 'none' }}
          >
            Back to Home <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 16px' }}>
      <div className="dashboard-card" style={{ maxWidth: '720px', width: '100%', padding: '36px 40px', borderTop: '4px solid var(--odoo-primary)' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ width: '64px', height: '64px', margin: '0 auto 14px', borderRadius: '16px', background: 'var(--odoo-primary-lt)', border: '1px solid var(--odoo-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '10px', boxShadow: '0 6px 16px var(--odoo-primary-shadow)' }}>
            <img src={logoSrc} alt="Enin Tech Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <div className="badge-status" style={{ background: 'var(--odoo-primary-lt)', color: '#1a3a3f', border: '1px solid var(--odoo-primary)', padding: '5px 14px', fontWeight: 700, fontSize: '12px', marginBottom: '12px' }}>
            <Sparkles size={13} color="var(--odoo-primary-dk)" /> ENIN TECH SOLUTIONS PLC — MULTI-APP CLOUD PLATFORM
          </div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#1a3a3f', margin: '0 0 8px' }}>
            Register Your Company Workspace
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
            Choose your cloud application, claim your custom subdomain, and get an isolated company database.
          </p>
        </div>

        {error && (
          <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', color: '#dc2626', padding: '12px 16px', borderRadius: '12px', fontSize: '13px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>

          {/* Section 1: Choose Cloud Application */}
          <div style={{ marginBottom: '26px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 800, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.05em', marginBottom: '12px' }}>
              1. Choose Your Cloud Application
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
              {apps.map(app => {
                const isSelected = formData.app_type === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setFormData({ ...formData, app_type: app.id })}
                    style={{
                      textAlign: 'left',
                      padding: '15px 16px',
                      borderRadius: '14px',
                      cursor: 'pointer',
                      border: isSelected ? `2px solid ${app.badgeColor}` : '1.5px solid #e2e8f0',
                      background: isSelected ? app.badgeBg : '#ffffff',
                      boxShadow: isSelected ? `0 6px 16px ${app.badgeColor}22` : 'none',
                      transition: 'all 0.16s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '14.5px', color: isSelected ? app.badgeColor : '#1e293b' }}>
                        {renderAppIcon(app.icon, 18)}
                        <span>{app.shortName}</span>
                      </div>
                      {isSelected && <CheckCircle2 size={17} color={app.badgeColor} />}
                    </div>
                    <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45, marginBottom: '8px' }}>
                      {app.tagline}
                    </div>
                    {Array.isArray(app.features) && app.features.length > 0 && (
                      <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '11.5px', color: '#64748b', lineHeight: 1.5 }}>
                        {app.features.slice(0, 3).map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Company & Subdomain */}
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 800, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.05em', marginBottom: '14px' }}>
              2. Company &amp; Subdomain Details
            </h3>

            <div className="mb-3">
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                Company / Building Name *
              </label>
              <div style={{ position: 'relative' }}>
                <Building2 size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '12px' }} />
                <input
                  type="text"
                  required
                  placeholder={formData.app_type === 'building' ? 'e.g. Bole Star Commercial Center' : 'e.g. Acme Trading PLC'}
                  value={formData.company_name}
                  onChange={e => setFormData({ ...formData, company_name: e.target.value })}
                  className="form-control"
                  style={{ paddingLeft: '40px', height: '44px', borderRadius: '10px' }}
                />
              </div>
            </div>

            <div className="mb-3">
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                Desired Subdomain (Workspace URL) *
              </label>
              <div style={{ position: 'relative' }}>
                <Globe size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '12px' }} />
                <input
                  type="text"
                  required
                  placeholder={formData.app_type === 'building' ? 'bolestar' : 'acme'}
                  value={formData.subdomain}
                  onChange={handleSubdomainChange}
                  className="form-control"
                  style={{ paddingLeft: '40px', height: '44px', borderRadius: '10px' }}
                />
              </div>

              <div style={{ marginTop: '6px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {subdomainStatus.checking && (
                  <span style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Loader2 size={12} className="spin" /> Checking availability...
                  </span>
                )}
                {!subdomainStatus.checking && subdomainStatus.available === true && (
                  <span style={{ color: '#16a34a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <CheckCircle2 size={14} /> <b>{formData.subdomain}</b> is available!
                  </span>
                )}
                {!subdomainStatus.checking && subdomainStatus.available === false && (
                  <span style={{ color: '#dc2626', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={14} /> {subdomainStatus.reason}
                  </span>
                )}
                {!formData.subdomain && (
                  <span style={{ color: '#94a3b8' }}>Example: <code>acme</code> becomes <code>{formatSubdomainDisplay('acme')}</code></span>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Owner & Contact */}
          <div style={{ marginBottom: '24px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 800, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.05em', marginBottom: '14px' }}>
              3. Owner &amp; Contact Information
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                  Owner Full Name *
                </label>
                <div style={{ position: 'relative' }}>
                  <User size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '12px' }} />
                  <input
                    type="text"
                    required
                    placeholder="e.g. Abebe Kebede"
                    value={formData.owner_name}
                    onChange={e => setFormData({ ...formData, owner_name: e.target.value })}
                    className="form-control"
                    style={{ paddingLeft: '40px', height: '44px', borderRadius: '10px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                  Email Address *
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '12px' }} />
                  <input
                    type="email"
                    required
                    placeholder="owner@company.com"
                    value={formData.owner_email}
                    onChange={e => setFormData({ ...formData, owner_email: e.target.value })}
                    className="form-control"
                    style={{ paddingLeft: '40px', height: '44px', borderRadius: '10px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                  Phone Number
                </label>
                <div style={{ position: 'relative' }}>
                  <Phone size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '12px' }} />
                  <input
                    type="tel"
                    placeholder="0911002233"
                    value={formData.owner_phone}
                    onChange={e => setFormData({ ...formData, owner_phone: e.target.value })}
                    className="form-control"
                    style={{ paddingLeft: '40px', height: '44px', borderRadius: '10px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                  SaaS Plan
                </label>
                <select
                  value={formData.plan}
                  onChange={e => setFormData({ ...formData, plan: e.target.value })}
                  className="form-control"
                  style={{ height: '44px', borderRadius: '10px' }}
                >
                  <option value="starter">Starter</option>
                  <option value="standard">Standard</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 4: Initial Admin Login */}
          <div style={{ marginBottom: '32px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 800, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.05em', marginBottom: '14px' }}>
              4. Initial Company Admin Credentials
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                  Admin Username *
                </label>
                <input
                  type="text"
                  required
                  placeholder="admin"
                  value={formData.admin_username}
                  onChange={e => setFormData({ ...formData, admin_username: e.target.value })}
                  className="form-control"
                  style={{ height: '44px', borderRadius: '10px' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '6px', display: 'block' }}>
                  Admin Password *
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '12px' }} />
                  <input
                    type="password"
                    required
                    placeholder="Create a secure password"
                    value={formData.admin_password}
                    onChange={e => setFormData({ ...formData, admin_password: e.target.value })}
                    className="form-control"
                    style={{ paddingLeft: '40px', height: '44px', borderRadius: '10px' }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading || subdomainStatus.available === false}
            className="btn-modern btn-primary"
            style={{ width: '100%', height: '46px', fontSize: '14.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
          >
            {loading ? (
              <>
                <Loader2 size={18} className="spin" /> Provisioning {selectedAppMeta.shortName}...
              </>
            ) : (
              <>
                Register {selectedAppMeta.shortName} Workspace <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '13px', color: 'var(--text-muted)' }}>
          <Link to="/" style={{ color: '#1a3a3f', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <ArrowLeft size={15} /> Back to Enin Tech Solutions PLC
          </Link>
        </div>
      </div>
    </div>
  );
};

export default RegisterCompany;
