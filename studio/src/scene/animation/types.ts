/**
 * Plain SVG node data for the deterministic, DOM-free animation engine.
 *
 * This file contains only data types. It produces no executable markup,
 * scripts, or AI-generated content. All rendering output is a plain object
 * tree that a consumer (e.g. a React preview) can serialize to SVG.
 */

import type { SceneJSON, Transform2D } from "../../contracts/scene-schema";

export type SvgNode = {
  tag: string;
  attrs: Record<string, string | number>;
  children: SvgNode[];
};

export type SvgFrame = {
  frameIndex: number;
  timeSeconds: number;
  durationSeconds: number;
  frameRate: number;
  width: number;
  height: number;
  viewBox: string;
  background: string;
  nodes: SvgNode[];
};

export type RenderResult = {
  frame: SvgFrame;
  warnings: string[];
};

export type MotionPresetConfig = {
  /** Distance in rig units / canvas px for slide presets. */
  distance?: number;
  /** Amplitude in rig units / canvas px for oscillating presets. */
  amplitude?: number;
  /** Cycles per second for oscillating presets. */
  frequency?: number;
  /** Starting opacity (0-1). */
  fromOpacity?: number;
  /** Ending opacity (0-1). */
  toOpacity?: number;
  /** Starting scale (uniform). */
  fromScale?: number;
  /** Ending scale (uniform). */
  toScale?: number;
};

export type EasingFn = (t: number) => number;

export type MotionPreset = (
  progress: number,
  config?: MotionPresetConfig,
) => Partial<Transform2D>;

export type SceneClock = {
  frameCount: number;
  durationSeconds: number;
  frameRate: number;
  /** Time in seconds for a frame index; frame 0 -> 0, last frame -> ~durationSeconds. */
  timeForFrame(frameIndex: number): number;
  /** Eased progress 0->1 across frames; frame 0 -> 0, last frame -> 1. */
  progressForFrame(frameIndex: number): number;
  /** Clamped frame index for a time in seconds. */
  frameIndexForTime(timeSeconds: number): number;
};

export type AnimationEngineOptions = {
  /** Optional per-element motion preset overrides applied at this frame. */
  elementPresets?: ReadonlyArray<{
    elementIndex: number;
    presetId: string;
    config?: MotionPresetConfig;
    progress: number;
  }>;
};

export type RenderFrameInput = {
  scene: SceneJSON;
  frameIndex: number;
  options?: AnimationEngineOptions;
};
