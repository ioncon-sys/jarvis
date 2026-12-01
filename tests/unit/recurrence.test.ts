import { describe, expect, it } from "vitest";
import { nextOccurrence, nextOccurrenceDates, parseRecurrenceRule } from "@/lib/tasks/recurrence";

describe("recurrence", () => {
  it("computes next occurrences", () => {
    expect(nextOccurrence("FREQ=DAILY", "2026-12-01")).toBe("2026-12-02");
    expect(nextOccurrence("FREQ=WEEKLY;BYDAY=SU", "2026-12-06")).toBe("2026-12-13");
    expect(nextOccurrence("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "2026-12-04")).toBe("2026-12-07");
    expect(nextOccurrence("FREQ=MONTHLY", "2026-12-15")).toBe("2027-01-15");
    expect(nextOccurrence("FREQ=YEARLY", "2028-02-29")).toBe("2032-02-29");
  });
  it("is unaffected by DST transitions", () => {
    expect(nextOccurrence("FREQ=DAILY", "2026-03-07")).toBe("2026-03-08");
    expect(nextOccurrence("FREQ=DAILY", "2026-03-08")).toBe("2026-03-09");
    expect(nextOccurrence("FREQ=WEEKLY", "2026-10-29")).toBe("2026-11-05");
  });
  it("ends series with UNTIL", () => {
    expect(nextOccurrence("FREQ=DAILY;UNTIL=20261202T000000Z", "2026-12-02")).toBeNull();
  });
  it("keeps due/scheduled offsets", () => {
    expect(
      nextOccurrenceDates(
        { recurrenceRule: "FREQ=WEEKLY", recurrenceOccurrence: "2026-12-04", dueDate: "2026-12-04", scheduledDate: "2026-12-02" },
        "2026-12-01",
      ),
    ).toEqual({ occurrence: "2026-12-11", dueDate: "2026-12-11", scheduledDate: "2026-12-09" });
  });
  it("rejects unsupported rules", () => {
    expect(parseRecurrenceRule("FREQ=DAILY;COUNT=3").ok).toBe(false);
    expect(parseRecurrenceRule("every tuesday").ok).toBe(false);
    expect(parseRecurrenceRule("rrule:freq=weekly")).toEqual({ ok: true, rule: "FREQ=WEEKLY" });
  });
});
