// ============================================================================
// ETHIOPIAN <-> GREGORIAN CALENDAR CONVERSION ENGINE
// Modeled after ethiopiancalendar.net (13 Months: Meskerem - Pagume)
// Uses exact Julian Day Number (JDN) arithmetic with leap-year Pagume (5/6 days)
// ============================================================================

const ETHIOPIAN_EPOCH = 1723856;

export const ETHIOPIAN_MONTHS = [
  { num: 1,  am: 'መስከረም', en: 'Meskerem', shortAm: 'መስከ', shortEn: 'Mes' },
  { num: 2,  am: 'ጥቅምት',  en: 'Tikimt',   shortAm: 'ጥቅም', shortEn: 'Tik' },
  { num: 3,  am: 'ኅዳር',   en: 'Hidar',    shortAm: 'ኅዳር', shortEn: 'Hid' },
  { num: 4,  am: 'ታኅሣሥ',  en: 'Tahsas',   shortAm: 'ታኅሣ', shortEn: 'Tah' },
  { num: 5,  am: 'ጥር',    en: 'Tir',      shortAm: 'ጥር',  shortEn: 'Tir' },
  { num: 6,  am: 'የካቲት',  en: 'Yekatit',  shortAm: 'የካቲ', shortEn: 'Yek' },
  { num: 7,  am: 'መጋቢት',  en: 'Megabit',  shortAm: 'መጋቢ', shortEn: 'Meg' },
  { num: 8,  am: 'ሚያዝያ',  en: 'Miyazia',  shortAm: 'ሚያዝ', shortEn: 'Miy' },
  { num: 9,  am: 'ግንቦት',  en: 'Ginbot',   shortAm: 'ግንቦ', shortEn: 'Gin' },
  { num: 10, am: 'ሰኔ',    en: 'Sene',     shortAm: 'ሰኔ',  shortEn: 'Sen' },
  { num: 11, am: 'ሐምሌ',   en: 'Hamle',    shortAm: 'ሐምሌ', shortEn: 'Ham' },
  { num: 12, am: 'ነሐሴ',   en: 'Nehase',   shortAm: 'ነሐሴ', shortEn: 'Neh' },
  { num: 13, am: 'ጳጉሜ',   en: 'Pagume',   shortAm: 'ጳጉሜ', shortEn: 'Pag' }
];

export const ETHIOPIAN_WEEKDAYS = [
  { am: 'እሑድ', shortAm: 'እሑድ', en: 'Sun' },
  { am: 'ሰኞ',  shortAm: 'ሰኞ',  en: 'Mon' },
  { am: 'ማክሰኞ', shortAm: 'ማክሰ', en: 'Tue' },
  { am: 'ረቡዕ', shortAm: 'ረቡዕ', en: 'Wed' },
  { am: 'ሐሙስ', shortAm: 'ሐሙስ', en: 'Thu' },
  { am: 'ዓርብ', shortAm: 'ዓርብ', en: 'Fri' },
  { am: 'ቅዳሜ', shortAm: 'ቅዳሜ', en: 'Sat' }
];

export const GREGORIAN_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

export const GREGORIAN_MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Convert Gregorian (year, month 1-12, day 1-31) to Julian Day Number
 */
export function gregorianToJDN(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

/**
 * Convert Julian Day Number to Gregorian { year, month, day }
 */
export function jdnToGregorian(jdn) {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);

  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);

  return { year, month, day };
}

/**
 * Convert Ethiopian (year, month 1-13, day 1-30) to Julian Day Number
 */
export function ethiopianToJDN(year, month, day) {
  return (
    ETHIOPIAN_EPOCH +
    365 +
    365 * (year - 1) +
    Math.floor(year / 4) +
    30 * month +
    day -
    31
  );
}

/**
 * Convert Julian Day Number to Ethiopian { year, month, day }
 */
export function jdnToEthiopian(jdn) {
  const r = (((jdn - ETHIOPIAN_EPOCH) % 1461) + 1461) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - ETHIOPIAN_EPOCH) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;

  return { year, month, day };
}

/**
 * Check if an Ethiopian year is a leap year (Pagume has 6 days instead of 5)
 * In the Ethiopian calendar, year % 4 === 3 is a leap year (e.g. 2015, 2019, 2023 E.C.)
 */
export function isEthiopianLeapYear(ethYear) {
  return ((ethYear % 4) + 4) % 4 === 3;
}

/**
 * Get number of days in an Ethiopian month (30 for months 1-12; 5 or 6 for Pagume)
 */
export function getEthiopianMonthDays(ethYear, ethMonth) {
  if (ethMonth < 13) return 30;
  return isEthiopianLeapYear(ethYear) ? 6 : 5;
}

/**
 * Parse a YYYY-MM-DD string or Date object into Gregorian { year, month, day }
 */
export function parseGregorianInput(input) {
  if (!input) return null;
  if (typeof input === 'string') {
    const clean = input.trim().split('T')[0];
    const m = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
      const year = parseInt(m[1], 10);
      const month = parseInt(m[2], 10);
      const day = parseInt(m[3], 10);
      if (year > 1900 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return { year, month, day };
      }
    }
  }
  const dt = input instanceof Date ? input : new Date(input);
  if (isNaN(dt.getTime())) return null;
  return {
    year: dt.getFullYear(),
    month: dt.getMonth() + 1,
    day: dt.getDate()
  };
}

/**
 * Format Gregorian { year, month, day } to ISO 'YYYY-MM-DD'
 */
export function toISODateString({ year, month, day }) {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Convert Gregorian date (YYYY-MM-DD or Date) to Ethiopian date object
 * Returns { year, month, day, monthAm, monthEn, shortAm, weekdayIndex, isoGregorian }
 */
export function gregorianToEthiopian(input) {
  const greg = parseGregorianInput(input);
  if (!greg) return null;
  const jdn = gregorianToJDN(greg.year, greg.month, greg.day);
  const eth = jdnToEthiopian(jdn);
  const mInfo = ETHIOPIAN_MONTHS[eth.month - 1] || ETHIOPIAN_MONTHS[0];
  // JDN + 1 mod 7 gives 0 = Sunday .. 6 = Saturday
  const weekdayIndex = (((jdn + 1) % 7) + 7) % 7;

  return {
    ...eth,
    monthAm: mInfo.am,
    monthEn: mInfo.en,
    shortAm: mInfo.shortAm,
    shortEn: mInfo.shortEn,
    weekdayIndex,
    weekdayAm: ETHIOPIAN_WEEKDAYS[weekdayIndex]?.am || '',
    weekdayEn: ETHIOPIAN_WEEKDAYS[weekdayIndex]?.en || '',
    gregYear: greg.year,
    gregMonth: greg.month,
    gregDay: greg.day,
    isoGregorian: toISODateString(greg)
  };
}

/**
 * Convert Ethiopian (year, month, day) to Gregorian { year, month, day, iso }
 */
export function ethiopianToGregorian(ethYear, ethMonth, ethDay) {
  const jdn = ethiopianToJDN(ethYear, ethMonth, ethDay);
  const greg = jdnToGregorian(jdn);
  const weekdayIndex = (((jdn + 1) % 7) + 7) % 7;
  return {
    ...greg,
    weekdayIndex,
    monthShort: GREGORIAN_MONTHS_SHORT[greg.month - 1] || '',
    monthFull: GREGORIAN_MONTHS_FULL[greg.month - 1] || '',
    iso: toISODateString(greg)
  };
}

/**
 * Format a Gregorian date string/Date as a readable Ethiopian date string
 * e.g. "ኅዳር 21, 2019 ዓ.ም" or compact "21/03/2019 ዓ.ም"
 */
export function formatEthiopianDate(input, options = {}) {
  const eth = gregorianToEthiopian(input);
  if (!eth) return '';
  if (options.numeric) {
    return `${String(eth.day).padStart(2, '0')}/${String(eth.month).padStart(2, '0')}/${eth.year} ዓ.ም`;
  }
  if (options.short) {
    return `${eth.monthAm} ${eth.day}, ${eth.year}`;
  }
  if (options.bilingual) {
    return `${eth.monthAm} (${eth.monthEn}) ${eth.day}, ${eth.year} ዓ.ም`;
  }
  return `${eth.monthAm} ${eth.day}, ${eth.year} ዓ.ም`;
}

/**
 * Parse common display date strings from table cells (e.g. "2026-11-30", "30/11/2026", "11/30/2026", "Nov 30, 2026")
 * and return formatted Ethiopian date "ኅዳር 21, 2019 ዓ.ም"
 */
export function parseDisplayDateToEthiopian(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  const text = rawText.replace(/ዓ\.ም.*$/g, '').trim();
  if (!text || text === '—' || text === '-') return '';

  // 1. ISO YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return formatEthiopianDate(`${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`);
  }

  // 2. Dash format: DD-MM-YYYY (used across Nine Inventory / BMG tables, e.g. "09-12-2026" = Dec 9, 2026)
  const dashMatch = text.match(/\b(\d{1,2})-(\d{1,2})-(20\d{2})\b/);
  if (dashMatch) {
    const p1 = parseInt(dashMatch[1], 10);
    const p2 = parseInt(dashMatch[2], 10);
    const yr = parseInt(dashMatch[3], 10);
    let dy, mo;
    if (p2 > 12) {
      mo = p1;
      dy = p2;
    } else {
      dy = p1;
      mo = p2;
    }
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return formatEthiopianDate(`${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`);
    }
  }

  // 3. Slash format: DD/MM/YYYY or MM/DD/YYYY
  const slashMatch = text.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/);
  if (slashMatch) {
    const p1 = parseInt(slashMatch[1], 10);
    const p2 = parseInt(slashMatch[2], 10);
    const yr = parseInt(slashMatch[3], 10);
    let mo, dy;
    if (p1 > 12) {
      dy = p1;
      mo = p2;
    } else if (p2 > 12) {
      mo = p1;
      dy = p2;
    } else {
      // Default to MM/DD/YYYY (standard JS toLocaleDateString('en-US')) or DD/MM/YYYY
      mo = p1;
      dy = p2;
    }
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) {
      return formatEthiopianDate(`${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`);
    }
  }

  // 3. Month Name format: "Nov 30, 2026" or "30 Nov 2026"
  const parsed = new Date(text);
  if (!isNaN(parsed.getTime()) && parsed.getFullYear() >= 1990 && parsed.getFullYear() <= 2050) {
    return formatEthiopianDate(parsed);
  }

  return '';
}

