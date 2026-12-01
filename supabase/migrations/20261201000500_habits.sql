-- Project Atlas — 0005 Habits
-- Frequency is modelled as "N completions per period" rather than an RRULE, because
-- "exercise 3x per week, any day" is not expressible as an RRULE. Optional
-- preferred weekdays support "every Mon/Wed/Fri" style habits. See ADR-008.

create type public.habit_period as enum ('day', 'week', 'month');

create table public.habits (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  goal_id            uuid,
  name               text not null check (char_length(name) between 1 and 200),
  description        text check (char_length(description) <= 2000),
  period             public.habit_period not null default 'day',
  target_per_period  integer not null default 1 check (target_per_period between 1 and 100),
  preferred_weekdays smallint[] check (preferred_weekdays <@ array[1,2,3,4,5,6,7]::smallint[]), -- ISO 1=Mon
  active             boolean not null default true,
  archived_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);

create table public.habit_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null,
  habit_id      uuid not null,
  completed_on  date not null,                       -- local date in user's timezone
  completed_at  timestamptz not null default now(),
  notes         text check (char_length(notes) <= 2000),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);

create index habits_user_active_idx on public.habits (user_id) where active and archived_at is null;
create index habit_logs_habit_date_idx on public.habit_logs (habit_id, completed_on desc);

create trigger habits_set_updated_at before update on public.habits
  for each row execute function public.set_updated_at();
