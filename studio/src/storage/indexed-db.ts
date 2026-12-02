import type { StudioProjectContract } from "../contracts/studio-project";
import type { HistoryEntry, HistoryPersistence } from "../core/commands";

const DATABASE_NAME = "framecraft-studio";
const DATABASE_VERSION = 1;
type ProjectRow = { projectId: string; document: StudioProjectContract; savedAt: string };
type AssetRow = { projectId: string; assetId: string; reference: LocalAssetReference };
type CheckpointRow = { id: string; projectId: string; revision: number; createdAt: string; document: StudioProjectContract };
type CacheRow = { key: string; bytes: number; createdAt: string; value?: unknown };
export type LocalAssetReference = { file?: File; handle?: FileSystemFileHandle; permissionRequired?: boolean };
export type StorageUsage = { usage: number | null; quota: number | null; percent: number | null };
export type ProjectSummary = { projectId: string; title: string; updatedAt: string; schemaVersion: number };
export type HistorySnapshotWrite = { entries: HistoryEntry[]; cursor: number; changedFrom: number; previousLength: number };

let databasePromise: Promise<IDBDatabase> | null = null;
let lastCacheTimestamp = 0;

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
  });
}

function storageError(error: unknown): Error {
  if (error instanceof DOMException && error.name === "QuotaExceededError") return new Error("Studio storage is full. Remove derived previews or free browser storage, then retry.");
  return error instanceof Error ? error : new Error("Studio could not access browser storage.");
}

export function openStudioDatabase(factory?: IDBFactory): Promise<IDBDatabase> {
  const activeFactory = factory ?? globalThis.indexedDB;
  if (!activeFactory) return Promise.reject(new Error("IndexedDB is unavailable in this browser context."));
  const isDefaultFactory = typeof indexedDB !== "undefined" && activeFactory === indexedDB;
  if (isDefaultFactory && databasePromise) return databasePromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try { request = activeFactory.open(DATABASE_NAME, DATABASE_VERSION); }
    catch (error) { reject(storageError(error)); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("projects")) db.createObjectStore("projects", { keyPath: "projectId" });
      if (!db.objectStoreNames.contains("assets")) {
        const assets = db.createObjectStore("assets", { keyPath: ["projectId", "assetId"] });
        assets.createIndex("by-project", "projectId", { unique: false });
      }
      if (!db.objectStoreNames.contains("history")) {
        const history = db.createObjectStore("history", { keyPath: ["projectId", "index"] });
        history.createIndex("by-project", "projectId", { unique: false });
      }
      if (!db.objectStoreNames.contains("history-cursors")) db.createObjectStore("history-cursors", { keyPath: "projectId" });
      if (!db.objectStoreNames.contains("checkpoints")) {
        const checkpoints = db.createObjectStore("checkpoints", { keyPath: "id" });
        checkpoints.createIndex("by-project", "projectId", { unique: false });
      }
      if (!db.objectStoreNames.contains("derived-cache")) db.createObjectStore("derived-cache", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(storageError(request.error));
    request.onblocked = () => reject(new Error("Studio storage upgrade is blocked by another open tab."));
  });
  if (isDefaultFactory) databasePromise = opening;
  return opening;
}

export function resetStudioDatabaseConnection(): void { databasePromise = null; }

export class IndexedDbStudioStore implements HistoryPersistence {
  constructor(private readonly dbFactory?: IDBFactory) {}

  async saveProject(document: StudioProjectContract): Promise<void> {
    try {
      const db = await openStudioDatabase(this.dbFactory);
      const transaction = db.transaction(["projects", "assets"], "readwrite");
      transaction.objectStore("projects").put({ projectId: document.projectId, document, savedAt: new Date().toISOString() } satisfies ProjectRow);
      const assets = transaction.objectStore("assets");
      const existing = await requestResult(assets.index("by-project").getAllKeys(IDBKeyRange.only(document.projectId)));
      const retained = new Set(document.assets.map(({ id }) => id));
      for (const key of existing) {
        const assetId = Array.isArray(key) ? String(key[1]) : "";
        if (!retained.has(assetId)) assets.delete(key);
      }
      for (const asset of document.assets) {
        const previous = await requestResult<AssetRow | undefined>(assets.get([document.projectId, asset.id]));
        assets.put({ projectId: document.projectId, assetId: asset.id, reference: previous?.reference ?? { permissionRequired: asset.localRef.permissionRequired } } satisfies AssetRow);
      }
      await transactionDone(transaction);
    } catch (error) { throw storageError(error); }
  }

  async loadProject(projectId: string): Promise<StudioProjectContract | null> {
    try {
      const db = await openStudioDatabase(this.dbFactory);
      const row = await requestResult<ProjectRow | undefined>(db.transaction("projects").objectStore("projects").get(projectId));
      return row?.document ?? null;
    } catch (error) { throw storageError(error); }
  }

  /** Writes the project document and its history delta in one transaction so undo state never diverges from the saved project. */
  async saveProjectState(document: StudioProjectContract, history: HistorySnapshotWrite): Promise<void> {
    try {
      const db = await openStudioDatabase(this.dbFactory);
      const transaction = db.transaction(["projects", "history", "history-cursors"], "readwrite");
      transaction.objectStore("projects").put({ projectId: document.projectId, document, savedAt: new Date().toISOString() } satisfies ProjectRow);
      const historyStore = transaction.objectStore("history");
      history.entries.forEach((entry, index) => {
        if (index >= history.changedFrom) historyStore.put({ projectId: document.projectId, index, entry });
      });
      for (let index = history.entries.length; index < history.previousLength; index += 1) {
        historyStore.delete([document.projectId, index]);
      }
      transaction.objectStore("history-cursors").put({ projectId: document.projectId, cursor: history.cursor });
      await transactionDone(transaction);
    } catch (error) { throw storageError(error); }
  }

  async listProjects(): Promise<ProjectSummary[]> {
    try {
      const db = await openStudioDatabase(this.dbFactory);
      const rows = await requestResult<ProjectRow[]>(db.transaction("projects").objectStore("projects").getAll());
      return rows
        .map(({ projectId, document, savedAt }) => {
          const raw = document as { title?: unknown; updatedAt?: unknown; schemaVersion?: unknown };
          return {
            projectId,
            title: typeof raw.title === "string" && raw.title ? raw.title : "Untitled edit",
            updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : savedAt,
            schemaVersion: typeof raw.schemaVersion === "number" ? raw.schemaVersion : 1,
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) { throw storageError(error); }
  }

  async saveAssetReference(projectId: string, assetId: string, reference: LocalAssetReference): Promise<void> {
    try {
      const db = await openStudioDatabase(this.dbFactory);
      await requestResult(db.transaction("assets", "readwrite").objectStore("assets").put({ projectId, assetId, reference } satisfies AssetRow));
    } catch (error) { throw storageError(error); }
  }

  async loadAssetReference(projectId: string, assetId: string): Promise<LocalAssetReference | null> {
    try {
      const db = await openStudioDatabase(this.dbFactory);
      const row = await requestResult<AssetRow | undefined>(db.transaction("assets").objectStore("assets").get([projectId, assetId]));
      return row?.reference ?? null;
    } catch (error) { throw storageError(error); }
  }

  async saveCheckpoint(document: StudioProjectContract, limit = 5): Promise<void> {
    try {
      const db = await openStudioDatabase(this.dbFactory);
      const transaction = db.transaction("checkpoints", "readwrite");
      const store = transaction.objectStore("checkpoints");
      const existing = await requestResult<CheckpointRow[]>(store.index("by-project").getAll(document.projectId));
      const createdAt = new Date().toISOString();
      store.put({ id: `${document.projectId}:${createdAt}:${document.revision}`, projectId: document.projectId, revision: document.revision, createdAt, document } satisfies CheckpointRow);
      existing.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(Math.max(0, limit - 1)).forEach(({ id }) => store.delete(id));
      await transactionDone(transaction);
    } catch (error) { throw storageError(error); }
  }

  async listCheckpoints(projectId: string): Promise<Array<Pick<CheckpointRow, "id" | "revision" | "createdAt">>> {
    const db = await openStudioDatabase(this.dbFactory);
    const rows = await requestResult<CheckpointRow[]>(db.transaction("checkpoints").objectStore("checkpoints").index("by-project").getAll(projectId));
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ id, revision, createdAt }) => ({ id, revision, createdAt }));
  }

  async restoreCheckpoint(checkpointId: string): Promise<StudioProjectContract | null> {
    const db = await openStudioDatabase(this.dbFactory);
    const row = await requestResult<CheckpointRow | undefined>(db.transaction("checkpoints").objectStore("checkpoints").get(checkpointId));
    return row?.document ?? null;
  }

  async load(projectId: string): Promise<HistoryEntry[]> {
    const db = await openStudioDatabase(this.dbFactory);
    const rows = await requestResult<Array<{ projectId: string; index: number; entry: HistoryEntry }>>(db.transaction("history").objectStore("history").index("by-project").getAll(projectId));
    return rows.sort((a, b) => a.index - b.index).map(({ entry }) => entry);
  }

  async append(projectId: string, entry: HistoryEntry): Promise<void> {
    const db = await openStudioDatabase(this.dbFactory);
    const transaction = db.transaction(["history", "history-cursors"], "readwrite");
    const history = transaction.objectStore("history");
    const cursorRow = await requestResult<{ projectId: string; cursor: number } | undefined>(transaction.objectStore("history-cursors").get(projectId));
    const current = await requestResult<Array<{ projectId: string; index: number }>>(history.index("by-project").getAll(projectId));
    current.filter(({ index }) => index >= (cursorRow?.cursor ?? current.length)).forEach(({ projectId: id, index }) => history.delete([id, index]));
    const index = cursorRow?.cursor ?? current.length;
    history.put({ projectId, index, entry });
    transaction.objectStore("history-cursors").put({ projectId, cursor: index + 1 });
    await transactionDone(transaction);
  }

  async truncateRedo(projectId: string, cursor: number): Promise<void> {
    const db = await openStudioDatabase(this.dbFactory);
    const transaction = db.transaction("history", "readwrite");
    const store = transaction.objectStore("history");
    const rows = await requestResult<Array<{ projectId: string; index: number }>>(store.index("by-project").getAll(projectId));
    rows.filter(({ index }) => index >= cursor).forEach(({ projectId: id, index }) => store.delete([id, index]));
    await transactionDone(transaction);
  }

  async setCursor(projectId: string, cursor: number): Promise<void> {
    const db = await openStudioDatabase(this.dbFactory);
    await requestResult(db.transaction("history-cursors", "readwrite").objectStore("history-cursors").put({ projectId, cursor }));
  }

  async getHistoryCursor(projectId: string): Promise<number> {
    const db = await openStudioDatabase(this.dbFactory);
    const row = await requestResult<{ projectId: string; cursor: number } | undefined>(db.transaction("history-cursors").objectStore("history-cursors").get(projectId));
    return row?.cursor ?? (await this.load(projectId)).length;
  }

  async putDerivedCache(key: string, value: unknown, bytes: number): Promise<void> {
    if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error("Cache byte size must be a non-negative safe integer.");
    const db = await openStudioDatabase(this.dbFactory);
    lastCacheTimestamp = Math.max(Date.now(), lastCacheTimestamp + 1);
    const createdAt = new Date(lastCacheTimestamp).toISOString();
    await requestResult(db.transaction("derived-cache", "readwrite").objectStore("derived-cache").put({ key, value, bytes, createdAt } satisfies CacheRow));
  }

  async clearDerivedCache(targetBytes = Number.POSITIVE_INFINITY): Promise<number> {
    const db = await openStudioDatabase(this.dbFactory);
    const transaction = db.transaction("derived-cache", "readwrite");
    const store = transaction.objectStore("derived-cache");
    const rows = await requestResult<CacheRow[]>(store.getAll());
    rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    let freed = 0;
    for (const row of rows) {
      if (freed >= targetBytes) break;
      store.delete(row.key);
      freed += row.bytes;
    }
    await transactionDone(transaction);
    return freed;
  }

  async getStorageUsage(): Promise<StorageUsage> {
    if (typeof navigator === "undefined" || !navigator.storage?.estimate) return { usage: null, quota: null, percent: null };
    try {
      const { usage, quota } = await navigator.storage.estimate();
      return { usage: usage ?? null, quota: quota ?? null, percent: usage !== undefined && quota ? usage / quota * 100 : null };
    } catch { return { usage: null, quota: null, percent: null }; }
  }
}
