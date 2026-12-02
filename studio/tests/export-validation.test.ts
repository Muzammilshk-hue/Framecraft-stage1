import { describe, expect, it } from "vitest";
import { getOutputDimensions } from "../src/engine/export-video";

describe("bounded MP4 output profile", () => {
  it("does not upscale small sources", () => {
    expect(getOutputDimensions(640, 360)).toEqual({ width: 640, height: 360 });
  });

  it("caps large landscape and portrait sources at a 1280-pixel long edge", () => {
    expect(getOutputDimensions(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(getOutputDimensions(2160, 3840)).toEqual({ width: 720, height: 1280 });
  });

  it("uses even dimensions required by common MP4 H.264 profiles", () => {
    const dimensions = getOutputDimensions(1919, 1079);
    expect(dimensions.width % 2).toBe(0);
    expect(dimensions.height % 2).toBe(0);
  });
});
