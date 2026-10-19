export type CameraErrorKind =
  "permission-denied" | "in-use" | "not-found" | "disconnected" | "unknown";

export interface CameraError {
  kind: CameraErrorKind;
  /** User-facing explanation and fix, in the brand voice (docs/design/brand.md §7). */
  message: string;
  /** Original DOMException name, for logs. */
  cause?: string;
}

const MESSAGES: Record<CameraErrorKind, string> = {
  "permission-denied":
    "Re:Align isn't allowed to use the camera. Turn on camera access for desktop apps in Windows Settings → Privacy & security → Camera.",
  // Windows reports "busy" and "can't be opened" (e.g. OBS Virtual Camera with OBS closed) the same way.
  "in-use":
    "Your camera can't be opened right now. Another app like Zoom or Meet may be using it. Re:Align will keep trying.",
  "not-found": "No camera found. Plug one in, or use your phone as the camera.",
  disconnected: "Your camera was disconnected. Plug it back in and Re:Align will pick it up again.",
  unknown: "The camera couldn't start. Try another camera, or restart Re:Align.",
};

/** Map a getUserMedia / track failure (DOMException name) to something the UI can act on. */
export function toCameraError(err: unknown): CameraError {
  const name = err instanceof Error || isNamed(err) ? (err as { name: string }).name : undefined;
  const kind = kindFor(name);
  return { kind, message: MESSAGES[kind], cause: name };
}

export function cameraError(kind: CameraErrorKind): CameraError {
  return { kind, message: MESSAGES[kind] };
}

function kindFor(name: string | undefined): CameraErrorKind {
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "permission-denied";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "in-use";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "not-found";
    default:
      return "unknown";
  }
}

function isNamed(x: unknown): x is { name: string } {
  return typeof x === "object" && x !== null && typeof (x as { name?: unknown }).name === "string";
}
