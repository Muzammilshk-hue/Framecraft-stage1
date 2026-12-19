import {
  CanvasSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  canEncodeAudio,
  canEncodeVideo,
  type StreamTargetChunk,
} from "mediabunny";
import type { SceneJSON } from "../../contracts/scene-schema";
import { renderFrame, sceneClock } from "../../scene/animation";
import type { SvgFrame } from "../../scene/animation/types";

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

export type Generator2DExportProgress = {
  completedSeconds: number;
  totalSeconds: number;
  videoFrames: number;
  audioSamples: number;
  bytesWritten: number;
};

export type Generator2DExportResult = {
  file: File;
  fileName: string;
  savedWithPicker: boolean;
  bytesWritten: number;
  expectedDuration: number;
  cleanup: () => Promise<void>;
};

export type Generator2DExportSupport = {
  canEncodeVideo: boolean;
  canEncodeAudio: boolean;
  outputWidth: number;
  outputHeight: number;
  frameRate: number;
  durationSeconds: number;
  reason: string | null;
};

export type Generator2DExportOptions = {
  scenes: SceneJSON[];
  includeAudio: boolean;
  resolution: "720p" | "1080p";
  onProgress: (progress: Generator2DExportProgress) => void;
  signal?: AbortSignal;
};

function getOutputDimensions(
  width: number,
  height: number,
  resolution: "720p" | "1080p" = "720p"
): { width: number; height: number } {
  const maxEdge = resolution === "1080p" ? MAX_OUTPUT_EDGE_1080P : MAX_OUTPUT_EDGE;
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const even = (value: number) => Math.max(2, Math.floor((value * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

function svgFrameToCanvas(frame: SvgFrame, canvas: HTMLCanvasElement): Promise<void> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Could not get canvas context"));

  const svgString = serializeSvgFrame(frame);
  const img = new Image();
  const blob = new Blob([svgString], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load SVG frame"));
    };
    img.src = url;
  });
}

function serializeSvgFrame(frame: SvgFrame): string {
  let svg = `<svg width="${frame.width}" height="${frame.height}" viewBox="${frame.viewBox}" xmlns="http://www.w3.org/2000/svg">`;
  svg += `<rect width="${frame.width}" height="${frame.height}" fill="${frame.background}"/>`;
  for (const node of frame.nodes) {
    svg += serializeSvgNode(node);
  }
  svg += "</svg>";
  return svg;
}

function serializeSvgNode(node: { tag: string; attrs: Record<string, string | number>; children: any[] }): string {
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ");
  const children = node.children.map(serializeSvgNode).join("");
  if (children) {
    return `<${node.tag} ${attrs}>${children}</${node.tag}>`;
  }
  return `<${node.tag} ${attrs}/>`;
}

class Generator2DCanvasSource {
  private canvas: HTMLCanvasElement;
  private scenes: SceneJSON[];
  private currentSceneIndex = 0;
  private sceneStartTimes: number[] = [];

  constructor(scenes: SceneJSON[], outputWidth: number, outputHeight: number) {
    this.scenes = scenes;
    this.canvas = document.createElement("canvas");
    this.canvas.width = outputWidth;
    this.canvas.height = outputHeight;

    let time = 0;
    for (const scene of scenes) {
      this.sceneStartTimes.push(time);
      time += scene.durationSeconds;
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  async renderFrame(timestamp: number): Promise<void> {
    let sceneIndex = this.scenes.length - 1;
    for (let i = 0; i < this.sceneStartTimes.length; i++) {
      if (timestamp < this.sceneStartTimes[i]) {
        sceneIndex = Math.max(0, i - 1);
        break;
      }
    }

    if (sceneIndex !== this.currentSceneIndex) {
      this.currentSceneIndex = sceneIndex;
    }

    const scene = this.scenes[this.currentSceneIndex];
    const sceneTime = timestamp - this.sceneStartTimes[this.currentSceneIndex];
    const clock = sceneClock(scene.durationSeconds, scene.frameRate);
    const localFrameIndex = Math.min(clock.frameCount - 1, Math.max(0, Math.floor(sceneTime * scene.frameRate)));

    const result = renderFrame({ scene, frameIndex: localFrameIndex });
    await svgFrameToCanvas(result.frame, this.canvas);
  }
}

async function createOutputDestination(): Promise<OutputDestination> {
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (typeof picker === "function") {
    const handle = await picker.call(window, {
      suggestedName: "framecraft-generator2d.mp4",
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
  const fileName = `framecraft-generator2d-${crypto.randomUUID()}.mp4`;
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
        // Ignore
      }
    },
  };
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Export cancelled.", "AbortError");
}

async function finalizeAndValidateExport(options: {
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

export async function inspectGenerator2DExportSupport(
  scenes: SceneJSON[],
  options: { includeAudio: boolean; resolution: "720p" | "1080p" }
): Promise<Generator2DExportSupport> {
  if (scenes.length === 0) {
    return {
      canEncodeVideo: false,
      canEncodeAudio: false,
      outputWidth: 1280,
      outputHeight: 720,
      frameRate: 24,
      durationSeconds: 0,
      reason: "No scenes to export",
    };
  }

  const firstScene = scenes[0];
  const dimensions = getOutputDimensions(firstScene.canvas.width, firstScene.canvas.height, options.resolution);
  const frameRate = firstScene.frameRate;
  const durationSeconds = scenes.reduce((sum, s) => sum + s.durationSeconds, 0);

  const canEncodeVideoTrack = await canEncodeVideo("avc", {
    width: dimensions.width,
    height: dimensions.height,
    bitrate: Math.min(10_000_000, Math.max(1_500_000, dimensions.width * dimensions.height * 2.5)),
  });

  let reason: string | null = null;
  if (!window.isSecureContext) reason = "A secure browser context is required for a streamed file destination.";
  else if (typeof (window as SavePickerWindow).showSaveFilePicker !== "function" &&
    typeof (navigator.storage as ExtendedStorageManager | undefined)?.getDirectory !== "function") {
    reason = "This browser has no supported streamed file destination.";
  } else if (!canEncodeVideoTrack) reason = "H.264 video encoding is unavailable for this output size.";

  return {
    outputWidth: dimensions.width,
    outputHeight: dimensions.height,
    frameRate,
    durationSeconds,
    canEncodeVideo: canEncodeVideoTrack,
    canEncodeAudio: !options.includeAudio || (await canEncodeAudio("aac", { bitrate: AUDIO_BITRATE })),
    reason,
  };
}

export async function exportGenerator2DVideo(options: Generator2DExportOptions): Promise<Generator2DExportResult> {
  const { scenes, includeAudio, resolution, onProgress, signal } = options;
  const support = await inspectGenerator2DExportSupport(scenes, { includeAudio, resolution });

  if (support.reason) throw new Error(support.reason);
  if (!support.canEncodeVideo) throw new Error("H.264 video encoding is unavailable for this output size.");

  let destination: OutputDestination | null = null;
  let output: Output | null = null;
  let videoSource: CanvasSource | null = null;
  let canvasSource: Generator2DCanvasSource | null = null;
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
      totalSeconds: support.durationSeconds,
      videoFrames,
      audioSamples: 0,
      bytesWritten,
    });
  };

  try {
    canvasSource = new Generator2DCanvasSource(scenes, support.outputWidth, support.outputHeight);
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
    videoSource = new CanvasSource(canvasSource.getCanvas(), {
      codec: "avc",
      bitrate: videoBitrate,
      keyFrameInterval: 2,
      latencyMode: "quality",
    });
    output.addVideoTrack(videoSource);

    await output.start();
    const frameRate = support.frameRate;
    const totalFrames = Math.max(1, Math.ceil(support.durationSeconds * frameRate));

    for (let frameIndex = 0; frameIndex < totalFrames; frameIndex++) {
      const timestamp = frameIndex / frameRate;
      await canvasSource.renderFrame(timestamp);
      const requestedDuration = Math.min(1 / frameRate, support.durationSeconds - timestamp);
      const duration = Math.max(1 / 1000, requestedDuration);
      await videoSource.add(timestamp, duration);
      videoFrames++;
      completedSeconds = Math.min(support.durationSeconds, timestamp + duration);
      reportProgress();
    }

    videoSource.close();
    const abortSignal = signal ?? { aborted: false } as AbortSignal;
    const file = await finalizeAndValidateExport({
      signal: abortSignal,
      finalize: () => output!.finalize(),
      getFile: destination.getFile,
      validate: async () => {},
    });
    succeeded = true;
    reportProgress(true);
    return {
      file,
      fileName: destination.fileName,
      savedWithPicker: destination.savedWithPicker,
      bytesWritten,
      expectedDuration: support.durationSeconds,
      cleanup: destination.cleanup,
    };
  } catch (error) {
    if (output && output.state !== "finalized" && output.state !== "canceled") {
      try { await output.cancel(); } catch {}
    }
    if (destination) {
      try { await destination.writable.abort(); } catch {}
      try { await destination.cleanup(); } catch {}
    }
    throw error;
  } finally {
    videoSource?.close();
    if (!succeeded) {
      videoSource?.close();
    }
  }
}