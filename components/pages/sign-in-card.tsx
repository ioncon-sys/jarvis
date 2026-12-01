"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { describeAuthError, useAuth } from "@/lib/auth/auth-context";
import { APP_NAME } from "@/lib/brand";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function SignInCard() {
  const { user, loading, signInWithGoogle, signInAsTestUser } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) router.replace("/today");
  }, [loading, user, router]);

  const attempt = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      // Also printed in the `npm run dev` Terminal window (Next.js forwards browser logs).
      console.error("[atlas] sign-in failed:", (e as { code?: string })?.code, (e as Error)?.message);
      setError(describeAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-accent text-base font-bold text-accent-fg">{APP_NAME[0]}</span>
          <div>
            <h1 className="text-lg font-semibold leading-tight">{APP_NAME}</h1>
            <p className="text-sm text-muted">Your personal executive assistant</p>
          </div>
        </div>
        <Button variant="secondary" className="w-full justify-center" disabled={busy || loading} onClick={() => attempt(signInWithGoogle)}>
          <GoogleMark /> Continue with Google
        </Button>
        {signInAsTestUser && (
          <Button variant="ghost" className="mt-2 w-full justify-center text-muted" disabled={busy} onClick={() => attempt(signInAsTestUser)}>
            Sign in as local test user (emulator)
          </Button>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error}
          </p>
        )}
        <p className="mt-6 text-xs text-muted">Private, single-user app. Only you can see your data.</p>
      </div>
    </main>
  );
}
