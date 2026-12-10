import { describe, expect, it } from "vitest";
import { buildMediaAsset } from "../src/core/media-import";

const file = {
  name: "source.mp4",
  size: 1024,
  type: "video/mp4",
  lastModified: 1,
};

describe("media import metadata", () => {
  it("carries detected audio presence from a video container into the asset", () => {
    const asset = buildMediaAsset({
      id: "asset-with-audio",
      file,
      kind: "video",
      metadata: { durationSeconds: 2, width: 1280, height: 720, hasAudio: true },
    });

    expect(asset.hasAudio).toBe(true);
  });

  it("records silent video so the export mixer does not expect an audio track", () => {
    const asset = buildMediaAsset({
      id: "asset-silent",
      file,
      kind: "video",
      metadata: { durationSeconds: 2, width: 1280, height: 720, hasAudio: false },
    });

    expect(asset.hasAudio).toBe(false);
  });

  it("always marks audio media as audible", () => {
    const asset = buildMediaAsset({
      id: "asset-audio",
      file: { ...file, name: "music.mp3", type: "audio/mpeg" },
      kind: "audio",
      metadata: { durationSeconds: 3 },
    });

    expect(asset.hasAudio).toBe(true);
  });
});
