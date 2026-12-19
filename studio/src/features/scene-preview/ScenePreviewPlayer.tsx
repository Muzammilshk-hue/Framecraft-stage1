/**
 * Interactive scene-preview player.
 *
 * Wraps the Build A `ScenePreview` renderer and adds deterministic playback
 * controls (play, pause, restart, frame seeking) driven by the existing
 * `sceneClock`. Preview playback state is kept entirely separate from the
 * video-editor timeline. No `Date.now`, no duplicated clock, no competing
 * renderer.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { sceneClock, type AnimationEngineOptions, type SceneClock } from "../../scene/animation";
import { ScenePreview } from "./ScenePreview";
import type { SceneJSON } from "../../contracts/scene-schema";
/** Clamp a frame index into the valid [0, frameCount - 1] range. */
export function clampFrameIndex(index: number, frameCount: number): number {
  return Math.min(Math.max(index, 0), Math.max(frameCount - 1, 0));
}

/**
 * Advance the playhead by elapsed seconds deterministically.
 * Stops exactly at the last frame and reports whether the endpoint was reached.
 */
export interface PlayheadAdvance {
  nextIndex: number;
  reachedEnd: boolean;
}

export function advancePlayhead(
  currentIndex: number,
  elapsedSeconds: number,
  frameRate: number,
  frameCount: number,
): PlayheadAdvance {
  const advance = Math.max(0, Math.floor(elapsedSeconds * frameRate));
  if (advance <= 0) return { nextIndex: currentIndex, reachedEnd: false };
  const next = Math.min(currentIndex + advance, frameCount - 1);
  return { nextIndex: next, reachedEnd: next >= frameCount - 1 };
}

export type ScenePreviewPlayerProps = {
  /** Validated SceneJSON only; null renders the empty state. */
  scene: SceneJSON | null;
  /** Fired when the user requests the built-in demonstration scene. */
  onLoadSample?: () => void;
};

/**
 * Renders a single scene frame with playback controls. Invalid scenes are
 * handled safely via the Build A `ScenePreview` fallback UI; this player
 * never lets a scene error escape the preview boundary.
 */
export function ScenePreviewPlayer({ scene, onLoadSample }: ScenePreviewPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const frameIndexRef = useRef(0);
  frameIndexRef.current = frameIndex;

  const clock = useMemo<SceneClock | null>(() => {
    if (!scene) return null;
    return sceneClock(scene.durationSeconds, scene.frameRate);
  }, [scene]);
  const frameCount = clock ? clock.frameCount : 0;

  /** Applied while playing so the sample scene visibly animates (prop bobs). */
  const demoOptions = useMemo<AnimationEngineOptions | undefined>(() => {
    if (!scene || !isPlaying || scene.elements.length < 2) return undefined;
    const progress = clock!.progressForFrame(frameIndex);
    return {
      elementPresets: [
        { elementIndex: 1, presetId: "bob", config: { amplitude: 12, frequency: 2 }, progress },
      ],
    };
  }, [scene, isPlaying, frameIndex, clock]);

  const stop = useCallback(() => {
    setIsPlaying(false);
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  const restart = useCallback(() => {
    stop();
    setFrameIndex(0);
  }, [stop]);

  const seek = useCallback(
    (index: number) => {
      stop();
      setFrameIndex(clampFrameIndex(index, frameCount));
    },
    [frameCount, stop],
  );

  const togglePlay = useCallback(() => {
    if (!scene || frameCount <= 0) return;
    if (isPlaying) {
      stop();
    } else {
      setIsPlaying(true);
      lastTimeRef.current = performance.now();
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [scene, frameCount, isPlaying, stop]);

  const tick = useCallback(
    (now: number) => {
      if (!isPlaying || !scene || !clock) return;
      const elapsed = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;
      const { nextIndex, reachedEnd } = advancePlayhead(
        frameIndexRef.current,
        elapsed,
        scene.frameRate,
        frameCount,
      );
      setFrameIndex(nextIndex);
      frameIndexRef.current = nextIndex;
      if (reachedEnd) {
        stop();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    },
    [isPlaying, scene, clock, frameCount, stop],
  );

  useEffect(() => {
    if (!isPlaying) return;
    lastTimeRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
  }, [isPlaying, tick]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  if (!scene || !clock) {
    return (
      <section className="scene-preview-player scene-preview-player--empty">
        <p className="scene-preview-player__hint">No scene loaded.</p>
        {onLoadSample ? (
          <button type="button" className="button button-gold" onClick={onLoadSample}>
            Load Sample Scene
          </button>
        ) : null}
      </section>
    );
  }

  const currentTime = clock.timeForFrame(frameIndex);
  const totalTime = scene.durationSeconds;
  const progress = clock.progressForFrame(frameIndex);

  return (
    <section className="scene-preview-player">
      <ScenePreview scene={scene} frameIndex={frameIndex} options={demoOptions} />
      <div className="scene-preview-player__bar">
        <div className="scene-preview-player__controls">
          <button
            type="button"
            className="button button-subtle"
            aria-pressed={isPlaying}
            onClick={togglePlay}
            disabled={frameCount <= 0}
          >
            {isPlaying ? "⏸ Pause" : "▶ Play"}
          </button>
          <button type="button" className="button button-subtle" onClick={restart} disabled={frameCount <= 0 || frameIndex === 0}>
            ↻ Restart
          </button>
          <button
            type="button"
            className="button button-subtle"
            onClick={() => seek(frameIndex - 1)}
            disabled={frameCount <= 0 || frameIndex <= 0}
          >
            ‹ Frame
          </button>
          <button
            type="button"
            className="button button-subtle"
            onClick={() => seek(frameIndex + 1)}
            disabled={frameCount <= 0 || frameIndex >= frameCount - 1}
          >
            Frame ›
          </button>
        </div>
        <div className="scene-preview-player__seek">
          <input
            type="range"
            min={0}
            max={Math.max(frameCount - 1, 0)}
            value={frameIndex}
            onChange={(event) => seek(Number(event.target.value))}
            disabled={frameCount <= 0}
          />
        </div>
        <div className="scene-preview-player__time">
          <span className="scene-preview-player__time-label">{currentTime.toFixed(2)} s / {totalTime.toFixed(2)} s</span>
          <span className="scene-preview-player__time-label">frame {frameIndex} / {Math.max(frameCount - 1, 0)}</span>
          <span
            className="scene-preview-player__progress"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>
    </section>
  );
}
