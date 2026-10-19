import type { Landmark, SmoothedLandmark } from "@realign/shared-types";
import { DEFAULT_ONE_EURO, OneEuroFilter, type OneEuroOptions } from "./one-euro";

/** MediaPipe Pose landmark indices used by Re:Align (full list: 33 points). */
export const LM = {
  nose: 0,
  leftEyeInner: 1,
  leftEye: 2,
  leftEyeOuter: 3,
  rightEyeInner: 4,
  rightEye: 5,
  rightEyeOuter: 6,
  leftEar: 7,
  rightEar: 8,
  mouthLeft: 9,
  mouthRight: 10,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
} as const;

/** Bones to draw for the skeleton overlay (MediaPipe's upper-body connections). */
export const SKELETON: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8], [9, 10],
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
]; // prettier-ignore

export interface SmootherOptions {
  filter: OneEuroOptions;
  /** Below this MediaPipe visibility a landmark is flagged `visible: false`. */
  minVisibility: number;
}

export const DEFAULT_SMOOTHER: SmootherOptions = { filter: DEFAULT_ONE_EURO, minVisibility: 0.5 };

/**
 * Smooths each landmark's x/y/z over time and flags the ones too uncertain to use.
 * When nobody is in view, the filters reset so the next person isn't blended with the last.
 */
export class LandmarkSmoother {
  private filters: OneEuroFilter[][] = [];

  constructor(private readonly opts: SmootherOptions = DEFAULT_SMOOTHER) {}

  smooth(landmarks: Landmark[] | null, timeMs: number): SmoothedLandmark[] | null {
    if (!landmarks) {
      this.reset();
      return null;
    }
    return landmarks.map((lm, i) => {
      const f = (this.filters[i] ??= [0, 1, 2].map(() => new OneEuroFilter(this.opts.filter)));
      return {
        x: f[0]!.filter(lm.x, timeMs),
        y: f[1]!.filter(lm.y, timeMs),
        z: f[2]!.filter(lm.z, timeMs),
        visibility: lm.visibility,
        visible: lm.visibility >= this.opts.minVisibility,
      };
    });
  }

  reset(): void {
    this.filters = [];
  }
}
