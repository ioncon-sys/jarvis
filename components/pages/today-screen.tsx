"use client";

import { CalendarDays, CircleCheck, Plus, Sparkles, Sun } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useQuickCapture } from "@/components/tasks/quick-capture";
import { TaskItem, TaskList } from "@/components/tasks/task-item";
import { useTaskActions } from "@/components/tasks/use-task-actions";
import { useAuth } from "@/lib/auth/auth-context";
import { useData } from "@/lib/data/data-context";
import { formatLongDate, hourIn } from "@/lib/dates";
import { buildTodayView, isBlocked, recommendPriorities } from "@/lib/tasks/views";
import { Section } from "./section";

function greeting(hour: number) {
  if (hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : done / total;
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-16 shrink-0" role="img" aria-label={`${done} of ${total} done today`}>
      <svg viewBox="0 0 52 52" className="size-16 -rotate-90">
        <circle cx="26" cy="26" r={r} fill="none" stroke="var(--border)" strokeWidth="5" />
        <circle
          cx="26" cy="26" r={r} fill="none" stroke="var(--success)" strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-semibold tabular-nums">
        {done}/{total}
      </span>
    </div>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function TodayScreen() {
  const { user } = useAuth();
  const { profile, today, openTasks, completedToday, tasksReady } = useData();
  const { openCapture } = useQuickCapture();
  const actions = useTaskActions();
  const [showDone, setShowDone] = useState(false);

  const view = useMemo(() => buildTodayView(openTasks, completedToday, today), [openTasks, completedToday, today]);
  const top = useMemo(() => recommendPriorities(openTasks, today), [openTasks, today]);
  const byId = useMemo(() => new Map(openTasks.map((t) => [t.id, t])), [openTasks]);
  const firstName = (profile.displayName ?? user?.displayName ?? "").split(" ")[0];
  const hour = hourIn(profile.timezone);

  const summary = [
    view.today.length > 0 && `${plural(view.today.length, "task")} planned today`,
    view.overdue.length > 0 && `${view.overdue.length} overdue`,
    view.carriedOver.length > 0 && `${view.carriedOver.length} carried over from earlier`,
    view.upcoming.length > 0 && `${plural(view.upcoming.length, "deadline")} in the next 7 days`,
  ].filter(Boolean);

  return (
    <div>
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{formatLongDate(today, profile.locale)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {greeting(hour)}
            {firstName && `, ${firstName}`}.
          </h1>
          {tasksReady && (
            <p className="mt-2 max-w-prose text-[0.95rem] text-muted">
              {summary.length > 0 ? `You have ${summary.join(", ")}.` : "Nothing is scheduled for today."}
            </p>
          )}
        </div>
        {tasksReady && <ProgressRing done={view.progress.done} total={view.progress.total} />}
      </header>

      {!tasksReady ? (
        <div className="mt-10 space-y-3" aria-busy="true" aria-label="Loading tasks">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      ) : (
        <>
          {top.length > 0 && (
            <section aria-labelledby="top-priorities" className="mt-8 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
              <div className="mb-2 flex items-center gap-2">
                <Sparkles className="size-4 text-accent" />
                <h2 id="top-priorities" className="text-sm font-semibold">Top priorities</h2>
                <span className="ml-auto hidden text-xs text-muted sm:inline">Suggested from deadlines, priority and history</span>
              </div>
              <TaskList label="Top priorities">
                {top.map((r) => (
                  <TaskItem key={r.task.id} task={r.task} today={today} context="today" reason={r.reasons.slice(0, 2).join(" · ")} />
                ))}
              </TaskList>
            </section>
          )}

          {view.overdue.length > 0 && (
            <Section title="Overdue" count={view.overdue.length} tone="danger">
              <TaskList label="Overdue">
                {view.overdue.map((t) => <TaskItem key={t.id} task={t} today={today} blocked={isBlocked(t, byId)} />)}
              </TaskList>
            </Section>
          )}

          {view.carriedOver.length > 0 && (
            <Section
              title="Carried over"
              count={view.carriedOver.length}
              tone="warn"
              action={
                <Button size="sm" variant="ghost" onClick={() => view.carriedOver.forEach((t) => actions.doToday(t))}>
                  Move all to today
                </Button>
              }
            >
              <TaskList label="Carried over">
                {view.carriedOver.map((t) => <TaskItem key={t.id} task={t} today={today} blocked={isBlocked(t, byId)} />)}
              </TaskList>
            </Section>
          )}

          <Section
            title="Today"
            count={view.today.length}
            action={
              <Button size="sm" variant="ghost" onClick={() => openCapture({ when: "today" })}>
                <Plus className="size-4" /> Add
              </Button>
            }
          >
            {view.today.length > 0 ? (
              <TaskList label="Today">
                {view.today.map((t) => <TaskItem key={t.id} task={t} today={today} context="today" blocked={isBlocked(t, byId)} />)}
              </TaskList>
            ) : (
              <EmptyState icon={<Sun />} title={view.progress.done > 0 ? "Today's plan is done" : "A clear day"}>
                {view.progress.done > 0
                  ? "Everything planned for today is complete."
                  : "Plan something for today from your Inbox, or add a task."}
              </EmptyState>
            )}
          </Section>

          {view.upcoming.length > 0 && (
            <Section title="Upcoming deadlines" count={view.upcoming.length}>
              <TaskList label="Upcoming deadlines">
                {view.upcoming.map((t) => <TaskItem key={t.id} task={t} today={today} blocked={isBlocked(t, byId)} />)}
              </TaskList>
            </Section>
          )}

          <Section title="Calendar">
            <p className="flex items-center gap-2 rounded-xl bg-surface-2/60 px-3 py-2.5 text-sm text-muted">
              <CalendarDays className="size-4 shrink-0" />
              Apple Calendar events will appear here once the calendar connection is built (Phase 5).
            </p>
          </Section>

          {view.completedToday.length > 0 && (
            <Section
              title="Completed today"
              count={view.completedToday.length}
              action={
                <Button size="sm" variant="ghost" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
                  <CircleCheck className="size-4" /> {showDone ? "Hide" : "Show"}
                </Button>
              }
            >
              {showDone && (
                <TaskList label="Completed today">
                  {view.completedToday.map((t) => <TaskItem key={t.id} task={t} today={today} />)}
                </TaskList>
              )}
            </Section>
          )}
        </>
      )}
    </div>
  );
}
