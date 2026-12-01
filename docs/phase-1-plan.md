# Phase 1 — Foundation and MVP (no AI)

**Goal:** a reliable, secure personal task manager usable on desktop and mobile, with
the data model and boundaries that Phases 2–5 build on.

## 1. Dependencies and prerequisites

| Item | Owner | Needed by |
|---|---|---|
| Supabase account: **two projects** (dev, prod), Pro plan for prod (PITR backups) | Owner | Milestone 1.1 |
| Vercel account linked to this GitHub repo | Owner | Milestone 1.7 |
| Domain (optional now; required for stable PWA install + push origin) | Owner | Phase 4 |
| OpenAI API key | Owner | Phase 2 |
| Apple Developer Program membership | Owner | Phase 5 |
| Error monitoring (Sentry free tier recommended) | Owner | Milestone 1.7 |

Libraries (kept minimal): `next`, `react`, `typescript`, `tailwindcss`, `shadcn/ui`
(+ Radix), `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `react-hook-form`,
`@tanstack/react-query`, `rrule`, `date-fns` + `@date-fns/tz`, `lucide-react`,
`sonner` (toasts/undo). Dev: `vitest`, `@testing-library/react`, `playwright`,
`supabase` CLI, `eslint`, `prettier`.

## 2. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Timezone/DST bugs in "today/overdue" logic | Wrong briefings, wrong overdue | Floating dates (ADR-005); one `lib/dates` module; unit tests at DST boundaries for America/Vancouver |
| RLS gaps | Data exposure | Composite FKs, `anon` revoked, pgTAP tests in CI, no service-role in request paths |
| Recurrence duplicates (double-tap, retries) | Duplicate tasks | Atomic idempotent `complete_task()` + unique index |
| iOS PWA limits (push only when installed to Home Screen, iOS 16.4+; storage eviction) | Notifications unreliable | Manifest + install prompt in Phase 1; in-app briefing always available |
| Offline expectation in spec | Scope creep | ADR-015: optimistic + retry now, full offline later |
| Apple Calendar native constraints | Phase 5 slips | ADR-016: decide macOS vs iOS vs CalDAV before Phase 5 |
| Vercel cron granularity | Briefings late/missed | ADR-012: pg_cron |
| Over-building before MVP works | Delay | Milestones below; each ends in a working, tested slice |

## 3. Milestones

Each milestone ends with: tests green, docs updated, commit pushed.

### 1.1 Scaffold and tooling
- Next.js (App Router, TS strict, `src`-less layout per mandate), Tailwind, shadcn/ui,
  ESLint/Prettier, Vitest, Playwright.
- `supabase init`, link dev project; `config.toml` with **signups disabled**, OTP
  email, MFA TOTP enabled.
- Apply migrations; generate DB types (`supabase gen types`) into `lib/database/types.ts`.
- Convert RLS smoke test into pgTAP (`supabase/tests/*.test.sql`).
- GitHub Actions CI: typecheck, lint, unit tests, `supabase db start` + `supabase test db`,
  Playwright against local stack.

### 1.2 Auth and security baseline
- `@supabase/ssr` browser/server clients; middleware session refresh; protected
  `(dashboard)` layout; sign-in (email OTP), MFA enrolment + challenge; sign-out.
- Security headers (CSP, HSTS, frame-ancestors none, referrer policy) in
  `next.config`; Origin check helper for mutating route handlers.
- Owner account creation documented in README.

### 1.3 Domain layer
- `lib/validation` Zod schemas; `lib/dates` (user "today", overdue, DST-safe
  combine of local date+time → instant, RRULE next occurrence).
- `services/task-service.ts`, `project-service.ts`, `goal-service.ts`,
  `habit-service.ts`, `preferences-service.ts` — all take a user-scoped client.
- Route handlers in `app/api` per `docs/api.md`.
- Unit tests for dates/recurrence/services; integration tests for route handlers
  against the local Supabase stack.

### 1.4 App shell, design system, Today, Inbox
- Responsive shell: sidebar (desktop) / bottom nav (mobile), theme (system/light/dark),
  configurable assistant name/brand tokens.
- Persistent **Quick Capture** (button + `⌘K`/`Ctrl+K`): title-first, inline date
  chips; lands in Inbox. (Natural-language parsing arrives in Phase 2.)
- **Today:** greeting, date, progress ring, top-3 priorities (rule-based: overdue →
  due today → critical/high → scheduled today; transparent reasons shown), scheduled,
  overdue, upcoming deadlines, placeholder slots for calendar/AI recommendations.
- **Inbox:** capture, triage (assign date/project/priority, move to Not Started).
- Task row + detail sheet: edit all fields, complete/reopen, reschedule shortcuts
  (Tomorrow, Next week, Pick date), archive, dependencies; undo toast.

### 1.5 Projects, Goals, Habits
- Projects list/detail: status, priority, dates, milestones, tasks, progress
  (task-based for projects), "next action" = first open unblocked task.
- Goals list/detail: horizon, metric (start/target/current) with check-ins,
  milestones, linked projects/tasks.
- Habits: create, log today, streak and period completion.
- Calendar page: day/week/month views of scheduled and due tasks (events arrive in Phase 5).

### 1.6 Realtime and resilience
- Realtime subscriptions → TanStack Query invalidation; reconnect handling.
- Optimistic mutations with rollback and retry; "unsynced" indicator.

### 1.7 Settings, data rights, deployment
- Settings: profile (timezone, locale), theme, assistant name/personality, notification
  preferences (stored now, used in Phase 4), data export (JSON), delete all data.
- PWA manifest + icons (enables iOS Home Screen install ahead of Phase 4).
- Vercel production + preview with separate Supabase projects; Sentry; env docs.

## 4. Acceptance criteria → verification

| Criterion | Verified by |
|---|---|
| User can log in | Playwright: OTP sign-in via local Inbucket mailbox |
| Create / edit / complete tasks | Playwright + service integration tests |
| Organize tasks into projects | Playwright |
| Desktop and mobile | Playwright projects for desktop Chrome + iPhone/Pixel emulation |
| Changes synchronize | Playwright: two browser contexts, change in one appears in other |
| Data persists across sign-out/in | Playwright |
| Database access secured | pgTAP RLS suite (cross-user read/write/reference), anon denied |

## 5. Explicitly out of scope for Phase 1
AI features, natural-language parsing, voice, push delivery, scheduled jobs, Apple
Calendar sync, full offline queue.
