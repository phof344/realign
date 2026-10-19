// Writes the updater manifest (latest.json) for one release (Phase 26).
// Usage: node scripts/update-manifest.mjs <version> <installer.exe> <out.json> [notes]
// The .sig next to the installer comes from `tauri build` with TAURI_SIGNING_PRIVATE_KEY set.
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const [version, installer, out, notes = ""] = process.argv.slice(2);
if (!version || !installer || !out) {
  console.error("usage: update-manifest.mjs <version> <installer.exe> <out.json> [notes]");
  process.exit(1);
}

const RELEASES = "https://github.com/alchemistUser/realign-releases/releases/download";
const signature = readFileSync(`${installer}.sig`, "utf8").trim();
const manifest = {
  version,
  notes: notes || `Re:Align ${version}`,
  pub_date: new Date().toISOString(),
  platforms: {
    "windows-x86_64": {
      signature,
      url: `${RELEASES}/v${version}/${encodeURIComponent(basename(installer))}`,
    },
  },
};
writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${out} for ${version}`);
