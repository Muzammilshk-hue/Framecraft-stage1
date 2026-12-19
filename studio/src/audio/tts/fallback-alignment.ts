/**
 * Deterministic sentence segmentation and proportional narration fallback.
 *
 * When a TTS provider does not supply word-level timestamps, narration timing
 * is derived purely from the text: sentences are allocated speaking time
 * proportional to their character count, with explicit inter-sentence pauses.
 * Seconds are the source of truth; frame derivation happens in sync.ts.
 */

import type { NarrationOptions, WordTimestamp } from "./types";
import {
  DEFAULT_PAUSE_BETWEEN_SENTENCES_SECONDS,
  TtsUnsupportedFormatError,
} from "./types";

/**
 * Split text into sentences on sentence-boundary punctuation (. ! ?).
 * Deterministic and dependency-free. Abbreviations such as "Mr." may split;
 * this is a documented naive boundary appropriate for the MVP fallback.
 */
export function splitIntoSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

export type ProportionalSentence = {
  readonly index: number;
  readonly text: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
};

/** Sentence segment in absolute seconds, before frame derivation. */
export type SecondsSentenceSegment = {
  readonly index: number;
  readonly text: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
  /** Provider-supplied word timestamps for this segment, if any. */
  readonly wordTimestamps?: readonly WordTimestamp[];
};

export type ProportionalFallbackResult = {
  readonly segments: readonly ProportionalSentence[];
  /** Inter-sentence pause seconds accounted in the timeline. */
  readonly pauseSeconds: number;
  /** Seconds of audio not covered by any segment (trailing silence). */
  readonly trailingSilenceSeconds: number;
};

export type SecondsSentenceSegmentResult = {
  readonly segments: readonly SecondsSentenceSegment[];
  readonly pauseSeconds: number;
  readonly trailingSilenceSeconds: number;
};

/**
 * Allocate `durationSeconds` across sentences proportionally to character
 * count, reserving explicit pause time between sentences.
 *
 * Each sentence duration is computed independently from its share of the
 * speaking budget; no sentence is stretched to absorb a rounding residual.
 * The sum of speaking durations plus pauses equals durationSeconds exactly
 * (in exact arithmetic), so there is no cumulative drift and no residual.
 */
export function proportionalSentenceSegments(
  text: string,
  durationSeconds: number,
  options: NarrationOptions = {},
): ProportionalFallbackResult {
  const pause =
    options.pauseBetweenSentencesSeconds ??
    DEFAULT_PAUSE_BETWEEN_SENTENCES_SECONDS;
  const sentences = splitIntoSentences(text);

  if (durationSeconds <= 0) {
    return { segments: [], pauseSeconds: 0, trailingSilenceSeconds: 0 };
  }
  if (sentences.length === 0) {
    return {
      segments: [],
      pauseSeconds: 0,
      trailingSilenceSeconds: durationSeconds,
    };
  }
  if (sentences.length === 1) {
    return {
      segments: [
        {
          index: 0,
          text: sentences[0],
          startSeconds: 0,
          endSeconds: durationSeconds,
        },
      ],
      pauseSeconds: 0,
      trailingSilenceSeconds: 0,
    };
  }

  // Cap pause so it cannot consume the whole budget on short audio.
  const pauseCapped = Math.min(pause, durationSeconds * 0.15);
  const totalPause = pauseCapped * (sentences.length - 1);
  const speakingTotal = Math.max(0, durationSeconds - totalPause);
  const totalChars = sentences.reduce((sum, s) => sum + s.length, 0);

  const segments: ProportionalSentence[] = [];
  let cursor = 0;
  for (let i = 0; i < sentences.length; i++) {
    const startSeconds = cursor;
    // Every sentence gets its own proportional share; none absorbs a residual.
    const duration =
      totalChars > 0 ? speakingTotal * (sentences[i].length / totalChars) : 0;
    const endSeconds = startSeconds + duration;
    segments.push({ index: i, text: sentences[i], startSeconds, endSeconds });
    cursor = endSeconds + pauseCapped;
  }

  return {
    segments,
    pauseSeconds: totalPause,
    trailingSilenceSeconds: 0,
  };
}

/**
 * Build sentence-level narration segments in absolute seconds [0, durationSeconds].
 *
 * When the provider genuinely supplies word timestamps, they are validated and
 * grouped into sentences. Otherwise the deterministic proportional fallback is
 * used. This is the single place that chooses between word-level and
 * sentence-level timing.
 */
export function buildSentenceSegments(
  text: string,
  durationSeconds: number,
  options: NarrationOptions = {},
  wordTimestamps?: readonly WordTimestamp[],
): SecondsSentenceSegmentResult {
  if (wordTimestamps && wordTimestamps.length > 0) {
    validateWordTimestamps(wordTimestamps, durationSeconds);

    const sentences = splitIntoSentences(text);
    const segments: SecondsSentenceSegment[] = [];
    let wordCursor = 0;
    let lastEnd = 0;

    for (let i = 0; i < sentences.length; i++) {
      const wordCount = Math.max(1, sentences[i].split(/\s+/).length);
      const words = wordTimestamps.slice(wordCursor, wordCursor + wordCount);
      wordCursor += wordCount;

      if (words.length === 0) {
        segments.push({
          index: i,
          text: sentences[i],
          startSeconds: lastEnd,
          endSeconds: lastEnd,
          wordTimestamps: [],
        });
        continue;
      }

      const startSeconds = words[0].startSeconds;
      const endSeconds = words[words.length - 1].endSeconds;
      lastEnd = endSeconds;
      segments.push({
        index: i,
        text: sentences[i],
        startSeconds,
        endSeconds,
        wordTimestamps: words,
      });
    }

    let pauseSeconds = 0;
    for (let i = 1; i < segments.length; i++) {
      const gap = segments[i].startSeconds - segments[i - 1].endSeconds;
      if (gap > 0) pauseSeconds += gap;
    }

    const trailingSilenceSeconds = segments.length > 0
      ? Math.max(0, durationSeconds - lastEnd)
      : durationSeconds;

    return { segments, pauseSeconds, trailingSilenceSeconds };
  }

  const fallback = proportionalSentenceSegments(text, durationSeconds, options);
  return {
    segments: fallback.segments as readonly SecondsSentenceSegment[],
    pauseSeconds: fallback.pauseSeconds,
    trailingSilenceSeconds: fallback.trailingSilenceSeconds,
  };
}

/** Validate provider-supplied word timestamps. Throws TtsUnsupportedFormatError when malformed. */
export function validateWordTimestamps(
  wordTimestamps: readonly WordTimestamp[],
  durationSeconds: number,
): void {
  let previousEnd = 0;
  for (const [index, wt] of wordTimestamps.entries()) {
    const { word, startSeconds, endSeconds } = wt;
    if (typeof word !== "string" || word.length === 0) {
      throw new TtsUnsupportedFormatError(`Word timestamp[${index}] has an empty word.`);
    }
    if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
      throw new TtsUnsupportedFormatError(`Word timestamp[${index}] has non-finite time.`);
    }
    if (startSeconds < 0) {
      throw new TtsUnsupportedFormatError(`Word timestamp[${index}] startSeconds is negative.`);
    }
    if (endSeconds <= startSeconds) {
      throw new TtsUnsupportedFormatError(`Word timestamp[${index}] endSeconds must be greater than startSeconds.`);
    }
    if (endSeconds > durationSeconds + 1e-6) {
      throw new TtsUnsupportedFormatError(`Word timestamp[${index}] exceeds audio duration.`);
    }
    if (startSeconds < previousEnd - 1e-6) {
      throw new TtsUnsupportedFormatError(`Word timestamp[${index}] overlaps previous word.`);
    }
    previousEnd = endSeconds;
  }
}

export type { WordTimestamp } from "./types";
export { TtsUnsupportedFormatError } from "./types";
