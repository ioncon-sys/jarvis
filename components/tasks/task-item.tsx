"use client";

import {
  Archive, CalendarClock, CalendarDays, Check, Ellipsis, Flag, Pencil, Repeat, Sun, Trash2, Hourglass, Link2,
} from "lucide-react";
import { formatRelativeDate, formatTime, type LocalDate } from "@/lib/dates";
import { isOpen, type Task } from "@/lib/tasks/model";
import { describeRecurrence } from "@/lib/tasks/recurrence";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/lib/utils";
import { useTaskEditor } from "./task-editor";
import { useTaskActions } from "./use-task-actions";

const RING: Record<Task["priority"], string> = {
  critical: "border-danger",
  high: "border-warn",
  medium: "border-accent/70",
  low: "border-muted/50",
};

export function TaskItem({ task, today, context, reason, blocked }: {
  task: Task;
  today: LocalDate;
  /** Hide the scheduled label when the list already implies the day. */
  context?: "today" | "inbox" | "default";
  reason?: string;
  blocked?: boolean;
}) {
  const actions = useTaskActions();
  const { openEditor } = useTaskEditor();
  const done = !isOpen(task);
  const overdue = !done && task.dueDate !== null && task.dueDate < today;
  const dueToday = !done && task.dueDate === today;
  const repeat = describeRecurrence(task.recurrenceRule);
  // In "Top priorities" the reason already explains timing, so skip the duplicate date labels.
  const compact = Boolean(reason);
  const showScheduled = !compact && task.scheduledDate && !(context === "today" && task.scheduledDate === today);

  return (
    <li className="group flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-2/70">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Reopen "${task.title}"` : `Complete "${task.title}"`}
        onClick={() => (done ? actions.reopen(task) : actions.complete(task))}
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 outline-none transition-colors",
          "focus-visible:ring-4 focus-visible:ring-ring",
          done ? "border-success bg-success text-white" : cn(RING[task.priority], "hover:bg-surface-2"),
        )}
      >
        {done ? <Check className="size-3" strokeWidth={3} /> : <Check className="size-3 opacity-0 group-hover:opacity-40" strokeWidth={3} />}
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => openEditor(task)}
          className={cn(
            "block w-full text-left text-[0.95rem] leading-snug outline-none focus-visible:underline",
            done && "text-muted line-through",
          )}
        >
          {task.title}
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {reason && <span className="font-medium text-accent">{reason}</span>}
          {showScheduled && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" />
              {formatRelativeDate(task.scheduledDate!, today)}
              {task.scheduledTime && ` · ${formatTime(task.scheduledTime)}`}
            </span>
          )}
          {!compact && !showScheduled && task.scheduledTime && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="size-3.5" />
              {formatTime(task.scheduledTime)}
            </span>
          )}
          {task.dueDate && !compact && (
            <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-danger", dueToday && "font-medium text-warn")}>
              <Flag className="size-3.5" />
              {overdue ? "Overdue · " : "Due "}
              {formatRelativeDate(task.dueDate, today)}
              {task.dueTime && ` ${formatTime(task.dueTime)}`}
            </span>
          )}
          {repeat && (
            <span className="inline-flex items-center gap-1">
              <Repeat className="size-3.5" />
              {repeat}
            </span>
          )}
          {task.estimatedMinutes && (
            <span className="inline-flex items-center gap-1">
              <Hourglass className="size-3.5" />
              {task.estimatedMinutes >= 60 ? `${+(task.estimatedMinutes / 60).toFixed(1)} h` : `${task.estimatedMinutes} min`}
            </span>
          )}
          {blocked && (
            <span className="inline-flex items-center gap-1">
              <Link2 className="size-3.5" />
              Waiting on another task
            </span>
          )}
          {task.postponeCount >= 2 && !done && (
            <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-1.5 py-0.5 font-medium text-warn">
              Postponed {task.postponeCount}×
            </span>
          )}
        </div>
      </div>

      {!done && (
        <div className="opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <Menu
            label={`Actions for "${task.title}"`}
            trigger={<Ellipsis className="size-4" />}
            items={[
              { label: "Edit", icon: <Pencil />, onSelect: () => openEditor(task) },
              ...(task.scheduledDate !== today ? [{ label: "Do today", icon: <Sun />, onSelect: () => actions.doToday(task) }] : []),
              { label: "Tomorrow", icon: <CalendarDays />, onSelect: () => actions.tomorrow(task) },
              { label: "Next week", icon: <CalendarClock />, onSelect: () => actions.nextWeek(task) },
              { label: "Archive", icon: <Archive />, onSelect: () => actions.archive(task) },
              { label: "Delete", icon: <Trash2 />, danger: true, onSelect: () => actions.remove(task) },
            ]}
          />
        </div>
      )}
    </li>
  );
}

export function TaskList({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="-mx-3 space-y-0.5">
      {children}
    </ul>
  );
}
