import type { PhotoProject } from "../contracts/photo-project";

const DATABASE_NAME = "framecraft-photo";
const DATABASE_VERSION = 1;
const PROJECT_STORE = "projects";

type PhotoProjectRow = {
  projectId: string;
  updatedAt: string;
  document: PhotoProject;
};

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("IndexedDB is unavailable in this browser."));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(PROJECT_STORE)) {
        database.createObjectStore(PROJECT_STORE, { keyPath: "projectId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Photo project storage could not be opened."));
    request.onblocked = () => reject(new Error("Photo project storage is blocked by another tab."));
  });
  return databasePromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Photo project storage request failed."));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("Photo project storage transaction failed."));
  });
}

export class PhotoProjectStore {
  async list(): Promise<PhotoProject[]> {
    const database = await openDatabase();
    const rows = await requestResult<PhotoProjectRow[]>(
      database.transaction(PROJECT_STORE).objectStore(PROJECT_STORE).getAll(),
    );
    return rows
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((row) => row.document);
  }

  async load(projectId: string): Promise<PhotoProject | null> {
    const database = await openDatabase();
    const row = await requestResult<PhotoProjectRow | undefined>(
      database.transaction(PROJECT_STORE).objectStore(PROJECT_STORE).get(projectId),
    );
    return row?.document ?? null;
  }

  async save(project: PhotoProject): Promise<void> {
    const database = await openDatabase();
    const transaction = database.transaction(PROJECT_STORE, "readwrite");
    transaction.objectStore(PROJECT_STORE).put({
      projectId: project.projectId,
      updatedAt: project.updatedAt,
      document: project,
    } satisfies PhotoProjectRow);
    await transactionDone(transaction);
  }

  async remove(projectId: string): Promise<void> {
    const database = await openDatabase();
    const transaction = database.transaction(PROJECT_STORE, "readwrite");
    transaction.objectStore(PROJECT_STORE).delete(projectId);
    await transactionDone(transaction);
  }
}
