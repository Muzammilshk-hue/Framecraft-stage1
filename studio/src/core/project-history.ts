import type { CommandExecution, HistoryEntry, HistoryPersistence, ProjectCommand, ProjectHistory } from "./commands";

export type HistoryDispatcher = (command: ProjectCommand) => Promise<CommandExecution>;
export type HistoryState = { entries: HistoryEntry[]; cursor: number };

type PersistenceWithCursor = HistoryPersistence & { getHistoryCursor?: (projectId: string) => Promise<number> };

/** Linear undo/redo over persisted command pairs. Undo and redo re-enter the bus at the current revision. */
export class PersistentProjectHistory implements ProjectHistory {
  private readonly entries = new Map<string, HistoryEntry[]>();
  private readonly cursors = new Map<string, number>();
  private readonly loading = new Map<string, Promise<void>>();

  constructor(
    private readonly persistence: PersistenceWithCursor,
    private readonly dispatchCommand: HistoryDispatcher,
    private readonly getRevision: (projectId: string) => number,
  ) {}

  load(projectId: string): Promise<void> {
    let pending = this.loading.get(projectId);
    if (!pending) {
      pending = (async () => {
        const entries = await this.persistence.load(projectId);
        const storedCursor = this.persistence.getHistoryCursor ? await this.persistence.getHistoryCursor(projectId) : entries.length;
        this.entries.set(projectId, entries);
        this.cursors.set(projectId, Math.min(Math.max(storedCursor, 0), entries.length));
      })();
      this.loading.set(projectId, pending);
    }
    return pending;
  }

  getState(projectId: string): HistoryState {
    return { entries: this.entries.get(projectId) ?? [], cursor: this.cursors.get(projectId) ?? 0 };
  }

  canUndo(projectId: string): boolean {
    return (this.cursors.get(projectId) ?? 0) > 0;
  }

  canRedo(projectId: string): boolean {
    return (this.cursors.get(projectId) ?? 0) < (this.entries.get(projectId)?.length ?? 0);
  }

  async record(command: ProjectCommand, execution: CommandExecution): Promise<void> {
    if (!execution.success) return;
    const inverse = execution.result.inverse;
    if (!inverse) return;
    const projectId = command.projectId;
    await this.load(projectId);
    const entries = this.entries.get(projectId) ?? [];
    const cursor = this.cursors.get(projectId) ?? 0;
    await this.persistence.truncateRedo(projectId, cursor);
    await this.persistence.append(projectId, { command, inverse, revisionAfter: execution.result.project.revision });
    entries.splice(cursor);
    entries.push({ command, inverse, revisionAfter: execution.result.project.revision });
    this.entries.set(projectId, entries);
    this.cursors.set(projectId, entries.length);
  }

  async undo(projectId: string): Promise<CommandExecution> {
    await this.load(projectId);
    const cursor = this.cursors.get(projectId) ?? 0;
    if (cursor === 0) return { success: false, error: { code: "NOT_FOUND", message: "There is nothing to undo." } };
    const entry = (this.entries.get(projectId) ?? [])[cursor - 1];
    const execution = await this.dispatchCommand({ ...entry.inverse, expectedRevision: this.getRevision(projectId) });
    if (execution.success) {
      this.cursors.set(projectId, cursor - 1);
      await this.persistence.setCursor(projectId, cursor - 1);
    }
    return execution;
  }

  async redo(projectId: string): Promise<CommandExecution> {
    await this.load(projectId);
    const cursor = this.cursors.get(projectId) ?? 0;
    const entries = this.entries.get(projectId) ?? [];
    if (cursor >= entries.length) return { success: false, error: { code: "NOT_FOUND", message: "There is nothing to redo." } };
    const entry = entries[cursor];
    const execution = await this.dispatchCommand({ ...entry.command, expectedRevision: this.getRevision(projectId) });
    if (execution.success) {
      this.cursors.set(projectId, cursor + 1);
      await this.persistence.setCursor(projectId, cursor + 1);
    }
    return execution;
  }

  async clear(projectId: string): Promise<void> {
    this.entries.set(projectId, []);
    this.cursors.set(projectId, 0);
  }
}
