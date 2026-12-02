import type { StudioProjectContract, TimelineSegment } from "../contracts/studio-project";
import { clipEndTick, TICKS_PER_SECOND } from "./timeline-queries";

export type ExportPlan =
  | { success: true; assetId: string; segments: TimelineSegment[] }
  | { success: false; message: string };

const fail = (message: string): ExportPlan => ({ success: false, message });

/**
 * Maps a multitrack project onto the existing single-source export engine.
 * Export is limited to one contiguous video-track sequence at normal speed; overlay and audio clips are not rendered yet.
 */
export function planSingleSourceExport(project: StudioProjectContract): ExportPlan {
  if (project.tracks.some((track) => track.kind !== "video" && track.clips.length > 0)) {
    return fail("Overlay and audio clips are not included in export yet. Remove them to export the video track.");
  }
  const clips = project.tracks
    .filter((track) => track.kind === "video")
    .flatMap((track) => track.clips)
    .sort((a, b) => a.startTick - b.startTick);
  if (clips.length === 0) return fail("Add a video clip to the timeline before exporting.");
  const assetIds = new Set(clips.map((clip) => clip.assetId));
  if (assetIds.size > 1) return fail("Export currently supports one source video on the video track.");
  const [assetId] = assetIds;
  const asset = project.assets.find((item) => item.id === assetId);
  if (!asset || asset.kind !== "video") return fail("The exported clip must reference a video file.");

  const segments: TimelineSegment[] = [];
  let cursor = 0;
  for (const clip of clips) {
    if (clip.startTick !== cursor) return fail("Clips must be contiguous from the start of the timeline to export.");
    if (clip.speed !== undefined && clip.speed !== 1) return fail("Speed changes are not exported yet.");
    segments.push({ id: clip.id, sourceStart: clip.sourceInTick / TICKS_PER_SECOND, sourceEnd: clip.sourceOutTick / TICKS_PER_SECOND });
    cursor = clipEndTick(clip);
  }
  return { success: true, assetId, segments };
}
