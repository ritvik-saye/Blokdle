/**
 * Daily puzzle calendar.
 *
 * Like most daily games, a "day" is the player's own local calendar date: the
 * puzzle flips at local midnight, and everyone on the same date sees the same
 * puzzle. Day numbers are computed from Y/M/D components (never from raw
 * millisecond differences), so DST shifts can never skip or repeat a day.
 */

/** Day #1 is 21 November 2026. */
export const EPOCH = { y: 2026, m: 11, d: 21 };

const MS_PER_DAY = 86_400_000;
const epochUtc = Date.UTC(EPOCH.y, EPOCH.m - 1, EPOCH.d);

export interface DayInfo {
  /** 1-based puzzle number. */
  number: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  /** ISO-like local date key, e.g. "2026-11-21" */
  key: string;
}

export function dayNumberForDate(y: number, m: number, d: number): number {
  return Math.round((Date.UTC(y, m - 1, d) - epochUtc) / MS_PER_DAY) + 1;
}

export function dayInfoForNumber(n: number): DayInfo {
  const t = new Date(epochUtc + (n - 1) * MS_PER_DAY);
  const key = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
  return { number: n, weekday: t.getUTCDay(), key };
}

/** Today's puzzle, by the local calendar of `now`. Never earlier than #1. */
export function today(now: Date = new Date()): DayInfo {
  const n = dayNumberForDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  return dayInfoForNumber(Math.max(1, n));
}

/** Milliseconds until the next local midnight. */
export function msUntilNextDay(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
