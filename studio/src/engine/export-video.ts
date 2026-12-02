import {
  ALL_FORMATS,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  Input,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  VideoSampleSink,
  VideoSampleSource,
  canEncodeAudio,
  canEncodeVideo,
  type StreamTargetChunk,
} from "mediabunny";
import type { TimelineSegment } from "../contracts/studio-project";
import { createExportPlan, getSequenceDuration } from "../features/timeline/timeline-operations";
import { MAX_SOURCE_CACHE_BYTES, type MediaSession } from "./media-session";

const MAX_OUTPUT_EDGE = 1280;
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
  reason: string | null;
};

export function getOutputDimensions(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_OUTPUT_EDGE / Math.max(width, height));
  const even = (value: number) => Math.max(2, Math.floor((value * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

export async function inspectExportSupport(
  session: MediaSession,
  includeAudio: boolean,
): Promise<ExportSupport> {
  const dimensions = getOutputDimensions(session.metadata.width, session.metadata.height);
  const outputDimensions = { outputWidth: dimensions.width, outputHeight: dimensions.height };
  if (!session.videoTrack || !session.input) {
    return { ...outputDimensions, canEncodeVideo: false, canEncodeAudio: false, reason: session.engineError ?? "Media engine unavailable." };
  }
  if (!session.canDecodeVideo) {
    return { ...outputDimensions, canEncodeVideo: false, canEncodeAudio: false, reason: "The source video decoder is unavailable." };
  }

  const canEncodeVideoTrack = await canEncodeVideo("avc", {
    width: dimensions.width,
    height: dimensions.height,
    bitrate: Math.min(10_000_000, Math.max(1_500_000, dimensions.width * dimensions.height * 2.5)),
  });
  const canEncodeAudioTrack = !session.audioTrack || (
    session.canDecodeAudio && await canEncodeAudio("aac", { bitrate: AUDIO_BITRATE })
  );
  const destinationAvailable = typeof (window as SavePickerWindow).showSaveFilePicker === "function" ||
    typeof (navigator.storage as ExtendedStorageManager | undefined)?.getDirectory === "function";

  let reason: string | null = null;
  if (!window.isSecureContext) reason = "A secure browser context is required for a streamed file destination.";
  else if (!destinationAvailable) reason = "This browser has no supported streamed file destination.";
  else if (!canEncodeVideoTrack) reason = "H.264 video encoding is unavailable for this output size.";
  else if (includeAudio && session.audioTrack && !canEncodeAudioTrack) reason = "The source audio cannot be decoded and re-encoded as AAC on this browser.";

  return {
    ...outputDimensions,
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

async function validateExport(file: File, expectedDuration: number, expectAudio: boolean): Promise<void> {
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
      const tolerance = Math.max(0.25, expectedDuration * 0.02);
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

export async function exportEditedVideo(options: {
  session: MediaSession;
  segments: TimelineSegment[];
  includeAudio: boolean;
  support: ExportSupport;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}): Promise<ExportResult> {
  const { session, segments, includeAudio, support, signal, onProgress } = options;
  if (!session.input || !session.videoTrack || !session.canDecodeVideo) {
    throw new Error(session.engineError ?? "The source video is not available to the export engine.");
  }
  if (segments.length === 0) throw new Error("Add at least one valid segment before exporting.");

  const plan = createExportPlan(segments);
  const totalSeconds = getSequenceDuration(segments);
  if (totalSeconds <= 0) throw new Error("The edited sequence has no exportable duration.");

  if (support.reason) throw new Error(support.reason);
  if (includeAudio && session.audioTrack && !support.canEncodeAudio) {
    throw new Error("Audio encoding is unavailable. Disable source audio only if a silent export is acceptable.");
  }

  const destination = await createOutputDestination();
  let output: Output | null = null;
  let videoSource: VideoSampleSource | null = null;
  let audioSource: AudioSampleSource | null = null;
  let videoFrames = 0;
  let audioSamples = 0;
  let bytesWritten = 0;
  let completedSeconds = 0;
  let lastProgressAt = 0;

  const reportProgress = (force = false) => {
    const now = performance.now();
    if (!force && now - lastProgressAt < 180) return;
    lastProgressAt = now;
    onProgress({ completedSeconds, totalSeconds, videoFrames, audioSamples, bytesWritten });
  };

  try {
    throwIfAborted(signal);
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
    videoSource = new VideoSampleSource({
      codec: "avc",
      bitrate: videoBitrate,
      keyFrameInterval: 2,
      latencyMode: "quality",
      transform: {
        width: support.outputWidth,
        height: support.outputHeight,
        fit: "contain",
        force: true,
      },
    });
    output.addVideoTrack(videoSource);

    const useAudio = includeAudio && Boolean(session.audioTrack);
    if (useAudio && session.audioTrack) {
      audioSource = new AudioSampleSource({ codec: "aac", bitrate: AUDIO_BITRATE });
      output.addAudioTrack(audioSource);
    }

    await output.start();
    const videoSink = new VideoSampleSink(session.videoTrack);
    const audioSink = useAudio && session.audioTrack ? new AudioSampleSink(session.audioTrack) : null;

    for (const segment of plan) {
      throwIfAborted(signal);
      const videoIterator = videoSink.samples(segment.sourceStart, segment.sourceEnd);
      const audioIterator = audioSink?.samples(segment.sourceStart, segment.sourceEnd) ?? null;
      let nextVideo = await videoIterator.next();
      let nextAudio = audioIterator ? await audioIterator.next() : null;

      try {
        while (!nextVideo.done || (nextAudio !== null && !nextAudio.done)) {
          throwIfAborted(signal);
          const videoSample = nextVideo.done ? null : nextVideo.value;
          const audioSample = nextAudio === null || nextAudio.done ? null : nextAudio.value;
          const writeVideo = videoSample !== null && (
            audioSample === null || videoSample.timestamp <= audioSample.timestamp
          );

          if (writeVideo && videoSample) {
            const sample = videoSample;
            try {
              const clippedStart = Math.max(sample.timestamp, segment.sourceStart);
              const clippedEnd = Math.min(sample.timestamp + sample.duration, segment.sourceEnd);
              if (clippedEnd > clippedStart) {
                sample.setTimestamp(segment.sequenceStart + clippedStart - segment.sourceStart);
                sample.setDuration(clippedEnd - clippedStart);
                await videoSource.add(sample);
                videoFrames += 1;
                completedSeconds = Math.max(completedSeconds, segment.sequenceStart + clippedEnd - segment.sourceStart);
                reportProgress();
              }
            } finally {
              sample.close();
            }
            nextVideo = await videoIterator.next();
          } else if (audioSample && audioSource) {
            const sample = audioSample;
            try {
              const clippedStart = Math.max(sample.timestamp, segment.sourceStart);
              const clippedEnd = Math.min(sample.timestamp + sample.duration, segment.sourceEnd);
              const startFrame = Math.max(0, Math.ceil((clippedStart - sample.timestamp) * sample.sampleRate));
              const endFrame = Math.min(sample.numberOfFrames, Math.floor((clippedEnd - sample.timestamp) * sample.sampleRate));
              if (endFrame > startFrame) {
                const trimmedSample = sample.trim(startFrame, endFrame);
                try {
                  const actualStart = sample.timestamp + startFrame / sample.sampleRate;
                  trimmedSample.setTimestamp(segment.sequenceStart + actualStart - segment.sourceStart);
                  await audioSource.add(trimmedSample);
                  audioSamples += 1;
                  completedSeconds = Math.max(completedSeconds, segment.sequenceStart + clippedEnd - segment.sourceStart);
                  reportProgress();
                } finally {
                  trimmedSample.close();
                }
              }
            } finally {
              sample.close();
            }
            nextAudio = await audioIterator!.next();
          } else {
            break;
          }
        }
      } finally {
        await videoIterator.return(undefined);
        if (audioIterator) await audioIterator.return(undefined);
      }
      completedSeconds = segment.sequenceEnd;
      reportProgress(true);
    }

    videoSource.close();
    audioSource?.close();
    throwIfAborted(signal);
    await output.finalize();
    const file = await destination.getFile();
    if (file.size === 0) throw new Error("The export completed without producing a file.");
    await validateExport(file, totalSeconds, includeAudio && Boolean(session.audioTrack));

    reportProgress(true);
    return {
      file,
      fileName: destination.fileName,
      savedWithPicker: destination.savedWithPicker,
      bytesWritten,
      expectedDuration: totalSeconds,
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
    try {
      await destination.writable.abort();
    } catch {
      // The output target may already have closed the file stream.
    }
    await destination.cleanup();
    throw error;
  }
}
