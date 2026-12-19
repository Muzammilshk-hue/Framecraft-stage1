/**
 * Pure easing, interpolation and deterministic motion presets.
 *
 * All functions are deterministic functions of their inputs only. No
 * Math.random, Date.now, or timing-dependent behaviour is used.
 */

import type { EasingFn, MotionPreset, SceneClock } from "./types";

/** Clamp a value to the [0, 1] range. */
export function clamp(t: number): number {
  return Math.min(1, Math.max(0, t));
}

/** Easing functions. Each maps [0, 1] -> [0, 1] with endpoints 0 and 1. */
export const EASING: Record<string, EasingFn> = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => 1 - (1 - t) ** 3,
  easeInOutCubic: (t) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
};

/** Normalise a frame index to a 0->1 progress across [0, frameCount-1]. */
export function normalizedProgress(frameIndex: number, frameCount: number): number {
  if (frameCount <= 1) return 1;
  return clamp(frameIndex / (frameCount - 1));
}

/** Linearly interpolate between a and b using an easing function. */
export function interpolateNumber(
  a: number,
  b: number,
  t: number,
  ease: EasingFn = EASING.linear,
): number {
  return a + (b - a) * ease(clamp(t));
}

/**
 * Deterministic motion presets. Each returns a Partial<Transform2D> delta
 * for a normalised progress in [0, 1]. Consumers merge the delta onto an
 * element's explicit transform.
 */
export const MOTION_PRESETS: Record<string, MotionPreset> = {
  fadeIn: (progress) => ({
    opacity: interpolateNumber(0, 1, progress, EASING.easeInQuad),
  }),
  fadeOut: (progress) => ({
    opacity: interpolateNumber(1, 0, progress, EASING.easeOutQuad),
  }),
  slideInX: (progress, config = {}) => ({
    x: interpolateNumber(config.distance ?? 0, 0, progress, EASING.easeOutQuad),
  }),
  slideInY: (progress, config = {}) => ({
    y: interpolateNumber(config.distance ?? 0, 0, progress, EASING.easeOutQuad),
  }),
  scaleIn: (progress, config = {}) => {
    const s = interpolateNumber(
      config.fromScale ?? 0,
      config.toScale ?? 1,
      progress,
      EASING.easeInOutQuad,
    );
    return { scaleX: s, scaleY: s };
  },
  pulse: (progress, config = {}) => {
    const a = config.amplitude ?? 0.1;
    const f = config.frequency ?? 2;
    const s = 1 + a * Math.sin(2 * Math.PI * f * progress);
    return { scaleX: s, scaleY: s };
  },
  bob: (progress, config = {}) => {
    const a = config.amplitude ?? 10;
    const f = config.frequency ?? 2;
    return { y: a * Math.sin(2 * Math.PI * f * progress) };
  },
  point: (progress) => ({
    rotationDegrees: interpolateNumber(0, 15, progress, EASING.easeOutQuad),
  }),
  gesture: (progress, config = {}) => {
    const a = config.amplitude ?? 12;
    const f = config.frequency ?? 4;
    return { rotationDegrees: a * Math.sin(2 * Math.PI * f * progress) };
  },
};

export function presetById(presetId: string): MotionPreset | undefined {
  return MOTION_PRESETS[presetId];
}

/**
 * Build a deterministic scene clock.
 *
 * Endpoint behaviour (documented):
 *  - frameCount = Math.max(1, round(durationSeconds * frameRate))
 *  - timeForFrame(0) === 0
 *  - timeForFrame(frameCount - 1) === (frameCount - 1) / frameRate (~durationSeconds)
 *  - progressForFrame(0) === 0, progressForFrame(frameCount - 1) === 1
 *  - frameIndexForTime clamps to [0, frameCount - 1]
 */
export function sceneClock(
  durationSeconds: number,
  frameRate: number,
): SceneClock {
  const frameCount = Math.max(1, Math.round(durationSeconds * frameRate));
  return {
    frameCount,
    durationSeconds,
    frameRate,
    timeForFrame: (frameIndex: number) =>
      clamp(frameIndex / (frameCount - 1 || 1)) * durationSeconds,
    progressForFrame: (frameIndex: number) =>
      normalizedProgress(frameIndex, frameCount),
    frameIndexForTime: (timeSeconds: number) =>
      Math.min(frameCount - 1, Math.max(0, Math.round(timeSeconds * frameRate))),
  };
}
