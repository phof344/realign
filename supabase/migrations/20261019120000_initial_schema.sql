-- Re:Align cloud schema, version 1 (ROADMAP §6, Phase 28).
--
-- Mirrors the synced tables of the desktop SQLite database (apps/desktop/src-tauri/migrations).
-- Every row belongs to one user and is only visible to that user (Row Level Security).
--
-- Sync columns on every table:
--   user_id            owner; defaults to the signed-in user
--   updated_at         when the row last changed on a device (client clock): last-write-wins
--   server_updated_at  when the server last stored it (server clock): incremental pulls use
--                      this, so a PC with a wrong clock can't hide changes from other PCs
--   deleted_at         soft delete, so deletions sync too
--   device_id          which PC made the change
--
-- Raw video and per-frame landmarks are never stored, here or locally.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.devices (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name               text not null,
  platform           text not null,
  last_seen          timestamptz not null,
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null
);

-- One per user (id = the user's id).
create table public.profile (
  id                 uuid primary key references auth.users (id) on delete cascade,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  display_name       text,
  goals              jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null,
  constraint profile_is_own check (id = user_id)
);

-- One row per setting key; value is JSON so new settings need no migration.
create table public.settings (
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key                text not null,
  value              jsonb not null,
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null,
  primary key (user_id, key)
);

create table public.calibrations (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name               text not null,
  source             text not null check (source in ('webcam', 'phone')),
  camera_id          text,
  baseline           jsonb not null,
  slouch             jsonb,
  is_active          boolean not null default false,
  created_at         timestamptz not null,
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null
);

create table public.sessions (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_at         timestamptz not null,
  ended_at           timestamptz,
  active_minutes     integer not null default 0,
  away_minutes       integer not null default 0,
  avg_score          real,
  good_s             integer not null default 0,
  drifting_s         integer not null default 0,
  poor_s             integer not null default 0,
  last_seen_at       timestamptz,
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null
);

-- One row per monitored minute. Append-only. No foreign key to sessions: rows from different
-- PCs can arrive in any order.
create table public.posture_minutes (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id         uuid,
  minute_ts          timestamptz not null,
  avg_score          real,
  state              text not null check (state in ('good', 'drifting', 'poor', 'away')),
  good_s             integer not null default 0,
  drifting_s         integer not null default 0,
  poor_s             integer not null default 0,
  away_s             integer not null default 0,
  dominant_issue     text,
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null
);

-- Minutes older than 12 months, rolled up per day.
create table public.posture_days (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day                date not null,
  minutes            integer not null,
  avg_score          real,
  good_s             integer not null default 0,
  drifting_s         integer not null default 0,
  poor_s             integer not null default 0,
  away_s             integer not null default 0,
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null,
  unique (user_id, day)
);

-- Append-only.
create table public.reminders_log (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type               text not null check (type in ('break', 'eye', 'stretch', 'water', 'nudge')),
  fired_at           timestamptz not null,
  action             text check (action in ('done', 'snoozed', 'dismissed', 'fixed', 'ignored')),
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null
);

-- Append-only.
create table public.water_log (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ts                 timestamptz not null,
  amount_ml          integer not null check (amount_ml > 0),
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null
);

create table public.achievements (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code               text not null,
  unlocked_at        timestamptz not null,
  updated_at         timestamptz not null,
  server_updated_at  timestamptz not null default now(),
  deleted_at         timestamptz,
  device_id          uuid not null,
  unique (user_id, code)
);

-- ---------------------------------------------------------------------------------------------
-- Triggers shared by every table
-- ---------------------------------------------------------------------------------------------

-- Stamp the server time on every write (what incremental pulls compare against).
create function public.realign_stamp_server_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

-- Last-write-wins: an update carrying an older device timestamp than the stored row is
-- ignored, so a PC that was offline can't overwrite newer edits from another PC.
-- The owner can never be changed.
create function public.realign_keep_newest()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;
  new.user_id := old.user_id;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Row Level Security, triggers and pull indexes for every table
-- ---------------------------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'devices', 'profile', 'settings', 'calibrations', 'sessions', 'posture_minutes',
    'posture_days', 'reminders_log', 'water_log', 'achievements'
  ]
  loop
    -- Only the owner can see or change a row. Nothing is readable without signing in.
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy "own rows: select" on public.%I for select to authenticated
         using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: insert" on public.%I for insert to authenticated
         with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: update" on public.%I for update to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: delete" on public.%I for delete to authenticated
         using (user_id = (select auth.uid()))', t);

    execute format(
      'create trigger stamp_server_time before insert or update on public.%I
         for each row execute function public.realign_stamp_server_time()', t);
    execute format(
      'create trigger keep_newest before update on public.%I
         for each row execute function public.realign_keep_newest()', t);

    -- "Everything of mine that changed since my last pull."
    execute format(
      'create index %I on public.%I (user_id, server_updated_at)', t || '_pull', t);
  end loop;
end;
$$;

-- Extra indexes for history queries on the big tables.
create index posture_minutes_user_ts on public.posture_minutes (user_id, minute_ts);
create index sessions_user_started on public.sessions (user_id, started_at);
create index reminders_log_user_fired on public.reminders_log (user_id, fired_at);
create index water_log_user_ts on public.water_log (user_id, ts);
