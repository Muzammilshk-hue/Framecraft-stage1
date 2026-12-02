import type { Clip, MediaAsset, StudioProjectContract } from "../../src/contracts/studio-project";
import type { ProjectCommand } from "../../src/core/commands";
import { createEmptyProject } from "../../src/core/project-factory";

export const SECOND = 1_000_000;
export const FIXTURE_TIMESTAMP = "2026-01-01T00:00:00.000Z";
export const VIDEO_TRACK = "track-video-1";
export const OVERLAY_TRACK = "track-overlay-1";
export const AUDIO_TRACK = "track-audio-1";

const localRef = (id: string) => ({ storage: "browser-file" as const, key: `asset:${id}`, permissionRequired: false });

export const videoAsset: MediaAsset = {
  id: "asset-video",
  kind: "video",
  name: "clip.mp4",
  mimeType: "video/mp4",
  sizeBytes: 2_000_000,
  durationTicks: 10 * SECOND,
  width: 1280,
  height: 720,
  hasAudio: true,
  localRef: localRef("asset-video"),
  sourceFingerprint: "clip.mp4:2000000:1",
};

export const audioAsset: MediaAsset = {
  id: "asset-audio",
  kind: "audio",
  name: "tone.wav",
  mimeType: "audio/wav",
  sizeBytes: 700_000,
  durationTicks: 8 * SECOND,
  hasAudio: true,
  localRef: localRef("asset-audio"),
  sourceFingerprint: "tone.wav:700000:1",
};

export const imageAsset: MediaAsset = {
  id: "asset-image",
  kind: "image",
  name: "still.png",
  mimeType: "image/png",
  sizeBytes: 3421,
  width: 800,
  height: 450,
  localRef: localRef("asset-image"),
  sourceFingerprint: "still.png:3421:1",
};

/** A normal-speed clip whose timeline start and source range are given in seconds. */
export function clipOf(id: string, assetId: string, startSeconds: number, inSeconds: number, outSeconds: number): Clip {
  return {
    id,
    assetId,
    startTick: startSeconds * SECOND,
    sourceInTick: inSeconds * SECOND,
    sourceOutTick: outSeconds * SECOND,
    speed: 1,
  };
}

export function fixtureProject(
  clipsByTrack: Record<string, Clip[]> = {},
  assets: MediaAsset[] = [videoAsset, audioAsset, imageAsset],
): StudioProjectContract {
  const base = createEmptyProject({ projectId: "project-fixture", title: "Fixture", now: FIXTURE_TIMESTAMP });
  return {
    ...base,
    assets,
    tracks: base.tracks.map((track) => ({ ...track, clips: clipsByTrack[track.id] ?? [] })),
  };
}

export function withLockedTrack(project: StudioProjectContract, trackId: string): StudioProjectContract {
  return {
    ...project,
    tracks: project.tracks.map((track) => (track.id === trackId ? { ...track, locked: true } : track)),
  };
}

export function commandFor<TPayload>(
  project: StudioProjectContract,
  type: string,
  payload: TPayload,
  overrides: Partial<ProjectCommand<TPayload>> = {},
): ProjectCommand<TPayload> {
  return {
    commandSchemaVersion: 1,
    commandId: `cmd-${type}-${Math.random().toString(36).slice(2, 10)}`,
    projectId: project.projectId,
    expectedRevision: project.revision,
    type,
    payload,
    createdAt: FIXTURE_TIMESTAMP,
    ...overrides,
  };
}

export function plannerFor(project: StudioProjectContract) {
  let counter = 0;
  return { project, newId: () => `new-${(counter += 1)}` };
}
