import { DEFAULT_TIMEBASE, type Clip, type TransformSettings } from "../contracts/studio-project";
import { getClipDurationTicks } from "../contracts/timeline-validation";

const TICKS_PER_SECOND = DEFAULT_TIMEBASE.numerator / DEFAULT_TIMEBASE.denominator;

export const DEFAULT_TRANSFORM: TransformSettings = {
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  rotationDegrees: 0,
  crop: { top: 0, right: 0, bottom: 0, left: 0 },
  fit: "contain",
  opacity: 1,
};

const TRANSFORM_PROPERTIES = ["x", "y", "scaleX", "scaleY", "rotationDegrees", "opacity"] as const;

function easeInOut(value: number): number {
  return value < 0.5 ? 2 * value * value : 1 - ((-2 * value + 2) ** 2) / 2;
}

function interpolate(previous: number, next: number, ratio: number, interpolation: "linear" | "hold" | "ease-in-out"): number {
  if (interpolation === "hold") return previous;
  if (interpolation === "ease-in-out") return previous + (next - previous) * easeInOut(ratio);
  return previous + (next - previous) * ratio;
}

/**
 * Resolves the clip transform at a clip-local tick. Keyframes are optional; missing
 * properties use the clip's static transform (or the identity transform).
 */
export function transformAt(clip: Clip, localTick: number): TransformSettings {
  const base = clip.transform ?? DEFAULT_TRANSFORM;
  const result: TransformSettings = {
    ...base,
    crop: { ...base.crop },
  };
  const keyframes = clip.keyframes ?? [];
  for (const property of TRANSFORM_PROPERTIES) {
    const propertyKeyframes = keyframes
      .filter((keyframe) => keyframe.property === property)
      .sort((a, b) => a.atTick - b.atTick);
    if (propertyKeyframes.length === 0) continue;
    if (localTick <= propertyKeyframes[0].atTick) {
      result[property] = propertyKeyframes[0].value;
      continue;
    }
    if (localTick >= propertyKeyframes[propertyKeyframes.length - 1].atTick) {
      result[property] = propertyKeyframes[propertyKeyframes.length - 1].value;
      continue;
    }
    const nextIndex = propertyKeyframes.findIndex((keyframe) => keyframe.atTick > localTick);
    const previous = propertyKeyframes[nextIndex - 1];
    const next = propertyKeyframes[nextIndex];
    const span = next.atTick - previous.atTick;
    const ratio = span > 0 ? (localTick - previous.atTick) / span : 1;
    result[property] = interpolate(previous.value, next.value, ratio, previous.interpolation);
  }
  return {
    ...result,
    opacity: Math.min(1, Math.max(0, result.opacity)),
    scaleX: Math.max(0.001, result.scaleX),
    scaleY: Math.max(0.001, result.scaleY),
  };
}

/**
 * Transition settings are rendered as an alpha dissolve. This keeps unknown or
 * future transition names non-destructive until they receive a dedicated effect.
 */
export function transitionOpacityAt(
  clip: Clip,
  localTick: number,
  durationTicks: number,
  options: { ignoreOut?: boolean } = {},
): number {
  let opacity = 1;
  if (clip.transitionIn && clip.transitionIn.durationTicks > 0) {
    opacity *= Math.min(1, Math.max(0, localTick / clip.transitionIn.durationTicks));
  }
  const outDuration = clip.transitionOut?.durationTicks ?? 0;
  // A same-track incoming clip is composited on top with its own entrance
  // opacity. Keeping the outgoing clip opaque underneath avoids the background
  // showing through at the midpoint of the dissolve.
  if (!options.ignoreOut && outDuration > 0) {
    opacity *= Math.min(1, Math.max(0, (durationTicks - localTick) / outDuration));
  }
  return Math.min(1, Math.max(0, opacity));
}

/** Returns the audio gain multiplier for a clip-local tick, including fades. */
export function audioGainAt(clip: Clip, localTick: number, durationTicks: number): number {
  const gain = clip.audio?.gain ?? 1;
  const fadeIn = clip.audio?.fadeInTicks ?? 0;
  const fadeOut = clip.audio?.fadeOutTicks ?? 0;
  let envelope = 1;
  if (fadeIn > 0) envelope = Math.min(envelope, Math.max(0, localTick / fadeIn));
  if (fadeOut > 0) envelope = Math.min(envelope, Math.max(0, (durationTicks - localTick) / fadeOut));
  return Math.max(0, gain * envelope);
}

/** Converts a timeline tick into the source media tick for a clip, bounded by its trim range. */
export function sourceTickAt(clip: Clip, timelineTick: number): number {
  const relative = Math.max(0, timelineTick - clip.startTick);
  const source = clip.sourceInTick + Math.round(relative * (clip.speed ?? 1));
  return Math.min(Math.max(source, clip.sourceInTick), Math.max(clip.sourceInTick, clip.sourceOutTick - 1));
}

export type ClipAudioWindow = {
  sourceStartSeconds: number;
  sourceEndSeconds: number;
  outputStartSeconds: number;
  outputEndSeconds: number;
  playbackRate: number;
};

/**
 * Resolves the portion of a clip's source audio that can actually fit inside the
 * clip's timeline range. A negative sync offset can move the source start before
 * time zero; without clamping the source end, the tail would keep playing past
 * the clip and desynchronise the mix from the video.
 */
export function clipAudioWindow(clip: Clip): ClipAudioWindow | null {
  const playbackRate = Math.max(0.01, clip.speed ?? 1);
  const sourceIn = clip.sourceInTick / TICKS_PER_SECOND;
  const sourceOut = clip.sourceOutTick / TICKS_PER_SECOND;
  const outputEnd = clip.startTick / TICKS_PER_SECOND + getClipDurationTicks(clip) / TICKS_PER_SECOND;
  const syncOffset = (clip.audio?.syncOffsetTicks ?? 0) / TICKS_PER_SECOND;
  let sourceStart = sourceIn + syncOffset;
  let outputStart = clip.startTick / TICKS_PER_SECOND;
  if (sourceStart < 0) {
    outputStart += -sourceStart / playbackRate;
    sourceStart = 0;
  }
  if (outputStart >= outputEnd || sourceStart >= sourceOut) return null;
  const sourceEnd = Math.min(sourceOut, sourceStart + (outputEnd - outputStart) * playbackRate);
  if (sourceEnd <= sourceStart) return null;
  return {
    sourceStartSeconds: sourceStart,
    sourceEndSeconds: sourceEnd,
    outputStartSeconds: outputStart,
    outputEndSeconds: outputEnd,
    playbackRate,
  };
}
