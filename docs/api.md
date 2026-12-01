# API

## Phase 1: no custom API

The dashboard reads and writes Firestore directly through the Firebase client SDK,
guarded by `firestore.rules` (ADR-014). Business logic sits in `services/*`, which:
- validates input with Zod (`lib/validation`);
- performs writes in batches (recurrence completion, rescheduling with postponement
  counting);
- exposes realtime subscriptions (`onSnapshot`) for Today, Inbox, Projects and the
  other views.

| Service | Operations |
|---|---|
| taskService | create, update, complete, reopen, reschedule, archive, delete, addDependency, removeDependency, undo (from the latest `taskEvents`), subscribe(view) |
| projectService | create, update, archive, delete, subscribe, progress |
| goalService | create, update, checkIn, archive, subscribe |
| habitService | create, update, log, unlog, subscribe, streaks |
| profileService | get/update profile and preferences, export |

Account deletion also runs in the browser (`profileService.deleteAllData`): it
requires a recent sign-in, then deletes every subcollection in batches, the profile
doc, and the Auth user. There are no Cloud Functions (free Spark plan, ADR-022).

## Route handlers (Phase 2+)
Every handler: requires `Authorization: Bearer <Firebase ID token>`, verifies it with
the Admin SDK, checks `Origin` on mutations, validates with Zod, calls services in
`forUser(uid)` scope, and returns `{ data }` or `{ error: { code, message, fields? } }`.
Mutations accept `Idempotency-Key`.

| Phase | Endpoints |
|---|---|
| 2 | `POST /api/assistant/chat` (streaming), `POST /api/assistant/briefing`; spec REST surface `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/:id`, `/api/projects`, `/api/goals`, `/api/habits` (thin wrappers over services, for AI tools and external clients) |
| 3 | `POST /api/assistant/voice-session` (ephemeral Realtime credential), `POST /api/assistant/tools` |
| 4 | `POST /api/notifications/subscribe` (FCM token), `PATCH /api/notifications/preferences`, `POST /api/jobs/tick` (called by the free scheduler with a secret) |
| 5 | `GET /api/calendar/events`, `POST /api/calendar/sync` (if the companion doesn't use the Firebase SDK directly) |
