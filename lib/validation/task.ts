import { z } from "zod";
import { isLocalDate } from "@/lib/dates";
import { parseRecurrenceRule } from "@/lib/tasks/recurrence";
import { PRIORITIES, TASK_SOURCES, TASK_STATUSES } from "@/lib/tasks/model";

// Mirrors firestore.rules. If the two disagree the rules win; the emulator tests catch drift.

const localDate = z.string().refine(isLocalDate, "Use a valid date (YYYY-MM-DD).");
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a valid time (HH:MM).");
const id = z.string().min(1).max(128);

const taskFields = z.object({
  title: z.string().trim().min(1, "Give the task a title.").max(500),
  description: z.string().max(10000).nullable(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(PRIORITIES),
  dueDate: localDate.nullable(),
  dueTime: localTime.nullable(),
  scheduledDate: localDate.nullable(),
  scheduledTime: localTime.nullable(),
  estimatedMinutes: z.number().int().min(1).max(10080).nullable(),
  projectId: id.nullable(),
  goalId: id.nullable(),
  milestoneId: id.nullable(),
  dependsOn: z.array(id).max(20),
  recurrenceRule: z
    .string()
    .max(500)
    .nullable()
    .transform((v, ctx) => {
      if (v === null || v.trim() === "") return null;
      const parsed = parseRecurrenceRule(v);
      if (!parsed.ok) {
        ctx.addIssue({ code: "custom", message: parsed.error });
        return z.NEVER;
      }
      return parsed.rule;
    }),
  sortOrder: z.number(),
  source: z.enum(TASK_SOURCES),
});

type Times = { dueDate?: string | null; dueTime?: string | null; scheduledDate?: string | null; scheduledTime?: string | null };
function timesNeedDates(v: Times, ctx: z.RefinementCtx) {
  if (v.dueTime && !v.dueDate) ctx.addIssue({ code: "custom", path: ["dueTime"], message: "Set a due date before a due time." });
  if (v.scheduledTime && !v.scheduledDate)
    ctx.addIssue({ code: "custom", path: ["scheduledTime"], message: "Set a date before a time." });
}

export const newTaskSchema = taskFields
  .partial()
  .required({ title: true })
  .superRefine(timesNeedDates);
export type NewTaskInput = z.input<typeof newTaskSchema>;

export const taskPatchSchema = taskFields.omit({ source: true }).partial();
export type TaskPatchInput = z.input<typeof taskPatchSchema>;
