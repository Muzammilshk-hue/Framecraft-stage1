export const ACTIVITY_SCHEMA_VERSION = 1 as const;

export const ACTIVITY_EVENT_TYPES = [
  "media.added", "media.removed", "media.relinked",
  "clip.added", "clip.removed", "clip.moved", "clip.trimmed", "clip.split", "clip.merged", "clip.duplicated", "clip.reordered",
  "canvas.changed", "text.created", "text.updated", "text.removed",
  "transition.changed", "effect.added", "effect.updated", "effect.removed", "filter.changed",
  "audio.track.changed", "audio.clip.changed", "audio.gain.changed", "audio.fade.changed", "audio.sync.changed",
  "speed.changed", "keyframe.changed",
  "export.started", "export.completed", "export.failed", "export.cancelled",
] as const;

export type ActivityEventType = typeof ACTIVITY_EVENT_TYPES[number];
export type ActivityActor = "user" | "system" | "frameai";
export type ActivityEvent = {
  eventSchemaVersion: 1;
  eventId: string;
  projectId: string;
  projectRevision: number;
  sequence: number;
  occurredAt: string;
  actor: ActivityActor;
  type: ActivityEventType;
  targetIds: string[];
  payload: Record<string, unknown>;
  origin?: { actionId: string; approvedSuggestionId?: string };
};

export type ActivityValidationIssue = { path: string; message: string };
export type ActivityValidationResult = { success: true; data: ActivityEvent } | { success: false; issues: ActivityValidationIssue[] };

const forbiddenKeys = new Set(["blob", "buffer", "contentdata", "file", "filehandle", "handle", "media", "mediabytes", "original", "path", "rawmedia", "source", "thumbnaildata", "uri", "url", "data", "content", "filepath", "filesystempath"]);
const requiredPayloadKeys: Record<ActivityEventType, string[]> = {
  "media.added": ["assetId", "kind", "name", "mimeType", "sizeBytes"],
  "media.removed": ["assetId"], "media.relinked": ["assetId"],
  "clip.added": ["clipId", "trackId", "assetId", "startTick", "sourceInTick", "sourceOutTick"],
  "clip.removed": ["clipId", "trackId"], "clip.moved": ["clipId", "fromStartTick", "toStartTick"],
  "clip.trimmed": ["clipId", "before", "after"], "clip.split": ["sourceClipId", "newClipId", "atSourceTick"],
  "clip.merged": ["clipIds", "mergedClipId"], "clip.duplicated": ["sourceClipId", "newClipId"], "clip.reordered": ["clipId", "fromIndex", "toIndex"],
  "canvas.changed": ["before", "after"], "text.created": ["clipId", "text"], "text.updated": ["clipId", "changes"], "text.removed": ["clipId"],
  "transition.changed": ["clipId", "edge", "transition"], "effect.added": ["clipId", "effectId", "effectType"], "effect.updated": ["clipId", "effectId", "changes"], "effect.removed": ["clipId", "effectId"], "filter.changed": ["clipId", "filterType", "before", "after"],
  "audio.track.changed": ["trackId", "changes"], "audio.clip.changed": ["clipId", "trackId", "changes"], "audio.gain.changed": ["clipId", "before", "after"], "audio.fade.changed": ["clipId", "fadeInTicks", "fadeOutTicks"], "audio.sync.changed": ["clipId", "beforeOffsetTicks", "afterOffsetTicks"],
  "speed.changed": ["clipId", "before", "after"], "keyframe.changed": ["clipId", "property", "keyframes"],
  "export.started": ["settings"], "export.completed": ["settings", "result"], "export.failed": ["settings", "errorCode"], "export.cancelled": ["settings"],
};

export function validateActivityEvent(value: unknown): ActivityValidationResult {
  const issues: ActivityValidationIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  if (!isRecord(value)) return { success: false, issues: [{ path: "$", message: "Event must be an object." }] };
  if (value.eventSchemaVersion !== ACTIVITY_SCHEMA_VERSION) issue("eventSchemaVersion", "Unsupported activity schema version.");
  for (const key of ["eventId", "projectId"] as const) if (!isNonEmptyString(value[key])) issue(key, "Must be a non-empty string.");
  if (!isNonNegativeInteger(value.projectRevision)) issue("projectRevision", "Must be a non-negative safe integer.");
  if (!Number.isSafeInteger(value.sequence) || Number(value.sequence) < 1) issue("sequence", "Must be a positive safe integer.");
  if (!isDate(value.occurredAt)) issue("occurredAt", "Must be a valid ISO date.");
  if (!["user", "system", "frameai"].includes(String(value.actor))) issue("actor", "Unsupported actor.");
  if (!ACTIVITY_EVENT_TYPES.includes(value.type as ActivityEventType)) issue("type", "Unsupported activity event type.");
  if (!Array.isArray(value.targetIds) || !value.targetIds.every(isNonEmptyString)) issue("targetIds", "Must be an array of non-empty project-local ids.");
  if (!isRecord(value.payload)) issue("payload", "Must be an object.");
  else if (ACTIVITY_EVENT_TYPES.includes(value.type as ActivityEventType)) {
    let serializedPayload: string | null = null;
    try { serializedPayload = JSON.stringify(value.payload); } catch { issue("payload", "Must be JSON-serializable."); }
    if (serializedPayload === undefined) issue("payload", "Must be JSON-serializable.");
    const eventType = value.type as ActivityEventType;
    for (const key of requiredPayloadKeys[eventType]) if (!(key in value.payload)) issue(`payload.${key}`, "Required for this event type.");
    validatePayloadValues(eventType, value.payload, issue);
    if (serializedPayload !== null && containsForbiddenData(value.payload)) issue("payload", "Activity cannot contain file handles, media bytes, raw media, paths, URLs, or thumbnail data.");
    if (serializedPayload !== null && serializedPayload.length > 32_000) issue("payload", "Event payload exceeds the 32 KB limit.");
  }
  if (value.origin !== undefined && (!isRecord(value.origin) || !isNonEmptyString(value.origin.actionId) || (value.origin.approvedSuggestionId !== undefined && !isNonEmptyString(value.origin.approvedSuggestionId)))) {
    issue("origin", "Must identify an action and optional explicitly approved suggestion.");
  }
  if (value.actor === "frameai" && (!isRecord(value.origin) || !isNonEmptyString(value.origin.approvedSuggestionId))) {
    issue("origin.approvedSuggestionId", "FrameAI-attributed changes must reference an explicitly approved suggestion.");
  }
  if (issues.length) return { success: false, issues };
  return { success: true, data: value as unknown as ActivityEvent };
}

export function appendActivityEvent(events: ActivityEvent[], value: unknown, expectedProjectId: string): ActivityEvent[] {
  const parsed = validateActivityEvent(value);
  if (!parsed.success) throw new Error(parsed.issues.map(({ path, message }) => `${path}: ${message}`).join("; "));
  const event = parsed.data;
  if (event.projectId !== expectedProjectId) throw new Error("Activity event projectId does not match the active project.");
  const expectedSequence = (events.at(-1)?.sequence ?? 0) + 1;
  if (event.sequence !== expectedSequence) throw new Error(`Activity sequence must be ${expectedSequence}.`);
  return [...events, event];
}

function validatePayloadValues(type: ActivityEventType, payload: Record<string, unknown>, issue: (path: string, message: string) => void): void {
  const requireString = (key: string) => { if (typeof payload[key] !== "string" || !payload[key]) issue(`payload.${key}`, "Must be a non-empty string."); };
  const requireTick = (key: string) => { if (!isNonNegativeInteger(payload[key])) issue(`payload.${key}`, "Must be a non-negative safe integer tick."); };
  if (type.startsWith("media.")) {
    requireString("assetId");
    if (type === "media.added") {
      requireString("name"); requireString("mimeType");
      if (!["video", "audio", "image"].includes(String(payload.kind))) issue("payload.kind", "Unsupported media kind.");
      if (!isNonNegativeInteger(payload.sizeBytes)) issue("payload.sizeBytes", "Must be a non-negative safe integer.");
    }
  }
  if (type === "clip.added") {
    requireString("clipId"); requireString("trackId"); requireString("assetId");
    requireTick("startTick"); requireTick("sourceInTick"); requireTick("sourceOutTick");
    if (isNonNegativeInteger(payload.sourceInTick) && isNonNegativeInteger(payload.sourceOutTick) && payload.sourceOutTick <= payload.sourceInTick) issue("payload.sourceOutTick", "Must be greater than sourceInTick.");
  }
  if (type === "clip.split") { requireString("sourceClipId"); requireString("newClipId"); requireTick("atSourceTick"); }
  if (type === "clip.merged" && (!Array.isArray(payload.clipIds) || !payload.clipIds.every(isNonEmptyString))) issue("payload.clipIds", "Must be an array of clip ids.");
  if (type === "text.created") { requireString("clipId"); if (typeof payload.text !== "string") issue("payload.text", "Must be text."); }
  if (type === "audio.gain.changed" && (!["before", "after"].every((key) => typeof payload[key] === "number" && Number.isFinite(payload[key])))) issue("payload", "Gain levels must be finite numbers.");
  if (type === "audio.fade.changed") { requireTick("fadeInTicks"); requireTick("fadeOutTicks"); }
  if (type === "audio.sync.changed" && (!["beforeOffsetTicks", "afterOffsetTicks"].every((key) => Number.isSafeInteger(payload[key])))) issue("payload", "Sync offsets must be safe integer ticks.");
  if (type === "export.started" || type === "export.completed" || type === "export.failed" || type === "export.cancelled") {
    if (!isRecord(payload.settings)) issue("payload.settings", "Must be an export settings object.");
    if (type === "export.completed" && !isRecord(payload.result)) issue("payload.result", "Must contain sanitized export result metadata.");
    if (type === "export.failed") requireString("errorCode");
  }
}

function containsForbiddenData(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsForbiddenData);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, child]) => {
    const normalizedKey = key.toLowerCase().replaceAll(/[^a-z]/g, "");
    const isForbidden = forbiddenKeys.has(normalizedKey) || normalizedKey.includes("path") || normalizedKey.includes("mediabytes") || normalizedKey.includes("rawmedia") || normalizedKey.includes("thumbnaildata") || normalizedKey.includes("filehandle");
    return isForbidden || containsForbiddenData(child);
  });
}
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
function isNonEmptyString(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
function isNonNegativeInteger(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0; }
function isDate(value: unknown): value is string { return typeof value === "string" && Number.isFinite(Date.parse(value)); }
