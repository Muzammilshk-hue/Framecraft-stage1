export type EditorMode = "family" | "professional";

export const DEFAULT_EDITOR_MODE: EditorMode = "family";

/**
 * Family and Professional share one complete video engine. The mode only
 * identifies which additive capabilities may attach on top of it; it must not
 * enable or disable standard editing features.
 */
export function parseEditorMode(value: string | null | undefined): EditorMode {
  return value === "professional" ? "professional" : DEFAULT_EDITOR_MODE;
}

export function readEditorMode(search: string = window.location.search): EditorMode {
  return parseEditorMode(new URLSearchParams(search).get("mode"));
}

/** AI is an additive Professional capability layered on the shared engine. */
export function aiFeaturesEnabled(mode: EditorMode): boolean {
  return mode === "professional";
}
