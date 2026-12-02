import type { Clip, MediaAsset, StudioProjectContract, Track } from "../contracts/studio-project";
import type { ActivityDraft, HandlerExecution, ProjectCommand, ProjectCommandHandler } from "./commands";
import { createStudioId } from "./ids";

export type TrackState = { muted: boolean; locked: boolean; order: number };
export type TrackChange = { trackId: string; before: Clip[]; after: Clip[] };
export type TrackStateChange = { trackId: string; before: TrackState; after: TrackState };
export type TimelineApplyPayload = { operation: string; changes: TrackChange[]; drafts: ActivityDraft[] };
export type TrackUpdatePayload = { operation: string; changes: TrackStateChange[]; drafts: ActivityDraft[] };
export type MediaAddPayload = { asset: MediaAsset };
export type MediaRemovePayload = { asset: MediaAsset };
export type MediaLocation = { localRef: MediaAsset["localRef"]; sourceFingerprint?: string };
export type MediaRelinkPayload = { assetId: string; before: MediaLocation; after: MediaLocation; matched: boolean; reasons: string[] };

export const MEDIA_ADD = "media.add";
export const MEDIA_REMOVE = "media.remove";
export const MEDIA_RELINK = "media.relink";
export const TIMELINE_APPLY = "timeline.apply";
export const TRACK_UPDATE = "track.update";

export function trackState(track: Track): TrackState {
  return { muted: track.muted === true, locked: track.locked === true, order: track.order };
}

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function nextCommand(project: StudioProjectContract, type: string, payload: unknown): ProjectCommand {
  return {
    commandSchemaVersion: 1,
    commandId: createStudioId("cmd"),
    projectId: project.projectId,
    expectedRevision: project.revision,
    type,
    payload,
    createdAt: new Date().toISOString(),
  };
}

function applied(project: StudioProjectContract, next: Partial<StudioProjectContract>, drafts: ActivityDraft[], inverse?: ProjectCommand): HandlerExecution {
  return { success: true, result: { project: { ...project, ...next }, drafts, inverse } };
}

function isReferenced(project: StudioProjectContract, assetId: string): boolean {
  return project.tracks.some((track) => track.clips.some((clip) => clip.assetId === assetId));
}

const mediaAddHandler: ProjectCommandHandler<MediaAddPayload> = {
  type: MEDIA_ADD,
  validate(project, payload) {
    if (project.assets.some(({ id }) => id === payload.asset.id)) {
      return { code: "VALIDATION_FAILED", message: "This media item is already in the project." };
    }
    return null;
  },
  execute(project, command) {
    const { asset } = command.payload;
    return applied(
      project,
      { assets: [...project.assets, asset] },
      [{
        type: "media.added",
        targetIds: [asset.id],
        payload: { assetId: asset.id, kind: asset.kind, name: asset.name, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes },
      }],
      nextCommand(project, MEDIA_REMOVE, { asset }),
    );
  },
};

const mediaRemoveHandler: ProjectCommandHandler<MediaRemovePayload> = {
  type: MEDIA_REMOVE,
  validate(project, payload) {
    if (!project.assets.some(({ id }) => id === payload.asset.id)) return { code: "NOT_FOUND", message: "Media item not found." };
    if (isReferenced(project, payload.asset.id)) return { code: "VALIDATION_FAILED", message: "Remove the clips that use this media before removing it from the bin." };
    return null;
  },
  execute(project, command) {
    const { asset } = command.payload;
    return applied(
      project,
      { assets: project.assets.filter(({ id }) => id !== asset.id) },
      [{ type: "media.removed", targetIds: [asset.id], payload: { assetId: asset.id } }],
      nextCommand(project, MEDIA_ADD, { asset }),
    );
  },
};

const mediaRelinkHandler: ProjectCommandHandler<MediaRelinkPayload> = {
  type: MEDIA_RELINK,
  validate(project, payload) {
    const asset = project.assets.find(({ id }) => id === payload.assetId);
    if (!asset) return { code: "NOT_FOUND", message: "Media item not found." };
    if (!sameJson(asset.localRef, payload.before.localRef)) {
      return { code: "VALIDATION_FAILED", message: "This media location changed before the relink was applied. Reopen the relink dialog." };
    }
    return null;
  },
  execute(project, command) {
    const { assetId, after, matched, reasons } = command.payload;
    return applied(
      project,
      {
        assets: project.assets.map((asset) => asset.id === assetId
          ? { ...asset, localRef: after.localRef, sourceFingerprint: after.sourceFingerprint }
          : asset),
      },
      [{ type: "media.relinked", targetIds: [assetId], payload: { assetId, matched, reasons } }],
    );
  },
};

const timelineApplyHandler: ProjectCommandHandler<TimelineApplyPayload> = {
  type: TIMELINE_APPLY,
  validate(project, payload) {
    for (const change of payload.changes) {
      const track = project.tracks.find(({ id }) => id === change.trackId);
      if (!track) return { code: "NOT_FOUND", message: "Track not found." };
      if (!sameJson(track.clips, change.before)) {
        return { code: "VALIDATION_FAILED", message: "The timeline changed before this edit was applied." };
      }
    }
    return null;
  },
  execute(project, command) {
    const { operation, changes, drafts } = command.payload;
    const afterByTrack = new Map(changes.map((change) => [change.trackId, change.after]));
    const tracks = project.tracks.map((track) => afterByTrack.has(track.id) ? { ...track, clips: afterByTrack.get(track.id)! } : track);
    const inverse = nextCommand(project, TIMELINE_APPLY, {
      operation: `${operation}:undo`,
      changes: changes.map((change) => ({ trackId: change.trackId, before: change.after, after: change.before })),
      drafts: [],
    });
    return applied(project, { tracks }, drafts, inverse);
  },
};

const trackUpdateHandler: ProjectCommandHandler<TrackUpdatePayload> = {
  type: TRACK_UPDATE,
  validate(project, payload) {
    for (const change of payload.changes) {
      const track = project.tracks.find(({ id }) => id === change.trackId);
      if (!track) return { code: "NOT_FOUND", message: "Track not found." };
      if (!sameJson(trackState(track), change.before)) {
        return { code: "VALIDATION_FAILED", message: "The track changed before this update was applied." };
      }
    }
    return null;
  },
  execute(project, command) {
    const { operation, changes, drafts } = command.payload;
    const afterByTrack = new Map(changes.map((change) => [change.trackId, change.after]));
    const tracks = project.tracks.map((track): Track => {
      const after = afterByTrack.get(track.id);
      return after ? { ...track, muted: after.muted, locked: after.locked, order: after.order } : track;
    });
    const inverse = nextCommand(project, TRACK_UPDATE, {
      operation: `${operation}:undo`,
      changes: changes.map((change) => ({ trackId: change.trackId, before: change.after, after: change.before })),
      drafts: [],
    });
    return applied(project, { tracks }, drafts, inverse);
  },
};

export function createProjectCommandHandlers(): ProjectCommandHandler[] {
  return [
    mediaAddHandler as ProjectCommandHandler,
    mediaRemoveHandler as ProjectCommandHandler,
    mediaRelinkHandler as ProjectCommandHandler,
    timelineApplyHandler as ProjectCommandHandler,
    trackUpdateHandler as ProjectCommandHandler,
  ];
}
