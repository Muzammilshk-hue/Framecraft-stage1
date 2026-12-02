import { migrateProjectV1 } from "../contracts/migrate-project";
import { validateStudioProject } from "../contracts/studio-project-validation";
import type { StudioProjectContract } from "../contracts/studio-project";
import { IndexedDbStudioStore } from "./indexed-db";

export type ProjectLoadResult = { success: true; project: StudioProjectContract; migrated: boolean; warnings: string[] } | { success: false; code: "NOT_FOUND" | "INVALID_PROJECT" | "UNSUPPORTED_VERSION"; message: string };

export async function loadAndMigrateProject(projectId: string, store = new IndexedDbStudioStore()): Promise<ProjectLoadResult> {
  const raw = await store.loadProject(projectId);
  if (!raw) return { success: false, code: "NOT_FOUND", message: "Project was not found in this browser profile." };
  if ((raw as { schemaVersion?: number }).schemaVersion === 2) {
    const validation = validateStudioProject(raw);
    return validation.success
      ? { success: true, project: validation.data, migrated: false, warnings: [] }
      : { success: false, code: "INVALID_PROJECT", message: `Stored project is invalid: ${validation.issues.map(({ path, message }) => `${path}: ${message}`).join("; ")}` };
  }
  if ((raw as { schemaVersion?: number }).schemaVersion === 1) {
    const migration = migrateProjectV1(raw, { projectId });
    if (!migration.success) return { success: false, code: "INVALID_PROJECT", message: migration.issues.map(({ path, message }) => `${path}: ${message}`).join("; ") };
    await store.saveProject(migration.project);
    await store.saveCheckpoint(migration.project);
    return { success: true, project: migration.project, migrated: true, warnings: migration.warnings };
  }
  return { success: false, code: "UNSUPPORTED_VERSION", message: "This project uses a schema version newer than this Studio build supports; its data was left unchanged." };
}

export class DebouncedProjectAutosave {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private queued: StudioProjectContract | null = null;
  private pending: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(private readonly store: Pick<IndexedDbStudioStore, "saveProject" | "saveCheckpoint">, private readonly delayMs = 500, private readonly onError: (error: unknown) => void = () => undefined) {}

  schedule(project: StudioProjectContract): void {
    if (this.disposed) return;
    this.queued = structuredClone(project);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush().catch(this.onError); }, this.delayMs);
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const project = this.queued;
    if (!project) return;
    this.queued = null;
    const write = this.pending.catch(() => undefined).then(async () => {
      await this.store.saveProject(project);
      await this.store.saveCheckpoint(project);
    });
    this.pending = write;
    try {
      await write;
    } catch (error) {
      // Re-queue the full document so a later flush retries it instead of dropping the edit.
      if (!this.queued && !this.disposed) this.queued = project;
      throw error;
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    await this.flush();
  }
}
