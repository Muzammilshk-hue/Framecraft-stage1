/**
 * Provider-agnostic TTS / narration timing types.
 *
 * Seconds are the source of truth for all audio timing. Frame positions are
 * derived separately from the existing deterministic `sceneClock`. No concrete
 * TTS vendor, SDK, API key, or pricing is assumed here.
 */

import type { SceneJSON } from "../../contracts/scene-schema";

/** Opaque reference to generated audio. Not assumed to be an AssetRegistry key. */
export type AudioRef = string;

/** A single word with provider-supplied timing. */
export type WordTimestamp = {
  /** The spoken word text. */
  readonly word: string;
  /** Start time in seconds (>= 0). */
  readonly startSeconds: number;
  /** End time in seconds (> startSeconds). */
  readonly endSeconds: number;
};

/** Normalized result from any TtsProvider. */
export type TtsResult = {
  /** Opaque reference to the generated audio (consumer registers/stores it). */
  readonly audioRef: AudioRef;
  /** Final rendered audio duration in seconds (finite, > 0). */
  readonly durationSeconds: number;
  /**
   * Word-level timestamps, present ONLY when the provider genuinely supplies
   * them. Absent (undefined) when the provider does not support word timing.
   */
  readonly wordTimestamps?: readonly WordTimestamp[];
  readonly provider: string;
  readonly model: string;
  /** ISO-8601 generation timestamp. */
  readonly generatedAt: string;
  readonly hasWordTimestamps: boolean;
  readonly sampleRate?: number;
};

/** Injectable TTS provider interface. Consumers supply a concrete provider. */
export interface TtsProvider {
  readonly id: string;
  synthesize(text: string, options?: TtsOptions): Promise<TtsResult>;
  /** Whether this provider genuinely supplies word-level timestamps. */
  supportsWordTimestamps(): boolean;
  /** Optional cost estimate in an arbitrary unit; null when unknown. */
  estimateCost?(text: string): number | null;
}

export type TtsOptions = {
  readonly voice?: string;
  readonly sampleRate?: number;
  readonly signal?: AbortSignal;
};

/** One sentence-level narration segment within a scene timeline. */
export type SentenceSegment = {
  readonly index: number;
  readonly text: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly startFrame: number;
  readonly endFrame: number;
  /** Provider-supplied word timestamps for this segment, if any. */
  readonly wordTimestamps?: readonly WordTimestamp[];
};

/** Narration timing for a single scene (seconds source of truth, frames derived). */
export type NarrationTimeline = {
  readonly sceneId: string;
  readonly audioRef: AudioRef;
  /** Full scene duration in seconds (from SceneJSON). */
  readonly durationSeconds: number;
  readonly frameRate: number;
  readonly sentenceSegments: readonly SentenceSegment[];
  /** Seconds of audio not covered by any segment (trailing silence). */
  readonly trailingSilenceSeconds: number;
  /** Inter-sentence pause seconds accounted in this timeline. */
  readonly pauseSeconds: number;
  readonly hasWordTimestamps: boolean;
  readonly sampleRate?: number;
};

/** Narration synchronized across multiple sequential scenes. */
export type MultiSceneNarration = {
  readonly sceneIds: readonly string[];
  readonly audioRef: AudioRef;
  /** TTS audio duration in seconds. */
  readonly durationSeconds: number;
  /** Combined duration of all scenes in seconds. */
  readonly totalSceneDurationSeconds: number;
  /** True when audio duration <= combined scene duration. */
  readonly fitsWithinScenes: boolean;
  /** Seconds of audio exceeding combined scene duration (0 when it fits). */
  readonly overflowSeconds: number;
  readonly perScene: ReadonlyMap<string, NarrationTimeline>;
};

/** Options shared by alignment functions. */
export type NarrationOptions = {
  /** Seconds of pause inserted between sentences in proportional fallback. */
  readonly pauseBetweenSentencesSeconds?: number;
};

export const DEFAULT_PAUSE_BETWEEN_SENTENCES_SECONDS = 0.3;

/** Base typed error for all TTS / narration failures. */
export class TtsError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "TtsError";
    this.code = code;
  }
}

/** The underlying TTS provider call failed. */
export class TtsProviderError extends TtsError {
  constructor(message?: string) {
    super("TTS_PROVIDER_ERROR", message ?? "TTS provider failed.");
    this.name = "TtsProviderError";
  }
}

/** The provider call exceeded its timeout or was aborted. */
export class TtsTimeoutError extends TtsError {
  constructor(message?: string) {
    super("TTS_TIMEOUT_ERROR", message ?? "TTS generation timed out or was aborted.");
    this.name = "TtsTimeoutError";
  }
}

/** The provider returned timestamps in an unsupported / malformed format. */
export class TtsUnsupportedFormatError extends TtsError {
  constructor(message?: string) {
    super("TTS_UNSUPPORTED_FORMAT", message ?? "Provider returned unsupported timestamp format.");
    this.name = "TtsUnsupportedFormatError";
  }
}

/** Narration audio is longer than the combined scene duration. Never silently truncated. */
export class TtsOverflowError extends TtsError {
  constructor(public readonly overflowSeconds: number, message?: string) {
    super("TTS_OVERFLOW_ERROR", message ?? `Narration audio exceeds combined scene duration by ${overflowSeconds.toFixed(3)} s.`);
    this.name = "TtsOverflowError";
  }
}

export type { SceneJSON };
