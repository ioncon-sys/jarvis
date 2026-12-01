// Floating local dates (ADR-005): a task's due/scheduled date is a calendar date
// ('YYYY-MM-DD') in the user's timezone, not an instant. All arithmetic here is done on
// calendar dates via UTC-midnight Date objects, so DST changes cannot shift a day.
// "Today" is the only place a real instant meets a timezone.

import { TZDate } from "@date-fns/tz";

export type LocalDate = string; // YYYY-MM-DD
export type LocalTime = string; // HH:MM

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isLocalDate(v: unknown): v is LocalDate {
  if (typeof v !== "string" || !DATE_RE.test(v)) return false;
  const d = toUtcDate(v);
  return !Number.isNaN(d.getTime()) && fromUtcDate(d) === v;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The current calendar date in an IANA timezone. */
export function todayIn(timeZone: string, now: Date = new Date()): LocalDate {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** The instant at which a local calendar date begins in the given timezone. */
export function startOfLocalDay(date: LocalDate, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(new TZDate(y, m - 1, d, 0, 0, 0, timeZone).getTime());
}

export function toUtcDate(date: LocalDate): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fromUtcDate(d: Date): LocalDate {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const d = toUtcDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtcDate(d);
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((toUtcDate(b).getTime() - toUtcDate(a).getTime()) / 86_400_000);
}

/** ISO weekday, 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: LocalDate): number {
  const w = toUtcDate(date).getUTCDay();
  return w === 0 ? 7 : w;
}

/** The Monday after the given date (always in the future). */
export function nextMonday(date: LocalDate): LocalDate {
  return addDays(date, 8 - isoWeekday(date));
}

/** Human label relative to today: "Today", "Tomorrow", "Yesterday", "Fri", "Dec 14", "Dec 14, 2027". */
export function formatRelativeDate(date: LocalDate, today: LocalDate, locale = "en-CA"): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  const d = toUtcDate(date);
  if (diff > 1 && diff < 7) {
    return new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(d);
  }
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(d);
}

export function formatLongDate(date: LocalDate, locale = "en-CA"): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(toUtcDate(date));
}

/** "09:00" → "9:00 a.m." in the user's locale. */
export function formatTime(time: LocalTime, locale = "en-CA"): string {
  const [h, m] = time.split(":").map(Number);
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    new Date(Date.UTC(2000, 0, 1, h, m)),
  );
}

/** Local hour (0–23) right now in a timezone, for greetings. */
export function hourIn(timeZone: string, now: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now),
  );
}
