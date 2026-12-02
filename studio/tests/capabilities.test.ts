import { describe, expect, it } from "vitest";
import { getExportBlockers, type BrowserCapabilities } from "../src/app/capabilities";
import { getRuntimeDiagnostics, getStorageDiagnostic } from "../src/app/runtime-diagnostics";

const supportedBrowser: BrowserCapabilities = {
  secureContext: true,
  webCodecs: true,
  webGpuApi: false,
  savePicker: false,
  opfs: true,
  streamedExport: true,
  userAgent: "test browser",
};

const supportedSource = {
  capabilities: supportedBrowser,
  hasVideoTrack: true,
  canDecodeVideo: true,
  canEncodeVideo: true,
  hasAudioTrack: true,
  canDecodeAudio: true,
  canEncodeAudio: true,
  includeAudio: true,
};

describe("capability fallback messaging", () => {
  it("reports storage and runtime capability diagnostics without treating unknown quota as failure", async () => {
    const diagnostics = getRuntimeDiagnostics({ ...supportedBrowser, indexedDb: true, storageEstimate: false, fileSystemAccess: false });
    expect(diagnostics.find(({ id }) => id === "indexeddb")?.available).toBe(true);
    expect(diagnostics.find(({ id }) => id === "storage-estimate")?.available).toBe(false);
    expect(await getStorageDiagnostic({ getStorageUsage: async () => ({ usage: null, quota: null, percent: null }) })).toMatchObject({ available: null, id: "storage-health" });
  });
  it("does not require WebGPU for a supported 2D export path", () => {
    expect(getExportBlockers(supportedSource)).toEqual([]);
  });

  it("explains why export is unavailable when WebCodecs or streaming is missing", () => {
    const blockers = getExportBlockers({
      ...supportedSource,
      capabilities: { ...supportedBrowser, webCodecs: false, streamedExport: false, opfs: false },
    });
    expect(blockers).toContain("WebCodecs is unavailable; export is disabled to avoid an unvalidated fallback.");
    expect(blockers).toContain("This browser has no supported streamed file destination.");
  });

  it("allows an explicit silent export when the source audio path is unsupported", () => {
    expect(getExportBlockers({ ...supportedSource, canDecodeAudio: false, canEncodeAudio: false, includeAudio: false })).toEqual([]);
    expect(getExportBlockers({ ...supportedSource, canDecodeAudio: false })).toContain("The source audio codec cannot be decoded.");
  });
});
