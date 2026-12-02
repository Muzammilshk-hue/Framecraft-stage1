import { describe, expect, it } from "vitest";
import { appendActivityEvent, validateActivityEvent, type ActivityEvent } from "../src/contracts/activity";
import { assertConsent, createApprovedActivitySlice, createApprovedProjectSnapshot } from "../src/contracts/frameai-provider";
import { migrateProjectV1 } from "../src/contracts/migrate-project";
import type { FrameAIConsentGrant } from "../src/contracts/frameai-provider";
import type { LegacyStudioProjectV1 } from "../src/contracts/studio-project";

const projectV1: LegacyStudioProjectV1 = {
  schemaVersion: 1,
  asset: { name: "private.mp4", mimeType: "video/mp4", sizeBytes: 40, durationSeconds: 3, width: 1280, height: 720, hasAudio: false },
  segments: [{ id: "clip-one", sourceStart: 0, sourceEnd: 3 }],
};
const event: ActivityEvent = {
  eventSchemaVersion: 1,
  eventId: "event-1",
  projectId: "project-a",
  projectRevision: 1,
  sequence: 1,
  occurredAt: "2026-02-01T12:00:00.000Z",
  actor: "user",
  type: "clip.trimmed",
  targetIds: ["clip-one"],
  payload: { clipId: "clip-one", before: { sourceInTick: 0, sourceOutTick: 3_000_000 }, after: { sourceInTick: 100_000, sourceOutTick: 2_500_000 } },
};
const consent: FrameAIConsentGrant = {
  consentId: "consent-1", projectId: "project-a", grantedAt: "2026-02-01T12:00:00.000Z",
  categories: ["project-summary", "editing-activity", "selected-asset-metadata"],
  selectedAssetIds: ["asset-v1-1"], activityFromSequence: 0,
};

describe("activity event schema v1", () => {
  it("accepts supported, scoped event types with required payload data", () => {
    expect(validateActivityEvent(event).success).toBe(true);
  });

  it("rejects missing type-specific payload fields and raw file data", () => {
    const missing = { ...event, payload: { clipId: "clip-one" } };
    expect(validateActivityEvent(missing).success).toBe(false);
    const unsafe = { ...event, payload: { ...event.payload, fileHandle: { name: "private.mp4" } } };
    const result = validateActivityEvent(unsafe);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.issues.some(({ message }) => message.includes("cannot contain"))).toBe(true);
    expect(validateActivityEvent({ ...event, payload: { ...event.payload, nested: { sourcePath: "/private/video.mp4" } } }).success).toBe(false);
  });

  it("enforces sequence order, project scoping and approved attribution", () => {
    expect(appendActivityEvent([], event, "project-a")).toEqual([event]);
    expect(() => appendActivityEvent([], { ...event, projectId: "project-b" }, "project-a")).toThrow(/projectId/);
    expect(() => appendActivityEvent([event], event, "project-a")).toThrow(/sequence/);
    expect(validateActivityEvent({ ...event, actor: "frameai" }).success).toBe(false);
    expect(validateActivityEvent({ ...event, actor: "frameai", origin: { actionId: "cmd-1", approvedSuggestionId: "suggestion-1" } }).success).toBe(true);
  });
});

describe("FrameAI consent and data projection", () => {
  it("omits local source references and includes selected metadata only", () => {
    const migrated = migrateProjectV1(projectV1, { projectId: "project-a", now: "2026-02-01T12:00:00.000Z" });
    if (!migrated.success) throw new Error("Fixture migration failed");
    const snapshot = createApprovedProjectSnapshot(migrated.project, consent);
    expect(snapshot.assets).toHaveLength(1);
    expect(JSON.stringify(snapshot)).not.toContain("localRef");
    expect(JSON.stringify(snapshot)).not.toContain("relink-required");
  });

  it("requires explicit project and category consent and returns only scoped activity", () => {
    expect(() => assertConsent("project-b", consent, "project-summary")).toThrow(/different project/);
    expect(() => assertConsent("project-a", { ...consent, categories: ["editing-activity"] }, "project-summary")).toThrow(/does not include/);
    const selected = createApprovedActivitySlice([event, { ...event, eventId: "event-2", projectId: "project-b", sequence: 2 }], "project-a", consent);
    expect(selected).toHaveLength(1);
    expect(selected[0].eventId).toBe("event-1");
  });
});
