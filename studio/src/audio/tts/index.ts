/**
 * Barrel export for the provider-agnostic TTS and narration timing module.
 *
 * No concrete TTS vendor, SDK, API key, or network call is bundled here.
 * Consumers inject a concrete TtsProvider at call time.
 */

/* Types */
export type {
  AudioRef,
  WordTimestamp,
  TtsOptions,
  TtsResult,
  TtsProvider,
  SentenceSegment,
  NarrationTimeline,
  MultiSceneNarration,
  NarrationOptions,
} from "./types";

export type {
  ProportionalSentence,
  SecondsSentenceSegment,
  ProportionalFallbackResult,
  SecondsSentenceSegmentResult,
} from "./fallback-alignment";

export type { TtsProviderRegistry, GuardedSynthesizeOptions } from "./provider";

/* Values (errors) */
export {
  DEFAULT_PAUSE_BETWEEN_SENTENCES_SECONDS,
  TtsError,
  TtsProviderError,
  TtsTimeoutError,
  TtsUnsupportedFormatError,
  TtsOverflowError,
} from "./types";

/* Provider */
export { ttsProviders, NullTtsProvider, synthesizeWithGuard } from "./provider";

/* Fallback alignment */
export {
  splitIntoSentences,
  proportionalSentenceSegments,
  validateWordTimestamps,
  buildSentenceSegments,
} from "./fallback-alignment";

/* Synchronization */
export { alignNarrationToScene, alignNarrationToScenes } from "./sync";

export { sceneClock } from "../../scene/animation/motion-presets";
