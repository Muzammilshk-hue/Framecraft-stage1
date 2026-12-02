import { describe, expect, it } from "vitest";
import type { ProjectCommandHandler } from "../src/core/commands";
import { MAX_RETAINED_ACTIVITY_EVENTS, ProjectCommandBusImpl } from "../src/core/project-command-bus";
import { createProjectCommandHandlers, MEDIA_ADD } from "../src/core/project-command-handlers";
import { clipOf, commandFor, fixtureProject, VIDEO_TRACK, videoAsset } from "./support/project-fixtures";

const extraAsset = { ...videoAsset, id: "asset-extra", name: "extra.mp4", localRef: { ...videoAsset.localRef, key: "asset:asset-extra" } };

function busWith(project = fixtureProject()) {
  const bus = new ProjectCommandBusImpl();
  for (const handler of createProjectCommandHandlers()) bus.register(handler);
  bus.load(project);
  return bus;
}

const noopHandler: ProjectCommandHandler = {
  type: "test.noop",
  validate: () => null,
  execute: (project) => ({
    success: true,
    result: {
      project,
      drafts: [{
        type: "media.added",
        targetIds: ["asset-video"],
        payload: { assetId: "asset-video", kind: "video", name: "clip.mp4", mimeType: "video/mp4", sizeBytes: 2_000_000 },
      }],
    },
  }),
};

const overlappingHandler: ProjectCommandHandler = {
  type: "test.overlap",
  validate: () => null,
  execute: (project) => ({
    success: true,
    result: {
      project: {
        ...project,
        tracks: project.tracks.map((track) => track.id === VIDEO_TRACK
          ? { ...track, clips: [clipOf("a", "asset-video", 0, 0, 2), clipOf("b", "asset-video", 1, 0, 2)] }
          : track),
      },
      drafts: [],
    },
  }),
};

describe("project command bus", () => {
  it("rejects commands when no project is open", async () => {
    const bus = new ProjectCommandBusImpl();
    const execution = await bus.dispatch(commandFor(fixtureProject(), MEDIA_ADD, { asset: extraAsset }));
    expect(execution).toEqual({ success: false, error: { code: "NOT_FOUND", message: "No project is open." } });
  });

  it("rejects commands that target a different project", async () => {
    const bus = busWith();
    const execution = await bus.dispatch(commandFor({ ...fixtureProject(), projectId: "other" }, MEDIA_ADD, { asset: extraAsset }));
    expect(execution).toMatchObject({ success: false, error: { code: "INVALID_COMMAND" } });
  });

  it("rejects stale revisions and leaves the project unchanged", async () => {
    const bus = busWith();
    const execution = await bus.dispatch(commandFor(bus.current()!, MEDIA_ADD, { asset: extraAsset }, { expectedRevision: 7 }));
    expect(execution).toMatchObject({ success: false, error: { code: "STALE_REVISION" } });
    expect(bus.current()?.revision).toBe(0);
    expect(bus.current()?.assets).toHaveLength(3);
  });

  it("rejects command types that have no registered handler", async () => {
    const bus = busWith();
    const execution = await bus.dispatch(commandFor(bus.current()!, "unknown.command", {}));
    expect(execution).toMatchObject({ success: false, error: { code: "UNSUPPORTED" } });
  });

  it("refuses to register the same handler type twice", () => {
    const bus = busWith();
    expect(() => bus.register(createProjectCommandHandlers()[0])).toThrow(/already registered/);
  });

  it("stamps recorded activity with revision, sequence, actor, and the command id", async () => {
    const bus = busWith();
    const command = commandFor(bus.current()!, MEDIA_ADD, { asset: extraAsset });
    const execution = await bus.dispatch(command);
    expect(execution.success).toBe(true);
    if (!execution.success) return;

    const { project, events, inverse } = execution.result;
    expect(project.revision).toBe(1);
    expect(project.activity.sequence).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "media.added",
      projectRevision: 1,
      sequence: 1,
      actor: "user",
      targetIds: ["asset-extra"],
      origin: { actionId: command.commandId },
    });
    expect(inverse?.type).toBe("media.remove");
    expect(bus.current()).toBe(project);
  });

  it("applies commands without recording activity when recording is disabled", async () => {
    const bus = busWith();
    const execution = await bus.dispatch(commandFor(bus.current()!, MEDIA_ADD, { asset: extraAsset }), { recordActivity: false });
    expect(execution.success).toBe(true);
    expect(bus.current()?.revision).toBe(1);
    expect(bus.current()?.activity.events).toHaveLength(0);
    expect(bus.current()?.activity.sequence).toBe(0);
  });

  it("keeps the project unchanged when handler validation fails", async () => {
    const bus = busWith();
    const execution = await bus.dispatch(commandFor(bus.current()!, MEDIA_ADD, { asset: videoAsset }));
    expect(execution).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    expect(bus.current()?.revision).toBe(0);
    expect(bus.current()?.assets).toHaveLength(3);
  });

  it("rejects a handler result that breaks timeline rules and keeps the previous project", async () => {
    const bus = busWith();
    bus.register(overlappingHandler);
    const execution = await bus.dispatch(commandFor(bus.current()!, "test.overlap", {}));
    expect(execution).toMatchObject({ success: false, error: { code: "VALIDATION_FAILED" } });
    expect(bus.current()?.revision).toBe(0);
    expect(bus.current()?.tracks.find(({ id }) => id === VIDEO_TRACK)?.clips).toHaveLength(0);
  });

  it("notifies subscribers only for committed changes and stops after unsubscribe", async () => {
    const bus = busWith();
    let calls = 0;
    const unsubscribe = bus.subscribe(() => {
      calls += 1;
    });
    await bus.dispatch(commandFor(bus.current()!, MEDIA_ADD, { asset: videoAsset }));
    expect(calls).toBe(0);
    await bus.dispatch(commandFor(bus.current()!, MEDIA_ADD, { asset: extraAsset }));
    expect(calls).toBe(1);
    unsubscribe();
    await bus.dispatch(commandFor(bus.current()!, MEDIA_ADD, { asset: { ...extraAsset, id: "asset-third" } }));
    expect(calls).toBe(1);
  });

  it("retains only the newest activity events while keeping sequence numbers increasing", async () => {
    const bus = busWith();
    bus.register(noopHandler);
    const total = MAX_RETAINED_ACTIVITY_EVENTS + 5;
    for (let index = 0; index < total; index += 1) {
      const execution = await bus.dispatch(commandFor(bus.current()!, "test.noop", {}));
      expect(execution.success).toBe(true);
    }
    const activity = bus.current()!.activity;
    expect(activity.events).toHaveLength(MAX_RETAINED_ACTIVITY_EVENTS);
    expect(activity.sequence).toBe(total);
    expect(activity.events[0].sequence).toBe(total - MAX_RETAINED_ACTIVITY_EVENTS + 1);
    expect(activity.events.at(-1)?.sequence).toBe(total);
  });
});
