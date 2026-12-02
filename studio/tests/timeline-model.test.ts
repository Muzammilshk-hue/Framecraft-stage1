import { describe, expect, it } from "vitest";
import {
  DEFAULT_ZOOM_INDEX,
  SNAP_THRESHOLD_PX,
  ZOOM_LEVELS_PX_PER_SECOND,
  clampZoomIndex,
  formatTimecode,
  pxToTick,
  rulerStepSeconds,
  snapTick,
  tickToPx,
} from "../src/features/timeline/timeline-model";
import { TICKS_PER_SECOND } from "../src/core/timeline-queries";

describe("timeline view model", () => {
  it("clamps zoom to the supported levels and starts at a defined default", () => {
    expect(clampZoomIndex(-3)).toBe(0);
    expect(clampZoomIndex(99)).toBe(ZOOM_LEVELS_PX_PER_SECOND.length - 1);
    expect(ZOOM_LEVELS_PX_PER_SECOND[DEFAULT_ZOOM_INDEX]).toBeGreaterThan(0);
  });

  it("converts between ticks and pixels at a given zoom consistently", () => {
    const pxPerSecond = ZOOM_LEVELS_PX_PER_SECOND[1];
    const oneSecondTicks = TICKS_PER_SECOND;
    expect(tickToPx(oneSecondTicks, pxPerSecond)).toBeCloseTo(pxPerSecond, 5);
    expect(pxToTick(tickToPx(oneSecondTicks * 3, pxPerSecond), pxPerSecond)).toBeCloseTo(oneSecondTicks * 3, 0);
  });

  it("snaps only when a candidate is within the pixel threshold", () => {
    const pxPerSecond = 60;
    const candidates = [0, TICKS_PER_SECOND * 2];
    const nearOneSecondPastCandidate = TICKS_PER_SECOND * 2 + tickToPx(SNAP_THRESHOLD_PX / 2, pxPerSecond) / pxPerSecond * TICKS_PER_SECOND * 0.1;
    expect(snapTick(nearOneSecondPastCandidate, candidates, pxPerSecond)).toBe(TICKS_PER_SECOND * 2);
    expect(snapTick(TICKS_PER_SECOND * 5, candidates, pxPerSecond)).toBe(TICKS_PER_SECOND * 5);
  });

  it("chooses a ruler step that keeps labels readable at every zoom level", () => {
    for (const pxPerSecond of ZOOM_LEVELS_PX_PER_SECOND) {
      const step = rulerStepSeconds(pxPerSecond);
      expect(step * pxPerSecond).toBeGreaterThanOrEqual(40);
    }
  });

  it("formats timecodes with tenths of a second", () => {
    expect(formatTimecode(0)).toBe("00:00.0");
    expect(formatTimecode(TICKS_PER_SECOND * 65.5)).toBe("01:05.5");
  });
});
