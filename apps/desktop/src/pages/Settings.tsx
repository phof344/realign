import { useEffect, useState } from "react";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import type { FocusState, GlowIntensity, Sensitivity } from "@realign/posture-core";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useNudges } from "@/nudges/nudge-manager";
import { usePostureMonitor } from "@/posture/posture-monitor";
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

/** Settings available so far. The full settings screen is Phase 18. */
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

function NudgeSettingsCard() {
  const { settings: s, focus, nudges } = useNudges();
  const set = nudges.updateSettings.bind(nudges);
  return (
    <Card>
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

export default function Settings() {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const { settings, monitor } = usePostureMonitor();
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
    <main className="mx-auto grid max-w-3xl gap-4 p-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">General</CardTitle>
        </CardHeader>
        <CardContent>
          <Row title="Theme">
            <Segmented<Theme>
              label="Theme"
              value={theme}
              options={["system", "light", "dark"]}
              onChange={setTheme}
            />
          </Row>
          <Row
            title="Start at login"
            hint="Re:Align starts quietly in the tray when you sign in to Windows."
          >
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Posture</CardTitle>
        </CardHeader>
        <CardContent>
          <Row
            title="Sensitivity"
            hint="Strict notices smaller changes; relaxed gives you more room."
          >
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
              onChange={(e) =>
                monitor.updateSettings({ minDurationMs: Number(e.target.value) * 1000 })
              }
            >
              {[10, 20, 30, 45, 60].map((s) => (
                <option key={s} value={s}>
                  {s} s
                </option>
              ))}
            </select>
          </Row>
        </CardContent>
      </Card>

      <NudgeSettingsCard />
    </main>
  );
}
