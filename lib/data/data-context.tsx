"use client";

// One set of live Firestore subscriptions for the whole signed-in app, shared through
// context so every screen sees the same data and nothing is fetched twice.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { db } from "@/lib/firebase/client";
import { todayIn, type LocalDate } from "@/lib/dates";
import type { Task } from "@/lib/tasks/model";
import { DEFAULT_PREFERENCES, ensureProfile, subscribeProfile, type Profile } from "@/services/profile-service";
import { subscribeCompletedSince, subscribeOpenTasks } from "@/services/task-service";
import { DEFAULT_TIMEZONE } from "@/lib/brand";

interface DataState {
  uid: string;
  profile: Profile;
  profileReady: boolean;
  today: LocalDate;
  openTasks: Task[];
  completedToday: Task[];
  tasksReady: boolean;
  /** Local writes not yet confirmed by the server (e.g. while offline). */
  pendingWrites: boolean;
  error: string | null;
  /** Latest known state of a task, read at call time (safe in delayed callbacks such as undo). */
  findTask: (id: string) => Task | undefined;
}

const DataContext = createContext<DataState | null>(null);

const FALLBACK_PROFILE: Profile = {
  displayName: null,
  timezone: DEFAULT_TIMEZONE,
  locale: "en-CA",
  preferences: DEFAULT_PREFERENCES,
};

function describeFirestoreError(e: Error, source: string): string {
  console.error(`[atlas] ${source} failed:`, e.message);
  const code = (e as { code?: string }).code;
  if (code === "permission-denied")
    return "Firestore refused access. Make sure the Atlas security rules are published (Firestore → Rules).";
  if (code === "failed-precondition") return `Firestore needs an index for this view: ${e.message}`;
  return `Couldn't load your data: ${e.message}`;
}

export function DataProvider({ uid, displayName, children }: { uid: string; displayName: string | null; children: ReactNode }) {
  const [profile, setProfile] = useState<Profile>(FALLBACK_PROFILE);
  const [profileReady, setProfileReady] = useState(false);
  const [openTasks, setOpenTasks] = useState<Task[]>([]);
  const [completedToday, setCompletedToday] = useState<Task[]>([]);
  const [tasksReady, setTasksReady] = useState(false);
  const [pendingWrites, setPendingWrites] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState(() => todayIn(DEFAULT_TIMEZONE));

  useEffect(() => {
    let cancelled = false;
    // Right after sign-in/out Firestore can briefly still hold the previous credentials,
    // so a first attempt may be refused. Retry a few times before reporting a problem.
    (async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          await ensureProfile(db, uid, displayName);
          return;
        } catch (e) {
          if (cancelled) return;
          const denied = (e as { code?: string }).code === "permission-denied";
          if (!denied || attempt >= 3) {
            setError(describeFirestoreError(e as Error, "profile setup"));
            return;
          }
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          if (cancelled) return;
        }
      }
    })();
    const unsubscribe = subscribeProfile(
      db,
      uid,
      (p, exists) => {
        setProfile(p);
        if (exists) setProfileReady(true);
      },
      (e) => setError(describeFirestoreError(e, "profile listener")),
    );
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [uid, displayName]);

  // Keep "today" correct across midnight and timezone changes.
  useEffect(() => {
    const tick = () => setToday(todayIn(profile.timezone));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [profile.timezone]);

  useEffect(
    () =>
      subscribeOpenTasks(
        db,
        uid,
        (tasks, pending) => {
          setOpenTasks(tasks);
          setPendingWrites(pending);
          setTasksReady(true);
        },
        (e) => setError(describeFirestoreError(e, "open tasks listener")),
      ),
    [uid],
  );

  useEffect(
    () => subscribeCompletedSince(db, uid, today, profile.timezone, setCompletedToday, (e) =>
        setError(describeFirestoreError(e, "completed-today listener")),
      ),
    [uid, today, profile.timezone],
  );

  const latest = useRef({ openTasks, completedToday });
  useEffect(() => {
    latest.current = { openTasks, completedToday };
  }, [openTasks, completedToday]);
  const findTask = useCallback(
    (id: string) =>
      latest.current.openTasks.find((t) => t.id === id) ?? latest.current.completedToday.find((t) => t.id === id),
    [],
  );

  const value = useMemo<DataState>(
    () => ({ uid, profile, profileReady, today, openTasks, completedToday, tasksReady, pendingWrites, error, findTask }),
    [uid, profile, profileReady, today, openTasks, completedToday, tasksReady, pendingWrites, error, findTask],
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataState {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside <DataProvider>");
  return ctx;
}
