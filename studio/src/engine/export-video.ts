import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  VideoSampleSink,
  canEncodeAudio,
  canEncodeVideo,
  type StreamTargetChunk,
} from "mediabunny";
import type { ExportSettings, StudioProjectContract } from "../contracts/studio-project";
import { planProjectExport } from "../core/export-adapter";
import { audioLayers, TICKS_PER_SECOND } from "../core/timeline-queries";
import { mixProjectAudio } from "./mix-audio";
import { MAX_SOURCE_CACHE_BYTES } from "./media-session";
import {
  ProjectVideoCompositor,
  disposeExportAsset,
  openExportAsset,
  type ExportAsset,
  type ResolveAssetFile,
} from "./timeline-renderer";

const MAX_OUTPUT_EDGE = 1280;
const MAX_OUTPUT_EDGE_1080P = 1920;
const OUTPUT_CHUNK_BYTES = 1024 * 1024;
const AUDIO_BITRATE = 128_000;

type SavePickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
};

type ExtendedStorageManager = StorageManager & {
  getDirectory?: () => Promise<FileSystemDirectoryHandle>;
};

type OutputDestination = {
  writable: FileSystemWritableFileStream;
  fileName: string;
  savedWithPicker: boolean;
  getFile: () => Promise<File>;
  cleanup: () => Promise<void>;
};

export type ExportProgress = {
  completedSeconds: number;
  totalSeconds: number;
  videoFrames: number;
  audioSamples: number;
  bytesWritten: number;
};

export type ExportResult = {
  file: File;
  fileName: string;
  savedWithPicker: boolean;
  bytesWritten: number;
  expectedDuration: number;
  cleanup: () => Promise<void>;
};

export type ExportSupport = {
  canEncodeVideo: boolean;
  canEncodeAudio: boolean;
  outputWidth: number;
  outputHeight: number;
  frameRate: number;
  durationSeconds: number;
  reason: string | null;
};

export function getOutputDimensions(
  width: number,
  height: number,
  resolution: ExportSettings["resolution"] = "720p",
): { width: number; height: number } {
  const maxEdge = resolution === "1080p" ? MAX_OUTPUT_EDGE_1080P : MAX_OUTPUT_EDGE;
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const even = (value: number) => Math.max(2, Math.floor((value * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

/** Checks the project-wide output profile before any source files are rendered. */
export async function inspectExportSupport(
  project: StudioProjectContract,
  includeAudio = project.exportDefaults.includeAudio,
): Promise<ExportSupport> {
  const plan = planProjectExport(project);
  const dimensions = getOutputDimensions(
    project.canvas.width,
    project.canvas.height,
    project.exportDefaults.resolution,
  );
  const outputDimensions = { outputWidth: dimensions.width, outputHeight: dimensions.height };
  const frameRate = project.exportDefaults.frameRate;
  const durationSeconds = plan.success ? plan.durationSeconds : 0;
  if (!plan.success) {
    return {
      ...outputDimensions,
      frameRate,
      durationSeconds,
      canEncodeVideo: false,
      canEncodeAudio: false,
      reason: plan.message,
    };
  }

  const canEncodeVideoTrack = await canEncodeVideo("avc", {
    width: dimensions.width,
    height: dimensions.height,
    bitrate: Math.min(10_000_000, Math.max(1_500_000, dimensions.width * dimensions.height * 2.5)),
  });
  const audioPlanned = includeAudio && audioLayers(project).length > 0;
  const canEncodeAudioTrack = !audioPlanned || await canEncodeAudio("aac", { bitrate: AUDIO_BITRATE });
  const destinationAvailable = typeof (window as SavePickerWindow).showSaveFilePicker === "function" ||
    typeof (navigator.storage as ExtendedStorageManager | undefined)?.getDirectory === "function";

  let reason: string | null = null;
  if (!window.isSecureContext) reason = "A secure browser context is required for a streamed file destination.";
  else if (!destinationAvailable) reason = "This browser has no supported streamed file destination.";
  else if (!canEncodeVideoTrack) reason = "H.264 video encoding is unavailable for this output size.";
  else if (audioPlanned && !canEncodeAudioTrack) reason = "The timeline audio cannot be re-encoded as AAC on this browser.";

  return {
    ...outputDimensions,
    frameRate,
    durationSeconds,
    canEncodeVideo: canEncodeVideoTrack,
    canEncodeAudio: canEncodeAudioTrack,
    reason,
  };
}

async function createOutputDestination(): Promise<OutputDestination> {
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (typeof picker === "function") {
    const handle = await picker.call(window, {
      suggestedName: "framecraft-studio-edit.mp4",
      types: [{ description: "MP4 video", accept: { "video/mp4": [".mp4"] } }],
    });
    const writable = await handle.createWritable();
    return {
      writable,
      fileName: handle.name,
      savedWithPicker: true,
      getFile: () => handle.getFile(),
      cleanup: async () => undefined,
    };
  }

  const storage = navigator.storage as ExtendedStorageManager | undefined;
  if (typeof storage?.getDirectory !== "function") {
    throw new Error("This browser cannot create a streamed local export destination.");
  }

  const directory = await storage.getDirectory();
  const fileName = `framecraft-studio-${crypto.randomUUID()}.mp4`;
  const handle = await directory.getFileHandle(fileName, { create: true });
  const writable = await handle.createWritable();
  return {
    writable,
    fileName,
    savedWithPicker: false,
    getFile: () => handle.getFile(),
    cleanup: async () => {
      try {
        await directory.removeEntry(fileName);
      } catch {
        // The temporary file may already have been removed by browser cleanup.
      }
    },
  };
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Export cancelled.", "AbortError");
}

/** Finalizes and validates an export without allowing cancellation to be reported as success. */
export async function finalizeAndValidateExport(options: {
  signal: AbortSignal;
  finalize: () => Promise<void>;
  getFile: () => Promise<File>;
  validate: (file: File) => Promise<void>;
}): Promise<File> {
  const { signal, finalize, getFile, validate } = options;
  try {
    await finalize();
  } catch (error) {
    throwIfAborted(signal);
    throw error;
  }
  throwIfAborted(signal);

  const file = await getFile();
  if (file.size === 0) throw new Error("The export completed without producing a file.");
  throwIfAborted(signal);

  try {
    await validate(file);
  } catch (error) {
    throwIfAborted(signal);
    throw error;
  }
  throwIfAborted(signal);
  return file;
}

async function validateExport(file: File, expectedDuration: number, expectAudio: boolean, frameRate: number): Promise<void> {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file, { maxCacheSize: MAX_SOURCE_CACHE_BYTES }),
  });

  try {
    if (!(await input.canRead())) throw new Error("The output file could not be reopened by the media engine.");
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack || !(await videoTrack.canDecode())) {
      throw new Error("The exported video track could not be decoded for validation.");
    }

    const actualDuration = await input.getDurationFromMetadata([videoTrack]);
    if (actualDuration !== null) {
      // Allow up to one frame of drift plus a small percentage for container
      // rounding, but reject anything that indicates a real sync problem.
      const oneFrame = 1 / frameRate;
      const tolerance = Math.max(oneFrame * 1.5, expectedDuration * 0.02);
      if (Math.abs(actualDuration - expectedDuration) > tolerance) {
        throw new Error(`Export duration mismatch (${actualDuration.toFixed(2)}s versus ${expectedDuration.toFixed(2)}s expected).`);
      }
    }

    const firstTimestamp = await videoTrack.getFirstTimestamp();
    const sink = new VideoSampleSink(videoTrack);
    const firstSample = await sink.getSample(firstTimestamp);
    const lastSample = await sink.getSample(Math.max(firstTimestamp, expectedDuration - 0.05));
    if (!firstSample || !lastSample) throw new Error("The exported file is missing a decodable first or final video frame.");
    firstSample.close();
    lastSample.close();

    if (expectAudio) {
      const audioTrack = await input.getPrimaryAudioTrack();
      if (!audioTrack || !(await audioTrack.canDecode())) {
        throw new Error("The exported audio track could not be decoded for validation.");
      }
    }
  } finally {
    input.dispose();
  }
}

async function collectVisualAssets(
  project: StudioProjectContract,
  resolveAssetFile: ResolveAssetFile,
): Promise<{ assets: Map<string, ExportAsset>; opened: ExportAsset[] }> {
  const assetIds = new Set(
    project.tracks
      .filter((track) => track.kind !== "audio" && !track.muted)
      .flatMap((track) => track.clips.map((clip) => clip.assetId)),
  );
  const assets = new Map<string, ExportAsset>();
  const opened: ExportAsset[] = [];
  try {
    for (const assetId of assetIds) {
      const asset = project.assets.find(({ id }) => id === assetId);
      if (!asset) throw new Error(`A timeline clip references missing media (${assetId}).`);
      const file = await resolveAssetFile(assetId);
      if (!file) throw new Error(`The media source "${asset.name}" is missing. Relink it before exporting.`);
      const openedAsset = await openExportAsset(asset, file);
      if (openedAsset.error) throw new Error(`${asset.name}: ${openedAsset.error}`);
      opened.push(openedAsset);
      assets.set(assetId, openedAsset);
    }
    return { assets, opened };
  } catch (error) {
    for (const asset of opened) disposeExportAsset(asset);
    throw error;
  }
}

/**
 * Renders the complete project timeline to one MP4: sequential and overlapping
 * video clips are composited, speed/trim/transform/transition settings are
 * applied, and all audible clips are mixed into the AAC track with timeline timing.
 */
export async function exportProjectVideo(options: {
  project: StudioProjectContract;
  resolveAssetFile: ResolveAssetFile;
  includeAudio: boolean;
  support: ExportSupport;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}): Promise<ExportResult> {
  const { project, resolveAssetFile, includeAudio, support, signal, onProgress } = options;
  const plan = planProjectExport(project);
  if (!plan.success) throw new Error(plan.message);
  if (support.reason) throw new Error(support.reason);
  if (!support.canEncodeVideo) throw new Error("H.264 video encoding is unavailable for this output size.");
  if (includeAudio && plan.hasAudio && !support.canEncodeAudio) {
    throw new Error("Audio encoding is unavailable. Disable timeline audio only if a silent export is acceptable.");
  }

  let destination: OutputDestination | null = null;
  let output: Output | null = null;
  let videoSource: CanvasSource | null = null;
  let audioSource: AudioBufferSource | null = null;
  let compositor: ProjectVideoCompositor | null = null;
  let openedAssets: ExportAsset[] = [];
  let succeeded = false;
  let videoFrames = 0;
  let bytesWritten = 0;
  let completedSeconds = 0;
  let lastProgressAt = 0;

  const reportProgress = (force = false) => {
    const now = performance.now();
    if (!force && now - lastProgressAt < 180) return;
    lastProgressAt = now;
    onProgress({
      completedSeconds,
      totalSeconds: plan.durationSeconds,
      videoFrames,
      audioSamples: 0,
      bytesWritten,
    });
  };

  try {
    throwIfAborted(signal);
    reportProgress(true);
    const mixedAudio = includeAudio && plan.hasAudio
      ? await mixProjectAudio({ project, resolveAssetFile, signal })
      : null;
    throwIfAborted(signal);

    const collected = await collectVisualAssets(project, resolveAssetFile);
    openedAssets = collected.opened;
    compositor = new ProjectVideoCompositor(project, support.outputWidth, support.outputHeight, collected.assets);
    destination = await createOutputDestination();
    const target = new StreamTarget(
      destination.writable as unknown as WritableStream<StreamTargetChunk>,
      { chunked: true, chunkSize: OUTPUT_CHUNK_BYTES },
    );
    target.on("write", ({ start, end }) => {
      bytesWritten += Math.max(0, end - start);
      reportProgress();
    });

    output = new Output({ format: new Mp4OutputFormat({ fastStart: "fragmented" }), target });
    const videoBitrate = Math.min(10_000_000, Math.max(1_500_000, support.outputWidth * support.outputHeight * 2.5));
    videoSource = new CanvasSource(compositor.getCanvas(), {
      codec: "avc",
      bitrate: videoBitrate,
      keyFrameInterval: 2,
      latencyMode: "quality",
    });
    output.addVideoTrack(videoSource);
    if (mixedAudio) {
      audioSource = new AudioBufferSource({ codec: "aac", bitrate: AUDIO_BITRATE }, { startTimestamp: 0 });
      output.addAudioTrack(audioSource);
    }

    await output.start();
    const frameRate = support.frameRate;
    const totalFrames = Math.max(1, Math.ceil(plan.durationSeconds * frameRate));
    for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
      throwIfAborted(signal);
      const timestamp = frameIndex / frameRate;
      const tick = Math.round(timestamp * TICKS_PER_SECOND);
      await compositor.renderFrame(tick);
      const requestedDuration = Math.min(1 / frameRate, plan.durationSeconds - timestamp);
      const duration = Math.max(1 / 1000, requestedDuration);
      await videoSource.add(timestamp, duration);
      videoFrames += 1;
      completedSeconds = Math.min(plan.durationSeconds, timestamp + duration);
      reportProgress();
    }

    videoSource.close();
    if (mixedAudio && audioSource) {
      await audioSource.add(mixedAudio);
      audioSource.close();
    }
    throwIfAborted(signal);
    const file = await finalizeAndValidateExport({
      signal,
      finalize: () => output!.finalize(),
      getFile: destination.getFile,
      validate: (candidate) =>
        validateExport(candidate, plan.durationSeconds, Boolean(mixedAudio), support.frameRate),
    });
    succeeded = true;
    reportProgress(true);
    return {
      file,
      fileName: destination.fileName,
      savedWithPicker: destination.savedWithPicker,
      bytesWritten,
      expectedDuration: plan.durationSeconds,
      cleanup: destination.cleanup,
    };
  } catch (error) {
    if (output && output.state !== "finalized" && output.state !== "canceled") {
      try {
        await output.cancel();
      } catch {
        // Preserve the original encoder or writer error.
      }
    }
    if (destination) {
      try {
        await destination.writable.abort();
      } catch {
        // The output target may already have closed the file stream.
      }
      try {
        await destination.cleanup();
      } catch {
        // Preserve the original encoder, cancellation, or validation error.
      }
    }
    throw error;
  } finally {
    compositor?.dispose();
    for (const asset of openedAssets) disposeExportAsset(asset);
    if (!succeeded) {
      videoSource?.close();
      audioSource?.close();
    }
  }
}
