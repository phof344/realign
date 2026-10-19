import { BREAK_PRESETS } from "@realign/posture-core";
import { Card, CardContent } from "@/components/ui/card";
import { useReminderSettings } from "@/reminders/reminder-manager";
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
          <Row title="Water" hint="Hydration reminders and a water log.">
            <span className="text-xs text-muted-foreground">Coming in Phase 17</span>
          </Row>
        </CardContent>
      </Card>
    </main>
  );
}
