import { describe, expect, it } from "vitest";
import { migrateProjectV1 } from "../src/contracts/migrate-project";
import { validateStudioProject } from "../src/contracts/studio-project-validation";
import { validateTimeline, secondsToTicks, ticksToSeconds } from "../src/contracts/timeline-validation";
import type { LegacyStudioProjectV1, StudioProjectContract } from "../src/contracts/studio-project";

const legacyProject: LegacyStudioProjectV1 = {
  schemaVersion: 1,
  asset: { name: "trip.mp4", mimeType: "video/mp4", sizeBytes: 900, durationSeconds: 20, width: 1920, height: 1080, hasAudio: true },
  segments: [
    { id: "cut-a", sourceStart: 2.125, sourceEnd: 8.5 },
    { id: "cut-b", sourceStart: 12, sourceEnd: 17.25 },
  ],
};

function validProject(): StudioProjectContract {
  const result = migrateProjectV1(legacyProject, { projectId: "project-test", now: "2026-01-01T00:00:00.000Z" });
  if (!result.success) throw new Error("Test fixture migration failed");
  return result.project;
}

describe("Studio project schema v2", () => {
  it("accepts migrated v2 projects and preserves source ranges in project ticks", () => {
    const result = migrateProjectV1(legacyProject, { projectId: "keep-id", now: "2026-01-01T00:00:00.000Z" });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.project.schemaVersion).toBe(2);
    expect(result.project.projectId).toBe("keep-id");
    expect(result.project.canvas).toMatchObject({ aspectPreset: "16:9", width: 1920, height: 1080, fit: "contain" });
    expect(result.project.assets[0].localRef.permissionRequired).toBe(true);
    expect(result.project.tracks[0].clips.map(({ sourceInTick, sourceOutTick, startTick }) => [sourceInTick, sourceOutTick, startTick])).toEqual([
      [2_125_000, 8_500_000, 0],
      [12_000_000, 17_250_000, 6_375_000],
    ]);
    expect(result.warnings[0]).toMatch(/relink/i);
    expect(validateStudioProject(result.project).success).toBe(true);
  });

  it("rejects unsupported versions, invalid asset references and malformed timebases", () => {
    const invalid = structuredClone(validProject());
    invalid.schemaVersion = 99 as 2;
    invalid.timebase.numerator = 0;
    invalid.tracks[0].clips[0].assetId = "missing";
    const result = validateStudioProject(invalid);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.issues.map(({ path }) => path)).toEqual(expect.arrayContaining(["schemaVersion", "timebase", "tracks[0].clips[0].assetId"]));
  });

  it("rejects duplicate ids, zero-length source ranges and invalid speed", () => {
    const invalid = structuredClone(validProject());
    invalid.tracks[0].clips[1].id = invalid.tracks[0].clips[0].id;
    invalid.tracks[0].clips[1].sourceOutTick = invalid.tracks[0].clips[1].sourceInTick;
    invalid.tracks[0].clips[1].speed = 0;
    const result = validateStudioProject(invalid);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.issues.length).toBeGreaterThanOrEqual(3);
  });
});

describe("schema v1 migration", () => {
  it("keeps every segment and emits a relink warning for non-persisted source handles", () => {
    const result = migrateProjectV1(legacyProject, { now: "2026-01-01T00:00:00.000Z" });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.project.tracks[0].clips).toHaveLength(2);
    expect(result.project.tracks[0].clips.map((clip) => clip.id)).toEqual(["cut-a", "cut-b"]);
    expect(result.project.title).toBe("trip");
    expect(result.project.assets[0].name).toBe("trip.mp4");
  });

  it("rejects invalid legacy ranges instead of dropping data", () => {
    const invalid = structuredClone(legacyProject);
    invalid.segments[0].sourceEnd = 0;
    expect(migrateProjectV1(invalid).success).toBe(false);
  });
});

describe("project timebase and timeline validation", () => {
  it("converts seconds to ticks and back at microsecond resolution", () => {
    const ticks = secondsToTicks(1.234567, 1_000_000, 1);
    expect(ticks).toBe(1_234_567);
    expect(ticksToSeconds(ticks!, 1_000_000, 1)).toBe(1.234567);
    expect(secondsToTicks(-1, 1_000_000, 1)).toBeNull();
    expect(secondsToTicks(2, 0, 1)).toBeNull();
  });

  it("finds clips beyond asset duration and same-track overlaps", () => {
    const invalid = structuredClone(validProject());
    invalid.tracks[0].clips[1].startTick = 1;
    invalid.tracks[0].clips[1].sourceOutTick = 21_000_000;
    const issues = validateTimeline(invalid);
    expect(issues.map(({ path }) => path)).toEqual(expect.arrayContaining([
      "tracks[0].clips[1].sourceOutTick",
      "tracks[0].clips[1]",
    ]));
  });
});
