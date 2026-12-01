import type { Timestamp } from "firebase/firestore";
import type { LocalDate, LocalTime } from "@/lib/dates";

export const TASK_STATUSES = ["inbox", "not_started", "in_progress", "completed", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const OPEN_STATUSES = ["inbox", "not_started", "in_progress"] as const satisfies readonly TaskStatus[];

export const PRIORITIES = ["critical", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TASK_SOURCES = ["manual", "quick_capture", "assistant", "voice", "recurrence", "import"] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const TASK_EVENT_TYPES = [
  "created", "updated", "completed", "reopened", "rescheduled", "archived", "unarchived", "deleted",
] as const;
export type TaskEventType = (typeof TASK_EVENT_TYPES)[number];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  inbox: "Inbox",
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

/** A task as stored in Firestore at /users/{uid}/tasks/{id} (see docs/database.md). */
export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  dueDate: LocalDate | null;
  dueTime: LocalTime | null;
  scheduledDate: LocalDate | null;
  scheduledTime: LocalTime | null;
  estimatedMinutes: number | null;
  projectId: string | null;
  goalId: string | null;
  milestoneId: string | null;
  dependsOn: string[];
  recurrenceRule: string | null;
  recurrenceSeriesId: string | null;
  recurrenceOccurrence: LocalDate | null;
  postponeCount: number;
  lastPostponedAt: Timestamp | null;
  sortOrder: number;
  source: TaskSource;
  completedAt: Timestamp | null;
  archivedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/** Fields a user (or later the AI) may set directly. */
export const EDITABLE_TASK_FIELDS = [
  "title", "description", "status", "priority", "dueDate", "dueTime", "scheduledDate",
  "scheduledTime", "estimatedMinutes", "projectId", "goalId", "milestoneId", "dependsOn",
  "recurrenceRule", "sortOrder",
] as const;
export type EditableTaskField = (typeof EDITABLE_TASK_FIELDS)[number];

export function isOpen(task: Pick<Task, "status">): boolean {
  return (OPEN_STATUSES as readonly string[]).includes(task.status);
}

/** Normalise raw Firestore data into a Task with every optional field present. */
export function toTask(id: string, data: Record<string, unknown>): Task {
  const s = (k: string) => (typeof data[k] === "string" ? (data[k] as string) : null);
  const n = (k: string) => (typeof data[k] === "number" ? (data[k] as number) : null);
  const ts = (k: string) => ((data[k] ?? null) as Timestamp | null);
  return {
    id,
    title: s("title") ?? "",
    description: s("description"),
    status: (s("status") ?? "inbox") as TaskStatus,
    priority: (s("priority") ?? "medium") as Priority,
    dueDate: s("dueDate"),
    dueTime: s("dueTime"),
    scheduledDate: s("scheduledDate"),
    scheduledTime: s("scheduledTime"),
    estimatedMinutes: n("estimatedMinutes"),
    projectId: s("projectId"),
    goalId: s("goalId"),
    milestoneId: s("milestoneId"),
    dependsOn: Array.isArray(data.dependsOn) ? (data.dependsOn as string[]) : [],
    recurrenceRule: s("recurrenceRule"),
    recurrenceSeriesId: s("recurrenceSeriesId"),
    recurrenceOccurrence: s("recurrenceOccurrence"),
    postponeCount: n("postponeCount") ?? 0,
    lastPostponedAt: ts("lastPostponedAt"),
    sortOrder: n("sortOrder") ?? 0,
    source: (s("source") ?? "manual") as TaskSource,
    completedAt: ts("completedAt"),
    archivedAt: ts("archivedAt"),
    createdAt: ts("createdAt"),
    updatedAt: ts("updatedAt"),
  };
}
