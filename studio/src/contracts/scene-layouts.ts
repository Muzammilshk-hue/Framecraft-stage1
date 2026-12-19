/**
 * Six whitelisted layout presets plus pure, deterministic geometry helpers.
 *
 * Layout configuration is optional scene metadata consumed by the future
 * unified deterministic SVG/vector renderer. It describes arrangement intent;
 * it introduces no new SceneElement kind, no executable markup, no scripts,
 * and no invented font metrics or colors. All helpers are pure functions of
 * explicitly provided inputs.
 */

import type { Transform2D, CanvasSettings } from "./scene-schema";

/** Whitelisted layout preset identifiers. */
export const LAYOUT_TITLE_OPENING = "layout.title.opening" as const;
export const LAYOUT_CHARACTER_TEXT = "layout.character.text" as const;
export const LAYOUT_CHARACTER_OBJECT_SIDE_BY_SIDE = "layout.character.object.sideBySide" as const;
export const LAYOUT_CHART_DATA = "layout.chart.data" as const;
export const LAYOUT_PROCESS_STEPS = "layout.process.steps" as const;
export const LAYOUT_FULLSCREEN_VISUAL = "layout.fullscreen.visual" as const;

export type LayoutId =
  | typeof LAYOUT_TITLE_OPENING
  | typeof LAYOUT_CHARACTER_TEXT
  | typeof LAYOUT_CHARACTER_OBJECT_SIDE_BY_SIDE
  | typeof LAYOUT_CHART_DATA
  | typeof LAYOUT_PROCESS_STEPS
  | typeof LAYOUT_FULLSCREEN_VISUAL;

export const LAYOUT_IDS: readonly LayoutId[] = [
  LAYOUT_TITLE_OPENING,
  LAYOUT_CHARACTER_TEXT,
  LAYOUT_CHARACTER_OBJECT_SIDE_BY_SIDE,
  LAYOUT_CHART_DATA,
  LAYOUT_PROCESS_STEPS,
  LAYOUT_FULLSCREEN_VISUAL,
];

/** Layout allow-list mirror, exported for validation modules and tests. */
export const WHITELISTED_LAYOUT_IDS: readonly string[] = [...LAYOUT_IDS];

/** Membership check for the layout allow-list (renderer importer / AI guardrails). */
export function isWhitelistedLayoutId(id: string): id is LayoutId {
  return LAYOUT_IDS.includes(id as LayoutId);
}

/** Canonical canvas sizes the geometry helpers target. */
export const CANVAS_16_9 = { width: 1920, height: 1080 } as const;
export const CANVAS_9_16 = { width: 1080, height: 1920 } as const;

/** Per-layout preset configurations (defaults for each whitelisted preset). */
export type TitleLayoutConfig = {
  layoutId: typeof LAYOUT_TITLE_OPENING;
  anchor: "center" | "top" | "bottom";
};

export type CharacterTextLayoutConfig = {
  layoutId: typeof LAYOUT_CHARACTER_TEXT;
  characterPosition: "left" | "right";
  textSide: "left" | "right";
};

export type CharacterObjectSideBySideLayoutConfig = {
  layoutId: typeof LAYOUT_CHARACTER_OBJECT_SIDE_BY_SIDE;
  characterPosition: "left" | "right";
  objectPosition: "left" | "right";
  gap: number;
};

export type ChartDataLayoutConfig = {
  layoutId: typeof LAYOUT_CHART_DATA;
  chartPosition: "left" | "right" | "top" | "bottom";
  showLegend?: boolean;
};

export type ProcessStepsLayoutConfig = {
  layoutId: typeof LAYOUT_PROCESS_STEPS;
  stepCount: number;
  orientation: "horizontal" | "vertical";
};

export type FullscreenVisualLayoutConfig = {
  layoutId: typeof LAYOUT_FULLSCREEN_VISUAL;
  fit: "contain" | "cover";
};

export type LayoutConfig =
  | TitleLayoutConfig
  | CharacterTextLayoutConfig
  | CharacterObjectSideBySideLayoutConfig
  | ChartDataLayoutConfig
  | ProcessStepsLayoutConfig
  | FullscreenVisualLayoutConfig;

export const LAYOUT_PRESETS: Record<LayoutId, LayoutConfig> = {
  [LAYOUT_TITLE_OPENING]: { layoutId: LAYOUT_TITLE_OPENING, anchor: "center" },
  [LAYOUT_CHARACTER_TEXT]: {
    layoutId: LAYOUT_CHARACTER_TEXT,
    characterPosition: "left",
    textSide: "right",
  },
  [LAYOUT_CHARACTER_OBJECT_SIDE_BY_SIDE]: {
    layoutId: LAYOUT_CHARACTER_OBJECT_SIDE_BY_SIDE,
    characterPosition: "left",
    objectPosition: "right",
    gap: 60,
  },
  [LAYOUT_CHART_DATA]: { layoutId: LAYOUT_CHART_DATA, chartPosition: "left", showLegend: true },
  [LAYOUT_PROCESS_STEPS]: { layoutId: LAYOUT_PROCESS_STEPS, stepCount: 3, orientation: "horizontal" },
  [LAYOUT_FULLSCREEN_VISUAL]: { layoutId: LAYOUT_FULLSCREEN_VISUAL, fit: "contain" },
};

export function layoutPreset(layoutId: LayoutId): LayoutConfig {
  return { ...LAYOUT_PRESETS[layoutId] };
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                   */
/* ------------------------------------------------------------------ */

export type Rect = { x: number; y: number; width: number; height: number };

export type SafeZone = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

/** Axis-aligned bounding box of an element given its transform and nominal size. */
export function elementBounds(transform: Transform2D, width: number, height: number): Rect {
  const w = Math.max(0, width) * Math.max(0, transform.scaleX);
  const h = Math.max(0, height) * Math.max(0, transform.scaleY);
  const r = Math.abs(transform.rotationDegrees) * (Math.PI / 180);
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const rotatedWidth = w * cos + h * sin;
  const rotatedHeight = w * sin + h * cos;
  return {
    x: transform.x - rotatedWidth / 2,
    y: transform.y - rotatedHeight / 2,
    width: rotatedWidth,
    height: rotatedHeight,
  };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

export function elementsOverlap(
  t1: Transform2D,
  w1: number,
  h1: number,
  t2: Transform2D,
  w2: number,
  h2: number,
): boolean {
  return rectsOverlap(elementBounds(t1, w1, h1), elementBounds(t2, w2, h2));
}

/** Title-safe zone inset as a fraction of canvas dimensions (default ~8.8%). */
export function safeZoneForCanvas(canvas: CanvasSettings, insetPercent = 0.088): SafeZone {
  const insetX = Math.max(0, canvas.width) * insetPercent;
  const insetY = Math.max(0, canvas.height) * insetPercent;
  return {
    left: insetX,
    top: insetY,
    right: Math.max(0, canvas.width - insetX),
    bottom: Math.max(0, canvas.height - insetY),
    width: Math.max(0, canvas.width - insetX * 2),
    height: Math.max(0, canvas.height - insetY * 2),
  };
}

export function pointInSafeZone(x: number, y: number, zone: SafeZone): boolean {
  return x >= zone.left && x <= zone.right && y >= zone.top && y <= zone.bottom;
}

export function rectInSafeZone(rect: Rect, zone: SafeZone): boolean {
  return (
    pointInSafeZone(rect.x, rect.y, zone) &&
    pointInSafeZone(rect.x + rect.width, rect.y + rect.height, zone)
  );
}

/* ------------------------------------------------------------------ */
/* Text fit / wrapping (explicit inputs only; no font metrics)        */
/* ------------------------------------------------------------------ */

/** Estimated text width using an explicitly supplied per-character width. */
export function estimatedTextWidth(text: string, charWidthPx: number): number {
  return text.length * Math.max(0, charWidthPx);
}

export function fitsInWidth(text: string, maxWidth: number, charWidthPx: number): boolean {
  return estimatedTextWidth(text, charWidthPx) <= Math.max(0, maxWidth);
}

/**
 * Naive word wrap using an explicitly supplied per-character width.
 * Does not invent font metrics; charWidthPx must be provided by the caller.
 */
export function wrapText(text: string, maxWidth: number, charWidthPx: number): string[] {
  if (!text) return [];
  const maxChars = Math.max(1, Math.floor(Math.max(0, maxWidth) / Math.max(0.001, charWidthPx)));
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      while (current.length > maxChars) {
        lines.push(current.slice(0, maxChars));
        current = current.slice(maxChars);
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

/* ------------------------------------------------------------------ */
/* Contrast / readability (explicit colors only)                      */
/* ------------------------------------------------------------------ */

function parseHex(color: string): { r: number; g: number; b: number } | null {
  const m = color.match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return null;
  const hex = m[1];
  return {
    r: parseInt(hex.slice(0, 2), 16) / 255,
    g: parseInt(hex.slice(2, 4), 16) / 255,
    b: parseInt(hex.slice(4, 6), 16) / 255,
  };
}

function linearize(v: number): number {
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** Relative luminance of an explicit hex color (e.g. "#C5A46D"). Returns null for invalid input. */
export function relativeLuminance(color: string): number | null {
  const c = parseHex(color);
  if (!c) return null;
  return 0.2126 * linearize(c.r) + 0.7152 * linearize(c.g) + 0.0722 * linearize(c.b);
}

/** WCAG contrast ratio between two explicit hex colors. Returns null for invalid input. */
export function contrastRatio(foreground: string, background: string): number | null {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  if (l1 === null || l2 === null) return null;
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Readability check against an explicit minimum ratio (WCAG AA default 4.5).
 * Returns null when either color is not a valid hex color.
 */
export function isReadable(foreground: string, background: string, minRatio = 4.5): boolean | null {
  const ratio = contrastRatio(foreground, background);
  if (ratio === null) return null;
  return ratio >= Math.max(0, minRatio);
}
