/**
 * Strict Zod v4 validation for SceneJSON.
 *
 * AI output and imported scene JSON are parsed through these schemas. Only
 * whitelisted rig/pose/prop asset IDs are accepted. Parsed data is never
 * executed as JS, HTML, or SVG.
 */

import { z } from "zod";
import type { PoseId } from "../scene/poses/stickman-poses";
import type { PropId } from "../scene/props/reusable-props";
import type { RigId, SceneJSON, IllustrationRigIdType, IllustrationPoseIdType, IllustrationPropIdType } from "./scene-schema";
import { STICKMAN_POSES } from "../scene/poses/stickman-poses";
import { REUSABLE_PROPS } from "../scene/props/reusable-props";
import { STICKMAN_RIG_ID } from "../scene/rig/stickman-rig";
import { ILLUSTRATION_RIG_ID, ILLUSTRATION_POSES, ILLUSTRATION_REUSABLE_PROPS, isWhitelistedIllustrationAssetId } from "./illustration-assets";

export { WHITELISTED_LAYOUT_IDS } from "./scene-layouts";

const RIG_IDS: readonly RigId[] = [STICKMAN_RIG_ID];
const POSE_IDS: readonly PoseId[] = Object.keys(STICKMAN_POSES) as PoseId[];
const PROP_IDS: readonly PropId[] = Object.keys(REUSABLE_PROPS) as PropId[];

const ILLUSTRATION_RIG_IDS: readonly IllustrationRigIdType[] = [ILLUSTRATION_RIG_ID];
const ILLUSTRATION_POSE_IDS: readonly IllustrationPoseIdType[] = Object.keys(ILLUSTRATION_POSES) as IllustrationPoseIdType[];
const ILLUSTRATION_PROP_IDS: readonly IllustrationPropIdType[] = Object.keys(ILLUSTRATION_REUSABLE_PROPS) as IllustrationPropIdType[];

export const WHITELISTED_RIG_IDS: readonly string[] = [...RIG_IDS];
export const WHITELISTED_POSE_IDS: readonly string[] = [...POSE_IDS];
export const WHITELISTED_PROP_IDS: readonly string[] = [...PROP_IDS];
export const WHITELISTED_ILLUSTRATION_RIG_IDS: readonly string[] = [...ILLUSTRATION_RIG_IDS];
export const WHITELISTED_ILLUSTRATION_POSE_IDS: readonly string[] = [...ILLUSTRATION_POSE_IDS];
export const WHITELISTED_ILLUSTRATION_PROP_IDS: readonly string[] = [...ILLUSTRATION_PROP_IDS];

/** Whitelist membership check used by the renderer importer and AI guardrails. */
export function isWhitelistedAssetId(id: string): boolean {
  return (
    RIG_IDS.includes(id as RigId) ||
    POSE_IDS.includes(id as PoseId) ||
    PROP_IDS.includes(id as PropId) ||
    isWhitelistedIllustrationAssetId(id)
  );
}

const transform2D = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    scaleX: z.number().finite().positive(),
    scaleY: z.number().finite().positive(),
    rotationDegrees: z.number().finite(),
    opacity: z.number().finite().min(0).max(1),
  })
  .strict();

const layer = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    visible: z.boolean(),
    locked: z.boolean(),
  })
  .strict();

const stickmanInstance = z
  .object({
    kind: z.literal("stickman"),
    rigId: z.enum(RIG_IDS as [RigId, ...RigId[]]),
    poseId: z.enum(POSE_IDS as [PoseId, ...PoseId[]]),
    transform: transform2D,
    layerId: z.string().min(1),
    zIndex: z.number().int(),
    id: z.string().optional(),
  })
  .strict();

const propInstance = z
  .object({
    kind: z.literal("prop"),
    propId: z.enum(PROP_IDS as [PropId, ...PropId[]]),
    transform: transform2D,
    layerId: z.string().min(1),
    zIndex: z.number().int(),
    id: z.string().optional(),
  })
  .strict();

const illustrationInstance = z
  .object({
    kind: z.literal("illustration"),
    rigId: z.enum(ILLUSTRATION_RIG_IDS as [IllustrationRigIdType, ...IllustrationRigIdType[]]),
    poseId: z.enum(ILLUSTRATION_POSE_IDS as [IllustrationPoseIdType, ...IllustrationPoseIdType[]]),
    transform: transform2D,
    layerId: z.string().min(1),
    zIndex: z.number().int(),
    id: z.string().optional(),
  })
  .strict();

const illustrationPropInstance = z
  .object({
    kind: z.literal("illustrationProp"),
    propId: z.enum(ILLUSTRATION_PROP_IDS as [IllustrationPropIdType, ...IllustrationPropIdType[]]),
    transform: transform2D,
    layerId: z.string().min(1),
    zIndex: z.number().int(),
    id: z.string().optional(),
  })
  .strict();

const sceneElement = z.union([stickmanInstance, propInstance, illustrationInstance, illustrationPropInstance]);

/** Layout-specific required configuration, discriminated by whitelisted layoutId. */
const titleLayout = z
  .object({
    layoutId: z.literal("layout.title.opening"),
    anchor: z.enum(["center", "top", "bottom"]),
  })
  .strict();

const characterTextLayout = z
  .object({
    layoutId: z.literal("layout.character.text"),
    characterPosition: z.enum(["left", "right"]),
    textSide: z.enum(["left", "right"]),
  })
  .strict();

const characterObjectLayout = z
  .object({
    layoutId: z.literal("layout.character.object.sideBySide"),
    characterPosition: z.enum(["left", "right"]),
    objectPosition: z.enum(["left", "right"]),
    gap: z.number().finite().positive(),
  })
  .strict();

const chartDataLayout = z
  .object({
    layoutId: z.literal("layout.chart.data"),
    chartPosition: z.enum(["left", "right", "top", "bottom"]),
    showLegend: z.boolean().optional(),
  })
  .strict();

const processStepsLayout = z
  .object({
    layoutId: z.literal("layout.process.steps"),
    stepCount: z.number().int().positive(),
    orientation: z.enum(["horizontal", "vertical"]),
  })
  .strict();

const fullscreenVisualLayout = z
  .object({
    layoutId: z.literal("layout.fullscreen.visual"),
    fit: z.enum(["contain", "cover"]),
  })
  .strict();

export const LayoutConfigSchema = z.discriminatedUnion("layoutId", [
  titleLayout,
  characterTextLayout,
  characterObjectLayout,
  chartDataLayout,
  processStepsLayout,
  fullscreenVisualLayout,
]);

export type LayoutConfigInput = z.infer<typeof LayoutConfigSchema>;

const canvasSettings = z
  .object({
    width: z.number().int().positive().max(16384),
    height: z.number().int().positive().max(16384),
    aspectPreset: z.enum([
      "9:16",
      "16:9",
      "1:1",
      "4:5",
      "3:4",
      "custom",
    ]),
    background: z.string().min(1),
  })
  .strict();

const sceneAudio = z
  .object({
    enabled: z.boolean(),
    trackId: z.string().min(1).optional(),
    gain: z.number().finite().min(0).max(16),
  })
  .strict();

export const SceneJSONSchema = z
  .object({
    schemaVersion: z.literal(1),
    sceneId: z.string().min(1),
    title: z.string().min(1),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true }),
    durationSeconds: z.number().finite().positive(),
    frameRate: z.number().int().min(1).max(120),
    canvas: canvasSettings,
    layers: z.array(layer).min(1),
    elements: z.array(sceneElement),
    audio: sceneAudio.optional(),
    layout: LayoutConfigSchema.optional(),
  })
  .strict();

export type SceneJSONInput = z.infer<typeof SceneJSONSchema>;

/** Throws on invalid input. Returns a SceneJSON typed value. */
export function parseSceneJSON(value: unknown): SceneJSONInput {
  return SceneJSONSchema.parse(value);
}

/** Safe parse returning success/failure without throwing. */
export function safeParseSceneJSON(value: unknown) {
  return SceneJSONSchema.safeParse(value);
}

export type ValidatedScene = {
  scene: SceneJSON;
  rigId: RigId;
};

export function validateSceneElements(
  scene: SceneJSONInput,
): { success: true; scene: SceneJSON } | { success: false; issues: Array<{ path: string; message: string }> } {
  const issues: Array<{ path: string; message: string }> = [];
  const layerIds = new Set(scene.layers.map((layer) => layer.id));
  scene.elements.forEach((element, index) => {
    const path = `elements[${index}]`;
    if (!layerIds.has(element.layerId)) {
      issues.push({ path: `${path}.layerId`, message: "References a missing layer id." });
    }
    if (element.kind === "stickman" && element.rigId !== STICKMAN_RIG_ID) {
      issues.push({ path: `${path}.rigId`, message: "Rig id is not whitelisted." });
    }
    if (element.kind === "prop" && !isWhitelistedAssetId(element.propId)) {
      issues.push({ path: `${path}.propId`, message: "Prop id is not whitelisted." });
    }
    if (element.kind === "illustration" && element.rigId !== ILLUSTRATION_RIG_ID) {
      issues.push({ path: `${path}.rigId`, message: "Illustration rig id is not whitelisted." });
    }
    if (element.kind === "illustration" && !isWhitelistedAssetId(element.poseId)) {
      issues.push({ path: `${path}.poseId`, message: "Illustration pose id is not whitelisted." });
    }
    if (element.kind === "illustrationProp" && !isWhitelistedAssetId(element.propId)) {
      issues.push({ path: `${path}.propId`, message: "Illustration prop id is not whitelisted." });
    }
  });
  if (issues.length) return { success: false, issues };
  return { success: true, scene: scene as SceneJSON };
}
