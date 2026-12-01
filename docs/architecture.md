# Architecture

Project Atlas is a single-user personal assistant built as a **modular monolith**:
one Next.js application (UI + API routes), **Firebase** for identity, data, realtime
sync, background jobs and push, OpenAI as a replaceable intelligence layer, and a
native Apple companion for calendar access.

```
 ┌──────────────── Clients ────────────────┐        ┌──── Apple companion (Phase 5) ────┐
 │ Desktop browser   iOS/Android PWA       │        │ Swift + EventKit                  │
 │ Next.js UI · Firebase JS SDK            │        │ Firebase Auth + Firestore (Swift) │
 │ (Auth, Firestore w/ offline cache, FCM) │        └───────────────┬───────────────────┘
 └───────┬───────────────┬─────────────────┘                        │
         │ Firestore SDK │ HTTPS + ID token                          │ Firestore SDK
         │ (rules-guarded)▼                                          │ (rules-guarded)
         │   ┌──────── Next.js (Vercel or Firebase App Hosting) ────┐│
         │   │ app/            pages, route handlers (Phase 2+)     ││
         │   │ services/       domain logic (shared)                ││
         │   │ lib/ai          provider interface + tool registry   ││
         │   │ lib/firebase    client SDK · admin SDK (server-only) ││
         │   └────────┬───────────────────────────┬─────────────────┘│
         ▼            ▼ Admin SDK (uid-scoped)    ▼                  ▼
 ┌──────────────────────── Firebase ──────────────────────────┐  ┌──── OpenAI ────┐
 │ Auth · Firestore (Security Rules) · Cloud Functions         │  │ Responses API  │
 │ (audit trigger, scheduled briefings) · Cloud Messaging (FCM)│  │ Realtime API   │
 └─────────────────────────────────────────────────────────────┘  └────────────────┘
```

## Layering rules

1. **Firestore is the source of truth.** Security Rules (`firestore.rules`) are the
   access-control boundary for every client: a user can only touch `/users/{uid}/**`
   for their own uid, and every write is shape-, enum- and reference-validated.
2. **Manual task management goes straight from the browser to Firestore** through the
   client SDK, guarded by rules. This gives realtime sync across devices and offline
   reads/writes without a server hop, and works when the AI or our API is down.
3. **Services are the single domain layer.** `services/*` hold the business rules
   (recurrence, postponement, dependency-cycle checks, priority logic). The UI calls
   them with the client SDK; AI tools and jobs call the same logic with the Admin SDK.
4. **The Admin SDK bypasses Security Rules**, so server code never takes a raw
   Firestore handle. It goes through a `forUser(uid)` scope that only builds paths
   under `/users/{uid}`, with the uid taken from a verified Firebase ID token.
   Service-account credentials exist only on the server.
5. **AI never touches the database directly.** It gets a fixed registry of typed tools
   (Zod schemas) that call services in the caller's uid scope. No raw queries, no
   arbitrary HTTP, no code execution.
6. **AI is optional at runtime.** Every screen and every mutation works without it.
7. **The AI provider sits behind an interface.** `lib/ai/provider.ts` defines `generate`,
   `streamChat` and `createVoiceSession`; the OpenAI adapter implements them.

## Module map

| Module | Responsibility | Phase |
|---|---|---|
| `lib/firebase/client.ts` | Client SDK init (Auth, Firestore + persistent cache) | 1 ✅ |
| `lib/firebase/admin.ts` | Admin SDK, token verification, `forUser(uid)` scope | 2 |
| `firestore.rules` | Access control + validation (tested in `tests/rules`) | 1 ✅ |
| `functions/` | Cloud Functions: task audit trigger, account deletion, scheduled jobs | 1 (audit), 4 (jobs) |
| `app/(auth)` | Sign-in | 1 |
| `app/(dashboard)/*` | Today, Inbox, Calendar, Projects, Goals, Habits, Assistant, Settings | 1 (Assistant 2) |
| `services/*` | Domain logic | 1+ |
| `lib/validation` | Zod schemas shared by forms, services, AI tools | 1 |
| `lib/dates` | Timezone/DST-safe local dates, RRULE expansion | 1 |
| `lib/ai` | Provider interface, tools, prompts, memory | 2–3 |
| `lib/notifications` | FCM tokens, delivery, logs | 4 |
| `lib/calendar` + `apple-companion/` | Calendar model, EventKit companion | 5 |

## Data flow examples

**Manual completion (Phase 1):** checkbox → `taskService.complete()` → one batched write:
mark complete and, for a recurring task, create the next occurrence with a
deterministic id (`{seriesId}_{date}`) so retries can't duplicate it → the local cache
updates instantly (works offline) → it syncs to Firestore, where the rules validate it
→ every open device gets the change through `onSnapshot` → a Cloud Function appends a
`taskEvents` audit entry.

**AI completion (Phase 2):** "I've finished my workout" → `POST /api/assistant/chat`
with an ID token → the server verifies the token → the model calls `search_tasks`, then
`complete_task` → the same service runs in `forUser(uid)` scope → the tool returns a
confirmed result → the assistant reports only what was confirmed.

**Morning briefing (Phase 4):** a scheduled Cloud Function (every 5 minutes) finds users
whose local briefing time has passed and who have no briefing logged for that local
date. It builds a deterministic summary (no AI needed), sends it through FCM and logs
the result. Tapping the notification opens `/today?briefing=1`, and the user starts the
voice session themselves.

## Environments

| Env | Firebase project | Notes |
|---|---|---|
| local | Emulator Suite (`demo-atlas`) | Rules tests run here |
| dev/preview | `atlas-dev` | never holds real personal data |
| production | `atlas-prod` (Blaze plan, budget alert, PITR + scheduled backups) | sign-up disabled after owner account exists |
