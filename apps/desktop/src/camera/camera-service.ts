import { cameraError, toCameraError, type CameraError } from "./errors";
import type { CameraPreferences } from "./preferences";

export type CameraStatus = "idle" | "starting" | "live" | "paused" | "error";

export interface CameraDevice {
  id: string;
  label: string;
}

export interface CameraState {
  status: CameraStatus;
  devices: CameraDevice[];
  /** Camera the user picked (remembered), or null for the system default. */
  preferredId: string | null;
  /** Camera actually streaming right now. */
  activeId: string | null;
  activeLabel: string | null;
  resolution: { width: number; height: number } | null;
  error: CameraError | null;
}

/** The parts of `navigator.mediaDevices` the service needs, so tests can fake them. */
export interface MediaDevicesLike {
  enumerateDevices(): Promise<MediaDeviceInfo[]>;
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  addEventListener(type: "devicechange", listener: () => void): void;
  removeEventListener(type: "devicechange", listener: () => void): void;
}

/** The parts of a <video> element the service needs. */
export interface VideoLike {
  srcObject: MediaProvider | null;
  play(): Promise<void>;
  pause(): void;
}

export interface CameraServiceOptions {
  media: MediaDevicesLike;
  preferences: CameraPreferences;
  /** Creates the hidden <video> that frame consumers (pose, Phase 6) read from. */
  createVideo?: () => VideoLike;
  /** How often to retry while another app holds the camera, or after it disconnected. */
  inUseRetryMs?: number;
}

const INITIAL: CameraState = {
  status: "idle",
  devices: [],
  preferredId: null,
  activeId: null,
  activeLabel: null,
  resolution: null,
  error: null,
};

// 640x480 is plenty for pose landmarks and keeps decode cost low (docs/spikes.md).
function constraints(deviceId: string | null): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30 },
    },
  };
}

function defaultVideo(): VideoLike {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  return v;
}

/**
 * Owns the webcam: picking a device, starting/pausing the stream, and recovering from
 * errors and unplugs. Framework-free; React reads it through `useCamera`.
 */
export class CameraService {
  private state: CameraState;
  private readonly listeners = new Set<(s: CameraState) => void>();
  private readonly media: MediaDevicesLike;
  private readonly prefs: CameraPreferences;
  private readonly createVideo: () => VideoLike;
  private readonly inUseRetryMs: number;
  private videoEl: VideoLike | null = null;
  private currentStream: MediaStream | null = null;
  /** True while the user wants the camera on (survives errors, cleared by pause/stop). */
  private wantLive = false;
  /** Bumped on every start/pause/stop so late getUserMedia results can be discarded. */
  private generation = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly onDeviceChange = () => void this.handleDeviceChange();

  constructor(opts: CameraServiceOptions) {
    this.media = opts.media;
    this.prefs = opts.preferences;
    this.createVideo = opts.createVideo ?? defaultVideo;
    this.inUseRetryMs = opts.inUseRetryMs ?? 5000;
    this.state = { ...INITIAL, preferredId: this.prefs.getDeviceId() };
    this.media.addEventListener("devicechange", this.onDeviceChange);
  }

  getState = (): CameraState => this.state;

  subscribe = (listener: (s: CameraState) => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** The live stream, for previews. Null unless status is "live". */
  get stream(): MediaStream | null {
    return this.currentStream;
  }

  /** Hidden video element fed by the stream; frame consumers read from it. */
  get video(): VideoLike {
    this.videoEl ??= this.createVideo();
    return this.videoEl;
  }

  async refreshDevices(): Promise<CameraDevice[]> {
    let infos: MediaDeviceInfo[] = [];
    try {
      infos = await this.media.enumerateDevices();
    } catch {
      // Treat as "no devices"; start() will surface a proper error.
    }
    // Before permission is granted, ids and labels are blank; keep what we have.
    const devices = infos
      .filter((d) => d.kind === "videoinput" && d.deviceId)
      .map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
    this.set({ devices });
    return devices;
  }

  /** Start the remembered camera, falling back to the system default. */
  async start(): Promise<void> {
    this.wantLive = true;
    const gen = ++this.generation;
    this.clearRetry();
    this.release();
    this.set({ status: "starting", error: null });

    const preferred = this.prefs.getDeviceId();
    let stream: MediaStream;
    try {
      stream = await this.open(preferred);
    } catch (err) {
      if (gen !== this.generation) return;
      this.fail(toCameraError(err));
      return;
    }

    if (gen !== this.generation) {
      stopTracks(stream); // superseded by a newer start/pause/stop
      return;
    }

    this.currentStream = stream;
    const track = stream.getVideoTracks()[0];
    track?.addEventListener("ended", () => {
      if (gen === this.generation && this.state.status === "live")
        this.fail(cameraError("disconnected"));
    });

    const video = this.video;
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      // Autoplay of a muted MediaStream is allowed in WebView2; frames still decode if this rejects.
    }
    if (gen !== this.generation) return;

    const settings = track?.getSettings() ?? {};
    this.set({
      status: "live",
      activeId: settings.deviceId ?? null,
      activeLabel: track?.label ?? null,
      resolution:
        settings.width && settings.height
          ? { width: settings.width, height: settings.height }
          : null,
      error: null,
    });
    await this.refreshDevices(); // labels become available once permission is granted
  }

  /** Release the camera right away (webcam light goes off). Resume with start(). */
  pause(): void {
    this.halt("paused");
  }

  stop(): void {
    this.halt("idle");
  }

  /** Remember a camera (null = system default) and switch to it if the camera is on. */
  async selectDevice(id: string | null): Promise<void> {
    this.prefs.setDeviceId(id);
    this.set({ preferredId: id });
    if (this.wantLive) await this.start();
  }

  dispose(): void {
    this.stop();
    this.media.removeEventListener("devicechange", this.onDeviceChange);
    this.listeners.clear();
  }

  // ---- internals ----

  /** Open the preferred camera; if it's gone, open the default instead. */
  private async open(preferred: string | null): Promise<MediaStream> {
    if (!preferred) return this.media.getUserMedia(constraints(null));
    try {
      return await this.media.getUserMedia(constraints(preferred));
    } catch (err) {
      if (toCameraError(err).kind !== "not-found") throw err;
      return this.media.getUserMedia(constraints(null));
    }
  }

  private async handleDeviceChange(): Promise<void> {
    const devices = await this.refreshDevices();
    const { status, activeId } = this.state;

    // Some drivers remove the device without ending the track.
    if (
      status === "live" &&
      activeId &&
      devices.length &&
      !devices.some((d) => d.id === activeId)
    ) {
      this.fail(cameraError("disconnected"));
    }
    // Waiting for a camera and one is available (it came back, or another one is plugged in).
    const { error } = this.state;
    const waiting = error?.kind === "disconnected" || error?.kind === "not-found";
    if (this.wantLive && this.state.status === "error" && waiting && devices.length) {
      await this.start();
    }
  }

  private fail(error: CameraError): void {
    this.release();
    this.set({ status: "error", error, activeId: null, activeLabel: null, resolution: null });
    // Busy (Zoom/Meet) or disconnected: keep retrying. After sleep/wake Windows can end the
    // stream without removing the device, so no "devicechange" ever arrives to restart it.
    // If the camera is really gone, the retry fails with "not-found" and waits for a device.
    const retry = error.kind === "in-use" || error.kind === "disconnected";
    if (retry && this.wantLive) {
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (this.wantLive && this.state.error?.kind === error.kind) void this.start();
      }, this.inUseRetryMs);
    }
  }

  private halt(status: "paused" | "idle"): void {
    this.wantLive = false;
    this.generation++;
    this.clearRetry();
    this.release();
    this.set({ status, error: null, activeId: null, activeLabel: null, resolution: null });
  }

  private release(): void {
    if (this.currentStream) stopTracks(this.currentStream);
    this.currentStream = null;
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
    }
  }

  private clearRetry(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private set(patch: Partial<CameraState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }
}

function stopTracks(stream: MediaStream): void {
  for (const t of stream.getTracks()) t.stop();
}
