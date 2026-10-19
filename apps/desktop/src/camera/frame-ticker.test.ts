import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FrameTicker } from "./frame-ticker";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("FrameTicker", () => {
  it("grabs 15 frames a second in the foreground", () => {
    const onFrame = vi.fn();
    const t = new FrameTicker({ onFrame, now: () => Date.now() });
    t.start();
    vi.advanceTimersByTime(1000);
    expect(onFrame).toHaveBeenCalledTimes(15);
    expect(t.measuredFps).toBe(15);
  });

  it("drops to 5 frames a second in the background", () => {
    const onFrame = vi.fn();
    const t = new FrameTicker({ onFrame, now: () => Date.now() });
    t.start();
    t.setMode("background");
    vi.advanceTimersByTime(1000);
    expect(onFrame).toHaveBeenCalledTimes(5);
    expect(t.targetFps).toBe(5);
  });

  it("does not count ticks where no frame was grabbed", () => {
    let ready = false;
    const t = new FrameTicker({ onFrame: () => ready, now: () => Date.now() });
    t.start();
    vi.advanceTimersByTime(1000);
    expect(t.measuredFps).toBe(0);
    ready = true;
    vi.advanceTimersByTime(1000);
    expect(t.measuredFps).toBe(15);
  });

  it("stops ticking", () => {
    const onFrame = vi.fn();
    const t = new FrameTicker({ onFrame, now: () => Date.now() });
    t.start();
    t.stop();
    vi.advanceTimersByTime(1000);
    expect(onFrame).not.toHaveBeenCalled();
    expect(t.running).toBe(false);
  });
});
