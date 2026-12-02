import { DEFAULT_TIMEBASE, type MediaAsset, type MediaKind } from "../contracts/studio-project";
import { secondsToTicks } from "../contracts/timeline-validation";

const VIDEO_EXTENSIONS = ["mp4", "m4v", "mov", "webm", "mkv"];
const AUDIO_EXTENSIONS = ["mp3", "m4a", "aac", "wav", "ogg", "oga", "opus", "flac"];
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "avif", "bmp"];
const PROBE_TIMEOUT_MS = 15_000;

export type MediaMetadata = { durationSeconds?: number; width?: number; height?: number };
export type FileIdentity = Pick<File, "name" | "size" | "type" | "lastModified">;

export function classifyMediaFile(file: Pick<File, "name" | "type">): MediaKind | null {
  const type = file.type.toLowerCase();
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  if (type.startsWith("image/")) return "image";
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (VIDEO_EXTENSIONS.includes(extension)) return "video";
  if (AUDIO_EXTENSIONS.includes(extension)) return "audio";
  if (IMAGE_EXTENSIONS.includes(extension)) return "image";
  return null;
}

export function fingerprintFile(file: Pick<File, "name" | "size" | "lastModified">): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function positiveInteger(value: number | undefined): number | undefined {
  return value !== undefined && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/** Builds a schema v2 media record. Original bytes stay in the local file registry, never in the project document. */
export function buildMediaAsset(input: { id: string; file: FileIdentity; kind: MediaKind; metadata: MediaMetadata }): MediaAsset {
  let durationTicks: number | undefined;
  if (input.kind !== "image") {
    const ticks = input.metadata.durationSeconds === undefined
      ? null
      : secondsToTicks(input.metadata.durationSeconds, DEFAULT_TIMEBASE.numerator, DEFAULT_TIMEBASE.denominator);
    if (ticks === null || ticks <= 0) throw new Error("The browser could not read a positive duration for this file.");
    durationTicks = ticks;
  }
  return {
    id: input.id,
    kind: input.kind,
    name: input.file.name,
    mimeType: input.file.type || `${input.kind}/*`,
    sizeBytes: input.file.size,
    durationTicks,
    width: positiveInteger(input.metadata.width),
    height: positiveInteger(input.metadata.height),
    localRef: { storage: "browser-file", key: `asset:${input.id}`, permissionRequired: false },
    sourceFingerprint: fingerprintFile(input.file),
  };
}

/** Reads metadata through the browser's native decoders. Requires a DOM and is exercised in the app, not unit tests. */
export function probeMediaFile(file: File, kind: MediaKind): Promise<MediaMetadata> {
  const objectUrl = URL.createObjectURL(file);
  const probe = kind === "image" ? probeImage(objectUrl) : probeMediaElement(objectUrl, kind);
  return probe.finally(() => URL.revokeObjectURL(objectUrl));
}

function probeMediaElement(url: string, kind: "video" | "audio"): Promise<MediaMetadata> {
  return new Promise((resolve, reject) => {
    const media = document.createElement(kind);
    media.preload = "metadata";
    media.muted = true;
    const finish = (callback: () => void) => {
      window.clearTimeout(timeout);
      media.onloadedmetadata = null;
      media.onerror = null;
      media.removeAttribute("src");
      media.load();
      callback();
    };
    const timeout = window.setTimeout(() => finish(() => reject(new Error("Reading this file's metadata timed out."))), PROBE_TIMEOUT_MS);
    media.onloadedmetadata = () => {
      const durationSeconds = media.duration;
      const width = media instanceof HTMLVideoElement ? media.videoWidth : undefined;
      const height = media instanceof HTMLVideoElement ? media.videoHeight : undefined;
      finish(() => {
        if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
          reject(new Error("The browser could not read a finite duration for this file."));
          return;
        }
        resolve({ durationSeconds, width, height });
      });
    };
    media.onerror = () => finish(() => reject(new Error("This browser cannot decode the selected file.")));
    media.src = url;
  });
}

function probeImage(url: string): Promise<MediaMetadata> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("This browser cannot decode the selected image."));
    image.src = url;
  });
}
