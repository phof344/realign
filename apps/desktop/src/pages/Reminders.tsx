import { BREAK_PRESETS } from "@realign/posture-core";
import { Card, CardContent } from "@/components/ui/card";
import { useReminderSettings } from "@/reminders/reminder-manager";
import { useAppStore, waterGoalMl } from "@/store/app-store";
import { cn } from "@/lib/utils";

const MIN = 60_000;
type Preset = keyof typeof BREAK_PRESETS | "custom";

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

function MinutesInput({
  id,
  value,
  onChange,
  disabled,
  min = 1,
  max = 180,
}: {
  id: string;
  value: number;
  onChange: (minutes: number) => void;
  disabled?: boolean;
  min?: number;
  max?: number;
}) {
  return (
    <label className="flex items-center gap-1.5 text-sm">
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        className="h-8 w-16 rounded-md border bg-card px-2 tabular-nums"
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value));
          if (n >= min && n <= max) onChange(n);
        }}
      />
      <span className="text-muted-foreground">min</span>
    </label>
  );
}

/** Break, 20-20-20 and stretch reminders (wireframe: Reminders). */
export default function Reminders() {
  const { settings: s, reminders } = useReminderSettings();
  const hydration = useAppStore((a) => a.hydration);
  const setHydration = useAppStore((a) => a.setHydration);
  const set = reminders.updateSettings.bind(reminders);
  const preset: Preset =
    (Object.keys(BREAK_PRESETS) as (keyof typeof BREAK_PRESETS)[]).find(
      (k) =>
        BREAK_PRESETS[k].everyMs === s.break.everyMs &&
        BREAK_PRESETS[k].breakMs === s.break.breakMs,
    ) ?? "custom";

  return (
    <main className="mx-auto grid max-w-3xl gap-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Reminders</h1>
        <p className="text-sm text-muted-foreground">
          Every reminder waits while you're in fullscreen, presenting or in quiet hours.
        </p>
      </div>
      <Card>
        <CardContent>
          <Row
            title="Breaks"
            hint={`After ${Math.round(s.break.everyMs / MIN)} min of sitting, take ${Math.round(s.break.breakMs / MIN)} min. Getting up for 5 min or more counts.`}
          >
            <div
              className="inline-flex rounded-md bg-muted p-0.5 text-xs font-semibold"
              role="group"
              aria-label="Break rhythm"
            >
              {(["50/10", "25/5", "custom"] as Preset[]).map((p) => (
                <button
                  key={p}
                  className={cn(
                    "rounded px-3 py-1",
                    preset === p ? "bg-card shadow-sm" : "text-muted-foreground",
                  )}
                  onClick={() =>
                    p !== "custom" && set({ break: { ...s.break, ...BREAK_PRESETS[p] } })
                  }
                >
                  {p === "custom" ? "Custom" : p}
                </button>
              ))}
            </div>
            <input
              id="reminder-break"
              type="checkbox"
              className="size-4 accent-primary"
              checked={s.break.enabled}
              onChange={(e) => set({ break: { ...s.break, enabled: e.target.checked } })}
            />
          </Row>
          {preset === "custom" && (
            <Row title="Custom rhythm" hint="Sit for, then break for.">
              <MinutesInput
                id="reminder-break-every"
                value={Math.round(s.break.everyMs / MIN)}
                onChange={(m) => set({ break: { ...s.break, everyMs: m * MIN } })}
              />
              <MinutesInput
                id="reminder-break-length"
                value={Math.round(s.break.breakMs / MIN)}
                max={60}
                onChange={(m) => set({ break: { ...s.break, breakMs: m * MIN } })}
              />
            </Row>
          )}
          <Row
            title="Eye rest (20-20-20)"
            hint="Every 20 min, look about 6 m away for 20 s. A small countdown appears in the corner."
          >
            <MinutesInput
              id="reminder-eye-every"
              value={Math.round(s.eye.everyMs / MIN)}
              max={60}
              disabled={!s.eye.enabled}
              onChange={(m) => set({ eye: { ...s.eye, everyMs: m * MIN } })}
            />
            <input
              id="reminder-eye"
              type="checkbox"
              className="size-4 accent-primary"
              checked={s.eye.enabled}
              onChange={(e) => set({ eye: { ...s.eye, enabled: e.target.checked } })}
            />
          </Row>
          <Row title="Stretches" hint="Offer a short guided stretch with each break reminder.">
            <input
              id="reminder-stretch"
              type="checkbox"
              className="size-4 accent-primary"
              checked={s.stretchesInBreaks}
              onChange={(e) => set({ stretchesInBreaks: e.target.checked })}
            />
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Row
            title="Water reminder"
            hint="Only when you're at your desk, below today's goal and haven't logged for a while."
          >
            <MinutesInput
              id="reminder-water-after"
              value={Math.round(s.water.afterMs / MIN)}
              min={15}
              disabled={!s.water.enabled}
              onChange={(m) => set({ water: { ...s.water, afterMs: m * MIN } })}
            />
            <input
              id="reminder-water"
              type="checkbox"
              className="size-4 accent-primary"
              checked={s.water.enabled}
              onChange={(e) => set({ water: { ...s.water, enabled: e.target.checked } })}
            />
          </Row>
          <Row
            title="Daily goal"
            hint={
              hydration.goalMode === "weight"
                ? hydration.weightKg
                  ? `About 33 ml per kg: ${(waterGoalMl(hydration) / 1000).toFixed(2)} L a day.`
                  : "Enter your weight to work out a goal."
                : "Set your own daily goal."
            }
          >
            <div
              className="inline-flex rounded-md bg-muted p-0.5 text-xs font-semibold"
              role="group"
              aria-label="Goal from"
            >
              {(["manual", "weight"] as const).map((m) => (
                <button
                  key={m}
                  className={cn(
                    "rounded px-3 py-1",
                    hydration.goalMode === m ? "bg-card shadow-sm" : "text-muted-foreground",
                  )}
                  onClick={() => setHydration({ goalMode: m })}
                >
                  {m === "manual" ? "Set it myself" : "From my weight"}
                </button>
              ))}
            </div>
            {hydration.goalMode === "manual" ? (
              <label className="flex items-center gap-1.5 text-sm">
                <input
                  id="water-goal"
                  type="number"
                  min={0.5}
                  max={5}
                  step={0.25}
                  className="h-8 w-20 rounded-md border bg-card px-2 tabular-nums"
                  value={hydration.goalMl / 1000}
                  onChange={(e) => {
                    const l = Number(e.target.value);
                    if (l >= 0.5 && l <= 5) setHydration({ goalMl: Math.round(l * 1000) });
                  }}
                />
                <span className="text-muted-foreground">L</span>
              </label>
            ) : (
              <label className="flex items-center gap-1.5 text-sm">
                <input
                  id="water-weight"
                  type="number"
                  min={30}
                  max={200}
                  className="h-8 w-20 rounded-md border bg-card px-2 tabular-nums"
                  value={hydration.weightKg ?? ""}
                  placeholder="55"
                  onChange={(e) => {
                    const kg = Math.round(Number(e.target.value));
                    setHydration({ weightKg: kg >= 30 && kg <= 200 ? kg : null });
                  }}
                />
                <span className="text-muted-foreground">kg</span>
              </label>
            )}
          </Row>
          <Row title="Cup size" hint="What one click logs: tray, Ctrl+Alt+W and the reminder card.">
            <select
              id="water-cup"
              className="h-8 rounded-md border bg-card px-2 text-sm"
              value={hydration.cupMl}
              onChange={(e) => setHydration({ cupMl: Number(e.target.value) })}
            >
              {[150, 200, 250, 330, 500].map((ml) => (
                <option key={ml} value={ml}>
                  {ml} ml
                </option>
              ))}
            </select>
          </Row>
        </CardContent>
      </Card>
    </main>
  );
}
