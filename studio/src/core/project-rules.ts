import type { MediaKind, StudioProjectContract, TrackKind } from "../contracts/studio-project";
import { validateStudioProject } from "../contracts/studio-project-validation";
import { validateTimeline } from "../contracts/timeline-validation";

const COMPATIBLE_TRACKS: Record<MediaKind, TrackKind[]> = {
  video: ["video", "overlay"],
  image: ["video", "overlay"],
  audio: ["audio"],
};

export function isTrackCompatible(kind: MediaKind, trackKind: TrackKind): boolean {
  return COMPATIBLE_TRACKS[kind].includes(trackKind);
}

export function describeCompatibleTracks(kind: MediaKind): string {
  return kind === "audio" ? "audio tracks" : "video or overlay tracks";
}

/** Full structural, timeline and media-compatibility check applied before any edited project is stored. */
export function validateEditedProject(project: StudioProjectContract): string | null {
  // Retained activity can hold up to 1000 events and is append-only. New events
  // are validated before the command bus merges them, and persisted events were
  // validated on load, so replaying every event on each edit is unnecessary.
  const structural = validateStudioProject({ ...project, activity: { ...project.activity, events: [] } });
  if (!structural.success) return structural.issues.map(({ path, message }) => `${path}: ${message}`).join("; ");
  const [timelineIssue] = validateTimeline(project);
  if (timelineIssue) return `${timelineIssue.path}: ${timelineIssue.message}`;
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      const asset = assets.get(clip.assetId);
      if (asset && !isTrackCompatible(asset.kind, track.kind)) return `Clip ${clip.id} cannot be placed on ${track.name}.`;
    }
  }
  return null;
}
