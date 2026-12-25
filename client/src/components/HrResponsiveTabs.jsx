import React, { useState, useRef, useEffect } from 'react';
import { Menu, ChevronDown } from 'lucide-react';

/**
 * Exact inventorysaasV9 ResponsiveTabs (`.premium-tabs` + `.premium-tab-btn` + mobile dropdown)
 */
const ResponsiveTabs = ({ tabs = [], activeTab, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const currentTab = tabs.find(t => t.id === activeTab) || tabs[0];

  const renderLabel = (tab, isActive) => {
    const match = typeof tab.label === 'string' ? tab.label.match(/^(.*)\s+\((\d+)\)$/) : null;
    if (!match) return <span>{tab.label}</span>;
    return (
      <>
        <span>{match[1]}</span>
        <span
          style={{
            marginLeft: '4px',
            fontSize: '11px',
            opacity: 0.9,
            background: isActive ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)',
            padding: '2px 8px',
            borderRadius: '10px',
            fontWeight: 700
          }}
        >
          {match[2]}
        </span>
      </>
    );
  };

  return (
    <div className="responsive-tabs-wrapper" ref={wrapperRef}>
      {/* Mobile Dropdown Toggle */}
      <button
        type="button"
        className="d-md-none mobile-tab-toggle"
        onClick={() => setIsOpen(p => !p)}
      >
        <div className="d-flex align-items-center gap-2">
          <Menu size={18} style={{ color: 'var(--odoo-primary)' }} />
          <span className="fw-bold">{currentTab?.label || 'Select Tab'}</span>
        </div>
        <ChevronDown
          size={18}
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.2s',
            opacity: 0.7
          }}
        />
      </button>

      {/* Exact inventorysaasV9 Pill Tabs Tray */}
      <div className={`premium-tabs ${isOpen ? 'mobile-open' : 'mobile-closed'}`}>
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`premium-tab-btn ${isActive ? 'active' : ''}`}
              onClick={() => {
                onChange(tab.id);
                setIsOpen(false);
              }}
            >
              {tab.icon}
              {renderLabel(tab, isActive)}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ResponsiveTabs;
