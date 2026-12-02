import { DEFAULT_TIMEBASE, type LegacyStudioProjectV1, type StudioProjectContract } from "./studio-project";
import { validateStudioProject, type ValidationIssue } from "./studio-project-validation";

export type ProjectMigrationResult =
  | { success: true; project: StudioProjectContract; warnings: string[] }
  | { success: false; issues: ValidationIssue[] };

function toTick(seconds: number): number {
  return Math.round(seconds * DEFAULT_TIMEBASE.numerator / DEFAULT_TIMEBASE.denominator);
}

export function migrateProjectV1(value: unknown, options: { projectId?: string; now?: string } = {}): ProjectMigrationResult {
  if (!isLegacyProjectV1(value)) return { success: false, issues: [{ path: "$", message: "Input is not a valid schema v1 project." }] };
  const { asset, segments } = value;
  const projectId = options.projectId?.trim() || `migrated-v1-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
  const now = options.now ?? new Date().toISOString();
  const assetId = "asset-v1-1";
  const migrated: StudioProjectContract = {
    schemaVersion: 2,
    projectId,
    revision: 0,
    createdAt: now,
    updatedAt: now,
    title: asset.name.replace(/\.[^.]+$/, "") || "Recovered project",
    timebase: { ...DEFAULT_TIMEBASE },
    canvas: canvasFromLegacyDimensions(asset.width, asset.height),
    assets: [{
      id: assetId,
      kind: "video",
      name: asset.name,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
      durationTicks: toTick(asset.durationSeconds),
      width: asset.width > 0 ? asset.width : undefined,
      height: asset.height > 0 ? asset.height : undefined,
      hasAudio: asset.hasAudio,
      localRef: { storage: "browser-file", key: `legacy-v1:relink-required:${encodeURIComponent(asset.name)}`, permissionRequired: true },
    }],
    tracks: [{
      id: "track-v1-video-1",
      kind: "video",
      name: "Video 1",
      order: 0,
      clips: segments.map((segment, index) => ({
        id: segment.id || `clip-v1-${index + 1}`,
        assetId,
        startTick: toTick(segments.slice(0, index).reduce((sum, item) => sum + item.sourceEnd - item.sourceStart, 0)),
        sourceInTick: toTick(segment.sourceStart),
        sourceOutTick: toTick(segment.sourceEnd),
        speed: 1,
      })),
    }],
    exportDefaults: { resolution: "1080p", frameRate: 30, quality: "standard", includeAudio: asset.hasAudio },
    activity: { schemaVersion: 1, sequence: 0, events: [] },
  };
  const validation = validateStudioProject(migrated);
  if (!validation.success) return { success: false, issues: validation.issues };
  return {
    success: true,
    project: validation.data,
    warnings: ["Schema v1 did not persist a durable local media handle; relink the original source before playback or export."],
  };
}

function canvasFromLegacyDimensions(width: number, height: number): StudioProjectContract["canvas"] {
  const ratios = [
    { preset: "9:16" as const, ratio: 9 / 16, width: 1080, height: 1920 },
    { preset: "16:9" as const, ratio: 16 / 9, width: 1920, height: 1080 },
    { preset: "1:1" as const, ratio: 1, width: 1080, height: 1080 },
    { preset: "4:5" as const, ratio: 4 / 5, width: 1080, height: 1350 },
    { preset: "3:4" as const, ratio: 3 / 4, width: 1080, height: 1440 },
  ];
  const ratio = height > 0 ? width / height : 0;
  const match = ratios.find((candidate) => Math.abs(ratio - candidate.ratio) < 0.01);
  return {
    width: match?.width ?? (width > 0 ? width : 1080),
    height: match?.height ?? (height > 0 ? height : 1920),
    aspectPreset: match?.preset ?? "custom",
    fit: "contain",
    background: "#000000",
  };
}

export function isLegacyProjectV1(value: unknown): value is LegacyStudioProjectV1 {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isRecord(value.asset) || !Array.isArray(value.segments)) return false;
  const asset = value.asset;
  if (typeof asset.name !== "string" || typeof asset.mimeType !== "string" || !isFiniteNumber(asset.sizeBytes) || asset.sizeBytes < 0) return false;
  if (!isFiniteNumber(asset.durationSeconds) || asset.durationSeconds < 0 || !isFiniteNumber(asset.width) || asset.width < 0 || !isFiniteNumber(asset.height) || asset.height < 0 || typeof asset.hasAudio !== "boolean") return false;
  const durationSeconds = asset.durationSeconds;
  return value.segments.every((segment) => isLegacySegment(segment, durationSeconds));
}

function isLegacySegment(value: unknown, durationSeconds: number): value is { id: string; sourceStart: number; sourceEnd: number } {
  return isRecord(value)
    && typeof value.id === "string"
    && isFiniteNumber(value.sourceStart)
    && isFiniteNumber(value.sourceEnd)
    && value.sourceStart >= 0
    && value.sourceEnd > value.sourceStart
    && value.sourceEnd <= durationSeconds + 0.000001;
}

function isFiniteNumber(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value); }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
