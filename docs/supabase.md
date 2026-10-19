# Supabase backend (Phase 28)

Re:Align uses the existing Supabase project **itapon-dev** (`svvbvkdkgduyphkkaiio`, Tokyo,
ap-northeast-1) for both development and production. That project also hosts another app
(Itapon) in the `public` schema, so Re:Align keeps entirely to itself:

- **All Re:Align tables are in the `realign` schema.** Nothing in `public` is created or changed.
- **Its own migration record:** migrations are applied with `pnpm db:apply` and recorded in
  `realign.schema_migrations`. **Never run `supabase db push` from this repo.** It would compare
  against Itapon's migration history and offer to "repair" it.
- **Shared sign-in pool:** both apps use the same `auth.users`. An Itapon account can sign in to
  Re:Align and the reverse; their data stays separate because every Re:Align row is tied to
  `auth.uid()`. Deleting a user removes their rows in both apps. If the apps need separate users
  later, move Re:Align to its own project.

## What's in `supabase/`

- `config.toml`: CLI settings. Don't `supabase config push` it: that would overwrite the shared
  project's settings (auth, API) with these local defaults.
- `migrations/`:
  - `20261019120000_initial_schema.sql`: the cloud copy of the desktop's synced tables
    (ROADMAP §6): devices, profile, settings, calibrations, sessions, posture_minutes,
    posture_days, reminders_log, water_log, achievements. The local-only tables (`sync_meta`,
    `entitlement`, `survey_answers`) aren't in the cloud.
  - `20261019130000_lock_schema_migrations.sql`: RLS on the migration record itself.

Every table has these columns:

| Column | Purpose |
| --- | --- |
| `user_id` | Owner. Defaults to the signed-in user (`auth.uid()`); can't be changed after insert |
| `updated_at` | Device time of the last change: **last-write-wins**. The server ignores an update older than the one it already has |
| `server_updated_at` | Server time of the last write, set by a trigger. Phase 30 pulls "everything since my last pull" with this, so a PC with a wrong clock can't hide changes |
| `deleted_at` | Soft delete, so deletions reach other PCs |
| `device_id` | Which PC wrote the row |

**Row Level Security** is on for every table. Signed-in users can select, insert, update and
delete only rows where `user_id = auth.uid()`. The `anon` role has no access at all. Each table
has a `(user_id, server_updated_at)` index for pulls, and the big tables also have time indexes.

## Status

Both migrations are applied to itapon-dev (2026-10-19). A read-only check confirmed:

- 10 tables with RLS, 40 policies and 20 triggers
- anon can't read; authenticated can write
- Itapon's 11 `public` tables and 12 migrations are unchanged

## Still to do (dashboard, before Phase 30)

1. **Expose the schema to the Data API:** Project Settings › Data API › Exposed schemas › add
   `realign` and save. Until then the app can't reach the tables, which is fine until sync
   (Phase 30). Do this in the dashboard, not with `supabase config push`.
2. Copy **Project URL** and the **anon / publishable key** (Project Settings › API keys) into
   `apps/desktop/.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Phase 29.
   The `service_role` / secret key bypasses RLS: never put it in the app or in git.

## Working with migrations

```bash
pnpm db:new <name>
```

```bash
pnpm db:apply:dry
```

```bash
pnpm db:apply
```

1. `pnpm db:new <name>` creates `supabase/migrations/<timestamp>_<name>.sql`. Write the change
   there, inside the `realign` schema only, and never edit a migration that's already applied.
2. Keep the desktop SQLite migrations (`apps/desktop/src-tauri/migrations/`) in step for synced
   tables.
3. `pnpm db:apply:dry` lists what would run; `pnpm db:apply` runs each pending file in one
   transaction and records it.
4. Before anything destructive (dropping or renaming a column, rewriting data), download a
   backup (Database › Backups). This one database also holds Itapon's data.

The CLI must be logged in (`pnpm exec supabase login`) and linked
(`pnpm exec supabase link --project-ref svvbvkdkgduyphkkaiio`); the link is stored in
`supabase/.temp/` (git-ignored).

## Checking RLS by hand

Automated cross-user RLS tests are deferred (tests are skipped for now). In the SQL editor:

```sql
select tablename, rowsecurity from pg_tables where schemaname = 'realign';
select tablename, policyname, roles from pg_policies where schemaname = 'realign' order by 1, 2;
```

From Phase 29 on, sign in with two test accounts and confirm neither can read the other's rows.
