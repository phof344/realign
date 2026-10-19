# Phase 2 / Spike D — measure CPU, private memory and GPU use of the Tauri app
# plus every WebView2 child process it owns, averaged over a sampling window.
# Usage: powershell -File spikes/measure.ps1 -Seconds 60 -Label "lite gpu 3fps hidden"
param(
  [int]$Seconds = 60,
  [string]$Label = "",
  [string]$ExeName = "desktop.exe"
)

$root = Get-CimInstance Win32_Process -Filter "Name='$ExeName'" | Select-Object -First 1
if (-not $root) { Write-Output "ERROR: $ExeName is not running"; exit 1 }

# Collect the process tree under the app (WebView2 browser, renderer, GPU, utility processes).
$all = Get-CimInstance Win32_Process
$pids = [System.Collections.Generic.HashSet[int]]::new()
[void]$pids.Add([int]$root.ProcessId)
do {
  $added = $false
  foreach ($p in $all) {
    if ($pids.Contains([int]$p.ParentProcessId) -and $pids.Add([int]$p.ProcessId)) { $added = $true }
  }
} while ($added)

function CpuSeconds {
  $sum = 0.0
  foreach ($p in Get-Process -Id ([int[]]$pids) -ErrorAction SilentlyContinue) { $sum += $p.TotalProcessorTime.TotalSeconds }
  $sum
}
function PrivateMB {
  $sum = 0
  foreach ($p in Get-CimInstance Win32_PerfFormattedData_PerfProc_Process) {
    if ($pids.Contains([int]$p.IDProcess)) { $sum += [int64]$p.WorkingSetPrivate }
  }
  [math]::Round($sum / 1MB, 1)
}
function GpuPercent {
  try {
    $samples = (Get-Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction Stop).CounterSamples
    $sum = 0.0
    foreach ($s in $samples) {
      if ($s.InstanceName -match 'pid_(\d+)_' -and $pids.Contains([int]$Matches[1])) { $sum += $s.CookedValue }
    }
    [math]::Round($sum, 1)
  } catch { -1 }
}

$cores = [Environment]::ProcessorCount
$mem = @(); $gpu = @()
$cpu0 = CpuSeconds
$t0 = Get-Date
for ($i = 0; $i -lt $Seconds; $i += 5) {
  Start-Sleep -Seconds 5
  $mem += PrivateMB
  $gpu += GpuPercent
}
$elapsed = ((Get-Date) - $t0).TotalSeconds
$cpuPct = [math]::Round(((CpuSeconds) - $cpu0) / $elapsed / $cores * 100, 2)

$result = [pscustomobject]@{
  label        = $Label
  processes    = $pids.Count
  seconds      = [math]::Round($elapsed)
  cpu_pct      = $cpuPct
  mem_mb_avg   = [math]::Round(($mem | Measure-Object -Average).Average, 1)
  mem_mb_max   = ($mem | Measure-Object -Maximum).Maximum
  gpu3d_pct    = [math]::Round(($gpu | Measure-Object -Average).Average, 1)
}
$result | Format-List | Out-String | Write-Output
$result | ConvertTo-Json -Compress | Add-Content -Path (Join-Path $env:TEMP 'realign-spike\measurements.jsonl')
