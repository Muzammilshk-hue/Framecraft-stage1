/**
 * TTS provider registry, a deterministic no-op provider for tests, and a
 * guarded caller that converts provider failures into typed TtsErrors.
 *
 * No concrete vendor, SDK, API key, or network call is bundled here. Consumers
 * inject a concrete TtsProvider at call time.
 */

import type { TtsOptions, TtsProvider, TtsResult } from "./types";
import {
  TtsProviderError,
  TtsTimeoutError,
  TtsError,
} from "./types";

/** Provider registry keyed by provider id. */
export class TtsProviderRegistry {
  private readonly providers = new Map<string, TtsProvider>();

  register(provider: TtsProvider): void {
    if (this.providers.has(provider.id)) {
      throw new Error(`TTS provider "${provider.id}" is already registered.`);
    }
    this.providers.set(provider.id, provider);
  }

  get(id: string): TtsProvider | undefined {
    return this.providers.get(id);
  }

  require(id: string): TtsProvider {
    const provider = this.get(id);
    if (!provider) {
      throw new Error(`TTS provider "${id}" is not registered.`);
    }
    return provider;
  }

  ids(): readonly string[] {
    return [...this.providers.keys()];
  }
}

/** Shared registry instance for the studio app. */
export const ttsProviders = new TtsProviderRegistry();

/**
 * Deterministic, no-network provider used by tests and offline previews.
 * Duration is proportional to text length; no word timestamps are supplied.
 */
export class NullTtsProvider implements TtsProvider {
  readonly id = "tts.null";
  private readonly secondsPerChar = 0.05;
  private readonly minDurationSeconds = 0.5;

  synthesize(text: string): Promise<TtsResult> {
    const charCount = text.length;
    const durationSeconds = Math.max(
      this.minDurationSeconds,
      charCount * this.secondsPerChar,
    );
    return Promise.resolve({
      audioRef: `tts.null:${hashText(text)}`,
      durationSeconds,
      provider: this.id,
      model: "null-deterministic",
      generatedAt: new Date().toISOString(),
      hasWordTimestamps: false,
    });
  }

  supportsWordTimestamps(): boolean {
    return false;
  }
}

export type GuardedSynthesizeOptions = TtsOptions & {
  /** Timeout in milliseconds. When omitted, no timeout is applied. */
  readonly timeoutMs?: number;
};

/**
 * Calls a provider with optional timeout/abort handling and maps failures to
 * typed TtsErrors. Never returns partial or corrupt timing state.
 */
export async function synthesizeWithGuard(
  provider: TtsProvider,
  text: string,
  options: GuardedSynthesizeOptions = {},
): Promise<TtsResult> {
  const { signal: externalSignal, timeoutMs, ...synthOptions } = options;

  // A pre-aborted signal must fail fast before any provider work begins.
  if (externalSignal?.aborted) {
    throw new TtsTimeoutError("TTS generation was aborted.");
  }

  const controller = new AbortController();
  const abortSignal = controller.signal;

  const abortPromise = new Promise<never>((_resolve, reject) => {
    const onAbort = () =>
      reject(new TtsTimeoutError("TTS generation was aborted.") as never);
    abortSignal.addEventListener("abort", onAbort, { once: true });
    if (externalSignal) {
      const onExternal = () =>
        reject(new TtsTimeoutError("TTS generation was aborted.") as never);
      externalSignal.addEventListener("abort", onExternal, { once: true });
      externalSignal.addEventListener("abort", () => controller.abort(), {
        once: true,
      });
    }
    return;
  });

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = timeoutMs && timeoutMs > 0
    ? new Promise<never>((_resolve, reject) => {
        timeoutId = setTimeout(
          () =>
            reject(
              new TtsTimeoutError(
                `TTS generation exceeded ${timeoutMs} ms.`,
              ) as never,
            ),
          timeoutMs,
        );
      })
    : null;

  try {
    const result = await Promise.race([
      provider.synthesize(text, { ...synthOptions, signal: abortSignal }),
      abortPromise,
      timeoutPromise,
    ].filter((p): p is Promise<TtsResult> | Promise<never> => p !== null));

    if (!result || typeof result.durationSeconds !== "number") {
      throw new TtsProviderError("Provider returned an invalid result.");
    }
    if (!Number.isFinite(result.durationSeconds) || result.durationSeconds <= 0) {
      throw new TtsProviderError(
        `Provider returned invalid durationSeconds: ${result.durationSeconds}.`,
      );
    }
    if (!result.audioRef || typeof result.audioRef !== "string") {
      throw new TtsProviderError("Provider returned an invalid audioRef.");
    }
    if (!result.provider || !result.model) {
      throw new TtsProviderError("Provider returned missing provider/model.");
    }

    return {
      ...result,
      hasWordTimestamps: Boolean(
        result.wordTimestamps && result.wordTimestamps.length > 0,
      ),
    };
  } catch (error) {
    if (error instanceof TtsError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new TtsTimeoutError("TTS generation was aborted.");
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new TtsProviderError(`TTS provider "${provider.id}" failed: ${message}`);
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
    controller.abort();
  }
}

/** Very small deterministic string hash for stable NullTtsProvider audio refs. */
function hashText(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return (hash >>> 0).toString(16);
}

export type { TtsProvider, TtsResult, TtsOptions } from "./types";
export {
  TtsError,
  TtsProviderError,
  TtsTimeoutError,
  TtsUnsupportedFormatError,
  TtsOverflowError,
} from "./types";
