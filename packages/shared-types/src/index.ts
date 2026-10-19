/** Types shared by the desktop app, the phone companion and the posture engine. */

/** Classifier states — see ROADMAP §5 "Classification". */
export type PostureState = "good" | "drifting" | "poor" | "away" | "paused";

/** Where landmarks came from — see ROADMAP §5 and Phase 34. */
export type CameraSource = "webcam" | "phone";

/** A normalized 2D point (0–1 in image space, origin top-left). */
export interface Point2 {
  x: number;
  y: number;
}

/** One MediaPipe pose landmark: x/y normalized to the image, z relative depth, visibility 0–1. */
export interface Landmark extends Point2 {
  z: number;
  visibility: number;
}

/** A landmark after smoothing. `visible` is false when its visibility is too low to trust. */
export interface SmoothedLandmark extends Landmark {
  visible: boolean;
}

/** Posture metrics captured during calibration (medians over the hold). See posture-core metrics. */
export interface Baseline {
  shoulderSpan: number;
  neckDrop: number;
  shoulderTiltDeg: number;
  headRollDeg: number;
  /** Null if the head turn couldn't be measured (ears and eyes hidden). */
  headYaw: number | null;
}

/** A saved "this is my good posture" reference (ROADMAP §6 `calibrations`). */
export interface Calibration {
  id: string;
  /** User-facing name, e.g. "Desk" or "Laptop on bed". */
  name: string;
  createdAt: string;
  source: CameraSource;
  /** Camera it was recorded with; a different camera prompts a recalibration. */
  cameraId: string | null;
  baseline: Baseline;
  /** Optional "my slouch" sample, used to tune thresholds for this person (Phase 9). */
  slouch: Baseline | null;
}

/** One analysed camera frame. */
export interface PoseFrame {
  /** When the frame was grabbed (ms, performance.now clock). */
  timestamp: number;
  /** The 33 MediaPipe pose landmarks, or null when nobody is in view. */
  landmarks: SmoothedLandmark[] | null;
  /** Time the model took on this frame. */
  inferenceMs: number;
  /** Frame width ÷ height (4/3 for 640×480). x and y are normalized separately, so geometry needs it. */
  aspect: number;
}
