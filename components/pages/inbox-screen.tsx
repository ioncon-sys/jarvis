"use client";

import { Inbox, Plus } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useQuickCapture } from "@/components/tasks/quick-capture";
import { TaskItem, TaskList } from "@/components/tasks/task-item";
import { useData } from "@/lib/data/data-context";
import { compareTasks } from "@/lib/tasks/views";
import { Section } from "./section";

export function InboxScreen() {
  const { today, openTasks, tasksReady } = useData();
  const { openCapture } = useQuickCapture();

  const inbox = useMemo(
    () => openTasks.filter((t) => t.status === "inbox").sort((a, b) => b.sortOrder - a.sortOrder),
    [openTasks],
  );
  const anytime = useMemo(
    () => openTasks.filter((t) => t.status !== "inbox" && !t.scheduledDate && !t.dueDate).sort(compareTasks),
    [openTasks],
  );

  return (
    <div>
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Inbox</h1>
          <p className="mt-1 text-sm text-muted">Capture now, decide later. Give each item a day, a deadline, or archive it.</p>
        </div>
        <Button variant="primary" onClick={() => openCapture()} className="hidden sm:inline-flex">
          <Plus className="size-4" /> Capture
        </Button>
      </header>

      {!tasksReady ? (
        <div className="mt-8 space-y-3" aria-busy="true" aria-label="Loading tasks">
          {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-surface-2" />)}
        </div>
      ) : (
        <>
          <Section title="To triage" count={inbox.length}>
            {inbox.length > 0 ? (
              <TaskList label="Inbox">
                {inbox.map((t) => <TaskItem key={t.id} task={t} today={today} context="inbox" />)}
              </TaskList>
            ) : (
              <EmptyState icon={<Inbox />} title="Inbox zero">
                Anything you capture without a date lands here.
              </EmptyState>
            )}
          </Section>
          {anytime.length > 0 && (
            <Section title="No date yet" count={anytime.length}>
              <TaskList label="No date yet">
                {anytime.map((t) => <TaskItem key={t.id} task={t} today={today} />)}
              </TaskList>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
