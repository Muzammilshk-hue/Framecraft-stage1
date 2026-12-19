import { describe, expect, it } from "vitest";
import { safeParseSceneJSON, parseSceneJSON } from "../src/contracts/scene-validation.zod";
import {
  LAYOUT_IDS,
  isWhitelistedLayoutId,
  WHITELISTED_LAYOUT_IDS,
  LAYOUT_PRESETS,
  layoutPreset,
  CANVAS_16_9,
  CANVAS_9_16,
  safeZoneForCanvas,
  pointInSafeZone,
  elementBounds,
  rectsOverlap,
  elementsOverlap,
  wrapText,
  fitsInWidth,
  contrastRatio,
  isReadable,
  type LayoutId,
} from "../src/contracts/scene-layouts";

const baseScene = (layoutId?: LayoutId) => ({
  schemaVersion: 1,
  sceneId: "scene-layout-1",
  title: "Layout Scene",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  durationSeconds: 5,
  frameRate: 24,
  canvas: { width: 1920, height: 1080, aspectPreset: "16:9" as const, background: "#0A0A2C" },
  layers: [{ id: "layer-1", name: "Main", visible: true, locked: false }],
  elements: [
    {
      kind: "stickman",
      rigId: "rig.stickman.default",
      poseId: "idle",
      transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
      layerId: "layer-1",
      zIndex: 0,
    },
    {
      kind: "prop",
      propId: "lightbulb",
      transform: { x: 400, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 },
      layerId: "layer-1",
      zIndex: 1,
    },
  ],
  ...(layoutId ? { layout: LAYOUT_PRESETS[layoutId] } : {}),
});

describe("Scene layout presets", () => {
  it("exposes exactly six whitelisted layout ids", () => {
    expect(LAYOUT_IDS).toHaveLength(6);
    expect(WHITELISTED_LAYOUT_IDS).toHaveLength(6);
    expect(isWhitelistedLayoutId("layout.title.opening")).toBe(true);
    expect(isWhitelistedLayoutId("layout.character.text")).toBe(true);
    expect(isWhitelistedLayoutId("layout.character.object.sideBySide")).toBe(true);
    expect(isWhitelistedLayoutId("layout.chart.data")).toBe(true);
    expect(isWhitelistedLayoutId("layout.process.steps")).toBe(true);
    expect(isWhitelistedLayoutId("layout.fullscreen.visual")).toBe(true);
    expect(isWhitelistedLayoutId("layout.unknown")).toBe(false);
  });

  it("accepts all six layout presets in a valid scene", () => {
    for (const layoutId of LAYOUT_IDS) {
      const result = safeParseSceneJSON(baseScene(layoutId));
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.layout?.layoutId).toBe(layoutId);
    }
  });

  it("parses a scene with layout and keeps it optional", () => {
    const withLayout = parseSceneJSON(baseScene("layout.chart.data"));
    expect(withLayout.layout?.layoutId).toBe("layout.chart.data");

    const without = parseSceneJSON(baseScene());
    expect(without.layout).toBeUndefined();
  });

  it("rejects unknown layout id", () => {
    const invalid = { ...baseScene("layout.title.opening"), layout: { layoutId: "layout.bogus" } } as unknown;
    expect(safeParseSceneJSON(invalid).success).toBe(false);
  });

  it("rejects layout-specific missing required configuration", () => {
    const missingGap = {
      ...baseScene("layout.character.object.sideBySide"),
      layout: { layoutId: "layout.character.object.sideBySide", characterPosition: "left", objectPosition: "right" },
    } as unknown;
    expect(safeParseSceneJSON(missingGap).success).toBe(false);

    const missingStepCount = {
      ...baseScene("layout.process.steps"),
      layout: { layoutId: "layout.process.steps", orientation: "horizontal" },
    } as unknown;
    expect(safeParseSceneJSON(missingStepCount).success).toBe(false);

    const badAnchor = {
      ...baseScene("layout.title.opening"),
      layout: { layoutId: "layout.title.opening", anchor: "middle" },
    } as unknown;
    expect(safeParseSceneJSON(badAnchor).success).toBe(false);

    const badStepCount = {
      ...baseScene("layout.process.steps"),
      layout: { layoutId: "layout.process.steps", stepCount: 0, orientation: "horizontal" },
    } as unknown;
    expect(safeParseSceneJSON(badStepCount).success).toBe(false);
  });

  it("provides a default preset for every layout id", () => {
    for (const layoutId of LAYOUT_IDS) {
      const preset = layoutPreset(layoutId);
      expect(preset.layoutId).toBe(layoutId);
      expect(isWhitelistedLayoutId(preset.layoutId)).toBe(true);
    }
  });
});

describe("Layout geometry helpers", () => {
  const canvas16x9: any = { ...CANVAS_16_9, aspectPreset: "16:9" as const, background: "#0A0A2C" };
  const canvas9x16: any = { ...CANVAS_9_16, aspectPreset: "9:16" as const, background: "#0A0A2C" };

  it("computes safe zones for both 16:9 and 9:16 aspect ratios", () => {
    const zone16 = safeZoneForCanvas(canvas16x9);
    const zone9 = safeZoneForCanvas(canvas9x16);
    expect(zone16.width).toBeLessThan(canvas16x9.width);
    expect(zone16.height).toBeLessThan(canvas16x9.height);
    expect(zone9.width).toBeLessThan(canvas9x16.width);
    expect(zone9.height).toBeLessThan(canvas9x16.height);
    expect(zone16.left).toBeGreaterThan(0);
    expect(zone9.top).toBeGreaterThan(0);
  });

  it("reports points inside and outside the safe zone", () => {
    const zone = safeZoneForCanvas(canvas16x9);
    expect(pointInSafeZone(zone.left + 10, zone.top + 10, zone)).toBe(true);
    expect(pointInSafeZone(zone.right - 10, zone.bottom - 10, zone)).toBe(true);
    expect(pointInSafeZone(-100, zone.top, zone)).toBe(false);
    expect(pointInSafeZone(zone.left, zone.bottom + 1000, zone)).toBe(false);
  });

  it("detects element overlap and non-overlap deterministically", () => {
    const tA = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 };
    const tB = { x: 100, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 };
    const tFar = { x: 1000, y: 1000, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 };

    expect(elementsOverlap(tA, 200, 200, tB, 200, 200)).toBe(true);
    expect(elementsOverlap(tA, 100, 100, tFar, 100, 100)).toBe(false);
    expect(rectsOverlap({ x: 0, y: 0, width: 50, height: 50 }, { x: 25, y: 25, width: 50, height: 50 })).toBe(true);
    expect(rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 100, y: 100, width: 10, height: 10 })).toBe(false);
  });

  it("computes element bounds from transform and nominal size", () => {
    const bounds = elementBounds({ x: 100, y: 100, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 }, 200, 100);
    expect(bounds.x).toBe(0);
    expect(bounds.y).toBe(50);
    expect(bounds.width).toBe(200);
    expect(bounds.height).toBe(100);
  });
});

describe("Text fit / wrapping and contrast helpers", () => {
  it("wraps text using an explicitly supplied character width", () => {
    const lines = wrapText("hello world this is a test", 100, 5);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join(" ").replace(/\s+/g, " ")).toBe("hello world this is a test");
    expect(fitsInWidth("short", 100, 5)).toBe(true);
    expect(fitsInWidth("a very long string that exceeds the width", 20, 5)).toBe(false);
  });

  it("computes contrast ratio and readability from explicit hex colors", () => {
    const ratio = contrastRatio("#FFFFFF", "#000000");
    expect(ratio).toBeGreaterThan(10);
    expect(isReadable("#FFFFFF", "#000000")).toBe(true);
    expect(isReadable("#FFFFFF", "#FFFFEE", 4.5)).toBe(false);
    expect(isReadable("#FFFFFF", "#FFFFEE", 1.0)).toBe(true);
    expect(contrastRatio("#notacolor", "#000000")).toBeNull();
    expect(isReadable("#notacolor", "#000000")).toBeNull();
  });
});
