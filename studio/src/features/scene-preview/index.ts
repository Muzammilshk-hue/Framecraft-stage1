/**
 * Scene Preview exports — deterministic SVG-to-React preview with playback controls.
 * Uses the unified animation engine and scene clock. No generator-2d relocation.
 */

export {
  ScenePreview,
  svgNodeToElement,
  svgFrameToElement,
  type ScenePreviewProps,
} from "./ScenePreview";

export {
  ScenePreviewPlayer,
  clampFrameIndex,
  advancePlayhead,
  type ScenePreviewPlayerProps,
  type PlayheadAdvance,
} from "./ScenePreviewPlayer";

export {
  buildSampleScene,
  loadSampleScene,
  SAMPLE_SCENE_ID,
  SAMPLE_SCENE_TITLE,
} from "./sample-scene";