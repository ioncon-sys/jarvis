# Phase 1 — Foundation and MVP (no AI)

**Goal:** a reliable, secure personal task manager on desktop and mobile, built on the
data model and boundaries that Phases 2–5 extend.

## 1. Prerequisites

| Item | Owner | Needed by | Status |
|---|---|---|---|
| Firebase project(s): `atlas-dev` and `atlas-prod` (or one to start) | Owner | 1.2 | Pending: web config values needed |
| Web app registered in the Firebase project, config in `.env.local` | Owner | 1.2 | Pending |
| **Cloud Firestore** database created (not Realtime Database), production mode, region e.g. `northamerica-northeast1` | Owner | 1.2 | Pending |
| Auth sign-in provider enabled (Apple / Google / email link; see ADR-003) | Owner | 1.2 | Pending |
| Stay on the free Spark plan (no Cloud Functions; ADR-022) | Owner | — | Decided |
| Hosting: local for now; free Vercel Hobby recommended for phone access (ADR-020) | Owner | 1.7 | Decide |
| OpenAI API key | Owner | Phase 2 | — |
| Apple Developer Program | Owner | Phase 5 | — |

Libraries: `next`, `react`, `firebase` ✅, `tailwindcss` ✅, shadcn/ui, `zod`,
`react-hook-form`, `rrule`, `date-fns` + `@date-fns/tz`, `lucide-react`, `sonner`.
Dev: `firebase-tools` ✅, `@firebase/rules-unit-testing` ✅, `vitest` ✅, Playwright.
Functions: `firebase-functions`, `firebase-admin`.

## 2. Risks

| Risk | Mitigation |
|---|---|
| Timezone/DST bugs | Floating dates (ADR-005), one `lib/dates` module, DST-boundary tests |
| Rules gaps | Every rule has tests, and a mutation check proved the tests can fail |
| Admin SDK bypasses rules (Phase 2+) | `forUser(uid)` wrapper only (ADR-011), plus tests |
| Rules/Zod drift | Shared fixtures run through both rules tests and Zod tests |
| Recurrence duplicates | Deterministic occurrence ids (ADR-007) |
| Free-tier limits | One user is far below Spark quotas (50k reads/day); Spark has no overage, it just stops until the next day |
| iOS PWA push limits | Manifest + install prompt in Phase 1; in-app briefing fallback |
| Apple Calendar constraints | ADR-016 decision before Phase 5 |

## 3. Milestones

### 1.1 Scaffold and tooling — **done**
- [x] Next.js 16 (App Router, TS, Tailwind v4, ESLint)
- [x] `firebase` SDK installed; `lib/firebase/client.ts` (Auth + Firestore with offline cache)
- [x] `.env.example`, `.gitignore` (env files and service-account keys excluded)
- [x] `firebase.json`, `firestore.rules`, `firestore.indexes.json`
- [x] Rules tests on the emulator (`npm run test:emulator`)
- [x] Vitest unit tests, emulator tests (rules + services), Playwright e2e on emulators
- [x] UI primitives in shadcn style (ADR-023)
- [ ] GitHub Actions CI (typecheck, lint, unit, emulator, e2e)

### 1.2 Auth — **done**
- Auth provider + `AuthGate` client component; sign-in page; sign-out.
- First sign-in creates `/users/{uid}` with default preferences (rules-validated).
- Security headers (CSP allowing Firebase domains, HSTS, frame-ancestors).
- Emulator wiring for local dev (`connectAuthEmulator`/`connectFirestoreEmulator`).

### 1.3 Domain layer — **done for tasks**; projects/goals/habits services in 1.5
- `lib/validation` (Zod mirrors of the rules), `lib/dates` (today in the user's
  timezone, overdue, RRULE next occurrence, DST-safe).
- `services/task-service.ts`, `project-service.ts`, `goal-service.ts`,
  `habit-service.ts`, `profile-service.ts`.
- Unit tests, plus service integration tests against the emulator.

### 1.4 App shell, Today, Inbox, Quick Capture — **done**
- Responsive shell (sidebar on desktop, bottom nav on mobile), themes, configurable
  assistant name.
- Quick Capture (button + ⌘K) → Inbox.
- Today: greeting, progress, top 3 (rule-based, with visible reasons), scheduled,
  overdue, upcoming deadlines.
- Inbox triage; task detail sheet; reschedule shortcuts; undo toast; pending-sync
  indicator.

### 1.5 Projects, Goals, Habits, Calendar view, Functions
- Projects (milestones, progress, next action), Goals (metrics + check-ins), Habits
  (log, streaks), Calendar page (tasks by day/week/month).
- Audit entries and reference cleanup are written in the same batch as each change;
  "delete all data" runs in the browser.

### 1.6 Realtime and offline verification
- Two-device sync and offline-then-reconnect e2e tests.

### 1.7 Settings, data rights, deploy
- Settings (timezone, theme, assistant name, notification preferences stored for
  Phase 4), JSON export, delete account.
- PWA manifest + icons. Deploy to the free host if the owner wants phone access.

## 4. Acceptance criteria → verification

| Criterion | Verified by |
|---|---|
| User can log in | Playwright against the Auth emulator |
| Create / edit / complete tasks | Playwright + service tests |
| Organize into projects | Playwright |
| Desktop and mobile | Playwright desktop + iPhone/Pixel emulation |
| Changes synchronize | Playwright with two contexts |
| Data persists across sign-out/in | Playwright |
| Database access secured | `npm run test:emulator` (ownership, validation, references) |

## 5. Out of scope for Phase 1
AI, NL parsing, voice, push delivery, scheduled jobs, Apple Calendar sync.
