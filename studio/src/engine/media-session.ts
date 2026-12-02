import {
  ALL_FORMATS,
  BlobSource,
  Input,
  type InputAudioTrack,
  type InputVideoTrack,
} from "mediabunny";
import type { StudioAssetMetadata } from "../contracts/studio-project";

export const MAX_SOURCE_CACHE_BYTES = 8 * 1024 * 1024;

export type NativeVideoMetadata = {
  durationSeconds: number | null;
  width: number;
  height: number;
};

export type MediaSession = {
  file: File;
  objectUrl: string;
  input: Input | null;
  videoTrack: InputVideoTrack | null;
  audioTrack: InputAudioTrack | null;
  metadata: StudioAssetMetadata;
  canDecodeVideo: boolean;
  canDecodeAudio: boolean;
  engineError: string | null;
};

export function readNativeVideoMetadata(objectUrl: string): Promise<NativeVideoMetadata> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };

    video.onloadedmetadata = () => {
      const result = {
        durationSeconds: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null,
        width: video.videoWidth,
        height: video.videoHeight,
      };
      cleanup();
      if (result.width <= 0 || result.height <= 0) {
        reject(new Error("The browser could not read valid video dimensions."));
        return;
      }
      resolve(result);
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("This browser could not decode the selected video for preview."));
    };

    video.src = objectUrl;
    video.load();
  });
}

export async function inspectMediaFile(
  file: File,
  objectUrl: string,
  nativeMetadata: NativeVideoMetadata,
): Promise<MediaSession> {
  const fallbackMetadata: StudioAssetMetadata = {
    name: file.name,
    mimeType: file.type || "video/unknown",
    sizeBytes: file.size,
    durationSeconds: nativeMetadata.durationSeconds ?? 0,
    width: nativeMetadata.width,
    height: nativeMetadata.height,
    hasAudio: false,
  };

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file, { maxCacheSize: MAX_SOURCE_CACHE_BYTES }),
  });

  try {
    if (!(await input.canRead())) {
      input.dispose();
      return {
        file,
        objectUrl,
        input: null,
        videoTrack: null,
        audioTrack: null,
        metadata: fallbackMetadata,
        canDecodeVideo: false,
        canDecodeAudio: false,
        engineError: "The file can preview natively, but its container is not supported by the export engine.",
      };
    }

    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) {
      input.dispose();
      return {
        file,
        objectUrl,
        input: null,
        videoTrack: null,
        audioTrack: null,
        metadata: fallbackMetadata,
        canDecodeVideo: false,
        canDecodeAudio: false,
        engineError: "The media engine did not find a video track in this file.",
      };
    }

    const [audioTrack, width, height, codec, canDecodeVideo] = await Promise.all([
      input.getPrimaryAudioTrack(),
      videoTrack.getDisplayWidth(),
      videoTrack.getDisplayHeight(),
      videoTrack.getCodec(),
      videoTrack.canDecode(),
    ]);
    const canDecodeAudio = audioTrack ? await audioTrack.canDecode() : false;
    const durationSeconds = nativeMetadata.durationSeconds
      ?? await input.getDurationFromMetadata([videoTrack])
      ?? await input.computeDuration([videoTrack]);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error("The video duration could not be determined from browser metadata or the media container.");
    }

    return {
      file,
      objectUrl,
      input,
      videoTrack,
      audioTrack,
      metadata: {
        ...fallbackMetadata,
        durationSeconds,
        width,
        height,
        hasAudio: Boolean(audioTrack),
      },
      canDecodeVideo,
      canDecodeAudio,
      engineError: canDecodeVideo ? null : `The browser media engine cannot decode the ${codec ?? "unknown"} video track.`,
    };
  } catch (error) {
    input.dispose();
    return {
      file,
      objectUrl,
      input: null,
      videoTrack: null,
      audioTrack: null,
      metadata: fallbackMetadata,
      canDecodeVideo: false,
      canDecodeAudio: false,
      engineError: error instanceof Error ? error.message : "The media engine could not inspect this file.",
    };
  }
}
