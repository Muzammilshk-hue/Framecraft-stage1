import { describe, expect, it } from "vitest";
import type { HistoryEntry, HistoryPersistence } from "../src/core/commands";
import { PersistentProjectHistory } from "../src/core/project-history";
import { ProjectCommandBusImpl } from "../src/core/project-command-bus";
import { createProjectCommandHandlers, MEDIA_ADD, MEDIA_RELINK } from "../src/core/project-command-handlers";
import { commandFor, fixtureProject, videoAsset } from "./support/project-fixtures";

const extraAsset = { ...videoAsset, id: "asset-extra", name: "extra.mp4", localRef: { ...videoAsset.localRef, key: "asset:asset-extra" } };
const secondAsset = { ...videoAsset, id: "asset-second", name: "second.mp4", localRef: { ...videoAsset.localRef, key: "asset:asset-second" } };

/** In-memory stand-in for the IndexedDB history store; a reload is a new history over the same records. */
function memoryPersistence(): HistoryPersistence & { getHistoryCursor(projectId: string): Promise<number> } {
  const entries = new Map<string, HistoryEntry[]>();
  const cursors = new Map<string, number>();
  return {
    async load(projectId) {
      return [...(entries.get(projectId) ?? [])];
    },
    async getHistoryCursor(projectId) {
      return cursors.get(projectId) ?? (entries.get(projectId)?.length ?? 0);
    },
    async append(projectId, entry) {
      entries.set(projectId, [...(entries.get(projectId) ?? []), entry]);
    },
    async truncateRedo(projectId, cursor) {
      entries.set(projectId, (entries.get(projectId) ?? []).slice(0, cursor));
    },
    async setCursor(projectId, cursor) {
      cursors.set(projectId, cursor);
    },
  };
}

function createSession(persistence: ReturnType<typeof memoryPersistence>, project = fixtureProject()) {
  const bus = new ProjectCommandBusImpl();
  for (const handler of createProjectCommandHandlers()) bus.register(handler);
  bus.load(project);
  const history = new PersistentProjectHistory(
    persistence,
    (command) => bus.dispatch(command, { recordActivity: false }),
    () => bus.current()?.revision ?? 0,
  );
  return { bus, history };
}

async function addAsset(session: ReturnType<typeof createSession>, asset: typeof extraAsset): Promise<void> {
  const command = commandFor(session.bus.current()!, MEDIA_ADD, { asset });
  const execution = await session.bus.dispatch(command);
  if (!execution.success) throw new Error(execution.error.message);
  await session.history.record(command, execution);
}

describe("persistent project history", () => {
  it("undoes and redoes a committed command", async () => {
    const persistence = memoryPersistence();
    const session = createSession(persistence);
    await session.history.load("project-fixture");
    await addAsset(session, extraAsset);
    expect(session.history.canUndo("project-fixture")).toBe(true);

    const undone = await session.history.undo("project-fixture");
    expect(undone.success).toBe(true);
    expect(session.bus.current()?.assets.map(({ id }) => id)).not.toContain("asset-extra");
    expect(session.history.canRedo("project-fixture")).toBe(true);

    const redone = await session.history.redo("project-fixture");
    expect(redone.success).toBe(true);
    expect(session.bus.current()?.assets.map(({ id }) => id)).toContain("asset-extra");
  });

  it("drops the redo branch when a new edit follows an undo", async () => {
    const persistence = memoryPersistence();
    const session = createSession(persistence);
    await session.history.load("project-fixture");
    await addAsset(session, extraAsset);
    await session.history.undo("project-fixture");
    await addAsset(session, secondAsset);
    expect(session.history.canRedo("project-fixture")).toBe(false);
    expect(session.history.getState("project-fixture").entries).toHaveLength(1);
  });

  it("reports nothing to undo or redo at the ends of the history", async () => {
    const session = createSession(memoryPersistence());
    await session.history.load("project-fixture");
    const undo = await session.history.undo("project-fixture");
    expect(undo).toMatchObject({ success: false, error: { code: "NOT_FOUND", message: "There is nothing to undo." } });
    const redo = await session.history.redo("project-fixture");
    expect(redo).toMatchObject({ success: false, error: { code: "NOT_FOUND", message: "There is nothing to redo." } });
  });

  it("restores the undo position and undo/redo after a reload from persisted records", async () => {
    const persistence = memoryPersistence();
    const first = createSession(persistence);
    await first.history.load("project-fixture");
    await addAsset(first, extraAsset);
    await addAsset(first, secondAsset);
    await first.history.undo("project-fixture");
    const persistedProject = first.bus.current()!;

    const reloaded = createSession(persistence, { ...persistedProject, revision: persistedProject.revision });
    await reloaded.history.load("project-fixture");
    expect(reloaded.history.getState("project-fixture").cursor).toBe(1);
    expect(reloaded.history.canRedo("project-fixture")).toBe(true);

    const undone = await reloaded.history.undo("project-fixture");
    expect(undone.success).toBe(true);
    expect(reloaded.bus.current()?.assets.map(({ id }) => id)).toEqual(["asset-video", "asset-audio", "asset-image"]);

    const redone = await reloaded.history.redo("project-fixture");
    expect(redone.success).toBe(true);
    expect(reloaded.bus.current()?.assets.map(({ id }) => id)).toContain("asset-extra");
    expect(reloaded.bus.current()?.assets.map(({ id }) => id)).not.toContain("asset-second");
  });

  it("clamps a stored cursor that is outside the recorded entries", async () => {
    const persistence = memoryPersistence();
    persistence.getHistoryCursor = async () => 99;
    const session = createSession(persistence);
    await session.history.load("project-fixture");
    expect(session.history.getState("project-fixture").cursor).toBe(0);
  });

  it("does not record a relink, which has no inverse", async () => {
    const persistence = memoryPersistence();
    const session = createSession(persistence);
    await session.history.load("project-fixture");
    const command = commandFor(session.bus.current()!, MEDIA_RELINK, {
      assetId: "asset-video",
      before: { localRef: videoAsset.localRef, sourceFingerprint: videoAsset.sourceFingerprint },
      after: { localRef: videoAsset.localRef, sourceFingerprint: "relinked.mp4:2000000:9" },
      matched: true,
      reasons: [],
    });
    const execution = await session.bus.dispatch(command);
    expect(execution.success).toBe(true);
    await session.history.record(command, execution);
    expect(session.history.getState("project-fixture").entries).toHaveLength(0);
    expect(session.history.canUndo("project-fixture")).toBe(false);
  });
});
