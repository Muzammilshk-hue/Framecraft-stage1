export type EditorMode = "family" | "professional" | "generator-2d";

export const DEFAULT_EDITOR_MODE: EditorMode = "family";

/**
 * Family and Professional share one complete video engine. The mode only
 * identifies which additive capabilities may attach on top of it; it must not
 * enable or disable standard editing features.
 * Generator-2D is a separate workspace for 2D animation storyboarding.
 */
export function parseEditorMode(value: string | null | undefined): EditorMode {
  if (value === "professional") return "professional";
  if (value === "generator-2d") return "generator-2d";
  return DEFAULT_EDITOR_MODE;
}

export function readEditorMode(search: string = window.location.search): EditorMode {
  return parseEditorMode(new URLSearchParams(search).get("mode"));
}

/** AI is an additive Professional capability layered on the shared engine. */
export function aiFeaturesEnabled(mode: EditorMode): boolean {
  return mode === "professional";
}

/** Generator-2D workspace is a separate mode with its own UI. */
export function isGenerator2DMode(mode: EditorMode): boolean {
  return mode === "generator-2d";
}
