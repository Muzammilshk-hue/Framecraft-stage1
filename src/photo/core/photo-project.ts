import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  DEFAULT_PHOTO_TRANSFORM,
  PHOTO_PROJECT_SCHEMA_VERSION,
  photoAspectPreset,
  type PhotoAdjustments,
  type PhotoAsset,
  type PhotoProject,
  type PhotoTextAlign,
  type PhotoTextLayer,
  type PhotoTransform,
} from "../contracts/photo-project";

export function createPhotoId(prefix: string): string {
  const unique = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${unique}`;
}

export function clampPhotoNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function touch(project: PhotoProject, now: string): PhotoProject {
  return { ...project, updatedAt: now };
}

export function createEmptyPhotoProject(input: {
  projectId?: string;
  title: string;
  now: string;
  aspectId?: string;
}): PhotoProject {
  const aspect = photoAspectPreset(input.aspectId);
  return {
    schemaVersion: PHOTO_PROJECT_SCHEMA_VERSION,
    projectId: input.projectId ?? createPhotoId("photo-project"),
    title: input.title.trim() || "Untitled photo",
    createdAt: input.now,
    updatedAt: input.now,
    canvas: {
      aspectId: aspect.id,
      width: aspect.width,
      height: aspect.height,
      background: "#0B3B2E",
    },
    assets: [],
    layers: [],
    texts: [],
    exportDefaults: { format: "png", quality: 1 },
  };
}

export function setPhotoAspect(project: PhotoProject, aspectId: string, now: string): PhotoProject {
  const aspect = photoAspectPreset(aspectId);
  return touch({
    ...project,
    canvas: {
      ...project.canvas,
      aspectId: aspect.id,
      width: aspect.width,
      height: aspect.height,
    },
  }, now);
}

export function setPhotoBackground(project: PhotoProject, background: string, now: string): PhotoProject {
  return touch({ ...project, canvas: { ...project.canvas, background } }, now);
}

export function renamePhotoProject(project: PhotoProject, title: string, now: string): PhotoProject {
  return touch({ ...project, title: title.trim() || project.title }, now);
}

export function addPhotoLayer(
  project: PhotoProject,
  asset: PhotoAsset,
  now: string,
): { project: PhotoProject; layerId: string } {
  const layerId = createPhotoId("photo-layer");
  return {
    project: touch({
      ...project,
      assets: [...project.assets, asset],
      layers: [
        ...project.layers,
        {
          id: layerId,
          assetId: asset.id,
          opacity: 1,
          transform: { ...DEFAULT_PHOTO_TRANSFORM },
          adjustments: { ...DEFAULT_PHOTO_ADJUSTMENTS },
        },
      ],
    }, now),
    layerId,
  };
}

export function updatePhotoLayer(
  project: PhotoProject,
  layerId: string,
  patch: { opacity?: number },
  now: string,
): PhotoProject {
  return touch({
    ...project,
    layers: project.layers.map((layer) => layer.id === layerId
      ? { ...layer, opacity: patch.opacity === undefined ? layer.opacity : clampPhotoNumber(patch.opacity, 0, 1, layer.opacity) }
      : layer),
  }, now);
}

export function updatePhotoLayerTransform(
  project: PhotoProject,
  layerId: string,
  patch: Partial<PhotoTransform>,
  now: string,
): PhotoProject {
  return touch({
    ...project,
    layers: project.layers.map((layer) => {
      if (layer.id !== layerId) return layer;
      return {
        ...layer,
        transform: {
          x: patch.x === undefined ? layer.transform.x : clampPhotoNumber(patch.x, -100, 100, layer.transform.x),
          y: patch.y === undefined ? layer.transform.y : clampPhotoNumber(patch.y, -100, 100, layer.transform.y),
          scale: patch.scale === undefined ? layer.transform.scale : clampPhotoNumber(patch.scale, 0.2, 3, layer.transform.scale),
          rotation: patch.rotation === undefined ? layer.transform.rotation : clampPhotoNumber(patch.rotation, -180, 180, layer.transform.rotation),
          fit: patch.fit === undefined ? layer.transform.fit : patch.fit,
        },
      };
    }),
  }, now);
}

export function updatePhotoLayerAdjustments(
  project: PhotoProject,
  layerId: string,
  patch: Partial<PhotoAdjustments>,
  now: string,
): PhotoProject {
  const update = (value: number | undefined, current: number) => clampPhotoNumber(value ?? current, -100, 100, current);
  return touch({
    ...project,
    layers: project.layers.map((layer) => layer.id === layerId
      ? {
          ...layer,
          adjustments: {
            brightness: update(patch.brightness, layer.adjustments.brightness),
            contrast: update(patch.contrast, layer.adjustments.contrast),
            saturation: update(patch.saturation, layer.adjustments.saturation),
            warmth: update(patch.warmth, layer.adjustments.warmth),
          },
        }
      : layer),
  }, now);
}

export function removePhotoLayer(project: PhotoProject, layerId: string, now: string): PhotoProject {
  const removed = project.layers.find((layer) => layer.id === layerId);
  const layers = project.layers.filter((layer) => layer.id !== layerId);
  const retainedAssetIds = new Set(layers.map((layer) => layer.assetId));
  return touch({
    ...project,
    layers,
    assets: removed && !retainedAssetIds.has(removed.assetId)
      ? project.assets.filter((asset) => asset.id !== removed.assetId)
      : project.assets,
  }, now);
}

export function movePhotoLayer(project: PhotoProject, layerId: string, direction: -1 | 1, now: string): PhotoProject {
  const index = project.layers.findIndex((layer) => layer.id === layerId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= project.layers.length) return project;
  const layers = [...project.layers];
  [layers[index], layers[target]] = [layers[target], layers[index]];
  return touch({ ...project, layers }, now);
}

export function addPhotoText(
  project: PhotoProject,
  text = "Your story",
  now: string,
): { project: PhotoProject; textId: string } {
  const textId = createPhotoId("photo-text");
  const layer: PhotoTextLayer = {
    id: textId,
    text,
    x: 0.5,
    y: 0.82,
    size: 0.065,
    color: "#FFF4D6",
    fontFamily: "Manrope",
    fontWeight: 800,
    align: "center",
    opacity: 1,
  };
  return {
    project: touch({ ...project, texts: [...project.texts, layer] }, now),
    textId,
  };
}

export function updatePhotoText(
  project: PhotoProject,
  textId: string,
  patch: Partial<Omit<PhotoTextLayer, "id">>,
  now: string,
): PhotoProject {
  return touch({
    ...project,
    texts: project.texts.map((text) => {
      if (text.id !== textId) return text;
      return {
        ...text,
        text: patch.text === undefined ? text.text : patch.text,
        x: patch.x === undefined ? text.x : clampPhotoNumber(patch.x, 0, 1, text.x),
        y: patch.y === undefined ? text.y : clampPhotoNumber(patch.y, 0, 1, text.y),
        size: patch.size === undefined ? text.size : clampPhotoNumber(patch.size, 0.02, 0.24, text.size),
        color: patch.color === undefined ? text.color : patch.color,
        fontFamily: patch.fontFamily === undefined ? text.fontFamily : patch.fontFamily,
        fontWeight: patch.fontWeight === undefined ? text.fontWeight : Math.round(clampPhotoNumber(patch.fontWeight, 300, 900, text.fontWeight)),
        align: patch.align === undefined ? text.align : patch.align,
        opacity: patch.opacity === undefined ? text.opacity : clampPhotoNumber(patch.opacity, 0, 1, text.opacity),
      };
    }),
  }, now);
}

export function removePhotoText(project: PhotoProject, textId: string, now: string): PhotoProject {
  return touch({ ...project, texts: project.texts.filter((text) => text.id !== textId) }, now);
}

export function photoTextAlign(value: string): PhotoTextAlign {
  return value === "left" || value === "right" ? value : "center";
}

export function validatePhotoProject(project: PhotoProject): string[] {
  const issues: string[] = [];
  if (project.schemaVersion !== PHOTO_PROJECT_SCHEMA_VERSION) issues.push("Unsupported photo project schema.");
  if (!project.projectId) issues.push("Project id is required.");
  if (!project.title.trim()) issues.push("Project title is required.");
  if (!Number.isFinite(project.canvas.width) || project.canvas.width <= 0) issues.push("Canvas width must be positive.");
  if (!Number.isFinite(project.canvas.height) || project.canvas.height <= 0) issues.push("Canvas height must be positive.");
  const assetIds = new Set(project.assets.map((asset) => asset.id));
  if (assetIds.size !== project.assets.length) issues.push("Photo asset ids must be unique.");
  const layerIds = new Set<string>();
  for (const layer of project.layers) {
    if (layerIds.has(layer.id)) issues.push(`Duplicate layer id ${layer.id}.`);
    layerIds.add(layer.id);
    if (!assetIds.has(layer.assetId)) issues.push(`Layer ${layer.id} references missing media.`);
    if (layer.opacity < 0 || layer.opacity > 1) issues.push(`Layer ${layer.id} opacity is out of range.`);
    if (layer.transform.scale <= 0) issues.push(`Layer ${layer.id} scale must be positive.`);
  }
  for (const text of project.texts) {
    if (!text.text.trim()) issues.push(`Text ${text.id} is empty.`);
    if (text.size <= 0) issues.push(`Text ${text.id} size must be positive.`);
  }
  return issues;
}
