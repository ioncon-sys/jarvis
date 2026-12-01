"use client";

import { Timestamp } from "firebase/firestore";
import { useCallback } from "react";
import { toast } from "sonner";
import { useData } from "@/lib/data/data-context";
import { db } from "@/lib/firebase/client";
import { addDays, nextMonday, type LocalDate } from "@/lib/dates";
import type { Task } from "@/lib/tasks/model";
import {
  archiveTask, completeTask, deleteTask, reopenTask, rescheduleTask, TaskValidationError, undoChange, updateTask,
  type TaskChange, type UndoPlan,
} from "@/services/task-service";

function errorMessage(e: unknown): string {
  if (e instanceof TaskValidationError) return e.message;
  const code = (e as { code?: string })?.code;
  if (code === "permission-denied") return "Firestore rejected the change. Check that the security rules are published.";
  return "That didn't save. Please try again.";
}

/** Task mutations with optimistic local cache, error toasts and one-tap undo. */
export function useTaskActions() {
  // Undo fires seconds later from a toast, after the row that created it may have
  // unmounted, so look tasks up through the provider (always current), not local state.
  const { uid, profile, today, findTask: find } = useData();
  const tz = profile.timezone;

  const offerUndo = useCallback(
    (plan: UndoPlan | null, after: Task) => {
      if (!plan) return;
      toast.success(plan.label, {
        description: after.title,
        duration: 6000,
        action: {
          label: "Undo",
          onClick: () => {
            const current = find(after.id) ?? after;
            const extra = plan.removeTaskId ? find(plan.removeTaskId) : undefined;
            undoChange(db, uid, plan, current, extra).catch((e) => toast.error(errorMessage(e)));
          },
        },
      });
    },
    [find, uid],
  );

  const run = useCallback(
    async (fn: () => Promise<UndoPlan | null>, after: Task) => {
      try {
        // Firestore applies the write to the local cache immediately; the promise only
        // resolves once the server confirms. Don't block the UI on it (works offline).
        const pending = fn();
        offerUndo(await pending, after);
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [offerUndo],
  );

  return {
    complete: (task: Task) =>
      run(() => completeTask(db, uid, task, { timeZone: tz }), { ...task, status: "completed", completedAt: Timestamp.now() }),
    reopen: (task: Task) => run(() => reopenTask(db, uid, task), { ...task, status: "not_started", completedAt: null }),
    schedule: (task: Task, date: LocalDate | null) =>
      run(() => rescheduleTask(db, uid, task, date), {
        ...task,
        scheduledDate: date,
        postponeCount: task.scheduledDate && date && date > task.scheduledDate ? task.postponeCount + 1 : task.postponeCount,
      }),
    doToday: (task: Task) => run(() => rescheduleTask(db, uid, task, today), { ...task, scheduledDate: today }),
    tomorrow: (task: Task) => {
      const d = addDays(today, 1);
      return run(() => rescheduleTask(db, uid, task, d), {
        ...task,
        scheduledDate: d,
        postponeCount: task.scheduledDate && d > task.scheduledDate ? task.postponeCount + 1 : task.postponeCount,
      });
    },
    nextWeek: (task: Task) => {
      const d = nextMonday(today);
      return run(() => rescheduleTask(db, uid, task, d), {
        ...task,
        scheduledDate: d,
        postponeCount: task.scheduledDate && d > task.scheduledDate ? task.postponeCount + 1 : task.postponeCount,
      });
    },
    archive: (task: Task) => run(() => archiveTask(db, uid, task), { ...task, archivedAt: Timestamp.now() }),
    save: async (task: Task, change: TaskChange) => {
      try {
        const plan = await updateTask(db, uid, task, change);
        if (plan) toast.success("Saved", { description: change.title ?? task.title, duration: 3000 });
        return true;
      } catch (e) {
        toast.error(errorMessage(e));
        return false;
      }
    },
    remove: async (task: Task) => {
      try {
        await deleteTask(db, uid, task);
        toast.success("Deleted", { description: task.title });
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
  };
}
