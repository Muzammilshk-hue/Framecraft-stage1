import type { ExportPlanSegment, TimelineSegment } from "../../contracts/studio-project";

export const MIN_SEGMENT_DURATION = 1 / 30;

export function createInitialSegments(duration: number): TimelineSegment[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  return [{ id: "clip-1", sourceStart: 0, sourceEnd: duration }];
}

export function getSequenceDuration(segments: TimelineSegment[]): number {
  return segments.reduce((total, segment) => total + Math.max(0, segment.sourceEnd - segment.sourceStart), 0);
}

export function createExportPlan(segments: TimelineSegment[]): ExportPlanSegment[] {
  let sequenceStart = 0;
  return segments.map((segment) => {
    const duration = segment.sourceEnd - segment.sourceStart;
    const planSegment = { ...segment, sequenceStart, sequenceEnd: sequenceStart + duration };
    sequenceStart += duration;
    return planSegment;
  });
}

export function sequenceTimeToSourceTime(
  segments: TimelineSegment[],
  sequenceTime: number,
): { sourceTime: number; segmentIndex: number; sequenceTime: number } | null {
  if (segments.length === 0) return null;
  const total = getSequenceDuration(segments);
  const clampedTime = Math.min(Math.max(sequenceTime, 0), total);
  let elapsed = 0;

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const duration = segment.sourceEnd - segment.sourceStart;
    const isLast = index === segments.length - 1;
    if (clampedTime < elapsed + duration || isLast) {
      return {
        sourceTime: segment.sourceStart + Math.min(Math.max(clampedTime - elapsed, 0), duration),
        segmentIndex: index,
        sequenceTime: clampedTime,
      };
    }
    elapsed += duration;
  }

  return null;
}

export function sourceTimeToSequenceTime(
  segments: TimelineSegment[],
  sourceTime: number,
): { sequenceTime: number; segmentIndex: number } | null {
  let elapsed = 0;
  let closest: { sequenceTime: number; segmentIndex: number; distance: number } | null = null;

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const duration = segment.sourceEnd - segment.sourceStart;
    if (sourceTime >= segment.sourceStart && sourceTime <= segment.sourceEnd) {
      return { sequenceTime: elapsed + Math.min(sourceTime - segment.sourceStart, duration), segmentIndex: index };
    }

    const nearestSourceTime = sourceTime < segment.sourceStart ? segment.sourceStart : segment.sourceEnd;
    const candidate = {
      sequenceTime: elapsed + (nearestSourceTime === segment.sourceEnd ? duration : 0),
      segmentIndex: index,
      distance: Math.abs(sourceTime - nearestSourceTime),
    };
    if (closest === null || candidate.distance < closest.distance) closest = candidate;
    elapsed += duration;
  }

  return closest;
}

export function setSegmentInPoint(
  segments: TimelineSegment[],
  segmentId: string,
  sourceTime: number,
): TimelineSegment[] | null {
  const index = segments.findIndex((segment) => segment.id === segmentId);
  if (index < 0) return null;
  const segment = segments[index];
  const nextStart = Math.max(segment.sourceStart, sourceTime);
  if (!Number.isFinite(nextStart) || nextStart >= segment.sourceEnd - MIN_SEGMENT_DURATION) return null;

  return segments.map((item, itemIndex) =>
    itemIndex === index ? { ...item, sourceStart: nextStart } : item,
  );
}

export function setSegmentOutPoint(
  segments: TimelineSegment[],
  segmentId: string,
  sourceTime: number,
): TimelineSegment[] | null {
  const index = segments.findIndex((segment) => segment.id === segmentId);
  if (index < 0) return null;
  const segment = segments[index];
  const nextEnd = Math.min(segment.sourceEnd, sourceTime);
  if (!Number.isFinite(nextEnd) || nextEnd <= segment.sourceStart + MIN_SEGMENT_DURATION) return null;

  return segments.map((item, itemIndex) =>
    itemIndex === index ? { ...item, sourceEnd: nextEnd } : item,
  );
}

export function splitSegmentAtSourceTime(
  segments: TimelineSegment[],
  segmentId: string,
  sourceTime: number,
): { segments: TimelineSegment[]; selectedSegmentId: string } | null {
  const index = segments.findIndex((segment) => segment.id === segmentId);
  if (index < 0) return null;
  const segment = segments[index];
  const splitAt = sourceTime;
  if (
    !Number.isFinite(splitAt) ||
    splitAt <= segment.sourceStart + MIN_SEGMENT_DURATION ||
    splitAt >= segment.sourceEnd - MIN_SEGMENT_DURATION
  ) {
    return null;
  }

  const leftId = `${segment.id}-a-${Math.round(splitAt * 1000)}`;
  const rightId = `${segment.id}-b-${Math.round(splitAt * 1000)}`;
  const replacement: TimelineSegment[] = [
    { id: leftId, sourceStart: segment.sourceStart, sourceEnd: splitAt },
    { id: rightId, sourceStart: splitAt, sourceEnd: segment.sourceEnd },
  ];
  return {
    segments: [...segments.slice(0, index), ...replacement, ...segments.slice(index + 1)],
    selectedSegmentId: leftId,
  };
}

export function formatTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = Math.floor(safeSeconds % 60);
  const tenths = Math.floor((safeSeconds % 1) * 10);
  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
