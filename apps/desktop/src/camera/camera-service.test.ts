import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CameraService, type MediaDevicesLike, type VideoLike } from "./camera-service";
import { memoryCameraPreferences } from "./preferences";

// ---- fakes -----------------------------------------------------------------

class FakeTrack {
  stopped = false;
  private ended: (() => void)[] = [];
  constructor(
    readonly deviceId: string,
    readonly label: string,
  ) {}
  stop() {
    this.stopped = true;
  }
  getSettings() {
    return { deviceId: this.deviceId, width: 640, height: 480 };
  }
  addEventListener(_: "ended", fn: () => void) {
    this.ended.push(fn);
  }
  unplug() {
    this.ended.forEach((fn) => fn());
  }
}

class FakeStream {
  constructor(readonly track: FakeTrack) {}
  getTracks() {
    return [this.track];
  }
  getVideoTracks() {
    return [this.track];
  }
}

const domError = (name: string) => Object.assign(new Error(name), { name });

class FakeMedia implements MediaDevicesLike {
  devices = [
    { id: "cam-a", label: "ACER HD User Facing" },
    { id: "cam-b", label: "USB Webcam" },
  ];
  /** Next failures to throw from getUserMedia, in order. */
  failures: Error[] = [];
  opened: (string | null)[] = [];
  streams: FakeStream[] = [];
  private listeners: (() => void)[] = [];

  async enumerateDevices() {
    return this.devices.map(
      (d) => ({ kind: "videoinput", deviceId: d.id, label: d.label }) as MediaDeviceInfo,
    );
  }
  async getUserMedia(c: MediaStreamConstraints) {
    const exact = ((c.video as MediaTrackConstraints).deviceId as { exact?: string } | undefined)
      ?.exact;
    this.opened.push(exact ?? null);
    const failure = this.failures.shift();
    if (failure) throw failure;
    if (exact && !this.devices.some((d) => d.id === exact)) throw domError("OverconstrainedError");
    const dev = exact ? this.devices.find((d) => d.id === exact)! : this.devices[0];
    if (!dev) throw domError("NotFoundError");
    const s = new FakeStream(new FakeTrack(dev.id, dev.label));
    this.streams.push(s);
    return s as unknown as MediaStream;
  }
  addEventListener(_: "devicechange", fn: () => void) {
    this.listeners.push(fn);
  }
  removeEventListener(_: "devicechange", fn: () => void) {
    this.listeners = this.listeners.filter((l) => l !== fn);
  }
  fireDeviceChange() {
    this.listeners.forEach((fn) => fn());
  }
}

const fakeVideo = (): VideoLike => ({ srcObject: null, play: async () => {}, pause: () => {} });
const flush = () => vi.advanceTimersByTimeAsync(0);

function setup(remembered: string | null = null) {
  const media = new FakeMedia();
  const prefs = memoryCameraPreferences(remembered);
  const cam = new CameraService({
    media,
    preferences: prefs,
    createVideo: fakeVideo,
    inUseRetryMs: 5000,
  });
  return { media, prefs, cam };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// ---- tests -----------------------------------------------------------------

describe("CameraService", () => {
  it("starts the system default camera when nothing is remembered", async () => {
    const { media, cam } = setup();
    await cam.start();
    const s = cam.getState();
    expect(media.opened).toEqual([null]);
    expect(s.status).toBe("live");
    expect(s.activeId).toBe("cam-a");
    expect(s.activeLabel).toBe("ACER HD User Facing");
    expect(s.resolution).toEqual({ width: 640, height: 480 });
    expect(s.devices.map((d) => d.id)).toEqual(["cam-a", "cam-b"]);
    expect(cam.video.srcObject).toBe(cam.stream);
  });

  it("opens the remembered camera", async () => {
    const { media, cam } = setup("cam-b");
    await cam.start();
    expect(media.opened).toEqual(["cam-b"]);
    expect(cam.getState().activeId).toBe("cam-b");
  });

  it("falls back to the default when the remembered camera is gone, and keeps the preference", async () => {
    const { media, prefs, cam } = setup("cam-gone");
    await cam.start();
    expect(media.opened).toEqual(["cam-gone", null]);
    expect(cam.getState().status).toBe("live");
    expect(cam.getState().activeId).toBe("cam-a");
    expect(prefs.getDeviceId()).toBe("cam-gone");
  });

  it("reports permission denied and does not retry", async () => {
    const { media, cam } = setup();
    media.failures = [domError("NotAllowedError")];
    await cam.start();
    expect(cam.getState().status).toBe("error");
    expect(cam.getState().error?.kind).toBe("permission-denied");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(media.opened).toHaveLength(1);
  });

  it("retries while another app holds the camera, then goes live", async () => {
    const { media, cam } = setup();
    media.failures = [domError("NotReadableError"), domError("NotReadableError")];
    await cam.start();
    expect(cam.getState().error?.kind).toBe("in-use");
    await vi.advanceTimersByTimeAsync(5000);
    expect(cam.getState().error?.kind).toBe("in-use");
    await vi.advanceTimersByTimeAsync(5000);
    expect(cam.getState().status).toBe("live");
    expect(media.opened).toHaveLength(3);
  });

  it("reports no camera", async () => {
    const { media, cam } = setup();
    media.devices = [];
    await cam.start();
    expect(cam.getState().error?.kind).toBe("not-found");
  });

  it("releases the camera immediately on pause", async () => {
    const { media, cam } = setup();
    await cam.start();
    cam.pause();
    expect(media.streams[0]!.track.stopped).toBe(true);
    expect(cam.stream).toBeNull();
    expect(cam.video.srcObject).toBeNull();
    expect(cam.getState().status).toBe("paused");
  });

  it("switches camera and remembers the choice", async () => {
    const { media, prefs, cam } = setup();
    await cam.start();
    await cam.selectDevice("cam-b");
    expect(media.streams[0]!.track.stopped).toBe(true);
    expect(cam.getState().activeId).toBe("cam-b");
    expect(prefs.getDeviceId()).toBe("cam-b");
  });

  it("remembers a choice made while paused without opening the camera", async () => {
    const { media, prefs, cam } = setup();
    await cam.selectDevice("cam-b");
    expect(media.opened).toEqual([]);
    expect(prefs.getDeviceId()).toBe("cam-b");
    expect(cam.getState().preferredId).toBe("cam-b");
  });

  it("recovers from an unplug when the camera comes back", async () => {
    const { media, cam } = setup();
    await cam.start();
    const unplugged = media.devices.shift()!;
    media.streams[0]!.track.unplug();
    expect(cam.getState().error?.kind).toBe("disconnected");

    media.devices.unshift(unplugged);
    media.fireDeviceChange();
    await flush();
    expect(cam.getState().status).toBe("live");
    expect(cam.getState().activeId).toBe("cam-a");
  });

  it("notices a removed camera even if its track never ends", async () => {
    const { media, cam } = setup();
    await cam.start();
    media.devices = media.devices.filter((d) => d.id !== "cam-a");
    media.fireDeviceChange();
    await flush();
    // The default (now cam-b) is picked up straight away.
    expect(media.streams[0]!.track.stopped).toBe(true);
    expect(cam.getState().status).toBe("live");
    expect(cam.getState().activeId).toBe("cam-b");
  });

  it("drops a start that was overtaken by pause", async () => {
    const { media, cam } = setup();
    const pending = cam.start();
    cam.pause();
    await pending;
    expect(cam.getState().status).toBe("paused");
    expect(media.streams[0]!.track.stopped).toBe(true);
    expect(cam.stream).toBeNull();
  });

  it("notifies subscribers with a new state object each change", async () => {
    const { cam } = setup();
    const seen: string[] = [];
    const unsub = cam.subscribe((s) => seen.push(s.status));
    await cam.start();
    unsub();
    cam.pause();
    expect(seen).toContain("starting");
    expect(seen).toContain("live");
    expect(seen).not.toContain("paused");
  });
});
