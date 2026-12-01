# Project Atlas

A personal AI executive assistant and life-management platform (single user,
desktop + mobile). Working codename **Atlas**; final product name, logo, colours and
voice are configurable and not yet chosen.

> **Status:** Phase 1 planning. The repository currently contains the architecture,
> decision record, Phase 1 plan and the initial database migrations. No application
> code has been written yet.

## Documents
- [Architecture](docs/architecture.md)
- [Decision record](docs/decisions.md)
- [Database](docs/database.md)
- [API](docs/api.md)
- [Phase 1 plan](docs/phase-1-plan.md)

## Stack
Next.js (App Router, TypeScript) · Tailwind + shadcn/ui · Supabase (Postgres, Auth,
Realtime, pg_cron) · OpenAI Responses + Realtime APIs (Phase 2–3) · Web Push (Phase 4)
· Swift/EventKit companion (Phase 5) · Vercel · Vitest + Playwright + pgTAP.

## Roadmap
1. Foundation & MVP — task/project/goal/habit management, auth, RLS, realtime, mobile.
2. AI integration — chat, tool calling, NL capture, memory, prioritisation.
3. Voice — Realtime API over WebRTC with ephemeral credentials.
4. Proactive automation — Web Push, morning briefing, evening review, monitors.
5. Apple ecosystem — EventKit companion, calendar sync.
6. Advanced intelligence.

## Validating migrations locally
```bash
scripts/validate-migrations.sh
```
Applies `supabase/migrations` to a throwaway Postgres with a stubbed `auth` schema and
runs the RLS smoke test. (Phase 1 replaces this with `supabase test db`.)
