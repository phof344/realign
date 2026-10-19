import type { Point2, SmoothedLandmark } from "@realign/shared-types";
import { distance, lineTiltDeg, midpoint } from "./geometry";
import { LM } from "./landmarks";

/**
 * Posture measurements from one front-camera frame (ROADMAP §5).
 * Every value is null when the landmarks it needs aren't visible enough to trust.
 */
export interface FrameMetrics {
  /** Nose, both shoulders visible: someone is at the desk. */
  present: boolean;
  /** Shoulder width in aspect-corrected image-height units. Grows when leaning toward the screen. */
  shoulderSpan: number | null;
  /** Vertical nose-to-shoulder-midpoint gap ÷ shoulder width. Shrinks when slouching / head forward. */
  neckDrop: number | null;
  /** Angle of the shoulder line, degrees. 0 = level. */
  shoulderTiltDeg: number | null;
  /** Angle of the ear line (eyes if ears hidden), degrees. 0 = head upright. */
  headRollDeg: number | null;
  /** Nose offset from the ear midpoint ÷ ear distance. 0 = facing the camera, ± = turned. */
  headYaw: number | null;
}

export const NO_METRICS: FrameMetrics = {
  present: false,
  shoulderSpan: null,
  neckDrop: null,
  shoulderTiltDeg: null,
  headRollDeg: null,
  headYaw: null,
};

/**
 * MediaPipe normalizes x by width and y by height, so on a 4:3 frame a 45° line doesn't come out
 * at 45°. Scaling x by the aspect ratio puts both axes in image-height units.
 */
function undistort(p: Point2, aspect: number): Point2 {
  return { x: p.x * aspect, y: p.y };
}

function visiblePair(
  lms: readonly SmoothedLandmark[],
  a: number,
  b: number,
  aspect: number,
): [Point2, Point2] | null {
  const p = lms[a];
  const q = lms[b];
  return p?.visible && q?.visible ? [undistort(p, aspect), undistort(q, aspect)] : null;
}

export function computeFrameMetrics(
  landmarks: readonly SmoothedLandmark[] | null,
  aspect: number,
): FrameMetrics {
  if (!landmarks) return NO_METRICS;

  const shoulders = visiblePair(landmarks, LM.leftShoulder, LM.rightShoulder, aspect);
  const noseLm = landmarks[LM.nose];
  const nose = noseLm?.visible ? undistort(noseLm, aspect) : null;
  const ears = visiblePair(landmarks, LM.leftEar, LM.rightEar, aspect);
  const eyes = visiblePair(landmarks, LM.leftEyeOuter, LM.rightEyeOuter, aspect);

  const span = shoulders ? distance(shoulders[0], shoulders[1]) : null;
  const usableSpan = span !== null && span > 1e-3 ? span : null;
  const head = ears ?? eyes;

  let headYaw: number | null = null;
  if (nose && head) {
    const width = distance(head[0], head[1]);
    if (width > 1e-3) headYaw = (nose.x - midpoint(head[0], head[1]).x) / width;
  }

  return {
    present: Boolean(nose && shoulders),
    shoulderSpan: usableSpan,
    neckDrop:
      nose && shoulders && usableSpan
        ? (midpoint(shoulders[0], shoulders[1]).y - nose.y) / usableSpan
        : null,
    shoulderTiltDeg: shoulders ? lineTiltDeg(shoulders[0], shoulders[1]) : null,
    headRollDeg: head ? lineTiltDeg(head[0], head[1]) : null,
    headYaw,
  };
}

/** Lean-in as a ratio to the calibrated shoulder span: 1 = baseline, 1.2 = 20% closer. */
export function leanInRatio(shoulderSpan: number | null, baselineSpan: number): number | null {
  return shoulderSpan !== null && baselineSpan > 0 ? shoulderSpan / baselineSpan : null;
}
