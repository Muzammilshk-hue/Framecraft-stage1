export type TimelineSegment = {
  id: string;
  sourceStart: number;
  sourceEnd: number;
};

export type StudioAssetMetadata = {
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
};

export type LegacyStudioProjectV1 = {
  schemaVersion: 1;
  asset: StudioAssetMetadata;
  segments: TimelineSegment[];
};

export type Timebase = { numerator: number; denominator: number };
export type ProjectTick = number;
export type AspectPreset = "9:16" | "16:9" | "1:1" | "4:5" | "3:4" | "custom";
export type MediaKind = "video" | "audio" | "image";
export type TrackKind = "video" | "overlay" | "audio";

export type LocalMediaReference = {
  storage: "browser-file" | "file-system-handle" | "opfs";
  key: string;
  permissionRequired?: boolean;
};

export type MediaAsset = {
  id: string;
  kind: MediaKind;
  name: string;
  mimeType: string;
  sizeBytes: number;
  durationTicks?: ProjectTick;
  width?: number;
  height?: number;
  hasAudio?: boolean;
  localRef: LocalMediaReference;
  sourceFingerprint?: string;
};

export type CanvasSettings = {
  width: number;
  height: number;
  aspectPreset: AspectPreset;
  fit: "contain" | "cover";
  background: string;
  /** Project duration in ticks. When set, bounds the timeline ruler and export
   *  duration. Defaults to timelineEndTick when absent. */
  durationTicks?: ProjectTick;
};

export type TransformSettings = {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotationDegrees: number;
  crop: { top: number; right: number; bottom: number; left: number };
  fit: "contain" | "cover";
  opacity: number;
};

export type Keyframe = {
  property: "x" | "y" | "scaleX" | "scaleY" | "rotationDegrees" | "opacity";
  atTick: ProjectTick;
  value: number;
  interpolation: "linear" | "hold" | "ease-in-out";
};

export type AudioClipSettings = {
  gain: number;
  syncOffsetTicks: number;
  fadeInTicks: number;
  fadeOutTicks: number;
};

export type Effect = {
  id: string;
  type: string;
  version: number;
  enabled: boolean;
  parameters: Record<string, unknown>;
};

export type Transition = {
  type: string;
  version: number;
  durationTicks: ProjectTick;
  parameters: Record<string, unknown>;
};

export type TitleSettings = {
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  alignment: "left" | "center" | "right";
};

export type Clip = {
  id: string;
  assetId: string;
  startTick: ProjectTick;
  sourceInTick: ProjectTick;
  sourceOutTick: ProjectTick;
  transform?: TransformSettings;
  speed?: number;
  keyframes?: Keyframe[];
  audio?: AudioClipSettings;
  effects?: Effect[];
  transitionIn?: Transition;
  transitionOut?: Transition;
  title?: TitleSettings;
};

export type Track = {
  id: string;
  kind: TrackKind;
  name: string;
  order: number;
  muted?: boolean;
  locked?: boolean;
  clips: Clip[];
};

export type ExportSettings = {
  resolution: "720p" | "1080p";
  frameRate: 24 | 25 | 30 | 50 | 60;
  quality: "draft" | "standard" | "high";
  includeAudio: boolean;
};

import type { ActivityEvent } from "./activity";

export type StudioProjectContract = {
  schemaVersion: 2;
  projectId: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  title: string;
  timebase: Timebase;
  canvas: CanvasSettings;
  assets: MediaAsset[];
  tracks: Track[];
  exportDefaults: ExportSettings;
  activity: { schemaVersion: 1; sequence: number; events: ActivityEvent[] };
};

export type ExportPlanSegment = TimelineSegment & {
  sequenceStart: number;
  sequenceEnd: number;
};

export const STUDIO_PROJECT_SCHEMA_VERSION = 2 as const;
export const DEFAULT_TIMEBASE: Timebase = { numerator: 1_000_000, denominator: 1 };
