import type { StudioProjectContract } from "../../contracts/studio-project";
import { clipEndTick, TICKS_PER_SECOND, timelineEndTick, projectDurationTicks } from "../../core/timeline-queries";

export const ZOOM_LEVELS_PX_PER_SECOND = [30, 60, 120, 240] as const;
export const DEFAULT_ZOOM_INDEX = 1;
export const SNAP_THRESHOLD_PX = 8;
const MIN_TIMELINE_SECONDS = 5;
const RULER_LABEL_SPACING_PX = 90;
const RULER_STEPS_SECONDS = [0.5, 1, 2, 5, 10, 15, 30, 60] as const;

export function clampZoomIndex(index: number): number {
  return Math.min(Math.max(index, 0), ZOOM_LEVELS_PX_PER_SECOND.length - 1);
}

export function tickToPx(tick: number, pxPerSecond: number): number {
  return (tick / TICKS_PER_SECOND) * pxPerSecond;
}

export function pxToTick(px: number, pxPerSecond: number): number {
  return Math.round((px / pxPerSecond) * TICKS_PER_SECOND);
}

/** Total scrollable width in ticks: bounded by the configured project duration
 *  (falls back to timeline end), with a small minimum so empty timelines still
 *  show a ruler. */
export function timelineSpanTicks(project: StudioProjectContract): number {
  return Math.max(projectDurationTicks(project), timelineEndTick(project), MIN_TIMELINE_SECONDS * TICKS_PER_SECOND);
}

export function snapCandidates(project: StudioProjectContract, playheadTick: number, excludedClipIds: ReadonlySet<string>): number[] {
  const values = new Set<number>([0, playheadTick]);
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      if (excludedClipIds.has(clip.id)) continue;
      values.add(clip.startTick);
      values.add(clipEndTick(clip));
    }
  }
  return [...values].sort((a, b) => a - b);
}

/** Returns the nearest candidate within the pixel threshold, so snapping stays consistent across zoom levels. */
export function snapTick(tick: number, candidates: readonly number[], pxPerSecond: number, thresholdPx = SNAP_THRESHOLD_PX): number {
  const thresholdTicks = pxToTick(thresholdPx, pxPerSecond);
  let best: { value: number; distance: number } | null = null;
  for (const candidate of candidates) {
    const distance = Math.abs(candidate - tick);
    if (distance <= thresholdTicks && (best === null || distance < best.distance)) best = { value: candidate, distance };
  }
  return best ? best.value : tick;
}

export function rulerStepSeconds(pxPerSecond: number): number {
  return RULER_STEPS_SECONDS.find((step) => step * pxPerSecond >= RULER_LABEL_SPACING_PX) ?? RULER_STEPS_SECONDS[RULER_STEPS_SECONDS.length - 1];
}

export function formatTimecode(tick: number): string {
  const totalSeconds = Math.max(tick, 0) / TICKS_PER_SECOND;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = (totalSeconds % 60).toFixed(1).padStart(4, "0");
  return `${String(minutes).padStart(2, "0")}:${seconds}`;
}
