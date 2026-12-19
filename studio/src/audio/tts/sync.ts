/**
 * Narration-to-scene synchronization.
 *
 * Seconds are the source of truth. Frame positions are derived independently
 * for each boundary from the existing deterministic `sceneClock` (frame 0 ->
 * 0, last frame -> durationSeconds), so no cumulative rounding drift can
 * accumulate across long narrations. Audio is never silently truncated or
 * stretched: narration longer than the combined scene duration raises
 * TtsOverflowError.
 */

import type { SceneJSON } from "../../contracts/scene-schema";
import { sceneClock } from "../../scene/animation/motion-presets";
import type {
  MultiSceneNarration,
  NarrationOptions,
  NarrationTimeline,
  SentenceSegment,
  TtsResult,
} from "./types";
import {
  buildSentenceSegments,
  type SecondsSentenceSegment,
} from "./fallback-alignment";
import { TtsError, TtsOverflowError } from "./types";

/** Derive frame boundaries independently from absolute time via the scene clock. */
function addFrames(
  segments: readonly SecondsSentenceSegment[],
  clock: ReturnType<typeof sceneClock>,
): readonly SentenceSegment[] {
  return segments.map((segment, sceneIndex) => ({
    index: sceneIndex,
    text: segment.text,
    startSeconds: segment.startSeconds,
    endSeconds: segment.endSeconds,
    startFrame: clock.frameIndexForTime(segment.startSeconds),
    endFrame: clock.frameIndexForTime(segment.endSeconds),
    wordTimestamps: segment.wordTimestamps,
  }));
}

/** Sum inter-sentence pause gaps within a sequence of segments. */
function sumPauseGaps(segments: readonly SentenceSegment[]): number {
  let pause = 0;
  for (let i = 1; i < segments.length; i++) {
    const gap = segments[i].startSeconds - segments[i - 1].endSeconds;
    if (gap > 0) pause += gap;
  }
  return pause;
}

/**
 * Synchronize narration with a single scene.
 *
 * Throws TtsOverflowError when the narration audio is longer than the scene
 * duration (never silently truncates or stretches).
 */
export function alignNarrationToScene(
  scene: SceneJSON,
  text: string,
  ttsResult: TtsResult,
  options: NarrationOptions = {},
): NarrationTimeline {
  if (!Number.isFinite(ttsResult.durationSeconds) || ttsResult.durationSeconds <= 0) {
    throw new TtsError("TTS_INVALID_DURATION", `Invalid narration duration: ${ttsResult.durationSeconds}.`);
  }

  if (ttsResult.durationSeconds > scene.durationSeconds + 1e-6) {
    throw new TtsOverflowError(
      ttsResult.durationSeconds - scene.durationSeconds,
      `Narration audio (${ttsResult.durationSeconds.toFixed(3)} s) exceeds scene "${scene.sceneId}" duration (${scene.durationSeconds.toFixed(3)} s).`,
    );
  }

  const clock = sceneClock(scene.durationSeconds, scene.frameRate);
  const { segments, pauseSeconds } =
    buildSentenceSegments(text, ttsResult.durationSeconds, {
      pauseBetweenSentencesSeconds: options.pauseBetweenSentencesSeconds,
    }, ttsResult.wordTimestamps);

  const sentenceSegments = addFrames(segments, clock);

  // Trailing silence is the scene time not covered by any narration segment.
  const lastSegmentEnd = sentenceSegments.length > 0
    ? Math.max(...sentenceSegments.map((seg) => seg.endSeconds))
    : 0;
  const trailingSilenceSeconds = Math.max(
    0,
    scene.durationSeconds - Math.min(lastSegmentEnd, scene.durationSeconds),
  );

  return {
    sceneId: scene.sceneId,
    audioRef: ttsResult.audioRef,
    durationSeconds: scene.durationSeconds,
    frameRate: scene.frameRate,
    sentenceSegments,
    trailingSilenceSeconds,
    pauseSeconds,
    hasWordTimestamps: ttsResult.hasWordTimestamps,
    sampleRate: ttsResult.sampleRate,
  };
}

/**
 * Synchronize narration across multiple sequential scenes.
 *
 * Narration segments are mapped onto the global timeline; each scene receives
 * the portion of narration overlapping its time window. When the audio is
 * shorter than the combined scene duration the remainder is trailing silence.
 * When the audio is longer, TtsOverflowError is thrown (never truncated).
 */
export function alignNarrationToScenes(
  scenes: readonly SceneJSON[],
  text: string,
  ttsResult: TtsResult,
  options: NarrationOptions = {},
): MultiSceneNarration {
  if (!Number.isFinite(ttsResult.durationSeconds) || ttsResult.durationSeconds <= 0) {
    throw new TtsError("TTS_INVALID_DURATION", `Invalid narration duration: ${ttsResult.durationSeconds}.`);
  }

  if (scenes.length === 0) {
    throw new TtsError("TTS_NO_SCENES", "No scenes provided for narration synchronization.");
  }

  for (const scene of scenes) {
    if (!Number.isFinite(scene.durationSeconds) || scene.durationSeconds <= 0) {
      throw new TtsError("TTS_INVALID_SCENE_DURATION", `Scene "${scene.sceneId}" has an invalid duration.`);
    }
  }

  const totalSceneDurationSeconds = scenes.reduce(
    (sum, scene) => sum + scene.durationSeconds,
    0,
  );

  if (ttsResult.durationSeconds > totalSceneDurationSeconds + 1e-6) {
    throw new TtsOverflowError(
      ttsResult.durationSeconds - totalSceneDurationSeconds,
      `Narration audio (${ttsResult.durationSeconds.toFixed(3)} s) exceeds combined scene duration (${totalSceneDurationSeconds.toFixed(3)} s).`,
    );
  }

  const { segments: globalSegments } = buildSentenceSegments(
    text,
    ttsResult.durationSeconds,
    {
      pauseBetweenSentencesSeconds: options.pauseBetweenSentencesSeconds,
    },
    ttsResult.wordTimestamps,
  );

  const perScene = new Map<string, NarrationTimeline>();
  const sceneIds: string[] = [];
  let offset = 0;

  for (const scene of scenes) {
    sceneIds.push(scene.sceneId);
    const clock = sceneClock(scene.durationSeconds, scene.frameRate);
    const windowStart = offset;
    const windowEnd = offset + scene.durationSeconds;

    const sceneSegments: SentenceSegment[] = [];
    let sceneCoveredEnd = 0;
    let sceneIndex = 0;

    for (const segment of globalSegments) {
      const overlapStart = Math.max(segment.startSeconds, windowStart);
      const overlapEnd = Math.min(segment.endSeconds, windowEnd);
      if (overlapEnd <= overlapStart) continue;

      const localStart = overlapStart - windowStart;
      const localEnd = overlapEnd - windowStart;
      sceneCoveredEnd = Math.max(sceneCoveredEnd, localEnd);

      sceneSegments.push({
        index: sceneIndex++,
        text: segment.text,
        startSeconds: localStart,
        endSeconds: localEnd,
        startFrame: clock.frameIndexForTime(localStart),
        endFrame: clock.frameIndexForTime(localEnd),
        wordTimestamps: segment.wordTimestamps,
      });
    }

    const trailingSilenceSeconds = Math.max(
      0,
      scene.durationSeconds - sceneCoveredEnd,
    );

    perScene.set(scene.sceneId, {
      sceneId: scene.sceneId,
      audioRef: ttsResult.audioRef,
      durationSeconds: scene.durationSeconds,
      frameRate: scene.frameRate,
      sentenceSegments: sceneSegments,
      trailingSilenceSeconds,
      pauseSeconds: sumPauseGaps(sceneSegments),
      hasWordTimestamps: ttsResult.hasWordTimestamps,
      sampleRate: ttsResult.sampleRate,
    });

    offset = windowEnd;
  }

  const overflowSeconds = Math.max(
    0,
    ttsResult.durationSeconds - totalSceneDurationSeconds,
  );
  const fitsWithinScenes = overflowSeconds === 0;

  return {
    sceneIds,
    audioRef: ttsResult.audioRef,
    durationSeconds: ttsResult.durationSeconds,
    totalSceneDurationSeconds,
    fitsWithinScenes,
    overflowSeconds,
    perScene,
  };
}

export type {
  AudioRef,
  MultiSceneNarration,
  NarrationTimeline,
  SentenceSegment,
  TtsResult,
} from "./types";
export { sceneClock } from "../../scene/animation/motion-presets";
