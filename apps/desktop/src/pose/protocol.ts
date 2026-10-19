import type { Landmark } from "@realign/shared-types";

export type Delegate = "GPU" | "CPU";

/** Messages from the app to the pose worker. */
export type ToWorker =
  | { type: "init"; wasmBase: string; modelUrl: string; delegate: Delegate }
  | { type: "frame"; bitmap: ImageBitmap; timestamp: number }
  | { type: "close" };

/** Messages from the pose worker back to the app. */
export type FromWorker =
  | { type: "ready"; delegate: Delegate; fellBack: boolean; loadMs: number; warmupMs: number }
  | {
      type: "result";
      timestamp: number;
      landmarks: Landmark[] | null;
      inferenceMs: number;
      /** Frame width ÷ height, needed to turn normalized x/y into undistorted geometry. */
      aspect: number;
    }
  | { type: "error"; message: string };
