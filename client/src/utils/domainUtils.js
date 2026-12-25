/**
 * Multi-Tenant Subdomain and URL formatting utilities
 */

export function getBaseDomain() {
  const host = window.location.hostname;

  // Raw IPv4 address (e.g. 192.168.1.139 or 127.0.0.1)
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    return host;
  }

  // Localhost (e.g. "localhost", "abc.localhost", "admin.localhost")
  if (host.endsWith('localhost')) {
    return 'localhost';
  }

  // Domain with at least 2 parts (e.g. "acme.yourdomain.com" -> "yourdomain.com")
  const parts = host.split('.');
  if (parts.length >= 2) {
    return parts.slice(-2).join('.');
  }

  return host;
}

export function formatSubdomainDisplay(subdomain) {
  const host = window.location.hostname;
  
  // If accessing directly via raw IP
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    return `${subdomain} (workspace=${subdomain})`;
  }

  const base = getBaseDomain();
  return `${subdomain}.${base}`;
}

export function getTenantUrl(subdomain) {
  const host = window.location.hostname;
  const port = window.location.port ? `:${window.location.port}` : '';
  const protocol = window.location.protocol;

  // If on raw IP address, subdomains are not valid in DNS, so route via query param
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    return `${protocol}//${host}${port}/login?workspace=${subdomain}`;
  }

  const base = getBaseDomain();
  return `${protocol}//${subdomain}.${base}${port}/login`;
}

export function getHostSubdomain() {
  if (typeof window === 'undefined') return null;
  const host = (window.location.hostname || '').toLowerCase();

  // Check URL query parameter override (?workspace=abc or ?tenant=abc)
  const params = new URLSearchParams(window.location.search);
  const querySub = params.get('workspace') || params.get('tenant');
  if (querySub && querySub.trim()) {
    return querySub.trim().toLowerCase();
  }

  // Raw IPv4 or bare localhost has no host subdomain
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host === 'localhost') {
    return null;
  }

  const parts = host.split('.');
  const SYSTEM_SUBDOMAINS = new Set(['www', 'app', 'portal', 'api', 'static']);

  // Case: company.localhost
  if (parts.length === 2 && parts[1] === 'localhost') {
    return SYSTEM_SUBDOMAINS.has(parts[0]) ? null : parts[0];
  }

  // Case: company.yourdomain.com (3+ parts)
  if (parts.length >= 3) {
    return SYSTEM_SUBDOMAINS.has(parts[0]) ? null : parts[0];
  }

  return null;
}

export function isRootPortal() {
  return !getHostSubdomain();
}

export function getLogoUrl() {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/nineapp')) {
    return '/nineapp/app-icon.png';
  }
  return '/app-icon.png';
}



