import {
  ALL_FORMATS,
  AudioBufferSink,
  BlobSource,
  Input,
  type InputAudioTrack,
} from "mediabunny";
import type { StudioProjectContract } from "../contracts/studio-project";
import { clipAudioWindow } from "../core/composition";
import { audioLayers, TICKS_PER_SECOND, timelineEndTick } from "../core/timeline-queries";
import { MAX_SOURCE_CACHE_BYTES } from "./media-session";
import type { ResolveAssetFile } from "./timeline-renderer";

const AUDIO_SAMPLE_RATE = 48_000;
const AUDIO_CHANNELS = 2;

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Export cancelled.", "AbortError");
}

type OpenedAudioSource = {
  input: Input;
  track: InputAudioTrack;
  sink: AudioBufferSink;
};

/**
 * Renders all audible timeline clips into one stereo buffer using the Web Audio
 * graph. The media engine decodes bounded audio buffers, Web Audio applies
 * playback rate, gain, fades and sync offsets, then the muxer encodes one AAC track.
 */
export async function mixProjectAudio(options: {
  project: StudioProjectContract;
  resolveAssetFile: ResolveAssetFile;
  signal: AbortSignal;
}): Promise<AudioBuffer | null> {
  const { project, resolveAssetFile, signal } = options;
  const layers = audioLayers(project);
  if (layers.length === 0) return null;
  const durationSeconds = timelineEndTick(project) / TICKS_PER_SECOND;
  if (durationSeconds <= 0) return null;
  if (typeof OfflineAudioContext === "undefined") {
    throw new Error("This browser cannot mix timeline audio for export.");
  }

  const frameCount = Math.max(1, Math.ceil(durationSeconds * AUDIO_SAMPLE_RATE));
  const context = new OfflineAudioContext(AUDIO_CHANNELS, frameCount, AUDIO_SAMPLE_RATE);
  const opened = new Map<string, OpenedAudioSource | null>();
  let scheduledBuffers = 0;

  const openAudioSource = async (assetId: string, assetName: string): Promise<OpenedAudioSource | null> => {
    if (opened.has(assetId)) return opened.get(assetId) ?? null;
    const file = await resolveAssetFile(assetId);
    if (!file) throw new Error(`The audio source "${assetName}" is missing. Relink it before exporting.`);
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file, { maxCacheSize: MAX_SOURCE_CACHE_BYTES }) });
    try {
      if (!(await input.canRead())) throw new Error("the container could not be read");
      const track = await input.getPrimaryAudioTrack();
      if (!track || !(await track.canDecode())) throw new Error("the audio track could not be decoded");
      const result = { input, track, sink: new AudioBufferSink(track) };
      opened.set(assetId, result);
      return result;
    } catch (error) {
      input.dispose();
      opened.set(assetId, null);
      throw new Error(`The audio in "${assetName}" could not be decoded in this browser${error instanceof Error ? ` (${error.message})` : ""}.`);
    }
  };

  try {
    for (const { clip, asset } of layers) {
      throwIfAborted(signal);
      const source = await openAudioSource(asset.id, asset.name);
      if (!source) continue;

      const window = clipAudioWindow(clip);
      if (!window) continue;
      const { sourceStartSeconds, sourceEndSeconds, outputStartSeconds, outputEndSeconds, playbackRate } = window;
      const audibleDuration = Math.max(0, outputEndSeconds - outputStartSeconds);
      const fadeIn = Math.min((clip.audio?.fadeInTicks ?? 0) / TICKS_PER_SECOND, audibleDuration);
      const fadeOut = Math.min((clip.audio?.fadeOutTicks ?? 0) / TICKS_PER_SECOND, audibleDuration);
      const gainValue = clip.audio?.gain ?? 1;
      const gain = context.createGain();
      if (fadeIn > 0) {
        gain.gain.setValueAtTime(0, outputStartSeconds);
        gain.gain.linearRampToValueAtTime(gainValue, outputStartSeconds + fadeIn);
      } else {
        gain.gain.setValueAtTime(gainValue, outputStartSeconds);
      }
      if (fadeOut > 0) {
        gain.gain.setValueAtTime(gainValue, Math.max(outputStartSeconds + fadeIn, outputEndSeconds - fadeOut));
        gain.gain.linearRampToValueAtTime(0, outputEndSeconds);
      }
      gain.connect(context.destination);

      for await (const wrapped of source.sink.buffers(sourceStartSeconds, sourceEndSeconds)) {
        throwIfAborted(signal);
        const bufferStart = Math.max(wrapped.timestamp, sourceStartSeconds);
        const bufferEnd = Math.min(wrapped.timestamp + wrapped.duration, sourceEndSeconds);
        if (bufferEnd <= bufferStart) continue;
        const node = context.createBufferSource();
        node.buffer = wrapped.buffer;
        node.playbackRate.value = playbackRate;
        node.connect(gain);
        node.start(
          outputStartSeconds + (bufferStart - sourceStartSeconds) / playbackRate,
          bufferStart - wrapped.timestamp,
          bufferEnd - bufferStart,
        );
        scheduledBuffers += 1;
      }
    }

    throwIfAborted(signal);
    if (scheduledBuffers === 0) return null;
    return await context.startRendering();
  } finally {
    for (const source of opened.values()) source?.input.dispose();
  }
}
