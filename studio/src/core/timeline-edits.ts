import { DEFAULT_TIMEBASE, type Clip, type MediaAsset, type StudioProjectContract, type Track, type TransformSettings } from "../contracts/studio-project";
import { getClipDurationTicks } from "../contracts/timeline-validation";
import type { ActivityDraft } from "./commands";
import type { TrackChange, TrackStateChange } from "./project-command-handlers";
import { trackState } from "./project-command-handlers";
import { describeCompatibleTracks, isTrackCompatible, validateEditedProject } from "./project-rules";
import { DEFAULT_TRANSFORM } from "./composition";

export const TICKS_PER_SECOND = DEFAULT_TIMEBASE.numerator / DEFAULT_TIMEBASE.denominator;
export const MIN_CLIP_TICKS = Math.round(TICKS_PER_SECOND / 30);
export const FRAME_TICKS = MIN_CLIP_TICKS;
export const IMAGE_DEFAULT_TICKS = 5 * TICKS_PER_SECOND;

export type TimelinePlan = { operation: string; changes: TrackChange[]; drafts: ActivityDraft[] };
export type TrackPlan = { operation: string; changes: TrackStateChange[]; drafts: ActivityDraft[] };
export type PlanOutcome<TPlan = TimelinePlan> =
  | { success: true; plan: TPlan; clampedTick?: number }
  | { success: false; message: string };
export type PlannerContext = { project: StudioProjectContract; newId: () => string };

type Located = { track: Track; clip: Clip };

const fail = (message: string): { success: false; message: string } => ({ success: false, message });
const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

function locate(project: StudioProjectContract, clipId: string): Located | null {
  for (const track of project.tracks) {
    const clip = track.clips.find(({ id }) => id === clipId);
    if (clip) return { track, clip };
  }
  return null;
}

function clipEnd(clip: Clip): number {
  return clip.startTick + getClipDurationTicks(clip);
}

function byStart(clips: Clip[]): Clip[] {
  return [...clips].sort((a, b) => a.startTick - b.startTick || a.id.localeCompare(b.id));
}

function speedOf(clip: Clip): number {
  return clip.speed ?? 1;
}

function hasEffects(clip: Clip): boolean {
  return (clip.effects?.length ?? 0) > 0 || (clip.keyframes?.length ?? 0) > 0 || clip.transitionIn !== undefined || clip.transitionOut !== undefined;
}

function mediaDurationTicks(asset: MediaAsset): number | null {
  if (asset.kind === "image") return IMAGE_DEFAULT_TICKS;
  return asset.durationTicks && asset.durationTicks > 0 ? asset.durationTicks : null;
}

function assetOf(project: StudioProjectContract, assetId: string): MediaAsset | undefined {
  return project.assets.find(({ id }) => id === assetId);
}

function lockedMessage(track: Track): string | null {
  return track.locked ? `${track.name} is locked. Unlock it to edit its clips.` : null;
}

/** Builds a validated timeline plan from per-track clip lists; every change is checked before it can be applied. */
function buildPlan(
  project: StudioProjectContract,
  operation: string,
  updates: Map<string, Clip[]>,
  drafts: ActivityDraft[],
  overlapMessage = "Clips cannot overlap on the same track.",
): PlanOutcome {
  for (const clips of updates.values()) {
    const sorted = byStart(clips);
    for (let index = 1; index < sorted.length; index += 1) {
      if (clipEnd(sorted[index - 1]) > sorted[index].startTick) return fail(overlapMessage);
    }
  }
  const changes: TrackChange[] = [];
  const tracks = project.tracks.map((track) => {
    const next = updates.get(track.id);
    if (!next) return track;
    const after = byStart(next);
    changes.push({ trackId: track.id, before: track.clips, after });
    return { ...track, clips: after };
  });
  const violation = validateEditedProject({ ...project, tracks });
  if (violation) return fail(violation);
  return { success: true, plan: { operation, changes, drafts } };
}

export function planAddClip(ctx: PlannerContext, input: { assetId: string; trackId: string; startTick: number }): PlanOutcome {
  const asset = assetOf(ctx.project, input.assetId);
  if (!asset) return fail("Media item not found.");
  const track = ctx.project.tracks.find(({ id }) => id === input.trackId);
  if (!track) return fail("Track not found.");
  if (!isTrackCompatible(asset.kind, track.kind)) return fail(`${asset.kind === "audio" ? "Audio" : "Video and image"} media can only go on ${describeCompatibleTracks(asset.kind)}.`);
  const locked = lockedMessage(track);
  if (locked) return fail(locked);
  const duration = mediaDurationTicks(asset);
  if (duration === null) return fail("Media duration is unknown. Re-import this file.");
  const clip: Clip = { id: ctx.newId(), assetId: asset.id, startTick: Math.max(0, Math.round(input.startTick)), sourceInTick: 0, sourceOutTick: duration, speed: 1 };
  return buildPlan(
    ctx.project,
    "clip.add",
    new Map([[track.id, [...track.clips, clip]]]),
    [{
      type: "clip.added",
      targetIds: [clip.id],
      payload: { clipId: clip.id, trackId: track.id, assetId: asset.id, startTick: clip.startTick, sourceInTick: 0, sourceOutTick: duration },
    }],
    "The new clip would overlap an existing clip. Choose an empty position.",
  );
}

export function planMoveClips(ctx: PlannerContext, input: { clipIds: string[]; deltaTick: number; targetTrackId?: string }): PlanOutcome {
  const { project } = ctx;
  const located = input.clipIds.map((id) => locate(project, id));
  if (located.length === 0 || located.some((item) => item === null)) return fail("Clip not found.");
  const entries = located as Located[];
  if (input.targetTrackId && entries.length > 1) return fail("Move one clip at a time to another track.");
  const target = input.targetTrackId ? project.tracks.find(({ id }) => id === input.targetTrackId) : undefined;
  if (input.targetTrackId && !target) return fail("Track not found.");
  if (target) {
    const locked = lockedMessage(target);
    if (locked) return fail(locked);
  }

  const minStart = Math.min(...entries.map(({ clip }) => clip.startTick));
  const delta = Math.max(Math.round(input.deltaTick), -minStart);
  const moves: { clip: Clip; fromTrackId: string; toTrackId: string; nextClip: Clip }[] = [];
  for (const { track, clip } of entries) {
    const destination = target ?? track;
    const asset = assetOf(project, clip.assetId);
    if (!asset || !isTrackCompatible(asset.kind, destination.kind)) {
      return fail(`${asset?.kind === "audio" ? "Audio" : "Video and image"} clips can only move to ${describeCompatibleTracks(asset?.kind ?? "video")}.`);
    }
    const locked = lockedMessage(track);
    if (locked) return fail(locked);
    moves.push({ clip, fromTrackId: track.id, toTrackId: destination.id, nextClip: { ...clip, startTick: clip.startTick + delta } });
  }
  if (delta === 0 && moves.every((move) => move.fromTrackId === move.toTrackId)) return fail("Nothing to move.");

  const working = new Map<string, Clip[]>();
  const listFor = (trackId: string): Clip[] => {
    let list = working.get(trackId);
    if (!list) {
      list = [...(project.tracks.find(({ id }) => id === trackId)?.clips ?? [])];
      working.set(trackId, list);
    }
    return list;
  };
  for (const move of moves) working.set(move.fromTrackId, listFor(move.fromTrackId).filter(({ id }) => id !== move.clip.id));
  for (const move of moves) listFor(move.toTrackId).push(move.nextClip);

  const drafts: ActivityDraft[] = moves.map((move) => ({
    type: "clip.moved",
    targetIds: [move.clip.id],
    payload: {
      clipId: move.clip.id,
      fromTrackId: move.fromTrackId,
      toTrackId: move.toTrackId,
      fromStartTick: move.clip.startTick,
      toStartTick: move.nextClip.startTick,
    },
  }));
  return buildPlan(project, "clip.move", working, drafts, "The moved clips would overlap other clips. Choose another position.");
}

export function planTrimClip(ctx: PlannerContext, input: { clipId: string; edge: "start" | "end"; targetTick: number; ripple?: boolean }): PlanOutcome {
  const { project } = ctx;
  const located = locate(project, input.clipId);
  if (!located) return fail("Clip not found.");
  const { track, clip } = located;
  const locked = lockedMessage(track);
  if (locked) return fail(locked);
  const asset = assetOf(project, clip.assetId);
  if (!asset) return fail("Media item not found.");

  const speed = speedOf(clip);
  const start = clip.startTick;
  const end = clipEnd(clip);
  const ordered = byStart(track.clips);
  const position = ordered.findIndex(({ id }) => id === clip.id);
  const previousEnd = position > 0 ? clipEnd(ordered[position - 1]) : 0;
  const nextStart = position < ordered.length - 1 ? ordered[position + 1].startTick : Number.POSITIVE_INFINITY;

  let next: Clip;
  let clamped: number;
  if (input.edge === "start") {
    const minStart = Math.max(previousEnd, Math.ceil(end - clip.sourceOutTick / speed), 0);
    const maxStart = end - MIN_CLIP_TICKS;
    if (minStart > maxStart) return fail("This clip is too short to trim from the start.");
    clamped = clamp(Math.round(input.targetTick), minStart, maxStart);
    const duration = end - clamped;
    next = { ...clip, startTick: clamped, sourceInTick: clip.sourceOutTick - Math.round(duration * speed) };
  } else {
    const sourceLimit = asset.kind === "image" || asset.durationTicks === undefined
      ? Number.POSITIVE_INFINITY
      : start + Math.floor((asset.durationTicks - clip.sourceInTick) / speed);
    const minEnd = start + MIN_CLIP_TICKS;
    const maxEnd = Math.min(nextStart, sourceLimit);
    if (minEnd > maxEnd) return fail("This clip cannot be extended further.");
    clamped = clamp(Math.round(input.targetTick), minEnd, maxEnd);
    const duration = clamped - start;
    next = { ...clip, sourceOutTick: clip.sourceInTick + Math.round(duration * speed) };
  }

  if (next.startTick === clip.startTick && next.sourceInTick === clip.sourceInTick && next.sourceOutTick === clip.sourceOutTick) {
    return fail("Nothing to trim at this position.");
  }

  // Build the updated clip list for this track.
  const updatedClips = track.clips.map((item) => item.id === clip.id ? next : item);

  // Ripple editing: when the clip's end changes, move all subsequent clips on
  // the same track left by the same delta so there are no gaps. Trimming the
  // start edge changes when the clip begins but not when it ends, so subsequent
  // clips are unaffected.
  const oldEnd = clipEnd(clip);
  const newEnd = clipEnd(next);
  const endDelta = oldEnd - newEnd;
  if (input.ripple && endDelta !== 0) {
    const rippledClips = updatedClips.map((item) => {
      if (item.id === clip.id) return item;
      if (item.startTick >= oldEnd) {
        return { ...item, startTick: item.startTick - endDelta };
      }
      return item;
    });
    const outcome = buildPlan(project, "clip.trim", new Map([[track.id, rippledClips]]), [
      {
        type: "clip.trimmed",
        targetIds: [clip.id],
        payload: {
          clipId: clip.id,
          trackId: track.id,
          before: { startTick: clip.startTick, sourceInTick: clip.sourceInTick, sourceOutTick: clip.sourceOutTick },
          after: { startTick: next.startTick, sourceInTick: next.sourceInTick, sourceOutTick: next.sourceOutTick },
        },
      },
    ]);
    return outcome.success ? { ...outcome, clampedTick: clamped } : outcome;
  }

  const drafts: ActivityDraft[] = [{
    type: "clip.trimmed",
    targetIds: [clip.id],
    payload: {
      clipId: clip.id,
      trackId: track.id,
      before: { startTick: clip.startTick, sourceInTick: clip.sourceInTick, sourceOutTick: clip.sourceOutTick },
      after: { startTick: next.startTick, sourceInTick: next.sourceInTick, sourceOutTick: next.sourceOutTick },
    },
  }];
  const outcome = buildPlan(project, "clip.trim", new Map([[track.id, updatedClips]]), drafts);
  return outcome.success ? { ...outcome, clampedTick: clamped } : outcome;
}

export function planSetClipSpeed(ctx: PlannerContext, input: { clipId: string; speed: number; ripple?: boolean }): PlanOutcome {
  const { project } = ctx;
  const located = locate(project, input.clipId);
  if (!located) return fail("Clip not found.");
  const { track, clip } = located;
  const locked = lockedMessage(track);
  if (locked) return fail(locked);
  const speed = Math.max(0.25, Math.min(4, Math.round(input.speed * 100) / 100));
  const current = clip.speed ?? 1;
  if (speed === current) return fail("Nothing to change.");
  const oldDuration = getClipDurationTicks(clip);
  const next = { ...clip, speed };
  const newDuration = getClipDurationTicks(next);
  const drafts: ActivityDraft[] = [{
    type: "speed.changed",
    targetIds: [clip.id],
    payload: { clipId: clip.id, trackId: track.id, before: current, after: speed },
  }];

  // Ripple: speed change alters clip duration, so move subsequent clips.
  if (input.ripple && oldDuration !== newDuration) {
    const durationDelta = oldDuration - newDuration;
    const rippledClips = track.clips.map((item) => {
      if (item.id === clip.id) return next;
      if (item.startTick >= clip.startTick + oldDuration) {
        return { ...item, startTick: item.startTick - durationDelta };
      }
      return item;
    });
    const outcome = buildPlan(project, "clip.speed", new Map([[track.id, rippledClips]]), drafts);
    return outcome.success ? { ...outcome, clampedTick: undefined } : outcome;
  }

  return buildPlan(project, "clip.speed", new Map([[track.id, track.clips.map((item) => item.id === clip.id ? next : item)]]), drafts);
}

export function planUpdateClipTransform(ctx: PlannerContext, input: { clipId: string; transform: Partial<TransformSettings> }): PlanOutcome {
  const { project } = ctx;
  const located = locate(project, input.clipId);
  if (!located) return fail("Clip not found.");
  const { track, clip } = located;
  const locked = lockedMessage(track);
  if (locked) return fail(locked);
  const base = clip.transform ?? DEFAULT_TRANSFORM;
  const nextTransform = { ...base, ...input.transform };
  if (JSON.stringify(nextTransform) === JSON.stringify(base)) return fail("Nothing to change.");
  const next = { ...clip, transform: nextTransform };
  return buildPlan(project, "clip.transform", new Map([[track.id, track.clips.map((item) => item.id === clip.id ? next : item)]]), []);
}

export function planSetClipAudio(ctx: PlannerContext, input: { clipId: string; gain: number }): PlanOutcome {
  const { project } = ctx;
  const located = locate(project, input.clipId);
  if (!located) return fail("Clip not found.");
  const { track, clip } = located;
  const locked = lockedMessage(track);
  if (locked) return fail(locked);
  const gain = Math.max(0, Math.min(2, Math.round(input.gain * 100) / 100));
  const current = clip.audio?.gain ?? 1;
  if (gain === current) return fail("Nothing to change.");
  const next = {
    ...clip,
    audio: {
      ...(clip.audio ?? {
        gain: 1,
        syncOffsetTicks: 0,
        fadeInTicks: 0,
        fadeOutTicks: 0,
      }),
      gain,
    },
  };
  const drafts: ActivityDraft[] = [{
    type: "audio.clip.changed",
    targetIds: [clip.id],
    payload: { clipId: clip.id, trackId: track.id, changes: { gain } },
  }];
  return buildPlan(project, "clip.audio", new Map([[track.id, track.clips.map((item) => item.id === clip.id ? next : item)]]), drafts);
}

export function planSplitClip(ctx: PlannerContext, input: { clipId: string; atTick: number }): PlanOutcome {
  const located = locate(ctx.project, input.clipId);
  if (!located) return fail("Clip not found.");
  const { track, clip } = located;
  const locked = lockedMessage(track);
  if (locked) return fail(locked);
  if (speedOf(clip) !== 1) return fail("Split is available for clips at normal speed in this release.");
  if ((clip.keyframes?.length ?? 0) > 0) return fail("Split is unavailable for clips with keyframes in this release.");
  const atTick = Math.round(input.atTick);
  const start = clip.startTick;
  const end = clipEnd(clip);
  if (atTick < start + MIN_CLIP_TICKS || atTick > end - MIN_CLIP_TICKS) {
    return fail("Move the playhead at least one frame inside the clip before splitting.");
  }
  const sourceAt = clip.sourceInTick + (atTick - start);
  const left: Clip = { ...clip, sourceOutTick: sourceAt, transitionOut: undefined };
  const right: Clip = { ...clip, id: ctx.newId(), startTick: atTick, sourceInTick: sourceAt, transitionIn: undefined };
  const drafts: ActivityDraft[] = [{
    type: "clip.split",
    targetIds: [clip.id, right.id],
    payload: { sourceClipId: clip.id, newClipId: right.id, trackId: track.id, atSourceTick: sourceAt },
  }];
  return buildPlan(ctx.project, "clip.split", new Map([[track.id, track.clips.flatMap((item) => item.id === clip.id ? [left, right] : [item])]]), drafts);
}

export function planMergeClips(ctx: PlannerContext, input: { clipIds: string[] }): PlanOutcome {
  if (input.clipIds.length !== 2) return fail("Select exactly two adjacent clips to merge.");
  const located = input.clipIds.map((id) => locate(ctx.project, id));
  if (located.some((item) => item === null)) return fail("Clip not found.");
  const [first, second] = (located as Located[]).sort((a, b) => a.clip.startTick - b.clip.startTick);
  if (first.track.id !== second.track.id) return fail("Clips must be on the same track to merge.");
  const locked = lockedMessage(first.track);
  if (locked) return fail(locked);
  const a = first.clip;
  const b = second.clip;
  const adjacent = clipEnd(a) === b.startTick && a.sourceOutTick === b.sourceInTick && a.assetId === b.assetId;
  if (!adjacent || speedOf(a) !== 1 || speedOf(b) !== 1) {
    return fail("These clips are not back-to-back ranges from the same media and cannot be merged.");
  }
  if (hasEffects(a) || hasEffects(b)) return fail("Clips with effects, transitions, or keyframes cannot be merged in this release.");
  if (JSON.stringify([a.transform, a.audio, a.title]) !== JSON.stringify([b.transform, b.audio, b.title])) {
    return fail("Clips with different transform, audio, or title settings cannot be merged.");
  }
  const merged: Clip = { ...a, sourceOutTick: b.sourceOutTick };
  const clips = first.track.clips.filter(({ id }) => id !== b.id).map((item) => item.id === a.id ? merged : item);
  const drafts: ActivityDraft[] = [{
    type: "clip.merged",
    targetIds: [a.id, b.id],
    payload: { clipIds: [a.id, b.id], mergedClipId: a.id, trackId: first.track.id },
  }];
  return buildPlan(ctx.project, "clip.merge", new Map([[first.track.id, clips]]), drafts);
}

export function planDuplicateClips(ctx: PlannerContext, input: { clipIds: string[] }): PlanOutcome {
  if (input.clipIds.length === 0) return fail("Select a clip to duplicate.");
  const located = input.clipIds.map((id) => locate(ctx.project, id));
  if (located.some((item) => item === null)) return fail("Clip not found.");
  const entries = located as Located[];
  for (const { track } of entries) {
    const locked = lockedMessage(track);
    if (locked) return fail(locked);
  }
  const span = Math.max(...entries.map(({ clip }) => clipEnd(clip))) - Math.min(...entries.map(({ clip }) => clip.startTick));
  const working = new Map<string, Clip[]>();
  const drafts: ActivityDraft[] = [];
  for (const { track, clip } of entries) {
    const copy: Clip = { ...clip, id: ctx.newId(), startTick: clip.startTick + span };
    const list = working.get(track.id) ?? [...track.clips];
    list.push(copy);
    working.set(track.id, list);
    drafts.push({
      type: "clip.duplicated",
      targetIds: [clip.id, copy.id],
      payload: { sourceClipId: clip.id, newClipId: copy.id, trackId: track.id },
    });
  }
  return buildPlan(ctx.project, "clip.duplicate", working, drafts, "There is no free space after the selection. Move or delete clips to make room.");
}

export function planDeleteClips(ctx: PlannerContext, input: { clipIds: string[] }): PlanOutcome {
  if (input.clipIds.length === 0) return fail("Select a clip to delete.");
  const located = input.clipIds.map((id) => locate(ctx.project, id));
  if (located.some((item) => item === null)) return fail("Clip not found.");
  const entries = located as Located[];
  const working = new Map<string, Clip[]>();
  const drafts: ActivityDraft[] = [];
  for (const { track, clip } of entries) {
    const locked = lockedMessage(track);
    if (locked) return fail(locked);
    const list = working.get(track.id) ?? [...track.clips];
    working.set(track.id, list.filter(({ id }) => id !== clip.id));
    drafts.push({ type: "clip.removed", targetIds: [clip.id], payload: { clipId: clip.id, trackId: track.id } });
  }
  return buildPlan(ctx.project, "clip.delete", working, drafts);
}

/** Reorders a clip within its track and packs the track's clips back-to-back from its original first start. */
export function planReorderClip(ctx: PlannerContext, input: { clipId: string; toIndex: number }): PlanOutcome {
  const located = locate(ctx.project, input.clipId);
  if (!located) return fail("Clip not found.");
  const { track, clip } = located;
  const locked = lockedMessage(track);
  if (locked) return fail(locked);
  const ordered = byStart(track.clips);
  const fromIndex = ordered.findIndex(({ id }) => id === clip.id);
  const toIndex = clamp(Math.round(input.toIndex), 0, ordered.length - 1);
  if (fromIndex === toIndex) return fail("The clip is already in that position.");
  const reordered = [...ordered];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(toIndex, 0, moved);
  let cursor = ordered[0].startTick;
  const packed = reordered.map((item) => {
    const placed = { ...item, startTick: cursor };
    cursor += getClipDurationTicks(item);
    return placed;
  });
  const drafts: ActivityDraft[] = [{
    type: "clip.reordered",
    targetIds: [clip.id],
    payload: { clipId: clip.id, trackId: track.id, fromIndex, toIndex },
  }];
  return buildPlan(ctx.project, "clip.reorder", new Map([[track.id, packed]]), drafts);
}

export function planTrackFlag(ctx: PlannerContext, input: { trackId: string; flag: "muted" | "locked"; value: boolean }): PlanOutcome<TrackPlan> {
  const track = ctx.project.tracks.find(({ id }) => id === input.trackId);
  if (!track) return fail("Track not found.");
  const before = trackState(track);
  const after = { ...before, [input.flag]: input.value };
  const drafts: ActivityDraft[] = track.kind === "audio"
    ? [{ type: "audio.track.changed", targetIds: [track.id], payload: { trackId: track.id, changes: { [input.flag]: input.value } } }]
    : [];
  return { success: true, plan: { operation: `track.${input.flag}`, changes: [{ trackId: track.id, before, after }], drafts } };
}

export function planMoveTrack(ctx: PlannerContext, input: { trackId: string; direction: -1 | 1 }): PlanOutcome<TrackPlan> {
  const ordered = [...ctx.project.tracks].sort((a, b) => a.order - b.order);
  const index = ordered.findIndex(({ id }) => id === input.trackId);
  if (index < 0) return fail("Track not found.");
  const neighbor = ordered[index + input.direction];
  if (!neighbor) return fail("This track cannot move further in that direction.");
  const track = ordered[index];
  const changes: TrackStateChange[] = [
    { trackId: track.id, before: trackState(track), after: { ...trackState(track), order: neighbor.order } },
    { trackId: neighbor.id, before: trackState(neighbor), after: { ...trackState(neighbor), order: track.order } },
  ];
  const drafts: ActivityDraft[] = [track, neighbor]
    .filter((item) => item.kind === "audio")
    .map((item) => ({
      type: "audio.track.changed" as const,
      targetIds: [item.id],
      payload: { trackId: item.id, changes: { order: item.id === track.id ? neighbor.order : track.order } },
    }));
  return { success: true, plan: { operation: "track.move", changes, drafts } };
}
