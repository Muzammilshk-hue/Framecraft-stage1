import { DEFAULT_TIMEBASE, type StudioProjectContract, type Track, type TrackKind } from "../contracts/studio-project";

const DEFAULT_TRACKS: ReadonlyArray<{ id: string; kind: TrackKind; name: string }> = [
  { id: "track-video-1", kind: "video", name: "Video 1" },
  { id: "track-overlay-1", kind: "overlay", name: "Overlay 1" },
  { id: "track-audio-1", kind: "audio", name: "Audio 1" },
];

export function createEmptyProject(input: { projectId: string; title: string; now: string }): StudioProjectContract {
  return {
    schemaVersion: 2,
    projectId: input.projectId,
    revision: 0,
    createdAt: input.now,
    updatedAt: input.now,
    title: input.title.trim() || "Untitled edit",
    timebase: { ...DEFAULT_TIMEBASE },
    canvas: { width: 1920, height: 1080, aspectPreset: "16:9", fit: "contain", background: "#000000", durationTicks: 30 * 1_000_000 },
    assets: [],
    tracks: DEFAULT_TRACKS.map((template, order): Track => ({ ...template, order, clips: [] })),
    exportDefaults: { resolution: "1080p", frameRate: 30, quality: "standard", includeAudio: true },
    activity: { schemaVersion: 1, sequence: 0, events: [] },
  };
}

/** Adds any missing default lanes (for example overlay and audio) to migrated projects without changing revisions. */
export function ensureDefaultTracks(project: StudioProjectContract): StudioProjectContract {
  const presentKinds = new Set(project.tracks.map((track) => track.kind));
  let nextOrder = project.tracks.reduce((max, track) => Math.max(max, track.order), -1) + 1;
  const missing: Track[] = [];
  for (const template of DEFAULT_TRACKS) {
    if (presentKinds.has(template.kind)) continue;
    missing.push({ ...template, order: nextOrder, clips: [] });
    nextOrder += 1;
  }
  return missing.length ? { ...project, tracks: [...project.tracks, ...missing] } : project;
}
