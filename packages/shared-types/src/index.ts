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
