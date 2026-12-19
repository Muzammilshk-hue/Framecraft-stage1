/**
 * Built-in sample SceneJSON for the Studio scene preview.
 *
 * Demonstrates the deterministic 2D animation engine using only whitelisted
 * rig, pose, prop and layout IDs. This is demonstration content, not a
 * FrameAI-generated scene, and contains no external asset references.
 *
 * The scene is validated through the existing Zod validation pipeline before
 * being handed to the renderer.
 */

import { parseSceneJSON, validateSceneElements } from "../../contracts/scene-validation.zod";
import type { PoseId } from "../../scene/poses/stickman-poses";
import type { PropId } from "../../scene/props/reusable-props";
import type { SceneJSON } from "../../contracts/scene-schema";

export const SAMPLE_SCENE_ID = "scene.sample.stickman-intro" as const;
export const SAMPLE_SCENE_TITLE = "Stickman Intro — Sample Scene";

/** Canonical sample scene: stickman pointing right alongside a lightbulb prop. */
export function buildSampleScene(): SceneJSON {
  return parseSceneJSON({
    schemaVersion: 1,
    sceneId: SAMPLE_SCENE_ID,
    title: SAMPLE_SCENE_TITLE,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    durationSeconds: 6,
    frameRate: 24,
    canvas: { width: 1920, height: 1080, aspectPreset: "16:9", background: "#0A0A2C" },
    layers: [{ id: "layer-1", name: "Main", visible: true, locked: false }],
    elements: [
      {
        kind: "stickman",
        rigId: "rig.stickman.default",
        poseId: "point_right" as PoseId,
        transform: { x: -140, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
        layerId: "layer-1",
        zIndex: 0,
      },
      {
        kind: "prop",
        propId: "lightbulb" as PropId,
        transform: { x: 180, y: -30, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
        layerId: "layer-1",
        zIndex: 1,
      },
    ],
    layout: {
      layoutId: "layout.character.text",
      characterPosition: "left",
      textSide: "right",
    },
  });
}

/**
 * Load the sample scene through the existing validation pipeline.
 * Returns the validated scene on success, or a readable issue on failure.
 * Never throws; safe to call from UI event handlers.
 */
export function loadSampleScene(): {
  success: true;
  scene: SceneJSON;
} | { success: false; issue: string } {
  try {
    const scene = buildSampleScene();
    const validation = validateSceneElements(scene);
    if (!validation.success) {
      return {
        success: false,
        issue: validation.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
      };
    }
    return { success: true, scene };
  } catch (error) {
    return {
      success: false,
      issue: error instanceof Error ? error.message : String(error),
    };
  }
}
