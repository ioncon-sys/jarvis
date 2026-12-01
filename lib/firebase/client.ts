// Firebase client SDK — browser-side entry point for Auth and Firestore.
//
// The web config below is NOT secret: Firebase identifies the project with it and
// enforces access with Security Rules (firestore.rules) and Auth. Server-only
// credentials (service accounts) must never be imported here.
//
// Next.js inlines NEXT_PUBLIC_* values at build time only when they are referenced
// literally (process.env.NEXT_PUBLIC_X), so each one is spelled out.

import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

/** Local development/testing against the Firebase Emulator Suite (never in production). */
export const usingEmulators = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";

/**
 * When enabled, sign-in helper pages are served from the app's own host via the
 * /__/auth rewrite in next.config.ts, so browsers that block third-party storage
 * (Safari, iOS) can complete Google sign-in. Requires the app's
 * https://<host>/__/auth/handler to be an authorised redirect URI on the Google OAuth
 * client (see README → "Sign-in on Safari / iPhone").
 */
const useAuthProxy = process.env.NEXT_PUBLIC_FIREBASE_AUTH_PROXY === "true" && !usingEmulators;

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:
    useAuthProxy && typeof window !== "undefined" ? window.location.host : process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const missing = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);
if (missing.length > 0) {
  throw new Error(
    `Firebase config is incomplete (missing: ${missing.join(", ")}). ` +
      "Copy .env.example to .env.local and fill in the NEXT_PUBLIC_FIREBASE_* values.",
  );
}

// Reuse the existing app across hot reloads and server/client module instances.
const isFreshApp = getApps().length === 0;
export const app: FirebaseApp = isFreshApp ? initializeApp(firebaseConfig) : getApp();

export const auth: Auth = getAuth(app);

function createFirestore(): Firestore {
  try {
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      // Browser: IndexedDB cache shared across tabs, giving offline reads/writes that
      // sync on reconnect (ADR-015). Server rendering has no IndexedDB: use memory.
      localCache:
        typeof window === "undefined"
          ? memoryLocalCache()
          : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    // initializeFirestore may only run once per app; after a hot reload, reuse it.
    return getFirestore(app);
  }
}

export const db: Firestore = createFirestore();

if (usingEmulators && isFreshApp) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
