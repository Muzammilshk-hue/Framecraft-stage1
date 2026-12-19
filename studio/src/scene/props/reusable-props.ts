/**
 * Initial 11 approved reusable props.
 *
 * Pure vector-friendly descriptors for the unified SVG/vector renderer.
 * Contains no executable markup, scripts, or AI-generated content.
 */

export const PROP_COIN = "coin" as const;
export const PROP_ARROW = "arrow" as const;
export const PROP_CHART = "chart" as const;
export const PROP_DOCUMENT = "document" as const;
export const PROP_LIGHTBULB = "lightbulb" as const;
export const PROP_CHECKMARK = "checkmark" as const;
export const PROP_WARNING = "warning" as const;
export const PROP_CALENDAR = "calendar" as const;
export const PROP_PHONE = "phone" as const;
export const PROP_LAPTOP = "laptop" as const;
export const PROP_SPEECH_BUBBLE = "speechBubble" as const;

export type PropId =
  | typeof PROP_COIN
  | typeof PROP_ARROW
  | typeof PROP_CHART
  | typeof PROP_DOCUMENT
  | typeof PROP_LIGHTBULB
  | typeof PROP_CHECKMARK
  | typeof PROP_WARNING
  | typeof PROP_CALENDAR
  | typeof PROP_PHONE
  | typeof PROP_LAPTOP
  | typeof PROP_SPEECH_BUBBLE;

export type PropShape = "circle" | "rect" | "triangle";

export type ReusableProp = {
  id: PropId;
  label: string;
  category: "icon" | "object" | "ui";
  /** Default shape the renderer resolves into geometry. */
  shape: PropShape;
  /** Default size in rig units. */
  sizeUnits: number;
  /** Where a stickman holds/anchors the prop, relative to prop center. */
  anchor: { x: number; y: number };
  /** Logical palette slot name resolved by the renderer theme (not a hardcoded color). */
  paletteSlot: string;
};

export const REUSABLE_PROPS: Record<PropId, ReusableProp> = {
  [PROP_COIN]: {
    id: PROP_COIN, label: "Coin", category: "object", shape: "circle", sizeUnits: 10,
    anchor: { x: 0, y: 0 }, paletteSlot: "prop.coin",
  },
  [PROP_ARROW]: {
    id: PROP_ARROW, label: "Arrow", category: "icon", shape: "triangle", sizeUnits: 22,
    anchor: { x: 0, y: -6 }, paletteSlot: "prop.arrow",
  },
  [PROP_CHART]: {
    id: PROP_CHART, label: "Chart", category: "icon", shape: "rect", sizeUnits: 24,
    anchor: { x: 0, y: 0 }, paletteSlot: "prop.chart",
  },
  [PROP_DOCUMENT]: {
    id: PROP_DOCUMENT, label: "Document", category: "object", shape: "rect", sizeUnits: 22,
    anchor: { x: 0, y: -4 }, paletteSlot: "prop.document",
  },
  [PROP_LIGHTBULB]: {
    id: PROP_LIGHTBULB, label: "Lightbulb", category: "icon", shape: "circle", sizeUnits: 18,
    anchor: { x: 0, y: -4 }, paletteSlot: "prop.lightbulb",
  },
  [PROP_CHECKMARK]: {
    id: PROP_CHECKMARK, label: "Checkmark", category: "icon", shape: "triangle", sizeUnits: 20,
    anchor: { x: 0, y: -6 }, paletteSlot: "prop.checkmark",
  },
  [PROP_WARNING]: {
    id: PROP_WARNING, label: "Warning", category: "icon", shape: "triangle", sizeUnits: 22,
    anchor: { x: 0, y: -6 }, paletteSlot: "prop.warning",
  },
  [PROP_CALENDAR]: {
    id: PROP_CALENDAR, label: "Calendar", category: "object", shape: "rect", sizeUnits: 24,
    anchor: { x: 0, y: -6 }, paletteSlot: "prop.calendar",
  },
  [PROP_PHONE]: {
    id: PROP_PHONE, label: "Phone", category: "object", shape: "rect", sizeUnits: 26,
    anchor: { x: 0, y: -8 }, paletteSlot: "prop.phone",
  },
  [PROP_LAPTOP]: {
    id: PROP_LAPTOP, label: "Laptop", category: "object", shape: "rect", sizeUnits: 34,
    anchor: { x: 0, y: -10 }, paletteSlot: "prop.laptop",
  },
  [PROP_SPEECH_BUBBLE]: {
    id: PROP_SPEECH_BUBBLE, label: "Speech bubble", category: "ui", shape: "circle", sizeUnits: 28,
    anchor: { x: 0, y: -18 }, paletteSlot: "prop.speechBubble",
  },
};

export function propById(propId: PropId): ReusableProp | undefined {
  return REUSABLE_PROPS[propId];
}
