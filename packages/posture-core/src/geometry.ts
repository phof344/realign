import type { Point2 } from "@realign/shared-types";

/** Euclidean distance between two points. */
export function distance(a: Point2, b: Point2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Midpoint of the segment a–b. */
export function midpoint(a: Point2, b: Point2): Point2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Angle of the line a→b against the horizontal, in degrees, in (-90, 90].
 * Image y grows downwards, so a line that rises to the right is negative.
 * Used for shoulder tilt and head roll (ROADMAP §5).
 */
export function lineTiltDeg(a: Point2, b: Point2): number {
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  // Fold so that the direction of the line doesn't matter (a→b == b→a).
  if (deg > 90) return deg - 180;
  if (deg <= -90) return deg + 180;
  return deg;
}
