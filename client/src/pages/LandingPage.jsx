import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Globe,
  Monitor,
  Camera,
  Wrench,
  ShieldCheck,
  Cpu,
  Code2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Clock,
  Database,
  Layers,
  Building2,
  Package,
  Users,
  Tag,
  Send
} from 'lucide-react';
import { getLogoUrl } from '../utils/domainUtils';
import { SAAS_APP_CATALOG } from '../apps/registry';

const PRICING_CATALOG = {
  inventory: {
    name: 'Nine Inventory',
    subtitle: 'Inventory, Sales, POS, Purchases, Credit, Production & Bank Finance',
    metric: 'Priced by Branches & Users',
    tiers: [
      {
        name: 'Starter',
        desc: '1 shop / warehouse, up to 3 users',
        monthly: 3000,
        annual: 30000,
        features: [
          'Stock, Bin Cards & Low-Stock Alerts',
          'Sales Invoices, Credit & Cashbook',
          'Dual Gregorian + Ethiopian Calendar',
          'Mobile Smart Cards & Excel Export'
        ]
      },
      {
        name: 'Business',
        desc: 'Up to 3 branches, 10 users',
        monthly: 6500,
        annual: 65000,
        popular: true,
        features: [
          'Everything in Starter',
          'Purchases, Deliveries & Production',
          'Customer Credit & Wallet Ledgers',
          'Telegram Instant Alerts & Role Access'
        ]
      },
      {
        name: 'Enterprise',
        desc: 'Unlimited branches & users',
        monthly: 14000,
        annual: 140000,
        features: [
          'Everything in Business',
          'Dedicated Subdomain & Isolated DB',
          'Custom Reports & Priority Support',
          'On-Premise License Option Available'
        ]
      }
    ]
  },
  building: {
    name: 'Nine BMG',
    subtitle: 'Commercial Buildings, Malls, Offices & Apartment Management',
    metric: 'Priced by Rental Units',
    tiers: [
      {
        name: 'Small Building',
        desc: 'Up to 30 shops / offices / units',
        monthly: 3500,
        annual: 35000,
        features: [
          'Floors, Units & Occupancy Tracking',
          'Tenant Directory & Lease Contracts',
          'Dual Ethiopian + Gregorian Calendar',
          'Rent Invoices & Payment Receipts'
        ]
      },
      {
        name: 'Commercial Mall / Plaza',
        desc: '31 – 100 rental units',
        monthly: 7500,
        annual: 75000,
        popular: true,
        features: [
          'Everything in Small Building',
          'Bilingual Lease Renewals & Alerts',
          'Utility Billing (Water / Power / Service)',
          'SMS & Telegram Payment Reminders'
        ]
      },
      {
        name: 'Large Complex',
        desc: '100+ units or Multi-Building',
        monthly: 15000,
        annual: 150000,
        features: [
          'Everything in Commercial Mall',
          'Multi-Building Portfolio Dashboard',
          'Custom Contract Templates & Audit Logs',
          'Priority On-Site & Remote Support'
        ]
      }
    ]
  },
  hr: {
    name: 'Nine HR',
    subtitle: 'Ethiopian HR, Labor Law Leave, 4-Punch ZKTeco Attendance & Payroll',
    metric: 'Priced by Active Employees',
    tiers: [
      {
        name: 'Starter',
        desc: 'Up to 25 active employees',
        monthly: 2500,
        annual: 25000,
        features: [
          'Employee Profiles, Shifts & Departments',
          'Ethiopian Labor Law Leave (Proc. 1156/2019)',
          'Editable July 2025 Tax & POESSA Pension',
          '4-Punch Attendance & Excel Import'
        ]
      },
      {
        name: 'Business',
        desc: '26 – 100 employees + ZKTeco Bridge',
        monthly: 6000,
        annual: 60000,
        popular: true,
        features: [
          'Everything in Starter',
          'ZKTeco U350 Local Bridge Agent (.exe)',
          'Auto Dual-Status & Company Offsets',
          'ERCA Tax, POESSA & Bank Transfer Sheets'
        ]
      },
      {
        name: 'Enterprise',
        desc: '100+ employees, multi-shift / factory',
        monthly: 12000,
        annual: 120000,
        features: [
          'Everything in Business',
          'Multiple ZKTeco Devices & Night Shifts',
          'Printable Payslips & Leave Liability',
          'On-Premise or Cloud Deployment'
        ]
      }
    ]
  }
};

const LandingPage = () => {
  const logoSrc = getLogoUrl();
  const [pricingApp, setPricingApp] = useState('inventory');
  const [billingCycle, setBillingCycle] = useState('annual');
  const [demoForm, setDemoForm] = useState({
    companyName: '',
    contactName: '',
    phone: '',
    appInterest: 'Nine Inventory',
    deployment: 'Cloud SaaS (14-Day Free Trial)',
    notes: ''
  });
  const [demoSubmitted, setDemoSubmitted] = useState(false);

  const handleDemoSubmit = (e) => {
    e.preventDefault();
    setDemoSubmitted(true);
  };

  const coreServices = [
    {
      badge: 'SOFTWARE & CLOUD ERP',
      icon: <Code2 size={24} />,
      title: 'Web Applications & Enterprise ERP',
      description:
        'Custom-engineered web applications, multi-tenant cloud ERP, inventory, sales, manufacturing, and financial management platforms tailored for modern businesses.',
      features: [
        'Custom Web App & Business Portal Development',
        'Multi-Tenant Cloud Inventory, Sales & POS Systems',
        'Isolated Company Databases & Custom Subdomains',
        'Real-Time Financial, Bincard & Analytics Reporting'
      ]
    },
    {
      badge: 'IT INFRASTRUCTURE',
      icon: <Monitor size={24} />,
      title: 'Computer Installation & Maintenance',
      description:
        'Complete hardware and software setup, enterprise networking, workstation deployment, and reliable preventive and corrective computer maintenance.',
      features: [
        'Desktop, Laptop & Server Hardware Installation',
        'OS, Enterprise Software & Network Configuration',
        'Preventive & Emergency Computer Troubleshooting',
        'Office LAN / Wi-Fi Setup & IT Support Contracts'
      ]
    },
    {
      badge: 'SECURITY & SURVEILLANCE',
      icon: <Camera size={24} />,
      title: 'CCTV Installation & Maintenance',
      description:
        'End-to-end HD IP and analog security camera deployment, NVR/DVR configuration, remote viewing setup, and continuous maintenance for warehouses, offices, and commercial buildings.',
      features: [
        'HD IP & Analog CCTV Camera System Installation',
        'NVR / DVR Recording & Storage Configuration',
        'Remote Mobile & PC Live Monitoring Setup',
        'Scheduled Inspection, Repair & System Upgrades'
      ]
    }
  ];

  const pillars = [
    {
      icon: <Database size={20} />,
      title: 'Isolated Cloud Architecture',
      text: 'Every registered company receives its own dedicated database and custom workspace subdomain.'
    },
    {
      icon: <Wrench size={20} />,
      title: 'End-to-End Technical Support',
      text: 'From software deployment to on-site computer and CCTV maintenance, our engineers keep you running.'
    },
    {
      icon: <ShieldCheck size={20} />,
      title: 'Enterprise-Grade Security',
      text: 'Physical facility security with CCTV paired with encrypted, role-based software access control.'
    },
    {
      icon: <Clock size={20} />,
      title: 'Fast Deployment & Reliability',
      text: 'Rapid workspace provisioning and responsive maintenance service level agreements.'
    }
  ];

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--bg-color)',
        color: 'var(--text-dark)',
        fontFamily: 'var(--font-family)',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* App Topbar with Logo */}
      <header className="topbar" style={{ position: 'sticky', top: 0, height: '54px' }}>
        <div className="topbar-brand" style={{ gap: '10px', padding: '0 22px' }}>
          <img
            src={logoSrc}
            alt="Enin Tech Logo"
            style={{
              width: '30px',
              height: '30px',
              objectFit: 'contain',
              background: '#ffffff',
              borderRadius: '7px',
              padding: '3px',
              boxShadow: '0 2px 6px rgba(0,0,0,0.12)'
            }}
          />
          <span style={{ fontWeight: 800, fontSize: '15.5px', color: '#1a3a3f' }}>
            Enin Tech Solutions PLC
          </span>
        </div>

        <nav className="topbar-nav" style={{ paddingLeft: '12px' }}>
          <a href="#services" className="topbar-nav-item active">
            <Layers size={14} />
            <span>Our Services</span>
          </a>
          <a href="#pricing" className="topbar-nav-item">
            <Tag size={14} />
            <span>Pricing</span>
          </a>
          <a href="#cloud-erp" className="topbar-nav-item">
            <Globe size={14} />
            <span>Cloud Apps</span>
          </a>
          <a href="#demo" className="topbar-nav-item">
            <Send size={14} />
            <span>Free Demo</span>
          </a>
        </nav>

        <div className="topbar-right" style={{ paddingRight: '16px' }}>
          <Link
            to="/register"
            className="btn-modern btn-primary"
            style={{
              textDecoration: 'none',
              padding: '7px 18px',
              fontSize: '12.5px',
              borderRadius: '6px'
            }}
          >
            <Building2 size={14} />
            <span>Register Company</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </header>

      {/* Main Content Container */}
      <main style={{ maxWidth: '1200px', width: '100%', margin: '0 auto', padding: '32px 20px 40px', flex: 1 }}>
        {/* Hero Section */}
        <section style={{ marginBottom: '28px' }}>
          <div
            className="dashboard-card"
            style={{
              padding: '48px 40px',
              borderRadius: '14px',
              borderTop: '4px solid var(--odoo-primary)',
              background: 'linear-gradient(180deg, #ffffff 0%, #fafdfd 100%)',
              boxShadow: '0 8px 28px rgba(26, 58, 63, 0.06)'
            }}
          >
            <div style={{ maxWidth: '840px', margin: '0 auto', textAlign: 'center' }}>
              <div
                style={{
                  width: '72px',
                  height: '72px',
                  margin: '0 auto 18px',
                  borderRadius: '18px',
                  background: '#ffffff',
                  border: '1.5px solid var(--odoo-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '10px',
                  boxShadow: '0 8px 22px var(--odoo-primary-shadow)'
                }}
              >
                <img
                  src={logoSrc}
                  alt="Enin Tech Logo"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>

              <div
                className="badge-status"
                style={{
                  background: 'var(--odoo-primary-lt)',
                  color: '#1a3a3f',
                  border: '1px solid var(--odoo-primary)',
                  padding: '5px 16px',
                  fontSize: '12px',
                  fontWeight: 700,
                  marginBottom: '18px'
                }}
              >
                <Sparkles size={13} color="var(--odoo-primary-dk)" /> ENIN TECH SOLUTIONS PLC — COMPLETE TECHNOLOGY PARTNER
              </div>

              <h1
                style={{
                  fontSize: 'clamp(28px, 4.2vw, 42px)',
                  fontWeight: 800,
                  color: '#1a3a3f',
                  lineHeight: 1.2,
                  letterSpacing: '-0.02em',
                  marginBottom: '16px'
                }}
              >
                Web Applications, Computer Systems &{' '}
                <span style={{ color: 'var(--odoo-primary-dk)' }}>CCTV Installation & Maintenance</span>
              </h1>

              <p
                style={{
                  fontSize: '15.5px',
                  color: 'var(--text-muted)',
                  lineHeight: 1.7,
                  marginBottom: '30px',
                  maxWidth: '720px',
                  marginLeft: 'auto',
                  marginRight: 'auto'
                }}
              >
                <strong>Enin Tech Solutions PLC</strong> delivers custom web applications and multi-tenant enterprise
                ERP software alongside professional computer installation, networking, hardware maintenance, and
                high-definition CCTV security installation & maintenance.
              </p>

              {/* CTA Buttons */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '14px',
                  flexWrap: 'wrap'
                }}
              >
                <Link
                  to="/register"
                  className="btn-modern btn-primary"
                  style={{
                    padding: '12px 28px',
                    fontSize: '14.5px',
                    borderRadius: '8px',
                    textDecoration: 'none',
                    boxShadow: '0 6px 16px var(--odoo-primary-shadow)'
                  }}
                >
                  <span>Register Your Company Workspace</span>
                  <ArrowRight size={16} />
                </Link>

                <a
                  href="#services"
                  className="btn-modern btn-secondary"
                  style={{
                    padding: '12px 24px',
                    fontSize: '14.5px',
                    borderRadius: '8px',
                    textDecoration: 'none'
                  }}
                >
                  <span>Explore Our Services</span>
                </a>
              </div>

              {/* Quick Feature Strip */}
              <div
                style={{
                  marginTop: '38px',
                  paddingTop: '26px',
                  borderTop: '1px solid #e9ecef',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '16px',
                  textAlign: 'left'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'var(--bg-color)',
                    border: '1px solid #e4e2dd'
                  }}
                >
                  <div className="header-icon-box" style={{ width: '42px', height: '42px', flexShrink: 0 }}>
                    <Globe size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1a3a3f' }}>Web & Cloud Apps</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>ERP, Inventory, Sales & Portals</div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'var(--bg-color)',
                    border: '1px solid #e4e2dd'
                  }}
                >
                  <div className="header-icon-box" style={{ width: '42px', height: '42px', flexShrink: 0 }}>
                    <Cpu size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1a3a3f' }}>Computer Systems</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Installation, LAN & Maintenance</div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'var(--bg-color)',
                    border: '1px solid #e4e2dd'
                  }}
                >
                  <div className="header-icon-box" style={{ width: '42px', height: '42px', flexShrink: 0 }}>
                    <Camera size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1a3a3f' }}>CCTV Surveillance</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Camera Setup & Maintenance</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Services Section */}
        <section id="services" style={{ marginBottom: '28px' }}>
          <div style={{ textAlign: 'center', marginBottom: '22px' }}>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: '#1a3a3f', margin: '0 0 6px' }}>
              Our Core Services & Solutions
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', margin: 0 }}>
              Delivering dependable software, computer infrastructure, and security camera systems
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '18px'
            }}
          >
            {coreServices.map((srv, idx) => (
              <div
                key={idx}
                className="dashboard-card"
                style={{
                  padding: '26px',
                  borderRadius: '12px',
                  justifyContent: 'space-between',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)'
                }}
              >
                <div>
                  <div
                    className="card-header"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '16px'
                    }}
                  >
                    <div className="header-icon-box">{srv.icon}</div>
                    <span
                      className="badge-status"
                      style={{
                        background: 'var(--odoo-primary-lt)',
                        color: '#1a3a3f',
                        border: '1px solid var(--odoo-primary)',
                        fontWeight: 700
                      }}
                    >
                      {srv.badge}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '17.5px', fontWeight: 700, color: '#1a3a3f', marginBottom: '10px' }}>
                    {srv.title}
                  </h3>

                  <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.65, marginBottom: '18px' }}>
                    {srv.description}
                  </p>

                  <div style={{ borderTop: '1px solid #e9ecef', paddingTop: '14px' }}>
                    {srv.features.map((feat, fIdx) => (
                      <div
                        key={fIdx}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '8px',
                          marginBottom: '9px',
                          fontSize: '13px',
                          color: 'var(--text-dark)',
                          fontWeight: 600
                        }}
                      >
                        <CheckCircle2 size={15} color="var(--odoo-primary-dk)" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Cloud ERP Registration Callout Card */}
        <section id="cloud-erp" style={{ marginBottom: '28px' }}>
          <div
            className="dashboard-card"
            style={{
              padding: '34px',
              borderRadius: '14px',
              background: '#1a3a3f',
              color: '#ffffff',
              border: '1px solid #1a3a3f',
              boxShadow: '0 10px 28px rgba(26, 58, 63, 0.18)'
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '28px',
                alignItems: 'center'
              }}
            >
              <div>
                <div
                  className="badge-status"
                  style={{
                    background: 'rgba(98, 201, 213, 0.2)',
                    color: 'var(--odoo-primary)',
                    border: '1px solid var(--odoo-primary)',
                    marginBottom: '14px'
                  }}
                >
                  <Sparkles size={12} /> MULTI-APP CLOUD SAAS PLATFORM
                </div>

                <h2 style={{ fontSize: '24px', fontWeight: 800, color: '#ffffff', marginBottom: '12px' }}>
                  Register Your Isolated Cloud Business Workspace
                </h2>

                <p style={{ fontSize: '14px', color: 'rgba(255,255,255,0.82)', lineHeight: 1.65, marginBottom: '20px' }}>
                  Choose from our Nine Business Suite cloud applications — including <b>Nine Inventory</b>, <b>Nine BMG</b> (Building &amp; Lease Management), and <b>Nine HR</b> (Ethiopian HR, ZKTeco Attendance &amp; Payroll) — each with its own dedicated database and custom company subdomain.
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  {SAAS_APP_CATALOG.map(app => (
                    <Link
                      key={app.id}
                      to={`/register?app=${app.id}`}
                      className="btn-modern btn-primary"
                      style={{
                        padding: '10px 18px',
                        fontSize: '13.5px',
                        borderRadius: '8px',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px'
                      }}
                    >
                      <span>Start {app.shortName}</span>
                      <ArrowRight size={15} />
                    </Link>
                  ))}
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  borderRadius: '10px',
                  padding: '22px',
                  border: '1px solid rgba(255,255,255,0.12)'
                }}
              >
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: 'var(--odoo-primary)',
                    letterSpacing: '0.05em',
                    marginBottom: '14px'
                  }}
                >
                  How Workspace Registration Works
                </div>

                {[
                  {
                    step: '1',
                    title: 'Choose Your Subdomain',
                    desc: 'Select your unique company workspace name and submit your business details.'
                  },
                  {
                    step: '2',
                    title: 'Isolated Database Creation',
                    desc: 'A private database is provisioned exclusively for your organization.'
                  },
                  {
                    step: '3',
                    title: 'Start Managing Operations',
                    desc: 'Access your dedicated workspace subdomain to manage inventory, sales & finance.'
                  }
                ].map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px',
                      marginBottom: idx === 2 ? 0 : '14px'
                    }}
                  >
                    <div
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '6px',
                        background: 'var(--odoo-primary)',
                        color: '#1a3a3f',
                        fontWeight: 800,
                        fontSize: '12.5px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '2px'
                      }}
                    >
                      {item.step}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#ffffff' }}>{item.title}</div>
                      <div style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.72)', lineHeight: 1.5 }}>
                        {item.desc}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Nine Business Suite — Plans & Pricing Section */}
        <section id="pricing" style={{ marginBottom: '32px' }}>
          <div style={{ textAlign: 'center', marginBottom: '22px' }}>
            <div
              className="badge-status"
              style={{
                background: 'var(--odoo-primary-lt)',
                color: '#1a3a3f',
                border: '1px solid var(--odoo-primary)',
                padding: '4px 14px',
                fontSize: '11.5px',
                fontWeight: 700,
                marginBottom: '10px'
              }}
            >
              <Tag size={12} color="var(--odoo-primary-dk)" /> TRANSPARENT ETHIOPIAN MARKET PRICING (ETB)
            </div>
            <h2 style={{ fontSize: '24px', fontWeight: 800, color: '#1a3a3f', margin: '0 0 6px' }}>
              Nine Business Suite — Plans &amp; Pricing
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', margin: '0 auto 18px', maxWidth: '640px' }}>
              Start with a 14-day free pilot using your own data. Save 2 months with annual billing or bundle 2+ apps for up to 25% off.
            </p>

            {/* App Switcher Pills */}
            <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px', background: '#ffffff', padding: '6px', borderRadius: '14px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', marginBottom: '14px' }}>
              {[
                { id: 'inventory', label: 'Nine Inventory', icon: <Package size={15} /> },
                { id: 'building', label: 'Nine BMG', icon: <Building2 size={15} /> },
                { id: 'hr', label: 'Nine HR', icon: <Users size={15} /> }
              ].map(tab => {
                const active = pricingApp === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPricingApp(tab.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '9px 18px',
                      borderRadius: '10px',
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 700,
                      fontSize: '13.5px',
                      background: active ? '#1a3a3f' : 'transparent',
                      color: active ? '#ffffff' : '#475569',
                      transition: 'all 0.15s'
                    }}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Monthly / Annual Billing Toggle */}
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`btn-modern ${billingCycle === 'monthly' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 14px', fontSize: '12.5px', borderRadius: '20px' }}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`btn-modern ${billingCycle === 'annual' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 14px', fontSize: '12.5px', borderRadius: '20px' }}
              >
                Annual Billing (2 Months Free)
              </button>
            </div>
          </div>

          {(() => {
            const activePlan = PRICING_CATALOG[pricingApp];
            return (
              <>
                <div style={{ textAlign: 'center', marginBottom: '16px', fontSize: '13px', color: '#0e7490', fontWeight: 700 }}>
                  {activePlan.name}: {activePlan.subtitle} &nbsp;•&nbsp; <span style={{ color: 'var(--text-muted)' }}>{activePlan.metric}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '18px' }}>
                  {activePlan.tiers.map((tier, idx) => (
                    <div
                      key={idx}
                      className="dashboard-card"
                      style={{
                        padding: '26px',
                        borderRadius: '16px',
                        border: tier.popular ? '2px solid var(--odoo-primary)' : '1px solid #e2e8f0',
                        boxShadow: tier.popular ? '0 12px 30px rgba(98, 201, 213, 0.22)' : '0 4px 14px rgba(0,0,0,0.04)',
                        justifyContent: 'space-between',
                        position: 'relative'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#1a3a3f' }}>{tier.name}</h3>
                          {tier.popular && (
                            <span style={{ background: 'var(--odoo-primary)', color: '#1a3a3f', fontSize: '11px', fontWeight: 800, padding: '3px 10px', borderRadius: '20px' }}>
                              MOST POPULAR
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '16px' }}>{tier.desc}</div>

                        <div style={{ marginBottom: '18px', paddingBottom: '16px', borderBottom: '1px solid #e9ecef' }}>
                          <span style={{ fontSize: '28px', fontWeight: 800, color: '#1a3a3f' }}>
                            ETB {(billingCycle === 'annual' ? tier.annual : tier.monthly).toLocaleString()}
                          </span>
                          <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>
                            {billingCycle === 'annual' ? ' / year' : ' / month'}
                          </span>
                          {billingCycle === 'annual' && (
                            <div style={{ fontSize: '11.5px', color: '#15803d', fontWeight: 700, marginTop: '2px' }}>
                              Save ETB {(tier.monthly * 2).toLocaleString()} / year (2 months free)
                            </div>
                          )}
                        </div>

                        <div style={{ marginBottom: '20px' }}>
                          {tier.features.map((f, fi) => (
                            <div key={fi} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '9px', fontSize: '13px', fontWeight: 600 }}>
                              <CheckCircle2 size={15} color="var(--odoo-primary-dk)" style={{ flexShrink: 0, marginTop: '2px' }} />
                              <span>{f}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <Link
                          to={`/register?app=${pricingApp}`}
                          className={`btn-modern ${tier.popular ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ flex: 1, justifyContent: 'center', textDecoration: 'none', borderRadius: '10px', padding: '10px 14px' }}
                        >
                          Start 14-Day Trial <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bundle & On-Premise Callout */}
                <div
                  className="dashboard-card"
                  style={{
                    marginTop: '16px',
                    padding: '16px 22px',
                    borderRadius: '12px',
                    background: 'var(--odoo-primary-lt)',
                    border: '1px solid var(--odoo-primary)',
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px'
                  }}
                >
                  <div style={{ fontSize: '13.5px', color: '#1a3a3f', fontWeight: 600 }}>
                    <strong>Bundle &amp; Save 20%–25%:</strong> Combine <b>Nine Inventory + Nine HR</b> or <b>Nine BMG + Nine HR</b>. One-time On-Premise licenses &amp; ZKTeco U350 setup also available.
                  </div>
                  <a href="#demo" className="btn-modern btn-primary" style={{ textDecoration: 'none', borderRadius: '8px', padding: '8px 16px', fontSize: '12.5px' }}>
                    Get Custom Quote
                  </a>
                </div>
              </>
            );
          })()}
        </section>

        {/* Request a Free 14-Day Demo Section */}
        <section id="demo" style={{ marginBottom: '28px' }}>
          <div className="dashboard-card" style={{ padding: '30px', borderRadius: '16px', borderTop: '4px solid #1a3a3f' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '28px', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '22px', fontWeight: 800, color: '#1a3a3f', marginBottom: '10px' }}>
                  Book a Free 14-Day Pilot with Your Real Data
                </h2>
                <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.65, marginBottom: '18px' }}>
                  Want to see <b>Nine Inventory</b>, <b>Nine BMG</b>, or <b>Nine HR</b> running with your own products, building units, or employees? Request a 10-minute live demo or on-site visit in Addis Ababa.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#1a3a3f' }}>
                  <div><CheckCircle2 size={15} color="#16a34a" style={{ marginRight: 6 }} /> Free initial import of sample items, tenants, or employees</div>
                  <div><CheckCircle2 size={15} color="#16a34a" style={{ marginRight: 6 }} /> Live Dual Ethiopian &amp; Gregorian Calendar walkthrough</div>
                  <div><CheckCircle2 size={15} color="#16a34a" style={{ marginRight: 6 }} /> ZKTeco U350 fingerprint integration demo for Nine HR</div>
                </div>
              </div>

              <div>
                {demoSubmitted ? (
                  <div style={{ padding: '24px', borderRadius: '12px', background: '#dcfce7', border: '1px solid #86efac', color: '#14532d' }}>
                    <h4 style={{ margin: '0 0 8px', fontWeight: 800, fontSize: '16px' }}>Demo Request Prepared!</h4>
                    <p style={{ margin: '0 0 14px', fontSize: '13px', lineHeight: 1.5 }}>
                      Thank you, <strong>{demoForm.contactName || demoForm.companyName}</strong>. Our Enin Tech Solutions team will contact you at <strong>{demoForm.phone}</strong> for your <strong>{demoForm.appInterest}</strong> demo.
                    </p>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <Link to="/register" className="btn-modern btn-primary" style={{ textDecoration: 'none', borderRadius: '8px' }}>
                        Create Instant Workspace <ArrowRight size={14} />
                      </Link>
                      <button type="button" className="btn-modern btn-secondary" style={{ borderRadius: '8px' }} onClick={() => setDemoSubmitted(false)}>
                        Send Another Request
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleDemoSubmit} style={{ display: 'grid', gap: '12px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div>
                        <label className="form-label">Company / Building Name *</label>
                        <input required className="modern-input" placeholder="e.g. Bole Plaza / ABC Trading" value={demoForm.companyName} onChange={e => setDemoForm({ ...demoForm, companyName: e.target.value })} />
                      </div>
                      <div>
                        <label className="form-label">Your Name *</label>
                        <input required className="modern-input" placeholder="Full Name" value={demoForm.contactName} onChange={e => setDemoForm({ ...demoForm, contactName: e.target.value })} />
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div>
                        <label className="form-label">Phone / Telegram *</label>
                        <input required className="modern-input" placeholder="09XX XXX XXX" value={demoForm.phone} onChange={e => setDemoForm({ ...demoForm, phone: e.target.value })} />
                      </div>
                      <div>
                        <label className="form-label">App of Interest</label>
                        <select className="modern-input" value={demoForm.appInterest} onChange={e => setDemoForm({ ...demoForm, appInterest: e.target.value })}>
                          <option value="Nine Inventory">Nine Inventory</option>
                          <option value="Nine BMG">Nine BMG (Building Management)</option>
                          <option value="Nine HR">Nine HR (HR, ZKTeco &amp; Payroll)</option>
                          <option value="Full Nine Suite (Bundle)">Full Nine Suite (20%–25% Bundle)</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="form-label">Notes (Staff / Units / Branches count)</label>
                      <input className="modern-input" placeholder="e.g. 60 employees with ZKTeco U350, or 50 mall shops" value={demoForm.notes} onChange={e => setDemoForm({ ...demoForm, notes: e.target.value })} />
                    </div>
                    <button type="submit" className="btn-modern btn-primary" style={{ justifyContent: 'center', borderRadius: '10px', padding: '11px 20px', fontSize: '14px' }}>
                      <Send size={15} /> Request Free 14-Day Demo
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Why Enin Tech Solutions PLC */}
        <section id="about" style={{ marginBottom: '12px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '16px'
            }}
          >
            {pillars.map((p, idx) => (
              <div
                key={idx}
                className="dashboard-card"
                style={{
                  padding: '22px',
                  borderRadius: '12px',
                  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.03)'
                }}
              >
                <div
                  className="header-icon-box"
                  style={{ width: '40px', height: '40px', borderRadius: '10px', marginBottom: '12px' }}
                >
                  {p.icon}
                </div>
                <h4 style={{ fontSize: '15px', fontWeight: 700, color: '#1a3a3f', marginBottom: '6px' }}>
                  {p.title}
                </h4>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.55, margin: 0 }}>{p.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer matching Topbar style */}
      <footer
        style={{
          background: '#1a3a3f',
          color: 'rgba(255,255,255,0.8)',
          borderTop: '1px solid rgba(0,0,0,0.2)',
          padding: '20px 24px'
        }}
      >
        <div
          style={{
            maxWidth: '1200px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img
              src={logoSrc}
              alt="Enin Tech Logo"
              style={{
                width: '26px',
                height: '26px',
                objectFit: 'contain',
                background: '#ffffff',
                borderRadius: '5px',
                padding: '2px'
              }}
            />
            <div
              style={{
                background: 'var(--odoo-primary)',
                color: '#1a3a3f',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '13px'
              }}
            >
              Enin Tech Solutions PLC
            </div>
            <span style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.7)' }}>
              Web Applications • Computer Installation & Maintenance • CCTV Systems
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <Link
              to="/register"
              className="btn-modern btn-primary"
              style={{
                padding: '5px 14px',
                fontSize: '12px',
                textDecoration: 'none'
              }}
            >
              <span>Register Company Workspace</span>
              <ArrowRight size={13} />
            </Link>
            <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.55)' }}>
              © {new Date().getFullYear()} Enin Tech Solutions PLC
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
