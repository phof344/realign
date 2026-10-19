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
