import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, ChevronUp, Check, X } from 'lucide-react';

const SearchableSelect = ({
    options = [],
    value = '',
    onChange,
    placeholder = 'Select an option...',
    isDisabled = false,
    required = false,
    className = '',
    style = {},
    icon = null,
    id = null,
    error = false
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0, openUpwards: false });
    const wrapperRef = useRef(null);
    const searchInputRef = useRef(null);
    const dropdownRef = useRef(null);

    // Calculate position
    const updateCoords = () => {
        if (!wrapperRef.current) return;
        const rect = wrapperRef.current.getBoundingClientRect();
        const dropdownEstimatedHeight = 280;
        const spaceBelow = window.innerHeight - rect.bottom;
        const openUpwards = spaceBelow < dropdownEstimatedHeight && rect.top > dropdownEstimatedHeight;

        setCoords({
            top: openUpwards ? Math.max(10, rect.top - dropdownEstimatedHeight - 4) : rect.bottom + 4,
            left: Math.max(10, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 280) - 10)),
            width: Math.max(rect.width, 280),
            openUpwards
        });
    };

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                wrapperRef.current && 
                !wrapperRef.current.contains(event.target) &&
                dropdownRef.current && 
                !dropdownRef.current.contains(event.target)
            ) {
                setIsOpen(false);
            }
        };

        const handleScroll = (event) => {
            if (isOpen) {
                // If scroll is inside the dropdown itself, don't close
                if (dropdownRef.current && dropdownRef.current.contains(event.target)) {
                    return;
                }
                updateCoords();
            }
        };

        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && isOpen) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('scroll', handleScroll, true);
        window.addEventListener('resize', handleScroll);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('scroll', handleScroll, true);
            window.removeEventListener('resize', handleScroll);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    // Focus search input when opened
    useEffect(() => {
        if (isOpen) {
            updateCoords();
            setTimeout(() => {
                if (searchInputRef.current) {
                    searchInputRef.current.focus();
                }
            }, 50);
        } else {
            setSearchTerm('');
        }
    }, [isOpen]);

    const handleToggle = () => {
        if (isDisabled) return;
        if (!isOpen) {
            updateCoords();
        }
        setIsOpen(!isOpen);
    };

    const selectedOption = options.find(opt => String(opt.value) === String(value));

    // Filter options
    const filteredOptions = options.filter(opt => {
        if (!searchTerm.trim()) return true;
        const term = searchTerm.toLowerCase();
        const label = String(opt.label || '').toLowerCase();
        const sublabel = String(opt.sublabel || '').toLowerCase();
        const searchTerms = String(opt.searchTerms || '').toLowerCase();
        const badge = String(opt.badge || '').toLowerCase();
        return label.includes(term) || sublabel.includes(term) || searchTerms.includes(term) || badge.includes(term);
    });

    const handleSelectOption = (opt) => {
        if (opt.disabled) return;
        onChange(opt.value, opt);
        setIsOpen(false);
        setSearchTerm('');
    };

    const handleClear = (e) => {
        e.stopPropagation();
        if (isDisabled) return;
        onChange('', null);
    };

    const dropdown = isOpen && createPortal(
        <div 
            ref={dropdownRef}
            className="searchable-select-dropdown shadow-lg animate-slide-up"
            style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                width: coords.width,
                zIndex: 999999,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                overflow: 'hidden',
                boxShadow: '0 14px 35px rgba(0, 0, 0, 0.15), 0 4px 10px rgba(0, 0, 0, 0.05)',
                display: 'flex',
                flexDirection: 'column',
                maxHeight: '320px'
            }}
            onClick={e => e.stopPropagation()}
        >
            {/* Search Input Bar */}
            <div style={{ padding: '8px 10px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Search size={14} className="text-muted flex-shrink-0" />
                <input 
                    ref={searchInputRef}
                    type="text"
                    style={{
                        flex: 1,
                        border: 'none',
                        background: 'transparent',
                        outline: 'none',
                        fontSize: '13px',
                        color: '#1e293b',
                        padding: '4px 0'
                    }}
                    placeholder="Type to search..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    onKeyDown={e => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            e.stopPropagation();
                        }
                    }}
                />
                {searchTerm && (
                    <button 
                        type="button" 
                        onClick={() => setSearchTerm('')} 
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, color: '#94a3b8' }}
                        title="Clear search"
                    >
                        <X size={14} />
                    </button>
                )}
            </div>

            {/* Options List (capped to 100 visible rows for instant open on large catalogs) */}
            <div className="searchable-select-options custom-scrollbar" style={{ overflowY: 'auto', flex: 1, maxHeight: '250px', padding: '4px' }}>
                {filteredOptions.length > 0 ? (
                    filteredOptions.slice(0, 100).map((opt) => {
                        const isSelected = String(opt.value) === String(value);
                        return (
                            <div 
                                key={String(opt.value)}
                                className={`select-item-opt ${isSelected ? 'selected' : ''} ${opt.disabled ? 'disabled text-muted' : ''}`}
                                style={{
                                    padding: '8px 12px',
                                    borderRadius: '8px',
                                    cursor: opt.disabled ? 'not-allowed' : 'pointer',
                                    fontSize: '13px',
                                    transition: 'all 0.15s ease',
                                    background: isSelected ? '#eff6ff' : 'transparent',
                                    color: opt.disabled ? '#94a3b8' : isSelected ? '#0284c7' : '#1e293b',
                                    fontWeight: isSelected ? 600 : 400,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '8px',
                                    marginBottom: '2px',
                                    opacity: opt.disabled ? 0.6 : 1
                                }}
                                onClick={() => handleSelectOption(opt)}
                                onMouseEnter={e => {
                                    if (!isSelected && !opt.disabled) e.currentTarget.style.background = '#f1f5f9';
                                }}
                                onMouseLeave={e => {
                                    if (!isSelected && !opt.disabled) e.currentTarget.style.background = 'transparent';
                                }}
                            >
                                <div style={{ overflow: 'hidden', flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {opt.label}
                                        </span>
                                        {opt.badge && (
                                            <span 
                                                className={`badge ${opt.badgeClass || 'bg-light text-secondary border'}`} 
                                                style={{ fontSize: '10px', padding: '2px 6px', fontWeight: 600, flexShrink: 0 }}
                                            >
                                                {opt.badge}
                                            </span>
                                        )}
                                    </div>
                                    {opt.sublabel && (
                                        <div style={{ fontSize: '11px', color: isSelected ? '#0369a1' : '#64748b', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {opt.sublabel}
                                        </div>
                                    )}
                                </div>
                                {isSelected && (
                                    <Check size={15} className="text-primary flex-shrink-0" />
                                )}
                            </div>
                        );
                    })
                ) : (
                    <div style={{ padding: '24px 12px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                        <Search size={20} className="mb-1 text-muted" style={{ opacity: 0.5 }} />
                        <div>No matching options found</div>
                        {searchTerm && (
                            <small className="text-muted" style={{ fontSize: '11px' }}>
                                Try searching with a different keyword
                            </small>
                        )}
                    </div>
                )}
            </div>
            
            {/* Footer indicator showing total available */}
            <div style={{ padding: '6px 12px', background: '#f8fafc', borderTop: '1px solid #f1f5f9', fontSize: '11px', color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>
                    {filteredOptions.length > 100
                        ? `Showing 100 of ${filteredOptions.length} — type to narrow`
                        : `${filteredOptions.length} of ${options.length} options`}
                </span>
                {searchTerm && (
                    <span className="badge bg-light text-secondary border ms-auto" style={{ fontSize: '10px' }}>
                        Filtered
                    </span>
                )}
            </div>
        </div>,
        document.body
    );

    return (
        <div 
            ref={wrapperRef} 
            className={`searchable-select-container ${className || ''}`}
            style={{ position: 'relative', width: '100%', ...style }}
        >
            {/* Hidden input to support native form HTML5 required validation */}
            {required && (
                <input 
                    type="text" 
                    value={value || ''} 
                    onChange={() => {}} 
                    required 
                    style={{ 
                        opacity: 0, 
                        position: 'absolute', 
                        bottom: 0, 
                        left: '50%', 
                        width: '1px', 
                        height: '1px', 
                        padding: 0, 
                        margin: 0, 
                        border: 'none', 
                        pointerEvents: 'none' 
                    }} 
                    onFocus={() => {
                        if (!isOpen) setIsOpen(true);
                    }}
                />
            )}

            {/* Trigger Button */}
            <div 
                id={id}
                className={`modern-input searchable-select-trigger ${isOpen ? 'focus' : ''} ${isDisabled ? 'disabled' : ''} ${error ? 'border-danger' : ''}`}
                onClick={handleToggle}
                tabIndex={isDisabled ? -1 : 0}
                onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggle();
                    }
                }}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                    background: isDisabled ? '#f1f5f9' : '#ffffff',
                    opacity: isDisabled ? 0.7 : 1,
                    minHeight: '42px',
                    padding: '8px 12px',
                    userSelect: 'none',
                    borderColor: isOpen ? 'var(--odoo-primary, #62c9d5)' : error ? '#ef4444' : undefined,
                    boxShadow: isOpen ? '0 0 0 3px rgba(98, 201, 213, 0.2)' : undefined
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', flex: 1 }}>
                    {icon && <span className="text-secondary flex-shrink-0">{icon}</span>}
                    {selectedOption ? (
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span className="fw-semibold text-dark" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {selectedOption.label}
                            </span>
                            {selectedOption.badge && (
                                <span className={`badge ${selectedOption.badgeClass || 'bg-light text-secondary border'}`} style={{ fontSize: '10px', padding: '2px 6px', flexShrink: 0 }}>
                                    {selectedOption.badge}
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="text-muted" style={{ fontSize: '13px' }}>
                            {placeholder}
                        </span>
                    )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, marginLeft: '6px' }}>
                    {value && !isDisabled && !required && (
                        <span 
                            onClick={handleClear}
                            style={{ cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center', padding: '2px' }}
                            title="Clear selection"
                        >
                            <X size={13} />
                        </span>
                    )}
                    <span style={{ color: '#64748b', display: 'flex', alignItems: 'center' }}>
                        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </span>
                </div>
            </div>

            {dropdown}
        </div>
    );
};

export default SearchableSelect;
