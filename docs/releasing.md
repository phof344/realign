# Releasing Re:Align (Phase 26)

## How it fits together

- **Installer:** NSIS, per-user install (no admin), WebView2 bootstrapper embedded. Built as
  `ReAlign_<version>_x64-setup.exe`.
- **Where it's published:** the **public** repo `alchemistUser/realign-releases`. The source repo
  is private, and testers' copies can't download from a private repo.
- **Updates:** `tauri-plugin-updater` checks `channel-<channel>/latest.json` in that repo a minute
  after start and every 6 hours. It shows "Update ready" and installs only when the user clicks.
  Every update is verified against the updater public key in `tauri.conf.json`.
- **Channels:**
  - A tag `vX.Y.Z-alpha.N` publishes to **alpha**.
  - `-beta.N` publishes to **beta** and alpha.
  - A plain `vX.Y.Z` publishes to **stable**, beta and alpha.
  - Users pick a channel in Settings › About › Updates. Pre-release builds default to their own
    channel.
- **Uninstall:** Windows Settings › Apps or the Start menu. Tauri's uninstaller has a "Delete
  the application data" checkbox: ticked removes settings, history, calibrations and logs;
  unticked keeps them for a reinstall. Our hook (`src-tauri/installer/hooks.nsh`) also removes
  the start-at-login entry.

## One-time setup

1. Create the public repo `alchemistUser/realign-releases` (it can be empty).
2. Create a fine-grained personal access token with **Contents: read and write** on that repo
   only. Save it as the secret `RELEASES_TOKEN` in the source repo.
3. Add the updater signing key as secrets:
   - `TAURI_SIGNING_PRIVATE_KEY`: the contents of `~/.tauri/realign-updater.key` on the
     machine that generated it
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: empty (the key was generated without one)

   **Back this key up somewhere safe** (a password manager). If it's lost, installed apps can
   never accept another update, and every tester has to reinstall by hand.
4. Optional: add the secret `SENTRY_DSN` (Phase 25) and the code-signing settings
   ([code-signing.md](code-signing.md)).

## Cutting a release

1. Set `"version"` in `apps/desktop/package.json`, e.g. `0.2.0-alpha.1`. `tauri.conf.json`
   reads it from there.
2. Move the CHANGELOG's Unreleased items under the new version.
3. Commit, then tag and push:

   ```bash
   git tag v0.2.0-alpha.1
   git push origin main v0.2.0-alpha.1
   ```

4. The **Release** workflow builds the installer and updater files, creates release
   `v0.2.0-alpha.1` in the releases repo, and updates `latest.json` on the `channel-*` releases.
5. Testers install from
   `https://github.com/alchemistUser/realign-releases/releases/latest` (stable), or from the
   release page you send them for alpha and beta.

## Building an installer locally

```bash
TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/realign-updater.key)" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" pnpm --filter @realign/desktop tauri build
```

The output is in `apps/desktop/src-tauri/target/release/bundle/nsis/`.
