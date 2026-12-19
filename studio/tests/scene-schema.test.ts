import { describe, expect, it } from "vitest";
import { parseSceneJSON, safeParseSceneJSON } from "../src/contracts/scene-validation.zod";
import type { PoseId } from "../src/scene/poses/stickman-poses";
import type { PropId } from "../src/scene/props/reusable-props";

const baseScene = {
  schemaVersion: 1,
  sceneId: "scene-test-1",
  title: "Test Scene",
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
      poseId: "idle" as PoseId,
      transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
      layerId: "layer-1",
      zIndex: 0,
    },
    {
      kind: "prop",
      propId: "lightbulb" as PropId,
      transform: { x: 40, y: -40, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
      layerId: "layer-1",
      zIndex: 1,
    },
  ],
};

describe("SceneJSON Zod schema", () => {
  it("accepts a valid stickman + prop scene", () => {
    const result = safeParseSceneJSON(baseScene);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.schemaVersion).toBe(1);
  });

  it("parses and returns typed data", () => {
    const parsed = parseSceneJSON(baseScene);
    expect(parsed.elements).toHaveLength(2);
    expect(parsed.elements[0].kind).toBe("stickman");
    expect(parsed.elements[1].kind).toBe("prop");
  });

  it("rejects unknown schema version", () => {
    const invalid = { ...baseScene, schemaVersion: 99 } as unknown;
    const result = safeParseSceneJSON(invalid);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map((issue) => issue.path.join("."))).toContain("schemaVersion");
  });

  it("rejects non-whitelisted pose id", () => {
    const invalid = {
      ...baseScene,
      elements: [{ ...baseScene.elements[0], poseId: "not_a_pose" as PoseId }],
    } as unknown;
    const result = safeParseSceneJSON(invalid);
    expect(result.success).toBe(false);
  });

  it("rejects non-whitelisted prop id", () => {
    const invalid = {
      ...baseScene,
      elements: [{ ...baseScene.elements[1], propId: "not_a_prop" as PropId }],
    } as unknown;
    const result = safeParseSceneJSON(invalid);
    expect(result.success).toBe(false);
  });

  it("rejects opacity outside 0-1", () => {
    const invalid = {
      ...baseScene,
      elements: [{ ...baseScene.elements[0], transform: { ...baseScene.elements[0].transform, opacity: 1.5 } }],
    } as unknown;
    const result = safeParseSceneJSON(invalid);
    expect(result.success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const result = safeParseSceneJSON({});
    expect(result.success).toBe(false);
  });
});
