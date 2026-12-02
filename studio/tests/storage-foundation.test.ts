import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { migrateProjectV1 } from "../src/contracts/migrate-project";
import type { LegacyStudioProjectV1, StudioProjectContract } from "../src/contracts/studio-project";
import { PersistentProjectHistory } from "../src/core/project-history";
import type { CommandExecution, ProjectCommand } from "../src/core/commands";
import { AssetRegistry, chooseRelinkFile } from "../src/storage/asset-registry";
import { IndexedDbStudioStore } from "../src/storage/indexed-db";
import { loadAndMigrateProject, DebouncedProjectAutosave } from "../src/storage/project-recovery";
import { assessStorageHealth, freeDerivedCacheIfLow } from "../src/storage/storage-policy";

const legacy: LegacyStudioProjectV1 = {
  schemaVersion: 1,
  asset: { name: "clip.mp4", mimeType: "video/mp4", sizeBytes: 100, durationSeconds: 5, width: 1920, height: 1080, hasAudio: true },
  segments: [{ id: "clip-1", sourceStart: 0, sourceEnd: 5 }],
};

function project(): StudioProjectContract {
  const result = migrateProjectV1(legacy, { projectId: "studio-test", now: "2026-01-01T00:00:00.000Z" });
  if (!result.success) throw new Error("Invalid test project");
  return result.project;
}

function store(): IndexedDbStudioStore { return new IndexedDbStudioStore(new IDBFactory()); }

describe("Studio IndexedDB persistence and recovery", () => {
  it("saves and reloads project documents transactionally", async () => {
    const dbStore = store();
    await dbStore.saveProject(project());
    expect(await dbStore.loadProject("studio-test")).toEqual(project());
  });

  it("debounces saves and keeps bounded recovery checkpoints", async () => {
    const dbStore = store();
    const saver = new DebouncedProjectAutosave(dbStore, 10000);
    const first = project();
    saver.schedule(first);
    const latest = { ...first, revision: 2, title: "Latest" };
    saver.schedule(latest);
    await saver.flush();
    expect((await dbStore.loadProject(first.projectId))?.title).toBe("Latest");
    expect(await dbStore.listCheckpoints(first.projectId)).toHaveLength(1);
    await saver.dispose();
  });

  it("migrates persisted v1 projects and rejects unknown future schemas without overwriting them", async () => {
    const dbStore = store();
    const db = await dbStore.loadProject("missing");
    expect(db).toBeNull();
    const rawDb = await (await import("../src/storage/indexed-db")).openStudioDatabase((dbStore as unknown as { dbFactory: IDBFactory }).dbFactory);
    const transaction = rawDb.transaction("projects", "readwrite");
    transaction.objectStore("projects").put({ projectId: "legacy-project", document: legacy, savedAt: "2026-01-01T00:00:00.000Z" });
    await new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); });
    const migrated = await loadAndMigrateProject("legacy-project", dbStore);
    expect(migrated.success).toBe(true);
    if (migrated.success) expect(migrated).toMatchObject({ migrated: true, project: { schemaVersion: 2 } });
    const future = { ...project(), projectId: "future-project", schemaVersion: 99 };
    const tx = rawDb.transaction("projects", "readwrite");
    tx.objectStore("projects").put({ projectId: "future-project", document: future, savedAt: "2026-01-01T00:00:00.000Z" });
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
    expect(await loadAndMigrateProject("future-project", dbStore)).toMatchObject({ success: false, code: "UNSUPPORTED_VERSION" });
    expect((await dbStore.loadProject("future-project"))?.schemaVersion).toBe(99);
  });

  it("chooses a relink file only when exactly one candidate matches name and size", () => {
    const asset = project().assets[0];
    const matching = new File(["x".repeat(100)], "clip.mp4", { type: "video/mp4", lastModified: 10 });
    const chosen = chooseRelinkFile(asset, [matching]);
    expect(chosen.success).toBe(true);
    if (chosen.success) expect(chosen.file).toBe(matching);
    const tie = chooseRelinkFile(asset, [matching, new File(["y".repeat(100)], "clip.mp4", { type: "video/mp4" })]);
    expect(tie).toMatchObject({ success: false, code: "AMBIGUOUS" });
    expect(chooseRelinkFile(asset, [new File(["z"], "other.mp4", { type: "video/mp4" })])).toMatchObject({ success: false, code: "NO_MATCH" });
  });

  it("stores a relink file reference for a migrated asset", async () => {
    const dbStore = store();
    const document = project();
    const file = new File(["x".repeat(100)], "clip.mp4", { type: "video/mp4" });
    await new AssetRegistry(dbStore).saveFileReference(document.projectId, document.assets[0].id, file);
    const resolved = await new AssetRegistry(dbStore).resolve(document.projectId, document.assets[0].id);
    expect(resolved && "name" in resolved ? resolved.name : null).toBe("clip.mp4");
  });

  it("clears only derived cache entries to free requested capacity", async () => {
    const dbStore = store();
    await dbStore.putDerivedCache("old", {}, 80);
    await dbStore.putDerivedCache("new", {}, 40);
    expect(await dbStore.clearDerivedCache(70)).toBe(80);
    expect(await dbStore.clearDerivedCache()).toBe(40);
  });
});

describe("functional command history", () => {
  it("persists command history and dispatches undo/redo at current revisions", async () => {
    const dbStore = store();
    let revision = 1;
    const dispatched: ProjectCommand[] = [];
    const dispatch = async (command: ProjectCommand): Promise<CommandExecution> => {
      dispatched.push(command);
      revision += 1;
      return { success: true, result: { project: { ...project(), revision }, events: [], inverse: { ...command, commandId: `inverse-${command.commandId}` } } };
    };
    const history = new PersistentProjectHistory(dbStore, dispatch, () => revision);
    const command: ProjectCommand = { commandSchemaVersion: 1, commandId: "edit-1", projectId: "studio-test", expectedRevision: 1, type: "test.edit", payload: {}, createdAt: "2026-01-01T00:00:00.000Z" };
    await history.record(command, await dispatch(command));
    expect(history.canUndo(command.projectId)).toBe(true);
    expect((await history.undo(command.projectId)).success).toBe(true);
    expect(dispatched.at(-1)?.expectedRevision).toBe(2);
    expect(history.canRedo(command.projectId)).toBe(true);
    expect((await history.redo(command.projectId)).success).toBe(true);
    expect(dispatched.at(-1)?.expectedRevision).toBe(3);
    expect(history.canUndo(command.projectId)).toBe(true);
  });
});

describe("storage health and failure reporting", () => {
  it("reports unavailable quota and frees derived cache only when storage is low", async () => {
    expect(assessStorageHealth({ usage: null, quota: null, percent: null }).level).toBe("unknown");
    let cleared = 0;
    const result = await freeDerivedCacheIfLow({
      getStorageUsage: async () => cleared ? { usage: 50, quota: 100, percent: 50 } : { usage: 90, quota: 100, percent: 90 },
      clearDerivedCache: async (bytes) => { cleared = bytes ?? 0; return cleared; },
    });
    expect(result.freedBytes).toBe(15);
    expect(result.health.level).toBe("healthy");
  });

  it("surfaces inaccessible storage and quota failures as actionable errors", async () => {
    const brokenFactory = { open: () => { throw new DOMException("denied", "SecurityError"); } } as unknown as IDBFactory;
    await expect(new IndexedDbStudioStore(brokenFactory).loadProject("x")).rejects.toThrow("denied");
    const fullFactory = { open: () => { throw new DOMException("quota", "QuotaExceededError"); } } as unknown as IDBFactory;
    await expect(new IndexedDbStudioStore(fullFactory).saveProject(project())).rejects.toThrow("Studio storage is full");
  });
});
