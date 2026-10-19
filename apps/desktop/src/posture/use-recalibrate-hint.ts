import { baselineLooksOff } from "@realign/posture-core";
import { useCamera } from "@/camera/use-camera";
import { useCalibrations } from "./calibration-store";
import { useMetrics } from "./use-metrics";

export type RecalibrateReason = "none" | "camera" | "setup";

const MESSAGES: Record<RecalibrateReason, string> = {
  none: "Calibrate once so Re:Align knows what good posture looks like for you.",
  camera:
    "You're using a different camera than when you calibrated. Recalibrate for accurate feedback.",
  setup: "Your setup looks different from your calibration. Did the camera or your seat move?",
};

/** Why the user should (re)calibrate right now, if at all. */
export function useRecalibrateHint(): { reason: RecalibrateReason; message: string } | null {
  const { active } = useCalibrations();
  const { state: cam } = useCamera();
  const { history } = useMetrics(); // 5 updates/s, last 30 s

  if (!active) return { reason: "none", message: MESSAGES.none };
  if (
    cam.status === "live" &&
    active.cameraId &&
    cam.activeId &&
    active.cameraId !== cam.activeId
  ) {
    return { reason: "camera", message: MESSAGES.camera };
  }
  // Only after a full 30 s of clearly different framing, so leaning in for a moment doesn't trigger it.
  const full = history.length >= 150;
  if (full && history.every((m) => baselineLooksOff(m, active.baseline))) {
    return { reason: "setup", message: MESSAGES.setup };
  }
  return null;
}
