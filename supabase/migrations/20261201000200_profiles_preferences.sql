-- Project Atlas — 0002 Profiles and preferences
-- Supabase Auth owns identities in auth.users. `profiles` holds app-level user data
-- keyed by the same id (the spec's `users` table). Notification preferences are
-- merged into user_preferences to avoid two sources of truth for briefing times
-- and quiet hours (see docs/decisions.md ADR-006).

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 100),
  timezone     text not null default 'America/Vancouver',  -- IANA name, validated in app layer
  locale       text not null default 'en-CA',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.user_preferences (
  user_id                        uuid primary key references public.profiles (id) on delete cascade,
  assistant_name                 text not null default 'Atlas' check (char_length(assistant_name) between 1 and 40),
  assistant_personality          text not null default 'executive',
  theme                          public.theme_preference not null default 'system',
  voice_enabled                  boolean not null default true,
  memory_enabled                 boolean not null default true,
  -- Notifications (local wall-clock times, interpreted in profiles.timezone)
  push_enabled                   boolean not null default false,
  morning_briefing_enabled       boolean not null default true,
  morning_briefing_time          time not null default '07:30',
  evening_review_enabled         boolean not null default true,
  evening_review_time            time not null default '20:30',
  deadline_reminders_enabled     boolean not null default true,
  overdue_alerts_enabled         boolean not null default true,
  recommendation_alerts_enabled  boolean not null default false,
  quiet_hours_start              time default '22:00',
  quiet_hours_end                time default '07:00',
  created_at                     timestamptz not null default now(),
  updated_at                     timestamptz not null default now(),
  constraint quiet_hours_pair check ((quiet_hours_start is null) = (quiet_hours_end is null))
);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger user_preferences_set_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- Provision profile + preferences when an auth user is created.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', null));
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
