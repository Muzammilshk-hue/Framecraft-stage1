import type { MediaAsset } from "../contracts/studio-project";
import { IndexedDbStudioStore } from "./indexed-db";

type PermissionedFileHandle = FileSystemFileHandle & {
  queryPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
};

export type RelinkMatch = { matched: boolean; score: number; reasons: string[] };
export type RelinkCandidate = { file: File; score: number; reasons: string[] };
export type RelinkChoice =
  | { success: true; file: File; match: RelinkMatch }
  | { success: false; code: "NO_MATCH" | "AMBIGUOUS"; candidates: RelinkCandidate[] };

const NAME_AND_SIZE_THRESHOLD = 9;

/** Scores a candidate file against a migrated asset. A match requires the same filename and byte size. */
export function scoreFileAgainstAsset(
  asset: Pick<MediaAsset, "name" | "sizeBytes" | "mimeType">,
  file: Pick<File, "name" | "size" | "type">,
): RelinkMatch {
  const reasons: string[] = [];
  let score = 0;
  if (file.name.toLocaleLowerCase() === asset.name.toLocaleLowerCase()) {
    score += 5;
    reasons.push("same filename");
  }
  if (file.size === asset.sizeBytes) {
    score += 4;
    reasons.push("same size");
  }
  if (file.type && file.type === asset.mimeType) {
    score += 2;
    reasons.push("same media type");
  }
  return { matched: score >= NAME_AND_SIZE_THRESHOLD, score, reasons };
}

export function chooseRelinkFile(asset: Pick<MediaAsset, "name" | "sizeBytes" | "mimeType">, files: File[]): RelinkChoice {
  const candidates: RelinkCandidate[] = files
    .map((file) => ({ file, ...scoreFileAgainstAsset(asset, file) }))
    .filter(({ matched }) => matched)
    .map(({ file, score, reasons }) => ({ file, score, reasons }))
    .sort((a, b) => b.score - a.score);
  if (candidates.length === 0) return { success: false, code: "NO_MATCH", candidates };
  const best = candidates[0].score;
  const ties = candidates.filter((candidate) => candidate.score === best);
  if (ties.length !== 1) return { success: false, code: "AMBIGUOUS", candidates: ties };
  return { success: true, file: candidates[0].file, match: { matched: true, score: best, reasons: candidates[0].reasons } };
}

export class AssetRegistry {
  constructor(private readonly store: IndexedDbStudioStore = new IndexedDbStudioStore()) {}

  async saveFileReference(projectId: string, assetId: string, file: File): Promise<void> {
    await this.store.saveAssetReference(projectId, assetId, { file });
  }

  async resolve(projectId: string, assetId: string): Promise<File | FileSystemFileHandle | null> {
    const reference = await this.store.loadAssetReference(projectId, assetId);
    if (!reference) return null;
    if (reference.file) return reference.file;
    if (reference.handle) {
      const handle = reference.handle as PermissionedFileHandle;
      try {
        const permission = await handle.queryPermission?.({ mode: "read" });
        if (permission === "granted") return handle;
        const requested = permission === "prompt" || permission === undefined
          ? await handle.requestPermission?.({ mode: "read" })
          : "denied";
        if (requested === "granted") return handle;
        if (permission === undefined && !handle.requestPermission) {
          await handle.getFile();
          return handle;
        }
      } catch { return null; }
      return null;
    }
    return null;
  }
}
