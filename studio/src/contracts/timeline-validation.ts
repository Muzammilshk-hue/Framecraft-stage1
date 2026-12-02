import type { Clip, StudioProjectContract } from "./studio-project";
import type { ValidationIssue } from "./studio-project-validation";

export function ticksPerSecond(numerator: number, denominator: number): number | null {
  if (!Number.isSafeInteger(numerator) || numerator <= 0 || !Number.isSafeInteger(denominator) || denominator <= 0) return null;
  const rate = numerator / denominator;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

export function secondsToTicks(seconds: number, ticksNumerator: number, ticksDenominator: number): number | null {
  const rate = ticksPerSecond(ticksNumerator, ticksDenominator);
  if (rate === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const ticks = Math.round(seconds * rate);
  return Number.isSafeInteger(ticks) && ticks >= 0 ? ticks : null;
}

export function ticksToSeconds(ticks: number, ticksNumerator: number, ticksDenominator: number): number | null {
  const rate = ticksPerSecond(ticksNumerator, ticksDenominator);
  if (rate === null || !Number.isSafeInteger(ticks) || ticks < 0) return null;
  return ticks / rate;
}

export function getClipDurationTicks(clip: Clip): number {
  return Math.ceil((clip.sourceOutTick - clip.sourceInTick) / (clip.speed ?? 1));
}

export function validateTimeline(project: StudioProjectContract): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const trackOrders = new Set<number>();
  project.tracks.forEach((track, trackIndex) => {
    if (trackOrders.has(track.order)) issues.push({ path: `tracks[${trackIndex}].order`, message: "Track order values must be unique." });
    trackOrders.add(track.order);
    const clips = [...track.clips].sort((a, b) => a.startTick - b.startTick);
    clips.forEach((clip, clipIndex) => {
      const path = `tracks[${trackIndex}].clips[${clipIndex}]`;
      const asset = assets.get(clip.assetId);
      if (!asset) return;
      if (asset.durationTicks !== undefined && clip.sourceOutTick > asset.durationTicks) {
        issues.push({ path: `${path}.sourceOutTick`, message: "Source range exceeds the asset duration." });
      }
      if (clip.keyframes) clip.keyframes.forEach((keyframe, keyframeIndex) => {
        const duration = getClipDurationTicks(clip);
        if (keyframe.atTick > duration) issues.push({ path: `${path}.keyframes[${keyframeIndex}].atTick`, message: "Keyframe offset must fall within the clip duration." });
      });
      if (clip.audio) {
        const duration = getClipDurationTicks(clip);
        if (clip.audio.fadeInTicks > duration || clip.audio.fadeOutTicks > duration) {
          issues.push({ path: `${path}.audio`, message: "Audio fades cannot exceed the clip duration." });
        }
      }
      if (clipIndex > 0) {
        const previous = clips[clipIndex - 1];
        const previousEnd = previous.startTick + getClipDurationTicks(previous);
        const overlapTicks = previousEnd - clip.startTick;
        if (overlapTicks > 0) {
          const allowedOverlap = Math.max(previous.transitionOut?.durationTicks ?? 0, clip.transitionIn?.durationTicks ?? 0);
          if (overlapTicks > allowedOverlap) issues.push({ path, message: "Clip overlap cannot exceed the adjacent transition duration." });
        }
      }
    });
  });
  return issues;
}
