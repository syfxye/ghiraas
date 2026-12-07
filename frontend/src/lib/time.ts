import type { Period } from './types';

export interface DayConfig {
  /** IANA zone; defaults to the device zone */
  timeZone: string;
  /** hour (0-23) at which a new "day" starts in the app; e.g. 0 = midnight, 3 = before Fajr */
  dayStartHour: number;
  morningStart: number;
  morningEnd: number;
  eveningStart: number;
  eveningEnd: number;
  /** first day of week: 6 = Saturday (common in Arab countries), 0 = Sunday, 1 = Monday */
  weekStart: number;
}

export const defaultDayConfig = (): DayConfig => ({
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  dayStartHour: 0,
  morningStart: 3,
  morningEnd: 12,
  eveningStart: 15,
  eveningEnd: 21,
  weekStart: 6,
});

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(date)) p[part.type] = part.value;
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour % 24, minute: +p.minute };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO calendar date (YYYY-MM-DD) helpers operating on plain dates, independent of the device zone */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function dayOfWeek(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function diffDays(a: string, b: string): number {
  const toT = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toT(b) - toT(a)) / 86400000);
}

/** The app's "local date" for a moment: in the user's zone, shifted back by dayStartHour. */
export function localDateOf(date: Date, cfg: Pick<DayConfig, 'timeZone' | 'dayStartHour'>): string {
  const p = zonedParts(date, cfg.timeZone);
  const iso = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  return p.hour < cfg.dayStartHour ? addDays(iso, -1) : iso;
}

export function periodOf(date: Date, cfg: DayConfig): Period {
  const h = zonedParts(date, cfg.timeZone).hour;
  if (h >= cfg.morningStart && h < cfg.morningEnd) return 'morning';
  if (h >= cfg.eveningStart && h < cfg.eveningEnd) return 'evening';
  if (h >= cfg.morningEnd && h < cfg.eveningStart) return 'day';
  return 'night';
}

export function weekStartOf(iso: string, weekStart: number): string {
  const dow = dayOfWeek(iso);
  const back = (dow - weekStart + 7) % 7;
  return addDays(iso, -back);
}

export function monthStartOf(iso: string): string {
  return iso.slice(0, 8) + '01';
}

export function range(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function hijriDate(date = new Date(), timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      timeZone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export function gregorianDate(date = new Date(), timeZone?: string): string {
  return new Intl.DateTimeFormat('ar', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function weekdayShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('ar', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Hijri month/day of an ISO date (Umm al-Qura). Returns null if the calendar is unsupported. */
export function hijriParts(iso: string): { month: number; day: number } | null {
  try {
    const [y, m, d] = iso.split('-').map(Number);
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
    const p: Record<string, string> = {};
    for (const part of f.formatToParts(new Date(Date.UTC(y, m - 1, d, 12)))) p[part.type] = part.value;
    return { month: +p.month, day: +p.day };
  } catch {
    return null;
  }
}

/**
 * Gregorian window of the current or next occurrence of a Hijri season
 * (e.g. Ramadan = month 9 all days; first ten of Dhul-Hijjah = month 12, days 1–10).
 * Umm al-Qura is a computed calendar; actual start may differ by sighting — the user can adjust dates.
 */
export function hijriSeason(today: string, month: number, maxDay = 30): { start: string; end: string } | null {
  if (!hijriParts(today)) return null;
  const inSeason = (iso: string) => {
    const h = hijriParts(iso)!;
    return h.month === month && h.day <= maxDay;
  };
  let d = today;
  let guard = 0;
  if (inSeason(d)) {
    while (inSeason(addDays(d, -1)) && guard++ < 40) d = addDays(d, -1);
  } else {
    while (!inSeason(d) && guard++ < 400) d = addDays(d, 1);
    if (!inSeason(d)) return null;
  }
  let e = d;
  guard = 0;
  while (inSeason(addDays(e, 1)) && guard++ < 40) e = addDays(e, 1);
  return { start: d, end: e };
}

export function greeting(hour: number): string {
  if (hour >= 3 && hour < 12) return 'صباح الخير والبركة';
  if (hour >= 12 && hour < 17) return 'طاب يومك بذكر الله';
  if (hour >= 17 && hour < 21) return 'مساء الطمأنينة';
  return 'ليلة هادئة بذكر الله';
}
