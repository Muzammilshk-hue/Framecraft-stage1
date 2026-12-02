import { DEFAULT_TIMEBASE, type Clip, type MediaAsset, type MediaKind, type StudioProjectContract, type Track } from "../contracts/studio-project";
import { getClipDurationTicks } from "../contracts/timeline-validation";
import { isTrackCompatible } from "./project-rules";

export const TICKS_PER_SECOND = DEFAULT_TIMEBASE.numerator / DEFAULT_TIMEBASE.denominator;

export type VisualFrame = { track: Track; clip: Clip; asset: MediaAsset; sourceTick: number };

export function clipEndTick(clip: Clip): number {
  return clip.startTick + getClipDurationTicks(clip);
}

export function trackEndTick(track: Track): number {
  return track.clips.reduce((max, clip) => Math.max(max, clipEndTick(clip)), 0);
}

export function timelineEndTick(project: StudioProjectContract): number {
  return project.tracks.reduce((max, track) => Math.max(max, trackEndTick(track)), 0);
}

export function defaultTrackFor(project: StudioProjectContract, kind: MediaKind): Track | undefined {
  return [...project.tracks]
    .sort((a, b) => a.order - b.order)
    .find((track) => !track.locked && isTrackCompatible(kind, track.kind));
}

/** Returns the visual clip shown at a timeline tick. Overlay lanes sit above video lanes; audio lanes have no frame. */
export function frameAt(project: StudioProjectContract, tick: number): VisualFrame | null {
  const priority = (track: Track) => (track.kind === "overlay" ? 1 : 0);
  const visualTracks = project.tracks
    .filter((track) => track.kind !== "audio")
    .sort((a, b) => priority(b) - priority(a) || b.order - a.order);
  for (const track of visualTracks) {
    const clip = track.clips.find((item) => tick >= item.startTick && tick < clipEndTick(item));
    if (!clip) continue;
    const asset = project.assets.find(({ id }) => id === clip.assetId);
    if (!asset) continue;
    return { track, clip, asset, sourceTick: clip.sourceInTick + Math.round((tick - clip.startTick) * (clip.speed ?? 1)) };
  }
  return null;
}
