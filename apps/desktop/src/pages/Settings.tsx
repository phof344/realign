import { useEffect, useState } from "react";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import type { Sensitivity } from "@realign/posture-core";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
    </main>
  );
}
