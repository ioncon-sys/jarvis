"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { QuickCaptureProvider } from "@/components/tasks/quick-capture";
import { TaskEditorProvider } from "@/components/tasks/task-editor";
import { useAuth } from "@/lib/auth/auth-context";
import { DataProvider, useData } from "@/lib/data/data-context";
import { AppShell } from "./app-shell";
import { ThemeSync } from "./theme";

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="Loading">
      <div className="size-8 animate-spin rounded-full border-2 border-border border-t-accent" />
    </div>
  );
}

function WithProfile({ children }: { children: ReactNode }) {
  const { profile } = useData();
  return (
    <>
      <ThemeSync theme={profile.preferences.theme} />
      <TaskEditorProvider>
        <QuickCaptureProvider>
          <AppShell>{children}</AppShell>
        </QuickCaptureProvider>
      </TaskEditorProvider>
    </>
  );
}

/** Guards the dashboard: waits for Firebase Auth, redirects signed-out visitors. */
export function SignedInApp({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/sign-in");
  }, [loading, user, router]);

  if (loading || !user) return <Splash />;
  return (
    <DataProvider uid={user.uid} displayName={user.displayName}>
      <WithProfile>{children}</WithProfile>
    </DataProvider>
  );
}
