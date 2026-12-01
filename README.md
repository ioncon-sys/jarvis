# Project Atlas

A personal AI executive assistant and life-management platform (single user,
desktop + mobile). Working codename **Atlas**. The final name, logo, colours and voice
are configurable and not yet chosen.

> **Status:** Phase 1 in progress. The Next.js app is scaffolded, the Firebase SDK is
> configured, and Firestore Security Rules are written and tested. No product screens
> exist yet.

## Documents
- [Architecture](docs/architecture.md)
- [Decision record](docs/decisions.md)
- [Data model](docs/database.md)
- [API](docs/api.md)
- [Phase 1 plan](docs/phase-1-plan.md)

## Stack
Next.js 16 (App Router, TypeScript) · Tailwind v4 · Firebase (App Hosting, Auth,
Firestore, Cloud Functions, Cloud Messaging) · OpenAI Responses + Realtime (Phases 2–3) · Swift/EventKit
companion (Phase 5) · Vitest, Playwright, Firestore emulator.

## Getting started
```bash
npm install
cp .env.example .env.local   # fill in NEXT_PUBLIC_FIREBASE_* from the Firebase console
npm run dev
```

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types + `tsc` |
| `npm run test:rules` | Firestore Security Rules tests on the emulator (needs Java 21+) |

## Roadmap
1. Foundation & MVP: task/project/goal/habit management, auth, rules, realtime, offline, mobile.
2. AI integration: chat, tool calling, NL capture, memory, prioritisation.
3. Voice: Realtime API over WebRTC with ephemeral credentials.
4. Proactive automation: FCM push, morning briefing, evening review, monitors.
5. Apple ecosystem: EventKit companion, calendar sync.
6. Advanced intelligence.
