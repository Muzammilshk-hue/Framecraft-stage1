export type MemorySnapshot = {
  usedBytes: number | null;
  source: "user-agent" | "js-heap" | "unavailable";
  deviceMemoryHintGb: number | null;
};

export type PlaybackSnapshot = {
  totalFrames: number | null;
  droppedFrames: number | null;
  droppedPercent: number | null;
};

type ExtendedPerformance = Performance & {
  memory?: { usedJSHeapSize?: number };
  measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>;
};

type ExtendedNavigator = Navigator & { deviceMemory?: number };

export async function readMemorySnapshot(): Promise<MemorySnapshot> {
  const performanceApi = performance as ExtendedPerformance;
  const deviceMemoryHintGb = (navigator as ExtendedNavigator).deviceMemory ?? null;

  if (typeof performanceApi.measureUserAgentSpecificMemory === "function") {
    try {
      const result = await performanceApi.measureUserAgentSpecificMemory();
      return { usedBytes: result.bytes, source: "user-agent", deviceMemoryHintGb };
    } catch {
      // The user-agent memory API can be present but unavailable outside an isolated context.
    }
  }

  const usedBytes = performanceApi.memory?.usedJSHeapSize;
  if (typeof usedBytes === "number") return { usedBytes, source: "js-heap", deviceMemoryHintGb };
  return { usedBytes: null, source: "unavailable", deviceMemoryHintGb };
}

export function readPlaybackSnapshot(video: HTMLVideoElement): PlaybackSnapshot {
  if (typeof video.getVideoPlaybackQuality !== "function") {
    return { totalFrames: null, droppedFrames: null, droppedPercent: null };
  }

  const quality = video.getVideoPlaybackQuality();
  const totalFrames = quality.totalVideoFrames;
  const droppedFrames = quality.droppedVideoFrames;
  return {
    totalFrames,
    droppedFrames,
    droppedPercent: totalFrames > 0 ? (droppedFrames / totalFrames) * 100 : 0,
  };
}

export function formatMemory(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return "Not exposed by this browser";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
