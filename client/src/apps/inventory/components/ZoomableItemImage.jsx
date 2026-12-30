import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ZoomIn, ZoomOut, RotateCcw, X, Package } from 'lucide-react';

const ZoomableItemImage = ({
    src,
    alt = 'Item',
    caption = '',
    size = 38,
    radius = 6
}) => {
    const [hoverPos, setHoverPos] = useState(null);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [zoom, setZoom] = useState(100);
    const thumbRef = useRef(null);

    useEffect(() => {
        if (!lightboxOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') setLightboxOpen(false);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [lightboxOpen]);

    if (!src) {
        return (
            <div
                style={{
                    width: size,
                    height: size,
                    borderRadius: radius,
                    background: 'var(--erp-card-alt)',
                    border: '1px solid var(--erp-border)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--erp-muted)',
                    flexShrink: 0
                }}
            >
                <Package size={Math.max(14, Math.floor(size * 0.45))} />
            </div>
        );
    }

    const handleMouseEnter = () => {
        if (!thumbRef.current) return;
        const rect = thumbRef.current.getBoundingClientRect();
        const previewW = 248;
        const previewH = 270;
        let left = rect.right + 10;
        if (left + previewW > window.innerWidth - 12) {
            left = Math.max(12, rect.left - previewW - 10);
        }
        let top = rect.top - 20;
        if (top + previewH > window.innerHeight - 12) {
            top = Math.max(12, window.innerHeight - previewH - 12);
        }
        if (top < 12) top = 12;
        setHoverPos({ top, left });
    };

    const handleClick = (e) => {
        e.stopPropagation();
        setHoverPos(null);
        setZoom(100);
        setLightboxOpen(true);
    };

    return (
        <>
            <img
                ref={thumbRef}
                src={src}
                alt={alt}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={() => setHoverPos(null)}
                onClick={handleClick}
                title="Hover to preview · Click to zoom"
                style={{
                    width: size,
                    height: size,
                    objectFit: 'cover',
                    borderRadius: radius,
                    border: '1px solid var(--erp-border)',
                    cursor: 'zoom-in',
                    flexShrink: 0,
                    background: 'var(--erp-card-alt)'
                }}
            />

            {/* Floating Hover Preview via Portal */}
            {hoverPos && !lightboxOpen && createPortal(
                <div
                    style={{
                        position: 'fixed',
                        top: hoverPos.top,
                        left: hoverPos.left,
                        width: 244,
                        padding: 8,
                        borderRadius: 8,
                        background: 'var(--erp-card)',
                        border: '1px solid var(--erp-border)',
                        boxShadow: '0 18px 44px rgba(0,0,0,0.32)',
                        zIndex: 15000,
                        pointerEvents: 'none'
                    }}
                >
                    <img
                        src={src}
                        alt={alt}
                        style={{
                            width: 226,
                            height: 226,
                            objectFit: 'contain',
                            borderRadius: 6,
                            background: 'var(--erp-card-alt)',
                            display: 'block'
                        }}
                    />
                    {(caption || alt) && (
                        <div style={{ marginTop: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--erp-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {caption || alt}
                        </div>
                    )}
                </div>,
                document.body
            )}

            {/* Resizable Image Lightbox Modal via Portal */}
            {lightboxOpen && createPortal(
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(11, 17, 32, 0.78)',
                        zIndex: 16000,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20
                    }}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        style={{
                            width: '92vw',
                            maxWidth: 760,
                            maxHeight: '90vh',
                            background: 'var(--erp-card)',
                            color: 'var(--erp-text)',
                            border: '1px solid var(--erp-border)',
                            borderRadius: 10,
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            boxShadow: '0 24px 64px rgba(0,0,0,0.45)'
                        }}
                    >
                        <div style={{ padding: '10px 16px', background: '#1a3a3f', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {caption || alt}
                            </div>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <button type="button" className="erp-btn" style={{ padding: '3px 7px' }} onClick={() => setZoom(z => Math.max(75, z - 25))} title="Zoom Out"><ZoomOut size={13} /></button>
                                <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, minWidth: 42, textAlign: 'center' }}>{zoom}%</span>
                                <button type="button" className="erp-btn" style={{ padding: '3px 7px' }} onClick={() => setZoom(z => Math.min(250, z + 25))} title="Zoom In"><ZoomIn size={13} /></button>
                                <button type="button" className="erp-btn" style={{ padding: '3px 7px' }} onClick={() => setZoom(100)} title="Reset"><RotateCcw size={13} /></button>
                                <button type="button" onClick={() => setLightboxOpen(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', marginLeft: 4 }}>
                                    <X size={18} />
                                </button>
                            </div>
                        </div>
                        <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--erp-card-alt)' }}>
                            <img
                                src={src}
                                alt={alt}
                                onClick={() => setZoom(z => (z >= 200 ? 100 : z + 50))}
                                style={{
                                    maxWidth: zoom === 100 ? '100%' : 'none',
                                    maxHeight: zoom === 100 ? '68vh' : 'none',
                                    width: zoom === 100 ? 'auto' : `${zoom}%`,
                                    objectFit: 'contain',
                                    borderRadius: 6,
                                    cursor: zoom >= 200 ? 'zoom-out' : 'zoom-in',
                                    transition: 'width 0.15s ease'
                                }}
                            />
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
};

export default ZoomableItemImage;
