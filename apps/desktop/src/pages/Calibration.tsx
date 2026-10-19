import { useEffect, useEffectEvent, useState } from "react";
import {
  checkFraming,
  computeFrameMetrics,
  framingReady,
  HoldRecorder,
  type FramingCheck,
  type HoldStatus,
} from "@realign/posture-core";
import type { Baseline, PoseFrame } from "@realign/shared-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import CameraPreview from "@/components/CameraPreview";
import { useCamera } from "@/camera/use-camera";
import { useFrameLuma } from "@/camera/use-frame-luma";
import { usePose } from "@/pose/use-pose";
import { useCalibrations } from "@/posture/calibration-store";
import { cn } from "@/lib/utils";

type Step = "framing" | "hold" | "slouchOffer" | "slouch" | "save" | "done";
const STEPS: Step[] = ["framing", "hold", "slouchOffer", "save", "done"];

const PILL: Record<FramingCheck["status"], string> = {
  ok: "bg-good text-status-foreground",
  warn: "bg-drifting text-status-foreground",
  fail: "bg-poor text-status-foreground",
};
const PILL_TEXT: Record<FramingCheck["status"], string> = { ok: "OK", warn: "Check", fail: "Fix" };

function uid(): string {
  return crypto.randomUUID();
}

/**
 * One 5-second hold ("sit tall" or "slouch"). Mounted only while its step is showing, so every
 * attempt starts with a fresh recorder and fresh progress.
 */
function HoldStep({
  title,
  hint,
  onDone,
}: {
  title: string;
  hint: string;
  onDone: (b: Baseline) => void;
}) {
  const { pose } = usePose();
  const [status, setStatus] = useState<HoldStatus>({ phase: "holding", progress: 0 });
  const finish = useEffectEvent(onDone);

  useEffect(() => {
    const recorder = new HoldRecorder();
    let finished = false;
    return pose.onLandmarks((frame: PoseFrame) => {
      if (finished) return;
      const s = recorder.push(frame.timestamp, computeFrameMetrics(frame.landmarks, frame.aspect));
      setStatus(s);
      if (s.phase === "done") {
        finished = true;
        finish(s.baseline);
      }
    });
  }, [pose]);

  const message =
    status.phase === "restarted"
      ? status.reason === "moving"
        ? "Hold still a moment…"
        : "Stay in view of the camera."
      : `${Math.ceil(5 - status.progress * 5)} s`;
  return (
    <Card>
      <CardContent className="grid gap-3">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
        <div className="h-2 overflow-hidden rounded-full bg-muted" aria-label="Hold progress">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200"
            style={{ width: `${Math.round(status.progress * 100)}%` }}
          />
        </div>
        <p className="font-mono text-sm text-muted-foreground" aria-live="polite">
          {message}
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Calibration wizard (Phase 8): framing check → 5 s hold → optional slouch sample → save.
 * `replaceId` recalibrates an existing calibration and keeps its name.
 */
export default function Calibration({
  replaceId = null,
  onFinished,
}: {
  replaceId?: string | null;
  onFinished?: () => void;
}) {
  const { camera, state: cam } = useCamera();
  const { pose } = usePose();
  const { calibrations, store } = useCalibrations();
  const luma = useFrameLuma();
  const [step, setStep] = useState<Step>("framing");
  const [checks, setChecks] = useState<FramingCheck[]>([]);
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [slouch, setSlouch] = useState<Baseline | null>(null);
  const replacing = calibrations.find((c) => c.id === replaceId) ?? null;
  const [name, setName] = useState(
    replacing?.name ?? (calibrations.length ? `Setup ${calibrations.length + 1}` : "Desk"),
  );
  const [startedAt] = useState(() => performance.now());
  const [elapsed, setElapsed] = useState<number | null>(null);

  useEffect(() => pose.start(), [pose]);

  // Live framing checks while on the first step (reads the latest brightness on each frame).
  const onFrame = useEffectEvent((f: PoseFrame) =>
    setChecks(checkFraming({ landmarks: f.landmarks, aspect: f.aspect, luma })),
  );
  useEffect(() => {
    if (step !== "framing") return;
    return pose.onLandmarks((f) => onFrame(f));
  }, [pose, step]);

  const live = cam.status === "live";
  const ready = live && checks.length > 0 && framingReady(checks);

  function save() {
    if (!baseline) return;
    const data = {
      createdAt: new Date().toISOString(),
      source: "webcam" as const,
      cameraId: cam.activeId,
      baseline,
      slouch,
    };
    if (replacing) store.replace(replacing.id, data);
    else store.add({ id: uid(), name: name.trim() || "Desk", ...data });
    setElapsed((performance.now() - startedAt) / 1000);
    setStep("done");
  }

  const stepIndex = STEPS.indexOf(step === "slouch" ? "slouchOffer" : step);

  return (
    <main className="mx-auto grid max-w-4xl gap-4 p-6">
      <header className="grid gap-3">
        <div className="flex gap-1.5" aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={cn("h-1 flex-1 rounded-full", i <= stepIndex ? "bg-primary" : "bg-border")}
            />
          ))}
        </div>
        <div>
          <h1 className="text-2xl font-bold">
            {replacing ? `Recalibrate "${replacing.name}"` : "Calibrate your posture"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Re:Align learns what good posture looks like for you. Takes about 20 seconds.
          </p>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <CameraPreview>
          {step === "hold" && (
            <span className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">
              Sit comfortably tall
            </span>
          )}
        </CameraPreview>

        <div className="grid content-start gap-4">
          {step === "framing" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Check your camera</CardTitle>
                <CardDescription>Make sure Re:Align can see you properly.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm">
                {!live ? (
                  <Button onClick={() => void camera.start()} className="justify-self-start">
                    Turn on camera
                  </Button>
                ) : checks.length === 0 ? (
                  <p className="text-muted-foreground">Looking for you…</p>
                ) : (
                  checks.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-start justify-between gap-3 border-b pb-2 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">{c.label}</p>
                        {c.tip && <p className="text-xs text-muted-foreground">{c.tip}</p>}
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold",
                          PILL[c.status],
                        )}
                      >
                        {PILL_TEXT[c.status]}
                      </span>
                    </div>
                  ))
                )}
                {cam.error && <p className="text-poor">{cam.error.message}</p>}
                <Button
                  disabled={!ready}
                  onClick={() => setStep("hold")}
                  className="mt-2 justify-self-start"
                >
                  Continue
                </Button>
              </CardContent>
            </Card>
          )}

          {step === "hold" && (
            <HoldStep
              title="Sit comfortably tall"
              hint="Your best natural posture. Not stiff, just tall. Hold still for 5 seconds."
              onDone={(b) => {
                setBaseline(b);
                setStep("slouchOffer");
              }}
            />
          )}

          {step === "slouchOffer" && (
            <Card>
              <CardContent className="grid gap-3">
                <h2 className="text-xl font-bold">Got it ✓</h2>
                <p className="text-sm text-muted-foreground">
                  Optional: show us how you slouch for 5 seconds. It helps Re:Align tell your slouch
                  apart from normal movement.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setStep("slouch")}>Record my slouch</Button>
                  <Button variant="outline" onClick={() => setStep("save")}>
                    Skip
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {step === "slouch" && (
            <HoldStep
              title="Now slouch naturally"
              hint="The way you sit after an hour of studying. Hold it for 5 seconds."
              onDone={(b) => {
                setSlouch(b);
                setStep("save");
              }}
            />
          )}

          {step === "save" && (
            <Card>
              <CardContent className="grid gap-3">
                <h2 className="text-xl font-bold">
                  {replacing ? "Save calibration" : "Name this setup"}
                </h2>
                {!replacing && (
                  <>
                    <label htmlFor="calibration-name" className="text-sm text-muted-foreground">
                      Different places need different calibrations, like "Desk" or "Laptop on bed".
                    </label>
                    <input
                      id="calibration-name"
                      className="h-9 rounded-md border bg-card px-3 text-sm"
                      value={name}
                      maxLength={40}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </>
                )}
                <Button onClick={save} className="justify-self-start">
                  Save calibration
                </Button>
              </CardContent>
            </Card>
          )}

          {step === "done" && (
            <Card>
              <CardContent className="grid gap-3">
                <h2 className="text-xl font-bold">You're calibrated ✨</h2>
                <p className="text-sm text-muted-foreground">
                  Re:Align now compares your posture to this one.
                  {elapsed !== null && ` Done in ${Math.round(elapsed)} seconds.`}
                  {slouch ? " Your slouch sample is saved too." : ""}
                </p>
                {onFinished && (
                  <Button onClick={onFinished} className="justify-self-start">
                    Done
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </main>
  );
}
