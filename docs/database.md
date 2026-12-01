# Database

Supabase Postgres (15+). UUID primary keys, `timestamptz` (UTC) for instants, local
`date`/`time` for task dates (ADR-005). All user-owned rows carry `user_id`. Migrations
live in `supabase/migrations/` and are applied with the Supabase CLI.

## Phase 1 migrations

| File | Contents |
|---|---|
| `…0100_foundation.sql` | Enums, `set_updated_at()`, `current_actor()` |
| `…0200_profiles_preferences.sql` | `profiles`, `user_preferences`, auth signup trigger |
| `…0300_goals_projects.sql` | `goals`, `goal_checkins`, `projects`, `milestones` |
| `…0400_tasks.sql` | `tasks`, `task_dependencies`, `task_events`, triggers, `complete_task()` |
| `…0500_habits.sql` | `habits`, `habit_logs` |
| `…0600_security_realtime.sql` | RLS policies, grants, Realtime publication |

## Entity overview

```
auth.users 1─1 profiles 1─1 user_preferences
profiles 1─* goals 1─* goal_checkins
              goals 1─* projects 1─* tasks
   goals|projects 1─* milestones 1─* tasks
tasks *─* tasks              (task_dependencies, acyclic)
tasks 1─* task_events        (append-only audit; survives task deletion)
profiles 1─* habits 1─* habit_logs
```

### tasks — key columns
| Column | Notes |
|---|---|
| `status` | `inbox`, `not_started`, `in_progress`, `completed`, `cancelled` |
| `priority` | `critical`, `high`, `medium`, `low` |
| `due_date` / `due_time` | Deadline. Time optional. |
| `scheduled_date` / `scheduled_time` | When the user intends to work on it. Independent of due. |
| `recurrence_rule` / `recurrence_series_id` / `recurrence_occurrence` | RRULE + series identity (ADR-007) |
| `postpone_count`, `last_postponed_at` | Incremented by trigger whenever due or scheduled date moves later |
| `source` | `manual`, `quick_capture`, `assistant`, `voice`, `recurrence`, `import` |
| `archived_at` | Soft archive; hard delete also supported (audit row kept) |

### Enforced invariants (database-level)
- `completed_at` is set iff `status = 'completed'` (trigger sets/clears it).
- Times require dates; project/goal/milestone/dependency references must belong to the
  same user (composite FKs).
- Dependencies cannot form cycles (trigger, recursive check).
- At most one task row per recurrence occurrence (partial unique index).
- Every insert/update/delete on `tasks` writes a `task_events` row with a column-level
  diff and actor (`user`/`assistant`/`system`, from the `x-atlas-actor` header).
- `task_events` is read-only to users.

### Functions
- `complete_task(task_id, next_occurrence?, next_due_date?, next_due_time?,
  next_scheduled_date?, next_scheduled_time?)` — security invoker (RLS applies);
  idempotent; returns `(completed_task_id, next_task_id)`.

## Security model
- RLS enabled on every table; policies target `authenticated` only and compare
  `(select auth.uid())` to `user_id`.
- `anon` has no table privileges. `profiles`/`user_preferences` rows are created only
  by the signup trigger (no client insert/delete).
- Trigger functions use `set search_path = ''` and fully qualified names.

## Validation
`scripts/validate-migrations.sh` applies all migrations to a throwaway local Postgres
with a stubbed `auth` schema and runs `supabase/tests/local/10_rls_smoke.sql`, which
checks: cross-user read/write blocked, spoofed `user_id` rejected, cross-user FK
reference rejected, audit log not writable, dependency cycle rejected, recurrence
completion idempotent, postponement counting. In Phase 1 this becomes pgTAP tests run
by `supabase test db` in CI against the real Supabase image.

## Planned tables (not yet migrated)
| Phase | Tables |
|---|---|
| 2 | `conversations`, `conversation_messages`, `assistant_actions` (links to `task_events`, idempotency key), `memories` (+ `pgvector`) |
| 4 | `push_subscriptions`, `notification_logs`, `job_runs` (idempotency per user/job/local date) |
| 5 | `calendar_connections`, `calendars`, `calendar_events` (provider IDs, etags, sync state), `companion_devices` |

## Backups
Production: Supabase Pro plan daily backups + Point-in-Time Recovery. Plus a
user-facing JSON export (Settings) in Phase 1.
