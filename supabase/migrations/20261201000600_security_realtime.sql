-- Project Atlas — 0006 Row Level Security, grants, realtime
--
-- Every user-owned table: RLS enabled, policies scoped to the `authenticated` role,
-- ownership checked with (select auth.uid()) (wrapped in a subselect so Postgres
-- evaluates it once per statement, not once per row).
-- The `anon` role gets no table access at all.

-- ---------------------------------------------------------------------------
-- Enable RLS
-- ---------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.user_preferences  enable row level security;
alter table public.goals             enable row level security;
alter table public.goal_checkins     enable row level security;
alter table public.projects          enable row level security;
alter table public.milestones        enable row level security;
alter table public.tasks             enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.task_events       enable row level security;
alter table public.habits            enable row level security;
alter table public.habit_logs        enable row level security;

-- ---------------------------------------------------------------------------
-- Profiles / preferences: rows are created by the auth trigger; users may read
-- and update their own row only.
-- ---------------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy profiles_update on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy user_preferences_select on public.user_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy user_preferences_update on public.user_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Standard owner CRUD policies
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'goals', 'goal_checkins', 'projects', 'milestones', 'tasks',
    'task_dependencies', 'habits', 'habit_logs'
  ] loop
    execute format(
      'create policy %1$s_select on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', tbl);
    execute format(
      'create policy %1$s_insert on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', tbl);
    execute format(
      'create policy %1$s_update on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', tbl);
    execute format(
      'create policy %1$s_delete on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', tbl);
  end loop;
end;
$$;

-- task_events is append-only and written exclusively by the audit trigger.
create policy task_events_select on public.task_events for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Grants (defence in depth on top of RLS)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon, public;
revoke insert, update, delete on public.task_events from authenticated;
revoke insert, delete on public.profiles, public.user_preferences from authenticated;

grant execute on function public.complete_task(uuid, date, date, time, date, time) to authenticated;
grant execute on function public.current_actor() to authenticated;
-- handle_new_auth_user / audit triggers are never callable directly.
revoke execute on function public.handle_new_auth_user() from authenticated;
revoke execute on function public.tasks_audit() from authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: publish changes on the tables the dashboard subscribes to.
-- Supabase Realtime enforces RLS on postgres_changes for authenticated clients.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.tasks, public.projects, public.goals, public.milestones,
      public.habits, public.habit_logs, public.user_preferences;
  end if;
end;
$$;
