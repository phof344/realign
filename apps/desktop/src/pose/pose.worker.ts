// Runs MediaPipe Pose off the main thread so the UI never waits on inference.
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Landmark } from "@realign/shared-types";
import type { Delegate, FromWorker, ToWorker } from "./protocol";

// Typed view of the worker global, without pulling the WebWorker lib into a DOM project.
const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
  postMessage(msg: FromWorker): void;
};

let landmarker: PoseLandmarker | null = null;
let lastTimestamp = 0;

function create(
  fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  modelUrl: string,
  delegate: Delegate,
) {
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: modelUrl, delegate },
    // The GPU delegate needs a WebGL context; in a worker that comes from an OffscreenCanvas.
    canvas: delegate === "GPU" ? new OffscreenCanvas(1, 1) : undefined,
    runningMode: "VIDEO",
    numPoses: 1,
  });
}

/** MediaPipe needs strictly increasing timestamps in VIDEO mode. */
function nextTimestamp(t: number): number {
  lastTimestamp = Math.max(lastTimestamp + 1, Math.round(t));
  return lastTimestamp;
}

async function init(msg: Extract<ToWorker, { type: "init" }>) {
  const t0 = performance.now();
  // useModule = true: in a module worker the loader is pulled in with import(), not importScripts.
  const fileset = await FilesetResolver.forVisionTasks(msg.wasmBase, true);
  let delegate = msg.delegate;
  let fellBack = false;
  try {
    landmarker = await create(fileset, msg.modelUrl, delegate);
  } catch (err) {
    if (delegate === "CPU") throw err;
    // No usable WebGL (old driver, remote desktop, …): the CPU delegate still manages 5 fps.
    delegate = "CPU";
    fellBack = true;
    landmarker = await create(fileset, msg.modelUrl, delegate);
  }
  const loadMs = performance.now() - t0;

  // First inference compiles GPU shaders (≈3 s on Iris Xe, docs/spikes.md); do it now, not on frame 1.
  const t1 = performance.now();
  const canvas = new OffscreenCanvas(640, 480);
  canvas.getContext("2d")?.fillRect(0, 0, 640, 480); // transferToImageBitmap needs a context
  const blank = canvas.transferToImageBitmap();
  landmarker.detectForVideo(blank, nextTimestamp(performance.now()));
  blank.close();
  const warmupMs = performance.now() - t1;

  ctx.postMessage({ type: "ready", delegate, fellBack, loadMs, warmupMs });
}

function detect(msg: Extract<ToWorker, { type: "frame" }>) {
  if (!landmarker) {
    msg.bitmap.close();
    return;
  }
  const aspect = msg.bitmap.width / msg.bitmap.height;
  const t0 = performance.now();
  const res = landmarker.detectForVideo(msg.bitmap, nextTimestamp(msg.timestamp));
  const inferenceMs = performance.now() - t0;
  msg.bitmap.close();
  const first = res.landmarks[0];
  const landmarks: Landmark[] | null = first
    ? first.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 0 }))
    : null;
  ctx.postMessage({ type: "result", timestamp: msg.timestamp, landmarks, inferenceMs, aspect });
}

ctx.onmessage = (e) => {
  const msg = e.data;
  try {
    if (msg.type === "init") {
      init(msg).catch((err: unknown) =>
        ctx.postMessage({
          type: "error",
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    } else if (msg.type === "frame") {
      detect(msg);
    } else {
      landmarker?.close();
      landmarker = null;
    }
  } catch (err) {
    ctx.postMessage({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
