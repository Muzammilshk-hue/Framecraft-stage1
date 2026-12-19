/**
 * Barrel export for the unified deterministic SVG/vector animation engine.
 */

export type {
  SvgNode,
  SvgFrame,
  RenderResult,
  RenderFrameInput,
  AnimationEngineOptions,
  MotionPresetConfig,
  EasingFn,
  MotionPreset,
  SceneClock,
} from "./types";

export type { Transform2D } from "../../contracts/scene-schema";

export {
  EASING,
  clamp,
  normalizedProgress,
  interpolateNumber,
  MOTION_PRESETS,
  presetById,
  sceneClock,
} from "./motion-presets";

export { renderFrame, layoutHintForElement, forwardKinematics, illustrationForwardKinematics } from "./animation-engine";
