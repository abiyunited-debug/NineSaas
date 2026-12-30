import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, ChevronDown, X, RotateCcw } from 'lucide-react';
import {
  ETHIOPIAN_WEEKDAYS,
  GREGORIAN_MONTHS_FULL,
  GREGORIAN_MONTHS_SHORT,
  gregorianToEthiopian,
  toISODateString
} from '../../../utils/ethiopianDate';

/**
 * Set a React-controlled <input type="date"> value and fire React's synthetic onChange
 */
function setReactInputValue(inputEl, newValue) {
  if (!inputEl) return;
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  )?.set;

  if (nativeInputValueSetter) {
    nativeInputValueSetter.call(inputEl, newValue);
  } else {
    inputEl.value = newValue;
  }

  inputEl.dispatchEvent(new Event('input', { bubbles: true }));
  inputEl.dispatchEvent(new Event('change', { bubbles: true }));
}

function getGregorianDaysInMonth(year, month1to12) {
  return new Date(year, month1to12, 0).getDate();
}

const EthiopianDateBridge = () => {
  const [activeInput, setActiveInput] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isStandaloneModal, setIsStandaloneModal] = useState(false);

  // Picker view mode: 'days' | 'months' | 'years'
  const [pickerMode, setPickerMode] = useState('days');

  // Today's date in both calendars (auto-synced with current system date)
  const now = new Date();
  const todayGregYear = now.getFullYear();
  const todayGregMonth = now.getMonth() + 1;
  const todayGregDay = now.getDate();

  const todayISO = toISODateString({
    year: todayGregYear,
    month: todayGregMonth,
    day: todayGregDay
  });
  const todayEth = gregorianToEthiopian(todayISO);
  const todayGregFormatted = `${GREGORIAN_MONTHS_SHORT[todayGregMonth - 1]} ${todayGregDay}, ${todayGregYear}`;

  // Currently viewed Gregorian year & month (1..12) in the calendar popup (Gregorian as MAIN)
  const [viewGregYear, setViewGregYear] = useState(todayGregYear);
  const [viewGregMonth, setViewGregMonth] = useState(todayGregMonth);
  const [yearPageStart, setYearPageStart] = useState(todayGregYear - 7);

  // Currently selected ISO Gregorian date ('YYYY-MM-DD')
  const [selectedISO, setSelectedISO] = useState(todayISO);

  // Popover position on desktop
  const [popoverCoords, setPopoverCoords] = useState({ top: 0, left: 0, isMobile: false });
  const popoverRef = useRef(null);

  // Track visible <input type="date"> elements to show secondary Ethiopian date badges
  const [inputBadges, setInputBadges] = useState([]);
  const prevBadgesSigRef = useRef('');

  const updateInputBadges = useCallback(() => {
    const inputs = Array.from(document.querySelectorAll('input[type="date"]'));
    const badges = [];
    const sigParts = [];

    inputs.forEach((inp, idx) => {
      if (inp.disabled) return;
      const rect = inp.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const isInModal = Boolean(inp.closest('.modal-overlay, .erp-drawer, .erp-drawer-backdrop, .modal'));

      // Check if input is visible in viewport and clear of the sticky topbar (46px)
      const minTop = isInModal ? 0 : 52;
      if (rect.bottom <= minTop || rect.top < minTop || rect.top > window.innerHeight - 8) return;

      // Check if input is clipped by any scrollable ancestor
      let clipped = false;
      let parent = inp.parentElement;
      while (parent && parent !== document.body) {
        const style = window.getComputedStyle(parent);
        if (/(auto|scroll|hidden|clip)/.test(style.overflowY || '') || /(auto|scroll|hidden|clip)/.test(style.overflowX || '')) {
          const pRect = parent.getBoundingClientRect();
          if (rect.top < pRect.top - 1 || rect.bottom > pRect.bottom + 1 || rect.left < pRect.left - 1 || rect.right > pRect.right + 1) {
            clipped = true;
            break;
          }
        }
        parent = parent.parentElement;
      }
      if (clipped) return;

      // Check if input is obscured by an open menu, dropdown, topbar, or modal
      const cx = Math.min(window.innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
      const cy = Math.min(window.innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && topEl !== inp && !inp.contains(topEl) && !topEl.closest('.eth-input-badge-pill')) {
        return;
      }

      const val = inp.value || todayISO;
      const eth = gregorianToEthiopian(val);
      if (!eth) return;

      // Stamp title tooltip with Gregorian (main) & Ethiopian (secondary)
      const fullTooltip = `${val}  •  🇪🇹 ${eth.weekdayAm}፣ ${eth.monthAm} (${eth.monthEn}) ${eth.day}, ${eth.year} ዓ.ም`;
      if (inp.getAttribute('title') !== fullTooltip) {
        inp.setAttribute('title', fullTooltip);
      }
      inp.setAttribute('data-eth-date', `${eth.monthAm} ${eth.day}, ${eth.year} ዓ.ም`);

      const topRound = Math.round(rect.top);
      const leftRound = Math.round(rect.left);
      const widthRound = Math.round(rect.width);
      const heightRound = Math.round(rect.height);
      const ethShort = `${eth.monthAm} ${eth.day}, ${eth.year}`;

      sigParts.push(`${idx}:${topRound},${leftRound},${widthRound},${heightRound}:${isInModal ? 1 : 0}:${inp.value}:${ethShort}`);

      badges.push({
        id: idx,
        top: topRound,
        left: leftRound,
        width: widthRound,
        height: heightRound,
        isInModal,
        hasValue: Boolean(inp.value),
        ethShort,
        inputEl: inp
      });
    });

    const newSig = sigParts.join('|');
    if (newSig !== prevBadgesSigRef.current) {
      prevBadgesSigRef.current = newSig;
      setInputBadges(badges);
    }
  }, [todayISO]);

  // Open the Dual Calendar (Gregorian Main + Ethiopian Secondary) for a specific <input type="date">
  const openPickerForInput = useCallback((inputEl) => {
    if (!inputEl || inputEl.disabled || inputEl.readOnly) return;

    const currentVal = inputEl.value || todayISO;
    const parts = currentVal.split('-').map(Number);
    const gYear = parts[0] || todayGregYear;
    const gMonth = parts[1] || todayGregMonth;

    setActiveInput(inputEl);
    setSelectedISO(currentVal);
    setViewGregYear(gYear);
    setViewGregMonth(gMonth);
    setYearPageStart(gYear - 7);
    setPickerMode('days');

    const rect = inputEl.getBoundingClientRect();
    const isMobile = window.innerWidth <= 768;
    const calWidth = 350;
    const calHeight = 435;

    let top = rect.bottom + 6;
    let left = rect.left;

    if (top + calHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - calHeight - 6);
    }
    if (left + calWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - calWidth - 12);
    }

    setPopoverCoords({ top, left, isMobile });
    setIsStandaloneModal(false);
    setIsOpen(true);
  }, [todayISO, todayGregYear, todayGregMonth]);

  // Global listener to intercept clicks on any <input type="date">
  useEffect(() => {
    const handleDocumentClick = (e) => {
      const target = e.target;
      if (target && target.tagName === 'INPUT' && target.type === 'date') {
        e.preventDefault();
        openPickerForInput(target);
        return;
      }

      // Close popover if clicking outside
      if (isOpen && popoverRef.current && !popoverRef.current.contains(target)) {
        if (target && target.closest && target.closest('.eth-input-badge-pill, .eth-topbar-date-pill')) {
          return;
        }
        setIsOpen(false);
        setActiveInput(null);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        if (pickerMode !== 'days') {
          setPickerMode('days');
        } else {
          setIsOpen(false);
          setActiveInput(null);
        }
      }
    };

    // Custom event so topbar date pill can open standalone calendar viewer
    const handleOpenStandalone = () => {
      setActiveInput(null);
      setSelectedISO(todayISO);
      setViewGregYear(todayGregYear);
      setViewGregMonth(todayGregMonth);
      setYearPageStart(todayGregYear - 7);
      setPickerMode('days');
      setPopoverCoords({ top: 60, left: Math.max(12, window.innerWidth - 370), isMobile: window.innerWidth <= 768 });
      setIsStandaloneModal(true);
      setIsOpen(true);
    };

    document.addEventListener('mousedown', handleDocumentClick, true);
    document.addEventListener('click', (e) => {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'date') {
        e.preventDefault();
      }
    }, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-ethiopian-calendar', handleOpenStandalone);

    return () => {
      document.removeEventListener('mousedown', handleDocumentClick, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-ethiopian-calendar', handleOpenStandalone);
    };
  }, [isOpen, pickerMode, openPickerForInput, todayISO, todayGregYear, todayGregMonth]);

  // Keep input badges synced on scroll, resize, click, and DOM updates
  useEffect(() => {
    let rafId = null;
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateInputBadges();
      });
    };
    const handleClickUpdate = () => {
      setTimeout(scheduleUpdate, 20);
    };

    updateInputBadges();
    const interval = setInterval(updateInputBadges, 500);
    window.addEventListener('scroll', scheduleUpdate, true);
    window.addEventListener('resize', scheduleUpdate);
    document.addEventListener('input', scheduleUpdate, true);
    document.addEventListener('change', scheduleUpdate, true);
    document.addEventListener('click', handleClickUpdate, true);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      clearInterval(interval);
      window.removeEventListener('scroll', scheduleUpdate, true);
      window.removeEventListener('resize', scheduleUpdate);
      document.removeEventListener('input', scheduleUpdate, true);
      document.removeEventListener('change', scheduleUpdate, true);
      document.removeEventListener('click', handleClickUpdate, true);
    };
  }, [updateInputBadges]);

  // Select a Gregorian day in the calendar
  const handleSelectGregDay = (isoDate) => {
    setSelectedISO(isoDate);

    if (activeInput) {
      setReactInputValue(activeInput, isoDate);
      setTimeout(updateInputBadges, 30);
      setIsOpen(false);
      setActiveInput(null);
    }
  };

  // Select Today
  const handleSelectToday = () => {
    setSelectedISO(todayISO);
    setViewGregYear(todayGregYear);
    setViewGregMonth(todayGregMonth);
    setPickerMode('days');

    if (activeInput) {
      setReactInputValue(activeInput, todayISO);
      setTimeout(updateInputBadges, 30);
      setIsOpen(false);
      setActiveInput(null);
    }
  };

  // Clear Date
  const handleClearDate = () => {
    if (activeInput) {
      setReactInputValue(activeInput, '');
      setTimeout(updateInputBadges, 30);
      setIsOpen(false);
      setActiveInput(null);
    }
  };

  // Navigate Previous / Next Gregorian Month (or Year Page when in years mode)
  const handlePrevNav = () => {
    if (pickerMode === 'years') {
      setYearPageStart(y => y - 16);
      return;
    }
    if (pickerMode === 'months') {
      setViewGregYear(y => y - 1);
      return;
    }
    if (viewGregMonth === 1) {
      setViewGregMonth(12);
      setViewGregYear(y => y - 1);
    } else {
      setViewGregMonth(m => m - 1);
    }
  };

  const handleNextNav = () => {
    if (pickerMode === 'years') {
      setYearPageStart(y => y + 16);
      return;
    }
    if (pickerMode === 'months') {
      setViewGregYear(y => y + 1);
      return;
    }
    if (viewGregMonth === 12) {
      setViewGregMonth(1);
      setViewGregYear(y => y + 1);
    } else {
      setViewGregMonth(m => m + 1);
    }
  };

  // Build the calendar grid for (viewGregYear, viewGregMonth) — Gregorian Main, Ethiopian Secondary
  const daysInMonth = getGregorianDaysInMonth(viewGregYear, viewGregMonth);
  const firstDayISO = toISODateString({ year: viewGregYear, month: viewGregMonth, day: 1 });
  const lastDayISO = toISODateString({ year: viewGregYear, month: viewGregMonth, day: daysInMonth });

  const firstDayEth = gregorianToEthiopian(firstDayISO);
  const lastDayEth = gregorianToEthiopian(lastDayISO);
  const startWeekday = new Date(viewGregYear, viewGregMonth - 1, 1).getDay(); // 0 = Sun .. 6 = Sat

  // Secondary Ethiopian month/year range subtitle (e.g. "ኅዳር – ታኅሣሥ 2019 ዓ.ም")
  let ethSpanSubtitle = '';
  if (firstDayEth && lastDayEth) {
    if (firstDayEth.month === lastDayEth.month && firstDayEth.year === lastDayEth.year) {
      ethSpanSubtitle = `🇪🇹 ${firstDayEth.monthAm} (${firstDayEth.monthEn}) ${firstDayEth.year} ዓ.ም`;
    } else if (firstDayEth.year === lastDayEth.year) {
      ethSpanSubtitle = `🇪🇹 ${firstDayEth.monthAm} – ${lastDayEth.monthAm} ${firstDayEth.year} ዓ.ም`;
    } else {
      ethSpanSubtitle = `🇪🇹 ${firstDayEth.monthAm} ${firstDayEth.year} – ${lastDayEth.monthAm} ${lastDayEth.year} ዓ.ም`;
    }
  }

  const dayCells = [];
  for (let i = 0; i < startWeekday; i++) {
    dayCells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toISODateString({ year: viewGregYear, month: viewGregMonth, day: d });
    const eth = gregorianToEthiopian(iso);
    dayCells.push({
      gregDay: d,
      iso,
      ethDay: eth?.day,
      ethMonth: eth?.month,
      ethYear: eth?.year,
      ethMonthAm: eth?.monthAm,
      ethMonthEn: eth?.monthEn,
      isToday: iso === todayISO,
      isSelected: iso === selectedISO
    });
  }

  const selectedEth = gregorianToEthiopian(selectedISO) || todayEth;
  const selectedParts = (selectedISO || todayISO).split('-').map(Number);
  const selectedGregFormatted =
    selectedParts.length === 3
      ? `${GREGORIAN_MONTHS_FULL[(selectedParts[1] || 1) - 1]} ${selectedParts[2]}, ${selectedParts[0]}`
      : selectedISO;

  // Build 12-month cards for Month Picker view (Gregorian Main + Ethiopian Secondary)
  const monthPickerItems = GREGORIAN_MONTHS_FULL.map((mName, idx) => {
    const mNum = idx + 1;
    const mStartEth = gregorianToEthiopian(toISODateString({ year: viewGregYear, month: mNum, day: 1 }));
    const mEndEth = gregorianToEthiopian(
      toISODateString({ year: viewGregYear, month: mNum, day: getGregorianDaysInMonth(viewGregYear, mNum) })
    );
    const ethSub =
      mStartEth && mEndEth
        ? mStartEth.month === mEndEth.month
          ? mStartEth.monthAm
          : `${mStartEth.monthAm}–${mEndEth.monthAm}`
        : '';
    return {
      mNum,
      mName,
      mShort: GREGORIAN_MONTHS_SHORT[idx],
      ethSub,
      isCurrent: mNum === viewGregMonth
    };
  });

  // Build 16-year cards for Year Picker view (Gregorian Main + Ethiopian Secondary)
  const yearPickerItems = [];
  for (let i = 0; i < 16; i++) {
    const y = yearPageStart + i;
    const ethMid = gregorianToEthiopian(toISODateString({ year: y, month: 6, day: 15 }));
    const ethEnd = gregorianToEthiopian(toISODateString({ year: y, month: 12, day: 15 }));
    const ethYearsLabel =
      ethMid && ethEnd
        ? `${ethMid.year}/${String(ethEnd.year).slice(-2)} ዓ.ም`
        : '';
    yearPickerItems.push({
      year: y,
      ethYearsLabel,
      isCurrent: y === viewGregYear,
      isTodayYear: y === todayGregYear
    });
  }

  return createPortal(
    <>
      {/* Secondary Ethiopian Date Badges overlaid on visible <input type="date"> fields */}
      {inputBadges.map(b => (
        <div
          key={b.id}
          className={`eth-input-badge-pill ${b.hasValue ? 'active' : 'placeholder-mode'}`}
          style={{
            position: 'fixed',
            top: b.top + b.height + 2,
            left: b.left,
            maxWidth: Math.max(96, b.width),
            zIndex: b.isInModal ? 1230 : 15
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            openPickerForInput(b.inputEl);
          }}
          title="Click to select date (Gregorian Main + Ethiopian Secondary)"
        >
          <span>🇪🇹 {b.hasValue ? `${b.ethShort} ዓ.ም` : `ዛሬ: ${b.ethShort} ዓ.ም`}</span>
        </div>
      ))}

      {/* Dual Calendar Modal / Popover (Gregorian Primary + Ethiopian Secondary) */}
      {isOpen && (
        <div
          className={popoverCoords.isMobile ? 'eth-cal-backdrop-mobile' : 'eth-cal-backdrop-desktop'}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setIsOpen(false);
              setActiveInput(null);
            }
          }}
        >
          <div
            ref={popoverRef}
            className="eth-cal-popover"
            style={
              popoverCoords.isMobile
                ? {}
                : {
                    position: 'fixed',
                    top: popoverCoords.top,
                    left: popoverCoords.left
                  }
            }
          >
            {/* Top Current Date Integration Banner (Gregorian Primary, Ethiopian Secondary) */}
            <div className="eth-cal-today-banner" onClick={handleSelectToday} title="Click to select today's date">
              <div className="d-flex align-items-center gap-2">
                <Calendar size={14} />
                <span>
                  <strong>Today:</strong> {todayGregFormatted}
                </span>
              </div>
              <span className="eth-cal-today-greg">
                🇪🇹 {todayEth?.monthAm} {todayEth?.day}, {todayEth?.year} ዓ.ም
              </span>
            </div>

            {/* Gregorian Month & Year Navigation Header + Secondary Ethiopian Subtitle */}
            <div className="eth-cal-header">
              <button
                type="button"
                className="eth-cal-nav-btn"
                onClick={handlePrevNav}
                title={pickerMode === 'years' ? 'Previous 16 Years' : pickerMode === 'months' ? 'Previous Year' : 'Previous Month'}
              >
                <ChevronLeft size={18} />
              </button>

              <div className="eth-cal-title-center">
                <div className="eth-cal-select-row">
                  <button
                    type="button"
                    className={`eth-cal-picker-trigger ${pickerMode === 'months' ? 'active' : ''}`}
                    onClick={() => setPickerMode(m => (m === 'months' ? 'days' : 'months'))}
                    title="Click to select Month"
                  >
                    <span>{GREGORIAN_MONTHS_FULL[viewGregMonth - 1]}</span>
                    <ChevronDown size={14} style={{ transform: pickerMode === 'months' ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
                  </button>

                  <button
                    type="button"
                    className={`eth-cal-picker-trigger eth-cal-year-trigger ${pickerMode === 'years' ? 'active' : ''}`}
                    onClick={() => {
                      setYearPageStart(viewGregYear - 7);
                      setPickerMode(m => (m === 'years' ? 'days' : 'years'));
                    }}
                    title="Click to select Year"
                  >
                    <span>{viewGregYear}</span>
                    <ChevronDown size={14} style={{ transform: pickerMode === 'years' ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
                  </button>
                </div>
                <div className="eth-cal-greg-subtitle">
                  {ethSpanSubtitle}
                </div>
              </div>

              <button
                type="button"
                className="eth-cal-nav-btn"
                onClick={handleNextNav}
                title={pickerMode === 'years' ? 'Next 16 Years' : pickerMode === 'months' ? 'Next Year' : 'Next Month'}
              >
                <ChevronRight size={18} />
              </button>
            </div>

            {/* VIEW 1: 12-Month Dual Selector Grid */}
            {pickerMode === 'months' && (
              <div className="eth-cal-month-grid">
                {monthPickerItems.map(item => (
                  <button
                    key={item.mNum}
                    type="button"
                    className={`eth-cal-month-cell ${item.isCurrent ? 'selected' : ''}`}
                    onClick={() => {
                      setViewGregMonth(item.mNum);
                      setPickerMode('days');
                    }}
                  >
                    <span className="eth-month-main">{item.mName}</span>
                    <span className="eth-month-sub">🇪🇹 {item.ethSub}</span>
                  </button>
                ))}
              </div>
            )}

            {/* VIEW 2: 16-Year Dual Selector Grid */}
            {pickerMode === 'years' && (
              <div className="eth-cal-year-grid">
                {yearPickerItems.map(item => (
                  <button
                    key={item.year}
                    type="button"
                    className={`eth-cal-year-cell ${item.isCurrent ? 'selected' : ''} ${item.isTodayYear ? 'today' : ''}`}
                    onClick={() => {
                      setViewGregYear(item.year);
                      setPickerMode('days');
                    }}
                  >
                    <span className="eth-year-main">{item.year}</span>
                    <span className="eth-year-sub">{item.ethYearsLabel}</span>
                  </button>
                ))}
              </div>
            )}

            {/* VIEW 3: Standard 7-Column Dual Day Grid */}
            {pickerMode === 'days' && (
              <>
                {/* Weekday Header Row (English Main + Amharic Secondary) */}
                <div className="eth-cal-weekdays">
                  {ETHIOPIAN_WEEKDAYS.map((w, idx) => (
                    <div key={idx} className={`eth-cal-weekday ${idx === 0 ? 'sunday' : ''}`}>
                      <span className="eth-wd-am">{w.en}</span>
                      <span className="eth-wd-en">{w.shortAm}</span>
                    </div>
                  ))}
                </div>

                {/* 7-Column Dual Day Cells (Gregorian Primary Top + Ethiopian Secondary Bottom) */}
                <div className="eth-cal-grid">
                  {dayCells.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="eth-cal-cell empty" />;
                    }
                    const showEthMonth = cell.gregDay === 1 || cell.ethDay === 1;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        className={`eth-cal-cell ${cell.isSelected ? 'selected' : ''} ${cell.isToday ? 'today' : ''}`}
                        onClick={() => handleSelectGregDay(cell.iso)}
                        title={`${cell.iso}  •  🇪🇹 ${cell.ethMonthAm} (${cell.ethMonthEn}) ${cell.ethDay}, ${cell.ethYear} ዓ.ም`}
                      >
                        <span className="eth-day-num">{cell.gregDay}</span>
                        <span className="greg-day-sub">
                          {showEthMonth ? `${cell.ethMonthAm} ${cell.ethDay}` : cell.ethDay}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Selected Dual Date Readout (Gregorian Main + Ethiopian Secondary) & Quick Actions Footer */}
            <div className="eth-cal-footer">
              <div className="eth-cal-selected-readout">
                <div className="eth-readout-ec">
                  📅 {selectedGregFormatted} ({selectedISO})
                </div>
                <div className="eth-readout-gc">
                  🇪🇹 {selectedEth ? `${selectedEth.monthAm} (${selectedEth.monthEn}) ${selectedEth.day}, ${selectedEth.year} ዓ.ም` : ''}
                </div>
              </div>

              <div className="eth-cal-footer-btns">
                <button type="button" className="eth-btn-today" onClick={handleSelectToday}>
                  Today / ዛሬ
                </button>
                {!isStandaloneModal && activeInput && (
                  <button type="button" className="eth-btn-clear" onClick={handleClearDate} title="Clear Date">
                    <RotateCcw size={13} /> Clear
                  </button>
                )}
                <button
                  type="button"
                  className="eth-btn-close"
                  onClick={() => {
                    setIsOpen(false);
                    setActiveInput(null);
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
};

export default EthiopianDateBridge;
