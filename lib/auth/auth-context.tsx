"use client";

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { auth, usingEmulators } from "@/lib/firebase/client";

interface AuthState {
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  /** Emulator-only: sign in as a fixed local test user. */
  signInAsTestUser?: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u);
        setLoading(false);
      }),
    [],
  );

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code = (error as { code?: string }).code;
      // Some mobile browsers block popups; fall back to a full-page redirect.
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        await signInWithRedirect(auth, provider);
        return;
      }
      throw error;
    }
  }, []);

  const signInAsTestUser = useCallback(async () => {
    const token = JSON.stringify({ sub: "local-test-user", email: "test@example.com", email_verified: true, name: "Test User" });
    await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  }, []);

  const signOut = useCallback(() => firebaseSignOut(auth), []);

  const value = useMemo<AuthState>(
    () => ({ user, loading, signInWithGoogle, signOut, ...(usingEmulators ? { signInAsTestUser } : {}) }),
    [user, loading, signInWithGoogle, signOut, signInAsTestUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export function describeAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "Sign-in was cancelled.";
  if (code === "auth/unauthorized-domain")
    return "This web address isn't authorised for sign-in. Add it in Firebase → Authentication → Settings → Authorised domains.";
  if (code === "auth/operation-not-allowed") return "Google sign-in isn't enabled for this Firebase project.";
  if (code === "auth/admin-restricted-operation") return "New accounts are disabled for this app.";
  if (code === "auth/network-request-failed") return "No connection. Check your network and try again.";
  if (code === "auth/web-storage-unsupported" || code === "auth/internal-error")
    return `Your browser blocked the storage Google sign-in needs (${code}). See README → “Sign-in on Safari / iPhone”.`;
  if (code === "auth/invalid-api-key" || code === "auth/api-key-not-valid.-please-pass-a-valid-api-key.")
    return `The Firebase API key in .env.local isn't valid (${code}).`;
  // Always show the code so problems can be diagnosed.
  return `Sign-in failed${code ? ` (${code})` : ""}. Please try again.`;
}
