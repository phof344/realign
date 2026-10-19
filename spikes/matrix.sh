#!/usr/bin/env bash
# Phase 2 / Spike D — run each configuration, let it settle, measure, record.
# Results append to $TEMP/realign-spike/measurements.jsonl (via measure.ps1).
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
LOG="${TEMP:-/tmp}/realign-spike/metrics.log"
SECS="${SECS:-45}"

run_case() { # label, SPIKE_AUTO, extra chromium args
  local label="$1" auto="$2" extra="${3:-}"
  bash "$HERE/run.sh" "$auto" "" "$extra" >/dev/null 2>&1 &
  for _ in $(seq 1 40); do grep -q -E "pose_loaded|pose_error|camera_error" "$LOG" 2>/dev/null && break; sleep 2; done
  sleep 10
  local renderer
  renderer=$(grep -m1 -o 'renderer="[^"]*"' "$LOG" | sed 's/renderer="ANGLE (\([^,]*\), \([^(]*\).*/\1 \2/')
  local tick
  tick=$(grep tick "$LOG" | tail -1 | cut -d' ' -f2-)
  powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$HERE/measure.ps1")" -Seconds "$SECS" -Label "$label | $renderer" | tr -s '\n'
  echo "  last tick: $tick"
  cp "$LOG" "${LOG%.log}-$(echo "$label" | tr ' /' '__').log"
  taskkill //F //IM desktop.exe >/dev/null 2>&1
  sleep 3
}

run_case "D1 lite GPU 5fps"  "model=lite;delegate=GPU;fps=5"
run_case "D2 lite GPU 3fps"  "model=lite;delegate=GPU;fps=3"
run_case "D3 lite GPU 15fps" "model=lite;delegate=GPU;fps=15"
run_case "D4 full GPU 5fps"  "model=full;delegate=GPU;fps=5"
run_case "D5 lite CPU 5fps"  "model=lite;delegate=CPU;fps=5"
run_case "D6 lite GPU 5fps low-power-gpu" "model=lite;delegate=GPU;fps=5" "--force_low_power_gpu"
echo MATRIX_DONE
