import metaJson from '../data/seed/meta.json';

const DEMO_OFFSET_STORAGE_KEY = 'loksahay_demo_clock_offset_v1';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

let memoryOffsetOverride: number | null = null;

function parseIsoToUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) {
    return Date.now();
  }
  return Date.UTC(y, m - 1, d);
}

function utcMsToIso(utcMs: number): string {
  const dt = new Date(utcMs);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getReferenceMaxDate(): string {
  return metaJson.dateRange?.maxSubmissionDate || '2026-10-30';
}

function computeDefaultOffsetDays(): number {
  const todayMs = parseIsoToUtcMs(getTodayIso());
  const maxSeedMs = parseIsoToUtcMs(getReferenceMaxDate());
  return Math.round((todayMs - maxSeedMs) / MS_PER_DAY);
}

export function getDemoOffsetDays(): number {
  if (memoryOffsetOverride !== null) {
    return memoryOffsetOverride;
  }
  try {
    const raw = sessionStorage.getItem(DEMO_OFFSET_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isNaN(parsed)) {
        memoryOffsetOverride = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return computeDefaultOffsetDays();
}

export function setDemoOffsetDays(days: number): void {
  memoryOffsetOverride = days;
  try {
    sessionStorage.setItem(DEMO_OFFSET_STORAGE_KEY, String(days));
  } catch {
    // Ignore storage errors
  }
}

export function resetDemoClock(): number {
  memoryOffsetOverride = null;
  try {
    sessionStorage.removeItem(DEMO_OFFSET_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return computeDefaultOffsetDays();
}

export function addDaysToIso(isoDate: string, days: number): string {
  const baseMs = parseIsoToUtcMs(isoDate);
  return utcMsToIso(baseMs + days * MS_PER_DAY);
}

export function shiftIsoDate(isoDate: string | null): string | null {
  if (!isoDate) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate;
  }
  return addDaysToIso(isoDate, getDemoOffsetDays());
}

export function shiftIsoDateNonNull(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate;
  }
  return addDaysToIso(isoDate, getDemoOffsetDays());
}

export function diffDaysFromToday(isoDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return 0;
  }
  const todayMs = parseIsoToUtcMs(getTodayIso());
  const targetMs = parseIsoToUtcMs(isoDate);
  return Math.round((todayMs - targetMs) / MS_PER_DAY);
}
