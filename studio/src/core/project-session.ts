import type { ActivityEvent } from "../contracts/activity";
import type { MediaAsset, MediaKind, StudioProjectContract, TransformSettings } from "../contracts/studio-project";
import { AssetRegistry, scoreFileAgainstAsset } from "../storage/asset-registry";
import { IndexedDbStudioStore, type ProjectSummary } from "../storage/indexed-db";
import { DebouncedProjectAutosave, loadAndMigrateProject } from "../storage/project-recovery";
import type { CommandExecution, HistoryEntry, HistoryPersistence, ProjectCommand } from "./commands";
import { createStudioId } from "./ids";
import { buildMediaAsset, classifyMediaFile, fingerprintFile, probeMediaFile, type MediaMetadata } from "./media-import";
import { ProjectCommandBusImpl } from "./project-command-bus";
import {
  createProjectCommandHandlers,
  MEDIA_ADD,
  MEDIA_REMOVE,
  MEDIA_RELINK,
  TIMELINE_APPLY,
  TRACK_UPDATE,
  type MediaLocation,
  type TimelineApplyPayload,
  type TrackUpdatePayload,
} from "./project-command-handlers";
import { createEmptyProject, ensureDefaultTracks } from "./project-factory";
import { PersistentProjectHistory } from "./project-history";
import {
  planAddClip,
  planDeleteClips,
  planDuplicateClips,
  planMergeClips,
  planMoveClips,
  planMoveTrack,
  planReorderClip,
  planSetClipAudio,
  planSetClipSpeed,
  planSplitClip,
  planTrackFlag,
  planTrimClip,
  planUpdateClipTransform,
  type PlannerContext,
  type PlanOutcome,
  type TimelinePlan,
  type TrackPlan,
} from "./timeline-edits";
import { defaultTrackFor, trackEndTick, frameAt } from "./timeline-queries";

const SAVE_DELAY_MS = 500;
const MAX_ACTIVITY_EVENTS = 50;

export type SaveState = { status: "idle" | "pending" | "saved" | "error"; message: string | null };
export type ActionResult =
  | { success: true; message?: string; clampedTick?: number }
  | { success: false; message: string; needsConfirmation?: boolean; reasons?: string[] };
export type ImportOutcome = { name: string; success: boolean; message: string; assetId?: string };
export type MediaProbe = (file: File, kind: MediaKind) => Promise<MediaMetadata>;
export type SessionSnapshot = {
  project: StudioProjectContract | null;
  projects: ProjectSummary[];
  canUndo: boolean;
  canRedo: boolean;
  missingAssetIds: readonly string[];
  previewUrls: Readonly<Record<string, string>>;
  activity: readonly ActivityEvent[];
  save: SaveState;
  notice: string | null;
};
export type SessionDependencies = {
  store?: IndexedDbStudioStore;
  probe?: MediaProbe;
  createPreviewUrl?: (file: File) => string;
  revokePreviewUrl?: (url: string) => void;
  now?: () => string;
};

const ok = (message?: string): ActionResult => ({ success: true, message });
const fail = (message: string): ActionResult => ({ success: false, message });

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected error.";
}

function firstDifference(next: HistoryEntry[], previous: HistoryEntry[]): number {
  let index = 0;
  while (index < next.length && index < previous.length && next[index] === previous[index]) index += 1;
  return index;
}

/** History is persisted with the project snapshot (see saveProjectState), so per-entry writes are no-ops here. */
class SessionHistoryPersistence implements HistoryPersistence {
  constructor(private readonly store: IndexedDbStudioStore) {}

  load(projectId: string): Promise<HistoryEntry[]> {
    return this.store.load(projectId);
  }

  getHistoryCursor(projectId: string): Promise<number> {
    return this.store.getHistoryCursor(projectId);
  }

  async append(): Promise<void> {}

  async truncateRedo(): Promise<void> {}

  async setCursor(): Promise<void> {}
}

/** Owns the open project: serializes user actions, applies commands, records undo history, and autosaves snapshots. */
export class ProjectSession {
  private readonly store: IndexedDbStudioStore;
  private readonly registry: AssetRegistry;
  private readonly bus = new ProjectCommandBusImpl();
  private readonly autosave: DebouncedProjectAutosave;
  private readonly probe: MediaProbe;
  private readonly createPreviewUrl: (file: File) => string;
  private readonly revokePreviewUrl: (url: string) => void;
  private readonly now: () => string;
  private readonly listeners = new Set<() => void>();
  private history: PersistentProjectHistory | null = null;
  private persistedEntries: HistoryEntry[] = [];
  private queue: Promise<void> = Promise.resolve();
  private missingAssetIds: string[] = [];
  private previewUrls = new Map<string, string>();
  private projects: ProjectSummary[] = [];
  private activity: ActivityEvent[] = [];
  private save: SaveState = { status: "idle", message: null };
  private notice: string | null = null;
  private snapshot: SessionSnapshot;

  constructor(dependencies: SessionDependencies = {}) {
    this.store = dependencies.store ?? new IndexedDbStudioStore();
    this.registry = new AssetRegistry(this.store);
    this.probe = dependencies.probe ?? probeMediaFile;
    this.createPreviewUrl = dependencies.createPreviewUrl ?? ((file) => URL.createObjectURL(file));
    this.revokePreviewUrl = dependencies.revokePreviewUrl ?? ((url) => URL.revokeObjectURL(url));
    this.now = dependencies.now ?? (() => new Date().toISOString());
    for (const handler of createProjectCommandHandlers()) this.bus.register(handler);
    this.autosave = new DebouncedProjectAutosave(
      {
        saveProject: (document) => this.persistProjectState(document),
        saveCheckpoint: async (document) => {
          await this.store.saveCheckpoint(document);
          this.setSave({ status: "saved", message: "All changes saved on this device." });
        },
      },
      SAVE_DELAY_MS,
      (error) => this.setSave({ status: "error", message: `Not saved: ${describeError(error)}` }),
    );
    this.snapshot = this.buildSnapshot();
    void this.refreshProjects();
  }

  getSnapshot = (): SessionSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  refreshProjects(): Promise<void> {
    return this.store.listProjects().then(
      (projects) => {
        this.projects = projects;
        this.publish();
      },
      (error: unknown) => this.setNotice(describeError(error)),
    );
  }

  createProject(title: string): Promise<ActionResult> {
    return this.run(async () => {
      await this.activate(createEmptyProject({ projectId: createStudioId("project"), title, now: this.now() }), true);
      await this.refreshProjects();
      return ok("Project created.");
    });
  }

  openProject(projectId: string): Promise<ActionResult> {
    return this.run(async () => {
      const loaded = await loadAndMigrateProject(projectId, this.store);
      if (!loaded.success) return fail(loaded.message);
      await this.activate(ensureDefaultTracks(loaded.project), false);
      await this.refreshProjects();
      return ok(loaded.migrated ? "Migrated from schema v1. Relink the original media to keep editing." : "Project opened.");
    });
  }

  importFiles(files: File[], options: { dedupe?: boolean } = {}): Promise<ImportOutcome[]> {
    return this.enqueue(async () => {
      const outcomes: ImportOutcome[] = [];
      for (const file of files) outcomes.push(await this.importOne(file, options.dedupe === true));
      return outcomes;
    });
  }

  /**
   * Opens the project that belongs to an external (parent app) project ID, or creates it with that ID.
   * This keeps the iframe editor attached to the same saved project across reloads and reopen actions.
   */
  openOrCreateProject(projectId: string, title: string): Promise<ActionResult> {
    return this.run(async () => {
      const current = this.bus.current();
      if (current?.projectId === projectId) return ok("Project already open.");
      const loaded = await loadAndMigrateProject(projectId, this.store);
      if (loaded.success) {
        await this.activate(ensureDefaultTracks(loaded.project), false);
        await this.refreshProjects();
        return ok(loaded.migrated ? "Migrated from schema v1. Relink the original media to keep editing." : "Project reopened.");
      }
      if (loaded.code !== "NOT_FOUND") return fail(loaded.message);
      await this.activate(createEmptyProject({ projectId, title, now: this.now() }), true);
      await this.refreshProjects();
      return ok("Project created.");
    });
  }

  addAssetToTimeline(assetId: string, placement: { trackId?: string; startTick?: number } = {}): Promise<ActionResult> {
    return this.run(async () => {
      const context = this.plannerContext();
      const asset = context.project.assets.find(({ id }) => id === assetId);
      if (!asset) return fail("Media item not found.");
      const track = placement.trackId
        ? context.project.tracks.find(({ id }) => id === placement.trackId)
        : defaultTrackFor(context.project, asset.kind);
      if (!track) return fail(`No unlocked track accepts ${asset.kind} media.`);
      return this.commitTimelinePlan(planAddClip(context, { assetId, trackId: track.id, startTick: placement.startTick ?? trackEndTick(track) }));
    });
  }

  removeAsset(assetId: string): Promise<ActionResult> {
    return this.run(async () => {
      const asset = this.requireProject().assets.find(({ id }) => id === assetId);
      if (!asset) return fail("Media item not found.");
      return this.commitUndoable(this.command(MEDIA_REMOVE, { asset }));
    });
  }

  relinkAsset(assetId: string, file: File, options: { force: boolean }): Promise<ActionResult> {
    return this.run(async () => {
      const project = this.requireProject();
      const asset = project.assets.find(({ id }) => id === assetId);
      if (!asset) return fail("Media item not found.");
      if (classifyMediaFile(file) !== asset.kind) return fail(`Choose a ${asset.kind} file for ${asset.name}.`);
      const match = scoreFileAgainstAsset(asset, file);
      if (!match.matched && !options.force) {
        return {
          success: false,
          message: "This file does not match the original filename and size. Relink only if it is the same media.",
          needsConfirmation: true,
          reasons: match.reasons,
        };
      }
      await this.registry.saveFileReference(project.projectId, asset.id, file);
      const localRef: MediaAsset["localRef"] = { storage: "browser-file", key: `asset:${asset.id}`, permissionRequired: false };
      const before: MediaLocation = { localRef: asset.localRef, sourceFingerprint: asset.sourceFingerprint };
      const after: MediaLocation = { localRef, sourceFingerprint: fingerprintFile(file) };
      const result = await this.commitDirect(this.command(MEDIA_RELINK, { assetId, before, after, matched: match.matched, reasons: match.reasons }));
      if (result.success) {
        this.missingAssetIds = this.missingAssetIds.filter((id) => id !== assetId);
        this.publish();
      }
      return result;
    });
  }

  moveClips(clipIds: string[], deltaTick: number, targetTrackId?: string): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planMoveClips(this.plannerContext(), { clipIds, deltaTick, targetTrackId })));
  }

  trimClip(clipId: string, edge: "start" | "end", targetTick: number): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planTrimClip(this.plannerContext(), { clipId, edge, targetTick })));
  }

  setClipSpeed(clipId: string, speed: number, ripple = false): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planSetClipSpeed(this.plannerContext(), { clipId, speed, ripple })));
  }

  setClipTransform(clipId: string, transform: Partial<TransformSettings>): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planUpdateClipTransform(this.plannerContext(), { clipId, transform })));
  }

  setClipAudio(clipId: string, gain: number): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planSetClipAudio(this.plannerContext(), { clipId, gain })));
  }

  splitClip(clipId: string, atTick: number): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planSplitClip(this.plannerContext(), { clipId, atTick })));
  }

  mergeClips(clipIds: string[]): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planMergeClips(this.plannerContext(), { clipIds })));
  }

  duplicateClips(clipIds: string[]): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planDuplicateClips(this.plannerContext(), { clipIds })));
  }

  deleteClips(clipIds: string[]): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planDeleteClips(this.plannerContext(), { clipIds })));
  }

  reorderClip(clipId: string, toIndex: number): Promise<ActionResult> {
    return this.run(() => this.commitTimelinePlan(planReorderClip(this.plannerContext(), { clipId, toIndex })));
  }

  setTrackFlag(trackId: string, flag: "muted" | "locked", value: boolean): Promise<ActionResult> {
    return this.run(() => this.commitTrackPlan(planTrackFlag(this.plannerContext(), { trackId, flag, value })));
  }

  moveTrack(trackId: string, direction: -1 | 1): Promise<ActionResult> {
    return this.run(() => this.commitTrackPlan(planMoveTrack(this.plannerContext(), { trackId, direction })));
  }

  undo(): Promise<ActionResult> {
    return this.run(async () => this.applyHistoryStep(await this.requireHistory().undo(this.requireProject().projectId), "Undid the last edit."));
  }

  redo(): Promise<ActionResult> {
    return this.run(async () => this.applyHistoryStep(await this.requireHistory().redo(this.requireProject().projectId), "Redid the edit."));
  }

  /** Loads the preview object URL for an asset. Called from user actions (seek, edit), never from render. */
  async ensurePreview(assetId: string): Promise<void> {
    const projectId = this.bus.current()?.projectId;
    if (!projectId || this.previewUrls.has(assetId)) return;
    try {
      const resolved = await this.registry.resolve(projectId, assetId);
      if (!resolved || this.previewUrls.has(assetId) || this.bus.current()?.projectId !== projectId) return;
      const file = resolved instanceof File ? resolved : await resolved.getFile();
      if (this.previewUrls.has(assetId) || this.bus.current()?.projectId !== projectId) return;
      this.previewUrls.set(assetId, this.createPreviewUrl(file));
      this.publish();
    } catch (error) {
      this.setNotice(`Preview unavailable: ${describeError(error)}`);
    }
  }

  async ensureFramePreview(tick: number): Promise<void> {
    const project = this.bus.current();
    const frame = project ? frameAt(project, tick) : null;
    if (frame) await this.ensurePreview(frame.asset.id);
  }

  resolveAssetFile(assetId: string): Promise<File | null> {
    const projectId = this.bus.current()?.projectId;
    if (!projectId) return Promise.resolve(null);
    return this.registry.resolve(projectId, assetId).then(async (resolved) => {
      if (!resolved) return null;
      return resolved instanceof File ? resolved : resolved.getFile();
    });
  }

  clearNotice(): void {
    this.setNotice(null);
  }

  async flushSaves(): Promise<void> {
    await this.autosave.flush();
  }

  async dispose(): Promise<void> {
    await this.autosave.dispose();
    this.releasePreviews();
  }

  private async importOne(file: File, dedupe = false): Promise<ImportOutcome> {
    const kind = classifyMediaFile(file);
    if (!kind) return { name: file.name, success: false, message: "Unsupported format. Choose a video, audio, or image file." };
    try {
      const project = this.requireProject();
      if (dedupe) {
        const fingerprint = fingerprintFile(file);
        const existing = project.assets.find((asset) => asset.sourceFingerprint === fingerprint);
        if (existing) {
          // The parent re-sent the source file, so refresh the stored reference while avoiding a duplicate asset.
          await this.registry.saveFileReference(project.projectId, existing.id, file);
          return { name: file.name, success: true, message: "Already in this project.", assetId: existing.id };
        }
      }
      const metadata = await this.probe(file, kind);
      const asset = buildMediaAsset({ id: createStudioId("asset"), file, kind, metadata });
      await this.registry.saveFileReference(project.projectId, asset.id, file);
      const result = await this.commitUndoable(this.command(MEDIA_ADD, { asset }));
      return {
        name: file.name,
        success: result.success,
        message: result.success ? "Added to the media bin." : result.message,
        ...(result.success ? { assetId: asset.id } : {}),
      };
    } catch (error) {
      return { name: file.name, success: false, message: describeError(error) };
    }
  }

  private async activate(project: StudioProjectContract, isNew: boolean): Promise<void> {
    await this.autosave.flush();
    this.releasePreviews();
    const history = new PersistentProjectHistory(
      new SessionHistoryPersistence(this.store),
      (command) => this.bus.dispatch(command, { recordActivity: false }),
      () => this.bus.current()?.revision ?? 0,
    );
    await history.load(project.projectId);
    if (isNew) await this.store.saveProject(project);
    this.history = history;
    this.persistedEntries = [...history.getState(project.projectId).entries];
    this.bus.load(project);
    this.activity = [];
    this.missingAssetIds = await this.findMissingAssets(project);
    this.notice = null;
    this.save = { status: "saved", message: "Project loaded from this device." };
    this.publish();
  }

  private async findMissingAssets(project: StudioProjectContract): Promise<string[]> {
    const missing: string[] = [];
    for (const asset of project.assets) {
      const reference = await this.store.loadAssetReference(project.projectId, asset.id);
      if (!reference?.file && !reference?.handle) missing.push(asset.id);
    }
    return missing;
  }

  private async persistProjectState(document: StudioProjectContract): Promise<void> {
    const history = this.history;
    if (!history) return;
    const state = history.getState(document.projectId);
    await this.store.saveProjectState(document, {
      entries: state.entries,
      cursor: state.cursor,
      changedFrom: firstDifference(state.entries, this.persistedEntries),
      previousLength: this.persistedEntries.length,
    });
    this.persistedEntries = [...state.entries];
  }

  private applyHistoryStep(execution: CommandExecution, message: string): ActionResult {
    if (!execution.success) return fail(execution.error.message);
    this.recordActivity(execution.result.events);
    this.afterChange();
    return ok(message);
  }

  private recordActivity(events: readonly ActivityEvent[]): void {
    if (events.length === 0) return;
    this.activity = [...[...events].reverse(), ...this.activity].slice(0, MAX_ACTIVITY_EVENTS);
  }

  private async commitTimelinePlan(outcome: PlanOutcome<TimelinePlan>): Promise<ActionResult> {
    if (!outcome.success) return fail(outcome.message);
    const { operation, changes, drafts } = outcome.plan;
    const payload: TimelineApplyPayload = { operation, changes, drafts };
    const result = await this.commitUndoable(this.command(TIMELINE_APPLY, payload));
    return result.success && outcome.clampedTick !== undefined ? { ...result, clampedTick: outcome.clampedTick } : result;
  }

  private async commitTrackPlan(outcome: PlanOutcome<TrackPlan>): Promise<ActionResult> {
    if (!outcome.success) return fail(outcome.message);
    const payload: TrackUpdatePayload = { operation: outcome.plan.operation, changes: outcome.plan.changes, drafts: outcome.plan.drafts };
    return this.commitUndoable(this.command(TRACK_UPDATE, payload));
  }

  private async commitUndoable(command: ProjectCommand): Promise<ActionResult> {
    const execution = await this.bus.dispatch(command, { recordActivity: true });
    if (!execution.success) return fail(execution.error.message);
    await this.requireHistory().record(command, execution);
    this.recordActivity(execution.result.events);
    this.afterChange();
    return ok();
  }

  private async commitDirect(command: ProjectCommand): Promise<ActionResult> {
    const execution = await this.bus.dispatch(command, { recordActivity: true });
    if (!execution.success) return fail(execution.error.message);
    this.recordActivity(execution.result.events);
    this.afterChange();
    return ok();
  }

  private afterChange(): void {
    const project = this.bus.current();
    if (!project) return;
    this.save = { status: "pending", message: "Unsaved changes on this device." };
    this.autosave.schedule(project);
    this.publish();
  }

  private plannerContext(): PlannerContext {
    return { project: this.requireProject(), newId: () => createStudioId("clip") };
  }

  private command<TPayload>(type: string, payload: TPayload): ProjectCommand<TPayload> {
    const project = this.requireProject();
    return {
      commandSchemaVersion: 1,
      commandId: createStudioId("cmd"),
      projectId: project.projectId,
      expectedRevision: project.revision,
      type,
      payload,
      createdAt: this.now(),
    };
  }

  private requireProject(): StudioProjectContract {
    const project = this.bus.current();
    if (!project) throw new Error("Open or create a project first.");
    return project;
  }

  private requireHistory(): PersistentProjectHistory {
    if (!this.history) throw new Error("Open or create a project first.");
    return this.history;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  private run(task: () => Promise<ActionResult>): Promise<ActionResult> {
    return this.enqueue(async () => {
      try {
        return await task();
      } catch (error) {
        return fail(describeError(error));
      }
    });
  }

  private releasePreviews(): void {
    for (const url of this.previewUrls.values()) this.revokePreviewUrl(url);
    this.previewUrls.clear();
  }

  private setSave(save: SaveState): void {
    this.save = save;
    this.publish();
  }

  private setNotice(notice: string | null): void {
    this.notice = notice;
    this.publish();
  }

  private buildSnapshot(): SessionSnapshot {
    const project = this.bus.current();
    const projectId = project?.projectId ?? null;
    return {
      project,
      projects: this.projects,
      canUndo: projectId !== null && this.history !== null && this.history.canUndo(projectId),
      canRedo: projectId !== null && this.history !== null && this.history.canRedo(projectId),
      missingAssetIds: this.missingAssetIds,
      previewUrls: Object.fromEntries(this.previewUrls),
      activity: this.activity,
      save: this.save,
      notice: this.notice,
    };
  }

  private publish(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) listener();
  }
}
