import { describe, expect, it } from "vitest";
import { toTask, type Task } from "@/lib/tasks/model";
import { buildTodayView, recommendPriorities } from "@/lib/tasks/views";

const T = "2026-12-01";
const t = (id: string, fields: Partial<Task> = {}): Task => ({ ...toTask(id, { title: id, status: "not_started" }), ...fields });

describe("today view", () => {
  it("separates overdue, carried over, today and upcoming", () => {
    const view = buildTodayView(
      [
        t("overdue", { dueDate: "2026-11-28" }),
        t("carried", { scheduledDate: "2026-11-30" }),
        t("today-sched", { scheduledDate: T }),
        t("today-due", { dueDate: T }),
        t("upcoming", { dueDate: "2026-12-05" }),
        t("far", { dueDate: "2027-01-30" }),
        t("someday"),
      ],
      [t("done", { status: "completed" })],
      T,
    );
    expect(view.overdue.map((x) => x.id)).toEqual(["overdue"]);
    expect(view.carriedOver.map((x) => x.id)).toEqual(["carried"]);
    expect(view.today.map((x) => x.id).sort()).toEqual(["today-due", "today-sched"]);
    expect(view.upcoming.map((x) => x.id)).toEqual(["upcoming"]);
    expect(view.progress).toEqual({ done: 1, total: 5 });
  });

  it("distinguishes deadline from plan: due Friday, scheduled Wednesday", () => {
    const task = t("passport", { dueDate: "2026-12-04", scheduledDate: "2026-12-02" });
    expect(buildTodayView([task], [], T).today).toHaveLength(0);
    expect(buildTodayView([task], [], "2026-12-02").today.map((x) => x.id)).toEqual(["passport"]);
  });
});

describe("recommendations", () => {
  it("ranks with reasons and skips blocked tasks", () => {
    const recs = recommendPriorities(
      [
        t("overdue", { dueDate: "2026-11-29", priority: "medium" }),
        t("critical-today", { dueDate: T, priority: "critical" }),
        t("blocked", { dueDate: T, priority: "critical", dependsOn: ["prereq"] }),
        t("prereq", { priority: "low" }),
        t("low-someday", { priority: "low" }),
        t("postponed", { scheduledDate: T, postponeCount: 4 }),
      ],
      T,
    );
    expect(recs.map((r) => r.task.id)).toEqual(["critical-today", "overdue", "postponed"]);
    expect(recs[1].reasons).toContain("Overdue by 2 days");
    expect(recs[2].reasons).toContain("Postponed 4 times");
  });
});
