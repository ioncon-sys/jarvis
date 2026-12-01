-- Project Atlas — 0003 Goals, projects, milestones, goal check-ins
-- Every child table references its parent with a composite (id, user_id) foreign key,
-- so a row can never point at another user's record even if RLS were misconfigured.

create table public.goals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 200),
  description     text check (char_length(description) <= 5000),
  category        text check (char_length(category) <= 50),
  horizon         public.goal_horizon not null default 'medium',
  status          public.goal_status not null default 'active',
  target_date     date,
  -- Optional numeric metric (e.g. "save 10000 CAD", "run 5 km")
  metric_unit     text check (char_length(metric_unit) <= 30),
  metric_start    numeric,
  metric_target   numeric,
  metric_current  numeric,
  achieved_at     timestamptz,
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id)
);

create table public.goal_checkins (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null,
  goal_id      uuid not null,
  value        numeric,
  note         text check (char_length(note) <= 2000),
  recorded_at  timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  goal_id       uuid,
  name          text not null check (char_length(name) between 1 and 200),
  description   text check (char_length(description) <= 5000),
  status        public.project_status not null default 'active',
  priority      public.priority_level not null default 'medium',
  start_date    date,
  target_date   date,
  completed_at  timestamptz,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  check (target_date is null or start_date is null or target_date >= start_date)
);

create table public.milestones (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  project_id    uuid,
  goal_id       uuid,
  title         text not null check (char_length(title) between 1 and 200),
  target_date   date,
  completed_at  timestamptz,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade,
  check (num_nonnulls(project_id, goal_id) = 1)
);

create index goals_user_status_idx on public.goals (user_id, status) where archived_at is null;
create index goal_checkins_goal_idx on public.goal_checkins (goal_id, recorded_at desc);
create index projects_user_status_idx on public.projects (user_id, status) where archived_at is null;
create index projects_goal_idx on public.projects (goal_id) where goal_id is not null;
create index milestones_project_idx on public.milestones (project_id) where project_id is not null;
create index milestones_goal_idx on public.milestones (goal_id) where goal_id is not null;

create trigger goals_set_updated_at before update on public.goals
  for each row execute function public.set_updated_at();
create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
create trigger milestones_set_updated_at before update on public.milestones
  for each row execute function public.set_updated_at();
