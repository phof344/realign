import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CameraStatus } from "@/camera/camera-service";
import { FrameTicker, type FpsMode } from "@/camera/frame-ticker";
import { useCamera } from "@/camera/use-camera";
import { cn } from "@/lib/utils";

const STATUS: Record<CameraStatus, { label: string; dot: string }> = {
  idle: { label: "Off", dot: "bg-muted-foreground" },
  starting: { label: "Starting…", dot: "bg-drifting" },
  live: { label: "Live", dot: "bg-good" },
  paused: { label: "Paused", dot: "bg-muted-foreground" },
  error: { label: "Problem", dot: "bg-poor" },
};

/** Phase 5 debug page: raw preview, device picker, and the throttled frame grabber. */
export default function CameraDebug() {
  const { camera, state } = useCamera();
  const previewRef = useRef<HTMLVideoElement>(null);
  const thumbRef = useRef<HTMLCanvasElement>(null);
  const tickerRef = useRef<FrameTicker | null>(null);
  const [mode, setMode] = useState<FpsMode>("foreground");
  const [fps, setFps] = useState(0);
  const live = state.status === "live";

  // Preview shows the same stream the service owns.
  useEffect(() => {
    if (previewRef.current) previewRef.current.srcObject = camera.stream;
  }, [camera, state.status, state.activeId]);

  // Grab frames from the service's hidden video at the mode's rate into a thumbnail.
  useEffect(() => {
    const ticker = new FrameTicker({
      onFrame: () => {
        const video = camera.video as HTMLVideoElement;
        const canvas = thumbRef.current;
        if (!canvas || video.readyState < 2) return false;
        canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      },
    });
    tickerRef.current = ticker;
    if (live) ticker.start();
    const readout = setInterval(() => setFps(ticker.measuredFps), 500);
    return () => {
      ticker.stop();
      clearInterval(readout);
    };
  }, [camera, live]);

  useEffect(() => tickerRef.current?.setMode(mode), [mode, live]);

  useEffect(() => {
    void camera.refreshDevices();
  }, [camera]);

  const status = STATUS[state.status];

  return (
    <main className="mx-auto grid max-w-5xl gap-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Camera</h1>
          <p className="text-sm text-muted-foreground">Debug view for the camera pipeline.</p>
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
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted">
              <video
                ref={previewRef}
                className="size-full -scale-x-100 object-cover"
                autoPlay
                muted
                playsInline
              />
              {!live && (
                <span className="absolute inset-0 grid place-content-center text-sm text-muted-foreground">
                  Camera is off
                </span>
              )}
            </div>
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
              <CardTitle className="text-base">Frame grabber</CardTitle>
              <CardDescription>What the posture engine will see.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <canvas
                ref={thumbRef}
                width={160}
                height={120}
                className="w-40 -scale-x-100 rounded-md bg-muted"
              />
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
              <p className="tabular-nums" data-testid="camera-fps">
                <span className="text-2xl font-bold">{fps}</span>{" "}
                <span className="text-muted-foreground">
                  / {mode === "foreground" ? 15 : 5} fps
                </span>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
