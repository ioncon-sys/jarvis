# API

All endpoints are Next.js route handlers under `app/api`. Every handler:
1. Resolves the Supabase session from HTTP-only cookies (401 if absent; 403 if MFA
   required and not satisfied).
2. For mutating methods, verifies the `Origin` header matches the app origin (CSRF).
3. Validates input with the shared Zod schema (400 with field errors).
4. Calls a service with a user-scoped Supabase client (RLS enforced).
5. Returns `{ data }` or `{ error: { code, message, fields? } }`.

Idempotency: mutating endpoints accept an optional `Idempotency-Key` header
(enforced from Phase 2, when AI and retries make duplicates likely).

## Phase 1

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/tasks` | List/filter: `status`, `project_id`, `goal_id`, `due_before`, `scheduled_on`, `view=today|inbox|overdue|upcoming`, `q`, `include_archived` |
| POST | `/api/tasks` | Create |
| PATCH | `/api/tasks/:id` | Partial update (title, status, priority, dates, project, …) |
| POST | `/api/tasks/:id/complete` | Complete (handles recurrence via `complete_task()`) |
| POST | `/api/tasks/:id/reopen` | Reopen |
| POST | `/api/tasks/:id/undo` | Revert the most recent `task_events` change |
| DELETE | `/api/tasks/:id` | Archive by default; `?hard=true` deletes |
| PUT/DELETE | `/api/tasks/:id/dependencies/:dependsOnId` | Add/remove dependency |
| GET/POST | `/api/projects` | List/create |
| GET/PATCH/DELETE | `/api/projects/:id` | Detail (with tasks, milestones, progress)/update/archive |
| GET/POST | `/api/goals` | List/create |
| GET/PATCH/DELETE | `/api/goals/:id` | Detail/update/archive |
| POST | `/api/goals/:id/checkins` | Record metric progress |
| GET/POST | `/api/habits` | List/create |
| PATCH | `/api/habits/:id` | Update |
| POST/DELETE | `/api/habits/:id/logs` | Log/unlog completion |
| GET/PATCH | `/api/preferences` | Profile + preferences (timezone, theme, assistant name, …) |
| GET | `/api/export` | Full JSON export of the user's data |
| POST | `/api/account/delete` | Delete all data (requires typed confirmation + recent auth) |

## Later phases
| Phase | Endpoints |
|---|---|
| 2 | `POST /api/assistant/chat` (streaming), `POST /api/assistant/briefing`, memory CRUD |
| 3 | `POST /api/assistant/voice-session` (ephemeral Realtime credential), `POST /api/assistant/tools` (voice tool execution) |
| 4 | `POST /api/notifications/subscribe`, `PATCH /api/notifications/preferences`, `POST /api/jobs/tick` (secret-authenticated) |
| 5 | `GET /api/calendar/events`, `POST /api/calendar/sync` (companion device token) |
