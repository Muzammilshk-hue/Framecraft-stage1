import { describe, expect, it } from "vitest";
import type { SceneJSONInput } from "../src/contracts/scene-validation.zod";
import {
  parseSceneJSON,
  safeParseSceneJSON,
  validateSceneElements,
  isWhitelistedAssetId,
} from "../src/contracts/scene-validation.zod";
import { isStickman, isProp } from "../src/contracts/scene-schema";
import { STICKMAN_RIG } from "../src/scene/rig/stickman-rig";
import { STICKMAN_POSES, poseById, validatePoseAgainstRig } from "../src/scene/poses/stickman-poses";
import { REUSABLE_PROPS, propById } from "../src/scene/props/reusable-props";

const baseScene: SceneJSONInput = {
  schemaVersion: 1,
  sceneId: "scene-integration-1",
  title: "Integration Scene",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  durationSeconds: 5,
  frameRate: 24,
  canvas: { width: 1080, height: 1920, aspectPreset: "9:16" as const, background: "#0A0A2C" },
  layers: [{ id: "layer-1", name: "Main", visible: true, locked: false }],
  elements: [
    {
      kind: "stickman",
      rigId: "rig.stickman.default",
      poseId: "celebrate",
      transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
      layerId: "layer-1",
      zIndex: 0,
    },
    {
      kind: "prop",
      propId: "lightbulb",
      transform: { x: 40, y: -40, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
      layerId: "layer-1",
      zIndex: 1,
    },
  ],
};

describe("SceneJSON integration (schema + rig + poses + props)", () => {
  it("validates a full stickman + prop scene and resolves every ID against its catalog", () => {
    const parsed = parseSceneJSON(baseScene);
    expect(parsed.elements).toHaveLength(2);

    const stickman = parsed.elements[0];
    expect(isStickman(stickman)).toBe(true);
    if (isStickman(stickman)) {
      const pose = poseById(stickman.poseId);
      expect(pose).toBeDefined();
      expect(validatePoseAgainstRig(pose!, STICKMAN_RIG)).toBeNull();
    }

    const prop = parsed.elements[1];
    expect(isProp(prop)).toBe(true);
    if (isProp(prop)) {
      expect(propById(prop.propId)).toBeDefined();
      expect(isWhitelistedAssetId(prop.propId)).toBe(true);
    }
  });

  it("validates element/layer references through validateSceneElements", () => {
    const result = validateSceneElements(baseScene);
    expect(result.success).toBe(true);
  });

  it("rejects unknown rig id safely", () => {
    const invalid = {
      ...baseScene,
      elements: [{ ...baseScene.elements[0], rigId: "rig.stickman.fake" }],
    } as unknown;
    expect(safeParseSceneJSON(invalid).success).toBe(false);
  });

  it("rejects unknown pose id safely", () => {
    const invalid = {
      ...baseScene,
      elements: [{ ...baseScene.elements[0], poseId: "not_a_pose" }],
    } as unknown;
    expect(safeParseSceneJSON(invalid).success).toBe(false);
  });

  it("rejects unknown prop id safely", () => {
    const invalid = {
      ...baseScene,
      elements: [{ ...baseScene.elements[1], propId: "not_a_prop" }],
    } as unknown;
    expect(safeParseSceneJSON(invalid).success).toBe(false);
  });

  it("exposes exactly one rig, 12 poses and 11 props as the whitelist source of truth", () => {
    expect(Object.keys(STICKMAN_POSES)).toHaveLength(12);
    expect(Object.keys(REUSABLE_PROPS)).toHaveLength(11);
  });
});
