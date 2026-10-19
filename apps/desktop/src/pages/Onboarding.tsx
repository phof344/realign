import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { GLOW_ALPHA, type GlowIntensity } from "@realign/posture-core";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import CameraPreview from "@/components/CameraPreview";
import { useCamera } from "@/camera/use-camera";
import { useNudges } from "@/nudges/nudge-manager";
import { useReminderSettings } from "@/reminders/reminder-manager";
import { useAppStore } from "@/store/app-store";
import { cn } from "@/lib/utils";
import Calibration from "./Calibration";

// Steps 4–5 of the roadmap (framing check + calibration) are one screen: the calibration wizard.
const STEPS = ["welcome", "how", "camera", "calibrate", "goals", "nudge", "login", "done"] as const;
type Step = (typeof STEPS)[number];

function Mark() {
  return (
    <div
      className="grid size-12 place-content-center gap-1.5 rounded-xl bg-gradient-to-br from-[#14a597] to-[#006a61]"
      aria-hidden="true"
    >
      <i className="block size-2.5 rounded-full bg-white" />
      <i className="block size-2.5 rounded-full bg-white" />
    </div>
  );
}

function Toggle({
  id,
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3",
        disabled && "opacity-50",
        checked && !disabled && "border-primary",
      )}
    >
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-4 accent-primary"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

/** First-run setup (Phase 19, user-flows §1). Skippable; resumes where it was left. */
export default function Onboarding() {
  const navigate = useNavigate();
  const app = useAppStore();
  const { camera, state: cam } = useCamera();
  const { settings: nudge, nudges } = useNudges();
  const { settings: rem, reminders } = useReminderSettings();
  const [step, setStep] = useState<Step>(STEPS[Math.min(app.onboarding.step, STEPS.length - 1)]!);
  const [goals, setGoals] = useState({ posture: true, eyes: true, water: true, breaks: true });
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const live = cam.status === "live";
  const index = STEPS.indexOf(step);

  useEffect(() => {
    isEnabled().then(setAutostart, () => setAutostart(null));
  }, []);

  const go = (next: Step) => {
    setStep(next);
    app.setOnboarding({ step: STEPS.indexOf(next) });
  };
  const nextStep = () => go(STEPS[Math.min(index + 1, STEPS.length - 1)]!);

  const finish = () => {
    app.setOnboarding({ done: true, step: 0 });
    app.setTipsDone(false); // first-day tips on the next screen
    navigate("/today", { replace: true });
  };

  const applyGoals = () => {
    const posture = goals.posture && live;
    nudges.updateSettings({ glow: posture && nudge.glow, toast: posture && nudge.toast });
    reminders.updateSettings({
      break: { ...rem.break, enabled: goals.breaks },
      eye: { ...rem.eye, enabled: goals.eyes },
      water: { ...rem.water, enabled: goals.water },
    });
    nextStep();
  };

  const toggleAutostart = async (on: boolean) => {
    try {
      await (on ? enable() : disable());
      setAutostart(await isEnabled());
    } catch {
      setAutostart(null);
    }
  };

  if (step === "calibrate") {
    return (
      <div className="min-h-screen">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 pt-4 text-sm">
          <Button variant="ghost" size="sm" onClick={() => go("camera")}>
            ← Back
          </Button>
          <Button variant="ghost" size="sm" onClick={() => go("goals")}>
            Skip calibration
          </Button>
        </div>
        <Calibration onFinished={() => go("goals")} />
      </div>
    );
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-2xl content-center gap-5 p-6">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={cn("h-1.5 w-6 rounded-full", i <= index ? "bg-primary" : "bg-border")}
            />
          ))}
        </div>
        {step !== "done" && (
          <Button variant="ghost" size="sm" onClick={finish}>
            Skip setup
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="grid gap-5 p-6">
          {step === "welcome" && (
            <div className="grid justify-items-center gap-4 text-center">
              <Mark />
              <h1 className="text-2xl font-bold">
                Hi! Welcome to Re<span className="text-primary">:</span>Align
              </h1>
              <p className="max-w-md text-sm text-muted-foreground">
                Re:Align watches your posture while you study and nudges you gently, without
                breaking your focus. Setup takes about 2 minutes.
              </p>
              <Button onClick={nextStep}>Get started</Button>
            </div>
          )}

          {step === "how" && (
            <div className="grid gap-4">
              <h1 className="text-xl font-bold">How Re:Align works</h1>
              <p className="text-sm text-muted-foreground">
                Your webcam watches your posture. If you slouch for a while, the edges of your
                screen glow softly. No alarms, no pop-ups over your work.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ["On-device AI", "Video never leaves your PC."],
                  ["Only numbers saved", "A posture score per minute. No photos, ever."],
                  ["You're in control", "Pause from the tray any time."],
                ].map(([title, body]) => (
                  <div key={title} className="rounded-lg bg-muted p-3">
                    <p className="text-xs font-semibold text-muted-foreground">{title}</p>
                    <p className="text-sm">{body}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => go("welcome")}>
                  Back
                </Button>
                <Button
                  onClick={() => {
                    app.recordConsent();
                    void camera.start();
                    go("camera");
                  }}
                >
                  Turn on camera
                </Button>
              </div>
            </div>
          )}

          {step === "camera" && (
            <div className="grid gap-4">
              <h1 className="text-xl font-bold">Camera</h1>
              <CameraPreview className="max-w-md" skeleton={false} />
              <p className="text-sm" aria-live="polite">
                {live
                  ? `Camera on ✓ ${cam.activeLabel ?? ""}`
                  : cam.status === "starting"
                    ? "Turning on the camera…"
                    : (cam.error?.message ?? "The camera is off.")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => go("how")}>
                  Back
                </Button>
                {live ? (
                  <Button onClick={() => go("calibrate")}>Continue</Button>
                ) : (
                  <>
                    <Button variant="outline" onClick={() => void camera.start()}>
                      Try again
                    </Button>
                    <Button variant="outline" onClick={() => go("goals")}>
                      Continue without camera
                    </Button>
                  </>
                )}
              </div>
              {!live && (
                <p className="text-xs text-muted-foreground">
                  Without a camera you still get break, eye-rest and water reminders.
                </p>
              )}
            </div>
          )}

          {step === "goals" && (
            <div className="grid gap-4">
              <h1 className="text-xl font-bold">What should Re:Align help with?</h1>
              <div className="grid gap-2 sm:grid-cols-2">
                <Toggle
                  id="goal-posture"
                  label="Posture"
                  hint={live ? "Gentle nudges when you slouch." : "Needs the camera."}
                  checked={goals.posture && live}
                  disabled={!live}
                  onChange={(posture) => setGoals({ ...goals, posture })}
                />
                <Toggle
                  id="goal-breaks"
                  label="Breaks"
                  hint="A short break every 50 minutes."
                  checked={goals.breaks}
                  onChange={(breaks) => setGoals({ ...goals, breaks })}
                />
                <Toggle
                  id="goal-eyes"
                  label="Eyes"
                  hint="Rest your eyes every 20 minutes (20-20-20)."
                  checked={goals.eyes}
                  onChange={(eyes) => setGoals({ ...goals, eyes })}
                />
                <Toggle
                  id="goal-water"
                  label="Water"
                  hint="A nudge to drink if you forget."
                  checked={goals.water}
                  onChange={(water) => setGoals({ ...goals, water })}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => go(live ? "calibrate" : "camera")}>
                  Back
                </Button>
                <Button onClick={applyGoals}>Continue</Button>
              </div>
            </div>
          )}

          {step === "nudge" && (
            <div className="grid gap-4">
              <h1 className="text-xl font-bold">This is how a nudge looks</h1>
              <p className="text-sm text-muted-foreground">
                After a while of slouching, the edges of your screen glow softly. Clicks go right
                through it, and it fades when you sit up.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => nudges.previewGlow()}>
                  Show me the glow
                </Button>
                <div
                  className="inline-flex rounded-md bg-muted p-0.5 text-xs font-semibold"
                  role="group"
                  aria-label="Glow strength"
                >
                  {(Object.keys(GLOW_ALPHA) as GlowIntensity[]).map((g) => (
                    <button
                      key={g}
                      className={cn(
                        "rounded px-3 py-1 capitalize",
                        nudge.intensity === g ? "bg-card shadow-sm" : "text-muted-foreground",
                      )}
                      onClick={() => {
                        nudges.updateSettings({ intensity: g });
                        nudges.previewGlow();
                      }}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => go("goals")}>
                  Back
                </Button>
                <Button onClick={nextStep}>Looks good</Button>
              </div>
            </div>
          )}

          {step === "login" && (
            <div className="grid gap-4">
              <h1 className="text-xl font-bold">Start when you sign in?</h1>
              <Toggle
                id="onboarding-autostart"
                label="Start Re:Align at login"
                hint={
                  autostart === null
                    ? "Not available on this PC."
                    : "It starts quietly in the tray, so you never have to remember."
                }
                checked={autostart ?? false}
                disabled={autostart === null}
                onChange={(on) => void toggleAutostart(on)}
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => go("nudge")}>
                  Back
                </Button>
                <Button onClick={nextStep}>Continue</Button>
              </div>
            </div>
          )}

          {step === "done" && (
            <div className="grid justify-items-center gap-4 text-center">
              <Mark />
              <h1 className="text-2xl font-bold">You're all set ✨</h1>
              <p className="max-w-md text-sm text-muted-foreground">
                Re:Align lives in your tray now. Close this window any time; it keeps working
                quietly in the background.
              </p>
              <Button onClick={finish}>Open Re:Align</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
