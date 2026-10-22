import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { appConfigDir, join } from "@tauri-apps/api/path";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  ISSUE_INFO,
  ISSUES,
  type FocusState,
  type GlowIntensity,
  type Issue,
  type Sensitivity,
} from "@realign/posture-core";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCamera } from "@/camera/use-camera";
import { useNudges } from "@/nudges/nudge-manager";
import { usePose } from "@/pose/use-pose";
import { usePostureMonitor } from "@/posture/posture-monitor";
import { useReminderSettings } from "@/reminders/reminder-manager";
import { GOAL_OPTIONS, setStreakGoal, useProgress } from "@/achievements/progress";
import {
  getGpuInfo,
  GPU_LABELS,
  setGpuPreference,
  type GpuInfo,
  type GpuPreference,
} from "@/perf/gpu";
import { crashReportingAvailable } from "@/diagnostics/crash-reporting";
import { useAuth } from "@/account/auth";
import { useSync } from "@/sync/engine";
import { setAlphaSurveys, useAlphaSurveys } from "@/alpha/surveys";
import { resetAllSettings } from "@/settings/reset";
import { exportAllData, type ExportResult } from "@/privacy/export";
import {
  CHANNELS,
  checkForUpdate,
  installUpdate,
  setChannel,
  useUpdates,
  type Channel,
} from "@/updates/updates";
import { useAppStore, type Theme } from "@/store/app-store";
import { cn } from "@/lib/utils";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      className="inline-flex rounded-md bg-muted p-0.5 text-xs font-semibold"
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o}
          className={cn(
            "rounded px-3 py-1 capitalize",
            value === o ? "bg-card shadow-sm" : "text-muted-foreground",
          )}
          onClick={() => onChange(o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

const FOCUS_TEXT: Record<FocusState, string> = {
  ok: "Nudges can show right now.",
  fullscreen: "Muted: a fullscreen app is open.",
  presentation: "Muted: you're presenting.",
  dnd: "Muted: Windows Do Not Disturb is on.",
  locked: "Muted: your PC is locked.",
};

function Toggle({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <input
      id={id}
      type="checkbox"
      className="size-4 accent-primary"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-4">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const SECTIONS = [
  ["camera", "Camera"],
  ["posture", "Posture"],
  ["nudges", "Nudges"],
  ["reminders", "Reminders"],
  ["startup", "Startup & look"],
  ["privacy", "Privacy"],
  ["account", "Account"],
  ["about", "About"],
] as const;

function NudgeSettingsCard() {
  const { settings: s, focus, nudges } = useNudges();
  const set = nudges.updateSettings.bind(nudges);
  return (
    <Card id="nudges" className="scroll-mt-4">
      <CardHeader>
        <CardTitle className="text-base">Nudges</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="pb-2 text-xs text-muted-foreground" data-testid="nudge-focus">
          {FOCUS_TEXT[focus]} The tray icon always shows your posture colour.
        </p>
        <Row title="Screen-edge glow" hint="After 20 s of poor posture. Never covers your work.">
          <div className="flex items-center gap-3">
            <Button size="sm" variant="outline" onClick={() => nudges.previewGlow()}>
              Preview glow
            </Button>
            <Toggle id="nudge-glow" checked={s.glow} onChange={(glow) => set({ glow })} />
          </div>
        </Row>
        <Row title="Glow strength">
          <Segmented<GlowIntensity>
            label="Glow strength"
            value={s.intensity}
            options={["soft", "medium", "strong"]}
            onChange={(intensity) => set({ intensity })}
          />
        </Row>
        <Row title="Quiet toast with a tip" hint="After 40 s, at most one every 5 minutes.">
          <div className="flex items-center gap-3">
            <Button size="sm" variant="outline" onClick={() => void nudges.testToast()}>
              Send a test
            </Button>
            <Toggle id="nudge-toast" checked={s.toast} onChange={(toast) => set({ toast })} />
          </div>
        </Row>
        <Row title="Soft chime" hint="After 60 s. Off by default.">
          <Toggle id="nudge-chime" checked={s.chime} onChange={(chime) => set({ chime })} />
        </Row>
        <Row title="Focus mode" hint="Glow only: no toasts or sound.">
          <Toggle
            id="nudge-focus-mode"
            checked={s.focusMode}
            onChange={(focusMode) => set({ focusMode })}
          />
        </Row>
        <Row title="Quiet hours" hint="Tray colour only during these hours.">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <input
              id="quiet-start"
              type="time"
              className="h-8 rounded-md border bg-card px-2"
              value={s.quietHours.start}
              disabled={!s.quietHours.enabled}
              onChange={(e) => set({ quietHours: { ...s.quietHours, start: e.target.value } })}
            />
            <span className="text-muted-foreground">to</span>
            <input
              id="quiet-end"
              type="time"
              className="h-8 rounded-md border bg-card px-2"
              value={s.quietHours.end}
              disabled={!s.quietHours.enabled}
              onChange={(e) => set({ quietHours: { ...s.quietHours, end: e.target.value } })}
            />
            <Toggle
              id="quiet-enabled"
              checked={s.quietHours.enabled}
              onChange={(enabled) => set({ quietHours: { ...s.quietHours, enabled } })}
            />
          </div>
        </Row>
      </CardContent>
    </Card>
  );
}

/** GPU for analysis: battery vs memory trade-off (docs/spikes.md, Spike D). */
function GpuRow() {
  const [info, setInfo] = useState<GpuInfo | null>(null);
  const [chosen, setChosen] = useState<GpuPreference | null>(null);
  useEffect(() => {
    getGpuInfo().then(
      (i) => {
        setInfo(i);
        setChosen(i.preference);
      },
      (e: unknown) => console.error("Reading the GPU setting failed", e),
    );
  }, []);
  if (!info || !chosen) return null;

  const change = (p: GpuPreference) => {
    setChosen(p);
    setGpuPreference(p).catch((e: unknown) => console.error("Saving the GPU setting failed", e));
  };
  const now = info.lowPowerInUse ? "integrated GPU" : "Windows' choice of GPU";
  return (
    <Row
      title="Graphics for analysis"
      hint={
        chosen === info.preference
          ? `Using the ${now}. Integrated saves battery on laptops with two GPUs but uses more memory.`
          : "Takes effect the next time Re:Align starts."
      }
    >
      <select
        id="settings-gpu"
        className="h-8 rounded-md border bg-card px-2 text-sm"
        value={chosen}
        onChange={(e) => change(e.target.value as GpuPreference)}
      >
        {(Object.keys(GPU_LABELS) as GpuPreference[]).map((p) => (
          <option key={p} value={p}>
            {GPU_LABELS[p]}
          </option>
        ))}
      </select>
    </Row>
  );
}

function CameraSection() {
  const { camera, state } = useCamera();
  const { state: pose } = usePose();
  const batterySaver = useAppStore((a) => a.camera.batterySaver);
  const onBattery = useAppStore((a) => a.onBattery);
  const setCamera = useAppStore((a) => a.setCamera);
  return (
    <Section id="camera" title="Camera">
      <Row title="Camera" hint="Remembered on this PC.">
        <div className="flex items-center gap-2">
          <select
            id="settings-camera"
            className="h-8 max-w-56 rounded-md border bg-card px-2 text-sm"
            value={state.preferredId ?? ""}
            onChange={(e) => void camera.selectDevice(e.target.value || null)}
          >
            <option value="">System default</option>
            {state.devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => void camera.refreshDevices()}>
            Refresh
          </Button>
        </div>
      </Row>
      <Row
        title="Battery saver"
        hint={`On battery, analyse at the low rate even with the window open.${
          onBattery ? " You're on battery now." : ""
        }`}
      >
        <Toggle
          id="settings-battery-saver"
          checked={batterySaver}
          onChange={(on) => setCamera({ batterySaver: on })}
        />
      </Row>
      <GpuRow />
      <p className="pt-2 text-xs text-muted-foreground tabular-nums">
        Analysing {pose.fps} frames a second right now: 15 with the window open, 5 in the tray or on
        battery saver, 2 while your posture is steady or you're away. Paused while the PC is locked
        or the screen is off.
      </p>
    </Section>
  );
}

function PostureSection() {
  const { settings, monitor } = usePostureMonitor();
  const { goal } = useProgress();
  const toggleIssue = (issue: Issue, on: boolean) =>
    monitor.updateSettings({
      ignoredIssues: on
        ? settings.ignoredIssues.filter((i) => i !== issue)
        : [...settings.ignoredIssues, issue],
    });
  return (
    <Section id="posture" title="Posture">
      <Row title="Sensitivity" hint="Strict notices smaller changes; relaxed gives you more room.">
        <Segmented<Sensitivity>
          label="Sensitivity"
          value={settings.sensitivity}
          options={["relaxed", "balanced", "strict"]}
          onChange={(sensitivity) => monitor.updateSettings({ sensitivity })}
        />
      </Row>
      <Row title="Wait before nudging" hint="How long a slouch has to last first.">
        <select
          id="settings-wait"
          className="h-8 rounded-md border bg-card px-2 text-sm"
          value={settings.minDurationMs / 1000}
          onChange={(e) => monitor.updateSettings({ minDurationMs: Number(e.target.value) * 1000 })}
        >
          {[10, 20, 30, 45, 60].map((s) => (
            <option key={s} value={s}>
              {s} s
            </option>
          ))}
        </select>
      </Row>
      <Row title="What to watch for" hint="Turn off anything that's normal for your setup.">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {ISSUES.map((issue) => (
            <label key={issue} className="flex items-center gap-1.5 text-sm">
              <Toggle
                id={`settings-issue-${issue}`}
                checked={!settings.ignoredIssues.includes(issue)}
                onChange={(on) => toggleIssue(issue, on)}
              />
              {ISSUE_INFO[issue].label}
            </label>
          ))}
        </div>
      </Row>
      <Row
        title="Daily goal"
        hint="Share of monitored time in good posture for a day to count toward your streak."
      >
        <select
          id="settings-streak-goal"
          className="h-8 rounded-md border bg-card px-2 text-sm"
          value={goal.goodPct}
          onChange={(e) => setStreakGoal(Number(e.target.value))}
        >
          {GOAL_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {p}% good
            </option>
          ))}
        </select>
      </Row>
      <Row title="Calibration" hint="Redo it after moving your desk, camera or chair.">
        <Button size="sm" variant="outline" asChild>
          <Link to="/calibrations?new=1">Recalibrate</Link>
        </Button>
      </Row>
    </Section>
  );
}

function RemindersSection() {
  const { settings: r } = useReminderSettings();
  const min = (ms: number) => Math.round(ms / 60_000);
  const top = [
    r.break.enabled ? `Breaks every ${min(r.break.everyMs)} min` : "Breaks off",
    r.eye.enabled ? `eye rest every ${min(r.eye.everyMs)} min` : "eye rest off",
  ].join(" · ");
  const bottom = [
    r.water.enabled ? `Water after ${min(r.water.afterMs)} min without a drink` : "Water off",
    r.stretchesInBreaks ? "stretches offered with breaks" : "no stretch offer",
  ].join(" · ");
  return (
    <Section id="reminders" title="Reminders">
      <Row title={top} hint={bottom}>
        <Button size="sm" variant="outline" asChild>
          <Link to="/reminders">Edit reminders</Link>
        </Button>
      </Row>
    </Section>
  );
}

function StartupSection() {
  const navigate = useNavigate();
  const setOnboarding = useAppStore((s) => s.setOnboarding);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const [autostart, setAutostart] = useState<boolean | null>(null);

  useEffect(() => {
    isEnabled().then(setAutostart, () => setAutostart(null));
  }, []);

  async function toggleAutostart(on: boolean) {
    try {
      await (on ? enable() : disable());
      setAutostart(await isEnabled());
    } catch {
      setAutostart(null);
    }
  }

  return (
    <Section id="startup" title="Startup & look">
      <Row title="Start at login" hint="Re:Align starts quietly in the tray when you sign in.">
        <label className="flex items-center gap-2 text-sm">
          <input
            id="settings-autostart"
            type="checkbox"
            className="size-4 accent-primary"
            checked={autostart ?? false}
            disabled={autostart === null}
            onChange={(e) => void toggleAutostart(e.target.checked)}
          />
          {autostart === null ? "Unavailable" : autostart ? "On" : "Off"}
        </label>
      </Row>
      <Row title="Theme">
        <Segmented<Theme>
          label="Theme"
          value={theme}
          options={["system", "light", "dark"]}
          onChange={setTheme}
        />
      </Row>
      <Row title="Setup" hint="Go through the first-run steps again (camera, calibration, goals).">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setOnboarding({ done: false, step: 0 });
            navigate("/welcome");
          }}
        >
          Run setup again
        </Button>
      </Row>
    </Section>
  );
}

function PrivacySection() {
  const privacy = useAppStore((a) => a.privacy);
  const setPrivacy = useAppStore((a) => a.setPrivacy);
  const pausedUntil = useAppStore((a) => a.pausedUntil);
  const pauseFor = useAppStore((a) => a.pauseFor);
  const pauseUntilTomorrow = useAppStore((a) => a.pauseUntilTomorrow);
  const resume = useAppStore((a) => a.resume);
  const until = pausedUntil
    ? new Date(pausedUntil).toLocaleString([], {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  return (
    <Section id="privacy" title="Privacy">
      <p className="pb-2 text-sm">
        Video never leaves your PC. Re:Align saves only numbers, like one posture score per minute,
        never images.
      </p>
      <Row
        title="Pause the camera"
        hint={until ? `Paused until ${until}.` : "The camera light goes off straight away."}
      >
        {until ? (
          <Button size="sm" onClick={resume}>
            Resume now
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => pauseFor(15 * 60_000)}>
              15 min
            </Button>
            <Button size="sm" variant="outline" onClick={() => pauseFor(60 * 60_000)}>
              1 hour
            </Button>
            <Button size="sm" variant="outline" onClick={pauseUntilTomorrow}>
              Until tomorrow
            </Button>
          </div>
        )}
      </Row>
      <Row
        title="Send crash reports"
        hint={`Error details with your name, paths and emails removed. No camera data, ever. Off by default.${
          crashReportingAvailable
            ? ""
            : " (Not set up in this build: errors only go to the local log.)"
        }`}
      >
        <Toggle
          id="settings-crash-reports"
          checked={privacy.crashReports}
          onChange={(crashReports) => setPrivacy({ crashReports })}
        />
      </Row>
      <AlphaRow />
      <ExportRow />
    </Section>
  );
}

function ExportRow() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await exportAllData());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="border-b py-3 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Export my data</p>
          <p className="text-xs text-muted-foreground">
            Every saved number, as JSON, plus CSV for sessions, minutes, reminders and water. Your
            cloud copy is included when you're signed in.
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void run()}>
          {busy ? "Exporting…" : "Export my data"}
        </Button>
      </div>
      {error && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          Couldn't export: {error}
        </p>
      )}
      {result && (
        <div className="mt-2 grid gap-2 text-xs text-muted-foreground">
          <p className="break-all" role="status">
            Saved to {result.folder}
            {result.cloudIncluded ? " (local and cloud)" : " (local only)"}.
          </p>
          {result.warnings.length > 0 && (
            <p className="text-destructive">
              Some cloud tables couldn't be read: {result.warnings.join("; ")}
            </p>
          )}
          <div>
            <Button size="sm" variant="outline" onClick={() => void revealItemInDir(result.folder)}>
              Open folder
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function AboutSection() {
  const [version, setVersion] = useState<string | null>(null);
  const [dbPath, setDbPath] = useState<string | null>(null);
  useEffect(() => {
    getVersion().then(setVersion, () => {});
    appConfigDir()
      .then((dir) => join(dir, "realign.db"))
      .then(setDbPath, () => {});
  }, []);
  return (
    <Section id="about" title="About">
      <Row title={`Re:Align ${version ?? ""}`} hint="Wellness guidance, not a medical device.">
        <span />
      </Row>
      <UpdatesRow />
      <StartupRow />
      <LogsRow />
      <Row title="Your data" hint={dbPath ?? "…"}>
        <Button
          size="sm"
          variant="outline"
          disabled={!dbPath}
          onClick={() => {
            if (dbPath) void revealItemInDir(dbPath);
          }}
        >
          Show in folder
        </Button>
      </Row>
    </Section>
  );
}

function AlphaRow() {
  const { enabled } = useAlphaSurveys();
  return (
    <Row
      title="Alpha questions"
      hint="Now and then, a one-tap 'Was that nudge disruptive?' (at most twice a day), plus the Alpha survey page. Answers stay on this PC until you send them."
    >
      <Toggle id="settings-alpha-surveys" checked={enabled} onChange={setAlphaSurveys} />
    </Row>
  );
}

function AccountSection() {
  const auth = useAuth();
  const sync = useSync();
  const syncLine =
    sync.phase === "idle"
      ? "Synced across your PCs."
      : sync.phase === "syncing"
        ? "Syncing…"
        : sync.phase === "offline"
          ? "Offline: changes wait on this PC."
          : (sync.message ?? "Sync paused.");
  const [title, hint] =
    auth.status === "signed-in"
      ? [`Signed in as ${auth.user?.email ?? "you"}`, syncLine]
      : auth.status === "unavailable"
        ? ["Accounts not set up", "This build has no Supabase project configured."]
        : ["Not signed in", "Optional. Sign in to sync settings and history across your PCs."];
  return (
    <Section id="account" title="Account">
      <Row title={title} hint={hint}>
        <Button size="sm" variant="outline" asChild>
          <Link to="/account">{auth.status === "signed-in" ? "Manage" : "Go to Account"}</Link>
        </Button>
      </Row>
    </Section>
  );
}

function UpdatesRow() {
  const { channel, status } = useUpdates();
  const line =
    status.kind === "checking"
      ? "Checking…"
      : status.kind === "up-to-date"
        ? "You're on the latest version."
        : status.kind === "available"
          ? `Version ${status.info.version} is available.`
          : status.kind === "installing"
            ? `Installing ${status.info.version}…`
            : status.kind === "error"
              ? status.message
              : "Checked a minute after start and every 6 hours. Nothing installs without your OK.";
  return (
    <Row title="Updates" hint={line}>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="settings-update-channel"
          aria-label="Update channel"
          className="h-8 rounded-md border bg-card px-2 text-sm"
          value={channel}
          onChange={(e) => setChannel(e.target.value as Channel)}
        >
          {CHANNELS.map(([c, label]) => (
            <option key={c} value={c}>
              {label}
            </option>
          ))}
        </select>
        {status.kind === "available" ? (
          <Button size="sm" onClick={() => void installUpdate()}>
            Install and restart
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={status.kind === "checking" || status.kind === "installing"}
            onClick={() => void checkForUpdate()}
          >
            Check now
          </Button>
        )}
      </div>
    </Row>
  );
}

function LogsRow() {
  return (
    <Row title="Logs & feedback" hint="Logs stay on this PC unless you attach them to a report.">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void invoke<string>("log_folder")
              .then((dir) => revealItemInDir(dir))
              .catch((e: unknown) => console.error("Opening the log folder failed", e))
          }
        >
          Show logs
        </Button>
        <Button size="sm" asChild>
          <Link to="/feedback">Send feedback</Link>
        </Button>
      </div>
    </Row>
  );
}

function StartupRow() {
  const [t, setT] = useState<{ trayMs: number | null; uiMs: number | null } | null>(null);
  useEffect(() => {
    invoke<{ trayMs: number | null; uiMs: number | null }>("startup_times").then(setT, () => {});
  }, []);
  if (!t?.trayMs) return null;
  const s = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
  return (
    <Row
      title="Last start"
      hint={`Tray ready in ${s(t.trayMs)}${t.uiMs ? `, window ready in ${s(t.uiMs)}` : ""}.`}
    >
      <span />
    </Row>
  );
}

function ResetCard() {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Reset to defaults</p>
          <p className="text-xs text-muted-foreground">
            {done
              ? "Done. Every setting is back to its default."
              : "Every setting here and on Reminders. Your calibrations and history stay."}
          </p>
        </div>
        {confirming ? (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                resetAllSettings();
                setConfirming(false);
                setDone(true);
              }}
            >
              Yes, reset
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
            Reset to defaults
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** Every setting in one place (Phase 18). Changes apply immediately and are saved to SQLite. */
export default function Settings() {
  return (
    <main className="mx-auto grid max-w-3xl gap-4 p-6">
      <div className="grid gap-3">
        <h1 className="text-2xl font-bold">Settings</h1>
        <nav
          className="flex flex-wrap gap-1.5 text-xs font-semibold"
          aria-label="Settings sections"
        >
          {SECTIONS.map(([id, label]) => (
            <button
              key={id}
              className="rounded-full bg-muted px-3 py-1 text-muted-foreground hover:text-foreground"
              onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
      <CameraSection />
      <PostureSection />
      <NudgeSettingsCard />
      <RemindersSection />
      <StartupSection />
      <PrivacySection />
      <AccountSection />
      <AboutSection />
      <ResetCard />
    </main>
  );
}
