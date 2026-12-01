import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc, type Firestore } from "firebase/firestore";
import { DEFAULT_ASSISTANT_NAME, DEFAULT_TIMEZONE } from "@/lib/brand";
import { isValidTimeZone } from "@/lib/dates";

export type Theme = "system" | "light" | "dark";

export interface Preferences {
  assistantName: string;
  assistantPersonality: string;
  theme: Theme;
  voiceEnabled: boolean;
  memoryEnabled: boolean;
  pushEnabled: boolean;
  morningBriefing: { enabled: boolean; time: string };
  eveningReview: { enabled: boolean; time: string };
  deadlineReminders: boolean;
  overdueAlerts: boolean;
  recommendationAlerts: boolean;
  quietHours: { start: string; end: string } | null;
}

export interface Profile {
  displayName: string | null;
  timezone: string;
  locale: string;
  preferences: Preferences;
}

export const DEFAULT_PREFERENCES: Preferences = {
  assistantName: DEFAULT_ASSISTANT_NAME,
  assistantPersonality: "executive",
  theme: "system",
  voiceEnabled: true,
  memoryEnabled: true,
  pushEnabled: false,
  morningBriefing: { enabled: true, time: "07:30" },
  eveningReview: { enabled: true, time: "20:30" },
  deadlineReminders: true,
  overdueAlerts: true,
  recommendationAlerts: false,
  quietHours: { start: "22:00", end: "07:00" },
};

function normalise(data: Record<string, unknown> | undefined): Profile {
  const prefs = (data?.preferences ?? {}) as Partial<Preferences>;
  return {
    displayName: typeof data?.displayName === "string" ? data.displayName : null,
    timezone: typeof data?.timezone === "string" && isValidTimeZone(data.timezone) ? data.timezone : DEFAULT_TIMEZONE,
    locale: typeof data?.locale === "string" ? data.locale : "en-CA",
    preferences: { ...DEFAULT_PREFERENCES, ...prefs },
  };
}

function browserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && isValidTimeZone(tz) ? tz : DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

const inflight = new Map<string, Promise<void>>();

/**
 * Create /users/{uid} on first sign-in. Safe to call on every sign-in and concurrently
 * (React dev mode runs effects twice; two tabs may sign in at once): calls are
 * de-duplicated, and losing a creation race to another writer counts as success.
 */
export function ensureProfile(db: Firestore, uid: string, displayName: string | null): Promise<void> {
  const existing = inflight.get(uid);
  if (existing) return existing;
  const run = createProfileIfMissing(db, uid, displayName).finally(() => inflight.delete(uid));
  inflight.set(uid, run);
  return run;
}

async function createProfileIfMissing(db: Firestore, uid: string, displayName: string | null): Promise<void> {
  const ref = doc(db, "users", uid);
  if ((await getDoc(ref)).exists()) return;
  const locale = typeof navigator !== "undefined" ? navigator.language.slice(0, 20) : "en-CA";
  try {
    await setDoc(ref, {
      displayName: displayName?.slice(0, 100) ?? null,
      timezone: browserTimeZone(),
      locale: locale.length >= 2 ? locale : "en-CA",
      preferences: DEFAULT_PREFERENCES,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Another device/tab created it first: the rules reject our write as an update that
    // would reset createdAt. That's fine as long as the profile now exists.
    if ((await getDoc(ref)).exists()) return;
    throw error;
  }
}

export function subscribeProfile(db: Firestore, uid: string, onData: (p: Profile, exists: boolean) => void, onError: (e: Error) => void) {
  return onSnapshot(doc(db, "users", uid), (snap) => onData(normalise(snap.data()), snap.exists()), onError);
}

export async function updateProfile(
  db: Firestore,
  uid: string,
  change: Partial<Pick<Profile, "displayName" | "timezone" | "locale">> & { preferences?: Partial<Preferences> },
  current: Profile,
): Promise<void> {
  if (change.timezone && !isValidTimeZone(change.timezone)) throw new Error("Unknown timezone.");
  const { preferences, ...rest } = change;
  await updateDoc(doc(db, "users", uid), {
    ...rest,
    ...(preferences ? { preferences: { ...current.preferences, ...preferences } } : {}),
    updatedAt: serverTimestamp(),
  });
}
