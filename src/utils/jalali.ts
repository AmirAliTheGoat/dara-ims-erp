import type { TimeframeFilter } from '../types/erp';

export const JALALI_MONTHS_FA = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const OFFICIAL_START_JALALI = '1405/10/01';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

export function formatRial(amount: number, showUnit = true): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = new Intl.NumberFormat('fa-IR').format(safe);
  return showUnit ? `${formatted} ریال` : formatted;
}

export function formatNumberFa(val: number, maxFractionDigits = 1): string {
  const safe = Number.isFinite(val) ? val : 0;
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: maxFractionDigits }).format(safe);
}

export function formatPercentFa(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(safe)}٪`;
}

/**
 * Uses standard browser Intl Persian calendar to derive YYYY/MM/DD (Latin digits for clean sorting).
 */
export function getJalaliParts(date: Date = new Date()): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat('en-US-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = fmt.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 1405);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 10);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1);
  return { year, month, day };
}

export function getTodayJalali(): string {
  const { year, month, day } = getJalaliParts(new Date());
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
}

export function getTodayJalaliFullFa(): string {
  const { year, month, day } = getJalaliParts(new Date());
  const monthName = JALALI_MONTHS_FA[month - 1] ?? 'دی';
  return `${toPersianDigits(day)} ${monthName} ${toPersianDigits(year)}`;
}

export function getCurrentJalaliMonth(): string {
  const { year, month } = getJalaliParts(new Date());
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatJalaliDisplay(jalali: string | undefined): string {
  if (!jalali) return '—';
  return toPersianDigits(jalali);
}

export function isValidJalaliDate(input: string): boolean {
  const clean = toLatinDigits(input).trim();
  const match = clean.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1390 || y > 1450) return false;
  if (m < 1 || m > 12) return false;
  const maxDay = m <= 6 ? 31 : m <= 11 ? 30 : 30;
  return d >= 1 && d <= maxDay;
}

/**
 * Converts YYYY/MM/DD Jalali date into an approximate ordinal day count for range/expiry comparisons.
 */
export function jalaliToOrdinalDays(jalali: string): number {
  const clean = toLatinDigits(jalali).trim();
  const parts = clean.split('/').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const [y, m, d] = parts;
  const monthDays = m <= 6 ? (m - 1) * 31 : 6 * 31 + (m - 7) * 30;
  return y * 365 + monthDays + d;
}

export function daysUntilJalali(targetJalali: string, referenceJalali: string = getTodayJalali()): number {
  return jalaliToOrdinalDays(targetJalali) - jalaliToOrdinalDays(referenceJalali);
}

export function matchesTimeframe(
  jalaliDate: string,
  timeframe: TimeframeFilter,
  customStart?: string,
  customEnd?: string,
  referenceDate?: string
): boolean {
  if (!jalaliDate) return true;
  const ref = referenceDate || getTodayJalali();
  const targetOrd = jalaliToOrdinalDays(jalaliDate);
  const refOrd = jalaliToOrdinalDays(ref);
  if (timeframe === 'custom') {
    const startOrd = customStart ? jalaliToOrdinalDays(customStart) : 0;
    const endOrd = customEnd ? jalaliToOrdinalDays(customEnd) : Number.MAX_SAFE_INTEGER;
    return targetOrd >= startOrd && targetOrd <= endOrd;
  }
  const diff = refOrd - targetOrd;
  if (timeframe === 'daily') return diff >= 0 && diff <= 1;
  if (timeframe === 'weekly') return diff >= 0 && diff <= 7;
  if (timeframe === 'monthly') return diff >= 0 && diff <= 31;
  if (timeframe === 'quarterly') return diff >= 0 && diff <= 93;
  if (timeframe === 'annual') return diff >= 0 && diff <= 366;
  return true;
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Mitigate spreadsheet formula injection when values start with =, +, -, @, tab, or CR
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportToExcel(rows: Record<string, unknown>[], fileName: string, _sheetName = 'گزارش'): void {
  if (rows.length === 0) return;
  const headers = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set<string>())
  );
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(',')),
  ];
  // UTF-8 BOM ensures Microsoft Excel renders Persian characters cleanly
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}
