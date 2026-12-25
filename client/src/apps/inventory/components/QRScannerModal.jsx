import React, { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera } from 'lucide-react';

const QRScannerModal = ({ isOpen, onClose, onScan }) => {
  const scannerRef = useRef(null);
  const html5QrCode = useRef(null);
  const starting = useRef(false);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        startScanner();
      }, 300);
      return () => {
        clearTimeout(timer);
        stopIfPossible();
      };
    }
  }, [isOpen]);

  const [errorMessage, setErrorMessage] = React.useState(null);

  const startScanner = async () => {
    if (starting.current) return;
    setErrorMessage(null);
    try {
      starting.current = true;
      
      // Check for MediaDevices support / Secure Context
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          window.isSecureContext === false
            ? "Camera access requires HTTPS or localhost. If opening via IP (e.g. 192.168.x.x), please enable HTTPS, access via localhost, or configure Chrome flags (chrome://flags/#unsafely-treat-insecure-origin-as-secure)."
            : "Camera streaming is not supported by your browser or camera permission was denied."
        );
      }

      html5QrCode.current = new Html5Qrcode("reader");
      const config = { fps: 10, qrbox: { width: 250, height: 250 } };
      
      await html5QrCode.current.start(
        { facingMode: "environment" }, 
        config,
        (decodedText) => {
          onScan(decodedText);
          stopScanner();
          onClose();
        },
        () => {}
      );
    } catch (err) {
      console.error("Scanner start error:", err);
      const msg = typeof err === 'string' ? err : (err.message || 'Unable to access camera.');
      setErrorMessage(msg);
    } finally {
      starting.current = false;
    }
  };

  const stopScanner = async () => {
    if (html5QrCode.current && html5QrCode.current.isScanning) {
      try {
        await html5QrCode.current.stop();
        await html5QrCode.current.clear();
      } catch (err) {
        console.error("Scanner stop error:", err);
      }
    }
  };

  const stopIfPossible = async () => {
    // If it's still starting, we might need to wait or just ignore it
    // Most play() interruptions happen when stop() is called while play() promise is pending
    if (starting.current) {
        // Wait a bit or let finally handle it
        setTimeout(() => stopScanner(), 500);
    } else {
        stopScanner();
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
      background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 10000, backdropFilter: 'blur(8px)'
    }}>
      <div style={{
        background: 'white', width: '90%', maxWidth: '500px', borderRadius: '24px',
        padding: '30px', position: 'relative', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
      }}>
        <button onClick={onClose} style={{
          position: 'absolute', top: '20px', right: '20px', background: '#f1f5f9',
          border: 'none', borderRadius: '50%', pading: '8px', cursor: 'pointer', color: '#64748b'
        }}>
          <X size={24} />
        </button>

        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{
            background: 'var(--accent-color)', color: 'white', width: '60px', height: '60px',
            borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 15px', boxShadow: '0 8px 16px -4px rgba(var(--accent-rgb), 0.3)'
          }}>
            <Camera size={32} />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>Scan Item QR</h2>
          <p style={{ color: '#64748b', fontSize: '0.9rem', marginTop: '5px' }}>Position the QR code within the frame to identify it.</p>
        </div>

        {errorMessage && (
          <div style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '12px',
            padding: '12px',
            marginBottom: '16px',
            color: '#991b1b',
            fontSize: '0.85rem',
            textAlign: 'left',
            lineHeight: '1.4'
          }}>
            <strong>Camera Error:</strong> {errorMessage}
          </div>
        )}

        <div id="reader" style={{ 
          width: '100%', borderRadius: '16px', overflow: 'hidden', 
          border: '2px solid #e2e8f0', background: '#f8fafc',
          minHeight: errorMessage ? 'auto' : '250px'
        }}></div>

        <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <label style={{
            display: 'block',
            textAlign: 'center',
            padding: '10px 16px',
            borderRadius: '12px',
            background: '#f1f5f9',
            color: '#334155',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer'
          }}>
            📁 Upload QR Code Image instead
            <input
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const scanner = html5QrCode.current || new Html5Qrcode("reader");
                  const result = await scanner.scanFile(file, true);
                  onScan(result);
                  stopScanner();
                  onClose();
                } catch (scanErr) {
                  setErrorMessage('Could not find a valid QR code in the selected image.');
                }
              }}
            />
          </label>

          <button className="btn-modern btn-secondary" onClick={onClose} style={{ width: '100%' }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default QRScannerModal;
