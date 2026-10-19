#!/usr/bin/env bash
# Phase 2 spike launcher: stops any running copy, clears the metrics log, starts the
# release build with the given scenario. Blocks until the app exits (run it in background).
# Usage: spikes/run.sh "<SPIKE_AUTO>" [no-throttle] [extra chromium args]
set -u
EXE="$(dirname "$0")/../apps/desktop/src-tauri/target/release/desktop.exe"
LOG_DIR="${TEMP:-/tmp}/realign-spike"

taskkill //F //IM desktop.exe >/dev/null 2>&1 || true
sleep 2
mkdir -p "$LOG_DIR"
rm -f "$LOG_DIR/metrics.log"

export SPIKE_AUTO="$1"
[ "${2:-}" = "no-throttle" ] && export SPIKE_NO_THROTTLE=1
[ -n "${3:-}" ] && export SPIKE_EXTRA_ARGS="$3"
exec "$EXE"
