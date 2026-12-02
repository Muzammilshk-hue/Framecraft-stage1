import { validateActivityEvent } from "./activity";
import type { StudioProjectContract } from "./studio-project";

export type ValidationIssue = { path: string; message: string };
export type ValidationResult = { success: true; data: StudioProjectContract } | { success: false; issues: ValidationIssue[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isPositiveInteger = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const isNonNegativeInteger = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const isString = (value: unknown): value is string => typeof value === "string";
const isIsoDate = (value: unknown): value is string => isString(value) && Number.isFinite(Date.parse(value));

function validateClipExtras(clip: Record<string, unknown>, isAudioTrack: boolean): string[] {
  const errors: string[] = [];
  if (clip.transform !== undefined) {
    const transform = clip.transform;
    if (!isRecord(transform)) errors.push("transform must be an object.");
    else {
      for (const key of ["x", "y", "scaleX", "scaleY", "rotationDegrees", "opacity"] as const) {
        if (!isFiniteNumber(transform[key])) errors.push(`transform.${key} must be finite.`);
      }
      if (isFiniteNumber(transform.scaleX) && transform.scaleX <= 0) errors.push("transform.scaleX must be positive.");
      if (isFiniteNumber(transform.scaleY) && transform.scaleY <= 0) errors.push("transform.scaleY must be positive.");
      if (isFiniteNumber(transform.opacity) && (transform.opacity < 0 || transform.opacity > 1)) errors.push("transform.opacity must be between 0 and 1.");
      if (transform.fit !== "contain" && transform.fit !== "cover") errors.push("transform.fit must be contain or cover.");
      if (!isRecord(transform.crop)) errors.push("transform.crop must be an object.");
      else {
        const crop = [transform.crop.top, transform.crop.right, transform.crop.bottom, transform.crop.left];
        if (!crop.every((side) => isFiniteNumber(side) && side >= 0 && side < 1) || Number(crop[0]) + Number(crop[2]) >= 1 || Number(crop[1]) + Number(crop[3]) >= 1) errors.push("transform crop fractions must be non-negative and leave a visible image area.");
      }
    }
  }
  if (clip.keyframes !== undefined) {
    if (!Array.isArray(clip.keyframes)) errors.push("keyframes must be an array.");
    else clip.keyframes.forEach((item) => {
      if (!isRecord(item) || !["x", "y", "scaleX", "scaleY", "rotationDegrees", "opacity"].includes(String(item.property)) || !isNonNegativeInteger(item.atTick) || !isFiniteNumber(item.value) || !["linear", "hold", "ease-in-out"].includes(String(item.interpolation))) errors.push("Each keyframe needs a supported property, non-negative tick, finite value, and interpolation.");
    });
  }
  if (clip.audio !== undefined) {
    const audio = clip.audio;
    if (!isRecord(audio) || !isFiniteNumber(audio.gain) || audio.gain < 0 || audio.gain > 16 || !Number.isSafeInteger(audio.syncOffsetTicks) || !isNonNegativeInteger(audio.fadeInTicks) || !isNonNegativeInteger(audio.fadeOutTicks)) errors.push("Audio clip settings require gain 0–16, signed integer sync offset, and non-negative fades.");
    if (!isAudioTrack && audio !== undefined && !isRecord(audio)) errors.push("audio settings must be an object.");
  }
  if (clip.effects !== undefined) {
    if (!Array.isArray(clip.effects)) errors.push("effects must be an array.");
    else clip.effects.forEach((effect) => {
      if (!isRecord(effect) || !isString(effect.id) || !effect.id || !isString(effect.type) || !effect.type || !isPositiveInteger(effect.version) || typeof effect.enabled !== "boolean" || !isRecord(effect.parameters)) errors.push("Each effect requires id, type, positive version, enabled flag, and parameter object.");
    });
  }
  for (const edge of ["transitionIn", "transitionOut"] as const) {
    const transition = clip[edge];
    if (transition !== undefined && (!isRecord(transition) || !isString(transition.type) || !transition.type || !isPositiveInteger(transition.version) || !isNonNegativeInteger(transition.durationTicks) || !isRecord(transition.parameters))) errors.push(`${edge} has an invalid type, version, duration, or parameters.`);
  }
  if (clip.title !== undefined) {
    const title = clip.title;
    if (!isRecord(title) || !isString(title.text) || !isString(title.fontFamily) || !isPositiveInteger(title.fontSize) || !Number.isSafeInteger(title.fontWeight) || !isString(title.color) || !["left", "center", "right"].includes(String(title.alignment))) errors.push("Title settings have invalid text, font, weight, color, or alignment.");
  }
  return errors;
}

export function validateStudioProject(value: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  const issue = (path: string, message: string) => issues.push({ path, message });
  if (!isRecord(value)) return { success: false, issues: [{ path: "$", message: "Project must be an object." }] };
  if (value.schemaVersion !== 2) issue("schemaVersion", "Expected project schema version 2.");
  for (const key of ["projectId", "title"] as const) if (!isString(value[key]) || !value[key].trim()) issue(key, "Must be a non-empty string.");
  if (!isNonNegativeInteger(value.revision)) issue("revision", "Must be a non-negative safe integer.");
  if (!isIsoDate(value.createdAt)) issue("createdAt", "Must be a valid date string.");
  if (!isIsoDate(value.updatedAt)) issue("updatedAt", "Must be a valid date string.");

  const timebase = value.timebase;
  if (!isRecord(timebase) || !isPositiveInteger(timebase.numerator) || !isPositiveInteger(timebase.denominator)) {
    issue("timebase", "Numerator and denominator must be positive safe integers.");
  }

  const canvas = value.canvas;
  if (!isRecord(canvas)) issue("canvas", "Must be an object.");
  else {
    if (!isPositiveInteger(canvas.width) || canvas.width > 16384) issue("canvas.width", "Must be a positive integer no greater than 16384.");
    if (!isPositiveInteger(canvas.height) || canvas.height > 16384) issue("canvas.height", "Must be a positive integer no greater than 16384.");
    if (!["9:16", "16:9", "1:1", "4:5", "3:4", "custom"].includes(String(canvas.aspectPreset))) issue("canvas.aspectPreset", "Unsupported aspect preset.");
    const expectedRatios: Record<string, number> = { "9:16": 9 / 16, "16:9": 16 / 9, "1:1": 1, "4:5": 4 / 5, "3:4": 3 / 4 };
    const expectedRatio = expectedRatios[String(canvas.aspectPreset)];
    if (expectedRatio && isPositiveInteger(canvas.width) && isPositiveInteger(canvas.height) && Math.abs(canvas.width / canvas.height - expectedRatio) > 0.0001) issue("canvas", "Canvas dimensions do not match the selected aspect preset.");
    if (canvas.fit !== "contain" && canvas.fit !== "cover") issue("canvas.fit", "Must be contain or cover.");
    if (!isString(canvas.background)) issue("canvas.background", "Must be a string.");
  }

  const assetIds = new Set<string>();
  if (!Array.isArray(value.assets)) issue("assets", "Must be an array.");
  else value.assets.forEach((asset, index) => {
    const path = `assets[${index}]`;
    if (!isRecord(asset)) { issue(path, "Must be an object."); return; }
    if (!isString(asset.id) || !asset.id) issue(`${path}.id`, "Must be a non-empty string.");
    else if (assetIds.has(asset.id)) issue(`${path}.id`, "Asset ids must be unique."); else assetIds.add(asset.id);
    if (!["video", "audio", "image"].includes(String(asset.kind))) issue(`${path}.kind`, "Unsupported media kind.");
    for (const key of ["name", "mimeType"] as const) if (!isString(asset[key])) issue(`${path}.${key}`, "Must be a string.");
    if (!isNonNegativeInteger(asset.sizeBytes)) issue(`${path}.sizeBytes`, "Must be a non-negative safe integer.");
    if (asset.durationTicks !== undefined && !isNonNegativeInteger(asset.durationTicks)) issue(`${path}.durationTicks`, "Must be a non-negative safe integer.");
    for (const key of ["width", "height"] as const) if (asset[key] !== undefined && !isPositiveInteger(asset[key])) issue(`${path}.${key}`, "Must be a positive safe integer when present.");
    if (asset.hasAudio !== undefined && typeof asset.hasAudio !== "boolean") issue(`${path}.hasAudio`, "Must be boolean when present.");
    if (!isRecord(asset.localRef) || !["browser-file", "file-system-handle", "opfs"].includes(String(asset.localRef.storage)) || !isString(asset.localRef.key) || !asset.localRef.key) {
      issue(`${path}.localRef`, "Must contain an allowed local storage kind and a non-empty key.");
    }
  });

  const trackIds = new Set<string>();
  const clipIds = new Set<string>();
  if (!Array.isArray(value.tracks)) issue("tracks", "Must be an array.");
  else value.tracks.forEach((track, index) => {
    const path = `tracks[${index}]`;
    if (!isRecord(track)) { issue(path, "Must be an object."); return; }
    if (!isString(track.id) || !track.id) issue(`${path}.id`, "Must be a non-empty string.");
    else if (trackIds.has(track.id)) issue(`${path}.id`, "Track ids must be unique."); else trackIds.add(track.id);
    if (!["video", "overlay", "audio"].includes(String(track.kind))) issue(`${path}.kind`, "Unsupported track kind.");
    if (!isString(track.name)) issue(`${path}.name`, "Must be a string.");
    if (!Number.isSafeInteger(track.order)) issue(`${path}.order`, "Must be a safe integer.");
    if (!Array.isArray(track.clips)) { issue(`${path}.clips`, "Must be an array."); return; }
    track.clips.forEach((clip, clipIndex) => {
      const clipPath = `${path}.clips[${clipIndex}]`;
      if (!isRecord(clip)) { issue(clipPath, "Must be an object."); return; }
      if (!isString(clip.id) || !clip.id) issue(`${clipPath}.id`, "Must be a non-empty string.");
      else if (clipIds.has(clip.id)) issue(`${clipPath}.id`, "Clip ids must be unique across the project."); else clipIds.add(clip.id);
      if (!isString(clip.assetId) || !assetIds.has(clip.assetId)) issue(`${clipPath}.assetId`, "Must reference an existing asset.");
      for (const key of ["startTick", "sourceInTick", "sourceOutTick"] as const) if (!isNonNegativeInteger(clip[key])) issue(`${clipPath}.${key}`, "Must be a non-negative safe integer tick.");
      if (isNonNegativeInteger(clip.sourceInTick) && isNonNegativeInteger(clip.sourceOutTick) && clip.sourceOutTick <= clip.sourceInTick) issue(clipPath, "Source out must be greater than source in.");
      if (clip.speed !== undefined && (!isFiniteNumber(clip.speed) || clip.speed <= 0 || clip.speed > 16)) issue(`${clipPath}.speed`, "Must be finite and greater than 0 and no greater than 16.");
      for (const message of validateClipExtras(clip, track.kind === "audio")) issue(clipPath, message);
      if (track.kind === "audio" && clip.title !== undefined) issue(`${clipPath}.title`, "Audio track clips cannot contain title settings.");
    });
  });

  if (!isRecord(value.exportDefaults)) issue("exportDefaults", "Must be an object.");
  else {
    if (!["720p", "1080p"].includes(String(value.exportDefaults.resolution))) issue("exportDefaults.resolution", "Must be 720p or 1080p.");
    if (![24, 25, 30, 50, 60].includes(Number(value.exportDefaults.frameRate))) issue("exportDefaults.frameRate", "Unsupported frame rate.");
    if (!["draft", "standard", "high"].includes(String(value.exportDefaults.quality))) issue("exportDefaults.quality", "Unsupported quality preset.");
    if (typeof value.exportDefaults.includeAudio !== "boolean") issue("exportDefaults.includeAudio", "Must be boolean.");
  }
  const activity = value.activity;
  if (!isRecord(activity) || activity.schemaVersion !== 1 || !Array.isArray(activity.events)) {
    issue("activity", "Must contain activity schema version 1, a non-negative sequence, and an events array.");
  } else if (!isNonNegativeInteger(activity.sequence)) {
    issue("activity.sequence", "Must be a non-negative safe integer.");
  } else {
    const activitySequence = activity.sequence;
    activity.events.forEach((event, index) => {
      const eventResult = validateActivityEvent(event);
      if (!eventResult.success) issue(`activity.events[${index}]`, eventResult.issues.map(({ message }) => message).join(" "));
      else {
        if (eventResult.data.projectId !== value.projectId) issue(`activity.events[${index}].projectId`, "Must match the containing project.");
        if (eventResult.data.sequence > activitySequence) issue(`activity.events[${index}].sequence`, "Cannot exceed the activity sequence counter.");
      }
    });
  }
  if (issues.length) return { success: false, issues };
  return { success: true, data: value as unknown as StudioProjectContract };
}
