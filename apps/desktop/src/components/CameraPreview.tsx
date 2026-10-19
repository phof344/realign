import { useEffect, useRef, type ReactNode } from "react";
import { SKELETON } from "@realign/posture-core";
import type { PoseFrame } from "@realign/shared-types";
import { useCamera } from "@/camera/use-camera";
import { getPoseEngine } from "@/pose/use-pose";
import { cn } from "@/lib/utils";

/** Draw the smoothed skeleton. Low-visibility points are skipped so guesses don't look like data. */
function drawSkeleton(canvas: HTMLCanvasElement, frame: PoseFrame) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const lms = frame.landmarks;
  if (!lms) return;
  const { width: w, height: h } = canvas;
  const css = getComputedStyle(canvas);
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.strokeStyle = css.getPropertyValue("--primary").trim() || "teal";
  for (const [a, b] of SKELETON) {
    const p = lms[a];
    const q = lms[b];
    if (!p?.visible || !q?.visible) continue;
    ctx.beginPath();
    ctx.moveTo(p.x * w, p.y * h);
    ctx.lineTo(q.x * w, q.y * h);
    ctx.stroke();
  }
  ctx.fillStyle = css.getPropertyValue("--drifting").trim() || "orange";
  for (const p of lms.slice(0, 25)) {
    if (!p.visible) continue;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Mirrored live camera view with the pose skeleton on top. Shares the app-wide camera stream,
 * so any number of previews cost nothing extra. `children` render over the image.
 */
export default function CameraPreview({
  className,
  skeleton = true,
  children,
}: {
  className?: string;
  skeleton?: boolean;
  children?: ReactNode;
}) {
  const { camera, state } = useCamera();
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const live = state.status === "live";

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = camera.stream;
  }, [camera, state.status, state.activeId]);

  useEffect(() => {
    if (!skeleton) return;
    return getPoseEngine().onLandmarks((frame) => {
      if (overlayRef.current) drawSkeleton(overlayRef.current, frame);
    });
  }, [skeleton]);

  useEffect(() => {
    if (!live) overlayRef.current?.getContext("2d")?.clearRect(0, 0, 640, 480);
  }, [live]);

  return (
    <div
      className={cn("relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted", className)}
    >
      <video
        ref={videoRef}
        className="size-full -scale-x-100 object-cover"
        autoPlay
        muted
        playsInline
      />
      {skeleton && (
        <canvas
          ref={overlayRef}
          width={640}
          height={480}
          className="pointer-events-none absolute inset-0 size-full -scale-x-100"
        />
      )}
      {!live && (
        <span className="absolute inset-0 grid place-content-center text-sm text-muted-foreground">
          Camera is off
        </span>
      )}
      {children}
    </div>
  );
}
