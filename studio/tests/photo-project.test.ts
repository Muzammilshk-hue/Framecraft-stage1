import { describe, expect, it } from "vitest";
import type { PhotoAsset } from "../../src/photo/contracts/photo-project";
import {
  addPhotoLayer,
  addPhotoText,
  createEmptyPhotoProject,
  movePhotoLayer,
  removePhotoLayer,
  removePhotoText,
  setPhotoAspect,
  updatePhotoLayerAdjustments,
  updatePhotoLayerTransform,
  updatePhotoText,
  validatePhotoProject,
} from "../../src/photo/core/photo-project";
import { photoFilterCss } from "../../src/photo/render/photo-renderer";

const NOW = "2026-12-08T10:00:00.000Z";
const LATER = "2026-12-08T10:05:00.000Z";

function photoAsset(id: string, width = 1200, height = 1600): PhotoAsset {
  return {
    id,
    name: `${id}.jpg`,
    mimeType: "image/jpeg",
    sizeBytes: 1024,
    width,
    height,
    createdAt: NOW,
    blob: new Blob(["photo"], { type: "image/jpeg" }),
  };
}

describe("photo project model", () => {
  it("creates a valid portrait project with local export defaults", () => {
    const project = createEmptyPhotoProject({
      projectId: "photo-1",
      title: "  Founder portrait  ",
      now: NOW,
      aspectId: "4:5",
    });

    expect(project.projectId).toBe("photo-1");
    expect(project.title).toBe("Founder portrait");
    expect(project.canvas).toMatchObject({ aspectId: "4:5", width: 1080, height: 1350 });
    expect(project.exportDefaults).toEqual({ format: "png", quality: 1 });
    expect(validatePhotoProject(project)).toEqual([]);
  });

  it("adds image layers in order and keeps shared assets until the last layer is removed", () => {
    const project = createEmptyPhotoProject({ projectId: "photo-2", title: "Layers", now: NOW });
    const first = addPhotoLayer(project, photoAsset("asset-1"), NOW);
    const second = addPhotoLayer(first.project, photoAsset("asset-2"), LATER);

    expect(second.project.layers.map((layer) => layer.id)).toEqual([first.layerId, second.layerId]);
    expect(second.project.assets).toHaveLength(2);

    const moved = movePhotoLayer(second.project, first.layerId, 1, LATER);
    expect(moved.layers.map((layer) => layer.id)).toEqual([second.layerId, first.layerId]);
    expect(movePhotoLayer(moved, first.layerId, 1, LATER)).toBe(moved);

    const removed = removePhotoLayer(moved, first.layerId, LATER);
    expect(removed.layers).toHaveLength(1);
    expect(removed.assets.map((asset) => asset.id)).toEqual(["asset-2"]);
  });

  it("updates aspect ratio and clamps framing and color adjustments", () => {
    const project = createEmptyPhotoProject({ projectId: "photo-3", title: "Framing", now: NOW });
    const added = addPhotoLayer(project, photoAsset("asset-3"), NOW);
    const landscape = setPhotoAspect(added.project, "16:9", LATER);

    expect(landscape.canvas).toMatchObject({ aspectId: "16:9", width: 1920, height: 1080 });

    const framed = updatePhotoLayerTransform(landscape, added.layerId, {
      x: 400,
      y: -400,
      scale: 9,
      rotation: 999,
    }, LATER);
    expect(framed.layers[0].transform).toEqual({ x: 100, y: -100, scale: 3, rotation: 180, fit: "cover" });

    const graded = updatePhotoLayerAdjustments(framed, added.layerId, {
      brightness: 160,
      contrast: -220,
      saturation: 40,
      warmth: -900,
    }, LATER);
    expect(graded.layers[0].adjustments).toEqual({
      brightness: 100,
      contrast: -100,
      saturation: 40,
      warmth: -100,
    });
  });

  it("adds, edits and removes text layers", () => {
    const project = createEmptyPhotoProject({ projectId: "photo-4", title: "Titles", now: NOW });
    const added = addPhotoText(project, "FrameCraft", NOW);
    expect(added.project.texts).toHaveLength(1);

    const updated = updatePhotoText(added.project, added.textId, {
      text: "Made local",
      x: 8,
      y: -3,
      size: 0.5,
      align: "right",
    }, LATER);
    expect(updated.texts[0]).toMatchObject({
      text: "Made local",
      x: 1,
      y: 0,
      size: 0.24,
      align: "right",
    });

    const removed = removePhotoText(updated, added.textId, LATER);
    expect(removed.texts).toEqual([]);
  });

  it("reports project damage instead of silently exporting invalid layers", () => {
    const project = createEmptyPhotoProject({ projectId: "photo-5", title: "Broken", now: NOW });
    project.layers.push({
      id: "orphan",
      assetId: "missing",
      opacity: 2,
      transform: { x: 0, y: 0, scale: 0, rotation: 0, fit: "cover" },
      adjustments: { brightness: 0, contrast: 0, saturation: 0, warmth: 0 },
    });

    expect(validatePhotoProject(project)).toEqual(expect.arrayContaining([
      "Layer orphan references missing media.",
      "Layer orphan opacity is out of range.",
      "Layer orphan scale must be positive.",
    ]));
  });

  it("generates a matching CSS filter for preview and PNG export", () => {
    expect(photoFilterCss({ brightness: 20, contrast: -10, saturation: 30, warmth: 50 }))
      .toContain("brightness(1.200)");
    expect(photoFilterCss({ brightness: 0, contrast: 0, saturation: 0, warmth: -100 }))
      .toContain("hue-rotate(-18.00deg)");
  });
});
