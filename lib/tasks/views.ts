// Pure selectors that turn the task list into the Today / Inbox views and a transparent,
// rule-based top-3 (mandate §6.4: recommendations must explain themselves).

import { addDays, daysBetween, formatRelativeDate, type LocalDate } from "@/lib/dates";
import { isOpen, type Priority, type Task } from "./model";

const PRIORITY_RANK: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export function compareTasks(a: Task, b: Task): number {
  const ka = a.scheduledTime ?? a.dueTime ?? "99:99";
  const kb = b.scheduledTime ?? b.dueTime ?? "99:99";
  return (
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    ka.localeCompare(kb) ||
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
    a.sortOrder - b.sortOrder ||
    a.title.localeCompare(b.title)
  );
}

export function isOverdue(task: Task, today: LocalDate): boolean {
  return isOpen(task) && task.dueDate !== null && task.dueDate < today;
}

/** Scheduled for an earlier day, not done, and not (yet) overdue on its deadline. */
export function isCarriedOver(task: Task, today: LocalDate): boolean {
  return isOpen(task) && task.scheduledDate !== null && task.scheduledDate < today && !isOverdue(task, today);
}

export function isBlocked(task: Task, byId: Map<string, Task>): boolean {
  return task.dependsOn.some((id) => {
    const dep = byId.get(id);
    return dep !== undefined && isOpen(dep);
  });
}

export interface TodayView {
  overdue: Task[];
  carriedOver: Task[];
  today: Task[];
  upcoming: Task[];
  completedToday: Task[];
  progress: { done: number; total: number };
}

export function buildTodayView(open: Task[], completedToday: Task[], today: LocalDate, horizonDays = 7): TodayView {
  const live = open.filter(isOpen);
  const overdue = live.filter((t) => isOverdue(t, today)).sort(compareTasks);
  const carriedOver = live.filter((t) => isCarriedOver(t, today)).sort(compareTasks);
  const todays = live
    .filter((t) => !isOverdue(t, today) && !isCarriedOver(t, today))
    .filter((t) => t.scheduledDate === today || t.dueDate === today)
    .sort(compareTasks);
  const horizon = addDays(today, horizonDays);
  const shown = new Set([...overdue, ...carriedOver, ...todays].map((t) => t.id));
  const upcoming = live
    .filter((t) => !shown.has(t.id) && t.dueDate !== null && t.dueDate > today && t.dueDate <= horizon)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || compareTasks(a, b));
  const total = overdue.length + carriedOver.length + todays.length + completedToday.length;
  return {
    overdue,
    carriedOver,
    today: todays,
    upcoming,
    completedToday,
    progress: { done: completedToday.length, total },
  };
}

export interface Recommendation {
  task: Task;
  score: number;
  reasons: string[];
}

/**
 * Rank open tasks for "Top 3 priorities". Deliberately simple and explainable; it is a
 * suggestion, not an objective truth (mandate §6.4). Blocked tasks are excluded.
 */
export function recommendPriorities(open: Task[], today: LocalDate, limit = 3): Recommendation[] {
  const byId = new Map(open.map((t) => [t.id, t]));
  const recs: Recommendation[] = [];
  for (const task of open) {
    if (!isOpen(task) || isBlocked(task, byId)) continue;
    let score = 0;
    const reasons: string[] = [];
    if (task.dueDate) {
      const days = daysBetween(today, task.dueDate);
      if (days < 0) {
        score += 100 + Math.min(-days, 14) * 2;
        reasons.push(`Overdue by ${-days} day${days === -1 ? "" : "s"}`);
      } else if (days === 0) {
        score += 70;
        reasons.push("Due today");
      } else if (days === 1) {
        score += 40;
        reasons.push("Due tomorrow");
      } else if (days <= 7) {
        score += 20;
        reasons.push(`Due ${formatRelativeDate(task.dueDate, today)}`);
      }
    }
    if (task.priority === "critical") {
      score += 50;
      reasons.push("Critical priority");
    } else if (task.priority === "high") {
      score += 30;
      reasons.push("High priority");
    } else if (task.priority === "medium") {
      score += 5;
    }
    if (task.scheduledDate && task.scheduledDate <= today) {
      score += 25;
      reasons.push(task.scheduledDate === today ? "Planned for today" : "Carried over");
    }
    if (task.postponeCount >= 3) {
      score += 15;
      reasons.push(`Postponed ${task.postponeCount} times`);
    }
    const unblocks = open.filter((t) => t.dependsOn.includes(task.id) && isOpen(t)).length;
    if (unblocks > 0) {
      score += 10 * unblocks;
      reasons.push(`Unblocks ${unblocks} task${unblocks === 1 ? "" : "s"}`);
    }
    if (score >= 25) recs.push({ task, score, reasons });
  }
  return recs.sort((a, b) => b.score - a.score || compareTasks(a.task, b.task)).slice(0, limit);
}
