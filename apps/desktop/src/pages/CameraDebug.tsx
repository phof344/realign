import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CameraStatus } from "@/camera/camera-service";
import { FPS_MODES } from "@/camera/frame-ticker";
import type { UserMode } from "@/pose/pose-engine";
import { useCamera } from "@/camera/use-camera";
import { usePose } from "@/pose/use-pose";
import { cn } from "@/lib/utils";
import CameraPreview from "@/components/CameraPreview";
import ClassifierPanel from "./ClassifierPanel";
import CrashTestPanel from "./CrashTestPanel";
import PresencePanel from "./PresencePanel";
import MetricsPanel from "./MetricsPanel";

const STATUS: Record<CameraStatus, { label: string; dot: string }> = {
  idle: { label: "Off", dot: "bg-muted-foreground" },
  starting: { label: "Starting…", dot: "bg-drifting" },
  live: { label: "Live", dot: "bg-good" },
  paused: { label: "Paused", dot: "bg-muted-foreground" },
  error: { label: "Problem", dot: "bg-poor" },
};

/** Debug page for the camera (Phase 5), pose inference (Phase 6), posture metrics (Phase 7) and the classifier (Phase 9). */
export default function CameraDebug() {
  const { camera, state } = useCamera();
  const { pose, state: ps } = usePose();
  const live = state.status === "live";

  // Load the model as soon as the page opens, so it's warm before the camera starts.
  useEffect(() => pose.start(), [pose]);

  useEffect(() => {
    void camera.refreshDevices();
  }, [camera]);

  const status = STATUS[state.status];
  const [mode, setModeState] = useState<UserMode>(pose.mode);
  const setMode = (m: UserMode) => {
    pose.setMode(m);
    setModeState(m);
  };

  return (
    <main className="mx-auto grid max-w-5xl gap-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Camera & pose</h1>
          <p className="text-sm text-muted-foreground">
            Debug view for the camera and pose pipeline.
          </p>
        </div>
        <span
          className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-sm font-semibold"
          data-testid="camera-status"
        >
          <span className={cn("size-2 rounded-full", status.dot)} />
          {status.label}
        </span>
      </header>

      {state.error && (
        <Card className="border-poor/60" role="alert">
          <CardContent className="text-sm" data-testid="camera-error">
            {state.error.message}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardContent className="grid gap-3">
            <CameraPreview />
            <div className="flex flex-wrap gap-2">
              {live || state.status === "starting" ? (
                <Button variant="secondary" onClick={() => camera.pause()}>
                  Pause camera
                </Button>
              ) : (
                <Button onClick={() => void camera.start()}>Start camera</Button>
              )}
              <Button variant="outline" onClick={() => void camera.refreshDevices()}>
                Refresh cameras
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Camera</CardTitle>
              <CardDescription>Your choice is remembered.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <label htmlFor="camera-device" className="font-medium">
                Device
              </label>
              <select
                id="camera-device"
                className="h-9 rounded-md border bg-card px-2"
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
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 pt-2 text-muted-foreground">
                <dt>Active</dt>
                <dd className="truncate text-foreground" data-testid="camera-active">
                  {state.activeLabel ?? "—"}
                </dd>
                <dt>Resolution</dt>
                <dd className="text-foreground tabular-nums">
                  {state.resolution ? `${state.resolution.width}×${state.resolution.height}` : "—"}
                </dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pose</CardTitle>
              <CardDescription>Runs in a background worker.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div className="inline-flex w-fit rounded-md bg-muted p-0.5 text-xs font-semibold">
                {(["foreground", "background"] as const).map((m) => (
                  <button
                    key={m}
                    className={cn(
                      "rounded px-3 py-1 capitalize",
                      mode === m ? "bg-card shadow-sm" : "text-muted-foreground",
                    )}
                    onClick={() => setMode(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p className="tabular-nums" data-testid="pose-fps">
                <span className="text-2xl font-bold">{ps.fps}</span>{" "}
                <span className="text-muted-foreground">/ {FPS_MODES[mode]} fps analysed</span>
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-muted-foreground">
                <dt>Model</dt>
                <dd className="text-foreground" data-testid="pose-status">
                  {ps.status === "running"
                    ? `Ready · ${ps.delegate}${ps.fellBack ? " (GPU unavailable)" : ""}`
                    : ps.status === "loading"
                      ? "Loading…"
                      : ps.status === "error"
                        ? `Error: ${ps.error}`
                        : "Off"}
                </dd>
                <dt>Per frame</dt>
                <dd className="text-foreground tabular-nums" data-testid="pose-inference">
                  {ps.inferenceMs !== null ? `${ps.inferenceMs.toFixed(1)} ms` : "—"}
                </dd>
                <dt>Load</dt>
                <dd className="text-foreground tabular-nums" data-testid="pose-load">
                  {ps.loadMs !== null
                    ? `${Math.round(ps.loadMs)} ms + ${Math.round(ps.warmupMs ?? 0)} ms warm-up`
                    : "—"}
                </dd>
                <dt>Person</dt>
                <dd className="text-foreground" data-testid="pose-person">
                  {live ? (ps.personDetected ? "Detected" : "Not in view") : "—"}
                </dd>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      <PresencePanel />
      <ClassifierPanel />
      <MetricsPanel />
      <CrashTestPanel />
    </main>
  );
}
