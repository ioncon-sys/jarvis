# Project Atlas

A personal AI executive assistant and life-management platform (single user,
desktop + mobile). Working codename **Atlas**. The final name, logo, colours and voice
are configurable and not yet chosen.

> **Status:** Phase 1 in progress. Working now: Google sign-in, Today (top priorities
> with reasons, overdue, carried over, upcoming deadlines, progress), Inbox, quick capture
> (⌘K), task editing, recurring tasks, undo, live sync across devices, offline use, light
> and dark themes, and Settings. Not built yet: Projects, Goals, Habits, Calendar (shown as
> placeholders), and anything AI.

## Documents
- [Architecture](docs/architecture.md)
- [Decision record](docs/decisions.md)
- [Data model](docs/database.md)
- [API](docs/api.md)
- [Phase 1 plan](docs/phase-1-plan.md)

## Stack
Next.js 16 (App Router, TypeScript) · Tailwind v4 · Firebase on the free Spark plan
(Auth, Firestore, Cloud Messaging) · OpenAI Responses + Realtime (Phases 2–3) · Swift/EventKit
companion (Phase 5) · Vitest, Playwright, Firestore emulator.

## Getting started
```bash
npm install
cp .env.example .env.local   # fill in NEXT_PUBLIC_FIREBASE_* from the Firebase console
npm run dev                   # http://localhost:3000
```
Publish `firestore.rules` to your Firebase project (console → Firestore → Rules, or
`npx firebase deploy --only firestore`) before signing in.

### Sign-in on Safari / iPhone
Safari blocks the cross-site storage Google sign-in normally uses (ADR-026). To fix:
1. Google Cloud console → APIs & Services → Credentials → **Web client (auto created by
   Google Service)** → add `http://localhost:3000` under *Authorised JavaScript origins*
   and `http://localhost:3000/__/auth/handler` under *Authorised redirect URIs* → Save.
   (Add the equivalent `https://` entries for any hosted address later.)
2. Add `NEXT_PUBLIC_FIREBASE_AUTH_PROXY=true` to `.env.local` and restart `npm run dev`.

### Local development without touching real data
```bash
npm run emulators       # terminal 1: Auth + Firestore emulators (needs Java 21+)
npm run dev:emulators   # terminal 2: app wired to the emulators
```
The sign-in page then offers "Sign in as local test user".

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | Dev server against your Firebase project |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types + `tsc` |
| `npm test` | Unit tests (dates, recurrence, prioritisation) |
| `npm run test:emulator` | Security-rules tests + service integration tests on the Firestore emulator |
| `npm run test:e2e` | Playwright end-to-end tests (desktop + mobile) on the emulators |

## Roadmap
1. Foundation & MVP: task/project/goal/habit management, auth, rules, realtime, offline, mobile.
2. AI integration: chat, tool calling, NL capture, memory, prioritisation.
3. Voice: Realtime API over WebRTC with ephemeral credentials.
4. Proactive automation: FCM push, morning briefing, evening review, monitors.
5. Apple ecosystem: EventKit companion, calendar sync.
6. Advanced intelligence.
