import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Gracefully prevent external extension and ServiceWorker warnings from polluting console
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const msg = String(event?.reason?.message || event?.reason || '');
    if (
      event?.reason?.name === 'SecurityError' ||
      msg.includes('message channel closed') ||
      msg.includes('ServiceWorker') ||
      msg.includes('SSL')
    ) {
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
