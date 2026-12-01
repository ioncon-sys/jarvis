// Security Rules tests — run against the Firestore emulator:
//   npm run test:rules
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

const ALICE = "alice";
const BOB = "bob";

const task = (overrides: Record<string, unknown> = {}) => ({
  title: "Renew passport",
  status: "not_started",
  priority: "high",
  source: "manual",
  postponeCount: 0,
  dueDate: "2026-12-11",
  scheduledDate: "2026-12-09",
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...overrides,
});

const project = (overrides: Record<string, unknown> = {}) => ({
  name: "Financial organisation",
  status: "active",
  priority: "medium",
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...overrides,
});

const asUser = (uid: string) => env.authenticatedContext(uid).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-atlas",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  // Seed Alice's existing data bypassing rules.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users", ALICE, "projects", "p1"), project());
    await setDoc(doc(db, "users", ALICE, "tasks", "t1"), task());
  });
});

describe("ownership", () => {
  it("lets a user read and write their own tasks", async () => {
    const db = asUser(ALICE);
    await assertSucceeds(getDoc(doc(db, "users", ALICE, "tasks", "t1")));
    await assertSucceeds(setDoc(doc(db, "users", ALICE, "tasks", "t2"), task()));
  });

  it("blocks reading another user's data", async () => {
    const db = asUser(BOB);
    await assertFails(getDoc(doc(db, "users", ALICE, "tasks", "t1")));
    await assertFails(getDocs(collection(db, "users", ALICE, "tasks")));
    await assertFails(getDoc(doc(db, "users", ALICE)));
  });

  it("blocks writing into another user's subtree", async () => {
    const db = asUser(BOB);
    await assertFails(setDoc(doc(db, "users", ALICE, "tasks", "evil"), task()));
    await assertFails(updateDoc(doc(db, "users", ALICE, "tasks", "t1"), { title: "hacked", updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(db, "users", ALICE, "tasks", "t1")));
  });

  it("denies unauthenticated access", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "users", ALICE, "tasks", "t1")));
    await assertFails(setDoc(doc(db, "users", ALICE, "tasks", "x"), task()));
  });

  it("lets a user create and update their own profile, but not someone else's", async () => {
    const profile = {
      displayName: "Alice",
      timezone: "America/Vancouver",
      locale: "en-CA",
      preferences: { assistantName: "Atlas", theme: "system", quietHours: { start: "22:00", end: "07:00" } },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await assertFails(setDoc(doc(asUser(BOB), "users", ALICE), profile));
    await assertSucceeds(setDoc(doc(asUser(ALICE), "users", ALICE), profile));
    await assertSucceeds(updateDoc(doc(asUser(ALICE), "users", ALICE), { timezone: "Europe/London", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(asUser(ALICE), "users", ALICE), { isAdmin: true, updatedAt: serverTimestamp() }));
  });

  it("lets only the owner delete their profile doc", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", ALICE), { timezone: "America/Vancouver", locale: "en-CA" });
    });
    await assertFails(deleteDoc(doc(asUser(BOB), "users", ALICE)));
    await assertSucceeds(deleteDoc(doc(asUser(ALICE), "users", ALICE)));
  });

  it("denies anything outside /users", async () => {
    await assertFails(setDoc(doc(asUser(ALICE), "global", "x"), { a: 1 }));
  });
});

describe("task validation", () => {
  const ref = () => doc(asUser(ALICE), "users", ALICE, "tasks", "new");

  it("rejects unknown fields, bad enums and bad dates", async () => {
    await assertFails(setDoc(ref(), task({ isAdmin: true })));
    await assertFails(setDoc(ref(), task({ status: "done" })));
    await assertFails(setDoc(ref(), task({ priority: "urgent" })));
    await assertFails(setDoc(ref(), task({ dueDate: "11/12/2026" })));
    await assertFails(setDoc(ref(), task({ title: "" })));
  });

  it("requires a date when a time is given", async () => {
    await assertFails(setDoc(ref(), task({ dueDate: null, dueTime: "09:00" })));
    await assertSucceeds(setDoc(ref(), task({ dueTime: "09:00" })));
  });

  it("requires server timestamps", async () => {
    await assertFails(setDoc(ref(), task({ createdAt: Timestamp.fromDate(new Date("2020-01-01")) })));
  });

  it("keeps completedAt consistent with status", async () => {
    await assertFails(setDoc(ref(), task({ status: "completed" })));
    await assertSucceeds(setDoc(ref(), task({ status: "completed", completedAt: serverTimestamp() })));
    await assertFails(setDoc(doc(asUser(ALICE), "users", ALICE, "tasks", "n2"), task({ completedAt: serverTimestamp() })));
  });

  it("only allows references to the user's own existing projects", async () => {
    await assertSucceeds(setDoc(ref(), task({ projectId: "p1" })));
    await assertFails(setDoc(ref(), task({ projectId: "does-not-exist" })));
    // Bob cannot point at Alice's project id from his own subtree.
    await assertFails(setDoc(doc(asUser(BOB), "users", BOB, "tasks", "b1"), task({ projectId: "p1" })));
  });

  it("must not start with a postpone count", async () => {
    await assertFails(setDoc(ref(), task({ postponeCount: 3 })));
  });
});

describe("postponement tracking", () => {
  const t1 = () => doc(asUser(ALICE), "users", ALICE, "tasks", "t1");

  it("requires postponeCount +1 when a date moves later", async () => {
    await assertFails(updateDoc(t1(), { scheduledDate: "2026-12-10", updatedAt: serverTimestamp() }));
    await assertSucceeds(
      updateDoc(t1(), { scheduledDate: "2026-12-10", postponeCount: 1, updatedAt: serverTimestamp() }),
    );
  });

  it("does not allow the count to change otherwise", async () => {
    await assertFails(updateDoc(t1(), { title: "x", postponeCount: 5, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(t1(), { scheduledDate: "2026-12-08", updatedAt: serverTimestamp() }));
  });

  it("protects createdAt", async () => {
    await assertFails(updateDoc(t1(), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  });
});

describe("audit log", () => {
  const event = (overrides: Record<string, unknown> = {}) => ({
    taskId: "t1",
    type: "updated",
    actor: "user",
    changes: { title: { old: "Renew passport", new: "Renew passport + visa" } },
    createdAt: serverTimestamp(),
    ...overrides,
  });

  it("accepts an event written in the same batch as the task change", async () => {
    const db = asUser(ALICE);
    const batch = writeBatch(db);
    batch.update(doc(db, "users", ALICE, "tasks", "t1"), { title: "Renew passport + visa", updatedAt: serverTimestamp() });
    batch.set(doc(collection(db, "users", ALICE, "taskEvents")), event());
    await assertSucceeds(batch.commit());
    await assertSucceeds(getDocs(collection(db, "users", ALICE, "taskEvents")));
  });

  it("accepts a delete event only when the task is deleted in the same batch", async () => {
    const db = asUser(ALICE);
    await assertFails(addDoc(collection(db, "users", ALICE, "taskEvents"), event({ type: "deleted" })));
    const batch = writeBatch(db);
    batch.delete(doc(db, "users", ALICE, "tasks", "t1"));
    batch.set(doc(collection(db, "users", ALICE, "taskEvents")), event({ type: "deleted", changes: {} }));
    await assertSucceeds(batch.commit());
  });

  it("rejects stand-alone, forged or edited events", async () => {
    const db = asUser(ALICE);
    const events = collection(db, "users", ALICE, "taskEvents");
    await assertFails(addDoc(events, event())); // no matching task write
    await assertFails(addDoc(events, event({ actor: "assistant" })));
    await assertFails(addDoc(events, event({ type: "hacked" })));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", ALICE, "taskEvents", "e1"), { taskId: "t1", type: "created" });
    });
    await assertFails(updateDoc(doc(events, "e1"), { type: "deleted" }));
    await assertFails(deleteDoc(doc(events, "e1")));
  });
});

describe("other collections", () => {
  it("validates projects, goals, milestones and habits", async () => {
    const db = asUser(ALICE);
    const base = (c: string, id: string) => doc(db, "users", ALICE, c, id);
    await assertSucceeds(setDoc(base("projects", "p2"), project({ startDate: "2026-12-01", targetDate: "2026-12-31" })));
    await assertFails(setDoc(base("projects", "p3"), project({ startDate: "2026-12-31", targetDate: "2026-12-01" })));
    await assertSucceeds(
      setDoc(base("goals", "g1"), {
        name: "Save emergency fund", horizon: "medium", status: "active",
        metricUnit: "CAD", metricTarget: 10000, metricCurrent: 2500,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }),
    );
    const ms = { title: "Budget drafted", createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(base("milestones", "m1"), { ...ms, projectId: "p1" }));
    await assertFails(setDoc(base("milestones", "m2"), ms)); // needs a project or goal
    await assertFails(setDoc(base("milestones", "m3"), { ...ms, projectId: "p1", goalId: "g1" })); // not both
    const habit = { name: "Exercise", period: "week", targetPerPeriod: 3, active: true,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(base("habits", "h1"), { ...habit, preferredWeekdays: [1, 3, 5] }));
    await assertFails(setDoc(base("habits", "h2"), { ...habit, preferredWeekdays: [8] }));
  });
});
