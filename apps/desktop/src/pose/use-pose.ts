import { useSyncExternalStore } from "react";
import { getCameraService } from "@/camera/use-camera";
import { PoseEngine, type PoseState } from "./pose-engine";

let engine: PoseEngine | null = null;

/** The app-wide pose engine, fed by the app-wide camera. */
export function getPoseEngine(): PoseEngine {
  engine ??= new PoseEngine({
    camera: getCameraService(),
    createWorker: () =>
      new Worker(new URL("./pose.worker.ts", import.meta.url), { type: "module" }),
    grab: (video) => {
      const v = video as HTMLVideoElement;
      return v.readyState >= 2 ? createImageBitmap(v) : null;
    },
    wasmBase: new URL("/mediapipe/wasm", location.href).href,
    modelUrl: new URL("/mediapipe/models/pose_landmarker_lite.task", location.href).href,
  });
  return engine;
}

export function usePose(): { pose: PoseEngine; state: PoseState } {
  const pose = getPoseEngine();
  const state = useSyncExternalStore(pose.subscribe, pose.getState);
  return { pose, state };
}
