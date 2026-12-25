const getApiUrl = () => {
  // Always use the active origin (works on localhost:5010, LAN HTTPS:5010, Vite dev 5173 proxy, and cPanel/production)
  return `${window.location.origin}/api`;
};

const API_URL = getApiUrl();

export default API_URL;
