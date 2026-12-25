import React, { useState, useRef, useEffect } from 'react';
import { Menu, ChevronDown } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';

const ResponsiveTabs = ({ children, activeLabel }) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);
    const { t } = useLanguage();

    // Close the dropdown if clicked outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    // Extract translated text from the active child button if available
    const extractTextFromNode = (node) => {
        if (!node) return '';
        if (typeof node === 'string' || typeof node === 'number') return String(node);
        if (Array.isArray(node)) return node.map(extractTextFromNode).join(' ').trim();
        if (React.isValidElement(node) && node.props) {
            // Skip numeric notification badge spans
            if (node.type === 'span' && node.props.style?.borderRadius === '50%') return '';
            return extractTextFromNode(node.props.children);
        }
        return '';
    };

    let activeTabDisplay = '';
    React.Children.forEach(children, (child) => {
        if (React.isValidElement(child) && child.props?.className?.includes('active')) {
            const text = extractTextFromNode(child.props.children).replace(/\s+/g, ' ').trim();
            if (text) activeTabDisplay = text;
        }
    });

    const formattedLabel = activeTabDisplay || (activeLabel
        ? t(activeLabel, (activeLabel.charAt(0).toUpperCase() + activeLabel.slice(1)).replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim())
        : t('nav.navigation', 'Menu'));

    return (
        <div className="responsive-tabs-wrapper" ref={wrapperRef}>
            {/* Mobile Dropdown Toggle */}
            <button
                type="button"
                className="d-md-none mobile-tab-toggle"
                onClick={() => setIsOpen(!isOpen)}
            >
                <div className="d-flex align-items-center gap-2">
                    <Menu size={18} style={{ color: 'var(--odoo-primary)' }} />
                    <span className="fw-bold">{formattedLabel}</span>
                </div>
                <ChevronDown
                    size={18}
                    style={{
                        transition: 'transform 0.2s',
                        transform: isOpen ? 'rotate(180deg)' : 'none',
                        opacity: 0.7
                    }}
                />
            </button>

            {/* Actual Tabs Container */}
            <div
                className={`premium-tabs ${isOpen ? 'mobile-open' : 'mobile-closed'}`}
                onClick={() => setIsOpen(false)}
            >
                {children}
            </div>
        </div>
    );
};

export default ResponsiveTabs;
