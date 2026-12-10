import type { StudioProjectContract } from "../contracts/studio-project";
import { audioLayers, projectDurationTicks, timelineEndTick, TICKS_PER_SECOND } from "./timeline-queries";

export type ProjectExportPlan =
  | {
      success: true;
      project: StudioProjectContract;
      durationTicks: number;
      durationSeconds: number;
      includeAudio: boolean;
      hasVisual: boolean;
      hasAudio: boolean;
      warnings: string[];
    }
  | { success: false; message: string };

const fail = (message: string): ProjectExportPlan => ({ success: false, message });

/**
 * Validates a complete multitrack project for export. The plan keeps timeline
 * timing intact, so gaps, overlays, audio tracks, speed changes, trims, splits
 * and transitions are resolved by the shared composition/export engine.
 */
export function planProjectExport(project: StudioProjectContract): ProjectExportPlan {
  const referencedAssetIds = new Set(project.tracks.flatMap((track) => track.clips.map((clip) => clip.assetId)));
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const missingAsset = [...referencedAssetIds].find((assetId) => !assets.has(assetId));
  if (missingAsset) return fail(`A timeline clip references missing media (${missingAsset}). Relink or remove it before exporting.`);

  const durationTicks = Math.max(projectDurationTicks(project), timelineEndTick(project));
  if (durationTicks <= 0) return fail("Add media to the timeline before exporting.");
  const durationSeconds = durationTicks / TICKS_PER_SECOND;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return fail("The timeline has no exportable duration.");

  const visualClips = project.tracks
    .filter((track) => track.kind !== "audio" && !track.muted)
    .flatMap((track) => track.clips);
  const hasVisual = visualClips.length > 0;
  const hasAudio = audioLayers(project).length > 0;
  if (!hasVisual && !hasAudio) return fail("All tracks are empty or muted. Unmute or add a clip before exporting.");

  const warnings: string[] = [];
  const unsupportedEffects = new Set(
    project.tracks
      .flatMap((track) => track.clips)
      .flatMap((clip) => clip.effects ?? [])
      .filter((effect) => effect.enabled)
      .map((effect) => effect.type),
  );
  if (unsupportedEffects.size > 0) {
    warnings.push(`Effect${unsupportedEffects.size === 1 ? "" : "s"} not rendered yet: ${[...unsupportedEffects].join(", ")}.`);
  }
  if (!hasVisual) warnings.push("This project has no visual clips; the export will contain black video with the mixed audio track.");

  return {
    success: true,
    project,
    durationTicks,
    durationSeconds,
    includeAudio: project.exportDefaults.includeAudio,
    hasVisual,
    hasAudio,
    warnings,
  };
}
