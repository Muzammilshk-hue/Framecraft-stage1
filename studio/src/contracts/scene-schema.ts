/**
 * Versioned scene JSON contract for the unified SVG/vector renderer.
 *
 * Strongly typed, AI-friendly surface. Production scenes are validated with
 * Zod (see scene-validation.zod.ts) before being consumed by the renderer.
 * This file contains no executable markup or scripts.
 */

import type { PoseId } from "../scene/poses/stickman-poses";
import type { PropId } from "../scene/props/reusable-props";
import type { StickmanRig } from "../scene/rig/stickman-rig";
import type { LayoutConfig } from "./scene-layouts";
import { ILLUSTRATION_RIG } from "./illustration-assets";
import type { IllustrationPose, IllustrationReusableProp } from "./illustration-assets";

export const SCENE_SCHEMA_VERSION = 1 as const;
export type SceneSchemaVersion = typeof SCENE_SCHEMA_VERSION;

export type SceneId = string;
export type LayerId = string;
export type RigId = "rig.stickman.default";
export type IllustrationRigIdType = typeof ILLUSTRATION_RIG.id;
export type IllustrationPoseIdType = IllustrationPose["id"];
export type IllustrationPropIdType = IllustrationReusableProp["id"];

export type Point = { x: number; y: number };

export type Transform2D = {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotationDegrees: number;
  opacity: number;
};

export type StickmanInstance = {
  kind: "stickman";
  rigId: RigId;
  poseId: PoseId;
  transform: Transform2D;
  layerId: LayerId;
  zIndex: number;
  id?: string;
};

export type PropInstance = {
  kind: "prop";
  propId: PropId;
  transform: Transform2D;
  layerId: LayerId;
  zIndex: number;
  id?: string;
};

export type IllustrationInstance = {
  kind: "illustration";
  rigId: IllustrationRigIdType;
  poseId: IllustrationPoseIdType;
  transform: Transform2D;
  layerId: LayerId;
  zIndex: number;
  id?: string;
};

export type IllustrationPropInstance = {
  kind: "illustrationProp";
  propId: IllustrationPropIdType;
  transform: Transform2D;
  layerId: LayerId;
  zIndex: number;
  id?: string;
};

export type SceneElement = StickmanInstance | PropInstance | IllustrationInstance | IllustrationPropInstance;

export type Layer = {
  id: LayerId;
  name: string;
  visible: boolean;
  locked: boolean;
};

export type CanvasSettings = {
  width: number;
  height: number;
  aspectPreset: "9:16" | "16:9" | "1:1" | "4:5" | "3:4" | "custom";
  background: string;
};

export type SceneAudio = {
  enabled: boolean;
  trackId?: string;
  gain: number;
};

export type SceneJSON = {
  schemaVersion: SceneSchemaVersion;
  sceneId: SceneId;
  title: string;
  createdAt: string;
  updatedAt: string;
  durationSeconds: number;
  frameRate: number;
  canvas: CanvasSettings;
  layers: Layer[];
  elements: SceneElement[];
  audio?: SceneAudio;
  /** Optional layout preset configuration for the unified renderer. */
  layout?: LayoutConfig;
};

export type SceneAssetReference = { rigId: RigId; poseId: PoseId; propId: PropId };

export function isStickman(element: SceneElement): element is StickmanInstance {
  return element.kind === "stickman";
}

export function isProp(element: SceneElement): element is PropInstance {
  return element.kind === "prop";
}

export function isIllustration(element: SceneElement): element is IllustrationInstance {
  return element.kind === "illustration";
}

export function isIllustrationProp(element: SceneElement): element is IllustrationPropInstance {
  return element.kind === "illustrationProp";
}

export type ValidatedScene = {
  scene: SceneJSON;
  rig: StickmanRig;
};
