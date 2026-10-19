import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Landmark, PoseFrame } from "@realign/shared-types";
import type { CameraStatus } from "@/camera/camera-service";
import { PoseEngine, type FrameSource, type WorkerLike } from "./pose-engine";
import type { FromWorker, ToWorker } from "./protocol";

class FakeCamera implements FrameSource {
  readonly video = {};
  status: CameraStatus = "idle";
  private listeners = new Set<(s: { status: CameraStatus }) => void>();
  getState() {
    return { status: this.status };
  }
  subscribe(l: (s: { status: CameraStatus }) => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  set(status: CameraStatus) {
    this.status = status;
    this.listeners.forEach((l) => l({ status }));
  }
}

class FakeWorker implements WorkerLike {
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null = null;
  sent: ToWorker[] = [];
  terminated = false;
  postMessage(msg: ToWorker) {
    this.sent.push(msg);
  }
  terminate() {
    this.terminated = true;
  }
  reply(msg: FromWorker) {
    this.onmessage?.({ data: msg } as MessageEvent<FromWorker>);
  }
  frames() {
    return this.sent.filter((m) => m.type === "frame");
  }
}

const person = (x = 0.5): Landmark[] =>
  Array.from({ length: 33 }, () => ({ x, y: 0.5, z: 0, visibility: 0.9 }));

function setup() {
  const camera = new FakeCamera();
  const worker = new FakeWorker();
  const grab = vi.fn(() => Promise.resolve({ close: vi.fn() } as unknown as ImageBitmap));
  const engine = new PoseEngine({
    camera,
    createWorker: () => worker,
    grab,
    wasmBase: "/wasm",
    modelUrl: "/model.task",
    now: () => Date.now(),
  });
  return { camera, worker, grab, engine };
}

const ready = (w: FakeWorker, fellBack = false) =>
  w.reply({
    type: "ready",
    delegate: fellBack ? "CPU" : "GPU",
    fellBack,
    loadMs: 400,
    warmupMs: 90,
  });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("PoseEngine", () => {
  it("loads the model with the GPU delegate first", () => {
    const { worker, engine } = setup();
    engine.start();
    expect(engine.getState().status).toBe("loading");
    expect(worker.sent[0]).toEqual({
      type: "init",
      wasmBase: "/wasm",
      modelUrl: "/model.task",
      delegate: "GPU",
    });
  });

  it("reports a CPU fallback", () => {
    const { worker, engine } = setup();
    engine.start();
    ready(worker, true);
    expect(engine.getState()).toMatchObject({ status: "running", delegate: "CPU", fellBack: true });
  });

  it("only grabs frames while the camera is live", async () => {
    const { camera, worker, grab, engine } = setup();
    engine.start();
    ready(worker);
    await vi.advanceTimersByTimeAsync(1000);
    expect(grab).not.toHaveBeenCalled();

    camera.set("live");
    await vi.advanceTimersByTimeAsync(100);
    expect(grab).toHaveBeenCalledTimes(1);

    camera.set("paused");
    worker.reply({ type: "result", timestamp: 1, landmarks: null, inferenceMs: 10, aspect: 4 / 3 });
    grab.mockClear();
    await vi.advanceTimersByTimeAsync(1000);
    expect(grab).not.toHaveBeenCalled();
  });

  it("keeps at most one frame in flight", async () => {
    const { camera, worker, grab, engine } = setup();
    engine.start();
    ready(worker);
    camera.set("live");
    await vi.advanceTimersByTimeAsync(1000); // 15 ticks, but the worker never answers
    expect(grab).toHaveBeenCalledTimes(1);
    expect(worker.frames()).toHaveLength(1);

    worker.reply({ type: "result", timestamp: 1, landmarks: null, inferenceMs: 10, aspect: 4 / 3 });
    await vi.advanceTimersByTimeAsync(100);
    expect(worker.frames()).toHaveLength(2);
  });

  it("publishes smoothed frames and live stats", async () => {
    const { camera, worker, engine } = setup();
    const frames: PoseFrame[] = [];
    engine.onLandmarks((f) => frames.push(f));
    engine.start();
    ready(worker);
    camera.set("live");

    for (let i = 0; i < 10; i++) {
      await vi.advanceTimersByTimeAsync(70);
      worker.reply({
        type: "result",
        timestamp: i * 70,
        landmarks: person(),
        inferenceMs: 20,
        aspect: 4 / 3,
      });
    }
    await vi.advanceTimersByTimeAsync(500);

    expect(frames).toHaveLength(10);
    expect(frames.at(-1)!.landmarks).toHaveLength(33);
    expect(frames.at(-1)!.landmarks![0]).toMatchObject({ x: 0.5, visible: true });
    expect(engine.getState()).toMatchObject({ personDetected: true, inferenceMs: 20 });
    expect(frames.at(-1)!.aspect).toBeCloseTo(4 / 3);
    expect(engine.getState().fps).toBeGreaterThan(0);
  });

  it("reports when nobody is in view", async () => {
    const { camera, worker, engine } = setup();
    const frames: PoseFrame[] = [];
    engine.onLandmarks((f) => frames.push(f));
    engine.start();
    ready(worker);
    camera.set("live");
    await vi.advanceTimersByTimeAsync(70);
    worker.reply({ type: "result", timestamp: 0, landmarks: null, inferenceMs: 15, aspect: 4 / 3 });
    await vi.advanceTimersByTimeAsync(500);
    expect(frames[0]!.landmarks).toBeNull();
    expect(engine.getState().personDetected).toBe(false);
  });

  it("surfaces worker errors", () => {
    const { worker, engine } = setup();
    engine.start();
    worker.reply({ type: "error", message: "model failed to load" });
    expect(engine.getState()).toMatchObject({ status: "error", error: "model failed to load" });
  });

  it("shuts the worker down on stop", () => {
    const { worker, engine } = setup();
    engine.start();
    ready(worker);
    engine.stop();
    expect(worker.terminated).toBe(true);
    expect(worker.sent.at(-1)).toEqual({ type: "close" });
    expect(engine.getState().status).toBe("off");
  });
});
