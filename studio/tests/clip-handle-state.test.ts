import { describe, expect, it } from "vitest";
import { HOLD_MS, nextHandlesClipId } from "../src/features/timeline/clip-handle-state";

describe("clip-handle-state", () => {
  it("HOLD_MS is 500ms", () => {
    expect(HOLD_MS).toBe(500);
  });

  it("initial state is null", () => {
    expect(nextHandlesClipId(null, { kind: "tap-empty" })).toBeNull();
  });

  it("hold-fired sets the clip id", () => {
    expect(nextHandlesClipId(null, { kind: "hold-fired", clipId: "clip-a" })).toBe("clip-a");
  });

  it("tap-clip on the same clip clears the handles", () => {
    expect(nextHandlesClipId("clip-a", { kind: "tap-clip", clipId: "clip-a" })).toBeNull();
  });

  it("tap-clip on another clip clears the handles", () => {
    expect(nextHandlesClipId("clip-a", { kind: "tap-clip", clipId: "clip-b" })).toBeNull();
  });

  it("tap-empty clears the handles", () => {
    expect(nextHandlesClipId("clip-a", { kind: "tap-empty" })).toBeNull();
  });

  it("selection-cleared clears the handles", () => {
    expect(nextHandlesClipId("clip-a", { kind: "selection-cleared" })).toBeNull();
  });
});
