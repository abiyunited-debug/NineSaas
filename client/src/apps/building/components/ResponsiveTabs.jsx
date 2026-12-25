import React, { useState, useRef, useEffect } from 'react';
import { Menu, ChevronDown } from 'lucide-react';

const ResponsiveTabs = ({ children, activeLabel }) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);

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

    // Format active label to be Title Case
    const formattedLabel = activeLabel 
        ? (activeLabel.charAt(0).toUpperCase() + activeLabel.slice(1)).replace(/([A-Z])/g, ' $1').trim()
        : 'Menu';

    return (
        <div className="responsive-tabs-wrapper" ref={wrapperRef}>
            {/* Mobile Burger / Dropdown Toggle */}
            <div 
                className="d-md-none mobile-tab-toggle" 
                onClick={() => setIsOpen(!isOpen)}
            >
                <div className="d-flex align-items-center gap-2">
                    <Menu size={20} className="text-muted" />
                    <span className="fw-bold">{formattedLabel}</span>
                </div>
                <ChevronDown size={18} className={`text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} style={{ transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'none' }} />
            </div>

            {/* Actual Tabs Container */}
            <div 
                className={`premium-tabs ${isOpen ? 'mobile-open' : 'mobile-closed'}`} 
                onClick={() => setIsOpen(false)} // Close when a tab is clicked
            >
                {children}
            </div>
        </div>
    );
};

export default ResponsiveTabs;
