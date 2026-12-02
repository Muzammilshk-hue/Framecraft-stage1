import { validateActivityEvent, type ActivityEvent } from "./activity";
import type { AspectPreset, ExportSettings, MediaKind, ProjectTick, StudioProjectContract } from "./studio-project";

export type FrameAIShareCategory = "project-summary" | "editing-activity" | "selected-asset-metadata";
export type FrameAIConsentGrant = {
  consentId: string;
  projectId: string;
  grantedAt: string;
  categories: FrameAIShareCategory[];
  activityFromSequence?: number;
  selectedAssetIds?: string[];
  expiresAt?: string;
};

export type ApprovedAssetSummary = {
  id: string;
  kind: MediaKind;
  name: string;
  mimeType: string;
  durationTicks?: ProjectTick;
  width?: number;
  height?: number;
};
export type ApprovedProjectSnapshot = {
  schemaVersion: 1;
  projectId: string;
  revision: number;
  title: string;
  timebase: StudioProjectContract["timebase"];
  canvas: { width: number; height: number; aspectPreset: AspectPreset };
  assets: ApprovedAssetSummary[];
  tracks: StudioProjectContract["tracks"];
  exportDefaults: ExportSettings;
};
export type ChangeProposal = {
  proposalId: string;
  basedOnRevision: number;
  rationale: string;
  objectiveAlignment: string;
  qualityAssessment?: { score: number; explanation: string };
  commands: Array<{ type: string; payload: Record<string, unknown> }>;
};

/** Contract only: this repository provides no remote FrameAI implementation or network transport. */
export interface FrameAIProjectProvider {
  getApprovedProjectSummary(projectId: string, consent: FrameAIConsentGrant): Promise<ApprovedProjectSnapshot>;
  getActivity(projectId: string, consent: FrameAIConsentGrant, afterSequence?: number): Promise<ActivityEvent[]>;
  proposeChanges(input: {
    projectId: string;
    userInstruction: string;
    snapshot: ApprovedProjectSnapshot;
    activity: ActivityEvent[];
    consent: FrameAIConsentGrant;
  }): Promise<ChangeProposal[]>;
  applyApprovedProposal(projectId: string, proposalId: string, expectedRevision: number): Promise<void>;
}

/** Produces an allow-listed copy; local references, file handles, content bytes and internal activity are never included. */
export function createApprovedProjectSnapshot(project: StudioProjectContract, consent: FrameAIConsentGrant): ApprovedProjectSnapshot {
  assertConsent(project.projectId, consent, "project-summary");
  const allowAssetIds = consent.categories.includes("selected-asset-metadata")
    ? new Set(consent.selectedAssetIds ?? [])
    : new Set<string>();
  return {
    schemaVersion: 1,
    projectId: project.projectId,
    revision: project.revision,
    title: project.title,
    timebase: { ...project.timebase },
    canvas: { width: project.canvas.width, height: project.canvas.height, aspectPreset: project.canvas.aspectPreset },
    assets: project.assets.filter((asset) => allowAssetIds.has(asset.id)).map(({ id, kind, name, mimeType, durationTicks, width, height }) => ({ id, kind, name, mimeType, durationTicks, width, height })),
    tracks: structuredClone(project.tracks),
    exportDefaults: { ...project.exportDefaults },
  };
}

export function createApprovedActivitySlice(events: ActivityEvent[], projectId: string, consent: FrameAIConsentGrant, afterSequence = 0): ActivityEvent[] {
  assertConsent(projectId, consent, "editing-activity");
  const lowerBound = Math.max(afterSequence, consent.activityFromSequence ?? 0);
  return events.filter((event) => {
    if (event.projectId !== projectId || event.sequence <= lowerBound) return false;
    const result = validateActivityEvent(event);
    if (!result.success) throw new Error(`Invalid stored activity event: ${result.issues.map(({ path }) => path).join(", ")}`);
    return true;
  }).map((event) => structuredClone(event));
}

export function assertConsent(projectId: string, consent: FrameAIConsentGrant, category: FrameAIShareCategory): void {
  if (!consent || typeof consent.consentId !== "string" || !consent.consentId.trim() || !Number.isFinite(Date.parse(consent.grantedAt))) throw new Error("A valid, explicit consent grant is required.");
  if (consent.projectId !== projectId) throw new Error("Consent is scoped to a different project.");
  if (!Array.isArray(consent.categories) || !consent.categories.includes(category)) throw new Error(`Consent does not include ${category}.`);
  if (consent.expiresAt && (!Number.isFinite(Date.parse(consent.expiresAt)) || Date.parse(consent.expiresAt) <= Date.now())) throw new Error("Consent has expired or is invalid.");
}
