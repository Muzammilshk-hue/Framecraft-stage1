import type { BrowserCapabilities } from "./capabilities";
import { assessStorageHealth } from "../storage/storage-policy";
import type { IndexedDbStudioStore, StorageUsage } from "../storage/indexed-db";

export type RuntimeDiagnostic = { id: string; label: string; available: boolean | null; detail: string };

export function getRuntimeDiagnostics(capabilities: BrowserCapabilities): RuntimeDiagnostic[] {
  return [
    { id: "secure-context", label: "Secure context", available: capabilities.secureContext, detail: capabilities.secureContext ? "Browser APIs are available in a secure context." : "Some local media and export APIs require HTTPS or localhost." },
    { id: "indexeddb", label: "Project storage", available: capabilities.indexedDb ?? null, detail: capabilities.indexedDb ? "IndexedDB is available for local projects and recovery." : "IndexedDB is unavailable; local project persistence cannot be guaranteed." },
    { id: "storage-estimate", label: "Storage quota", available: capabilities.storageEstimate ?? null, detail: capabilities.storageEstimate ? "The browser can report approximate storage usage." : "The browser does not expose storage quota estimates." },
    { id: "file-handles", label: "Persistent file handles", available: capabilities.fileSystemAccess ?? null, detail: capabilities.fileSystemAccess ? "File System Access is available; permission may need to be renewed." : "Use local file selection and relink media after reopening." },
    { id: "webcodecs", label: "WebCodecs", available: capabilities.webCodecs, detail: capabilities.webCodecs ? "Video encode/decode APIs were detected; codec support still depends on the source and device." : "WebCodecs was not detected; export is limited." },
    { id: "webgpu", label: "WebGPU", available: capabilities.webGpuApi, detail: capabilities.webGpuApi ? "Optional WebGPU API detected." : "WebGPU unavailable; non-WebGPU paths remain available." },
  ];
}

export async function getStorageDiagnostic(store: Pick<IndexedDbStudioStore, "getStorageUsage">): Promise<RuntimeDiagnostic> {
  const usage: StorageUsage = await store.getStorageUsage();
  const health = assessStorageHealth(usage);
  return { id: "storage-health", label: "Local storage health", available: health.level === "unknown" ? null : health.level !== "critical", detail: health.message };
}
