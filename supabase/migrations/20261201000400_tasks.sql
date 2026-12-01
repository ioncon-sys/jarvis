-- Project Atlas — 0004 Tasks, dependencies, task audit events
--
-- Dates: due/scheduled are stored as a local calendar date plus optional local time,
-- interpreted in profiles.timezone ("floating" dates). "Due Friday" stays Friday
-- regardless of DST or travel. Calendar events (Phase 5) use timestamptz because they
-- are fixed instants. See docs/decisions.md ADR-005.

create table public.tasks (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references public.profiles (id) on delete cascade,
  project_id             uuid,
  goal_id                uuid,
  milestone_id           uuid references public.milestones (id) on delete set null,
  title                  text not null check (char_length(title) between 1 and 500),
  description            text check (char_length(description) <= 10000),
  status                 public.task_status not null default 'inbox',
  priority               public.priority_level not null default 'medium',
  due_date               date,
  due_time               time,
  scheduled_date         date,
  scheduled_time         time,
  estimated_minutes      integer check (estimated_minutes between 1 and 10080),
  -- Recurrence (RFC 5545 RRULE, evaluated in the app layer in the user's timezone)
  recurrence_rule        text check (char_length(recurrence_rule) <= 500),
  recurrence_series_id   uuid,        -- shared by every occurrence in a series
  recurrence_occurrence  date,        -- the RRULE occurrence this row represents
  -- Accountability signals
  postpone_count         integer not null default 0,
  last_postponed_at      timestamptz,
  sort_order             double precision not null default 0,
  source                 public.entity_source not null default 'manual',
  completed_at           timestamptz,
  archived_at            timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  constraint due_time_requires_date check (due_time is null or due_date is not null),
  constraint scheduled_time_requires_date check (scheduled_time is null or scheduled_date is not null),
  constraint completed_at_matches_status check ((status = 'completed') = (completed_at is not null)),
  constraint recurrence_series_consistency check (recurrence_rule is null or recurrence_series_id is not null)
);

-- Guarantees completing a recurring task twice can never spawn two next occurrences.
create unique index tasks_recurrence_occurrence_uniq
  on public.tasks (recurrence_series_id, recurrence_occurrence)
  where recurrence_series_id is not null and recurrence_occurrence is not null;

create index tasks_user_open_idx on public.tasks (user_id, status)
  where archived_at is null and status not in ('completed', 'cancelled');
create index tasks_user_due_idx on public.tasks (user_id, due_date) where archived_at is null;
create index tasks_user_scheduled_idx on public.tasks (user_id, scheduled_date) where archived_at is null;
create index tasks_project_idx on public.tasks (project_id) where project_id is not null;
create index tasks_goal_idx on public.tasks (goal_id) where goal_id is not null;
create index tasks_user_completed_idx on public.tasks (user_id, completed_at desc) where completed_at is not null;

create trigger tasks_set_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Status bookkeeping + postponement tracking (runs regardless of which client writes)
-- ---------------------------------------------------------------------------
create or replace function public.tasks_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Keep completed_at in step with status.
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;

  -- New recurring tasks start their own series.
  if new.recurrence_rule is not null and new.recurrence_series_id is null then
    new.recurrence_series_id := new.id;
  end if;

  if tg_op = 'UPDATE' then
    if (old.scheduled_date is not null and new.scheduled_date > old.scheduled_date)
       or (old.due_date is not null and new.due_date > old.due_date) then
      new.postpone_count := old.postpone_count + 1;
      new.last_postponed_at := now();
    end if;
  end if;

  return new;
end;
$$;

create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

-- ---------------------------------------------------------------------------
-- Dependencies
-- ---------------------------------------------------------------------------
create table public.task_dependencies (
  user_id             uuid not null,
  task_id             uuid not null,
  depends_on_task_id  uuid not null,
  created_at          timestamptz not null default now(),
  primary key (task_id, depends_on_task_id),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (depends_on_task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  check (task_id <> depends_on_task_id)
);

create index task_dependencies_depends_on_idx on public.task_dependencies (depends_on_task_id);

create or replace function public.task_dependencies_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    with recursive chain(id) as (
      select new.depends_on_task_id
      union
      select d.depends_on_task_id
      from public.task_dependencies d
      join chain c on d.task_id = c.id
    )
    select 1 from chain where id = new.task_id
  ) then
    raise exception 'Dependency would create a cycle' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger task_dependencies_prevent_cycle before insert or update on public.task_dependencies
  for each row execute function public.task_dependencies_prevent_cycle();

-- ---------------------------------------------------------------------------
-- Audit trail (append-only). Powers undo, history and "what changed" questions.
-- task_id intentionally has no FK so history survives hard deletes.
-- ---------------------------------------------------------------------------
create table public.task_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  task_id     uuid not null,
  event_type  text not null check (event_type in
                ('created', 'updated', 'completed', 'reopened', 'rescheduled', 'archived', 'unarchived', 'deleted')),
  actor       public.actor_type not null default 'user',
  changes     jsonb not null default '{}'::jsonb,   -- {column: {"old": .., "new": ..}} or full snapshot
  created_at  timestamptz not null default now()
);

create index task_events_task_idx on public.task_events (task_id, created_at desc);
create index task_events_user_idx on public.task_events (user_id, created_at desc);

create or replace function public.tasks_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  diff jsonb;
  kind text;
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (user_id, task_id, event_type, actor, changes)
    values (new.user_id, new.id, 'created', public.current_actor(), jsonb_build_object('new', to_jsonb(new)));
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.task_events (user_id, task_id, event_type, actor, changes)
    values (old.user_id, old.id, 'deleted', public.current_actor(), jsonb_build_object('old', to_jsonb(old)));
    return old;
  end if;

  select jsonb_object_agg(n.key, jsonb_build_object('old', o.value, 'new', n.value))
    into diff
  from jsonb_each(to_jsonb(new)) n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value
    and n.key not in ('updated_at', 'postpone_count', 'last_postponed_at', 'completed_at');

  if diff is null then
    return new;  -- nothing meaningful changed
  end if;

  kind := case
    when new.status = 'completed' and old.status <> 'completed' then 'completed'
    when old.status = 'completed' and new.status <> 'completed' then 'reopened'
    when new.archived_at is not null and old.archived_at is null then 'archived'
    when new.archived_at is null and old.archived_at is not null then 'unarchived'
    when diff ?| array['due_date', 'due_time', 'scheduled_date', 'scheduled_time'] then 'rescheduled'
    else 'updated'
  end;

  insert into public.task_events (user_id, task_id, event_type, actor, changes)
  values (new.user_id, new.id, kind, public.current_actor(), diff);
  return new;
end;
$$;

create trigger tasks_audit after insert or update or delete on public.tasks
  for each row execute function public.tasks_audit();

-- ---------------------------------------------------------------------------
-- complete_task: atomic completion (+ next recurrence) in one transaction.
-- The app computes the next occurrence from the RRULE in the user's timezone and
-- passes it in; the DB guarantees atomicity and idempotency.
-- SECURITY INVOKER: RLS applies, so a caller can only complete their own tasks.
-- ---------------------------------------------------------------------------
create or replace function public.complete_task(
  p_task_id               uuid,
  p_next_occurrence       date default null,
  p_next_due_date         date default null,
  p_next_due_time         time default null,
  p_next_scheduled_date   date default null,
  p_next_scheduled_time   time default null
)
returns table (completed_task_id uuid, next_task_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t public.tasks;
  new_id uuid;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  if t.status <> 'completed' then
    update public.tasks set status = 'completed' where id = t.id;
  end if;

  if t.recurrence_rule is not null and p_next_occurrence is not null then
    insert into public.tasks (
      user_id, project_id, goal_id, milestone_id, title, description, status, priority,
      due_date, due_time, scheduled_date, scheduled_time, estimated_minutes,
      recurrence_rule, recurrence_series_id, recurrence_occurrence, source, sort_order
    ) values (
      t.user_id, t.project_id, t.goal_id, t.milestone_id, t.title, t.description, 'not_started', t.priority,
      p_next_due_date, p_next_due_time, p_next_scheduled_date, p_next_scheduled_time, t.estimated_minutes,
      t.recurrence_rule, t.recurrence_series_id, p_next_occurrence, 'recurrence', t.sort_order
    )
    on conflict (recurrence_series_id, recurrence_occurrence)
      where recurrence_series_id is not null and recurrence_occurrence is not null
      do nothing
    returning id into new_id;

    if new_id is null then
      select id into new_id from public.tasks
      where recurrence_series_id = t.recurrence_series_id and recurrence_occurrence = p_next_occurrence;
    end if;
  end if;

  return query select t.id, new_id;
end;
$$;
