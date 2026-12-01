# Architecture Decision Record

Status values: **Accepted** (in effect), **Proposed** (awaiting owner approval),
**Deferred** (decided in the phase noted), **Superseded**.

---

## ADR-001 — Modular monolith: Next.js + Firebase
**Status:** Accepted (owner decision, 2026-12-01; replaces Supabase). One Next.js app,
with Firebase Auth, Cloud Firestore and Cloud Messaging, all on the free **Spark**
plan (ADR-022). No microservices and no Cloud Functions.

## ADR-002 — Repository layout at repo root
**Status:** Accepted. This repository (`jarvis`) is the project root. Additions to the
mandated layout: `lib/firebase/`, `lib/dates/`,
`firestore.rules`, `firebase.json`, `tests/rules/`, and `apple-companion/` (Phase 5).
The Firebase setup snippet suggested `src/firebase.js` (Vite style). We use
`lib/firebase/client.ts` with `NEXT_PUBLIC_*` variables to fit the Next.js layout.

## ADR-003 — Firebase Auth, single owner, sign-up disabled
**Status:** Proposed.
- Sign-in method: **Sign in with Apple** (fits the Apple ecosystem) or **Google**, plus
  an email-link fallback. Owner to choose.
- After the owner account exists, turn off "Enable create (sign-up)" in
  Authentication → Settings → User actions. Rules already confine every user to their
  own subtree, so a stray account would see nothing.
- MFA (TOTP/SMS) requires upgrading Auth to Identity Platform (free at this scale).
  Recommended for production.
- Server calls send the Firebase ID token (`Authorization: Bearer`), verified with the
  Admin SDK. Phase 1 needs no server session cookies because the dashboard talks to
  Firestore directly.

## ADR-004 — Data model: everything under `/users/{uid}`
**Status:** Accepted. The profile and preferences live in one doc, `/users/{uid}`
(`preferences` map). The spec's `user_preferences` and `notification_preferences`
merge into it. Owned entities are subcollections: `tasks`, `projects`, `goals`,
`goalCheckins`, `milestones`, `habits`, `habitLogs`, `taskEvents`. Ownership is
structural (the path), so rules are simple and impossible to forget.

## ADR-005 — Floating local dates for task due/scheduled; instants for events
**Status:** Proposed. **Deviation from the spec** (`due_at`/`scheduled_at`). Tasks
store `dueDate` as `'YYYY-MM-DD'` plus an optional `dueTime` `'HH:MM'` (scheduled
works the same way), interpreted in the profile timezone. "Due Friday" stays Friday
through DST changes and travel, and ISO strings sort and compare correctly in queries
and rules. Calendar events, notifications and audit records use Firestore Timestamps
because they are real instants.

## ADR-006 — Single preferences location
**Status:** Accepted (see ADR-004).

## ADR-007 — Recurrence: RRULE in the app, idempotent occurrence ids
**Status:** Proposed. `recurrenceRule` (RFC 5545) is expanded with the `rrule` library
in the user's timezone. Each occurrence is its own task with a shared
`recurrenceSeriesId`. Completing one uses a batched write that marks it complete and
creates the next occurrence at the deterministic id `{seriesId}_{YYYY-MM-DD}`. A
double tap, a retry or a duplicate AI call writes the same document, so it can't
create a duplicate. Batches (unlike transactions) work offline.

## ADR-008 — Habits use "N per period", not RRULE
**Status:** Proposed. **Deviation from the spec.** "3× per week, any day" can't be
written as an RRULE. Fields: `period` (day/week/month), `targetPerPeriod`, and optional
`preferredWeekdays`.

## ADR-009 — Additional entities beyond the spec schema
**Status:** Proposed. Task `dependsOn` (§4.6), `milestones` (§3.2D/§5.2),
`goalCheckins` + numeric goal metrics (§5.2), the `taskEvents` audit log (§11.5, undo
§13.2, postponement detection §6.3), and `postponeCount`/`lastPostponedAt` on tasks.

## ADR-010 — Integrity enforcement split between rules and services
**Status:** Accepted.
- **Security Rules** (enforced for every client): ownership; allowed fields; enums;
  string lengths; date/time formats; time requires date; `completedAt` ⇔ completed;
  server timestamps; immutable `createdAt`; `postponeCount` increments exactly when a
  date moves later; project/goal/milestone/habit references must exist in the same
  user's subtree; milestone belongs to exactly one parent; audit log read-only.
- **Services** (rules can't express these): dependency-cycle detection, `dependsOn`
  target existence, recurrence calculation, duplicate detection for AI capture.
- **Services, in the same batch as the change:** the `taskEvents` audit entry (the rules
  verify it matches a real task write in that batch), and unsetting references when a
  project or goal is deleted.

## ADR-011 — Server access via a uid-scoped Admin SDK wrapper
**Status:** Accepted. The Admin SDK bypasses rules, so `lib/firebase/admin.ts` exposes
only `forUser(uid)`, which returns collection references under `/users/{uid}`. The uid
always comes from a verified ID token or, for scheduled jobs, from iterating owners.
Writes from the server stamp `source: 'assistant' | 'voice' | 'system'`.

## ADR-012 — Scheduling (Phase 4)
**Status:** Deferred. Scheduled Cloud Functions need the paid Blaze plan, so they are
out (ADR-022). Free option: a free external scheduler (for example cron-job.org) calls a
secret-protected `/api/jobs/tick` route on the free host every 5 minutes. Runs are
idempotent, keyed by `{uid}_{jobType}_{localDate}` in a `jobRuns` collection, and
independent of the AI. Decide at the start of Phase 4.

## ADR-013 — Validation with Zod, shared by forms, services and AI tools
**Status:** Proposed. Zod schemas mirror `firestore.rules`. When the two disagree, the
rules win, and the rules tests catch the drift.

## ADR-014 — Data access: client SDK + `onSnapshot`; REST routes where a server is needed
**Status:** Proposed. **Deviation from the spec's REST surface for Phase 1.** The
dashboard reads with realtime `onSnapshot` listeners and writes through services with
the client SDK. `/api/*` routes are added when there is a server-side caller: AI chat
and tools (Phase 2), voice sessions (3), the notification job (4) and the Apple
companion (5, which may also use the Firebase Swift SDK directly). The spec's
`/api/tasks` endpoints then wrap the same services.

## ADR-015 — Offline support
**Status:** Accepted. Firestore's persistent multi-tab IndexedDB cache is enabled. Reads
and writes work offline and sync on reconnect, which meets the spec's offline test
item in Phase 1. The UI shows pending-write state through `hasPendingWrites`. Conflicts
resolve last-write-wins per field. That is acceptable for a single user.

## ADR-016 — Apple Calendar path
**Status:** Deferred (Phase 5). The companion can use the Firebase Apple SDK (same Auth
account, rules-guarded Firestore) and write `calendarEvents` directly, so it needs no
custom sync API. iOS background limits mean a macOS companion (login item) syncs more
reliably. Alternative: iCloud CalDAV with an app-specific password. Owner to decide.

## ADR-017 — AI memory storage
**Status:** Deferred (Phase 2). A `memories` subcollection with category, source,
confidence and expiry, using Firestore vector search (`findNearest`) on embeddings for
retrieval. Memories can be viewed, edited and deleted in Settings.

## ADR-018 — Text search
**Status:** Accepted. Firestore has no full-text search. A single user's open tasks fit
comfortably in memory, so search filters client-side over the cached collection, and
the AI `search_tasks` tool filters on the server. Revisit if the data grows.

## ADR-020 — Hosting: free tier only
**Status:** Proposed. The owner rejected paid hosting (Firebase App Hosting needs Blaze).
- **Now:** run locally (`npm run dev`) on the owner's computer.
- **Recommended for phone access:** **Vercel Hobby**. It is free for personal use and
  runs the full Next.js app, including the server routes that Phase 2 needs to keep the
  OpenAI key out of the browser.
- **Alternative:** Firebase Hosting (free on Spark) with a static export. It works for
  Phase 1 because the browser talks to Firestore directly, but it has no server, so
  Phase 2 would still need a free server host.

## ADR-021 — Cloud Firestore, not Realtime Database
**Status:** Accepted. Firebase has two databases. Atlas uses **Cloud Firestore**
(queries, composite indexes, richer Security Rules, offline cache, vector search for
AI memory). The Realtime Database is not used; if one was created it should be deleted
or locked down (`{".read": false, ".write": false}`).

## ADR-022 — Free Spark plan: no Cloud Functions
**Status:** Accepted (owner decision, 2026-12-01). The owner does not want to pay for
Firebase. On Spark: Auth, Firestore (50k reads / 20k writes per day free), Cloud
Messaging and Firebase Hosting are available; Cloud Functions, App Hosting, point-in-time
recovery and scheduled backups are not. Consequences:
- The audit log is written by the client in the same batch as the change, verified by
  the rules (ADR-010).
- "Delete all my data" runs in the browser: delete the subcollections, the profile doc,
  then the Auth user (needs a recent sign-in).
- Backups: the JSON export in Settings (manual), with an optional reminder.
- Server work (AI in Phase 2, jobs in Phase 4) runs on the free host's routes.
- AI features use OpenAI's API, which is billed per use regardless of the Firebase
  plan.

## ADR-023 — UI primitives written in-repo (shadcn/ui conventions)
**Status:** Accepted. The shadcn/ui registry (`ui.shadcn.com`) is unreachable from the
build environment, so the few primitives needed (Button, Input/Select/Textarea, Dialog
on native `<dialog>`, Menu) live in `components/ui/` and follow shadcn conventions
(`cn()` helper, CSS-variable tokens, Tailwind). They can be swapped for generated shadcn
components later without touching screens.

## ADR-024 — Signed-in area renders client-side
**Status:** Accepted. Firebase Auth resolves in the browser and there is no server
session, so `app/(dashboard)` waits for auth before rendering and opts out of Next.js
instant-navigation validation (`export const instant = false`). The static shell still
loads instantly. If server rendering of personal data is ever needed, add Firebase
session cookies verified on the server.

## ADR-025 — Time zones follow the platform tz database
**Status:** Accepted. All local-date logic uses `Intl` / `@date-fns/tz` with IANA names.
The current tz database (2026e) has British Columbia on UTC−7 year-round from March
2026. Tests assert this so a regression to hard-coded offsets would be caught.

## ADR-026 — Same-origin auth helper for Safari / iOS
**Status:** Accepted. Google sign-in via `signInWithPopup` loads a helper page from
`authDomain` (`*.firebaseapp.com`). Safari (and Chrome with third-party storage
blocked) partitions that page's storage, breaking sign-in ("The requested action is
invalid", `DB_TIMEOUT`). Fix, per Firebase's guidance for third-party-storage-blocking
browsers: `next.config.ts` rewrites `/__/auth/*` and `/__/firebase/*` to the Firebase
auth domain, and with `NEXT_PUBLIC_FIREBASE_AUTH_PROXY=true` the client uses the app's
own host as `authDomain`. Each host the app runs on must have
`https://<host>/__/auth/handler` (or `http://localhost:3000/...` locally) added as an
authorised redirect URI on the project's Google OAuth web client. Required for iPhone.

## ADR-019 — Push notifications via Firebase Cloud Messaging
**Status:** Proposed (Phase 4). FCM web push with a service worker replaces raw
VAPID/web-push. iOS still requires the PWA to be installed to the Home Screen (iOS
16.4+). The briefing is always available in the dashboard as a fallback.

---

## Superseded
- *Supabase Postgres, RLS, SQL migrations, pg_cron (original ADR-001/004/010/011/012).*
  Replaced by the owner's switch to Firebase on 2026-12-01. The equivalent guarantees
  were moved into Security Rules and services (ADR-010).
- *Firebase App Hosting (original ADR-020).* Rejected because it requires the paid Blaze plan.
