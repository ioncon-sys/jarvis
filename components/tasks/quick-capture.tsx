"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { useData } from "@/lib/data/data-context";
import { db } from "@/lib/firebase/client";
import { addDays, formatRelativeDate, nextMonday, type LocalDate } from "@/lib/dates";
import { PRIORITIES, PRIORITY_LABELS, type Priority } from "@/lib/tasks/model";
import { cn } from "@/lib/utils";
import { createTask, TaskValidationError } from "@/services/task-service";
import { newTaskSchema } from "@/lib/validation/task";

interface QuickCaptureCtx {
  openCapture: (defaults?: { when?: "none" | "today" }) => void;
}
const Ctx = createContext<QuickCaptureCtx | null>(null);

export function useQuickCapture() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useQuickCapture must be used inside <QuickCaptureProvider>");
  return ctx;
}

export function QuickCaptureProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [defaults, setDefaults] = useState<{ when?: "none" | "today" }>({});
  const openCapture = useCallback((d: { when?: "none" | "today" } = {}) => {
    setDefaults(d);
    setOpen(true);
  }, []);

  // ⌘K / Ctrl+K from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCapture();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openCapture]);

  const value = useMemo(() => ({ openCapture }), [openCapture]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <Dialog open={open} onClose={() => setOpen(false)} title="Quick capture">
        {open && <CaptureForm initialWhen={defaults.when ?? "none"} onDone={() => setOpen(false)} />}
      </Dialog>
    </Ctx.Provider>
  );
}

type When = "none" | "today" | "tomorrow" | "nextweek" | "pick";

function CaptureForm({ initialWhen, onDone }: { initialWhen: When; onDone: () => void }) {
  const { uid, today, profile } = useData();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<When>(initialWhen);
  const [picked, setPicked] = useState<LocalDate>(today);
  const [due, setDue] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [error, setError] = useState<string | null>(null);
  const [addAnother, setAddAnother] = useState(false);

  const scheduledDate: LocalDate | null =
    when === "today" ? today : when === "tomorrow" ? addDays(today, 1) : when === "nextweek" ? nextMonday(today) : when === "pick" ? picked : null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const input = { title, scheduledDate, dueDate: due || null, priority };
    const check = newTaskSchema.safeParse(input);
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? "Check the task details.");
      return;
    }
    setError(null);
    // The write lands in the local cache instantly and syncs when online, so capture
    // never waits on the network. Failures (e.g. rules rejection) surface as a toast.
    createTask(db, uid, input, { timeZone: profile.timezone, source: "quick_capture" }).catch((err) =>
      toast.error(err instanceof TaskValidationError ? err.message : "Couldn't save that task.", { description: input.title }),
    );
    toast.success(scheduledDate ? `Added for ${formatRelativeDate(scheduledDate, today)}` : due ? "Added" : "Added to Inbox", {
      description: title.trim(),
    });
    if (addAnother) setTitle("");
    else onDone();
  }

  const chips: { id: When; label: string }[] = [
    { id: "none", label: "Inbox" },
    { id: "today", label: "Today" },
    { id: "tomorrow", label: "Tomorrow" },
    { id: "nextweek", label: "Next week" },
    { id: "pick", label: "Pick date" },
  ];

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Input
        aria-label="What needs doing?"
        placeholder="What needs doing?"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={500}
        autoFocus
        className="h-12 text-base"
      />
      <div role="radiogroup" aria-label="When" className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={when === c.id}
            onClick={() => setWhen(c.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring",
              when === c.id ? "border-accent bg-accent-soft text-accent font-medium" : "border-border text-muted hover:text-fg",
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {when === "pick" && (
          <Field label="Plan to do it" htmlFor="qc-date" className="col-span-2 sm:col-span-1">
            <Input id="qc-date" type="date" value={picked} onChange={(e) => setPicked(e.target.value)} />
          </Field>
        )}
        <Field label="Deadline (optional)" htmlFor="qc-due">
          <Input id="qc-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Priority" htmlFor="qc-priority">
          <Select id="qc-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
            ))}
          </Select>
        </Field>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={addAnother} onChange={(e) => setAddAnother(e.target.checked)} className="accent-[var(--accent)]" />
          Add another
        </label>
        <Button type="submit" variant="primary" disabled={title.trim() === ""}>
          Add task
        </Button>
      </div>
      <p className="text-xs text-muted">
        Tip: press <kbd className="rounded border border-border px-1">⌘K</kbd> / <kbd className="rounded border border-border px-1">Ctrl K</kbd> anywhere.
        Natural-language capture (&ldquo;dentist next Tuesday&rdquo;) arrives with the assistant in Phase 2.
      </p>
    </form>
  );
}
