-- Project Atlas — 0001 Foundation
-- Extensions, enum types, shared helper functions.
-- Target: Supabase Postgres 15+ (uses ON DELETE SET NULL (col) syntax in later migrations).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
create type public.task_status as enum ('inbox', 'not_started', 'in_progress', 'completed', 'cancelled');
create type public.priority_level as enum ('critical', 'high', 'medium', 'low');
create type public.entity_source as enum ('manual', 'quick_capture', 'assistant', 'voice', 'recurrence', 'import');
create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'cancelled');
create type public.goal_status as enum ('active', 'paused', 'achieved', 'abandoned');
create type public.goal_horizon as enum ('short', 'medium', 'long');
create type public.theme_preference as enum ('system', 'light', 'dark');
create type public.actor_type as enum ('user', 'assistant', 'system');

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Actor resolution for audit records.
-- The backend sets the `x-atlas-actor` request header (PostgREST exposes it via
-- request.headers). Unknown or missing values fall back to 'user'. This is an
-- attribution hint only; it is never used for authorization.
-- ---------------------------------------------------------------------------
create or replace function public.current_actor()
returns public.actor_type
language plpgsql
stable
set search_path = ''
as $$
declare
  hdr text;
begin
  hdr := nullif(current_setting('request.headers', true), '')::json ->> 'x-atlas-actor';
  if hdr in ('user', 'assistant', 'system') then
    return hdr::public.actor_type;
  end if;
  return 'user';
exception when others then
  return 'user';
end;
$$;
