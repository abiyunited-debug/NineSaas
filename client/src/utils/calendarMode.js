import { useState, useEffect, useCallback } from 'react';
import { formatEthiopianDate } from './ethiopianDate';

const STORAGE_KEY = 'erp_calendar_mode';
const EVENT_NAME = 'erp-calendar-mode-change';
const VALID_MODES = ['GC', 'EC', 'BOTH'];

export function getCalendarMode() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (VALID_MODES.includes(stored)) return stored;
    } catch (_) {}
    return 'GC';
}

export function setCalendarModeGlobal(nextMode) {
    const mode = VALID_MODES.includes(nextMode) ? nextMode : 'GC';
    try {
        localStorage.setItem(STORAGE_KEY, mode);
    } catch (_) {}
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: mode }));
    return mode;
}

export function formatERPDate(d, mode = getCalendarMode(), emptyText = '—') {
    if (!d) return emptyText;
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return String(d);
    const gc = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const ec = formatEthiopianDate(dt);
    if (mode === 'EC') return ec;
    if (mode === 'BOTH') return `${ec} (${gc})`;
    return gc;
}

export function calendarModeLabel(mode) {
    if (mode === 'EC') return 'EC (Ethiopian)';
    if (mode === 'BOTH') return 'EC + GC (Both)';
    return 'GC (Gregorian)';
}

export function useCalendarMode() {
    const [mode, setModeState] = useState(getCalendarMode);

    useEffect(() => {
        const onChange = (e) => {
            const next = e?.detail || getCalendarMode();
            if (VALID_MODES.includes(next)) setModeState(next);
        };
        const onStorage = (e) => {
            if (e.key === STORAGE_KEY) onChange();
        };
        window.addEventListener(EVENT_NAME, onChange);
        window.addEventListener('storage', onStorage);
        return () => {
            window.removeEventListener(EVENT_NAME, onChange);
            window.removeEventListener('storage', onStorage);
        };
    }, []);

    const setMode = useCallback((nextOrFn) => {
        setModeState(prev => {
            const next = typeof nextOrFn === 'function' ? nextOrFn(prev) : nextOrFn;
            return setCalendarModeGlobal(next);
        });
    }, []);

    const cycleMode = useCallback(() => {
        setModeState(prev => {
            const idx = VALID_MODES.indexOf(prev);
            const next = VALID_MODES[(idx + 1) % VALID_MODES.length];
            return setCalendarModeGlobal(next);
        });
    }, []);

    return [mode, setMode, cycleMode];
}
