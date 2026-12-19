/**
 * Safe SVG-to-React element mapper and preview for the deterministic scene
 * animation engine.
 *
 * Only the SVG tags and attributes actually emitted by the animation engine
 * are rendered. Event handlers, scripts and unsafe URL values are rejected,
 * unsupported tags/attributes are dropped, and `dangerouslySetInnerHTML` is
 * never used. Playback timing reuses the existing deterministic scene clock
 * (no Date.now, no duplicated clock).
 */

import { createElement, useMemo, type ReactElement, type ReactNode } from "react";
import {
  renderFrame,
  sceneClock,
  type AnimationEngineOptions,
  type SvgFrame,
  type SvgNode,
} from "../../scene/animation";
import type { SceneJSON } from "../../contracts/scene-schema";

/** SVG tags the deterministic engine is allowed to emit. */
const ALLOWED_TAGS = new Set(["svg", "g", "line", "circle", "rect", "polygon"]);

/** SVG attributes the deterministic engine is allowed to emit. */
const ALLOWED_ATTRS = new Set([
  "x",
  "y",
  "width",
  "height",
  "fill",
  "transform",
  "opacity",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "points",
  "viewBox",
]);

const UNSAFE_URL_PREFIXES = ["javascript:", "data:", "vbscript:", "file:"];

function isEventHandlerAttr(key: string): boolean {
  return /^on[A-Z]/.test(key);
}

function isUnsafeAttrValue(value: string | number): boolean {
  if (typeof value !== "string") return false;
  const lower = value.toLowerCase();
  return UNSAFE_URL_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/**
 * Strip disallowed attributes and reject nodes carrying event handlers or
 * unsafe URL values. Returns null when the node must not be rendered.
 */
function cleanAttrs(
  attrs: SvgNode["attrs"],
): Record<string, string | number> | null {
  const cleaned: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (isEventHandlerAttr(key)) return null;
    if (!ALLOWED_ATTRS.has(key)) continue;
    if (isUnsafeAttrValue(value)) return null;
    cleaned[key] = value;
  }
  return cleaned;
}

/**
 * Map one engine SvgNode to a React element tree. Unsupported tags and
 * unsafe nodes render as null (silently dropped) so a malformed frame can
 * never crash the preview.
 */
export function svgNodeToElement(node: SvgNode): ReactNode {
  if (!ALLOWED_TAGS.has(node.tag)) return null;
  const cleaned = cleanAttrs(node.attrs);
  if (cleaned === null) return null;
  const children: ReactNode[] = node.children.map((child) => svgNodeToElement(child));
  return createElement(node.tag as string, cleaned, ...children);
}

/** Wrap an engine SvgFrame in a root <svg> with viewBox, dimensions and background. */
export function svgFrameToElement(frame: SvgFrame): ReactElement {
  return (
    <svg
      width={frame.width}
      height={frame.height}
      viewBox={frame.viewBox}
      role="img"
      aria-label="Scene preview"
      style={{ display: "block", background: frame.background }}
    >
      {frame.nodes.map((node) => svgNodeToElement(node))}
    </svg>
  );
}

export type ScenePreviewProps = {
  /** Validated SceneJSON only; null renders nothing. */
  scene: SceneJSON | null;
  /** Frame index; clamped to the scene clock range deterministically. */
  frameIndex?: number;
  /** Optional per-element motion preset overrides applied at this frame. */
  options?: AnimationEngineOptions;
};

type PreviewComputation =
  | { kind: "empty" }
  | {
      kind: "ok";
      frame: SvgFrame;
      frameIndex: number;
      warnings: string[];
    }
  | { kind: "error"; error: Error };

/**
 * Renders a single validated scene frame. Invalid scenes never crash the
 * Studio app: validation failures, renderer warnings and render errors are
 * handled safely and reported as a fallback UI instead of throwing.
 */
export function ScenePreview({ scene, frameIndex = 0, options }: ScenePreviewProps) {
  const computation = useMemo<PreviewComputation>(() => {
    if (!scene) return { kind: "empty" };
    const clock = sceneClock(scene.durationSeconds, scene.frameRate);
    const safeIndex = Number.isFinite(frameIndex) ? frameIndex : 0;
    const clamped = Math.min(Math.max(safeIndex, 0), clock.frameCount - 1);
    try {
      const result = renderFrame({ scene, frameIndex: clamped, options });
      return { kind: "ok", frame: result.frame, frameIndex: clamped, warnings: result.warnings };
    } catch (error) {
      return {
        kind: "error",
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }, [scene, frameIndex, options]);

  if (computation.kind === "error") {
    return (
      <div
        className="scene-preview scene-preview--error"
        style={{
          color: "var(--ink-muted)",
          background: "var(--green-950)",
          border: "1px solid var(--line)",
          borderRadius: 6,
          padding: 12,
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <p style={{ margin: 0, fontSize: 11, fontWeight: 700 }}>Scene preview unavailable</p>
        <p style={{ margin: 0, fontSize: 9 }}>{computation.error.message}</p>
      </div>
    );
  }
  if (computation.kind !== "ok") return null;

  const { frame, warnings } = computation;
  return (
    <figure className="scene-preview" aria-label="Scene preview" style={{ margin: 0, display: "block" }}>
      {svgFrameToElement(frame)}
      {warnings.length > 0 && (
        <div
          style={{
            fontSize: 8,
            color: "var(--ink-muted)",
            marginTop: 6,
            borderTop: "1px solid var(--line)",
            paddingTop: 6,
          }}
        >
          {warnings.join("; ")}
        </div>
      )}
    </figure>
  );
}
