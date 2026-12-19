import { describe, expect, it } from "vitest";
import { parseSceneJSON, safeParseSceneJSON } from "../src/contracts/scene-validation.zod";
import { sceneClock } from "../src/scene/animation/motion-presets";
import { TtsProviderRegistry } from "../src/audio/tts/provider";
import {
  NullTtsProvider,
  synthesizeWithGuard,
  TtsProviderError,
  TtsTimeoutError,
  TtsUnsupportedFormatError,
  TtsOverflowError,
  splitIntoSentences,
  proportionalSentenceSegments,
  validateWordTimestamps,
  buildSentenceSegments,
  alignNarrationToScene,
  alignNarrationToScenes,
  DEFAULT_PAUSE_BETWEEN_SENTENCES_SECONDS,
} from "../src/audio/tts";
import type { SceneJSON } from "../src/contracts/scene-schema";
import type { TtsProvider, TtsResult } from "../src/audio/tts";

function makeScene(
  sceneId: string,
  durationSeconds: number,
  frameRate = 24,
): SceneJSON {
  return parseSceneJSON({
    schemaVersion: 1,
    sceneId,
    title: `Scene ${sceneId}`,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    durationSeconds,
    frameRate,
    canvas: {
      width: 1920,
      height: 1080,
      aspectPreset: "16:9",
      background: "#0A0A2C",
    },
    layers: [{ id: "layer-1", name: "Main", visible: true, locked: false }],
    elements: [],
  });
}

function ttsResult(durationSeconds: number): TtsResult {
  return {
    audioRef: `ref-${durationSeconds}`,
    durationSeconds,
    provider: "tts.test",
    model: "test",
    generatedAt: "2026-01-01T00:00:00.000Z",
    hasWordTimestamps: false,
  };
}

describe("TtsProviderRegistry", () => {
  it("registers, gets, and lists providers", () => {
    const registry = new TtsProviderRegistry();
    registry.register(new NullTtsProvider());
    expect(registry.get("tts.null")).toBeInstanceOf(NullTtsProvider);
    expect(registry.ids()).toContain("tts.null");
  });

  it("rejects duplicate registration", () => {
    const registry = new TtsProviderRegistry();
    registry.register(new NullTtsProvider());
    expect(() => registry.register(new NullTtsProvider())).toThrow();
  });

  it("require throws for unknown provider", () => {
    const registry = new TtsProviderRegistry();
    expect(() => registry.require("tts.missing")).toThrow();
  });
});

describe("NullTtsProvider", () => {
  const provider = new NullTtsProvider();

  it("produces a deterministic result with no word timestamps", async () => {
    const result = await provider.synthesize("Hello world.");
    expect(result.durationSeconds).toBeGreaterThan(0);
    expect(result.hasWordTimestamps).toBe(false);
    expect(result.audioRef).toBeTruthy();
    expect(result.provider).toBe("tts.null");
  });

  it("is deterministic for identical text", async () => {
    const a = await provider.synthesize("Same text.");
    const b = await provider.synthesize("Same text.");
    expect(a.audioRef).toBe(b.audioRef);
    expect(a.durationSeconds).toBe(b.durationSeconds);
  });

  it("enforces a minimum duration", async () => {
    const result = await provider.synthesize("x");
    expect(result.durationSeconds).toBeGreaterThanOrEqual(0.5);
  });
});

describe("synthesizeWithGuard", () => {
  it("passes through a valid provider result", async () => {
    const result = await synthesizeWithGuard(new NullTtsProvider(), "Hi.");
    expect(result.durationSeconds).toBeGreaterThan(0);
    expect(result.hasWordTimestamps).toBe(false);
  });

  it("wraps provider failures in TtsProviderError", async () => {
    const provider: TtsProvider = {
      id: "tts.bad",
      synthesize: async () => {
        throw new Error("boom");
      },
      supportsWordTimestamps: () => false,
    };
    await expect(synthesizeWithGuard(provider, "x")).rejects.toBeInstanceOf(
      TtsProviderError,
    );
  });

  it("rejects invalid duration from provider", async () => {
    const provider: TtsProvider = {
      id: "tts.bad-duration",
      synthesize: async () => ({
        audioRef: "ref",
        durationSeconds: -1,
        provider: "x",
        model: "y",
        generatedAt: "2026-01-01T00:00:00.000Z",
        hasWordTimestamps: false,
      }),
      supportsWordTimestamps: () => false,
    };
    await expect(synthesizeWithGuard(provider, "x")).rejects.toBeInstanceOf(
      TtsProviderError,
    );
  });

  it("fails fast on a pre-aborted signal", async () => {
    const controller = new AbortController();
    controller.abort();
    const provider: TtsProvider = {
      id: "tts.abort",
      synthesize: async () => ttsResult(1),
      supportsWordTimestamps: () => false,
    };
    await expect(
      synthesizeWithGuard(provider, "x", { signal: controller.signal }),
    ).rejects.toBeInstanceOf(TtsTimeoutError);
  });

  it("applies a timeout", async () => {
    const provider: TtsProvider = {
      id: "tts.slow",
      synthesize: async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return ttsResult(1);
      },
      supportsWordTimestamps: () => false,
    };
    await expect(
      synthesizeWithGuard(provider, "x", { timeoutMs: 10 }),
    ).rejects.toBeInstanceOf(TtsTimeoutError);
  });
});

describe("splitIntoSentences", () => {
  it("splits on sentence-boundary punctuation", () => {
    expect(splitIntoSentences("Hello world. How are you? Fine!")).toEqual([
      "Hello world.",
      "How are you?",
      "Fine!",
    ]);
  });

  it("trims and drops empty input", () => {
    expect(splitIntoSentences("")).toEqual([]);
    expect(splitIntoSentences("   ")).toEqual([]);
  });
});

describe("proportionalSentenceSegments", () => {
  it("allocates the full duration to a single sentence", () => {
    const result = proportionalSentenceSegments("Only one.", 4);
    expect(result.segments).toHaveLength(1);
    expect(result.segments[0].startSeconds).toBe(0);
    expect(result.segments[0].endSeconds).toBe(4);
    expect(result.trailingSilenceSeconds).toBe(0);
    expect(result.pauseSeconds).toBe(0);
  });

  it("sums speaking time plus pauses to exactly the duration (no drift)", () => {
    const result = proportionalSentenceSegments("A. B.", 2);
    const total = result.segments.reduce(
      (sum, s) => sum + (s.endSeconds - s.startSeconds),
      0,
    );
    expect(total + result.pauseSeconds).toBeCloseTo(2, 6);
    expect(result.trailingSilenceSeconds).toBe(0);
  });

  it("allocates time proportional to character count", () => {
    const result = proportionalSentenceSegments("Long sentence here. Short.", 10);
    const long = result.segments[0];
    const short = result.segments[1];
    expect(long.endSeconds - long.startSeconds).toBeGreaterThan(
      short.endSeconds - short.startSeconds,
    );
  });

  it("handles empty text", () => {
    const result = proportionalSentenceSegments("", 3);
    expect(result.segments).toHaveLength(0);
    expect(result.trailingSilenceSeconds).toBe(3);
  });
});

describe("validateWordTimestamps", () => {
  const valid = [
    { word: "Hello", startSeconds: 0, endSeconds: 0.5 },
    { word: "world", startSeconds: 0.5, endSeconds: 1.0 },
  ];

  it("accepts valid word timestamps", () => {
    expect(() => validateWordTimestamps(valid, 2)).not.toThrow();
  });

  it("rejects an empty word", () => {
    expect(() =>
      validateWordTimestamps([{ word: "", startSeconds: 0, endSeconds: 0.5 }], 2),
    ).toThrow(TtsUnsupportedFormatError);
  });

  it("rejects negative start", () => {
    expect(() =>
      validateWordTimestamps(
        [{ word: "x", startSeconds: -0.1, endSeconds: 0.2 }],
        2,
      ),
    ).toThrow(TtsUnsupportedFormatError);
  });

  it("rejects end not greater than start", () => {
    expect(() =>
      validateWordTimestamps(
        [{ word: "x", startSeconds: 0.5, endSeconds: 0.5 }],
        2,
      ),
    ).toThrow(TtsUnsupportedFormatError);
  });

  it("rejects times exceeding duration", () => {
    expect(() =>
      validateWordTimestamps(
        [{ word: "x", startSeconds: 1.5, endSeconds: 2.5 }],
        2,
      ),
    ).toThrow(TtsUnsupportedFormatError);
  });

  it("rejects overlapping words", () => {
    expect(() =>
      validateWordTimestamps(
        [
          { word: "a", startSeconds: 0, endSeconds: 1 },
          { word: "b", startSeconds: 0.5, endSeconds: 1.5 },
        ],
        2,
      ),
    ).toThrow(TtsUnsupportedFormatError);
  });
});

describe("buildSentenceSegments", () => {
  it("uses proportional fallback when no word timestamps are supplied", () => {
    const result = buildSentenceSegments("A. B.", 2);
    expect(result.segments).toHaveLength(2);
    expect(result.segments[0].wordTimestamps).toBeUndefined();
  });

  it("groups provider word timestamps into sentences", () => {
    const words = [
      { word: "Hello", startSeconds: 0, endSeconds: 0.5 },
      { word: "world", startSeconds: 0.5, endSeconds: 1.0 },
      { word: "Foo", startSeconds: 1.2, endSeconds: 1.7 },
      { word: "bar", startSeconds: 1.7, endSeconds: 2.2 },
    ];
    const result = buildSentenceSegments("Hello world. Foo bar.", 2.2, {}, words);
    expect(result.segments).toHaveLength(2);
    expect(result.segments[0].startSeconds).toBe(0);
    expect(result.segments[0].endSeconds).toBe(1.0);
    expect(result.segments[1].startSeconds).toBe(1.2);
    expect(result.segments[1].endSeconds).toBe(2.2);
    expect(result.segments[0].wordTimestamps).toHaveLength(2);
    expect(result.trailingSilenceSeconds).toBe(0);
  });

  it("reports trailing silence when words end before duration", () => {
    const words = [{ word: "Hi", startSeconds: 0, endSeconds: 0.5 }];
    const result = buildSentenceSegments("Hi.", 2, {}, words);
    expect(result.trailingSilenceSeconds).toBeCloseTo(1.5, 6);
  });

  it("throws TtsUnsupportedFormatError for malformed word timestamps", () => {
    const words = [{ word: "x", startSeconds: 0, endSeconds: 5 }];
    expect(() => buildSentenceSegments("x.", 2, {}, words)).toThrow(
      TtsUnsupportedFormatError,
    );
  });
});

describe("alignNarrationToScene", () => {
  it("maps narration to a single scene with independent frame boundaries", () => {
    const scene = makeScene("s1", 5);
    const result = alignNarrationToScene(scene, "Hello world.", ttsResult(2));

    expect(result.sceneId).toBe("s1");
    expect(result.durationSeconds).toBe(5);
    expect(result.sentenceSegments.length).toBeGreaterThan(0);
    const last = result.sentenceSegments[result.sentenceSegments.length - 1];
    expect(last.endFrame).toBeLessThanOrEqual(
      Math.max(1, Math.round(5 * 24)) - 1,
    );
  });

  it("derives each frame boundary independently from absolute time", () => {
    const scene = makeScene("s2", 4);
    const clock = sceneClock(4, 24);
    const result = alignNarrationToScene(scene, "One. Two.", ttsResult(2));

    for (const seg of result.sentenceSegments) {
      expect(seg.startFrame).toBe(clock.frameIndexForTime(seg.startSeconds));
      expect(seg.endFrame).toBe(clock.frameIndexForTime(seg.endSeconds));
    }
  });

  it("reports trailing silence when audio is shorter than the scene", () => {
    const scene = makeScene("s3", 5);
    const result = alignNarrationToScene(scene, "Hi.", ttsResult(0.5));
    expect(result.trailingSilenceSeconds).toBeCloseTo(4.5, 6);
  });

  it("throws TtsOverflowError when audio is longer than the scene", () => {
    const scene = makeScene("s4", 2);
    expect(() =>
      alignNarrationToScene(
        scene,
        "A very long piece of narration text that will exceed the short scene duration.",
        ttsResult(10),
      ),
    ).toThrow(TtsOverflowError);
  });
});

describe("alignNarrationToScenes", () => {
  it("distributes narration across multiple sequential scenes", () => {
    const scenes = [makeScene("m1", 3), makeScene("m2", 2)];
    const text = "First scene narration. Second scene narration.";
    const result = alignNarrationToScenes(scenes, text, ttsResult(4));

    expect(result.sceneIds).toEqual(["m1", "m2"]);
    expect(result.totalSceneDurationSeconds).toBe(5);
    expect(result.durationSeconds).toBe(4);
    expect(result.fitsWithinScenes).toBe(true);
    expect(result.overflowSeconds).toBe(0);
    expect(result.perScene.has("m1")).toBe(true);
    expect(result.perScene.has("m2")).toBe(true);
  });

  it("throws TtsOverflowError when audio exceeds combined scene duration", () => {
    const scenes = [makeScene("o1", 2), makeScene("o2", 2)];
    expect(() =>
      alignNarrationToScenes(
        scenes,
        "A very long narration text that definitely exceeds the total combined duration of these two short scenes.",
        ttsResult(10),
      ),
    ).toThrow(TtsOverflowError);
  });

  it("reports trailing silence when audio is shorter than combined scenes", () => {
    const scenes = [makeScene("t1", 5), makeScene("t2", 5)];
    const result = alignNarrationToScenes(scenes, "Short.", ttsResult(1));
    expect(result.fitsWithinScenes).toBe(true);
    expect(result.overflowSeconds).toBe(0);
    const lastScene = result.perScene.get("t2")!;
    expect(lastScene.trailingSilenceSeconds).toBeGreaterThan(0);
  });
});

describe("DEFAULT_PAUSE_BETWEEN_SENTENCES_SECONDS", () => {
  it("is a positive constant", () => {
    expect(DEFAULT_PAUSE_BETWEEN_SENTENCES_SECONDS).toBeGreaterThan(0);
  });
});

describe("SceneJSON backward compatibility", () => {
  it("still parses a scene without audio (schema unchanged)", () => {
    const scene = makeScene("bc1", 5);
    const parsed = safeParseSceneJSON(scene);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.audio).toBeUndefined();
  });

  it("still parses a scene with the optional audio block", () => {
    const base = makeScene("bc2", 5);
    const withAudio = { ...base, audio: { enabled: true, trackId: "track-1", gain: 1 } };
    const parsed = safeParseSceneJSON(withAudio);
    expect(parsed.success).toBe(true);
  });
});
