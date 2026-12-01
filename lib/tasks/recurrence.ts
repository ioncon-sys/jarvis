// Recurrence (ADR-007). Rules are RFC 5545 RRULE strings evaluated over floating local
// dates, so there is no timezone/DST arithmetic: occurrences are calendar dates.

import { rrulestr } from "rrule";
import { addDays, daysBetween, fromUtcDate, toUtcDate, type LocalDate } from "@/lib/dates";

/** Normalise and validate an RRULE. COUNT and DTSTART are not supported (the series is
 * anchored on each occurrence, so a COUNT would restart); use UNTIL instead. */
export function parseRecurrenceRule(rule: string): { ok: true; rule: string } | { ok: false; error: string } {
  const normalised = rule.trim().replace(/^RRULE:/i, "").toUpperCase();
  if (!/(^|;)FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;|$)/.test(normalised)) {
    return { ok: false, error: "Repeat rule must include FREQ=DAILY, WEEKLY, MONTHLY or YEARLY." };
  }
  if (/(^|;)(COUNT|DTSTART)=/.test(normalised)) {
    return { ok: false, error: "COUNT and DTSTART are not supported; use UNTIL to end a series." };
  }
  try {
    rrulestr(normalised, { dtstart: new Date(Date.UTC(2026, 0, 1)) });
  } catch {
    return { ok: false, error: "That repeat rule is not valid." };
  }
  return { ok: true, rule: normalised };
}

/** The first occurrence strictly after `after`, or null when the series has ended. */
export function nextOccurrence(rule: string, after: LocalDate): LocalDate | null {
  const parsed = parseRecurrenceRule(rule);
  if (!parsed.ok) throw new Error(parsed.error);
  const start = toUtcDate(after);
  const next = rrulestr(parsed.rule, { dtstart: start }).after(start, false);
  return next ? fromUtcDate(next) : null;
}

/**
 * Dates for the next occurrence of a recurring task. The occurrence itself comes from
 * the rule; due and scheduled dates keep the same offset from the occurrence as the
 * current task (e.g. "scheduled 2 days before it's due").
 */
export function nextOccurrenceDates(task: {
  recurrenceRule: string;
  recurrenceOccurrence: LocalDate | null;
  dueDate: LocalDate | null;
  scheduledDate: LocalDate | null;
}, today: LocalDate): { occurrence: LocalDate; dueDate: LocalDate | null; scheduledDate: LocalDate | null } | null {
  const anchor = task.recurrenceOccurrence ?? task.dueDate ?? task.scheduledDate ?? today;
  const occurrence = nextOccurrence(task.recurrenceRule, anchor);
  if (!occurrence) return null;
  const shift = (d: LocalDate | null) => (d ? addDays(occurrence, daysBetween(anchor, d)) : null);
  return { occurrence, dueDate: shift(task.dueDate), scheduledDate: shift(task.scheduledDate) };
}

export const RECURRENCE_PRESETS: { label: string; rule: string | null }[] = [
  { label: "Does not repeat", rule: null },
  { label: "Daily", rule: "FREQ=DAILY" },
  { label: "Weekdays", rule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
  { label: "Weekly", rule: "FREQ=WEEKLY" },
  { label: "Every 2 weeks", rule: "FREQ=WEEKLY;INTERVAL=2" },
  { label: "Monthly", rule: "FREQ=MONTHLY" },
  { label: "Yearly", rule: "FREQ=YEARLY" },
];

export function describeRecurrence(rule: string | null): string | null {
  if (!rule) return null;
  return RECURRENCE_PRESETS.find((p) => p.rule === rule)?.label ?? "Custom repeat";
}
