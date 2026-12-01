# Architecture Decision Record

Status values: **Accepted** (in effect), **Proposed** (awaiting owner approval),
**Deferred** (decided later, in the phase noted).

---

## ADR-001 — Modular monolith on Next.js + Supabase + Vercel
**Status:** Accepted (mandated). One deployable. Domain logic in `services/`; no
microservices. Revisit only if a component has a genuinely different runtime need (the
Apple companion is the one exception and is a separate native app by necessity).

## ADR-002 — Repository layout at repo root
**Status:** Proposed. The mandate shows a `project-atlas/` folder; this repository
(`jarvis`) *is* the project, so the structure lives at the root. Additions to the
mandated layout: `lib/dates/` (timezone + recurrence), `scripts/`, `docs/phase-*.md`,
`supabase/tests/`. `apple-companion/` will be a top-level directory in this repo
(single owner, easier to keep API contracts in sync).

## ADR-003 — Supabase Auth: email magic link/OTP + TOTP MFA, signups disabled
**Status:** Proposed.
- Single-user product: public signups **disabled** in the Supabase project; the owner
  account is created once via the dashboard/CLI invite.
- Primary sign-in: email one-time code / magic link (no password to leak). TOTP MFA
  required for the session to reach AAL2; protected routes require AAL2 once enrolled.
  Passkeys can be added when Supabase support is GA in our project.
- Sessions via `@supabase/ssr` HTTP-only cookies; middleware refreshes tokens.
- Long-lived sessions on mobile PWA (refresh tokens) so the morning briefing tap opens
  straight into the app.

## ADR-004 — `profiles` instead of a custom `users` table
**Status:** Accepted. Supabase Auth owns identities in `auth.users`. The spec's `users`
table becomes `public.profiles` keyed by the same UUID, created by trigger on signup.

## ADR-005 — Floating local dates for task due/scheduled; instants for events
**Status:** Proposed. **Deviation from spec** (`due_at`/`scheduled_at` timestamptz).
Tasks store `due_date date` + optional `due_time time` (same for scheduled), interpreted
in the profile timezone. Reasons: most personal tasks are date-only ("due Friday"); a
timestamptz for a date-only task needs a fake time and shifts day when the timezone
changes or around DST. Calendar events, notifications and audit timestamps remain
`timestamptz` (UTC) because they are real instants. All "today/overdue" computations
derive "today" from the user's IANA timezone (never a fixed offset).

## ADR-006 — Single preferences table
**Status:** Proposed. **Deviation from spec.** `user_preferences` and
`notification_preferences` overlapped (briefing time, quiet hours). They are merged
into `user_preferences` to keep one source of truth.

## ADR-007 — Recurrence: RRULE evaluated in app, completion atomic in DB
**Status:** Proposed. `recurrence_rule` stores an RFC 5545 RRULE; the app expands it
with the `rrule` library in the user's timezone. Each occurrence is its own task row
sharing `recurrence_series_id`, keyed by `recurrence_occurrence`. Completion calls the
`complete_task()` RPC which marks done and inserts the next occurrence in one
transaction; a unique index on `(series, occurrence)` makes double-completion
(double-tap, retry, AI duplicate call) harmless. Only one open occurrence exists at a
time, so history is preserved without pre-generating rows.

## ADR-008 — Habits use "N per period", not RRULE
**Status:** Proposed. **Deviation from spec** (`frequency_rule`). "3× per week, any
day" can't be expressed as an RRULE. Habits have `period` (day/week/month),
`target_per_period`, optional `preferred_weekdays`.

## ADR-009 — Additional tables beyond the spec schema
**Status:** Proposed. The spec requires features its schema didn't cover:
- `task_dependencies` (§4.6) with DB-level cycle prevention.
- `milestones` (§3.2D, §5.2) belonging to exactly one project or goal.
- `goal_checkins` + numeric metric columns on `goals` (§5.2 "don't derive progress from
  task counts"; also powers "goals without recent progress").
- `task_events` append-only audit log (§11.5 audit history, §13.2 undo, §6.3
  repeatedly-postponed detection). Written by trigger so no code path can skip it.
- `tasks.postpone_count`/`last_postponed_at` maintained by trigger.

## ADR-010 — Cross-user integrity via composite foreign keys
**Status:** Accepted. RLS checks the row being written, not the rows it references.
Child tables reference parents by `(id, user_id)` so a task can never point at another
user's project, even with a policy bug. Uses PG15+ `ON DELETE SET NULL (col)`.

## ADR-011 — Backend talks to Postgres as the user
**Status:** Accepted. Request handlers use the user's JWT; RLS is enforced for our own
code. Service-role key only in scheduled-job handlers. AI tools run through the same
user-scoped services.

## ADR-012 — Scheduling via Supabase pg_cron → authenticated job endpoint
**Status:** Proposed. Vercel Cron on Hobby is limited to daily schedules and Pro to
per-minute with plan cost; per-user local-time briefings need minute granularity. Plan:
`pg_cron` (every minute) → `pg_net` POST to `/api/jobs/tick` with a secret header →
idempotent job runner keyed by `(user, job_type, local_date)`. Scheduling stays
independent of AI. Alternative if preferred: Vercel Pro cron. Decide before Phase 4.

## ADR-013 — Validation with Zod, shared across forms, API and AI tools
**Status:** Proposed. One schema per input in `lib/validation`, used by React Hook Form,
route handlers and (Phase 2) AI tool definitions, so the AI can't send anything a form
couldn't.

## ADR-014 — Data fetching: Server Components + route handlers + TanStack Query
**Status:** Proposed. Server Components render initial data; client mutations go
through `/api/*` route handlers (the mandated REST surface, reused by the Apple
companion and AI). TanStack Query handles optimistic updates, retries and cache;
Supabase Realtime invalidates queries on remote changes. Mutating route handlers
verify `Origin` (CSRF) and require auth.

## ADR-015 — Offline support scope
**Status:** Proposed. Phase 1 delivers: optimistic updates, automatic retry of failed
mutations, a visible "unsynced changes" state, and Realtime resubscription on
reconnect. Full offline-first (IndexedDB queue with conflict resolution) is deferred to
after Phase 4 — it is the largest hidden cost in the mandate and not needed for MVP.

## ADR-016 — Apple Calendar path
**Status:** Deferred (Phase 5), with notes.
- iOS restricts background execution, so an iOS-only EventKit companion syncs only
  when opened or on best-effort background refresh. A **macOS** companion (menu-bar
  app / login item) can sync continuously and is the more reliable first target if the
  owner has a Mac that is usually on.
- Alternative worth evaluating: iCloud **CalDAV** with an app-specific password (not the
  Apple Account password) would allow server-side sync without a native app, at the
  cost of storing an encrypted credential. Needs owner sign-off.
- Interim (optional, Phase 1–4): read-only import of a published/exported `.ics`.

## ADR-017 — AI memory storage
**Status:** Deferred (Phase 2). `memories` with categories (preference/context/decision),
source, confidence, expiry; `pgvector` embeddings for retrieval. All memories visible
and editable in Settings.
