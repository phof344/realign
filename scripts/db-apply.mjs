// Apply Re:Align's Supabase migrations to the linked project (Phase 28).
//
// The project (itapon-dev) is shared with another app that uses `supabase db push` and its
// migration history. Pushing ours through that history would mix the two apps, so Re:Align
// keeps its own record in realign.schema_migrations and applies files with `supabase db query`.
//
//   pnpm db:apply:dry   list what would run
//   pnpm db:apply       run pending migrations, each in one transaction
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DIR = "supabase/migrations";
const dryRun = process.argv.includes("--dry-run");
const tmp = mkdtempSync(join(tmpdir(), "realign-db-"));
let n = 0;

/** Run SQL on the linked project (via a file, so nothing is mangled by the shell). */
function query(sql) {
  const file = join(tmp, `q${n++}.sql`);
  writeFileSync(file, sql);
  const out = execFileSync(
    "pnpm",
    ["exec", "supabase", "db", "query", "--linked", "--output-format", "json", "-f", file],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], shell: process.platform === "win32" },
  );
  const json = JSON.parse(out.slice(out.indexOf("{")));
  if (json._tag === "Error") throw new Error(json.error?.message ?? out);
  return json.rows ?? [];
}

try {
  const [{ ready }] = query(
    "select to_regclass('realign.schema_migrations') is not null as ready;",
  );
  const applied = new Set(
    ready ? query("select version from realign.schema_migrations;").map((r) => r.version) : [],
  );

  const pending = readdirSync(DIR)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort()
    .filter((f) => !applied.has(f.slice(0, 14)));

  if (!pending.length) {
    console.log("Up to date: no pending Re:Align migrations.");
  } else {
    console.log(`${dryRun ? "Would apply" : "Applying"}:`);
    for (const f of pending) {
      console.log(`  ${f}`);
      if (dryRun) continue;
      const sql = readFileSync(join(DIR, f), "utf8");
      query(
        `begin;\n${sql}\ninsert into realign.schema_migrations (version) values ('${f.slice(0, 14)}');\ncommit;\n`,
      );
      console.log("    done");
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
