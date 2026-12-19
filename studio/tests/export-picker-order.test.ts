import { describe, expect, it, vi } from "vitest";
import type { ExportSupport } from "../src/engine/export-video";
import type { StudioProjectContract } from "../src/contracts/studio-project";
import { exportProjectVideo } from "../src/engine/export-video";
import { fixtureProject, videoAsset, SECOND } from "./support/project-fixtures";

// Establish a minimal window global for environments without jsdom.
const windowShim = globalThis as unknown as { showSaveFilePicker?: unknown };
(globalThis as any).window = windowShim;

// Fake file handle returned by showSaveFilePicker.
const fakeHandle = {
  name: "edit.mp4",
  createWritable: vi.fn().mockResolvedValue({}),
  getFile: vi.fn().mockResolvedValue({} as unknown as File),
};

const callOrder: string[] = [];

vi.mock("../src/engine/mix-audio", () => ({
  mixProjectAudio: vi.fn().mockImplementation(async () => {
    callOrder.push("mixProjectAudio");
    return null;
  }),
}));

function makeProject(): StudioProjectContract {
  return fixtureProject({
    "track-video-1": [
      { id: "clip-1", assetId: videoAsset.id, startTick: 0, sourceInTick: 0, sourceOutTick: 5 * SECOND, speed: 1 },
    ],
  });
}

describe("export showSaveFilePicker call order", () => {
  it("invokes the file picker before any awaited export work", async () => {
    callOrder.splice(0, callOrder.length);
    (windowShim.showSaveFilePicker as any) = vi.fn().mockImplementation(async () => {
      callOrder.push("showSaveFilePicker");
      return fakeHandle;
    });
    const project = makeProject();
    const resolveAssetFile = vi.fn().mockResolvedValue({} as unknown as File);
    const support: ExportSupport = {
      canEncodeVideo: true,
      canEncodeAudio: true,
      outputWidth: 1280,
      outputHeight: 720,
      frameRate: 30,
      durationSeconds: 1,
      reason: null,
    };
    const signal = new AbortController().signal;
    const onProgress = vi.fn();

    // The real export stack throws after the picker in this jsdom-free harness;
    // call order (recorded before the throw) is what matters.
    try {
      await exportProjectVideo({
        project,
        resolveAssetFile,
        includeAudio: true,
        support,
        signal,
        onProgress,
      });
    } catch {
      // ignore post-picker failures in this stripped-down test harness
    }

    const pickerIndex = callOrder.indexOf("showSaveFilePicker");
    const mixIndex = callOrder.indexOf("mixProjectAudio");
    // The picker must be invoked before mixProjectAudio (the first awaited export work).
    expect(pickerIndex).toBeGreaterThanOrEqual(0);
    expect(mixIndex).toBeGreaterThanOrEqual(0);
    expect(pickerIndex).toBeLessThan(mixIndex);
  });
});
