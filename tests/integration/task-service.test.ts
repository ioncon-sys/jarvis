// Runs the real task service against the Firestore emulator WITH firestore.rules, proving
// that every write the app makes is accepted by the rules and audited.
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, orderBy, query, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { toTask, type Task } from "@/lib/tasks/model";
import {
  archiveTask, completeTask, createTask, deleteTask, rescheduleTask, TaskValidationError, undoChange, updateTask,
} from "@/services/task-service";

const UID = "owner";
const TZ = "America/Vancouver";
let env: RulesTestEnvironment;
let db: Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-atlas-integration",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  db = env.authenticatedContext(UID).firestore() as unknown as Firestore;
});

async function load(id: string): Promise<Task> {
  const snap = await getDoc(doc(db, "users", UID, "tasks", id));
  expect(snap.exists()).toBe(true);
  return toTask(snap.id, snap.data()!);
}
async function events() {
  const snap = await getDocs(query(collection(db, "users", UID, "taskEvents"), orderBy("createdAt")));
  return snap.docs.map((d) => d.data());
}

describe("task service against security rules", () => {
  it("creates inbox and planned tasks with audit events", async () => {
    const inboxId = await createTask(db, UID, { title: "Research standing desks" }, { timeZone: TZ, source: "quick_capture" });
    const plannedId = await createTask(db, UID, { title: "Renew passport", dueDate: "2026-12-11", priority: "high" }, { timeZone: TZ });
    expect((await load(inboxId)).status).toBe("inbox");
    expect((await load(plannedId)).status).toBe("not_started");
    expect((await events()).map((e) => e.type)).toEqual(["created", "created"]);
  });

  it("rejects invalid input before it reaches Firestore", async () => {
    await expect(createTask(db, UID, { title: "  " }, { timeZone: TZ })).rejects.toBeInstanceOf(TaskValidationError);
    await expect(createTask(db, UID, { title: "x", dueTime: "09:00" }, { timeZone: TZ })).rejects.toBeInstanceOf(TaskValidationError);
  });

  it("counts postponements and records reschedules", async () => {
    const id = await createTask(db, UID, { title: "Dentist", scheduledDate: "2026-12-02" }, { timeZone: TZ });
    await rescheduleTask(db, UID, await load(id), "2026-12-03");
    await rescheduleTask(db, UID, await load(id), "2026-12-05");
    await rescheduleTask(db, UID, await load(id), "2026-12-04"); // earlier: not a postponement
    const task = await load(id);
    expect(task.postponeCount).toBe(2);
    expect((await events()).filter((e) => e.type === "rescheduled")).toHaveLength(3);
  });

  it("edits, archives and undoes", async () => {
    const id = await createTask(db, UID, { title: "Buy gift" }, { timeZone: TZ });
    const plan = await updateTask(db, UID, await load(id), { title: "Buy birthday gift", priority: "high" });
    expect((await load(id)).title).toBe("Buy birthday gift");
    await undoChange(db, UID, plan!, await load(id));
    expect((await load(id)).title).toBe("Buy gift");
    expect((await load(id)).priority).toBe("medium");
    const archivePlan = await archiveTask(db, UID, await load(id));
    expect((await load(id)).archivedAt).not.toBeNull();
    await undoChange(db, UID, archivePlan!, await load(id));
    expect((await load(id)).archivedAt).toBeNull();
  });

  it("completes a recurring task once and creates exactly one next occurrence", async () => {
    const id = await createTask(
      db, UID,
      { title: "Weekly planning", dueDate: "2026-12-06", recurrenceRule: "FREQ=WEEKLY;BYDAY=SU" },
      { timeZone: TZ },
    );
    const plan = await completeTask(db, UID, await load(id), { timeZone: TZ });
    expect(plan?.removeTaskId).toBe(`${id}_2026-12-13`);
    const done = await load(id);
    expect(done.status).toBe("completed");
    expect(done.completedAt).not.toBeNull();
    // Completing again is a no-op (no second next occurrence).
    expect(await completeTask(db, UID, done, { timeZone: TZ })).toBeNull();
    const next = await load(`${id}_2026-12-13`);
    expect(next).toMatchObject({ status: "not_started", dueDate: "2026-12-13", recurrenceSeriesId: id, source: "recurrence" });
    const all = await getDocs(collection(db, "users", UID, "tasks"));
    expect(all.size).toBe(2);

    // Undo: reopen and remove the generated occurrence.
    await undoChange(db, UID, plan!, done, next);
    expect((await load(id)).status).toBe("not_started");
    expect((await getDocs(collection(db, "users", UID, "tasks"))).size).toBe(1);
  });

  it("deletes with an audit record", async () => {
    const id = await createTask(db, UID, { title: "Temp" }, { timeZone: TZ });
    await deleteTask(db, UID, await load(id));
    expect((await getDoc(doc(db, "users", UID, "tasks", id))).exists()).toBe(false);
    expect((await events()).map((e) => e.type)).toEqual(["created", "deleted"]);
  });
});
