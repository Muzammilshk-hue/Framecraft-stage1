import { describe, expect, it } from "vitest";
import type { PlanOutcome } from "../src/core/timeline-edits";
import {
  planAddClip,
  planDeleteClips,
  planDuplicateClips,
  planMergeClips,
  planMoveClips,
  planMoveTrack,
  planReorderClip,
  planSplitClip,
  planTrackFlag,
  planTrimClip,
} from "../src/core/timeline-edits";
import {
  AUDIO_TRACK,
  clipOf,
  fixtureProject,
  OVERLAY_TRACK,
  plannerFor,
  SECOND,
  VIDEO_TRACK,
  videoAsset,
  withLockedTrack,
} from "./support/project-fixtures";

function expectSuccess<TPlan>(outcome: PlanOutcome<TPlan>): Extract<PlanOutcome<TPlan>, { success: true }> {
  if (!outcome.success) throw new Error(`Expected the planner to succeed, but it returned: ${outcome.message}`);
  return outcome;
}

function expectRejection<TPlan>(outcome: PlanOutcome<TPlan>): string {
  if (outcome.success) throw new Error("Expected the planner to reject the edit.");
  return outcome.message;
}

describe("add clip planner", () => {
  it("places video at the requested start using the full media duration", () => {
    const outcome = expectSuccess(planAddClip(plannerFor(fixtureProject()), { assetId: "asset-video", trackId: VIDEO_TRACK, startTick: 2 * SECOND }));
    expect(outcome.plan.changes).toHaveLength(1);
    expect(outcome.plan.changes[0].after).toEqual([
      { id: "new-1", assetId: "asset-video", startTick: 2 * SECOND, sourceInTick: 0, sourceOutTick: 10 * SECOND, speed: 1 },
    ]);
    expect(outcome.plan.drafts).toEqual([expect.objectContaining({ type: "clip.added", targetIds: ["new-1"] })]);
  });

  it("gives still images a five second default duration", () => {
    const outcome = expectSuccess(planAddClip(plannerFor(fixtureProject()), { assetId: "asset-image", trackId: OVERLAY_TRACK, startTick: 0 }));
    expect(outcome.plan.changes[0].after[0]).toMatchObject({ sourceInTick: 0, sourceOutTick: 5 * SECOND });
  });

  it("clamps a negative start to the beginning of the timeline", () => {
    const outcome = expectSuccess(planAddClip(plannerFor(fixtureProject()), { assetId: "asset-video", trackId: VIDEO_TRACK, startTick: -SECOND }));
    expect(outcome.plan.changes[0].after[0].startTick).toBe(0);
  });

  it("rejects audio on a video track and video on an audio track", () => {
    const audioOnVideo = expectRejection(planAddClip(plannerFor(fixtureProject()), { assetId: "asset-audio", trackId: VIDEO_TRACK, startTick: 0 }));
    expect(audioOnVideo).toBe("Audio media can only go on audio tracks.");
    const videoOnAudio = expectRejection(planAddClip(plannerFor(fixtureProject()), { assetId: "asset-video", trackId: AUDIO_TRACK, startTick: 0 }));
    expect(videoOnAudio).toBe("Video and image media can only go on video or overlay tracks.");
  });

  it("rejects placement on a locked track", () => {
    const project = withLockedTrack(fixtureProject(), VIDEO_TRACK);
    expect(expectRejection(planAddClip(plannerFor(project), { assetId: "asset-video", trackId: VIDEO_TRACK, startTick: 0 }))).toContain("locked");
  });

  it("rejects placement that would overlap an existing clip", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] });
    expect(expectRejection(planAddClip(plannerFor(project), { assetId: "asset-video", trackId: VIDEO_TRACK, startTick: SECOND }))).toContain("overlap");
  });

  it("rejects media whose duration is unknown", () => {
    const unknown = { ...videoAsset, id: "asset-unknown", durationTicks: undefined };
    const project = fixtureProject({}, [unknown]);
    expect(expectRejection(planAddClip(plannerFor(project), { assetId: "asset-unknown", trackId: VIDEO_TRACK, startTick: 0 }))).toContain("duration is unknown");
  });

  it("rejects unknown media and tracks", () => {
    expect(expectRejection(planAddClip(plannerFor(fixtureProject()), { assetId: "missing", trackId: VIDEO_TRACK, startTick: 0 }))).toBe("Media item not found.");
    expect(expectRejection(planAddClip(plannerFor(fixtureProject()), { assetId: "asset-video", trackId: "missing", startTick: 0 }))).toBe("Track not found.");
  });
});

describe("move planner", () => {
  it("moves a clip by the requested delta on its own track", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 1, 0, 2)] });
    const outcome = expectSuccess(planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: 2 * SECOND }));
    expect(outcome.plan.changes[0].after[0].startTick).toBe(3 * SECOND);
    expect(outcome.plan.drafts[0]).toMatchObject({ type: "clip.moved", payload: { fromStartTick: SECOND, toStartTick: 3 * SECOND } });
  });

  it("clamps a move that would start before the timeline", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 1, 0, 2)] });
    const outcome = expectSuccess(planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: -5 * SECOND }));
    expect(outcome.plan.changes[0].after[0].startTick).toBe(0);
  });

  it("moves a clip to another compatible track", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] });
    const outcome = expectSuccess(planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: 0, targetTrackId: OVERLAY_TRACK }));
    const byTrack = Object.fromEntries(outcome.plan.changes.map((change) => [change.trackId, change.after]));
    expect(byTrack[VIDEO_TRACK]).toEqual([]);
    expect(byTrack[OVERLAY_TRACK]).toEqual([expect.objectContaining({ id: "a" })]);
  });

  it("rejects moves that would overlap clips on the destination track", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2), clipOf("b", "asset-video", 3, 0, 2)] });
    expect(expectRejection(planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: 1.5 * SECOND }))).toContain("overlap");
  });

  it("rejects audio moved onto a video track without changing the timeline", () => {
    const project = fixtureProject({ [AUDIO_TRACK]: [clipOf("a", "asset-audio", 0, 0, 3)] });
    expect(expectRejection(planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: 0, targetTrackId: VIDEO_TRACK }))).toBe(
      "Audio clips can only move to audio tracks.",
    );
  });

  it("rejects moves onto a locked track", () => {
    const project = withLockedTrack(fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] }), OVERLAY_TRACK);
    expect(expectRejection(planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: 0, targetTrackId: OVERLAY_TRACK }))).toContain("locked");
  });

  it("rejects no-op moves and multi-clip moves to another track", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2), clipOf("b", "asset-video", 4, 0, 2)] });
    expect(expectRejection(planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: 0 }))).toBe("Nothing to move.");
    expect(expectRejection(planMoveClips(plannerFor(project), { clipIds: ["a", "b"], deltaTick: 0, targetTrackId: OVERLAY_TRACK }))).toBe(
      "Move one clip at a time to another track.",
    );
  });

  it("rejects unknown clips", () => {
    expect(expectRejection(planMoveClips(plannerFor(fixtureProject()), { clipIds: ["missing"], deltaTick: SECOND }))).toBe("Clip not found.");
  });
});

describe("trim planner", () => {
  it("trims the start forward and keeps the source range aligned", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 10)] });
    const outcome = expectSuccess(planTrimClip(plannerFor(project), { clipId: "a", edge: "start", targetTick: 3 * SECOND }));
    expect(outcome.clampedTick).toBe(3 * SECOND);
    expect(outcome.plan.changes[0].after[0]).toMatchObject({ startTick: 3 * SECOND, sourceInTick: 3 * SECOND, sourceOutTick: 10 * SECOND });
  });

  it("clamps a start trim to the end of the previous clip", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 3), clipOf("b", "asset-video", 4, 2, 4)],
    });
    const outcome = expectSuccess(planTrimClip(plannerFor(project), { clipId: "b", edge: "start", targetTick: 0 }));
    expect(outcome.clampedTick).toBe(3 * SECOND);
    expect(outcome.plan.changes[0].after.find(({ id }) => id === "b")).toMatchObject({ startTick: 3 * SECOND, sourceInTick: SECOND });
  });

  it("clamps an end trim to the next clip and to the media length", () => {
    const beforeNext = fixtureProject({
      [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2), clipOf("b", "asset-video", 3, 0, 1)],
    });
    const nextClamped = expectSuccess(planTrimClip(plannerFor(beforeNext), { clipId: "a", edge: "end", targetTick: 10 * SECOND }));
    expect(nextClamped.clampedTick).toBe(3 * SECOND);

    const mediaLimit = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 8)] });
    const mediaClamped = expectSuccess(planTrimClip(plannerFor(mediaLimit), { clipId: "a", edge: "end", targetTick: 20 * SECOND }));
    expect(mediaClamped.clampedTick).toBe(10 * SECOND);
    expect(mediaClamped.plan.changes[0].after[0].sourceOutTick).toBe(10 * SECOND);
  });

  it("reports a trim that changes nothing", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] });
    expect(expectRejection(planTrimClip(plannerFor(project), { clipId: "a", edge: "end", targetTick: 2 * SECOND }))).toBe("Nothing to trim at this position.");
  });

  it("rejects trims on locked tracks and unknown clips", () => {
    const locked = withLockedTrack(fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] }), VIDEO_TRACK);
    expect(expectRejection(planTrimClip(plannerFor(locked), { clipId: "a", edge: "end", targetTick: 3 * SECOND }))).toContain("locked");
    expect(expectRejection(planTrimClip(plannerFor(fixtureProject()), { clipId: "missing", edge: "end", targetTick: SECOND }))).toBe("Clip not found.");
  });
});

describe("split planner", () => {
  it("splits a clip into two contiguous ranges that keep the source timing", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 10)] });
    const outcome = expectSuccess(planSplitClip(plannerFor(project), { clipId: "a", atTick: 4 * SECOND }));
    expect(outcome.plan.changes[0].after).toEqual([
      { id: "a", assetId: "asset-video", startTick: 0, sourceInTick: 0, sourceOutTick: 4 * SECOND, speed: 1 },
      { id: "new-1", assetId: "asset-video", startTick: 4 * SECOND, sourceInTick: 4 * SECOND, sourceOutTick: 10 * SECOND, speed: 1 },
    ]);
    expect(outcome.plan.drafts[0]).toMatchObject({ type: "clip.split", targetIds: ["a", "new-1"] });
  });

  it("rejects splits at the edge of a clip", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 10)] });
    expect(expectRejection(planSplitClip(plannerFor(project), { clipId: "a", atTick: 1 }))).toContain("at least one frame inside");
  });

  it("rejects splits of clips at non-normal speed and on locked tracks", () => {
    const fast = fixtureProject({ [VIDEO_TRACK]: [{ ...clipOf("a", "asset-video", 0, 0, 10), speed: 2 }] });
    expect(expectRejection(planSplitClip(plannerFor(fast), { clipId: "a", atTick: 2 * SECOND }))).toContain("normal speed");
    const locked = withLockedTrack(fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 10)] }), VIDEO_TRACK);
    expect(expectRejection(planSplitClip(plannerFor(locked), { clipId: "a", atTick: 2 * SECOND }))).toContain("locked");
  });
});

describe("merge planner", () => {
  it("merges back-to-back ranges from the same media into one clip", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2), clipOf("b", "asset-video", 2, 2, 4)] });
    const outcome = expectSuccess(planMergeClips(plannerFor(project), { clipIds: ["b", "a"] }));
    expect(outcome.plan.changes[0].after).toEqual([clipOf("a", "asset-video", 0, 0, 4)]);
    expect(outcome.plan.drafts[0]).toMatchObject({ type: "clip.merged", payload: { mergedClipId: "a" } });
  });

  it("rejects merges of non-adjacent or cross-track clips and wrong selection counts", () => {
    const gap = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2), clipOf("b", "asset-video", 3, 2, 4)] });
    expect(expectRejection(planMergeClips(plannerFor(gap), { clipIds: ["a", "b"] }))).toContain("not back-to-back");
    const crossTrack = fixtureProject({
      [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)],
      [OVERLAY_TRACK]: [clipOf("b", "asset-video", 2, 2, 4)],
    });
    expect(expectRejection(planMergeClips(plannerFor(crossTrack), { clipIds: ["a", "b"] }))).toContain("same track");
    expect(expectRejection(planMergeClips(plannerFor(gap), { clipIds: ["a"] }))).toBe("Select exactly two adjacent clips to merge.");
  });
});

describe("duplicate planner", () => {
  it("places a copy immediately after the selection span", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] });
    const outcome = expectSuccess(planDuplicateClips(plannerFor(project), { clipIds: ["a"] }));
    expect(outcome.plan.changes[0].after).toEqual([
      clipOf("a", "asset-video", 0, 0, 2),
      expect.objectContaining({ id: "new-1", startTick: 2 * SECOND, sourceOutTick: 2 * SECOND }),
    ]);
  });

  it("rejects duplicates when there is no free space after the selection", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2), clipOf("b", "asset-video", 2.5, 0, 2)] });
    expect(expectRejection(planDuplicateClips(plannerFor(project), { clipIds: ["a"] }))).toContain("no free space");
  });
});

describe("delete planner", () => {
  it("removes selected clips across tracks and records one draft per clip", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)],
      [AUDIO_TRACK]: [clipOf("b", "asset-audio", 0, 0, 3)],
    });
    const outcome = expectSuccess(planDeleteClips(plannerFor(project), { clipIds: ["a", "b"] }));
    expect(outcome.plan.changes.every(({ after }) => after.length === 0)).toBe(true);
    expect(outcome.plan.drafts.map(({ type }) => type)).toEqual(["clip.removed", "clip.removed"]);
  });

  it("refuses to delete from a locked track", () => {
    const project = withLockedTrack(fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] }), VIDEO_TRACK);
    expect(expectRejection(planDeleteClips(plannerFor(project), { clipIds: ["a"] }))).toContain("locked");
  });
});

describe("reorder planner", () => {
  it("moves a clip to a new index and packs the track back-to-back from its first start", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 1), clipOf("b", "asset-video", 1, 0, 1), clipOf("c", "asset-video", 2, 0, 1)],
    });
    const outcome = expectSuccess(planReorderClip(plannerFor(project), { clipId: "a", toIndex: 2 }));
    expect(outcome.plan.changes[0].after.map(({ id, startTick }) => [id, startTick])).toEqual([
      ["b", 0],
      ["c", SECOND],
      ["a", 2 * SECOND],
    ]);
  });

  it("rejects reorders to the current index", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 1)] });
    expect(expectRejection(planReorderClip(plannerFor(project), { clipId: "a", toIndex: 0 }))).toBe("The clip is already in that position.");
  });
});

describe("track planners", () => {
  it("toggles a flag and reports an activity draft only for audio tracks", () => {
    const project = fixtureProject();
    const audio = expectSuccess(planTrackFlag(plannerFor(project), { trackId: AUDIO_TRACK, flag: "muted", value: true }));
    expect(audio.plan.changes[0].after.muted).toBe(true);
    expect(audio.plan.drafts[0]).toMatchObject({ type: "audio.track.changed", payload: { changes: { muted: true } } });

    const video = expectSuccess(planTrackFlag(plannerFor(project), { trackId: VIDEO_TRACK, flag: "locked", value: true }));
    expect(video.plan.changes[0].after.locked).toBe(true);
    expect(video.plan.drafts).toEqual([]);
  });

  it("swaps order with the neighbouring track and stops at the ends", () => {
    const project = fixtureProject();
    const moved = expectSuccess(planMoveTrack(plannerFor(project), { trackId: OVERLAY_TRACK, direction: -1 }));
    const byId = Object.fromEntries(moved.plan.changes.map((change) => [change.trackId, change.after.order]));
    expect(byId).toEqual({ [OVERLAY_TRACK]: 0, [VIDEO_TRACK]: 1 });
    expect(expectRejection(planMoveTrack(plannerFor(project), { trackId: VIDEO_TRACK, direction: -1 }))).toBe(
      "This track cannot move further in that direction.",
    );
  });
});

describe("planner inputs stay sourced from the project", () => {
  it("does not mutate the project when planning", () => {
    const project = fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] });
    const snapshot = JSON.stringify(project);
    planSplitClip(plannerFor(project), { clipId: "a", atTick: SECOND });
    planMoveClips(plannerFor(project), { clipIds: ["a"], deltaTick: SECOND });
    expect(JSON.stringify(project)).toBe(snapshot);
  });
});
