# Supabase backend (Phase 28)

Re:Align uses **one** Supabase project for both development and production. That keeps it
simple and free, but it means every migration you push goes straight to real users' data. Use the
dry run, and take a backup before anything destructive.

## What's in `supabase/`

- `config.toml`: CLI settings (project id `realign`).
- `migrations/20261019120000_initial_schema.sql`: the cloud copy of the desktop's synced tables
  (ROADMAP §6): devices, profile, settings, calibrations, sessions, posture_minutes,
  posture_days, reminders_log, water_log, achievements. Local-only tables (`sync_meta`,
  `entitlement`, `survey_answers`) are not in the cloud.

Every table has:

| Column | Purpose |
| --- | --- |
| `user_id` | Owner. Defaults to the signed-in user (`auth.uid()`); can never be changed after insert |
| `updated_at` | Device time of the last change: **last-write-wins**. The server ignores an update older than what it already has |
| `server_updated_at` | Server time of the last write, set by a trigger. Phase 30 pulls "everything since my last pull" with this, so a PC with a wrong clock can't hide changes |
| `deleted_at` | Soft delete, so deletions reach other PCs |
| `device_id` | Which PC wrote the row |

**Row Level Security** is on for every table. Signed-in users can select, insert, update and
delete only rows where `user_id = auth.uid()`. The `anon` role has no access at all. Each table
has a `(user_id, server_updated_at)` index for pulls, and the big tables also have time indexes.

## One-time setup

1. Create the project at <https://supabase.com/dashboard>:
   - Name: `realign`
   - Region: **Southeast Asia (Singapore)**, the closest to the Philippines
   - Save the database password in your password manager
2. Log in and link the CLI from the repo root:

   ```bash
   pnpm exec supabase login
   ```

   ```bash
   pnpm db:link --project-ref <your-project-ref>
   ```

   The project ref is the `xxxx` in `https://xxxx.supabase.co`.
3. Preview, then apply the migrations:

   ```bash
   pnpm db:push:dry
   ```

   ```bash
   pnpm db:push
   ```

4. Copy **Project URL** and **anon public** key (Project Settings › API) into
   `apps/desktop/.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Phase 29 uses
   them. The `service_role` key bypasses RLS: never put it in the app or in git.

## Checking RLS by hand

Automated RLS tests are deferred (tests are skipped for now). To spot-check in the SQL editor:

```sql
-- Every Re:Align table should show rowsecurity = true.
select tablename, rowsecurity from pg_tables where schemaname = 'public';

-- Four policies per table, all for the authenticated role.
select tablename, policyname, roles from pg_policies where schemaname = 'public' order by 1, 2;
```

Then, with two test accounts in the app (Phase 29 onward), confirm one can't read the other's
rows.

## Changing the schema later

1. `pnpm db:new <name>` creates `supabase/migrations/<timestamp>_<name>.sql`. Write the change
   there; never edit a migration that's already been pushed.
2. Keep the desktop SQLite migration (`apps/desktop/src-tauri/migrations/`) in step for synced
   tables.
3. Before anything destructive (dropping or renaming a column, rewriting data), download a
   backup (Database › Backups), then `pnpm db:push:dry`, then `pnpm db:push`.
