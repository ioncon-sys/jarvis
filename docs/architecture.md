# Architecture

Project Atlas is a single-user personal assistant built as a **modular monolith**:
one Next.js application (UI + API) on Vercel, Supabase Postgres as the single source
of truth, OpenAI as a replaceable intelligence layer, and a native Apple companion for
calendar access.

```
 ┌──────────────── Clients ────────────────┐        ┌──── Apple companion (Phase 5) ────┐
 │ Desktop browser   iOS/Android PWA       │        │ Swift + EventKit (macOS first)    │
 │ (Next.js UI, service worker, WebRTC)    │        │ reads/writes Apple Calendar,      │
 └───────┬─────────────────┬───────────────┘        │ pushes deltas to /api/calendar/*  │
         │ HTTPS (cookies) │ WebRTC audio            └───────────────┬───────────────────┘
         ▼                 ▼                                          │ device token
 ┌──────────────── Next.js on Vercel (modular monolith) ─────────────┴──────────────┐
 │ app/ (pages, route handlers)                                                      │
 │   └─ services/ (task, project, goal, habit, assistant, calendar)  ◄── one domain │
 │        │            ▲                                                 layer used │
 │        │            └── lib/ai (provider interface, tool registry)    by UI, API │
 │        │                    └── OpenAI Responses / Realtime adapters  and AI     │
 │        ├── lib/notifications (Web Push, scheduler handlers)                      │
 │        └── lib/database (Supabase clients: user-scoped, service-role for jobs)   │
 └────────┬───────────────────────────────────────────────┬─────────────────────────┘
          ▼                                               ▼
 ┌──────────── Supabase ─────────────┐           ┌──── OpenAI ────┐
 │ Postgres (RLS on every table)     │           │ Responses API  │
 │ Auth · Realtime · pg_cron/pg_net  │           │ Realtime API   │
 └───────────────────────────────────┘           └────────────────┘
```

## Layering rules

1. **Services are the only domain layer.** UI route handlers, server actions, AI tool
   calls and scheduled jobs all call `services/*`. Business rules (recurrence, priority
   logic, duplicate detection) live there or in the database — never in components or
   in prompts.
2. **Database is the source of truth and the last line of defence.** Integrity rules
   that must hold no matter who writes (status/`completed_at` consistency, postponement
   counting, audit log, cross-user reference prevention, dependency cycles) are enforced
   in Postgres constraints/triggers.
3. **User requests run with the user's JWT** (`lib/database/server.ts` user-scoped
   client), so RLS applies even to our own backend code. The service-role key is used
   only by scheduled jobs and is never imported into request paths or client bundles.
4. **AI never touches the database directly.** It receives a fixed registry of typed
   tools (Zod schemas) that call services with the user's identity. No SQL, no
   arbitrary HTTP, no code execution.
5. **AI is optional at runtime.** Every screen and every mutation works without it.
   AI failures degrade to "assistant unavailable", never to broken task management.
6. **Provider-neutral AI boundary.** `lib/ai/provider.ts` defines `generate`,
   `streamChat`, `createVoiceSession`; `lib/ai/openai/*` implements them. Tool
   definitions are written once as Zod and converted per provider.

## Module map

| Module | Responsibility | Phase |
|---|---|---|
| `app/(auth)` | Sign-in, MFA, callback | 1 |
| `app/(dashboard)/*` | Today, Inbox, Calendar, Projects, Goals, Habits, Assistant, Settings | 1 (Assistant UI 2) |
| `app/api/*` | REST route handlers (thin: auth → validate → service) | 1+ |
| `services/*` | Domain logic | 1+ |
| `lib/validation` | Zod schemas shared by forms, API and AI tools | 1 |
| `lib/dates` | Timezone/DST-safe local date logic, RRULE expansion | 1 |
| `lib/ai` | Provider interface, tool registry, prompts, memory retrieval | 2–3 |
| `lib/notifications` | Push subscriptions, delivery, logs, job handlers | 4 |
| `lib/calendar` | Provider-neutral calendar model + sync | 5 |
| `apple-companion/` | Swift/EventKit app | 5 |

## Data flow examples

**Manual completion (Phase 1):** checkbox → optimistic UI update → `PATCH /api/tasks/:id`
(or `POST /api/tasks/:id/complete` for recurring) → `taskService.complete` → Postgres
`complete_task()` RPC (atomic, idempotent; creates next occurrence) → trigger writes
`task_events` → Realtime broadcasts change → other devices update.

**AI completion (Phase 2):** "I've finished my workout" → assistant calls
`search_tasks` → single confident match → `complete_task` tool → same service path →
tool returns structured success → assistant reports only what the tool confirmed.

**Morning briefing (Phase 4):** pg_cron (every minute) → `POST /api/jobs/tick` with a
shared secret → job runner finds users whose local briefing time has passed and whose
briefing for that local date is not yet logged → builds deterministic summary (no AI
needed) → sends Web Push → logs result. Tapping opens `/today?briefing=1`; the user
taps to start voice.

## Environments

| Env | Supabase project | Vercel | Notes |
|---|---|---|---|
| local | `supabase start` (Docker) | `next dev` | seed data |
| preview | separate "dev" Supabase project | preview deployments | never prod data |
| production | prod Supabase project (PITR backups) | production | signups disabled |
