/**
 * Pure state machine for the clip trim-handle visibility.
 *
 * Handles (and the #561D5E outline) are hidden by default. They appear only
 * after a press-and-hold on a clip (HOLD_MS). A tap - on the same clip, on
 * another clip, on the empty lane/ruler, or a cleared selection - always
 * hides them again. Nothing else ever sets the held clip id.
 */
export const HOLD_MS = 500;

export type HandleEvent =
  | { kind: "hold-fired"; clipId: string }
  | { kind: "tap-clip"; clipId: string }
  | { kind: "tap-empty" }
  | { kind: "selection-cleared" };

export function nextHandlesClipId(_current: string | null, event: HandleEvent): string | null {
  switch (event.kind) {
    case "hold-fired":
      return event.clipId;
    case "tap-clip":
    case "tap-empty":
    case "selection-cleared":
      return null;
  }
}
