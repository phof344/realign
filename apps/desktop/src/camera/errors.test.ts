import { describe, expect, it } from "vitest";
import { toCameraError } from "./errors";

describe("toCameraError", () => {
  it.each([
    ["NotAllowedError", "permission-denied"],
    ["SecurityError", "permission-denied"],
    ["NotReadableError", "in-use"],
    ["AbortError", "in-use"],
    ["NotFoundError", "not-found"],
    ["OverconstrainedError", "not-found"],
    ["TypeError", "unknown"],
  ])("maps %s to %s", (name, kind) => {
    const err = toCameraError(Object.assign(new Error("x"), { name }));
    expect(err.kind).toBe(kind);
    expect(err.cause).toBe(name);
    expect(err.message.length).toBeGreaterThan(10);
  });

  it("handles non-errors", () => {
    expect(toCameraError("boom").kind).toBe("unknown");
    expect(toCameraError({ name: "NotAllowedError" }).kind).toBe("permission-denied");
  });
});
