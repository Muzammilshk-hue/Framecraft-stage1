import { describe, expect, it } from "vitest";
import { parseSceneJSON, isWhitelistedAssetId, validateSceneElements, safeParseSceneJSON, type SceneJSONInput } from "../src/contracts/scene-validation.zod";
import { isIllustration, isIllustrationProp } from "../src/contracts/scene-schema";
import type { SceneJSON } from "../src/contracts/scene-schema";

const baseScene = (overrides: Partial<SceneJSON> = {}): SceneJSON =>
  parseSceneJSON({
    schemaVersion: 1,
    sceneId: "scene-test-1",
    title: "Test Scene",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    durationSeconds: 2,
    frameRate: 24,
    canvas: { width: 1920, height: 1080, aspectPreset: "16:9", background: "#0A0A2C" },
    layers: [{ id: "layer-1", name: "Main", visible: true, locked: false }],
    elements: [],
    ...overrides,
  });

const createBaseScene = (): SceneJSONInput => ({
  schemaVersion: 1,
  sceneId: "scene-test",
  title: "Test",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  durationSeconds: 2,
  frameRate: 24,
  canvas: { width: 1920, height: 1080, aspectPreset: "16:9", background: "#0A0A2C" },
  layers: [{ id: "layer-1", name: "Main", visible: true, locked: false }],
  elements: [],
});

describe("SceneJSON Schema with Illustration Elements", () => {
  it("parses a valid illustration element", () => {
    const scene = baseScene({
      elements: [
        {
          kind: "illustration",
          rigId: "rig.illustration.default",
          poseId: "illustration.idle",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
      ],
    });
    expect(scene.elements).toHaveLength(1);
    expect(scene.elements[0].kind).toBe("illustration");
    if (scene.elements[0].kind === "illustration") {
      expect(scene.elements[0].rigId).toBe("rig.illustration.default");
      expect(scene.elements[0].poseId).toBe("illustration.idle");
    }
  });

  it("parses a valid illustrationProp element", () => {
    const scene = baseScene({
      elements: [
        {
          kind: "illustrationProp",
          propId: "illustration.lightbulb",
          transform: { x: 100, y: 100, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 1,
        },
      ],
    });
    expect(scene.elements).toHaveLength(1);
    expect(scene.elements[0].kind).toBe("illustrationProp");
    if (scene.elements[0].kind === "illustrationProp") {
      expect(scene.elements[0].propId).toBe("illustration.lightbulb");
    }
  });

  it("Zod validation rejects invalid illustration rig ID", () => {
    const result = safeParseSceneJSON({
      ...baseScene(),
      elements: [
        {
          kind: "illustration",
          rigId: "rig.illustration.invalid",
          poseId: "illustration.idle",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("Zod validation rejects invalid illustration pose ID", () => {
    const result = safeParseSceneJSON({
      ...baseScene(),
      elements: [
        {
          kind: "illustration",
          rigId: "rig.illustration.default",
          poseId: "illustration.invalid",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("Zod validation rejects invalid illustration prop ID", () => {
    const result = safeParseSceneJSON({
      ...baseScene(),
      elements: [
        {
          kind: "illustrationProp",
          propId: "illustration.invalid",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("allows mixed stickman, prop, illustration, and illustrationProp elements", () => {
    const scene = baseScene({
      elements: [
        {
          kind: "stickman",
          rigId: "rig.stickman.default",
          poseId: "idle",
          transform: { x: -100, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
        {
          kind: "prop",
          propId: "lightbulb",
          transform: { x: 100, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 1,
        },
        {
          kind: "illustration",
          rigId: "rig.illustration.default",
          poseId: "illustration.point_right",
          transform: { x: -100, y: 100, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 2,
        },
        {
          kind: "illustrationProp",
          propId: "illustration.coin",
          transform: { x: 100, y: 100, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 3,
        },
      ],
    });
    expect(scene.elements).toHaveLength(4);
  });

  it("type guards work for illustration elements", () => {
    const scene = baseScene({
      elements: [
        {
          kind: "illustration",
          rigId: "rig.illustration.default",
          poseId: "illustration.idle",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
        {
          kind: "illustrationProp",
          propId: "illustration.coin",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 1,
        },
      ],
    });

    const illustration = scene.elements[0];
    const illustrationProp = scene.elements[1];

    expect(isIllustration(illustration)).toBe(true);
    expect(isIllustrationProp(illustration)).toBe(false);
    expect(isIllustrationProp(illustrationProp)).toBe(true);
    expect(isIllustration(illustrationProp)).toBe(false);
  });
});

describe("validateSceneElements with Illustration", () => {
  it("validates a scene with illustration elements", () => {
    const scene = baseScene({
      elements: [
        {
          kind: "illustration",
          rigId: "rig.illustration.default",
          poseId: "illustration.idle",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
        {
          kind: "illustrationProp",
          propId: "illustration.lightbulb",
          transform: { x: 100, y: 100, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 1,
        },
      ],
    });
    const result = validateSceneElements(scene);
    expect(result.success).toBe(true);
  });

  it("rejects illustration with invalid rig ID", () => {
    const invalidScene = {
      ...createBaseScene(),
      elements: [
        {
          kind: "illustration" as const,
          rigId: "rig.illustration.invalid" as any,
          poseId: "illustration.idle",
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
      ],
    };
    const result = validateSceneElements(invalidScene as SceneJSONInput);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues.some((i) => i.message.includes("Illustration rig id"))).toBe(true);
    }
  });

  it("rejects illustration with invalid pose ID", () => {
    const invalidScene = {
      ...createBaseScene(),
      elements: [
        {
          kind: "illustration" as const,
          rigId: "rig.illustration.default",
          poseId: "illustration.invalid" as any,
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
      ],
    };
    const result = validateSceneElements(invalidScene as SceneJSONInput);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues.some((i) => i.message.includes("Illustration pose id"))).toBe(true);
    }
  });

  it("rejects illustrationProp with invalid prop ID", () => {
    const invalidScene = {
      ...createBaseScene(),
      elements: [
        {
          kind: "illustrationProp" as const,
          propId: "illustration.invalid" as any,
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
          layerId: "layer-1",
          zIndex: 0,
        },
      ],
    };
    const result = validateSceneElements(invalidScene as SceneJSONInput);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues.some((i) => i.message.includes("Illustration prop id"))).toBe(true);
    }
  });
});

describe("isWhitelistedAssetId includes illustration assets", () => {
  it("returns true for illustration rig ID", () => {
    expect(isWhitelistedAssetId("rig.illustration.default")).toBe(true);
  });

  it("returns true for illustration pose IDs", () => {
    expect(isWhitelistedAssetId("illustration.idle")).toBe(true);
    expect(isWhitelistedAssetId("illustration.walk")).toBe(true);
    expect(isWhitelistedAssetId("illustration.point_right")).toBe(true);
  });

  it("returns true for illustration prop IDs", () => {
    expect(isWhitelistedAssetId("illustration.coin")).toBe(true);
    expect(isWhitelistedAssetId("illustration.lightbulb")).toBe(true);
    expect(isWhitelistedAssetId("illustration.phone")).toBe(true);
  });

  it("returns false for non-whitelisted IDs", () => {
    expect(isWhitelistedAssetId("rig.illustration.invalid")).toBe(false);
    expect(isWhitelistedAssetId("illustration.invalid")).toBe(false);
    expect(isWhitelistedAssetId("stickman.idle")).toBe(false);
  });
});