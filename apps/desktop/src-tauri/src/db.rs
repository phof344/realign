//! Local SQLite database: migrations and a backup before new migrations run.
//! The UI talks to it through tauri-plugin-sql (`src/db/` on the TypeScript side).

use std::fs;
use std::path::Path;

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_sql::{Migration, MigrationKind};

pub const DB_URL: &str = "sqlite:realign.db";
const DB_FILE: &str = "realign.db";
const BACKUPS_KEPT: usize = 3;

pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "initial schema",
            sql: include_str!("../migrations/0001_initial.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "session stats and heartbeat",
            sql: include_str!("../migrations/0002_session_stats.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "alpha survey answers",
            sql: include_str!("../migrations/0003_survey_answers.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "sync outbox and state",
            sql: include_str!("../migrations/0004_sync_outbox.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "profile sync triggers",
            sql: include_str!("../migrations/0005_profile_sync.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

/// Copy the database before this app version opens it (and runs any new migrations).
/// One backup per app version; only the newest few are kept.
pub fn backup_before_migrations<R: Runtime>(app: &AppHandle<R>) -> std::io::Result<()> {
    let Ok(dir) = app.path().app_config_dir() else {
        return Ok(());
    };
    let db = dir.join(DB_FILE);
    if !db.exists() {
        return Ok(()); // first run: nothing to protect
    }
    let version = app.package_info().version.to_string();
    let backup = dir.join(format!("{DB_FILE}.bak-v{version}"));
    if !backup.exists() {
        fs::copy(&db, &backup)?;
    }
    prune_backups(&dir)
}

fn prune_backups(dir: &Path) -> std::io::Result<()> {
    let prefix = format!("{DB_FILE}.bak-");
    let mut backups: Vec<_> = fs::read_dir(dir)?
        .filter_map(Result::ok)
        .filter(|e| e.file_name().to_string_lossy().starts_with(&prefix))
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    backups.sort_by_key(|(modified, _)| std::cmp::Reverse(*modified)); // newest first
    for (_, path) in backups.into_iter().skip(BACKUPS_KEPT) {
        fs::remove_file(path)?;
    }
    Ok(())
}
