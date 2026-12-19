import { describe, expect, it } from "vitest";
import { PersistentProjectHistory } from "../src/core/project-history";
import { ProjectCommandBusImpl } from "../src/core/project-command-bus";
import { createProjectCommandHandlers, MEDIA_ADD, TIMELINE_APPLY } from "../src/core/project-command-handlers";
import { planAddClip } from "../src/core/timeline-edits";
import { defaultTrackFor } from "../src/core/timeline-queries";
import type { PlannerContext } from "../src/core/timeline-edits";
import { fixtureProject, videoAsset } from "./support/project-fixtures";
import { commandFor } from "./support/project-fixtures";

/** In-memory stand-in for the IndexedDB history store; a reload is a new history over the same records. */
function memoryPersistence() {
  const entries = new Map<string, any[]>();
  const cursors = new Map<string, number>();
  return {
    async load(projectId: string) {
      return [...(entries.get(projectId) ?? [])];
    },
    async getHistoryCursor(projectId: string) {
      return cursors.get(projectId) ?? (entries.get(projectId)?.length ?? 0);
    },
    async append(projectId: string, entry: any) {
      entries.set(projectId, [...(entries.get(projectId) ?? []), entry]);
    },
    async truncateRedo(projectId: string, cursor: number) {
      entries.set(projectId, (entries.get(projectId) ?? []).slice(0, cursor));
    },
    async setCursor(projectId: string, cursor: number) {
      cursors.set(projectId, cursor);
    },
  };
}

function assetIds(project: { assets: { id: string }[] }) {
  return project.assets.map((a) => a.id);
}

describe("imported media survives undo/redo", () => {
  it("import via commitDirect is not recorded; media survives 5 undo and 5 redo", async () => {
    const persistence = memoryPersistence();
    const bus = new ProjectCommandBusImpl();
    for (const h of createProjectCommandHandlers()) bus.register(h);
    const project = fixtureProject();
    bus.load(project);
    const history = new PersistentProjectHistory(
      persistence,
      (cmd) => bus.dispatch(cmd, { recordActivity: false }),
      () => bus.current()?.revision ?? 0,
    );
    await history.load(project.projectId);

    const imported = { ...videoAsset, id: "asset-imported", name: "imported.mp4", localRef: { ...videoAsset.localRef, key: "asset:asset-imported" } };

    // 1. Import media via the commitDirect-like path: bus.dispatch WITHOUT history.record.
    //    This mirrors project-session.ts importOne -> commitDirect (line 423).
    const importCmd = commandFor(bus.current()!, MEDIA_ADD, { asset: imported });
    const importRes = await bus.dispatch(importCmd);
    expect(importRes.success).toBe(true);
    // commitDirect does not record MEDIA_ADD, so nothing is undoable yet.
    expect(history.canUndo(project.projectId)).toBe(false);
    expect(assetIds(bus.current()!)).toContain("asset-imported");

    // 2. Make 3 undoable timeline edits (commitUndoable-like: dispatch + history.record).
    //    These mirror commitTimelinePlan -> commitUndoable (project-session.ts lines 490-494, 504-511).
    const track = defaultTrackFor(bus.current()!, "video")!;
    let clipIndex = 0;
    for (let i = 0; i < 3; i++) {
      const ctx: PlannerContext = { project: bus.current()!, newId: () => `clip-${clipIndex++}` };
      const outcome = planAddClip(ctx, { assetId: "asset-video", trackId: track.id, startTick: i * 20 * 1_000_000 });
      if (!outcome.success) throw new Error("planAddClip failed: " + outcome.message);
      const { operation, changes, drafts } = outcome.plan;
      const cmd = commandFor(bus.current()!, TIMELINE_APPLY, { operation, changes, drafts });
      const exec = await bus.dispatch(cmd);
      expect(exec.success).toBe(true);
      await history.record(cmd, exec);
      expect(assetIds(bus.current()!)).toContain("asset-imported");
    }

    // 3. Undo 5x; assert the imported media is present after every step.
    for (let i = 0; i < 5; i++) {
      await history.undo(project.projectId);
      expect(assetIds(bus.current()!)).toContain("asset-imported");
    }

    // 4. Redo 5x; assert the imported media is present after every step.
    for (let i = 0; i < 5; i++) {
      await history.redo(project.projectId);
      expect(assetIds(bus.current()!)).toContain("asset-imported");
    }

    expect(assetIds(bus.current()!)).toContain("asset-imported");
  });

  it("control: if MEDIA_ADD WERE recorded, undo removes it (the danger commitDirect avoids)", async () => {
    const persistence = memoryPersistence();
    const bus = new ProjectCommandBusImpl();
    for (const h of createProjectCommandHandlers()) bus.register(h);
    const project = fixtureProject();
    bus.load(project);
    const history = new PersistentProjectHistory(
      persistence,
      (cmd) => bus.dispatch(cmd, { recordActivity: false }),
      () => bus.current()?.revision ?? 0,
    );
    await history.load(project.projectId);

    const imported = { ...videoAsset, id: "asset-imported", name: "imported.mp4", localRef: { ...videoAsset.localRef, key: "asset:asset-imported" } };

    // Record MEDIA_ADD in history (the commitUndoable path that importOne deliberately avoids).
    const importCmd = commandFor(bus.current()!, MEDIA_ADD, { asset: imported });
    const importRes = await bus.dispatch(importCmd);
    expect(importRes.success).toBe(true);
    await history.record(importCmd, importRes);
    expect(history.canUndo(project.projectId)).toBe(true);
    expect(assetIds(bus.current()!)).toContain("asset-imported");

    const undone = await history.undo(project.projectId);
    expect(undone.success).toBe(true);
    expect(assetIds(bus.current()!)).not.toContain("asset-imported");
  });
});
