import { DEFAULT_TIMEBASE, type Clip, type MediaAsset, type MediaKind, type StudioProjectContract, type Track } from "../contracts/studio-project";
import { getClipDurationTicks } from "../contracts/timeline-validation";
import { sourceTickAt, transitionOpacityAt } from "./composition";
import { isTrackCompatible } from "./project-rules";

export const TICKS_PER_SECOND = DEFAULT_TIMEBASE.numerator / DEFAULT_TIMEBASE.denominator;

export type VisualFrame = { track: Track; clip: Clip; asset: MediaAsset; sourceTick: number };
export type VisualLayer = VisualFrame & {
  localTick: number;
  durationTicks: number;
  transitionOpacity: number;
};

export function clipEndTick(clip: Clip): number {
  return clip.startTick + getClipDurationTicks(clip);
}

export function trackEndTick(track: Track): number {
  return track.clips.reduce((max, clip) => Math.max(max, clipEndTick(clip)), 0);
}

export function timelineEndTick(project: StudioProjectContract): number {
  return project.tracks.reduce((max, track) => Math.max(max, trackEndTick(track)), 0);
}

/** Returns the configured project duration in ticks. Falls back to
 *  timelineEndTick when no explicit duration is set. */
export function projectDurationTicks(project: StudioProjectContract): number {
  const configured = project.canvas.durationTicks;
  if (configured !== undefined && configured > 0) return configured;
  return timelineEndTick(project);
}

export function defaultTrackFor(project: StudioProjectContract, kind: MediaKind): Track | undefined {
  return [...project.tracks]
    .sort((a, b) => a.order - b.order)
    .find((track) => !track.locked && isTrackCompatible(kind, track.kind));
}

/**
 * Returns every visible, unmuted visual layer at a timeline tick in paint order:
 * base video tracks first, then overlay tracks, each sorted by track order.
 */
export function visualLayersAt(project: StudioProjectContract, tick: number): VisualLayer[] {
  const priority = (track: Track) => (track.kind === "overlay" ? 1 : 0);
  const visualTracks = project.tracks
    .filter((track) => track.kind !== "audio" && !track.muted)
    .sort((a, b) => priority(a) - priority(b) || a.order - b.order);
  const layers: VisualLayer[] = [];
  for (const track of visualTracks) {
    const active = track.clips
      .filter((clip) => tick >= clip.startTick && tick < clipEndTick(clip))
      .sort((a, b) => a.startTick - b.startTick);
    for (const clip of active) {
      const asset = project.assets.find(({ id }) => id === clip.assetId);
      if (!asset) continue;
      const localTick = tick - clip.startTick;
      const durationTicks = getClipDurationTicks(clip);
      const hasIncomingOverlap = track.clips.some(
        (candidate) =>
          candidate.id !== clip.id &&
          candidate.startTick > clip.startTick &&
          candidate.startTick < clipEndTick(clip),
      );
      layers.push({
        track,
        clip,
        asset,
        sourceTick: sourceTickAt(clip, tick),
        localTick,
        durationTicks,
        transitionOpacity: transitionOpacityAt(clip, localTick, durationTicks, {
          ignoreOut: hasIncomingOverlap,
        }),
      });
    }
  }
  return layers;
}

/** Returns the topmost visual clip shown at a timeline tick. */
export function frameAt(project: StudioProjectContract, tick: number): VisualFrame | null {
  const layers = visualLayersAt(project, tick);
  const top = layers[layers.length - 1];
  return top ? { track: top.track, clip: top.clip, asset: top.asset, sourceTick: top.sourceTick } : null;
}

/** Returns all clips that contribute audio, including audio embedded in video clips. */
export function audioLayers(project: StudioProjectContract): { track: Track; clip: Clip; asset: MediaAsset }[] {
  const layers: { track: Track; clip: Clip; asset: MediaAsset }[] = [];
  for (const track of project.tracks) {
    if (track.muted) continue;
    for (const clip of track.clips) {
      const asset = project.assets.find(({ id }) => id === clip.assetId);
      if (!asset) continue;
      if (asset.kind === "audio" || (asset.kind === "video" && asset.hasAudio)) layers.push({ track, clip, asset });
    }
  }
  return layers.sort((a, b) => a.clip.startTick - b.clip.startTick || a.track.order - b.track.order);
}
