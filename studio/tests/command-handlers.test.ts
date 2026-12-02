import { describe, expect, it } from "vitest";
import type { CommandExecution, ProjectCommand } from "../src/core/commands";
import { ProjectCommandBusImpl } from "../src/core/project-command-bus";
import {
  createProjectCommandHandlers,
  MEDIA_ADD,
  MEDIA_REMOVE,
  MEDIA_RELINK,
  TIMELINE_APPLY,
  TRACK_UPDATE,
} from "../src/core/project-command-handlers";
import { AUDIO_TRACK, clipOf, commandFor, fixtureProject, imageAsset, VIDEO_TRACK, videoAsset } from "./support/project-fixtures";

const extraAsset = { ...videoAsset, id: "asset-extra", name: "extra.mp4", localRef: { ...videoAsset.localRef, key: "asset:asset-extra" } };

function busWith(project = fixtureProject()) {
  const bus = new ProjectCommandBusImpl();
  for (const handler of createProjectCommandHandlers()) bus.register(handler);
  bus.load(project);
  return bus;
}

function dispatch(bus: ProjectCommandBusImpl, type: string, payload: unknown): Promise<CommandExecution> {
  return bus.dispatch(commandFor(bus.current()!, type, payload));
}

/** Replays a handler's inverse at the current revision, the same way undo does. */
async function applyInverse(bus: ProjectCommandBusImpl, execution: CommandExecution): Promise<CommandExecution> {
  if (!execution.success || !execution.result.inverse) throw new Error("Expected an inverse command.");
  const inverse: ProjectCommand = { ...execution.result.inverse, expectedRevision: bus.current()!.revision };
  return bus.dispatch(inverse, { recordActivity: false });
}

describe("media handlers", () => {
  it("adds media to the bin and restores the bin with the inverse command", async () => {
    const bus = busWith();
    const execution = await dispatch(bus, MEDIA_ADD, { asset: extraAsset });
    expect(execution.success).toBe(true);
    if (!execution.success) return;
    expect(execution.result.inverse?.type).toBe(MEDIA_REMOVE);
    expect(bus.current()?.assets.map(({ id }) => id)).toContain("asset-extra");

    const undone = await applyInverse(bus, execution);
    expect(undone.success).toBe(true);
    expect(bus.current()?.assets.map(({ id }) => id)).not.toContain("asset-extra");
  });

  it("rejects duplicate media identifiers", async () => {
    const bus = busWith();
    const execution = await dispatch(bus, MEDIA_ADD, { asset: videoAsset });
    expect(execution).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
  });

  it("refuses to remove media that a clip still uses", async () => {
    const bus = busWith(fixtureProject({ [VIDEO_TRACK]: [clipOf("a", "asset-video", 0, 0, 2)] }));
    const execution = await dispatch(bus, MEDIA_REMOVE, { asset: videoAsset });
    expect(execution).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    if (!execution.success) expect(execution.error.message).toContain("Remove the clips");
    expect(bus.current()?.assets).toHaveLength(3);
  });

  it("removes unused media and restores it with the inverse command", async () => {
    const bus = busWith();
    const removed = await dispatch(bus, MEDIA_REMOVE, { asset: imageAsset });
    expect(removed.success).toBe(true);
    expect(bus.current()?.assets.map(({ id }) => id)).not.toContain("asset-image");
    await applyInverse(bus, removed);
    expect(bus.current()?.assets.map(({ id }) => id)).toContain("asset-image");
  });

  it("relinks media only while its stored location still matches", async () => {
    const bus = busWith();
    const stale = await dispatch(bus, MEDIA_RELINK, {
      assetId: "asset-video",
      before: { localRef: { storage: "browser-file", key: "asset:other", permissionRequired: false } },
      after: { localRef: videoAsset.localRef, sourceFingerprint: "new.mp4:1:2" },
      matched: true,
      reasons: [],
    });
    expect(stale).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    if (!stale.success) expect(stale.error.message).toContain("location changed");
  });

  it("applies a relink with its fingerprint and records whether the file matched", async () => {
    const bus = busWith();
    const execution = await dispatch(bus, MEDIA_RELINK, {
      assetId: "asset-video",
      before: { localRef: videoAsset.localRef, sourceFingerprint: videoAsset.sourceFingerprint },
      after: { localRef: videoAsset.localRef, sourceFingerprint: "relinked.mp4:2000000:9" },
      matched: false,
      reasons: ["size differs"],
    });
    expect(execution.success).toBe(true);
    if (!execution.success) return;
    expect(bus.current()?.assets.find(({ id }) => id === "asset-video")?.sourceFingerprint).toBe("relinked.mp4:2000000:9");
    expect(execution.result.events[0]).toMatchObject({ type: "media.relinked", payload: { assetId: "asset-video", matched: false, reasons: ["size differs"] } });
  });
});

describe("timeline and track handlers", () => {
  it("rejects a timeline apply whose before state no longer matches the track", async () => {
    const bus = busWith();
    const execution = await dispatch(bus, TIMELINE_APPLY, {
      operation: "clip.add",
      changes: [{ trackId: VIDEO_TRACK, before: [clipOf("ghost", "asset-video", 0, 0, 1)], after: [] }],
      drafts: [],
    });
    expect(execution).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
  });

  it("rejects a timeline apply that targets a missing track", async () => {
    const bus = busWith();
    const execution = await dispatch(bus, TIMELINE_APPLY, {
      operation: "clip.add",
      changes: [{ trackId: "track-missing", before: [], after: [] }],
      drafts: [],
    });
    expect(execution).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });

  it("applies a timeline change and its inverse restores the previous clips", async () => {
    const bus = busWith();
    const clip = clipOf("a", "asset-video", 1, 0, 2);
    const execution = await dispatch(bus, TIMELINE_APPLY, {
      operation: "clip.add",
      changes: [{ trackId: VIDEO_TRACK, before: [], after: [clip] }],
      drafts: [],
    });
    expect(execution.success).toBe(true);
    expect(bus.current()?.tracks.find(({ id }) => id === VIDEO_TRACK)?.clips).toEqual([clip]);

    await applyInverse(bus, execution);
    expect(bus.current()?.tracks.find(({ id }) => id === VIDEO_TRACK)?.clips).toEqual([]);
  });

  it("updates track flags and restores them with the inverse command", async () => {
    const bus = busWith();
    const change = {
      trackId: AUDIO_TRACK,
      before: { muted: false, locked: false, order: 2 },
      after: { muted: true, locked: false, order: 2 },
    };
    const execution = await dispatch(bus, TRACK_UPDATE, { operation: "track.muted", changes: [change], drafts: [] });
    expect(execution.success).toBe(true);
    expect(bus.current()?.tracks.find(({ id }) => id === AUDIO_TRACK)?.muted).toBe(true);

    await applyInverse(bus, execution);
    expect(bus.current()?.tracks.find(({ id }) => id === AUDIO_TRACK)?.muted).toBe(false);
  });

  it("rejects track updates whose before state is stale", async () => {
    const bus = busWith();
    const execution = await dispatch(bus, TRACK_UPDATE, {
      operation: "track.muted",
      changes: [{ trackId: AUDIO_TRACK, before: { muted: true, locked: false, order: 2 }, after: { muted: false, locked: false, order: 2 } }],
      drafts: [],
    });
    expect(execution).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
  });

  it("rejects track updates for a missing track", async () => {
    const bus = busWith();
    const execution = await dispatch(bus, TRACK_UPDATE, {
      operation: "track.locked",
      changes: [{ trackId: "track-missing", before: { muted: false, locked: false, order: 0 }, after: { muted: false, locked: true, order: 0 } }],
      drafts: [],
    });
    expect(execution).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });
});
