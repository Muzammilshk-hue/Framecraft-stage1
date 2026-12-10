export const PHOTO_PROJECT_SCHEMA_VERSION = 1 as const;

export type PhotoAspectId = "4:5" | "1:1" | "9:16" | "16:9" | "3:4";

export type PhotoAspectPreset = {
  id: PhotoAspectId;
  label: string;
  width: number;
  height: number;
};

export const PHOTO_ASPECT_PRESETS: readonly PhotoAspectPreset[] = [
  { id: "4:5", label: "Portrait", width: 1080, height: 1350 },
  { id: "1:1", label: "Square", width: 1080, height: 1080 },
  { id: "9:16", label: "Story", width: 1080, height: 1920 },
  { id: "16:9", label: "Landscape", width: 1920, height: 1080 },
  { id: "3:4", label: "Classic", width: 1080, height: 1440 },
];

export function photoAspectPreset(id: PhotoAspectId | string | undefined): PhotoAspectPreset {
  return PHOTO_ASPECT_PRESETS.find((preset) => preset.id === id) ?? PHOTO_ASPECT_PRESETS[0];
}

export type PhotoAdjustments = {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
};

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

export type PhotoFit = "contain" | "cover";

export type PhotoTransform = {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  fit: PhotoFit;
};

export const DEFAULT_PHOTO_TRANSFORM: PhotoTransform = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  fit: "cover",
};

export type PhotoAsset = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: string;
  blob: Blob;
};

export type PhotoLayer = {
  id: string;
  assetId: string;
  opacity: number;
  transform: PhotoTransform;
  adjustments: PhotoAdjustments;
};

export type PhotoTextAlign = "left" | "center" | "right";

export type PhotoTextLayer = {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  fontFamily: string;
  fontWeight: number;
  align: PhotoTextAlign;
  opacity: number;
};

export type PhotoCanvasSettings = {
  aspectId: PhotoAspectId;
  width: number;
  height: number;
  background: string;
};

export type PhotoProject = {
  schemaVersion: typeof PHOTO_PROJECT_SCHEMA_VERSION;
  projectId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  canvas: PhotoCanvasSettings;
  assets: PhotoAsset[];
  layers: PhotoLayer[];
  texts: PhotoTextLayer[];
  exportDefaults: {
    format: "png";
    quality: number;
  };
};

export type PhotoProjectSummary = {
  projectId: string;
  title: string;
  updatedAt: string;
  createdAt: string;
  aspectId: PhotoAspectId;
  layerCount: number;
  textCount: number;
  thumbnail: Blob | null;
};
