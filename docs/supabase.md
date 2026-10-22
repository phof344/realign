# Supabase backend (Phase 28)

Re:Align uses **one** Supabase project for both development and production. That keeps it
simple and free, but it means every migration you push goes straight to real users' data. Use the
dry run, and take a backup before anything destructive.

| | |
| --- | --- |
| Project | **realign** |
| Reference ID | `mwwuwftqtqptbtnbyeuz` (URL `https://mwwuwftqtqptbtnbyeuz.supabase.co`) |
| Region | Northeast Asia (Seoul), ap-northeast-2 |
| Account | A separate Supabase account from the team's other projects (itapon, schoolfix) |
| GitHub integration | Not connected on purpose: migrations are pushed by hand after a dry run |

The Supabase CLI on a PC can only be logged in to one account at a time. If `pnpm exec supabase
projects list` doesn't show `realign`, run `pnpm exec supabase logout`, then `pnpm exec supabase
login` with the Re:Align account.

## What's in `supabase/`

- `config.toml`: CLI settings (project id `realign`).
- `migrations/20261019120000_initial_schema.sql`: the cloud copy of the desktop's synced tables
  (ROADMAP §6): devices, profile, settings, calibrations, sessions, posture_minutes,
  posture_days, reminders_log, water_log, achievements. Local-only tables (`sync_meta`,
  `entitlement`, `survey_answers`) are not in the cloud.
- `functions/delete-account/index.ts`: deletes the signed-in user's Auth account (Phase 31); all
  `public` rows cascade. Needs the `SUPABASE_SERVICE_ROLE_KEY` function secret.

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

## Status

`20261019120000_initial_schema.sql` was pushed on 2026-10-19 to a project that was empty
beforehand. A read-only check confirmed:

- 10 tables, all with RLS
- 40 policies, all for `authenticated` only
- 20 triggers and 10 pull indexes
- `anon` can't read any table
- the migration is recorded

`supabase db advisors` reported no issues.

Phase 31 adds no cloud schema change. Its `delete-account` Edge Function is written but **not
deployed yet**; see [Data rights](#data-rights-phase-31).

## Setting up a new PC

1. Log in with the Re:Align account and link the CLI from the repo root:

   ```bash
   pnpm exec supabase login
   ```

   ```bash
   pnpm db:link --project-ref mwwuwftqtqptbtnbyeuz
   ```

2. For a new migration (`pnpm db:new <name>`), preview it, then apply it:

   ```bash
   pnpm db:push:dry
   ```

   ```bash
   pnpm db:push
   ```

3. Copy **Project URL** and **anon public** key (Project Settings › API keys) into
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

## Sign-in (Phase 29)

The desktop app signs in with supabase-js using the **PKCE** flow. Every email link and the
Google flow come back through the `realign://auth-callback` deep link
(`tauri-plugin-deep-link`). Tokens are stored in the **Windows Credential Manager**
(`src-tauri/src/secure_store.rs`), split into chunks because one credential holds at most
2,560 bytes. Look for `com.realign.app` entries under Windows Credentials.

Auth settings are in `supabase/config.toml` and were pushed on 2026-10-19:

| Setting | Value |
| --- | --- |
| Site URL | `realign://auth-callback` |
| Redirect URLs | `realign://auth-callback`, `realign://auth-callback?type=recovery` |
| Minimum password length | 8 |
| Email confirmation | On (new accounts confirm before signing in) |

**Changing auth config:** edit `config.toml`, run `pnpm exec supabase config diff`, and push
with `pnpm exec supabase config push` only when the diff shows just your change. `config.toml`
is set to match the project's current values elsewhere (email frequency, OTP length, MFA, pooler,
vector storage), so a push doesn't silently reset them.

### Turning on Google sign-in (you)

1. In Google Cloud Console › APIs & Services:
   - Set up the **OAuth consent screen** (External; app name Re:Align; your support email).
   - Then **Credentials › Create credentials › OAuth client ID**:
     - Type: **Web application**
     - Authorised redirect URI: `https://mwwuwftqtqptbtnbyeuz.supabase.co/auth/v1/callback`
2. In the Supabase dashboard › Authentication › Sign In / Providers › **Google**: turn it on
   and paste the client ID and secret. Google isn't declared in `config.toml`, so a later
   `config push` won't switch it off.
3. In the app: Account › **Continue with Google** opens the browser and comes back signed in.

### Email sending

Supabase's built-in email service only sends a few emails an hour, and only to addresses in
your Supabase organization's team unless you set up custom SMTP (Authentication › Emails ›
SMTP settings). That's fine for development. Before testers sign up, configure an SMTP provider
(e.g. Resend or Brevo free tiers).

## Sync (Phase 30)

- **Local first:** the app writes to SQLite; triggers queue each changed row in `sync_outbox`.
  Every 5 minutes (and on Quit) queued rows are upserted, then rows changed since the last pull
  (`server_updated_at`) are downloaded and applied if they're newer than the local copy.
- **What syncs:** devices, profile (display name and goals, Phase 31), settings (minus per-PC
  keys listed in `sync_local_settings`), calibrations (each PC keeps its own active one),
  sessions, posture minutes, reminder and water logs, badges. **Not synced:** `posture_days`.
- **Account ownership:** the first account that signs in on a PC uploads that PC's existing data.
  Signing in with a different account afterwards pauses sync on that PC, so two people's data never
  mix.
- Code: `apps/desktop/src/sync/` (`tables.ts` has the per-table mapping) and migration
  `0004_sync_outbox.sql`; `0005_profile_sync.sql` adds the profile triggers. A new synced column
  needs both migrations (local and Supabase) and `tables.ts`.

## Data rights (Phase 31)

- **Profile:** one row per user (`id = auth.uid()`, enforced by `profile_is_own`) with
  `display_name` and `goals`. The app creates it on first sign-in; the avatar is initials only.
- **Export:** Settings › Privacy › Export my data dumps every local table to JSON, adds CSV files
  for sessions, posture minutes, reminders and water, and (when signed in) includes every synced
  cloud table. Files go to `Documents\Re-Align\realign-export-<stamp>\`.
- **Delete account:** deploy the function once, from the repo root, after confirming the linked
  project is `realign` (never itapon or schoolfix):

  ```bash
  pnpm exec supabase projects list
  pnpm exec supabase functions deploy delete-account
  ```

  Keep `SUPABASE_SERVICE_ROLE_KEY` set as a function secret (the hosted runtime normally provides
  it). The function accepts only the caller's own JWT and returns `{ "deleted": true }`. Deleting
  the Auth user removes every row through `on delete cascade`; no table needs a manual sweep.
- **Wipe this PC:** Account › Sign out › "Sign out and delete data", or the same offer after
  deletion, clears the synced tables, local-only tables, outbox and `sync_local` cursors. The next
  launch recreates the device row, and a new account can claim the PC.

