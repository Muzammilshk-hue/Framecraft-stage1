import { describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { ProjectSession } from "../src/core/project-session";
import { IndexedDbStudioStore } from "../src/storage/indexed-db";
import type { StudioProjectContract } from "../src/contracts/studio-project";

const SECOND = 1_000_000;

function makeStore() {
  return new IndexedDbStudioStore(new IDBFactory());
}

function fakeProbe(_file: File, kind: "video" | "audio" | "image") {
  return Promise.resolve({
    durationSeconds: kind === "image" ? undefined : 10,
    width: 1280,
    height: 720,
    hasAudio: kind === "video",
  });
}

function file(name: string, type: string): File {
  return new File(["x"], name, { type, lastModified: 1 });
}

function projectOf(session: ProjectSession): StudioProjectContract {
  const project = session.getSnapshot().project;
  expect(project).not.toBeNull();
  return project!;
}

async function createSessionWithProject(store: IndexedDbStudioStore, title = "Untitled edit") {
  const session = new ProjectSession({
    store,
    probe: fakeProbe,
    createPreviewUrl: () => "preview-url",
    revokePreviewUrl: () => undefined,
  });
  await session.createProject(title);
  return session;
}

describe("media bin survives undo/redo (UI layer)", () => {
  it("keeps imported media through 3 edits, 5 undo, 5 redo", async () => {
    const store = makeStore();
    const session = await createSessionWithProject(store, "Media survival test");

    // Import 1 video + 1 photo (mirrors importOne -> commitDirect; not recorded in history)
    const videoFile = file("clip.mp4", "video/mp4");
    const photoFile = file("still.png", "image/png");
    const result = await session.importFiles([videoFile, photoFile]);
    expect(result.length).toBe(2);
    expect(result.every((r) => r.success)).toBe(true);
    const assetIds = result.map((r) => r.assetId!).filter(Boolean);

    // Nothing is undoable yet because import uses commitDirect (not history-recorded)
    expect(session.getSnapshot().canUndo).toBe(false);

    // Snapshot of asset count right after import
    expect(projectOf(session).assets.map((a) => a.id).sort()).toEqual(assetIds.sort());

    // Make 3 undoable edits: add clip, add another clip, trim
    const videoAssetId = assetIds[0];
    await session.addAssetToTimeline(videoAssetId, { startTick: 0 });
    await session.addAssetToTimeline(videoAssetId, { startTick: 10 * SECOND });
    const project = projectOf(session);
    await session.trimClip(project.tracks[0].clips[0].id, "end", 5 * SECOND);

    // Undo until canUndo is false; assert media present after every step
    let steps = 0;
    while (session.getSnapshot().canUndo) {
      await session.undo();
      expect(projectOf(session).assets.map((a) => a.id).sort()).toEqual(assetIds.sort());
      steps += 1;
      if (steps > 10) throw new Error("Undo loop did not terminate");
    }
    expect(steps).toBeGreaterThan(0);

    // Redo to the end; assert media present after every step
    let redoSteps = 0;
    while (session.getSnapshot().canRedo) {
      await session.redo();
      expect(projectOf(session).assets.map((a) => a.id).sort()).toEqual(assetIds.sort());
      redoSteps += 1;
      if (redoSteps > 10) throw new Error("Redo loop did not terminate");
    }
    expect(redoSteps).toBeGreaterThan(0);

    // Final state: media still present
    expect(projectOf(session).assets.map((a) => a.id).sort()).toEqual(assetIds.sort());
  });

  it("reload/hydrate preserves imported media after undo", async () => {
    const store = makeStore();
    const session = await createSessionWithProject(store, "Reload test");

    const videoFile = file("clip.mp4", "video/mp4");
    const photoFile = file("still.png", "image/png");
    const result = await session.importFiles([videoFile, photoFile]);
    expect(result.every((r) => r.success)).toBe(true);
    const assetIds = result.map((r) => r.assetId!).filter(Boolean);

    // Make an undoable edit then flush save to IndexedDB
    await session.addAssetToTimeline(assetIds[0], { startTick: 0 });
    await session.flushSaves();

    // Undo fully
    while (session.getSnapshot().canUndo) {
      await session.undo();
    }
    // Media still present in live session after undo
    expect(projectOf(session).assets.map((a) => a.id).sort()).toEqual(assetIds.sort());

    // Recreate session over same IndexedDB store (simulates page reload / hydrate)
    const reloaded = new ProjectSession({
      store,
      probe: fakeProbe,
      createPreviewUrl: () => "preview-url",
      revokePreviewUrl: () => undefined,
    });
    await reloaded.openProject(projectOf(session).projectId);
    const reloadedAssets = projectOf(reloaded).assets.map((a) => a.id).sort();
    expect(reloadedAssets).toEqual(assetIds.sort());
  });
});
