import { describe, expect, it } from "vitest";
import {
  createExportPlan,
  createInitialSegments,
  getSequenceDuration,
  sequenceTimeToSourceTime,
  setSegmentInPoint,
  setSegmentOutPoint,
  sourceTimeToSequenceTime,
  splitSegmentAtSourceTime,
} from "../src/features/timeline/timeline-operations";

describe("timeline operations", () => {
  it("creates an initial range only for a finite positive duration", () => {
    expect(createInitialSegments(12)).toEqual([{ id: "clip-1", sourceStart: 0, sourceEnd: 12 }]);
    expect(createInitialSegments(0)).toEqual([]);
    expect(createInitialSegments(Number.NaN)).toEqual([]);
  });

  it("maps edited sequence time across split source ranges", () => {
    const segments = [
      { id: "left", sourceStart: 2, sourceEnd: 5 },
      { id: "right", sourceStart: 8, sourceEnd: 10 },
    ];

    expect(getSequenceDuration(segments)).toBe(5);
    expect(sequenceTimeToSourceTime(segments, 3.5)?.sourceTime).toBe(8.5);
    expect(sourceTimeToSequenceTime(segments, 9)?.sequenceTime).toBe(4);
    expect(sourceTimeToSequenceTime(segments, 6)?.sequenceTime).toBe(3);
  });

  it("trims without changing other segment ranges and rejects empty ranges", () => {
    const segments = [
      { id: "a", sourceStart: 0, sourceEnd: 10 },
      { id: "b", sourceStart: 12, sourceEnd: 15 },
    ];
    expect(setSegmentInPoint(segments, "a", 2)?.[0]).toEqual({ id: "a", sourceStart: 2, sourceEnd: 10 });
    expect(setSegmentOutPoint(segments, "b", 14)?.[1]).toEqual({ id: "b", sourceStart: 12, sourceEnd: 14 });
    expect(setSegmentInPoint(segments, "a", 10)).toBeNull();
    expect(setSegmentOutPoint(segments, "missing", 14)).toBeNull();
  });

  it("splits at an interior source timestamp and keeps sequence duration", () => {
    const initial = [{ id: "a", sourceStart: 1, sourceEnd: 9 }];
    const result = splitSegmentAtSourceTime(initial, "a", 4.25);
    expect(result?.segments.map(({ sourceStart, sourceEnd }) => [sourceStart, sourceEnd])).toEqual([[1, 4.25], [4.25, 9]]);
    expect(getSequenceDuration(result!.segments)).toBe(8);
    expect(splitSegmentAtSourceTime(initial, "a", 1)).toBeNull();
    expect(splitSegmentAtSourceTime(initial, "a", 9)).toBeNull();
  });

  it("creates contiguous export timestamps after cuts", () => {
    const plan = createExportPlan([
      { id: "a", sourceStart: 3, sourceEnd: 5 },
      { id: "b", sourceStart: 9, sourceEnd: 12 },
    ]);
    expect(plan.map(({ sequenceStart, sequenceEnd }) => [sequenceStart, sequenceEnd])).toEqual([[0, 2], [2, 5]]);
  });
});
