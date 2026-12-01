"use client";

import { createContext, useCallback, useContext, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Archive, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useData } from "@/lib/data/data-context";
import { PRIORITIES, PRIORITY_LABELS, STATUS_LABELS, TASK_STATUSES, type Task } from "@/lib/tasks/model";
import { RECURRENCE_PRESETS } from "@/lib/tasks/recurrence";
import type { TaskChange } from "@/services/task-service";
import { useTaskActions } from "./use-task-actions";

const EditorContext = createContext<{ openEditor: (task: Task) => void } | null>(null);

export function useTaskEditor() {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useTaskEditor must be used inside <TaskEditorProvider>");
  return ctx;
}

export function TaskEditorProvider({ children }: { children: ReactNode }) {
  const [task, setTask] = useState<Task | null>(null);
  const openEditor = useCallback((t: Task) => setTask(t), []);
  const value = useMemo(() => ({ openEditor }), [openEditor]);
  return (
    <EditorContext.Provider value={value}>
      {children}
      <Dialog open={task !== null} onClose={() => setTask(null)} title="Edit task">
        {task && <TaskEditorForm key={task.id} task={task} onDone={() => setTask(null)} />}
      </Dialog>
    </EditorContext.Provider>
  );
}

const orNull = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s === "" ? null : s;
};

function TaskEditorForm({ task, onDone }: { task: Task; onDone: () => void }) {
  const actions = useTaskActions();
  const { openTasks } = useData();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Prefer the live copy so we never save over newer data.
  const current = openTasks.find((t) => t.id === task.id) ?? task;
  const presetValue = RECURRENCE_PRESETS.some((p) => p.rule === current.recurrenceRule) ? (current.recurrenceRule ?? "") : "__custom";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const repeat = f.get("recurrence");
    const minutes = orNull(f.get("estimatedMinutes"));
    const change: TaskChange = {
      title: String(f.get("title") ?? ""),
      description: orNull(f.get("description")),
      status: f.get("status") as Task["status"],
      priority: f.get("priority") as Task["priority"],
      scheduledDate: orNull(f.get("scheduledDate")),
      scheduledTime: orNull(f.get("scheduledTime")),
      dueDate: orNull(f.get("dueDate")),
      dueTime: orNull(f.get("dueTime")),
      estimatedMinutes: minutes === null ? null : Number(minutes),
      recurrenceRule: repeat === "__custom" ? current.recurrenceRule : orNull(repeat),
    };
    if (change.status === "inbox" && (change.scheduledDate || change.dueDate)) change.status = "not_started";
    setSaving(true);
    setError(null);
    const ok = await actions.save(current, change);
    setSaving(false);
    if (ok) onDone();
    else setError("Not saved — see the message above.");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Title" htmlFor="title">
        <Input id="title" name="title" defaultValue={current.title} required maxLength={500} autoFocus />
      </Field>
      <Field label="Notes" htmlFor="description">
        <Textarea id="description" name="description" defaultValue={current.description ?? ""} maxLength={10000} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status" htmlFor="status">
          <Select id="status" name="status" defaultValue={current.status}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="priority">
          <Select id="priority" name="priority" defaultValue={current.priority}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Plan to do it" htmlFor="scheduledDate" hint="When you intend to work on it">
          <Input id="scheduledDate" name="scheduledDate" type="date" defaultValue={current.scheduledDate ?? ""} />
        </Field>
        <Field label="Time (optional)" htmlFor="scheduledTime">
          <Input id="scheduledTime" name="scheduledTime" type="time" defaultValue={current.scheduledTime ?? ""} />
        </Field>
        <Field label="Deadline" htmlFor="dueDate" hint="When it must be done">
          <Input id="dueDate" name="dueDate" type="date" defaultValue={current.dueDate ?? ""} />
        </Field>
        <Field label="Deadline time" htmlFor="dueTime">
          <Input id="dueTime" name="dueTime" type="time" defaultValue={current.dueTime ?? ""} />
        </Field>
        <Field label="Repeat" htmlFor="recurrence">
          <Select id="recurrence" name="recurrence" defaultValue={presetValue}>
            {RECURRENCE_PRESETS.map((p) => (
              <option key={p.label} value={p.rule ?? ""}>{p.label}</option>
            ))}
            {presetValue === "__custom" && <option value="__custom">Custom ({current.recurrenceRule})</option>}
          </Select>
        </Field>
        <Field label="Estimate (minutes)" htmlFor="estimatedMinutes">
          <Input id="estimatedMinutes" name="estimatedMinutes" type="number" min={1} max={10080} defaultValue={current.estimatedMinutes ?? ""} />
        </Field>
      </div>
      {current.postponeCount > 0 && (
        <p className="text-xs text-muted">Postponed {current.postponeCount} time{current.postponeCount === 1 ? "" : "s"} so far.</p>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => { actions.archive(current); onDone(); }}>
            <Archive className="size-4" /> Archive
          </Button>
          <Button variant="ghost" size="sm" className="text-danger" onClick={() => { actions.remove(current); onDone(); }}>
            <Trash2 className="size-4" /> Delete
          </Button>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onDone}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </form>
  );
}
