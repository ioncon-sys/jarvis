// Task domain service. Every write is a single batch that also appends the matching
// taskEvents audit entry (ADR-022); firestore.rules verify both halves. Works offline:
// batches queue locally and sync on reconnect.
//
// Functions take (db, uid) explicitly so the same code runs against the browser SDK,
// the emulator in tests, and (Phase 2) a uid-scoped server context.

import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type DocumentReference,
  type Firestore,
  type WriteBatch,
} from "firebase/firestore";
import { todayIn, startOfLocalDay, type LocalDate } from "@/lib/dates";
import {
  isOpen,
  OPEN_STATUSES,
  toTask,
  type EditableTaskField,
  type Task,
  type TaskEventType,
  type TaskSource,
} from "@/lib/tasks/model";
import { nextOccurrenceDates } from "@/lib/tasks/recurrence";
import { newTaskSchema, taskPatchSchema, type NewTaskInput } from "@/lib/validation/task";

export class TaskValidationError extends Error {
  constructor(public readonly issues: { path: string; message: string }[]) {
    super(issues.map((i) => i.message).join(" "));
    this.name = "TaskValidationError";
  }
}

const tasksCol = (db: Firestore, uid: string) => collection(db, "users", uid, "tasks");
const eventsCol = (db: Firestore, uid: string) => collection(db, "users", uid, "taskEvents");
const taskRef = (db: Firestore, uid: string, id: string) => doc(db, "users", uid, "tasks", id);

function addEvent(batch: WriteBatch, db: Firestore, uid: string, taskId: string, type: TaskEventType, changes: Record<string, unknown>) {
  batch.set(doc(eventsCol(db, uid)), { taskId, type, actor: "user", changes, createdAt: serverTimestamp() });
}

/** Firestore rejects undefined; drop it (deeply) from plain objects and arrays. */
function clean<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clean) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).map(([k, v]) => [k, clean(v)]),
    ) as T;
  }
  return value;
}

function issuesOf(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  return error.issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message }));
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export interface CreateTaskOptions {
  timeZone: string;
  source?: TaskSource;
  /** Supply an id to make creation idempotent (e.g. retries from AI tool calls). */
  id?: string;
}

function newTaskData(input: NewTaskInput, opts: CreateTaskOptions & { id: string }) {
  const parsed = newTaskSchema.safeParse(input);
  if (!parsed.success) throw new TaskValidationError(issuesOf(parsed.error));
  const v = parsed.data;
  const hasPlan = Boolean(v.dueDate || v.scheduledDate);
  const status = v.status ?? (hasPlan || v.projectId ? "not_started" : "inbox");
  const recurrenceRule = v.recurrenceRule ?? null;
  return clean({
    title: v.title,
    description: v.description ?? null,
    status,
    priority: v.priority ?? "medium",
    dueDate: v.dueDate ?? null,
    dueTime: v.dueTime ?? null,
    scheduledDate: v.scheduledDate ?? null,
    scheduledTime: v.scheduledTime ?? null,
    estimatedMinutes: v.estimatedMinutes ?? null,
    projectId: v.projectId ?? null,
    goalId: v.goalId ?? null,
    milestoneId: v.milestoneId ?? null,
    dependsOn: v.dependsOn ?? [],
    recurrenceRule,
    recurrenceSeriesId: recurrenceRule ? opts.id : null,
    recurrenceOccurrence: recurrenceRule ? (v.dueDate ?? v.scheduledDate ?? todayIn(opts.timeZone)) : null,
    postponeCount: 0,
    lastPostponedAt: null,
    sortOrder: v.sortOrder ?? Date.now(),
    source: v.source ?? opts.source ?? "manual",
    completedAt: status === "completed" ? serverTimestamp() : null,
    archivedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function createTask(db: Firestore, uid: string, input: NewTaskInput, opts: CreateTaskOptions): Promise<string> {
  const ref = opts.id ? taskRef(db, uid, opts.id) : doc(tasksCol(db, uid));
  const data = newTaskData(input, { ...opts, id: ref.id });
  const batch = writeBatch(db);
  batch.set(ref, data);
  addEvent(batch, db, uid, ref.id, "created", { source: data.source });
  await batch.commit();
  return ref.id;
}

// ---------------------------------------------------------------------------
// Update (edit, complete, reopen, reschedule, archive)
// ---------------------------------------------------------------------------

export type TaskChange = Partial<Pick<Task, EditableTaskField>> & { archived?: boolean };

export interface UndoPlan {
  taskId: string;
  /** Field values to restore. */
  restore: TaskChange;
  /** A task created by the change (e.g. the next recurrence) that undo should remove. */
  removeTaskId?: string;
  label: string;
}

const AUDIT_IGNORED = new Set(["updatedAt", "postponeCount", "lastPostponedAt", "completedAt"]);

function movedLater(before: LocalDate | null, after: LocalDate | null | undefined) {
  return before !== null && typeof after === "string" && after > before;
}

function eventTypeFor(before: Task, change: TaskChange, changed: string[]): TaskEventType {
  if (change.status === "completed" && before.status !== "completed") return "completed";
  if (before.status === "completed" && change.status !== undefined && change.status !== "completed") return "reopened";
  if (change.archived === true && !before.archivedAt) return "archived";
  if (change.archived === false && before.archivedAt) return "unarchived";
  if (changed.some((f) => ["dueDate", "dueTime", "scheduledDate", "scheduledTime"].includes(f))) return "rescheduled";
  return "updated";
}

/**
 * Stage an update of `before` into `batch`. Returns null when nothing changes.
 * `before` must be the latest known state (from the live subscription); the rules
 * re-check postponement counting against the server copy.
 */
function stageUpdate(batch: WriteBatch, db: Firestore, uid: string, before: Task, change: TaskChange) {
  const { archived, ...fields } = change;
  const parsed = taskPatchSchema.safeParse(fields);
  if (!parsed.success) throw new TaskValidationError(issuesOf(parsed.error));
  const patch = parsed.data as Partial<Task>;

  const next = { ...before, ...patch };
  if (next.dueTime && !next.dueDate) throw new TaskValidationError([{ path: "dueTime", message: "Set a due date before a due time." }]);
  if (next.scheduledTime && !next.scheduledDate)
    throw new TaskValidationError([{ path: "scheduledTime", message: "Set a date before a time." }]);

  const update: Record<string, unknown> = {};
  const diff: Record<string, { old: unknown; new: unknown }> = {};
  for (const [key, value] of Object.entries(patch)) {
    const old = before[key as keyof Task];
    if (JSON.stringify(old) === JSON.stringify(value)) continue;
    update[key] = value;
    if (!AUDIT_IGNORED.has(key)) diff[key] = { old, new: value };
  }
  if (archived !== undefined && archived !== Boolean(before.archivedAt)) {
    update.archivedAt = archived ? serverTimestamp() : null;
    diff.archivedAt = { old: Boolean(before.archivedAt), new: archived };
  }
  if ("recurrenceRule" in update) {
    update.recurrenceSeriesId = update.recurrenceRule ? (before.recurrenceSeriesId ?? before.id) : before.recurrenceSeriesId;
    if (update.recurrenceRule && !before.recurrenceOccurrence) {
      update.recurrenceOccurrence = next.dueDate ?? next.scheduledDate ?? null;
    }
  }
  if (Object.keys(update).length === 0) return null;

  if ("status" in update) {
    if (update.status === "completed") update.completedAt = serverTimestamp();
    else if (before.status === "completed") update.completedAt = null;
  }
  const postponed = movedLater(before.dueDate, patch.dueDate) || movedLater(before.scheduledDate, patch.scheduledDate);
  if (postponed) {
    update.postponeCount = before.postponeCount + 1;
    update.lastPostponedAt = serverTimestamp();
  }
  update.updatedAt = serverTimestamp();

  batch.update(taskRef(db, uid, before.id), clean(update));
  const type = eventTypeFor(before, change, Object.keys(diff));
  addEvent(batch, db, uid, before.id, type, clean(diff));

  const restore: TaskChange = {};
  for (const key of Object.keys(diff)) {
    if (key === "archivedAt") restore.archived = Boolean(before.archivedAt);
    else (restore as Record<string, unknown>)[key] = before[key as keyof Task];
  }
  return { type, restore, after: { ...next, archivedAt: archived === undefined ? before.archivedAt : null } as Task };
}

const UNDO_LABELS: Record<TaskEventType, string> = {
  created: "Task created",
  updated: "Task updated",
  completed: "Completed",
  reopened: "Reopened",
  rescheduled: "Rescheduled",
  archived: "Archived",
  unarchived: "Restored",
  deleted: "Deleted",
};

export async function updateTask(db: Firestore, uid: string, before: Task, change: TaskChange): Promise<UndoPlan | null> {
  const batch = writeBatch(db);
  const staged = stageUpdate(batch, db, uid, before, change);
  if (!staged) return null;
  await batch.commit();
  return { taskId: before.id, restore: staged.restore, label: UNDO_LABELS[staged.type] };
}

/**
 * Complete a task. For a recurring task the next occurrence is created in the same batch
 * under the deterministic id {seriesId}_{occurrence}, so repeats cannot duplicate it.
 */
export async function completeTask(db: Firestore, uid: string, task: Task, opts: { timeZone: string }): Promise<UndoPlan | null> {
  if (task.status === "completed") return null;
  const batch = writeBatch(db);
  const staged = stageUpdate(batch, db, uid, task, { status: "completed" });
  if (!staged) return null;

  let nextId: string | undefined;
  if (task.recurrenceRule) {
    const next = nextOccurrenceDates(
      { ...task, recurrenceRule: task.recurrenceRule },
      todayIn(opts.timeZone),
    );
    if (next) {
      const seriesId = task.recurrenceSeriesId ?? task.id;
      nextId = `${seriesId}_${next.occurrence}`;
      const data = newTaskData(
        {
          title: task.title,
          description: task.description,
          status: "not_started",
          priority: task.priority,
          dueDate: next.dueDate,
          dueTime: next.dueDate ? task.dueTime : null,
          scheduledDate: next.scheduledDate,
          scheduledTime: next.scheduledDate ? task.scheduledTime : null,
          estimatedMinutes: task.estimatedMinutes,
          projectId: task.projectId,
          goalId: task.goalId,
          milestoneId: task.milestoneId,
          recurrenceRule: task.recurrenceRule,
          sortOrder: task.sortOrder,
        },
        { timeZone: opts.timeZone, source: "recurrence", id: nextId },
      );
      batch.set(taskRef(db, uid, nextId), { ...data, recurrenceSeriesId: seriesId, recurrenceOccurrence: next.occurrence });
      addEvent(batch, db, uid, nextId, "created", { source: "recurrence", previousTaskId: task.id });
    }
  }
  await batch.commit();
  return { taskId: task.id, restore: staged.restore, removeTaskId: nextId, label: "Completed" };
}

export function reopenTask(db: Firestore, uid: string, task: Task) {
  return updateTask(db, uid, task, { status: "not_started" });
}

export function rescheduleTask(db: Firestore, uid: string, task: Task, scheduledDate: LocalDate | null) {
  return updateTask(db, uid, task, {
    scheduledDate,
    scheduledTime: scheduledDate ? task.scheduledTime : null,
    ...(task.status === "inbox" && scheduledDate ? { status: "not_started" as const } : {}),
  });
}

export function archiveTask(db: Firestore, uid: string, task: Task) {
  return updateTask(db, uid, task, { archived: true });
}

export async function deleteTask(db: Firestore, uid: string, task: Task): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(taskRef(db, uid, task.id));
  const { id: _id, createdAt: _c, updatedAt: _u, ...snapshot } = task;
  void _id; void _c; void _u;
  addEvent(batch, db, uid, task.id, "deleted", { old: clean(snapshot) });
  await batch.commit();
}

/** Revert a change returned by updateTask/completeTask. `current` is the task's state now. */
export async function undoChange(db: Firestore, uid: string, plan: UndoPlan, current: Task, extra?: Task): Promise<void> {
  const batch = writeBatch(db);
  stageUpdate(batch, db, uid, current, plan.restore);
  if (plan.removeTaskId && extra && extra.id === plan.removeTaskId) {
    batch.delete(taskRef(db, uid, extra.id));
    addEvent(batch, db, uid, extra.id, "deleted", { reason: "undo" });
  }
  await batch.commit();
}

// ---------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------

type Unsubscribe = () => void;

/** Live list of open (inbox / not started / in progress), non-archived tasks. */
export function subscribeOpenTasks(db: Firestore, uid: string, onData: (tasks: Task[], pending: boolean) => void, onError: (e: Error) => void): Unsubscribe {
  const q = query(tasksCol(db, uid), where("archivedAt", "==", null), where("status", "in", [...OPEN_STATUSES]));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) =>
      onData(
        snap.docs.map((d) => toTask(d.id, d.data({ serverTimestamps: "estimate" }))),
        snap.metadata.hasPendingWrites,
      ),
    onError,
  );
}

/** Live list of tasks completed since the start of the user's local day. */
export function subscribeCompletedSince(db: Firestore, uid: string, date: LocalDate, timeZone: string, onData: (tasks: Task[]) => void, onError: (e: Error) => void): Unsubscribe {
  const since = Timestamp.fromDate(startOfLocalDay(date, timeZone));
  const q = query(tasksCol(db, uid), where("completedAt", ">=", since));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => toTask(d.id, d.data({ serverTimestamps: "estimate" }))).filter((t) => t.status === "completed")),
    onError,
  );
}

export { isOpen };
export type { DocumentReference };
