import { readFileSync } from "node:fs";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, ensureProfile, updateProfile } from "@/services/profile-service";

let env: RulesTestEnvironment;
let db: Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-atlas-profile",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  db = env.authenticatedContext("owner").firestore() as unknown as Firestore;
});

describe("profile service against security rules", () => {
  it("creates the profile on first sign-in and is idempotent", async () => {
    await ensureProfile(db, "owner", "Test User");
    await ensureProfile(db, "owner", "Test User");
    const snap = await getDoc(doc(db, "users", "owner"));
    expect(snap.data()).toMatchObject({ displayName: "Test User", preferences: { assistantName: "Atlas" } });
  });

  it("survives concurrent first sign-ins (React dev double effects, two tabs)", async () => {
    const other = env.authenticatedContext("owner").firestore() as unknown as Firestore;
    await Promise.all([ensureProfile(db, "owner", "A"), ensureProfile(db, "owner", "A"), ensureProfile(other, "owner", "A")]);
    expect((await getDoc(doc(db, "users", "owner"))).exists()).toBe(true);
  });

  it("updates timezone and preferences", async () => {
    await ensureProfile(db, "owner", null);
    const current = { displayName: null, timezone: "America/Vancouver", locale: "en-CA", preferences: DEFAULT_PREFERENCES };
    await updateProfile(db, "owner", { timezone: "Europe/London", preferences: { theme: "dark" } }, current);
    const snap = await getDoc(doc(db, "users", "owner"));
    expect(snap.data()).toMatchObject({ timezone: "Europe/London", preferences: { theme: "dark", assistantName: "Atlas" } });
  });
});
