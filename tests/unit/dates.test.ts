import { describe, expect, it } from "vitest";
import {
  addDays, daysBetween, formatRelativeDate, isLocalDate, nextMonday, startOfLocalDay, todayIn,
} from "@/lib/dates";

describe("todayIn", () => {
  it("uses the user's timezone, not UTC", () => {
    // 2026-12-02 06:30 UTC is still Dec 1 in Vancouver (UTC-7 year-round from 2026).
    const instant = new Date("2026-12-02T06:30:00Z");
    expect(todayIn("America/Vancouver", instant)).toBe("2026-12-01");
    expect(todayIn("Europe/London", instant)).toBe("2026-12-02");
  });
});

describe("startOfLocalDay uses the timezone database, never fixed offsets", () => {
  it("follows British Columbia's move to permanent UTC-7 (tzdata 2026+)", () => {
    // Last fall-back was Nov 2025; spring-forward Mar 8 2026; no fall-back after that.
    expect(startOfLocalDay("2025-12-01", "America/Vancouver").toISOString()).toBe("2025-12-01T08:00:00.000Z");
    expect(startOfLocalDay("2026-03-08", "America/Vancouver").toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(startOfLocalDay("2026-03-09", "America/Vancouver").toISOString()).toBe("2026-03-09T07:00:00.000Z");
    expect(startOfLocalDay("2026-12-01", "America/Vancouver").toISOString()).toBe("2026-12-01T07:00:00.000Z");
  });
  it("handles spring-forward and fall-back days where DST still applies", () => {
    expect(startOfLocalDay("2026-03-08", "America/Los_Angeles").toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(startOfLocalDay("2026-03-09", "America/Los_Angeles").toISOString()).toBe("2026-03-09T07:00:00.000Z");
    expect(startOfLocalDay("2026-11-01", "America/Los_Angeles").toISOString()).toBe("2026-11-01T07:00:00.000Z");
    expect(startOfLocalDay("2026-11-02", "America/Los_Angeles").toISOString()).toBe("2026-11-02T08:00:00.000Z");
  });
});

describe("calendar arithmetic", () => {
  it("adds days across DST and month/year boundaries without drift", () => {
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(addDays("2026-10-31", 2)).toBe("2026-11-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
  });
  it("finds next Monday", () => {
    expect(nextMonday("2026-12-01")).toBe("2026-12-07"); // Tuesday → Monday
    expect(nextMonday("2026-12-07")).toBe("2026-12-14"); // Monday → following Monday
  });
  it("validates dates", () => {
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2028-02-29")).toBe(true);
    expect(isLocalDate("12/01/2026")).toBe(false);
  });
  it("labels dates relative to today", () => {
    expect(formatRelativeDate("2026-12-01", "2026-12-01")).toBe("Today");
    expect(formatRelativeDate("2026-12-02", "2026-12-01")).toBe("Tomorrow");
    expect(formatRelativeDate("2026-11-30", "2026-12-01")).toBe("Yesterday");
    expect(formatRelativeDate("2026-12-04", "2026-12-01")).toBe("Fri");
    expect(formatRelativeDate("2027-01-15", "2026-12-01")).toMatch(/2027/);
  });
});
